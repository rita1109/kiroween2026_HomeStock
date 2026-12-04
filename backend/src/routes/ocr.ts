import { Router } from "express";
import { createWorker, type Worker } from "tesseract.js";
import { authMiddleware } from "../middleware/auth.js";
import { householdMiddleware } from "../middleware/household.js";
import { fail, asyncHandler, AppError } from "../lib/errors.js";
import { appConfig } from "../config/app-config.js";
import pool from "../config/database.js";
import { parseReceiptText } from "../lib/receipt-parser.js";
import { translateMessage } from "../lib/server-messages.js";
import {
  MAX_CORRECTIONS_PER_HOUSEHOLD,
  applyCorrections,
  normalizeOcrText,
  validateCorrections,
  type LearnedCorrection,
  type OcrItem,
} from "../lib/ocr-corrections.js";

const router = Router();

// All routes require authentication and household
router.use(authMiddleware);
router.use(householdMiddleware);

// ── 画像の検証 ──
const MAX_IMAGE_BYTES = 6 * 1024 * 1024; // デコード後
const MAX_PIXELS = 36_000_000; // 3600万画素（スマホの高画質写真まで）

/** PNG / JPEG の先頭バイトから画像サイズを読む。対応外・不正な画像は null。 */
function readImageSize(buf: Buffer): { width: number; height: number } | null {
  // PNG: 署名 8 バイト + IHDR（幅・高さが 16, 20 バイト目）
  if (
    buf.length > 24 &&
    buf.readUInt32BE(0) === 0x89504e47 &&
    buf.readUInt32BE(4) === 0x0d0a1a0a
  ) {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }

  // JPEG: SOI の後、SOF セグメントに高さ・幅がある
  if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let pos = 2;
    while (pos + 9 < buf.length) {
      if (buf[pos] !== 0xff) return null;
      const marker = buf[pos + 1];
      if (marker === 0xff) {
        pos += 1; // パディング
        continue;
      }
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) {
        pos += 2; // 長さを持たないマーカー
        continue;
      }
      const isSof =
        marker >= 0xc0 && marker <= 0xcf &&
        marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
      if (isSof) {
        return {
          height: buf.readUInt16BE(pos + 5),
          width: buf.readUInt16BE(pos + 7),
        };
      }
      pos += 2 + buf.readUInt16BE(pos + 2);
    }
  }

  return null;
}

// ── Tesseract ワーカー ──
// 言語データの読み込みが重いのでワーカーを使い回し、同時に処理するのは 1 件だけにする。
// 待ち行列が長いときは受け付けず、処理が長引いたらワーカーを作り直す。
const OCR_TIMEOUT_MS = 30_000;
const MAX_PENDING = 3;

let workerPromise: Promise<Worker> | null = null;
let pending = 0;
let queue: Promise<unknown> = Promise.resolve();

// 本番イメージには日本語・英語の言語データを同梱し、起動後にネットから取得しない。
// TESSDATA_PATH が未設定の開発時は、従来どおり初回に自動ダウンロードする。
const TESSDATA_PATH = process.env.TESSDATA_PATH;

// いま処理中の読み取りの、進み具合の通知先。同時に処理するのは 1 件だけ（上のキュー）なので、1 つで足りる。
// Tesseract のワーカーは使い回すため、通知はワーカーの logger から、この通知先へ流す。
let activeProgress: ((progress: number) => void) | null = null;

function getWorker(): Promise<Worker> {
  if (!workerPromise) {
    const options = {
      ...(TESSDATA_PATH ? { langPath: TESSDATA_PATH, cachePath: "/tmp/tesseract" } : {}),
      logger: (m: { status: string; progress: number }) => {
        if (m.status === "recognizing text") activeProgress?.(m.progress);
      },
    };
    workerPromise = createWorker("jpn+eng", 1, options).catch((err) => {
      workerPromise = null;
      throw err;
    });
  }
  return workerPromise;
}

