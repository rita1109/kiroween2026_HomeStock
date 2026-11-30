import type { Request, Response, NextFunction } from "express";
import { AppError } from "../lib/errors.js";

/**
 * Express グローバルエラーハンドラ。
 * AppError は構造化レスポンスに、それ以外は 500 にフォールバック。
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

  console.error("Unhandled error:", err);
  res.status(500).json({
    success: false,
    error: {
      code: "INTERNAL",
      message: "処理に失敗しました。時間をおいて、もう一度お試しください。",
    },
  });
}
