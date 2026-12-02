#!/usr/bin/env node
/**
 * 開発用のテストデータを API 経由で投入する。
 *
 *   node scripts/seed-dev.mjs
 *
 * 動くアプリ（おうちストック / 防災）をバックエンドの GET /api/config から判定し、
 * そのアプリに合ったデータを入れる。何度実行しても、同じ名前のデータは重複しない。
 *
 * 環境変数（すべて省略可）:
 *   API_URL        接続先。既定 http://localhost:3001
 *                  WSL 経由で Windows から実行する場合は WSL の IP を指定する
 *                  例) API_URL=http://172.28.37.127:3001
 *   SEED_EMAIL     投入先アカウントのメール。既定 demo@example.com
 *   SEED_PASSWORD  そのパスワード（8文字以上）。既定 demo1234
 *   SEED_NAME      アカウント未登録のときの表示名。既定 デモ太郎
 *   SEED_HOUSEHOLD 世帯がないときに作る世帯名。既定 田中家
 *   SEED_ALLOW_REMOTE=1  手元・社内ネットワーク以外への接続を許可する（通常は不要）
 *
 * 既存のアカウントに入れたいときは、SEED_EMAIL と SEED_PASSWORD にそのアカウントを指定する。
 * 日付は「今日から N 日後」で作るので、いつ実行しても期限の警告が出る。
 */

const API_URL = (process.env.API_URL ?? "http://localhost:3001").replace(/\/$/, "");
const EMAIL = process.env.SEED_EMAIL ?? "demo@example.com";
const PASSWORD = process.env.SEED_PASSWORD ?? "demo1234";
const NAME = process.env.SEED_NAME ?? "デモ太郎";
const HOUSEHOLD = process.env.SEED_HOUSEHOLD ?? "田中家";
const usingDefaultAccount = !process.env.SEED_EMAIL && !process.env.SEED_PASSWORD;

if (process.argv.includes("--help") || process.argv.includes("-h")) {
  console.log("使い方は scripts/seed-dev.mjs の先頭のコメントを参照してください。");
  process.exit(0);
}

// ── 誤って公開サーバーに投入しないための確認 ──
function isLocalHost(hostname) {
  const h = hostname.replace(/^\[|\]$/g, "");
  return (
    h === "localhost" ||
    h.endsWith(".localhost") ||
    h === "::1" ||
    !h.includes(".") || // コンテナ間の名前（backend など）
    /^127\./.test(h) ||
    /^10\./.test(h) ||
    /^192\.168\./.test(h) ||
    /^169\.254\./.test(h) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(h)
  );
}

let apiHost;
try {
  apiHost = new URL(API_URL).hostname;
} catch {
  console.error(`API_URL が正しくありません: ${API_URL}`);
  process.exit(1);
}
if (!isLocalHost(apiHost) && process.env.SEED_ALLOW_REMOTE !== "1") {
  console.error(
    `接続先 ${apiHost} は手元のネットワークではありません。\n` +
      "公開サーバーに弱いパスワードのデモアカウントを作らないよう、投入を中止しました。\n" +
      "本当に必要なときだけ SEED_ALLOW_REMOTE=1 を付けて実行してください。"
  );
  process.exit(1);
}