async function resetWorker(): Promise<void> {
  const current = workerPromise;
  workerPromise = null;
  if (current) {
    try {
      await (await current).terminate();
    } catch {
      // すでに終了している場合は無視
    }
  }
}

/** 進み具合を、これだけ進んだときにだけ通知する（細かすぎる通知で、回線を埋めない） */
const PROGRESS_STEP = 0.02;

function recognize(buffer: Buffer, onProgress?: (progress: number) => void): Promise<string> {
  if (pending >= MAX_PENDING) {
    fail("TOO_MANY_REQUESTS", "読み取りが混み合っています。少し待ってからもう一度お試しください");
  }
  pending++;

  const job = queue
    .then(async () => {
      const worker = await getWorker();
      let timer: NodeJS.Timeout | undefined;
      let last = -1;
      activeProgress = onProgress
        ? (p) => {
            if (p - last >= PROGRESS_STEP || (p >= 1 && last < 1)) {
              last = p;
              onProgress(Math.min(1, Math.max(0, p)));
            }
          }
        : null;
      try {
        const result = await Promise.race([
          worker.recognize(buffer),
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(new Error("OCR_TIMEOUT")), OCR_TIMEOUT_MS);
          }),
        ]);
        return result.data.text;
      } catch (err) {
        await resetWorker();
        throw err;
      } finally {
        activeProgress = null;
        if (timer) clearTimeout(timer);
      }
    })
    .finally(() => {
      pending--;
    });

  queue = job.catch(() => undefined);
  return job;
}

// POST /api/ocr/scan - レシート画像からアイテム候補を抽出
router.post(
  "/scan",
  asyncHandler(async (req, res) => {
    const { image } = req.body;

    if (typeof image !== "string" || image.length === 0) {
      fail("VALIDATION_ERROR", "画像データが必要です", { field: "image" });
    }

    // data URI なら種類を確認して本体を取り出す（base64 のみの指定も許可）
    let base64 = image;
    if (image.startsWith("data:")) {
      const match = image.match(/^data:image\/(?:png|jpe?g);base64,([\s\S]+)$/);
      if (!match) {
        fail("VALIDATION_ERROR", "対応している画像形式は PNG と JPEG です", { field: "image" });
      }
      base64 = match[1];
    }

    const buffer = Buffer.from(base64, "base64");

    if (buffer.length > MAX_IMAGE_BYTES) {
      fail("VALIDATION_ERROR", "画像が大きすぎます（6MBまで）", { field: "image" });
    }

    const size = readImageSize(buffer);
    if (!size) {
      fail("VALIDATION_ERROR", "画像として読み取れません。PNG か JPEG を選んでください", { field: "image" });
    }
    if (size.width * size.height > MAX_PIXELS) {
      fail("VALIDATION_ERROR", "画像の解像度が高すぎます。小さくしてからお試しください", { field: "image" });
    }

    // 読み取りの進み具合を、順次受け取りたいクライアント（Accept: application/x-ndjson）には、
    // 1 行 1 JSON で、進み具合 → 結果（または失敗）の順に返す。指定がなければ、1 つの JSON で返す。
    // 画像の検証は、ここまでに終えている（不正な画像は、通常のエラー応答になる）。
    const wantsStream = String(req.headers.accept ?? "").includes("application/x-ndjson");

    if (!wantsStream) {
      let text: string;
      try {
        text = await recognize(buffer);
      } catch (err) {
        if (err instanceof Error && err.name === "AppError") throw err;
        console.error("OCR error:", err);
        fail("INTERNAL", "文字の読み取りに失敗しました。もう一度お試しください");
      }
      const items = await withLearning(parseReceiptText(text, appConfig.categories), req.householdId!);
      res.json({ success: true, data: { items } });
      return;
    }

    res.status(200);
    res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
    // 中継（Caddy・Nginx など）に、応答を貯めずに流すよう伝える
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders();
    const send = (event: Record<string, unknown>) => {
      if (!res.writableEnded) res.write(`${JSON.stringify(event)}\n`);
    };

    try {
      const text = await recognize(buffer, (value) => send({ type: "progress", value }));
      const items = await withLearning(parseReceiptText(text, appConfig.categories), req.householdId!);
      send({ type: "result", items });
    } catch (err) {
      // 流れてくる応答は res.json を通らないので、英語のときは、ここで英語にする
      const localize = (message: string) => (req.lang === "en" ? translateMessage(message) : message);
      if (err instanceof AppError) {
        send({ type: "error", code: err.code, message: localize(err.message) });
      } else {
        console.error("OCR error:", err);
        send({ type: "error", code: "INTERNAL", message: localize("文字の読み取りに失敗しました。もう一度お試しください") });
      }
    } finally {
      res.end();
    }
  })
);

