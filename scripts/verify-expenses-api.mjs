#!/usr/bin/env node
/**
 * 出費サマリー API（/api/expenses/*）と、購入履歴の記録の動作確認。動いているバックエンドに対して実行する。
 *
 *   API_URL=http://localhost:3001 node scripts/verify-expenses-api.mjs
 *
 * - 機能フラグ（costTracking）が有効なアプリ（おうちストック）では、仕様（.kiro/specs/expense-summary）を確認する
 * - 無効なアプリ（防災）では、API が 404 になることを確認する
 *
 * 確認用のアカウントを 2 つ（別の世帯）作る。メールは実行ごとに変わるため、開発用 DB にだけ使うこと。
 * 本番構成の確認には HOST_HEADER を使える（scripts/lib/verify-helpers.mjs を参照）。
 */

import { API_URL, call, check, newUser, runMain } from "./lib/verify-helpers.mjs";

const pad = (n) => String(n).padStart(2, "0");
const monthOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
const now = new Date();
const thisMonth = monthOf(now);
const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 15);
const lastMonth = monthOf(prevDate);
const lastMonthDay = `${lastMonth}-15`;
const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
const tomorrowText = `${tomorrow.getFullYear()}-${pad(tomorrow.getMonth() + 1)}-${pad(tomorrow.getDate())}`;

