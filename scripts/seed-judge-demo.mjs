#!/usr/bin/env node
/**
 * 審査員（テストする人）用のアカウントと、テストデータを作る。2 つのアプリに、同じ 2 つのアカウントで入れる。
 *
 *   JUDGE_PASSWORD=<パスワード> \
 *   API_HOME=https://home.<IP>.sslip.io API_DISASTER=https://bousai.<IP>.sslip.io \
 *   SEED_ALLOW_REMOTE=1 node scripts/seed-judge-demo.mjs
 *
 * 作るもの:
 *   - アカウント 2 つ（judge@homestock.example / judge2@homestock.example。どちらも同じパスワード）
 *     2 人目は、稟議（購入の承認）を 1 人で試せるようにするため。同じ世帯に入れる（承認は、申請した本人以外が行う）
 *   - 各アプリに、世帯と、見栄えのするテストデータ（在庫・買い物メモ・お得情報・前月の購入・備蓄の設定・避難袋のチェック・承認待ちの稟議）
 *   - 英語のリクエストで作る（通知が、英語でも日本語でも読める形で保存される）
 * 何度実行しても安全: すでにあるアカウント・世帯・在庫は、作り直さない（在庫がすでにあれば、データを足さない）。
 *
 * パスワードは、リポジトリに書かない（環境変数で渡す）。公開サーバーに作るときは SEED_ALLOW_REMOTE=1 が要る。
 */
import { call, check, runMain } from "./lib/verify-helpers.mjs";

const PASSWORD = process.env.JUDGE_PASSWORD;
if (!PASSWORD || PASSWORD.length < 8) {
  console.error("JUDGE_PASSWORD（8 文字以上）を、環境変数で指定してください。");
  process.exit(1);
}
const APPS = {
  home: (process.env.API_HOME ?? "http://localhost:3001").replace(/\/$/, ""),
  disaster: (process.env.API_DISASTER ?? "http://localhost:3002").replace(/\/$/, ""),
};
// 手元のネットワーク以外（公開サーバー）に作るときは、SEED_ALLOW_REMOTE=1 を、はっきり付けた場合だけ許す
// （共通部品の確認は API_URL しか見ないので、このスクリプトの接続先も、ここで確かめる）
for (const base of Object.values(APPS)) {
  const host = new URL(base).hostname;
  const local = host === "localhost" || /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host) || !host.includes(".");
  if (!local && process.env.SEED_ALLOW_REMOTE !== "1") {
    console.error(`接続先 ${host} は手元のネットワークではないため、中止しました（公開サーバーに作るときは SEED_ALLOW_REMOTE=1）。`);
    process.exit(1);
  }
}
const USERS = [
  { email: "judge@homestock.example", name: "Judge One" },
  { email: "judge2@homestock.example", name: "Judge Two" },
];
const EN = { "Accept-Language": "en" };