// ── API ──
class ApiFailure extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function api(method, path, { body, token } = {}) {
  let res;
  try {
    res = await fetch(API_URL + path, {
      method,
      headers: {
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiFailure(
      `${API_URL} に接続できません。コンテナが起動しているか、API_URL を確認してください。`,
      0
    );
  }
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiFailure(json?.error?.message ?? json?.error ?? `HTTP ${res.status}`, res.status);
  }
  return json?.data;
}

// ── データ ──
// 期限は「今日から何日後か」で指定する（固定の日付だと、いつか古くなるため）
const SAMPLE = {
  homestock: {
    items: [
      // 食べ物（期限の近いもの・在庫が少ないものを混ぜて、Kiro の警告が出るようにする）
      { category: "食べ物", name: "牛乳 1L", quantity: 2, price: 198, expiresInDays: 2 },
      { category: "食べ物", name: "食パン 6枚切", quantity: 1, price: 148, expiresInDays: 1 },
      { category: "食べ物", name: "ヨーグルト", quantity: 3, price: 168, expiresInDays: 5 },
      { category: "食べ物", name: "たまご 10個パック", quantity: 1, price: 248, expiresInDays: 9 },
      { category: "食べ物", name: "お米 5kg", quantity: 1, price: 2280 },
      { category: "食べ物", name: "カップラーメン", quantity: 6, price: 128, expiresInDays: 180 },
      { category: "食べ物", name: "冷凍うどん", quantity: 3, price: 298, expiresInDays: 90 },
      { category: "服", name: "Tシャツ（白）", quantity: 3, price: 1490 },
      { category: "服", name: "靴下 5足セット", quantity: 2, price: 790 },
      { category: "服", name: "パーカー（グレー）", quantity: 1, price: 3990 },
      { category: "服", name: "タオル", quantity: 5, price: 498 },
      { category: "家具", name: "デスクライト", quantity: 1, price: 3480 },
      { category: "家具", name: "クッション", quantity: 2, price: 1280 },
      { category: "家具", name: "収納ボックス", quantity: 4, price: 980 },
      { category: "事務用品", name: "ボールペン（黒）", quantity: 5, price: 110 },
      { category: "事務用品", name: "A4コピー用紙 500枚", quantity: 2, price: 498 },
      { category: "事務用品", name: "付箋（3色セット）", quantity: 1, price: 198 },
      { category: "事務用品", name: "セロテープ", quantity: 3, price: 128 },
      { category: "事務用品", name: "ホッチキス", quantity: 1, price: 348 },
    ],
    shopping: [
      { name: "牛乳", note: "安かったら2本" },
      { name: "食パン" },
      { name: "電池 単3", note: "4本入り" },
      { name: "洗剤 詰め替え", done: true },
    ],
  },

  "homestock-disaster": {
    items: [
      { category: "水", name: "ミネラルウォーター 2L（6本入）", quantity: 12, price: 698, expiresInDays: 300 },
      { category: "水", name: "保存水 500ml", quantity: 24, price: 120, expiresInDays: 900 },
      { category: "食料", name: "アルファ米（白米）", quantity: 10, price: 350, expiresInDays: 1000 },
      { category: "食料", name: "さば味噌煮缶", quantity: 6, price: 198, expiresInDays: 700 },
      { category: "食料", name: "カップ麺", quantity: 8, price: 128, expiresInDays: 60 },
      { category: "食料", name: "乾パン", quantity: 2, price: 298, expiresInDays: 5 },
      { category: "医薬品", name: "絆創膏", quantity: 1, price: 298 },
      { category: "医薬品", name: "常備薬（胃腸薬）", quantity: 1, price: 880, expiresInDays: 120 },
      { category: "医薬品", name: "消毒液", quantity: 2, price: 450, expiresInDays: 400 },
      { category: "衛生用品", name: "トイレットペーパー", quantity: 2, price: 398 },
      { category: "衛生用品", name: "ウェットティッシュ", quantity: 3, price: 198 },
      { category: "衛生用品", name: "簡易トイレ（10回分）", quantity: 10, price: 1980, expiresInDays: 1500 },
    ],
    shopping: [
      { name: "乾電池 単3", note: "8本" },
      { name: "水 2L", note: "6本" },
      { name: "携帯トイレ" },
      { name: "モバイルバッテリーの充電確認", done: true },
    ],
  },
};

function dateInDays(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 新しいアプリ（config）を足しても動くよう、未知のアプリにはカテゴリごとの簡単なデータを作る */
function genericSample(categoryNames) {
  return {
    items: categoryNames.map((category, i) => ({
      category,
      name: `サンプル（${category}）`,
      quantity: 3,
      price: 500,
      expiresInDays: i === 0 ? 2 : undefined,
    })),
    shopping: [{ name: "サンプルの買い物" }],
  };
}

// ── 実行 ──
async function main() {
  const config = await api("GET", "/api/config");
  console.log(`接続先: ${API_URL}`);
  console.log(`アプリ: ${config.appIcon} ${config.appName}（${config.appId}）`);

  // ログイン。未登録なら登録する
  let token;
  try {
    token = (await api("POST", "/api/auth/login", { body: { email: EMAIL, password: PASSWORD } })).token;
    console.log(`アカウント: ${EMAIL}（既存）`);
  } catch (err) {
    if (err.status !== 401) throw err;
    try {
      token = (
        await api("POST", "/api/auth/register", { body: { email: EMAIL, password: PASSWORD, name: NAME } })
      ).token;
      console.log(`アカウント: ${EMAIL}（新規登録）`);
    } catch (regErr) {
      if (regErr.status === 409) {
        throw new ApiFailure(
          `${EMAIL} は登録済みですが、パスワードが一致しません。SEED_PASSWORD を確認してください。`,
          409
        );
      }
      throw regErr;
    }
  }

  // 世帯
  const me = await api("GET", "/api/auth/me", { token });
  if (!me.household_id) {
    await api("POST", "/api/households", { body: { name: HOUSEHOLD }, token });
    console.log(`世帯: ${HOUSEHOLD}（新規作成）`);
  } else {
    console.log("世帯: 既存");
  }

  const categories = await api("GET", "/api/categories", { token });
  const categoryIds = new Map(categories.map((c) => [c.name, c.id]));

  const sample = SAMPLE[config.appId] ?? genericSample(categories.map((c) => c.name));
  if (!SAMPLE[config.appId]) {
    console.log("このアプリ用のデータ定義がないため、カテゴリごとの簡単なサンプルを作ります。");
  }

  // 在庫
  const existingItems = new Set((await api("GET", "/api/items", { token })).map((i) => i.name));
  let itemsCreated = 0;
  let itemsSkipped = 0;
  const missingCategories = new Set();
  for (const item of sample.items) {
    const categoryId = categoryIds.get(item.category);
    if (!categoryId) {
      missingCategories.add(item.category);
      continue;
    }
    if (existingItems.has(item.name)) {
      itemsSkipped++;
      continue;
    }
    await api("POST", "/api/items", {
      token,
      body: {
        name: item.name,
        category_id: categoryId,
        quantity: item.quantity,
        price: item.price,
        expiry_date: item.expiresInDays === undefined ? null : dateInDays(item.expiresInDays),
      },
    });
    itemsCreated++;
  }

  // 買い物メモ（完了済み・クリア済みも含めて、同じ名前は作らない）
  const existingShopping = new Set((await api("GET", "/api/shopping", { token })).map((s) => s.name));
  let shoppingCreated = 0;
  let shoppingSkipped = 0;
  for (const entry of sample.shopping) {
    if (existingShopping.has(entry.name)) {
      shoppingSkipped++;
      continue;
    }
    const created = await api("POST", "/api/shopping", {
      token,
      body: { name: entry.name, note: entry.note },
    });
    if (entry.done) {
      await api("PUT", `/api/shopping/${created.id}`, { token, body: { status: "done" } });
    }
    shoppingCreated++;
  }

  // 期限・在庫の通知を作らせて、Kiro のメッセージを確認する
  const kiro = await api("GET", "/api/kiro/message", { token });
  const notifications = await api("GET", "/api/notifications", { token });

  console.log("");
  console.log(`在庫: ${itemsCreated}件を追加（既にあった ${itemsSkipped}件は飛ばしました）`);
  console.log(`買い物メモ: ${shoppingCreated}件を追加（既にあった ${shoppingSkipped}件は飛ばしました）`);
  console.log(`通知: ${notifications.length}件`);
  console.log(`Kiro: 「${kiro.message}」`);
  if (missingCategories.size > 0) {
    console.log(
      `\n注意: カテゴリ「${[...missingCategories].join("」「")}」が世帯にないため、該当する在庫を飛ばしました。`
    );
  }

  console.log("");
  console.log(`ログイン: ${EMAIL}${usingDefaultAccount ? ` / ${PASSWORD}` : ""}`);
}

main().catch((err) => {
  console.error(`\n投入に失敗しました: ${err.message}`);
  process.exit(1);
});
