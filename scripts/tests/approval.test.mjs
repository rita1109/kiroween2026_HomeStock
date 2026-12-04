import { test } from "node:test";
import assert from "node:assert/strict";
import { approvalPath, shouldSuggestApproval } from "../../frontend/src/lib/approval.ts";

test("単価 × 数量 がしきい値以上のとき、稟議を勧める（要件4-1）", () => {
  assert.equal(shouldSuggestApproval(30000, 1, 30000), true); // ちょうど
  assert.equal(shouldSuggestApproval(15000, 2, 30000), true); // 単価 × 数量
  assert.equal(shouldSuggestApproval(100000, 1, 30000), true);
});

test("しきい値に届かないときは勧めない", () => {
  assert.equal(shouldSuggestApproval(29999, 1, 30000), false);
  assert.equal(shouldSuggestApproval(10000, 2, 30000), false);
  // 防災アプリのしきい値（1万円）では、同じ買い物でも勧める
  assert.equal(shouldSuggestApproval(10000, 1, 10000), true);
});

test("金額・数量が未入力や 0、しきい値が未設定のときは勧めない（要件6-1）", () => {
  assert.equal(shouldSuggestApproval(null, 1, 30000), false);
  assert.equal(shouldSuggestApproval(0, 1, 30000), false);
  assert.equal(shouldSuggestApproval(50000, 0, 30000), false);
  assert.equal(shouldSuggestApproval(50000, 1, null), false);
  assert.equal(shouldSuggestApproval(50000, 1, 0), false);
  assert.equal(shouldSuggestApproval(NaN, 1, 30000), false);
  assert.equal(shouldSuggestApproval(50000, NaN, 30000), false);
});

test("稟議の画面への移動先に、品名と金額を引き継ぐ（アプリ内のパスに固定）", () => {
  assert.equal(approvalPath("洗濯機", 150000), "/approvals?item=%E6%B4%97%E6%BF%AF%E6%A9%9F&amount=150000");
  assert.equal(approvalPath("", 0), "/approvals");
  assert.equal(approvalPath("  ", NaN), "/approvals");
  assert.ok(approvalPath("https://evil.example/", 1).startsWith("/approvals?"));
  assert.equal(new URLSearchParams(approvalPath("a".repeat(300), 1).split("?")[1]).get("item").length, 100);
});
