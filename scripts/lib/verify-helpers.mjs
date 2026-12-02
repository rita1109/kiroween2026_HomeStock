/**
 * API 確認スクリプト（verify-*.mjs）の共通部品。
 *
 * - 接続先の確認（手元のネットワーク以外には、SEED_ALLOW_REMOTE=1 がないと接続しない）
 * - HTTP 呼び出し。本番構成では 1 つの IP（Caddy）がホスト名で 2 つのアプリに振り分けるため、
 *   DNS を用意しなくても確かめられるよう、HOST_HEADER で Host ヘッダーを指定できる
 *     例) API_URL=http://172.28.37.127 HOST_HEADER=home.localhost node scripts/verify-expenses-api.mjs
 * - 確認結果の集計（check）と、確認用アカウント（別々の世帯）の作成
 */

import http from "node:http";

export const API_URL = (process.env.API_URL ?? "http://localhost:3001").replace(/\/$/, "");
const HOST_HEADER = process.env.HOST_HEADER;

const host = new URL(API_URL).hostname;
const isLocal = host === "localhost" || /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host) || !host.includes(".");
if (!isLocal && process.env.SEED_ALLOW_REMOTE !== "1") {
  console.error(`接続先 ${host} は手元のネットワークではないため、中止しました（SEED_ALLOW_REMOTE=1 で許可）。`);
  process.exit(1);
}

let passed = 0;
const failures = [];

export function check(label, condition, detail = "") {
  if (condition) {
    passed++;
    console.log(`  ok   ${label}`);
  } else {
    failures.push(label);
    console.log(`  FAIL ${label}${detail ? `  → ${detail}` : ""}`);
  }
}

function requestWithHostHeader(base, hostHeader, method, path, headers, payload) {
  return new Promise((resolve, reject) => {
    const url = new URL(base + path);
    const req = http.request(
      { method, hostname: url.hostname, port: url.port || 80, path: url.pathname + url.search, headers: { ...headers, Host: hostHeader } },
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

/**
 * @param options.base       接続先。省略すると API_URL（2つのアプリを同時に確認するときは、もう一方を指定する）
 * @param options.hostHeader Host ヘッダー。省略すると HOST_HEADER
 */
export async function call(method, path, { token, body, headers, base = API_URL, hostHeader = HOST_HEADER } = {}) {
  const allHeaders = {
    ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...headers,
  };
  const payload = body !== undefined ? JSON.stringify(body) : undefined;
  let status;
  let text;
  if (hostHeader) {
    ({ status, text } = await requestWithHostHeader(base, hostHeader, method, path, allHeaders, payload));
  } else {
    const res = await fetch(base + path, { method, headers: allHeaders, body: payload });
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

/** 確認用のアカウントと世帯を作り、トークンを返す。メールは実行ごとに変わる */
export async function newUser(label) {
  const email = `verify-${label}-${Date.now()}@example.com`;
  const reg = await call("POST", "/api/auth/register", { body: { email, password: "verify-pass-1234", name: `確認${label}` } });
  if (reg.status >= 300) throw new Error(`登録に失敗: ${reg.status} ${reg.error?.message}`);
  const token = reg.data.token;
  const household = await call("POST", "/api/households", { token, body: { name: `確認${label}家` } });
  if (household.status >= 300) throw new Error(`世帯の作成に失敗: ${household.status}`);
  return token;
}

/** main を実行し、結果を表示して、失敗があれば終了コード 1 で終わる */
export function runMain(main) {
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
}
