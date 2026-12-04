import { AsyncLocalStorage } from "node:async_hooks";
import type { NextFunction, Request, Response } from "express";
import { translateMessage } from "./server-messages.js";

/**
 * リクエストの言語（日本語 / 英語）。画面は `Accept-Language: ja | en` で伝える（frontend/src/api/client.ts）。
 * ヘッダーがない呼び出し（スクリプト・既存のクライアント）は、これまでどおり日本語。
 *
 * セリフ・通知・エラーを、この言語で返す。DB に保存するデータ（カテゴリ名など）は日本語のまま
 * （防災の充足率が、カテゴリ名で設定と突き合わせるため）。英語の名前は、画面が表示のときに引く。
 */
export type Lang = "ja" | "en";

declare global {
  namespace Express {
    interface Request {
      lang?: Lang;
    }
  }
}

const storage = new AsyncLocalStorage<Lang>();

/** Accept-Language ヘッダーの先頭の言語だけを見る（"en-US,en;q=0.9" → en）。英語以外は日本語 */
export function parseLang(header: string | undefined): Lang {
  const first = (header ?? "").split(",")[0]?.trim().toLowerCase() ?? "";
  return first.startsWith("en") ? "en" : "ja";
}

/** いまのリクエストの言語。リクエストの外（起動時など）は日本語 */
export function currentLang(): Lang {
  return storage.getStore() ?? "ja";
}

/**
 * 言語をリクエストに結び付ける。英語のときは、エラー応答の message を英語にして返す
 * （`fail()` の日本語の文を、辞書で英語にする。lib/server-messages.ts）。
 */
export function languageMiddleware(req: Request, res: Response, next: NextFunction): void {
  const lang = parseLang(req.headers["accept-language"]);
  req.lang = lang;

  if (lang === "en") {
    const originalJson = res.json.bind(res);
    res.json = function (body: unknown) {
      if (body && typeof body === "object" && "error" in body) {
        const error = (body as { error?: unknown }).error;
        if (error && typeof error === "object" && typeof (error as { message?: unknown }).message === "string") {
          const e = error as { message: string };
          return originalJson({ ...(body as object), error: { ...e, message: translateMessage(e.message) } });
        }
      }
      return originalJson(body);
    };
  }

  storage.run(lang, next);
}
