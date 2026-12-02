import { test } from "node:test";
import assert from "node:assert/strict";
import { generateHandoffCode, hashHandoffCode, isWellFormedCode } from "./handoff.js";

test("コードは 43 文字で、毎回違う", () => {
  const a = generateHandoffCode();
  const b = generateHandoffCode();
  assert.match(a, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(a, b);
});

test("ハッシュは同じ入力で同じ、元のコードとは別物の 64 文字", () => {
  const code = generateHandoffCode();
  assert.equal(hashHandoffCode(code), hashHandoffCode(code));
  assert.match(hashHandoffCode(code), /^[0-9a-f]{64}$/);
  assert.notEqual(hashHandoffCode(code), code);
  assert.notEqual(hashHandoffCode(code), hashHandoffCode(generateHandoffCode()));
});

test("形式の検証: 正しいコードだけを通す", () => {
  assert.equal(isWellFormedCode(generateHandoffCode()), true);
  for (const bad of ["", "short", "a".repeat(42), "a".repeat(44), `${"a".repeat(42)}!`, `${"a".repeat(42)} `, null, undefined, 123, {}]) {
    assert.equal(isWellFormedCode(bad), false, `不正なはず: ${String(bad)}`);
  }
});
