#!/usr/bin/env node
/**
 * 防災 API（/api/disaster/*）の動作確認。動いているバックエンドに対して実行する。
 *
 *   API_URL=http://localhost:3001 node scripts/verify-disaster-api.mjs
 *
 * - 機能フラグが無効なアプリ（おうちストック）では、API が 404 になることを確認する
 * - 有効なアプリ（防災）では、設定・充足率・チェックリストの仕様（.kiro/specs/disaster-stock）を確認する
 *
 * 確認用のアカウントを 2 つ（別の世帯）作る。メールは実行ごとに変わるため、開発用 DB にだけ使うこと。
 * seed-dev.mjs と同じく、手元以外の接続先には、SEED_ALLOW_REMOTE=1 がないと実行しない。
 */

const API_URL = (process.env.API_URL ?? "http://localhost:3001").replace(/\/$/, "");
const host = new URL(API_URL).hostname;
const isLocal = host === "localhost" || /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host) || !host.includes(".");
if (!isLocal && process.env.SEED_ALLOW_REMOTE !== "1") {
  console.error(`接続先 ${host} は手元のネットワークではないため、中止しました（SEED_ALLOW_REMOTE=1 で許可）。`);
  process.exit(1);
}

import http from "node:http";

let passed = 0;
const failures = [];
function check(label, condition, detail = "") {
  if (condition) {
    passed++;
    console.log(`  ok   ${label}`);
  } else {
    failures.push(label);
    console.log(`  FAIL ${label}${detail ? `  → ${detail}` : ""}`);
  }
}

/**
 * 本番構成では、1 つの IP（Caddy）がホスト名で 2 つのアプリに振り分ける。
 * DNS を用意しなくても確かめられるよう、HOST_HEADER で Host ヘッダーを指定できる。
 *   例) API_URL=http://172.28.37.127 HOST_HEADER=home.localhost node scripts/verify-disaster-api.mjs
 */
const HOST_HEADER = process.env.HOST_HEADER;

function requestWithHostHeader(method, path, headers, payload) {
  return new Promise((resolve, reject) => {
    const url = new URL(API_URL + path);
    const req = http.request(
      { method, hostname: url.hostname, port: url.port || 80, path: url.pathname + url.search, headers: { ...headers, Host: HOST_HEADER } },
      (res) => {
        let text = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => (text += chunk));
        res.on("end", () => resolve({ status: res.statusCode, text }));
      }
    );
    req.on("error", reject);
    if (payload !== undefined) req.write(payload);
    req.end();
  });
}

async function call(method, path, { token, body, headers } = {}) {
  const allHeaders = {
    ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...headers,
  };
  const payload = body !== undefined ? JSON.stringify(body) : undefined;
  let status;
  let text;
  if (HOST_HEADER) {
    ({ status, text } = await requestWithHostHeader(method, path, allHeaders, payload));
  } else {
    const res = await fetch(API_URL + path, { method, headers: allHeaders, body: payload });
    status = res.status;
    text = await res.text();
  }
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    // JSON でない応答（Caddy のエラーなど）は data / error なしで返す
  }
  return { status, data: json?.data, error: json?.error };
}

async function newUser(label) {
  const email = `verify-${label}-${Date.now()}@example.com`;
  const password = "verify-pass-1234";
  const reg = await call("POST", "/api/auth/register", { body: { email, password, name: `確認${label}` } });
  if (reg.status >= 300) throw new Error(`登録に失敗: ${reg.status} ${reg.error?.message}`);
  const token = reg.data.token;
  const household = await call("POST", "/api/households", { token, body: { name: `確認${label}家` } });
  if (household.status >= 300) throw new Error(`世帯の作成に失敗: ${household.status}`);
  return token;
}