async function main() {
  const config = (await call("GET", "/api/config")).data;
  console.log(`接続先: ${API_URL} / アプリ: ${config.appName}（${config.appId}）\n`);
  const token = await newUser("a");

  if (!config.features.costTracking) {
    console.log("機能フラグが無効なアプリ: すべて 404 になること");
    for (const path of ["/api/expenses/summary", "/api/expenses/by-category", `/api/expenses/summary?period=${thisMonth}`]) {
      const r = await call("GET", path, { token });
      check(`GET ${path} → 404 NOT_FOUND`, r.status === 404 && r.error?.code === "NOT_FOUND", `status=${r.status}`);
    }
    return;
  }

  const categories = (await call("GET", "/api/categories", { token })).data;
  const food = categories[0];
  const other = categories[1];
  const summary = async (period, tk = token) => (await call("GET", `/api/expenses/summary${period ? `?period=${period}` : ""}`, { token: tk })).data;
  const addItem = (body, headers) => call("POST", "/api/items", { token, body, headers });

  console.log("月別サマリー（要件2）");
  const empty = await summary();
  check("記録がなければ 0 円・0 件。月を省略すると今月", empty.period === thisMonth && empty.total === 0 && empty.count === 0, JSON.stringify(empty));
  check("前月が 0 円なら増減率は null（前月のデータなし）", empty.change.rate === null && empty.previous.period === lastMonth);
  check("記録がないときも Kiro のセリフが返る", typeof empty.kiro_message === "string" && empty.kiro_message.length > 0, String(empty.kiro_message));
  for (const bad of ["2026-13", "2026-1", "abc", "2026-12-01", "1999-01"]) {
    const r = await call("GET", `/api/expenses/summary?period=${bad}`, { token });
    check(`月 "${bad}" は VALIDATION_ERROR`, r.status === 400 && r.error?.code === "VALIDATION_ERROR", `status=${r.status}`);
  }
  check("by-category も不正な月は VALIDATION_ERROR", (await call("GET", "/api/expenses/by-category?period=x", { token })).status === 400);

  console.log("\n記録（要件1）");
  const milk = (await addItem({ name: "牛乳", category_id: food.id, quantity: 2, price: 198 })).data;
  let s = await summary();
  check("金額つきで登録すると 単価 × 数量 が記録される（198 × 2 = 396）", s.total === 396 && s.count === 1, JSON.stringify(s));
  await addItem({ name: "金額なし", category_id: food.id, quantity: 1 });
  await addItem({ name: "金額0", category_id: food.id, quantity: 1, price: 0 });
  s = await summary();
  check("金額が未入力・0 のときは記録されない", s.total === 396 && s.count === 1);

  const key = `verify-${Date.now()}`;
  await addItem({ name: "再送テスト", category_id: other.id, quantity: 1, price: 500 }, { "Idempotency-Key": key });
  await addItem({ name: "再送テスト", category_id: other.id, quantity: 1, price: 500 }, { "Idempotency-Key": key });
  s = await summary();
  check("同じ冪等性キーの再送で、二重に記録されない", s.total === 896 && s.count === 2, JSON.stringify(s));

  const bad = [
    ["単価が小数", { price: 1.5 }],
    ["単価が文字列", { price: "abc" }],
    ["単価が負", { price: -1 }],
    ["単価が大きすぎる", { price: 100_000_000 }],
    ["購入日が未来", { price: 100, purchased_at: tomorrowText }],
    ["購入日が実在しない", { price: 100, purchased_at: "2026-02-30" }],
    ["合計が DB の上限を超える", { price: 9_000_000, quantity: 1000 }],
  ];
  for (const [label, extra] of bad) {
    const r = await addItem({ name: "不正", category_id: food.id, quantity: 1, ...extra });
    check(`${label} → VALIDATION_ERROR（アイテムも作られない）`, r.status === 400 && r.error?.code === "VALIDATION_ERROR", `status=${r.status}`);
  }
  s = await summary();
  check("不正な登録は、出費に影響しない", s.total === 896 && s.count === 2);

  console.log("\n前月との比較・在庫の変更に影響されないこと（要件1-4, 1-5, 2-2）");
  const old = await addItem({ name: "先月の買い物", category_id: other.id, quantity: 1, price: 1000, purchased_at: lastMonthDay });
  check("購入日を指定して登録できる（デモデータ用）", old.status === 201);
  const lastMonthSummary = await summary(lastMonth);
  check("先月の合計 1000 円", lastMonthSummary.total === 1000 && lastMonthSummary.count === 1, JSON.stringify(lastMonthSummary));
  s = await summary();
  check("前月比: 今月 896 − 先月 1000 = −104、率 −10.4%", s.previous.total === 1000 && s.change.amount === -104 && s.change.rate === -0.104, JSON.stringify(s.change));
  check("前月との比較をセリフにできる（減った）", typeof s.kiro_message === "string" && !/\{\w+\}/.test(s.kiro_message), String(s.kiro_message));

  await call("PUT", `/api/items/${milk.id}`, { token, body: { quantity: 0, price: 9999 } });
  s = await summary();
  check("在庫数・金額を編集しても、履歴の金額は変わらない", s.total === 896);
  await call("DELETE", `/api/items/${milk.id}`, { token });
  s = await summary();
  check("アイテムを削除しても、出費は変わらない", s.total === 896 && s.count === 2, JSON.stringify(s));
  const del = await call("DELETE", `/api/categories/${food.id}`, { token });
  const cats = (await call("GET", "/api/expenses/by-category", { token })).data;
  check("カテゴリを削除しても、記録時のカテゴリ名で集計される", del.status < 300 && cats.categories.some((c) => c.name === food.name), `delete=${del.status} ${JSON.stringify(cats.categories)}`);

  console.log("\nカテゴリ別・上位5件（要件3）");
  for (const [name, price] of [["A", 300], ["B", 1200], ["C", 50], ["D", 800], ["E", 2000]]) {
    await addItem({ name: `高額${name}`, category_id: other.id, quantity: 1, price });
  }
  s = await summary();
  check("上位は 5 件までで、金額の大きい順", s.top.length === 5 && s.top.every((t, i) => i === 0 || s.top[i - 1].price >= t.price), JSON.stringify(s.top.map((t) => t.price)));
  check("先頭は最も高い買い物（2000）", s.top[0].price === 2000 && s.top[0].name === "高額E" && /^\d{4}-\d{2}-\d{2}$/.test(s.top[0].date));
  const byCat = (await call("GET", "/api/expenses/by-category", { token })).data;
  const sum = byCat.categories.reduce((acc, c) => acc + c.amount, 0);
  const ratioSum = byCat.categories.reduce((acc, c) => acc + c.ratio, 0);
  check("カテゴリ別の合計が全体の合計と一致し、割合の合計は約 100%", sum === byCat.total && byCat.total === s.total && Math.abs(ratioSum - 1) < 0.01, JSON.stringify(byCat));
  check("金額の多い順に並ぶ", byCat.categories.every((c, i) => i === 0 || byCat.categories[i - 1].amount >= c.amount));

  console.log("\n世帯の分離（要件2-5）");
  const tokenB = await newUser("b");
  const sb = await summary(undefined, tokenB);
  check("他の世帯の履歴は混ざらない", sb.total === 0 && sb.count === 0 && sb.top.length === 0, JSON.stringify(sb));
}

runMain(main);
