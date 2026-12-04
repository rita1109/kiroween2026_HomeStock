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
    // 列は VARCHAR(64)。長すぎるキーは、記録の保存で失敗するので、使わずに通常どおり処理する
    if (!key || typeof key !== "string" || key.length > 64) {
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

    // 古い記録を片付ける（このテーブルは、書き込みのたびに増える。たまに、7 日より前のものを消す）
    if (Math.random() < 0.01) {
      pool
        .query("DELETE FROM idempotency_keys WHERE created_at < NOW() - INTERVAL '7 days'")
        .catch((err: unknown) => console.error("Idempotency cleanup error:", err));
    }

    // 元の res.json をラップして、レスポンスをDBに記録する
    const originalJson = res.json.bind(res);
    res.json = function (body: unknown) {
      // 成功した応答だけを記録する。失敗（400 や 500）まで記録すると、入力を直して同じキーで送り直しても、
      // 古いエラーが返り続ける（フォームは、1 回の入力の間、同じキーを使い回している）
      if (res.statusCode < 400) {
        // 記録を保存してから応答を返す。以前は、応答を先に返して記録を非同期に保存していたため、
        // 通信が不安定なときの再送が、保存より先に届くと、記録がなく、二重に処理されることがあった
        // （検証スクリプトでも、同じキーでの再送が、二重に作られるばらつきとして現れた）。
        // 保存に失敗しても、応答は返す（冪等性が効かないだけで、処理そのものは成功している）
        pool
          .query(
            `INSERT INTO idempotency_keys (key, household_id, status_code, response_body, created_at)
             VALUES ($1, $2, $3, $4, NOW())
             ON CONFLICT (key, household_id) DO NOTHING`,
            [key, householdId, res.statusCode, JSON.stringify(body)]
          )
          .catch((err: unknown) => {
            console.error("Idempotency save error:", err);
          })
          .finally(() => {
            originalJson(body);
          });
        return res;
      }

      return originalJson(body);
    };

    next();
  };
}
