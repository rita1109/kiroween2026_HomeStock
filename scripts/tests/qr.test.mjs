import { test } from "node:test";
import assert from "node:assert/strict";
import { extractInviteCode, joinPath } from "../../frontend/src/lib/qr.ts";

test("招待URLから招待コードを取り出す（要件1-3）", () => {
  assert.equal(extractInviteCode("https://home.example.com/join?code=AbC12345"), "AbC12345");
  assert.equal(extractInviteCode("http://172.28.37.127:5173/join?code=Zz9Yy8Xx"), "Zz9Yy8Xx");
  assert.equal(extractInviteCode("https://home.example.com/join/?code=AbC12345&utm=x"), "AbC12345");
  assert.equal(extractInviteCode("  https://home.example.com/join?code=AbC12345  \n"), "AbC12345");
});

test("招待コードだけの文字列も受け付ける（要件2-3, 3-1）", () => {
  assert.equal(extractInviteCode("AbC12345"), "AbC12345");
  assert.equal(extractInviteCode(" AbC12345 "), "AbC12345");
});

test("招待用ではない URL は受け付けない（別のパス・コードなし）", () => {
  assert.equal(extractInviteCode("https://example.com/"), null);
  assert.equal(extractInviteCode("https://example.com/login?code=AbC12345"), null);
  assert.equal(extractInviteCode("https://example.com/join"), null);
  assert.equal(extractInviteCode("https://example.com/join?code="), null);
  assert.equal(extractInviteCode("https://example.com/joinus?code=AbC12345"), null);
});

test("危険な文字列からは、何も取り出さない（読み取った内容へは移動しない・要件2-1, 2-2）", () => {
  for (const bad of [
    "javascript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "https://example.com/join?code=<script>alert(1)</script>",
    "https://example.com/join?code=AbC1234;rm -rf",
    "https://example.com/join?code=../../etc/passwd",
    "ab",
    "AbC12", // 5 文字（短すぎる）
    "a".repeat(21),
    "AbC 1234",
    "AbC-1234",
    "",
    "   ",
  ]) {
    assert.equal(extractInviteCode(bad), null, `受け付けないはず: ${bad}`);
  }
  assert.equal(extractInviteCode("AbC123"), "AbC123"); // 6 文字は下限ちょうどで通る
});

test("長すぎる入力・値がない場合は null（例外にしない）", () => {
  assert.equal(extractInviteCode("a".repeat(5000)), null);
  assert.equal(extractInviteCode(undefined), null);
  assert.equal(extractInviteCode(null), null);
});

test("移動先は、アプリ内の /join に固定される（URL をそのまま使わない）", () => {
  assert.equal(joinPath("AbC12345"), "/join?code=AbC12345");
  assert.ok(joinPath("AbC12345").startsWith("/join?code="));
});
