#!/usr/bin/env node
/**
 * 2 つのアプリの主な画面を、3 つのテーマ（dark / light / kiro）で撮影する（スマホ幅 390px）。
 * 画面の見た目の確認（色・崩れ・コントラスト）と、デモ動画・説明用の素材に使う。
 *
 *   podman run --rm --network host -v <リポジトリ>/scripts/browser:/work/browser:ro -v <出力先>:/shots hs-playwright node /work/browser/screenshots.mjs
 *
 * 確認用のアカウントとデータを作る（開発用の DB にだけ使うこと）。
 */
import { DISASTER, HOME, api, launch, signUp } from "./lib.mjs";

const OUT = process.env.OUT_DIR ?? "/shots";
const THEMES = ["dark", "light", "kiro"];
const browser = await launch();

const pad = (n) => String(n).padStart(2, "0");
const lastMonth = (() => {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-15`;
})();

/** そのアプリにアカウントを作り、見栄えのするデータを入れて、トークンを返す */
async function prepare(base, label, fill) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(`${base}/login`);
  await page.getByRole("button", { name: /ログイン/ }).first().waitFor();
  const { token } = await signUp(page, label);
  const categories = (await api(page, "GET", "/api/categories", { token })).data;
  await fill(page, token, Object.fromEntries(categories.map((c) => [c.name, c.id])));
  await context.close();
  return token;
}

async function shoot(base, token, theme, name, path, ready) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  await context.addInitScript(
    ({ token, theme }) => {
      localStorage.setItem("token", token);
      localStorage.setItem("homestock-theme", theme);
    },
    { token, theme }
  );
  const page = await context.newPage();
  await page.goto(`${base}${path}`);
  await ready(page);
  await page.waitForTimeout(1200);
  const file = `${OUT}/${name}-${theme}.png`;
  await page.screenshot({ path: file, fullPage: true });
  console.log(`撮影: ${file}`);
  await context.close();
}

const text = (t) => (page) => page.getByText(t).first().waitFor({ timeout: 15000 });

// ── おうちストック ──
const homeToken = await prepare(HOME, "h", async (page, token, cat) => {
  const items = [
    ["牛乳 1L", "食べ物", 2, 198, 2, null], ["お米 5kg", "食べ物", 1, 2280, null, null], ["カップラーメン", "食べ物", 6, 128, 180, null],
    ["Tシャツ（白）", "服", 3, 1490, null, lastMonth], ["パーカー", "服", 1, 3990, null, null],
    ["デスクライト", "家具", 1, 3480, null, null], ["クッション", "家具", 2, 1280, null, lastMonth],
    ["ボールペン", "事務用品", 5, 110, null, null],
  ];
  for (const [name, category, quantity, price, expiresIn, purchased_at] of items) {
    const expiry = expiresIn === null ? null : new Date(Date.now() + expiresIn * 86400000).toISOString().slice(0, 10);
    await api(page, "POST", "/api/items", { token, body: { name, category_id: cat[category], quantity, price, expiry_date: expiry, ...(purchased_at ? { purchased_at } : {}) } });
  }
  for (const d of [["近所のスーパーのチラシ", "https://example.com/flyer", "🛒"], ["日用品のまとめ買い", "https://example.com/daily", "🧴"]]) {
    await api(page, "POST", "/api/deals", { token, body: { name: d[0], url: d[1], icon: d[2] } });
  }
  await api(page, "POST", "/api/shopping", { token, body: { name: "牛乳", note: "安かったら2本" } });
});
for (const theme of THEMES) await shoot(HOME, homeToken, theme, "home-dashboard", "/", text("今月の出費"));
await shoot(HOME, homeToken, "light", "home-expenses", "/expenses", text("カテゴリ別"));
await shoot(HOME, homeToken, "dark", "home-deals", "/deals", text("近所のスーパーのチラシ"));
await shoot(HOME, homeToken, "kiro", "home-items", "/items", text("牛乳 1L"));

// ── 防災 ──
const disasterToken = await prepare(DISASTER, "d", async (page, token, cat) => {
  await api(page, "PUT", "/api/disaster/settings", { token, body: { member_count: 4, target_days: 7 } });
  const items = [["保存水 500ml", "水", 90], ["アルファ米", "食料", 40], ["さば味噌煮缶", "食料", 14], ["簡易トイレ（1回分）", "衛生用品", 30], ["絆創膏", "医薬品", 1]];
  for (const [name, category, quantity] of items) await api(page, "POST", "/api/items", { token, body: { name, category_id: cat[category], quantity, price: 100 } });
  const list = (await api(page, "GET", "/api/disaster/checklist", { token })).data;
  for (const item of list.items.slice(0, 4)) await api(page, "PUT", `/api/disaster/checklist/${item.id}`, { token, body: { is_checked: true } });
});
for (const theme of THEMES) await shoot(DISASTER, disasterToken, theme, "disaster-dashboard", "/", text("備蓄の充足率"));
await shoot(DISASTER, disasterToken, "kiro", "disaster-sufficiency", "/disaster/sufficiency", text("備蓄の充足率"));
await shoot(DISASTER, disasterToken, "dark", "disaster-checklist", "/disaster/checklist", text("避難袋チェックリスト"));
await shoot(DISASTER, disasterToken, "light", "disaster-settings", "/disaster/settings", text("備蓄の設定"));

await browser.close();
