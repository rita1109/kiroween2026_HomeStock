/**
 * ブラウザ確認スクリプト共通の部品（Playwright の Chromium を使う）。
 * コンテナ（scripts/browser/Containerfile）の中で動かす。接続先は、本番構成（Caddy）の 2 つのホスト名。
 */
import { createRequire } from "node:module";

// ESM の import は NODE_PATH を見ないので、グローバルに入れた playwright は require で読む
export const { chromium } = createRequire(import.meta.url)("playwright");

export const HOME = process.env.BASE_HOME ?? "http://home.localhost";
export const DISASTER = process.env.BASE_DISASTER ?? "http://disaster.localhost";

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

export function finish() {
  console.log(`\n${passed} 件成功、${failures.length} 件失敗`);
  if (failures.length > 0) {
    console.log(`失敗: ${failures.join(" / ")}`);
    process.exit(1);
  }
}

export async function launch() {
  // *.localhost を、同じマシン（本番構成の Caddy）へ向ける
  return chromium.launch({ args: ["--host-resolver-rules=MAP *.localhost 127.0.0.1"] });
}

/** ページ内（同じオリジン）から API を呼ぶ。Node 側の名前解決に頼らないため */
export async function api(page, method, path, { body, token } = {}) {
  return page.evaluate(
    async (args) => {
      const res = await fetch(args.path, {
        method: args.method,
        headers: {
          ...(args.body ? { "Content-Type": "application/json" } : {}),
          ...(args.token ? { Authorization: `Bearer ${args.token}` } : {}),
        },
        body: args.body ? JSON.stringify(args.body) : undefined,
      });
      return { status: res.status, data: (await res.json().catch(() => null))?.data ?? null };
    },
    { method, path, body, token }
  );
}

/** 確認用のアカウントと世帯を作り、ログイン済みの状態にする（そのアプリのログイン画面を開いた状態で呼ぶ） */
export async function signUp(page, label) {
  const email = `browser-${label}-${Date.now()}@example.com`;
  const reg = await api(page, "POST", "/api/auth/register", { body: { email, password: "browser-pass-1234", name: `ブラウザ${label}` } });
  if (reg.status !== 201) throw new Error(`登録に失敗: ${reg.status}`);
  const token = reg.data.token;
  const household = await api(page, "POST", "/api/households", { token, body: { name: "ブラウザ確認家" } });
  if (household.status !== 201) throw new Error(`世帯の作成に失敗: ${household.status}`);
  await page.evaluate((t) => localStorage.setItem("token", t), token);
  return { email, token };
}
