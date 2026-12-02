import { Router } from "express";
import { createWorker, type Worker } from "tesseract.js";
import { authMiddleware } from "../middleware/auth.js";
import { householdMiddleware } from "../middleware/household.js";
import { fail, asyncHandler } from "../lib/errors.js";
import { appConfig } from "../config/app-config.js";
import { parseReceiptText } from "../lib/receipt-parser.js";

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

function getWorker(): Promise<Worker> {
  if (!workerPromise) {
    const options = TESSDATA_PATH
      ? { langPath: TESSDATA_PATH, cachePath: "/tmp/tesseract" }
      : undefined;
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

function recognize(buffer: Buffer): Promise<string> {
  if (pending >= MAX_PENDING) {
    fail("TOO_MANY_REQUESTS", "読み取りが混み合っています。少し待ってからもう一度お試しください");
  }
  pending++;

  const job = queue
    .then(async () => {
      const worker = await getWorker();
      let timer: NodeJS.Timeout | undefined;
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

    let text: string;
    try {
      text = await recognize(buffer);
    } catch (err) {
      if (err instanceof Error && err.name === "AppError") throw err;
      console.error("OCR error:", err);
      fail("INTERNAL", "文字の読み取りに失敗しました。もう一度お試しください");
    }

    const items = parseReceiptText(text, appConfig.categories);

    res.json({
      success: true,
      data: { items },
    });
  })
);

export default router;