async function main() {
  const config = (await call("GET", "/api/config")).data;
  console.log(`接続先: ${API_URL} / アプリ: ${config.appName}（${config.appId}）\n`);
  const token = await newUser("a");

  if (!config.features.personCalculation && !config.features.checklist) {
    console.log("機能フラグが無効なアプリ: すべて 404 になること");
    for (const [method, path] of [
      ["GET", "/api/disaster/settings"],
      ["PUT", "/api/disaster/settings"],
      ["GET", "/api/disaster/sufficiency"],
      ["GET", "/api/disaster/checklist"],
      ["POST", "/api/disaster/checklist"],
    ]) {
      const r = await call(method, path, { token, body: method === "GET" ? undefined : { member_count: 3, name: "x" } });
      check(`${method} ${path} → 404 NOT_FOUND`, r.status === 404 && r.error?.code === "NOT_FOUND", `status=${r.status}`);
    }
    return;
  }

  console.log("設定（要件1）");
  const first = await call("GET", "/api/disaster/settings", { token });
  check("初回は既定値（2人・7日）で作られる", first.data?.member_count === 2 && first.data?.target_days === 7);
  for (const bad of [0, 21, 1.5, "3", null]) {
    const r = await call("PUT", "/api/disaster/settings", { token, body: { member_count: bad } });
    check(`人数 ${JSON.stringify(bad)} は VALIDATION_ERROR`, r.status === 400 && r.error?.code === "VALIDATION_ERROR", `status=${r.status}`);
  }
  for (const bad of [0, 31, 2.5]) {
    const r = await call("PUT", "/api/disaster/settings", { token, body: { target_days: bad } });
    check(`目標日数 ${bad} は VALIDATION_ERROR`, r.status === 400 && r.error?.code === "VALIDATION_ERROR");
  }
  check("不正な値は保存されない", (await call("GET", "/api/disaster/settings", { token })).data.member_count === 2);
  const saved = await call("PUT", "/api/disaster/settings", { token, body: { member_count: 4, target_days: 10 } });
  check("4人・10日を保存できる", saved.data?.member_count === 4 && saved.data?.target_days === 10);
  check("保存した値が次に返る", (await call("GET", "/api/disaster/settings", { token })).data.target_days === 10);

  if (config.features.checklist) {
    console.log("\nチェックリスト（要件3）");
    const defaults = (await call("GET", "/api/disaster/checklist", { token })).data;
    check("既定の持ち物が追加されている", defaults.total > 0, `total=${defaults.total}`);

    // 初めて開く世帯を同時に 5 回開いても、持ち物は重複しない（要件3-1）
    const tokenB = await newUser("b");
    await Promise.all(Array.from({ length: 5 }, () => call("GET", "/api/disaster/settings", { token: tokenB })));
    const listB = (await call("GET", "/api/disaster/checklist", { token: tokenB })).data;
    check("同時に開いても既定の持ち物は 1 回だけ", listB.total === defaults.total, `A=${defaults.total} B=${listB.total}`);

    for (const bad of ["", "   ", "あ".repeat(101), undefined]) {
      const r = await call("POST", "/api/disaster/checklist", { token, body: { name: bad } });
      check(`名前 ${JSON.stringify(bad)?.slice(0, 12)} は VALIDATION_ERROR`, r.status === 400 && r.error?.code === "VALIDATION_ERROR", `status=${r.status}`);
    }
    const key = `verify-${Date.now()}`;
    const added = await call("POST", "/api/disaster/checklist", { token, body: { name: "テスト用の持ち物" }, headers: { "Idempotency-Key": key } });
    check("追加できる（201）", added.status === 201 && added.data.total === defaults.total + 1);
    const replay = await call("POST", "/api/disaster/checklist", { token, body: { name: "テスト用の持ち物" }, headers: { "Idempotency-Key": key } });
    const afterReplay = (await call("GET", "/api/disaster/checklist", { token })).data;
    check("同じ冪等性キーの再送で二重に追加されない", replay.status === 201 && afterReplay.total === defaults.total + 1, `total=${afterReplay.total}`);

    const target = afterReplay.items.find((i) => i.name === "テスト用の持ち物");
    const toggled = await call("PUT", `/api/disaster/checklist/${target.id}`, { token, body: { is_checked: true } });
    check("チェックを切り替えられ、達成率が変わる", toggled.data.checked === 1 && toggled.data.rate === Math.round((1 / toggled.data.total) * 10000) / 10000);
    check("is_checked が真偽値でなければ VALIDATION_ERROR", (await call("PUT", `/api/disaster/checklist/${target.id}`, { token, body: { is_checked: "yes" } })).status === 400);

    // 他の世帯のデータには触れない（要件3-5）
    const otherPut = await call("PUT", `/api/disaster/checklist/${target.id}`, { token: tokenB, body: { is_checked: false } });
    const otherDelete = await call("DELETE", `/api/disaster/checklist/${target.id}`, { token: tokenB });
    check("他の世帯の持ち物は更新できない（404）", otherPut.status === 404);
    check("他の世帯の持ち物は削除できない（404）", otherDelete.status === 404);
    check("他の世帯の一覧に自分の持ち物が出ない", !listB.items.some((i) => i.name === "テスト用の持ち物"));
    check("形式が不正な ID は 404（500 にならない）", (await call("DELETE", "/api/disaster/checklist/not-a-uuid", { token })).status === 404);

    const deleted = await call("DELETE", `/api/disaster/checklist/${target.id}`, { token });
    check("削除できる", deleted.status === 200 && deleted.data.total === defaults.total);
  }

  if (config.features.personCalculation) {
    console.log("\n充足率（要件2）");
    const categories = (await call("GET", "/api/categories", { token })).data;
    const idOf = (name) => categories.find((c) => c.name === name)?.id;
    const waterCategory = categories.find((c) => c.name === "水");
    if (!waterCategory) {
      console.log("  （カテゴリ「水」がないため、充足率の数値の確認は飛ばします）");
    } else {
      await call("POST", "/api/items", { token, body: { name: "確認用の水", category_id: idOf("水"), quantity: 12 } });
      await call("POST", "/api/items", { token, body: { name: "確認用の食料", category_id: idOf("食料"), quantity: 24 } });
      // 在庫のないカテゴリは 0 日分で最弱になるため、水より多く（4人 × 5回 × 1日分）入れておく
      await call("POST", "/api/items", { token, body: { name: "確認用のトイレ", category_id: idOf("衛生用品"), quantity: 20 } });
      const s = (await call("GET", "/api/disaster/sufficiency", { token })).data;
      const water = s.categories.find((c) => c.name === "水");
      const food = s.categories.find((c) => c.name === "食料");
      // 4人・10日。水 6本/人日 → 必要 240、在庫 12 → 5%、0.5日分。食料 3食/人日 → 必要 120、在庫 24 → 20%、2日分
      check("水: 必要量 240、在庫 12、充足率 5%、0.5日分", water?.required === 240 && water?.stock === 12 && water?.ratio === 0.05 && water?.days_covered === 0.5, JSON.stringify(water));
      check("食料: 必要量 120、在庫 24、充足率 20%、2日分", food?.required === 120 && food?.stock === 24 && food?.ratio === 0.2 && food?.days_covered === 2, JSON.stringify(food));
      check("全体の日数は最小のカテゴリ（水の 0.5 日）", s.overall?.days_covered === 0.5 && s.overall?.weakest === "水", JSON.stringify(s.overall));
      check("全体の充足率は各カテゴリの平均（5%・20%・衛生用品 20/200=10% → 11.67%）", s.overall?.ratio === 0.1167, JSON.stringify(s.overall));
      check("Kiro のセリフが config のテンプレートから返る", typeof s.kiro_message === "string" && s.kiro_message.length > 0 && !/\{\w+\}/.test(s.kiro_message), String(s.kiro_message));
      check("量が未設定のカテゴリは除外され、一覧に出る", s.excluded.includes("医薬品") && !s.categories.some((c) => c.name === "医薬品"), JSON.stringify(s.excluded));
      await call("PUT", "/api/disaster/settings", { token, body: { member_count: 2, target_days: 10 } });
      const s2 = (await call("GET", "/api/disaster/sufficiency", { token })).data;
      check("人数を変えると次の結果が変わる（2人: 水 1日分）", s2.categories.find((c) => c.name === "水")?.days_covered === 1);
    }
  }
}

main()
  .then(() => {
    console.log(`\n${passed} 件成功、${failures.length} 件失敗`);
    if (failures.length > 0) {
      console.log(`失敗: ${failures.join(" / ")}`);
      process.exit(1);
    }
  })
  .catch((err) => {
    console.error(`\n確認を続けられませんでした: ${err.message}`);
    process.exit(1);
  });
