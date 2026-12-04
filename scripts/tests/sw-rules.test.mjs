import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

// Service Worker の判断ルール（ブラウザ向けのファイル）を、ブラウザと同じ形（self に SwRules を載せる）で読む。
// frontend は "type": "module" のため、require では読めない
const source = readFileSync(new URL("../../frontend/public/sw-rules.js", import.meta.url), "utf8");
const sandbox = { self: {}, URL };
vm.createContext(sandbox);
vm.runInContext(source, sandbox);
const SwRules = sandbox.self.SwRules;

const ORIGIN = "https://bousai.example.com";
const classify = (method, path, mode = "cors", origin = ORIGIN) =>
  SwRules.classifyRequest(method, path.startsWith("http") ? path : `${ORIGIN}${path}`, mode, origin);

const UUID = "123e4567-e89b-12d3-a456-426614174000";

test("保存してよい API の GET だけを「api」にする（要件2-3）", () => {
  for (const path of [
    "/api/config",
    "/api/auth/me",
    "/api/items",
    "/api/items?category_id=" + UUID,
    `/api/items/${UUID}`,
    "/api/categories",
    "/api/shopping",
    "/api/notifications",
    "/api/kiro/message",
    "/api/kiro/settings",
    "/api/disaster/settings",
    "/api/disaster/sufficiency",
    "/api/disaster/checklist",
    `/api/households/${UUID}`,
  ]) {
    assert.equal(classify("GET", path), "api", `保存するはず: ${path}`);
  }
});

test("許可リストにない API は保存しない（認証・OCR・移動コード・招待コード・出費など）", () => {
  for (const path of [
    "/api/auth/login",
    "/api/auth/register",
    "/api/auth/handoff",
    "/api/auth/handoff/redeem",
    "/api/ocr/scan",
    `/api/households/${UUID}/qr`,
    "/api/expenses/summary",
    "/api/deals",
    "/api/manifest.webmanifest",
    "/api/items/not-a-uuid",
    "/api/unknown",
    "/api/",
  ]) {
    assert.equal(classify("GET", path), "skip", `保存しないはず: ${path}`);
  }
});

test("書き込み（GET 以外）は、許可リストの API でも保存しない（要件2-2）", () => {
  for (const method of ["POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]) {
    assert.equal(classify(method, "/api/items"), "skip", method);
    assert.equal(classify(method, "/api/disaster/checklist"), "skip", method);
  }
  assert.equal(classify("post", "/api/items"), "skip");
});

test("画面の移動は navigate、画面の枠のファイルは shell", () => {
  assert.equal(classify("GET", "/", "navigate"), "navigate");
  assert.equal(classify("GET", "/disaster/sufficiency", "navigate"), "navigate");
  assert.equal(classify("GET", "/assets/index-abc123.js"), "shell");
  assert.equal(classify("GET", "/assets/index-abc123.css"), "shell");
  assert.equal(classify("GET", "/favicon.svg"), "shell");
});

test("外部のURL・Socket.io・Service Worker 自身・その他は触らない", () => {
  assert.equal(classify("GET", "https://example.org/assets/x.js"), "skip");
  assert.equal(classify("GET", "https://example.org/api/items"), "skip");
  assert.equal(classify("GET", "/socket.io/?EIO=4&transport=polling"), "skip");
  assert.equal(classify("GET", "/sw.js"), "skip");
  assert.equal(classify("GET", "/sw-rules.js"), "skip");
  assert.equal(classify("GET", "/some/data.json"), "skip");
  assert.equal(SwRules.classifyRequest("GET", "not a url", "cors", ORIGIN), "skip");
});

test("画面の枠の HTML から、読み込むファイルを取り出す（重複・クエリなし）", () => {
  const html =
    '<link rel="stylesheet" crossorigin href="/assets/index-AAA.css">' +
    '<script type="module" crossorigin src="/assets/index-BBB.js"></script>' +
    '<link rel="modulepreload" href="/assets/index-BBB.js">' +
    '<link rel="manifest" href="/api/manifest.webmanifest">' +
    '<script src="https://cdn.example.com/assets/x.js"></script>';
  // vm の中で作られた配列は、このファイルの Array とは別物なので、展開してから比べる
  assert.deepEqual([...SwRules.assetUrlsFromHtml(html)], ["/assets/index-AAA.css", "/assets/index-BBB.js"]);
  assert.deepEqual([...SwRules.assetUrlsFromHtml("<html></html>")], []);
});

test("キャッシュ名は、ログアウト時に消す対象（api）と、残す対象（shell）で分かれている", () => {
  assert.match(SwRules.API_CACHE, /^homestock-api-/);
  assert.match(SwRules.SHELL_CACHE, /^homestock-shell-/);
  assert.notEqual(SwRules.API_CACHE, SwRules.SHELL_CACHE);
});
