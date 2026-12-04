import client, { ApiError } from "./client";
import { parseNdjsonChunk } from "../lib/ndjson";
import { getLanguage, tr } from "../i18n";

export interface OcrItemCandidate {
  name: string;
  quantity: number;
  price: number | null;
  category_suggestion: string | null;
  /** 読み取られた文字そのもの（修正の学習の照合に使う）。古いサーバーでは無い */
  original_text?: string;
  /** 世帯が前に直した内容を反映したか */
  learned?: boolean;
}

interface OcrScanResponse {
  items: OcrItemCandidate[];
}

type StreamEvent =
  | { type: "progress"; value: number }
  | { type: "result"; items: OcrItemCandidate[] }
  | { type: "error"; code?: string; message?: string };

/**
 * レシート画像を読み取る。
 * サーバーが進み具合を順次返せるとき（NDJSON）は、onProgress に 0〜1 の値を渡す。
 * 返せない環境（古い中継など）では、進み具合なしで、最後に結果だけを受け取る。
 */
export async function scanReceipt(imageBase64: string, onProgress?: (progress: number) => void): Promise<OcrItemCandidate[]> {
  const token = localStorage.getItem("token");
  const base = import.meta.env.VITE_API_URL || "";

  let response: Response;
  try {
    response = await fetch(`${base}/api/ocr/scan`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/x-ndjson, application/json",
        "Accept-Language": getLanguage(),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ image: imageBase64 }),
    });
  } catch {
    throw new ApiError(
      typeof navigator !== "undefined" && !navigator.onLine
        ? tr("オフラインのため操作できません。通信が戻ってからお試しください。")
        : tr("通信できませんでした。接続を確認してから、もう一度お試しください。"),
      0
    );
  }

  // 検証エラーなど、ストリームの前の失敗は、通常の JSON のエラー応答
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    if (response.status === 401) {
      localStorage.removeItem("token");
      window.location.href = "/login";
    }
    throw new ApiError(body?.error?.message ?? tr("文字の読み取りに失敗しました。もう一度お試しください。"), response.status, body?.error?.code);
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("ndjson") || !response.body) {
    const body = await response.json();
    return (body.data as OcrScanResponse).items;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let rest = "";
  let items: OcrItemCandidate[] | null = null;

  const handle = (events: unknown[]) => {
    for (const raw of events) {
      const event = raw as StreamEvent;
      if (event.type === "progress" && typeof event.value === "number") onProgress?.(event.value);
      else if (event.type === "result") items = event.items;
      else if (event.type === "error") throw new ApiError(event.message ?? tr("文字の読み取りに失敗しました。もう一度お試しください。"), 200, event.code);
    }
  };

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const parsed = parseNdjsonChunk(rest, decoder.decode(value, { stream: true }));
    rest = parsed.rest;
    handle(parsed.events);
  }
  // 最後の行に改行がなくても、読み取る
  handle(parseNdjsonChunk(rest, "\n").events);

  if (!items) throw new ApiError(tr("読み取りが途中で終わりました。もう一度お試しください。"), 200);
  return items;
}

export interface OcrCorrectionInput {
  original_text: string;
  corrected_name: string;
  category_id?: string;
}

/** 確認画面で直した内容を、世帯の「学習」として保存する（次の読み取りに反映される） */
export async function saveOcrCorrections(corrections: OcrCorrectionInput[]): Promise<void> {
  if (corrections.length === 0) return;
  await client.post("/api/ocr/corrections", { corrections });
}
