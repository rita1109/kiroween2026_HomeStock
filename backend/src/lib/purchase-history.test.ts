import { test } from "node:test";
import assert from "node:assert/strict";
import { purchaseAmount, recordPurchase, type Queryable } from "./purchase-history.js";

test("合計は 単価 × 数量（要件1-1）", () => {
  assert.equal(purchaseAmount(198, 2), 396);
  assert.equal(purchaseAmount(1000, 1), 1000);
});

test("金額が未入力・0・負、数量が 0 以下なら記録しない（要件1-2）", () => {
  assert.equal(purchaseAmount(null, 2), null);
  assert.equal(purchaseAmount(undefined, 2), null);
  assert.equal(purchaseAmount(0, 2), null);
  assert.equal(purchaseAmount(-100, 2), null);
  assert.equal(purchaseAmount(198, 0), null);
  assert.equal(purchaseAmount("198", 2), null);
  assert.equal(purchaseAmount(NaN, 2), null);
});

function fakeDb() {
  const calls: { text: string; params: unknown[] }[] = [];
  const db: Queryable = {
    async query(text, params = []) {
      calls.push({ text, params });
      return { rowCount: 1 };
    },
  };
  return { db, calls };
}

const base = { householdId: "h1", itemId: "i1", itemName: "牛乳", categoryName: "食べ物", quantity: 2, unitPrice: 198 };

test("金額つきなら、名前・カテゴリ名・数量・合計・登録した日を記録する", async () => {
  const { db, calls } = fakeDb();
  const recorded = await recordPurchase(db, { ...base, now: new Date("2026-11-30T23:30:00Z") });
  assert.equal(recorded, true);
  assert.equal(calls.length, 1);
  assert.match(calls[0].text, /INSERT INTO purchase_history/);
  // 日本時間では 12月1日（UTC のままなら前月の 11月30日になってしまう）
  assert.deepEqual(calls[0].params, ["i1", "h1", "牛乳", "食べ物", 2, 396, "2026-12-01"]);
});

test("購入日を指定したときはその日を記録する", async () => {
  const { db, calls } = fakeDb();
  await recordPurchase(db, { ...base, purchasedAt: "2026-10-05" });
  assert.equal(calls[0].params[6], "2026-10-05");
});

test("金額がなければ DB に何も書かない", async () => {
  const { db, calls } = fakeDb();
  assert.equal(await recordPurchase(db, { ...base, unitPrice: null }), false);
  assert.equal(await recordPurchase(db, { ...base, unitPrice: 0 }), false);
  assert.equal(calls.length, 0);
});
