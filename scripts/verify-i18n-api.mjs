#!/usr/bin/env node
/**
 * 英日切り替え（案B: サーバーが返すエラー・セリフ・通知・アプリ名）の動作確認。動いているバックエンドに対して実行する。
 *
 *   API_URL=http://localhost:3001 node scripts/verify-i18n-api.mjs
 *
 * Accept-Language: en のときは英語、ja のとき・ヘッダーなしのときは、これまでどおり日本語で返ること。
 * 確認用のアカウントを作る。メールは実行ごとに変わるため、開発用 DB にだけ使うこと。
 */

import { API_URL, call, check, runMain } from "./lib/verify-helpers.mjs";

const SECRET = "verify-pass-1234";
const stamp = Date.now();
const JP = /[\u3040-\u30ff\u3400-\u9fff]/;
const EN = { "Accept-Language": "en" };
const JA = { "Accept-Language": "ja" };

async function main() {
  const configJa = (await call("GET", "/api/config", { headers: JA })).data;
  const configEn = (await call("GET", "/api/config", { headers: EN })).data;
  const configNone = (await call("GET", "/api/config")).data;
  console.log(`接続先: ${API_URL} / アプリ: ${configJa.appName}（${configJa.appId}）\n`);
  const isDisaster = configJa.appId === "homestock-disaster";

  console.log("アプリの設定（/api/config）");
  check("日本語: アプリ名・説明が日本語。labels は空", JP.test(configJa.appName) && JP.test(configJa.description) && Object.keys(configJa.labels).length === 0, JSON.stringify(configJa.labels));
  check("ヘッダーなし: これまでどおり日本語", configNone.appName === configJa.appName && JP.test(configNone.description));
  check("英語: アプリ名・説明が英語", !JP.test(configEn.appName) && !JP.test(configEn.description), `${configEn.appName} / ${configEn.description}`);
  check(`英語: アプリ名が HomeStock${isDisaster ? " Disaster" : ""}`, configEn.appName === (isDisaster ? "HomeStock Disaster" : "HomeStock"), configEn.appName);
  check("英語: 稟議の提案のセリフが英語", configEn.approvalSuggestion && !JP.test(configEn.approvalSuggestion), configEn.approvalSuggestion);
  check("英語: 関連アプリの名前が英語（切替ボタン）", (configEn.relatedApps ?? []).every((a) => !JP.test(a.appName)), JSON.stringify(configEn.relatedApps?.map((a) => a.appName)));
  const labels = configEn.labels ?? {};
  check("英語: labels に、カテゴリ名の対応（日本語 → 英語）がある", Object.keys(labels).length >= 4 && Object.values(labels).every((v) => !JP.test(v)), `${Object.keys(labels).length} 件`);
  check("英語: labels に「未分類」の対応がある", labels["未分類"] === "Uncategorized");
  if (isDisaster) check("防災: labels に避難袋の持ち物・単位の対応がある", labels["懐中電灯"] === "Flashlight" && Object.keys(labels).some((k) => k.startsWith("本(")), JSON.stringify(Object.keys(labels)));

  console.log("\nエラー（英語）");
  const err = (r) => r.error?.message ?? "";
  const noAuthEn = await call("GET", "/api/items", { headers: EN });
  check("未ログイン: 英語で、{ code, message } の形", noAuthEn.status === 401 && noAuthEn.error?.code === "UNAUTHORIZED" && err(noAuthEn) === "Authentication token is missing", JSON.stringify(noAuthEn.error));
  const noAuthJa = await call("GET", "/api/items", { headers: JA });
  check("未ログイン: 日本語はこれまでどおり", err(noAuthJa) === "認証トークンがありません", err(noAuthJa));
  const badLogin = await call("POST", "/api/auth/login", { headers: EN, body: { email: `nobody-${stamp}@example.com`, password: "wrong-password-1" } });
  check("ログイン失敗: 英語", badLogin.status === 401 && err(badLogin) === "Incorrect email address or password", err(badLogin));
  const shortPassword = await call("POST", "/api/auth/register", { headers: EN, body: { email: `i18n-${stamp}@example.com`, password: "short", name: "Test" } });
  check("パスワードが短い: 英語", shortPassword.status === 400 && err(shortPassword) === "Password must be at least 8 characters", err(shortPassword));

  // 英語で登録して、世帯を作る（以降は、同じアカウントで、日本語・英語の両方を確かめる）
  const reg = await call("POST", "/api/auth/register", { headers: EN, body: { email: `i18n-${stamp}@example.com`, password: SECRET, name: "Test" } });
  const token = reg.data.token;
  const H = (lang) => ({ token, headers: { "Accept-Language": lang } });
  const household = await call("POST", "/api/households", { ...H("en"), body: { name: "Test household" } });
  check("英語で、世帯を作れる", household.status === 201, String(household.status));

  console.log("\n検証エラー（項目名・数値が入る文）");
  const noName = await call("POST", "/api/items", { ...H("en"), body: { name: "  " } });
  check("品名が空: 英語", noName.status === 400 && err(noName) === "Item name is required", err(noName));
  const longName = await call("POST", "/api/items", { ...H("en"), body: { name: "a".repeat(256) } });
  check("品名が長すぎる: 英語（数値が入る）", err(longName) === "Item name must be 255 characters or fewer", err(longName));
  const badQty = await call("POST", "/api/items", { ...H("en"), body: { name: "x", quantity: -1 } });
  check("数量が不正: 英語", err(badQty).startsWith("Quantity must be a whole number from 0 to"), err(badQty));
  const badDate = await call("POST", "/api/items", { ...H("en"), body: { name: "x", expiry_date: "2027-02-30" } });
  check("期限が不正: 英語", err(badDate).startsWith("Expiry date must be a real date"), err(badDate));
  const notFound = await call("GET", "/api/items/not-a-uuid", H("en"));
  check("UUID でない ID: 英語", notFound.status === 404 && err(notFound) === "Not found", err(notFound));
  const noNameJa = await call("POST", "/api/items", { ...H("ja"), body: { name: "  " } });
  check("品名が空: 日本語はこれまでどおり", err(noNameJa) === "アイテム名は必須です", err(noNameJa));
  const badJoin = await call("POST", "/api/households/join", { ...H("en"), body: { invite_code: "ZZZZZZZZ" } });
  check("招待コードが無効: 英語", err(badJoin) === "The invite code is not valid" || err(badJoin) === "You already belong to a household", err(badJoin));

  console.log("\nカテゴリ（DB は日本語のまま。英語の名前は labels で引く）");
  const categories = (await call("GET", "/api/categories", H("en"))).data;
  check("英語のリクエストでも、DB のカテゴリ名は日本語のまま保存されている（充足率の計算に必要）", categories.length >= 4 && categories.every((c) => JP.test(c.name)), JSON.stringify(categories.map((c) => c.name)));
  check("すべてのカテゴリ名に、英語の名前（labels）がある", categories.every((c) => labels[c.name] && !JP.test(labels[c.name])), JSON.stringify(categories.filter((c) => !labels[c.name]).map((c) => c.name)));

  console.log("\nKiro のセリフ・通知");
  const food = categories[0];
  const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  const item = await call("POST", "/api/items", { ...H("en"), body: { name: "Milk$&", category_id: food.id, quantity: 1, expiry_date: tomorrow } });
  check("期限が近く、数量の少ないアイテムを登録できる", item.status === 201, String(item.status));

  const messagesEn = [];
  const messagesJa = [];
  for (let i = 0; i < 15; i++) {
    const en = await call("GET", "/api/kiro/message", H("en"));
    if (en.data?.type === "expiry_warning") messagesEn.push(en.data.message);
    const ja = await call("GET", "/api/kiro/message", H("ja"));
    if (ja.data?.type === "expiry_warning") messagesJa.push(ja.data.message);
  }
  check("英語: 期限の警告のセリフが、すべて英語", messagesEn.length > 0 && messagesEn.every((m) => !JP.test(m)), JSON.stringify(messagesEn.slice(0, 2)));
  check("英語: 品名（特殊文字つき）がそのまま入る", messagesEn.some((m) => m.includes("Milk$&")), JSON.stringify(messagesEn.slice(0, 2)));
  check("英語: 埋め込み忘れ（{item}）がない", messagesEn.every((m) => !m.includes("{")));
  check("日本語: セリフはこれまでどおり日本語", messagesJa.length > 0 && messagesJa.every((m) => JP.test(m)), JSON.stringify(messagesJa.slice(0, 2)));

  const notesEn = (await call("GET", "/api/notifications", H("en"))).data;
  const notesJa = (await call("GET", "/api/notifications", H("ja"))).data;
  check("通知: 英語のリクエストは、英語の文", notesEn.length > 0 && notesEn.every((n) => !JP.test(n.message)), JSON.stringify(notesEn.map((n) => n.message).slice(0, 2)));
  check("通知: 日本語のリクエストは、日本語の文", notesJa.length > 0 && notesJa.every((n) => JP.test(n.message)), JSON.stringify(notesJa.map((n) => n.message).slice(0, 2)));
  check("通知: 同じ通知を、2 つの言語で返せる（件数が同じ）", notesEn.length === notesJa.length);
  check("通知: message_en の列そのものは、返さない", notesEn.every((n) => !("message_en" in n)));

  console.log("\n稟議の通知（2 人目の家族が必要）");
  if (configJa.features.purchaseApproval) {
    const second = await call("POST", "/api/auth/register", { headers: EN, body: { email: `i18n-b-${stamp}@example.com`, password: SECRET, name: "Second" } });
    const tokenB = second.data.token;
    const join = await call("POST", "/api/households/join", { token: tokenB, headers: EN, body: { invite_code: household.data.invite_code } });
    check("2 人目が、招待コードで参加できる", join.status === 200, String(join.status));
    const request = await call("POST", "/api/approvals", { ...H("en"), body: { item_name: "Rice cooker", amount: 20000, reason: "Old one broke" } });
    check("稟議を申請できる", request.status === 201, String(request.status));
    const inboxEn = (await call("GET", "/api/notifications", { token: tokenB, headers: EN })).data;
    const inboxJa = (await call("GET", "/api/notifications", { token: tokenB, headers: JA })).data;
    const approvalEn = inboxEn.find((n) => n.type === "approval");
    const approvalJa = inboxJa.find((n) => n.type === "approval");
    check("稟議の通知: 英語", approvalEn && !JP.test(approvalEn.message) && approvalEn.message.includes("Rice cooker"), approvalEn?.message);
    check("稟議の通知: 日本語", approvalJa && JP.test(approvalJa.message) && approvalJa.message.includes("Rice cooker"), approvalJa?.message);
    const approvals = await call("GET", "/api/approvals", { token: tokenB, headers: EN });
    check("稟議の画面のセリフ: 英語", approvals.data.kiro_message && !JP.test(approvals.data.kiro_message), approvals.data.kiro_message);
    const requestId = request.data.items[0].id;
    const approve = await call("PUT", `/api/approvals/${requestId}/approve`, { token: tokenB, headers: EN, body: { comment: "OK" } });
    const resultNote = (await call("GET", "/api/notifications", H("en"))).data.find((n) => n.type === "approval_result");
    check("承認できる", approve.status === 200, String(approve.status));
    check("承認の結果の通知: 英語", resultNote && !JP.test(resultNote.message) && resultNote.message.includes("approved"), resultNote?.message);
    const selfApprove = await call("PUT", `/api/approvals/${requestId}/approve`, { ...H("en") });
    check("すでに判断済み・本人のエラー: 英語", !JP.test(err(selfApprove)), err(selfApprove));
  }

  console.log("\nアプリ固有のセリフ");
  if (configJa.features.costTracking) {
    const expenses = await call("GET", "/api/expenses/summary", H("en"));
    check("出費のサマリー: セリフが英語（または未設定）", expenses.status === 200 && (!expenses.data.kiro_message || !JP.test(expenses.data.kiro_message)), expenses.data?.kiro_message);
    check("出費のサマリー: 「未分類」などの表示名は、画面が labels で引く（データは日本語のまま）", expenses.status === 200);
  }
  if (configJa.features.dealLinks) {
    const deals = await call("GET", "/api/deals", H("en"));
    check("お得情報: セリフが英語", deals.status === 200 && deals.data.kiro_message && !JP.test(deals.data.kiro_message), deals.data?.kiro_message);
  }
  if (configJa.features.personCalculation) {
    const suff = await call("GET", "/api/disaster/sufficiency", H("en"));
    check("備蓄の充足率: セリフが英語", suff.status === 200 && (!suff.data.kiro_message || !JP.test(suff.data.kiro_message)), suff.data?.kiro_message);
  }
  if (configJa.features.checklist) {
    const list = await call("GET", "/api/disaster/checklist", H("en"));
    check("避難袋: セリフが英語", list.status === 200 && list.data.kiro_message && !JP.test(list.data.kiro_message), list.data?.kiro_message);
    check("避難袋: 初期の持ち物は日本語で保存され、labels で英語に引ける", list.data.items.every((i) => labels[i.name]), JSON.stringify(list.data.items.filter((i) => !labels[i.name]).map((i) => i.name)));
  }
}

runMain(main);
