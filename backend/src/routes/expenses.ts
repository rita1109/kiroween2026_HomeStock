import { Router } from "express";
import type { Request } from "express";
import pool from "../config/database.js";
import { authMiddleware } from "../middleware/auth.js";
import { householdMiddleware } from "../middleware/household.js";
import { requireFeature } from "../middleware/feature.js";
import { fail, asyncHandler } from "../lib/errors.js";
import { currentPeriod, parsePeriod, periodRange, previousPeriod } from "../lib/month.js";
import { expenseMessage } from "../lib/expense-messages.js";

/**
 * 出費サマリー（features.costTracking）。
 * 集計の元は、登録時に記録した purchase_history（在庫の増減やアイテムの削除に影響されない）。
 * 無効なアプリでは 404 になる。
 */

const router = Router();

router.use(authMiddleware);
router.use(householdMiddleware);
router.use(requireFeature("costTracking"));

const UNCATEGORIZED = "未分類";
const TOP_COUNT = 5;

/** `?period=YYYY-MM`。省略したときは今月。形式が違えば VALIDATION_ERROR */
function periodOf(req: Request): string {
  const raw = req.query.period;
  if (raw === undefined || raw === "") return currentPeriod(new Date());
  if (!parsePeriod(raw)) {
    fail("VALIDATION_ERROR", "月は YYYY-MM の形式で指定してください（例: 2026-12）", { field: "period" });
  }
  return raw as string;
}

async function totalOf(householdId: string, period: string): Promise<{ total: number; count: number }> {
  const { from, to } = periodRange(period);
  const result = await pool.query(
    `SELECT COALESCE(SUM(price), 0) AS total, COUNT(*) AS count
     FROM purchase_history
     WHERE household_id = $1 AND purchased_at >= $2::date AND purchased_at < $3::date`,
    [householdId, from, to]
  );
  return { total: Number(result.rows[0].total), count: Number(result.rows[0].count) };
}

// GET /api/expenses/summary?period=YYYY-MM
router.get(
  "/summary",
  asyncHandler(async (req, res) => {
    const period = periodOf(req);
    const previous = previousPeriod(period);
    const { from, to } = periodRange(period);

    const [current, before, top] = await Promise.all([
      totalOf(req.householdId!, period),
      totalOf(req.householdId!, previous),
      pool.query(
        `SELECT item_name AS name, price, quantity, category_name AS category,
                to_char(purchased_at, 'YYYY-MM-DD') AS date
         FROM purchase_history
         WHERE household_id = $1 AND purchased_at >= $2::date AND purchased_at < $3::date
         ORDER BY price DESC, purchased_at DESC, created_at DESC
         LIMIT $4`,
        [req.householdId, from, to, TOP_COUNT]
      ),
    ]);

    const amount = current.total - before.total;
    // 前月が 0 のときは、率を計算しない（0 での割り算を避け、画面は「前月のデータなし」と表示する）
    const rate = before.total === 0 ? null : Math.round((amount / before.total) * 1000) / 1000;

    res.json({
      success: true,
      data: {
        period,
        total: current.total,
        count: current.count,
        previous: { period: previous, total: before.total },
        change: { amount, rate },
        top: top.rows,
        kiro_message: expenseMessage({
          total: current.total,
          count: current.count,
          previousTotal: before.total,
          changeAmount: amount,
          changeRate: rate,
        }),
      },
    });
  })
);

// GET /api/expenses/by-category?period=YYYY-MM
router.get(
  "/by-category",
  asyncHandler(async (req, res) => {
    const period = periodOf(req);
    const { from, to } = periodRange(period);

    // 削除されたカテゴリも、記録時のカテゴリ名で集計する
    const result = await pool.query(
      `SELECT COALESCE(category_name, $4) AS name, SUM(price) AS amount
       FROM purchase_history
       WHERE household_id = $1 AND purchased_at >= $2::date AND purchased_at < $3::date
       GROUP BY COALESCE(category_name, $4)
       ORDER BY SUM(price) DESC, COALESCE(category_name, $4)`,
      [req.householdId, from, to, UNCATEGORIZED]
    );

    const rows = result.rows.map((r) => ({ name: r.name as string, amount: Number(r.amount) }));
    const total = rows.reduce((sum, r) => sum + r.amount, 0);
    const categories = rows.map((r) => ({ ...r, ratio: total === 0 ? 0 : Math.round((r.amount / total) * 1000) / 1000 }));

    res.json({ success: true, data: { period, total, categories } });
  })
);

export default router;
