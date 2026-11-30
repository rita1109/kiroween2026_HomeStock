import type { Request, Response, NextFunction } from "express";
import pool from "../config/database.js";

/**
 * 冪等性ミドルウェア（BudgetApp の idempotency.ts パターンを Express 向けに適用）
 *
 * リクエストヘッダに Idempotency-Key があれば:
 *   - 同じキーの処理済みレスポンスがDBにあれば、それを返して処理をスキップ
 *   - なければ通常処理し、レスポンスをDBに記録
 *
 * モバイル回線やPWAオフライン復帰時の二重送信を防ぐ。
 */
export function idempotency() {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const key = req.headers["idempotency-key"];
    if (!key || typeof key !== "string") {
      next();
      return;
    }

    const householdId = req.householdId;
    if (!householdId) {
      next();
      return;
    }

    // 同じキーの前回レスポンスを検索
    try {
      const existing = await pool.query(
        "SELECT status_code, response_body FROM idempotency_keys WHERE key = $1 AND household_id = $2",
        [key, householdId]
      );

      if (existing.rows.length > 0) {
        const { status_code, response_body } = existing.rows[0];
        res.setHeader("Idempotent-Replay", "true");
        res.status(status_code).json(JSON.parse(response_body));
        return;
      }
    } catch (err) {
      console.error("Idempotency lookup error:", err);
      // 検索失敗時はフォールスルーして通常処理
    }

    // 元の res.json をラップして、レスポンスをDBに記録する
    const originalJson = res.json.bind(res);
    res.json = function (body: unknown) {
      // 非同期でDB保存（レスポンスは先に返す）
      pool.query(
        `INSERT INTO idempotency_keys (key, household_id, status_code, response_body, created_at)
         VALUES ($1, $2, $3, $4, NOW())
         ON CONFLICT (key, household_id) DO NOTHING`,
        [key, householdId, res.statusCode, JSON.stringify(body)]
      ).catch((err: unknown) => {
        console.error("Idempotency save error:", err);
      });

      return originalJson(body);
    };

    next();
  };
}
