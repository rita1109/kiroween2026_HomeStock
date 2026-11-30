import { appConfig } from "../config/app-config.js";
import pool from "../config/database.js";

/**
 * 世帯の在庫状況を確認し、期限切れ間近・在庫不足の通知を自動生成する。
 * 同じアイテム＋タイプの通知が直近24時間以内にある場合は重複を避ける。
 *
 * @returns 新規作成した通知の件数
 */
export async function generateNotifications(
  householdId: string
): Promise<number> {
  let count = 0;
  const alertRules = appConfig.alertRules;
  const kiro = appConfig.kiro;

  // ── 1. 期限切れ間近のアイテム ──
  if (alertRules.expiry.enabled) {
    const daysBeforeWarning = alertRules.expiry.daysBeforeWarning;

    const expiringItems = await pool.query(
      `SELECT id, name, (expiry_date - CURRENT_DATE)::int AS days_left
       FROM items
       WHERE household_id = $1
         AND expiry_date IS NOT NULL
         AND expiry_date <= CURRENT_DATE + ($2::int) * INTERVAL '1 day'
         AND expiry_date >= CURRENT_DATE`,
      [householdId, daysBeforeWarning]
    );

    for (const item of expiringItems.rows) {
      // 直近24時間に同じ通知があればスキップ
      const existing = await pool.query(
        `SELECT id FROM notifications
         WHERE item_id = $1
           AND type = 'expiry'
           AND created_at > NOW() - INTERVAL '24 hours'`,
        [item.id]
      );

      if (existing.rows.length === 0) {
        const template =
          kiro.expiryWarnings[
            Math.floor(Math.random() * kiro.expiryWarnings.length)
          ];
        const message = template
          .replace("{item}", item.name)
          .replace("{days}", String(item.days_left));

        await pool.query(
          `INSERT INTO notifications (household_id, item_id, type, message)
           VALUES ($1, $2, 'expiry', $3)`,
          [householdId, item.id, message]
        );
        count++;
      }
    }
  }

  // ── 2. 在庫不足のアイテム ──
  if (alertRules.lowStock.enabled) {
    const threshold = alertRules.lowStock.threshold;

    const lowStockItems = await pool.query(
      `SELECT id, name, quantity
       FROM items
       WHERE household_id = $1
         AND quantity <= $2`,
      [householdId, threshold]
    );

    for (const item of lowStockItems.rows) {
      const existing = await pool.query(
        `SELECT id FROM notifications
         WHERE item_id = $1
           AND type = 'low_stock'
           AND created_at > NOW() - INTERVAL '24 hours'`,
        [item.id]
      );

      if (existing.rows.length === 0) {
        const template =
          kiro.lowStockWarnings[
            Math.floor(Math.random() * kiro.lowStockWarnings.length)
          ];
        const message = template
          .replace("{item}", item.name)
          .replace("{qty}", String(item.quantity));

        await pool.query(
          `INSERT INTO notifications (household_id, item_id, type, message)
           VALUES ($1, $2, 'low_stock', $3)`,
          [householdId, item.id, message]
        );
        count++;
      }
    }
  }

  return count;
}
