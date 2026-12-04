#!/usr/bin/env node
/**
 * 開発用のテストデータを API 経由で投入する。
 *
 *   node scripts/seed-dev.mjs
 *
 * 動くアプリ（おうちストック / 防災）をバックエンドの GET /api/config から判定し、
 * apps/<アプリID>/seed.json のデータを入れる。何度実行しても、同じ名前のデータは重複しない。
 * 新しいアプリを足すときは apps/<アプリID>/seed.json を置けばよい（このスクリプトは変更不要）。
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
 * seed.json の期限は「今日から N 日後」（expiresInDays）なので、いつ実行しても期限の警告が出る。
 * purchasedMonthsAgo を指定した在庫は、N か月前の 15 日に買ったものとして出費に記録される
 * （前月比のデモ用）。すでに登録済みの在庫には記録されないので、出費を見たいときは新しいアカウントで実行する。
 */

import { readFile } from "node:fs/promises";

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
/** N か月前の 15 日（前月比のデモ用に、過去の月の購入を作る）。15 日なら、どの月でも今日より前になる */
function dateMonthsAgo(months) {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - months);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-15`;
}

function dateInDays(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** apps/<アプリID>/seed.json を読む。なければ null */
async function loadSeed(appId) {
  if (!/^[a-z0-9-]+$/.test(appId)) return null;
  try {
    const file = new URL(`../apps/${appId}/seed.json`, import.meta.url);
    return JSON.parse(await readFile(file, "utf8"));
  } catch (err) {
    if (err.code === "ENOENT") return null;
    throw err;
  }
}

/** seed.json のないアプリには、カテゴリごとの簡単なサンプルを作る */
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

  let sample = await loadSeed(config.appId);
  if (sample) {
    console.log(`データ: apps/${config.appId}/seed.json`);
  } else {
    console.log(`apps/${config.appId}/seed.json がないため、カテゴリごとの簡単なサンプルを作ります。`);
    sample = genericSample(categories.map((c) => c.name));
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
        // 出費の機能があるアプリだけ、過去の月の購入として記録される（purchasedMonthsAgo）
        ...(item.purchasedMonthsAgo ? { purchased_at: dateMonthsAgo(item.purchasedMonthsAgo) } : {}),
      },
    });
    itemsCreated++;
  }

  // 買い物メモ（完了済み・クリア済みも含めて、同じ名前は作らない）
  const existingShopping = new Set((await api("GET", "/api/shopping", { token })).map((s) => s.name));
  let shoppingCreated = 0;
  let shoppingSkipped = 0;
  for (const entry of sample.shopping ?? []) {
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

  // お得情報サイト（機能が有効なアプリだけ。同じ URL がすでにあれば飛ばす）
  const dealNotes = [];
  if (config.features.dealLinks && (sample.deals ?? []).length > 0) {
    const existing = new Set((await api("GET", "/api/deals", { token })).items.map((d) => new URL(d.url).toString()));
    let added = 0;
    for (const deal of sample.deals) {
      if (existing.has(new URL(deal.url).toString())) continue;
      await api("POST", "/api/deals", { token, body: deal });
      added++;
    }
    dealNotes.push(`お得情報: ${added}件を追加`);
  }

  // 防災: 人数・目標日数と、避難袋の持ち物（機能が有効なアプリだけ）
  const disaster = sample.disaster;
  const disasterNotes = [];
  if (disaster && config.features.personCalculation && (disaster.memberCount || disaster.targetDays)) {
    await api("PUT", "/api/disaster/settings", {
      token,
      body: { member_count: disaster.memberCount, target_days: disaster.targetDays },
    });
    disasterNotes.push(`防災の設定: ${disaster.memberCount}人 × ${disaster.targetDays}日`);
  }
  if (disaster && config.features.checklist) {
    // 初回に既定の持ち物が作られる。追加分は、同じ名前がなければ足す
    let list = await api("GET", "/api/disaster/checklist", { token });
    const names = new Set(list.items.map((i) => i.name));
    let added = 0;
    for (const name of disaster.extraChecklist ?? []) {
      if (names.has(name)) continue;
      list = await api("POST", "/api/disaster/checklist", { token, body: { name } });
      added++;
    }
    let checked = 0;
    for (const item of list.items) {
      if ((disaster.checkedChecklist ?? []).includes(item.name) && !item.is_checked) {
        await api("PUT", `/api/disaster/checklist/${item.id}`, { token, body: { is_checked: true } });
        checked++;
      }
    }
    disasterNotes.push(`避難袋: 持ち物を${added}件追加、${checked}件をチェック済みに`);
  }

  // 期限・在庫の通知を作らせて、Kiro のメッセージを確認する
  const kiro = await api("GET", "/api/kiro/message", { token });
  const notifications = await api("GET", "/api/notifications", { token });

  console.log("");
  console.log(`在庫: ${itemsCreated}件を追加（既にあった ${itemsSkipped}件は飛ばしました）`);
  console.log(`買い物メモ: ${shoppingCreated}件を追加（既にあった ${shoppingSkipped}件は飛ばしました）`);
  for (const note of [...dealNotes, ...disasterNotes]) console.log(note);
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