const daysFromNow = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const lastMonth = (() => {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-15`;
})();

/** アカウントを作る。すでにあれば、ログインする */
async function ensureUser(base, user) {
  const reg = await call("POST", "/api/auth/register", { base, headers: EN, body: { email: user.email, password: PASSWORD, name: user.name } });
  if (reg.status === 201) return { token: reg.data.token, created: true };
  if (reg.status !== 409) throw new Error(`登録に失敗: ${reg.status} ${reg.error?.message}`);
  const login = await call("POST", "/api/auth/login", { base, headers: EN, body: { email: user.email, password: PASSWORD } });
  if (login.status !== 200) throw new Error(`ログインに失敗（すでにあるアカウントのパスワードが違う？）: ${login.status} ${login.error?.message}`);
  return { token: login.data.token, created: false };
}

async function seedApp(appKey) {
  const base = APPS[appKey];
  const config = (await call("GET", "/api/config", { base, headers: EN })).data;
  console.log(`\n【${config.appName}】 ${base}`);
  const isDisaster = config.features.personCalculation;

  const [{ token: a }, { token: b }] = [await ensureUser(base, USERS[0]), await ensureUser(base, USERS[1])];
  const A = { base, token: a, headers: EN };
  const B = { base, token: b, headers: EN };

  // 世帯: 1 人目が作り、2 人目が招待コードで入る
  let me = (await call("GET", "/api/auth/me", A)).data;
  let household;
  if (!me.household_id) {
    household = await call("POST", "/api/households", { ...A, body: { name: isDisaster ? "Judge Family (Disaster)" : "Judge Family" } });
    check("世帯を作った", household.status === 201, String(household.status));
    household = household.data;
  } else {
    household = (await call("GET", `/api/households/${me.household_id}`, A)).data;
    console.log("  世帯は、すでにあります");
  }
  const meB = (await call("GET", "/api/auth/me", B)).data;
  if (!meB.household_id) {
    const join = await call("POST", "/api/households/join", { ...B, body: { invite_code: household.invite_code } });
    check("2 人目が、招待コードで世帯に入った", join.status === 200, String(join.status));
  }

  const existing = (await call("GET", "/api/items", A)).data;
  if (existing.length > 0) {
    console.log(`  在庫がすでにあるので、テストデータは足しません（${existing.length} 件）`);
    return;
  }

  const categories = (await call("GET", "/api/categories", A)).data.sort((x, y) => x.sort_order - y.sort_order);
  const cat = (i) => categories[i]?.id;
  const addItem = async (body) => {
    const r = await call("POST", "/api/items", { ...A, body });
    if (r.status !== 201) throw new Error(`アイテムの登録に失敗: ${body.name} ${r.status} ${r.error?.message}`);
  };

  if (!isDisaster) {
    // 食べ物 / 服 / 家具 / 事務用品（設定の並び順）
    await addItem({ name: "Milk 1 L", category_id: cat(0), quantity: 2, price: 198, expiry_date: daysFromNow(2) });
    await addItem({ name: "Bread", category_id: cat(0), quantity: 1, price: 148, expiry_date: daysFromNow(1) });
    await addItem({ name: "Rice 5 kg", category_id: cat(0), quantity: 1, price: 2280 });
    await addItem({ name: "Instant noodles", category_id: cat(0), quantity: 6, price: 128, expiry_date: daysFromNow(120) });
    await addItem({ name: "White T-shirt", category_id: cat(1), quantity: 3, price: 1490, purchased_at: lastMonth });
    await addItem({ name: "Hoodie", category_id: cat(1), quantity: 1, price: 3990 });
    await addItem({ name: "Desk lamp", category_id: cat(2), quantity: 1, price: 3480 });
    await addItem({ name: "Cushion", category_id: cat(2), quantity: 2, price: 1280, purchased_at: lastMonth });
    await addItem({ name: "Robot vacuum (large purchase)", category_id: cat(2), quantity: 1, price: 35000 });
    await addItem({ name: "Ballpoint pens", category_id: cat(3), quantity: 5, price: 110 });
    for (const [name, note] of [["Eggs", "Free-range if on sale"], ["Dish soap", null]]) await call("POST", "/api/shopping", { ...A, body: { name, note } });
    if (config.features.dealLinks) {
      for (const [name, url, icon] of [["Neighborhood flyer (example)", "https://example.com/flyer", "🛒"], ["Daily goods in bulk (example)", "https://example.com/daily", "🧴"]]) {
        await call("POST", "/api/deals", { ...A, body: { name, url, icon } });
      }
    }
  } else {
    // 水 / 食料 / 医薬品 / 衛生用品（設定の並び順）。人数 4 人 × 7 日で、充足率に差が出るようにする
    await call("PUT", "/api/disaster/settings", { ...A, body: { member_count: 4, target_days: 7 } });
    await addItem({ name: "Bottled water 500 ml", category_id: cat(0), quantity: 90, price: 100 });
    await addItem({ name: "Alpha rice (emergency meals)", category_id: cat(1), quantity: 30, price: 300, expiry_date: daysFromNow(400) });
    await addItem({ name: "Canned mackerel", category_id: cat(1), quantity: 8, price: 250, expiry_date: daysFromNow(6) });
    await addItem({ name: "Bandages", category_id: cat(2), quantity: 1, price: 300 });
    await addItem({ name: "Portable toilets", category_id: cat(3), quantity: 20, price: 100 });
    for (const [name, note] of [["Batteries", "AA x 8"]]) await call("POST", "/api/shopping", { ...A, body: { name, note } });
    const list = (await call("GET", "/api/disaster/checklist", A)).data;
    for (const item of list.items.slice(0, 4)) await call("PUT", `/api/disaster/checklist/${item.id}`, { ...A, body: { is_checked: true } });
  }

  // 稟議: 1 人目が申請し、2 人目が承認待ちとして見られる（承認は、申請者以外が行う）
  if (config.features.purchaseApproval) {
    const request = isDisaster
      ? { item_name: "Water (case of 24)", amount: 12000, reason: "Stock is low for the target of 7 days" }
      : { item_name: "Washing machine", amount: 80000, reason: "The old one is broken" };
    const r = await call("POST", "/api/approvals", { ...A, body: request });
    check("承認待ちの稟議を 1 件作った（2 人目の画面に出る）", r.status === 201, String(r.status));
  }

  // 通知を作っておく（開いたときに、すぐ出る）
  const notes = (await call("GET", "/api/notifications", A)).data;
  console.log(`  通知: ${notes.length} 件 / 在庫: ${(await call("GET", "/api/items", A)).data.length} 件`);
}

async function main() {
  for (const key of ["home", "disaster"]) await seedApp(key);
  console.log("\nアカウント:");
  for (const u of USERS) console.log(`  ${u.email}（パスワードは、指定したもの）`);
}

runMain(main);
