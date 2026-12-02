import type { Request, Response, NextFunction } from "express";
import { AppError } from "../lib/errors.js";

/**
 * Express の body-parser などが投げるエラー（status 付き）を 4xx として返す。
 * 不正な JSON は 400、大きすぎる本文は 413 になる。
 */
function clientErrorOf(err: unknown): { status: number; code: string; message: string } | null {
  if (typeof err !== "object" || err === null) return null;
  const status = (err as { status?: unknown }).status;
  if (typeof status !== "number" || status < 400 || status >= 500) return null;

  if (status === 413) {
    return { status, code: "PAYLOAD_TOO_LARGE", message: "送信するデータが大きすぎます" };
  }
  return { status, code: "VALIDATION_ERROR", message: "リクエストの形式が正しくありません" };
}

/**
 * Express グローバルエラーハンドラ。
 * AppError は構造化レスポンスに、クライアント起因の 4xx はそのまま、
 * それ以外は 500 にフォールバック。
 */
export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json(err.toJSON());
    return;
  }

  const clientError = clientErrorOf(err);
  if (clientError) {
    res.status(clientError.status).json({
      success: false,
      error: { code: clientError.code, message: clientError.message },
    });
    return;
  }

  console.error("Unhandled error:", err);
  res.status(500).json({
    success: false,
    error: {
      code: "INTERNAL",
      message: "処理に失敗しました。時間をおいて、もう一度お試しください。",
    },
  });
}