/** 読み取り結果に、世帯が学習した修正（読み取られた文字 → 品名・カテゴリ）を反映する */
async function withLearning(items: OcrItem[], householdId: string) {
  const texts = [...new Set(items.map((i) => normalizeOcrText(i.name)).filter(Boolean))];
  const learned = new Map<string, LearnedCorrection>();
  if (texts.length > 0) {
    const rows = await pool.query(
      `SELECT o.original_text, o.corrected_name, c.name AS category_name
       FROM ocr_corrections o
       LEFT JOIN categories c ON c.id = o.category_id AND c.household_id = o.household_id
       WHERE o.household_id = $1 AND o.original_text = ANY($2::text[])`,
      [householdId, texts]
    );
    for (const row of rows.rows) {
      learned.set(row.original_text, { correctedName: row.corrected_name, categoryName: row.category_name ?? null });
    }
  }
  return applyCorrections(items, learned);
}

// POST /api/ocr/corrections - 確認画面で直した内容を学習する（世帯ごと。同じ文字は新しい内容で置き換える）
router.post(
  "/corrections",
  asyncHandler(async (req, res) => {
    const parsed = validateCorrections(req.body);
    if (!parsed.ok) fail("VALIDATION_ERROR", parsed.message);
    const corrections = parsed.value;

    if (corrections.length > 0) {
      // 指定されたカテゴリが、自分の世帯のものか確かめる（他の世帯のカテゴリは使えない）
      const ids = [...new Set(corrections.map((c) => c.categoryId).filter((id): id is string => id !== null))];
      if (ids.length > 0) {
        const owned = await pool.query("SELECT id FROM categories WHERE id = ANY($1::uuid[]) AND household_id = $2", [ids, req.householdId]);
        if (owned.rowCount !== ids.length) fail("VALIDATION_ERROR", "カテゴリが正しくありません", { field: "category_id" });
      }

      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        for (const c of corrections) {
          await client.query(
            `INSERT INTO ocr_corrections (household_id, original_text, corrected_name, category_id)
             VALUES ($1, $2, $3, $4)
             ON CONFLICT (household_id, original_text)
             DO UPDATE SET corrected_name = EXCLUDED.corrected_name, category_id = EXCLUDED.category_id, updated_at = NOW()`,
            [req.householdId, c.originalText, c.correctedName, c.categoryId]
          );
        }
        // 世帯あたりの上限を超えた分は、古いものから消す
        await client.query(
          `DELETE FROM ocr_corrections
           WHERE household_id = $1
             AND id NOT IN (
               SELECT id FROM ocr_corrections WHERE household_id = $1 ORDER BY updated_at DESC, id LIMIT $2
             )`,
          [req.householdId, MAX_CORRECTIONS_PER_HOUSEHOLD]
        );
        await client.query("COMMIT");
      } catch (err) {
        await client.query("ROLLBACK").catch(() => undefined);
        throw err;
      } finally {
        client.release();
      }
    }

    res.json({ success: true, data: { saved: corrections.length } });
  })
);

export default router;
