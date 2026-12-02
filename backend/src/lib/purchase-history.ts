import { dateInTimeZone } from "./month.js";

/**
 * 購入履歴の記録。出費は `items`（いまの在庫）ではなく、登録した時点のこの記録から集計する。
 * 在庫を使って数量が減っても、アイテムを削除しても、出費は変わらない。
 */

/** 単価の上限（円）。誤入力の桁あふれを防ぐ */
export const MAX_UNIT_PRICE = 10_000_000;
/** 合計金額の上限。DB の INT（約 21 億）に収まるようにする */
export const MAX_TOTAL_AMOUNT = 2_000_000_000;

/**
 * 記録する合計金額（単価 × 数量）。記録しないとき（単価がない・0 以下、数量が 0 以下）は null。
 * 金額（price）は「単価」として扱う（spec: expense-summary 未決事項1）。
 */
export function purchaseAmount(unitPrice: unknown, quantity: unknown): number | null {
  if (typeof unitPrice !== "number" || !Number.isFinite(unitPrice) || unitPrice <= 0) return null;
  if (typeof quantity !== "number" || !Number.isFinite(quantity) || quantity <= 0) return null;
  const total = Math.round(unitPrice * quantity);
  return total > 0 ? total : null;
}

/** pg の Pool / PoolClient のどちらでも渡せる、最小限の型 */
export interface Queryable {
  query(text: string, params?: unknown[]): Promise<unknown>;
}

export interface PurchaseInput {
  householdId: string;
  itemId: string;
  itemName: string;
  categoryName: string | null;
  quantity: number;
  /** 単価 */
  unitPrice: unknown;
  /** YYYY-MM-DD。省略すると、今日（アプリのタイムゾーン） */
  purchasedAt?: string;
  now?: Date;
}

/**
 * 購入履歴を 1 件記録する。金額が記録の対象でなければ何もせず、false を返す。
 * アイテムの INSERT と同じトランザクションの中で呼ぶこと。
 */
export async function recordPurchase(db: Queryable, input: PurchaseInput): Promise<boolean> {
  const amount = purchaseAmount(input.unitPrice, input.quantity);
  if (amount === null) return false;

  await db.query(
    `INSERT INTO purchase_history
       (item_id, household_id, item_name, category_name, quantity, price, purchased_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7::date)`,
    [
      input.itemId,
      input.householdId,
      input.itemName,
      input.categoryName,
      input.quantity,
      amount,
      input.purchasedAt ?? dateInTimeZone(input.now ?? new Date()),
    ]
  );
  return true;
}
