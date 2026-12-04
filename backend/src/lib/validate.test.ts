import { test } from "node:test";
import assert from "node:assert/strict";
import { AppError } from "./errors.js";
import { isRealDate, isUuid, normalizeEmail, optionalDate, optionalText, requireInt, requireText } from "./validate.js";

const validationError = (field: string) => (err: unknown) =>
  err instanceof AppError && err.code === "VALIDATION_ERROR" && (err.details as { field?: string })?.field === field;

test("requireText: 前後の空白を取る。空・空白だけ・文字列でない値・長すぎる値は 400", () => {
  assert.equal(requireText("  牛乳  ", "品名", 10, "name"), "牛乳");
  assert.throws(() => requireText("", "品名", 10, "name"), validationError("name"));
  assert.throws(() => requireText("   ", "品名", 10, "name"), validationError("name"));
  assert.throws(() => requireText(undefined, "品名", 10, "name"), validationError("name"));
  assert.throws(() => requireText(["牛乳"], "品名", 10, "name"), validationError("name"));
  assert.throws(() => requireText({ toString: () => "x" }, "品名", 10, "name"), validationError("name"));
  assert.throws(() => requireText("あ".repeat(11), "品名", 10, "name"), validationError("name"));
  assert.equal(requireText("あ".repeat(10), "品名", 10, "name").length, 10);
});

test("requireText: 文字数は見た目の文字で数える（絵文字は 1 文字）", () => {
  assert.equal(requireText("🍎".repeat(10), "品名", 10, "name"), "🍎".repeat(10));
  assert.throws(() => requireText("🍎".repeat(11), "品名", 10, "name"), validationError("name"));
});

test("optionalText: 未指定・null・空は null。文字列でない・長すぎる値は 400", () => {
  assert.equal(optionalText(undefined, "メモ", 5, "memo"), null);
  assert.equal(optionalText(null, "メモ", 5, "memo"), null);
  assert.equal(optionalText("  ", "メモ", 5, "memo"), null);
  assert.equal(optionalText(" ab ", "メモ", 5, "memo"), "ab");
  assert.throws(() => optionalText(123, "メモ", 5, "memo"), validationError("memo"));
  assert.throws(() => optionalText("123456", "メモ", 5, "memo"), validationError("memo"));
});

test("requireInt: 範囲内の整数だけ。小数・NaN・無限大・文字列・範囲外は 400", () => {
  assert.equal(requireInt(0, "数量", 0, 100, "quantity"), 0);
  assert.equal(requireInt(100, "数量", 0, 100, "quantity"), 100);
  for (const bad of [-1, 101, 1.5, NaN, Infinity, "3", null, undefined, [1]]) {
    assert.throws(() => requireInt(bad, "数量", 0, 100, "quantity"), validationError("quantity"), String(bad));
  }
});

test("isRealDate: 実在する日付だけ（2 月 30 日・形式違いは通さない）", () => {
  assert.equal(isRealDate("2026-12-04"), true);
  assert.equal(isRealDate("2028-02-29"), true); // うるう年
  assert.equal(isRealDate("2026-02-29"), false);
  assert.equal(isRealDate("2026-02-30"), false);
  assert.equal(isRealDate("2026-13-01"), false);
  assert.equal(isRealDate("2026-1-1"), false);
  assert.equal(isRealDate("2026-12-04T00:00:00Z"), false);
  assert.equal(isRealDate(20261204), false);
  assert.equal(isRealDate(null), false);
});

test("optionalDate: 未指定・null・空は null。形式違いは 400", () => {
  assert.equal(optionalDate(undefined, "期限", "expiry_date"), null);
  assert.equal(optionalDate(null, "期限", "expiry_date"), null);
  assert.equal(optionalDate("", "期限", "expiry_date"), null);
  assert.equal(optionalDate("2027-01-31", "期限", "expiry_date"), "2027-01-31");
  assert.throws(() => optionalDate("2027-02-31", "期限", "expiry_date"), validationError("expiry_date"));
  assert.throws(() => optionalDate("あした", "期限", "expiry_date"), validationError("expiry_date"));
});

test("isUuid", () => {
  assert.equal(isUuid("123e4567-e89b-12d3-a456-426614174000"), true);
  assert.equal(isUuid("123e4567-e89b-12d3-a456-42661417400"), false);
  assert.equal(isUuid("' OR 1=1 --"), false);
  assert.equal(isUuid(undefined), false);
});

test("normalizeEmail: 前後の空白を取り、小文字にする。文字列でない・空は null", () => {
  assert.equal(normalizeEmail("  Taro@Example.COM "), "taro@example.com");
  assert.equal(normalizeEmail(""), null);
  assert.equal(normalizeEmail("   "), null);
  assert.equal(normalizeEmail(undefined), null);
  assert.equal(normalizeEmail({ a: 1 }), null);
  assert.equal(normalizeEmail(["a@b.c"]), null);
});
