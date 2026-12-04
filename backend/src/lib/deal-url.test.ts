import { test } from "node:test";
import assert from "node:assert/strict";
import { displayHost, MAX_URL_LENGTH, normalizeDealUrl } from "./deal-url.js";

test("http と https の正しい URL を通す。整えた値を返す", () => {
  assert.equal(normalizeDealUrl("https://example.com"), "https://example.com/");
  assert.equal(normalizeDealUrl("  https://Example.COM/path?x=1#top  "), "https://example.com/path?x=1#top");
  assert.equal(normalizeDealUrl("http://example.com:8080/a"), "http://example.com:8080/a");
});

test("javascript: や data: などは通さない（リンクを押した人のブラウザでスクリプトが動くのを防ぐ）", () => {
  for (const bad of [
    "javascript:alert(1)",
    "JavaScript:alert(1)",
    " javascript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "file:///etc/passwd",
    "ftp://example.com",
    "vbscript:msgbox(1)",
    "//example.com",
    "mailto:a@example.com",
  ]) {
    assert.equal(normalizeDealUrl(bad), null, `通さないはず: ${bad}`);
  }
});

test("認証情報つき・空白や制御文字を含む・ホスト名がない URL は通さない", () => {
  assert.equal(normalizeDealUrl("https://user:pass@example.com"), null); // security-gate:ignore 拒否されることを確かめるための偽の例
  assert.equal(normalizeDealUrl("https://user@example.com"), null);
  assert.equal(normalizeDealUrl("https://exa mple.com"), null);
  assert.equal(normalizeDealUrl("https://example.com/\nfoo"), null);
  assert.equal(normalizeDealUrl("https://example.com/\u0000"), null);
  assert.equal(normalizeDealUrl("https://"), null);
  assert.equal(normalizeDealUrl("https:///"), null);
});

test("空・長すぎる・文字列でない値は通さない", () => {
  assert.equal(normalizeDealUrl(""), null);
  assert.equal(normalizeDealUrl("   "), null);
  assert.equal(normalizeDealUrl(null), null);
  assert.equal(normalizeDealUrl(undefined), null);
  assert.equal(normalizeDealUrl(123), null);
  assert.equal(normalizeDealUrl({ toString: () => "https://example.com" }), null);
  const tooLong = `https://example.com/${"a".repeat(MAX_URL_LENGTH)}`;
  assert.equal(normalizeDealUrl(tooLong), null);
  const justFits = `https://example.com/${"a".repeat(MAX_URL_LENGTH - "https://example.com/".length)}`;
  assert.equal(normalizeDealUrl(justFits), justFits);
});

test("同じサイトの書き方の違いは、同じ値に揃う（重複の判定に使う）", () => {
  assert.equal(normalizeDealUrl("https://EXAMPLE.com"), normalizeDealUrl("https://example.com/"));
});

test("画面に出すドメイン（www. は省く）", () => {
  assert.equal(displayHost("https://www.example.com/a?b=1"), "example.com");
  assert.equal(displayHost("https://shop.example.co.jp/"), "shop.example.co.jp");
  assert.equal(displayHost("not a url"), null);
});
