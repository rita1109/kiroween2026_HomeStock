#!/usr/bin/env node
/**
 * お得情報 API（/api/deals）の動作確認。動いているバックエンドに対して実行する。
 *
 *   API_URL=http://localhost:3001 node scripts/verify-deals-api.mjs
 *
 * - 機能フラグ（dealLinks）が有効なアプリ（おうちストック）では、仕様（.kiro/specs/deal-links）を確認する
 * - 無効なアプリ（防災）では、API が 404 になることを確認する
 *
 * 確認用のアカウントを 2 つ（別の世帯）作る。メールは実行ごとに変わるため、開発用 DB にだけ使うこと。
 */

import { API_URL, call, check, newUser, runMain } from "./lib/verify-helpers.mjs";

async function main() {
  const config = (await call("GET", "/api/config")).data;
  console.log(`接続先: ${API_URL} / アプリ: ${config.appName}（${config.appId}）\n`);
  const token = await newUser("a");

  if (!config.features.dealLinks) {
    console.log("機能フラグが無効なアプリ: すべて 404 になること");
    for (const [method, path] of [["GET", "/api/deals"], ["POST", "/api/deals"], ["DELETE", "/api/deals/00000000-0000-0000-0000-000000000000"]]) {
      const r = await call(method, path, { token, body: method === "POST" ? { name: "x", url: "https://example.com" } : undefined });
      check(`${method} ${path} → 404 NOT_FOUND`, r.status === 404 && r.error?.code === "NOT_FOUND", `status=${r.status}`);
    }
    return;
  }

  const add = (body, headers, tk = token) => call("POST", "/api/deals", { token: tk, body, headers });
  const list = async (tk = token) => (await call("GET", "/api/deals", { token: tk })).data;

  console.log("登録（要件1）");
  const first = await list();
  check("最初は 0 件で、Kiro のセリフが返る", first.items.length === 0 && typeof first.kiro_message === "string" && first.kiro_message.length > 0, JSON.stringify(first));

  const created = await add({ name: "近所のスーパー", url: "https://Example.com/flyer", icon: "🛒" });
  check("名前・URL・アイコンで追加できる（201）。URL は整えて保存される", created.status === 201 && created.data.items[0]?.url === "https://example.com/flyer" && created.data.items[0]?.icon === "🛒", JSON.stringify(created.data ?? created.error));

  const noIcon = await add({ name: "アイコンなし", url: "https://example.com/noicon" });
  check("アイコンを省略すると既定のアイコンになる", noIcon.status === 201 && noIcon.data.items.find((i) => i.name === "アイコンなし")?.icon === "🛒");

  for (const [label, body] of [
    ["名前が空", { name: "", url: "https://example.com/a" }],
    ["名前が空白だけ", { name: "   ", url: "https://example.com/a" }],
    ["名前が 101 文字", { name: "あ".repeat(101), url: "https://example.com/a" }],
    ["名前がない", { url: "https://example.com/a" }],
    ["URL がない", { name: "x" }],
    ["URL が javascript:", { name: "x", url: "javascript:alert(1)" }],
    ["URL が data:", { name: "x", url: "data:text/html,<script>alert(1)</script>" }],
    ["URL が file:", { name: "x", url: "file:///etc/passwd" }],
    ["URL が認証情報つき", { name: "x", url: "https://user:pass@example.com" }], // security-gate:ignore 拒否されることを確かめるための偽の例
    ["URL が 501 文字以上", { name: "x", url: `https://example.com/${"a".repeat(500)}` }],
    ["URL が文字列でない", { name: "x", url: 123 }],
    ["アイコンが長すぎる", { name: "x", url: "https://example.com/b", icon: "あいうえお" }],
  ]) {
    const r = await add(body);
    check(`${label} → VALIDATION_ERROR`, r.status === 400 && r.error?.code === "VALIDATION_ERROR", `status=${r.status}`);
  }
  check("不正な登録は、一覧に影響しない", (await list()).items.length === 2);

  const dup = await add({ name: "同じ URL", url: "https://EXAMPLE.com/flyer" });
  check("同じ URL（書き方が違っても）は CONFLICT。二重に登録されない", dup.status === 409 && dup.error?.code === "CONFLICT" && (await list()).items.length === 2, `status=${dup.status}`);

  const key = `verify-${Date.now()}`;
  await add({ name: "再送テスト", url: "https://example.com/retry" }, { "Idempotency-Key": key });
  await add({ name: "再送テスト", url: "https://example.com/retry" }, { "Idempotency-Key": key });
  check("同じ冪等性キーの再送で、二重に登録されない", (await list()).items.length === 3);

  console.log("\n件数の上限（要件1-5）");
  const results = [];
  for (let i = 0; i < 29; i++) results.push(await add({ name: `サイト${i}`, url: `https://example.com/limit/${i}` }));
  const limited = results.filter((r) => r.status === 201).length;
  const over = results.find((r) => r.status === 400);
  check("30 件に達するまで追加でき、それ以降は VALIDATION_ERROR", limited === 27 && !!over && over.error?.code === "VALIDATION_ERROR", `追加できた数=${limited}`);
  check("上限を超えて登録されていない", (await list()).items.length === 30);

  console.log("\n一覧・削除と世帯の分離（要件2）");
  const target = (await list()).items.find((i) => i.name === "近所のスーパー");
  const tokenB = await newUser("b");
  check("他の世帯の一覧に、自分のサイトが出ない", (await list(tokenB)).items.length === 0);
  check("他の世帯のサイトは削除できない（404）", (await call("DELETE", `/api/deals/${target.id}`, { token: tokenB })).status === 404);
  check("削除されていない", (await list()).items.some((i) => i.id === target.id));
  check("形式が不正な ID は 404（500 にならない）", (await call("DELETE", "/api/deals/not-a-uuid", { token })).status === 404);
  const removed = await call("DELETE", `/api/deals/${target.id}`, { token });
  check("自分の世帯のサイトは削除できる", removed.status === 200 && removed.data.items.length === 29 && !removed.data.items.some((i) => i.id === target.id));
  check("もう一度削除すると 404", (await call("DELETE", `/api/deals/${target.id}`, { token })).status === 404);
  check("削除して空きができたら、また追加できる", (await add({ name: "空きができた", url: "https://example.com/again" })).status === 201);

  const loginRequired = await call("GET", "/api/deals");
  check("ログインなしでは使えない（401）", loginRequired.status === 401);
}

runMain(main);
