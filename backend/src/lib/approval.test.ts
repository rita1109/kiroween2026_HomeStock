import { test } from "node:test";
import assert from "node:assert/strict";
import { AMOUNT_MAX, COMMENT_MAX, REASON_MAX, decisionFailure, validateApprovalRequest, validateComment } from "./approval.js";

const ok = { item_name: "ドラム式洗濯機", amount: 150000, reason: "今の洗濯機が壊れた" };

test("正しい申請を通す。前後の空白は取り除く（要件1-1）", () => {
  const r = validateApprovalRequest({ item_name: "  洗濯機  ", amount: 150000, reason: " 壊れた " });
  assert.deepEqual(r, { ok: true, value: { itemName: "洗濯機", amount: 150000, reason: "壊れた" } });
});

test("品名が空・空白だけ・101文字は通さない（要件1-2）", () => {
  for (const item_name of ["", "   ", "あ".repeat(101), undefined, null, 5]) {
    const r = validateApprovalRequest({ ...ok, item_name });
    assert.equal(r.ok, false);
    assert.equal(!r.ok && r.field, "item_name");
  }
  assert.equal(validateApprovalRequest({ ...ok, item_name: "あ".repeat(100) }).ok, true);
});

test("金額は 1 円以上・上限以下の整数だけ（要件1-2）", () => {
  for (const amount of [0, -1, 1.5, "1000", null, undefined, NaN, Infinity, AMOUNT_MAX + 1]) {
    const r = validateApprovalRequest({ ...ok, amount });
    assert.equal(r.ok, false, `通さないはず: ${String(amount)}`);
    assert.equal(!r.ok && r.field, "amount");
  }
  assert.equal(validateApprovalRequest({ ...ok, amount: 1 }).ok, true);
  assert.equal(validateApprovalRequest({ ...ok, amount: AMOUNT_MAX }).ok, true);
});

test("理由が空・長すぎる申請は通さない（要件1-2）", () => {
  for (const reason of ["", "  ", "あ".repeat(REASON_MAX + 1), undefined]) {
    const r = validateApprovalRequest({ ...ok, reason });
    assert.equal(r.ok, false);
    assert.equal(!r.ok && r.field, "reason");
  }
  assert.equal(validateApprovalRequest({ ...ok, reason: "あ".repeat(REASON_MAX) }).ok, true);
});

test("本文がない・オブジェクトでない入力でも、例外にせず検証エラーにする", () => {
  assert.equal(validateApprovalRequest(undefined).ok, false);
  assert.equal(validateApprovalRequest(null).ok, false);
  assert.equal(validateApprovalRequest("文字列").ok, false);
});

test("コメントは任意。空は null、500文字を超えると通さない（要件2-4）", () => {
  assert.deepEqual(validateComment(undefined), { ok: true, value: null });
  assert.deepEqual(validateComment(null), { ok: true, value: null });
  assert.deepEqual(validateComment("   "), { ok: true, value: null });
  assert.deepEqual(validateComment(" いいよ "), { ok: true, value: "いいよ" });
  assert.deepEqual(validateComment("あ".repeat(COMMENT_MAX)), { ok: true, value: "あ".repeat(COMMENT_MAX) });
  assert.equal(validateComment("あ".repeat(COMMENT_MAX + 1)).ok, false);
  assert.equal(validateComment(123).ok, false);
});

test("判断が通らなかった理由: 見つからない・本人・判断済み（要件2-2, 2-3, 2-5）", () => {
  assert.equal(decisionFailure(undefined, "u1"), "not_found");
  assert.equal(decisionFailure({ requested_by: "u1", status: "pending" }, "u1"), "forbidden");
  assert.equal(decisionFailure({ requested_by: "u2", status: "approved" }, "u1"), "conflict");
  assert.equal(decisionFailure({ requested_by: "u2", status: "rejected" }, "u1"), "conflict");
  // 本人が、自分の判断済みの申請を触ろうとしたときも、本人であることを優先して伝える
  assert.equal(decisionFailure({ requested_by: "u1", status: "approved" }, "u1"), "forbidden");
});
