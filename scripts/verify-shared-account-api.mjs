#!/usr/bin/env node
/**
 * 共通アカウントと、アプリ間の移動の動作確認。2つのアプリが同時に動いている状態で実行する。
 *
 *   API_URL=http://localhost:3001 API_URL_B=http://localhost:3002 node scripts/verify-shared-account-api.mjs
 *
 *   API_URL     おうちストック（A）
 *   API_URL_B   おうちストック 防災（B）
 *   本番構成（1つの IP を Caddy がホスト名で振り分ける）では、Host ヘッダーも指定する:
 *     API_URL=http://172.28.37.127 API_URL_B=http://172.28.37.127 \
 *     HOST_HEADER=home.localhost HOST_HEADER_B=disaster.localhost node scripts/verify-shared-account-api.mjs
 *   VERIFY_EXPIRY=1 を付けると、コードの有効期限（60秒）も待って確認する（約70秒かかる）
 *
 * 確認するもの（.kiro/steering の方針）: アカウントは共通、世帯・在庫はアプリごと、移動コードは使い捨て。
 * 確認用のアカウントを作る。メールは実行ごとに変わるため、開発用 DB にだけ使うこと。
 */

import { API_URL, call, check, runMain } from "./lib/verify-helpers.mjs";

const API_URL_B = (process.env.API_URL_B ?? "http://localhost:3002").replace(/\/$/, "");
const HOST_HEADER_B = process.env.HOST_HEADER_B;

const A = (method, path, opts = {}) => call(method, path, opts);
const B = (method, path, opts = {}) => call(method, path, { ...opts, base: API_URL_B, hostHeader: HOST_HEADER_B ?? undefined });
// HOST_HEADER_B が無いときに、A 用の HOST_HEADER が B に混ざらないようにする
const callB = (method, path, opts = {}) => (HOST_HEADER_B ? B(method, path, opts) : call(method, path, { ...opts, base: API_URL_B, hostHeader: "" }));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SECRET = "verify-pass-1234";

async function register(label) {
  const email = `verify-shared-${label}-${Date.now()}@example.com`;
  const reg = await A("POST", "/api/auth/register", { body: { email, password: SECRET, name: `共通${label}` } });
  if (reg.status >= 300) throw new Error(`登録に失敗: ${reg.status} ${reg.error?.message}`);
  return { email, token: reg.data.token, id: reg.data.user.id };
}

async function loginB(email) {
  const r = await callB("POST", "/api/auth/login", { body: { email, password: SECRET } });
  return r;
}

async function main() {
  const cfgA = (await A("GET", "/api/config")).data;
  const cfgB = (await callB("GET", "/api/config")).data;
  console.log(`A: ${cfgA.appName}（${cfgA.appId}）  B: ${cfgB.appName}（${cfgB.appId}）\n`);
  if (cfgA.appId === cfgB.appId) throw new Error("A と B が同じアプリです。API_URL_B に、別のアプリを指定してください");

  console.log("設定");
  const linkAtoB = cfgA.relatedApps.find((a) => a.appId === cfgB.appId);
  const linkBtoA = cfgB.relatedApps.find((a) => a.appId === cfgA.appId);
  check("A の関連アプリに B が出る（名前・アイコン・URL つき）", !!linkAtoB && !!linkAtoB.appName && !!linkAtoB.url, JSON.stringify(cfgA.relatedApps));
  check("B の関連アプリに A が出る", !!linkBtoA && !!linkBtoA.url, JSON.stringify(cfgB.relatedApps));
  check("自分自身は関連アプリに出ない", !cfgA.relatedApps.some((a) => a.appId === cfgA.appId));
  if (!linkAtoB || !linkBtoA) throw new Error("APP_URLS が設定されていません（docker-compose の環境変数を確認してください）");

  console.log("\n共通アカウント・世帯はアプリごと");
  const user = await register("a");
  const hhA = await A("POST", "/api/households", { token: user.token, body: { name: "共通テストA家" } });
  check("A で世帯を作れる", hhA.status === 201 && hhA.data?.app_id === cfgA.appId, JSON.stringify(hhA.data ?? hhA.error));

  const bLogin = await loginB(user.email);
  check("同じメール・パスワードで B にもログインできる（同じユーザー）", bLogin.status === 200 && bLogin.data?.user?.id === user.id, `status=${bLogin.status}`);
  const tokenB = bLogin.data?.token;
  const meA = (await A("GET", "/api/auth/me", { token: user.token })).data;
  const meB1 = (await callB("GET", "/api/auth/me", { token: tokenB })).data;
  check("A では世帯がある", meA.household_id === hhA.data.id);
  check("B では、A の世帯は見えない（世帯なし）", meB1.household_id === null, JSON.stringify(meB1));
  check("B で世帯が必要な API は 403（A の世帯が混ざらない）", (await callB("GET", "/api/items", { token: tokenB })).status === 403);

  const hhB = await callB("POST", "/api/households", { token: tokenB, body: { name: "共通テストB家" } });
  check("A の世帯があっても、B で世帯を作れる（既に所属、にならない）", hhB.status === 201 && hhB.data?.app_id === cfgB.appId, JSON.stringify(hhB.data ?? hhB.error));
  check("同じアプリで 2 つ目は作れない（409）", (await callB("POST", "/api/households", { token: tokenB, body: { name: "もう1つ" } })).status === 409);

  const meB2 = (await callB("GET", "/api/auth/me", { token: tokenB })).data;
  check("A と B で、世帯 ID が別々", meB2.household_id === hhB.data.id && meB2.household_id !== meA.household_id);
  const catsA = (await A("GET", "/api/categories", { token: user.token })).data.map((c) => c.name);
  const catsB = (await callB("GET", "/api/categories", { token: tokenB })).data.map((c) => c.name);
  check("カテゴリはアプリの config どおりで、混ざらない", catsA.length > 0 && catsB.length > 0 && !catsA.some((n) => catsB.includes(n)), `A=${catsA} B=${catsB}`);

  const catA = (await A("GET", "/api/categories", { token: user.token })).data[0];
  await A("POST", "/api/items", { token: user.token, body: { name: "Aだけの在庫", category_id: catA.id, quantity: 1 } });
  const itemsB = (await callB("GET", "/api/items", { token: tokenB })).data;
  check("A に登録した在庫は、B には出ない", Array.isArray(itemsB) && !itemsB.some((i) => i.name === "Aだけの在庫"));

  console.log("\n招待コードはアプリごと");
  const other = await register("c");
  const otherB = (await loginB(other.email)).data.token;
  const crossJoin = await callB("POST", "/api/households/join", { token: otherB, body: { invite_code: hhA.data.invite_code } });
  check("A の世帯の招待コードで、B の世帯には入れない", crossJoin.status === 400 && crossJoin.error?.code === "VALIDATION_ERROR", `status=${crossJoin.status} ${crossJoin.error?.message}`);
  check("入れなかったので、B では世帯なしのまま", (await callB("GET", "/api/auth/me", { token: otherB })).data.household_id === null);
  const okJoin = await callB("POST", "/api/households/join", { token: otherB, body: { invite_code: hhB.data.invite_code } });
  check("B の招待コードなら、B の世帯に入れる", okJoin.status === 200);
  check("そのユーザーは A の世帯には入っていない", (await A("GET", "/api/auth/me", { token: other.token })).data.household_id === null);

  console.log("\nアプリ間の移動（使い捨てコード）");
  check("ログインなしでは、コードを発行できない（401）", (await A("POST", "/api/auth/handoff", { body: { target: cfgB.appId } })).status === 401);
  check("自分自身・未知のアプリは移動先にできない（400）", (await A("POST", "/api/auth/handoff", { token: user.token, body: { target: cfgA.appId } })).status === 400 && (await A("POST", "/api/auth/handoff", { token: user.token, body: { target: "unknown" } })).status === 400);

  const issued = await A("POST", "/api/auth/handoff", { token: user.token, body: { target: cfgB.appId } });
  check("A でコードを発行できる（43文字・60秒）", issued.status === 201 && /^[A-Za-z0-9_-]{43}$/.test(issued.data?.code) && issued.data?.expires_in === 60, JSON.stringify(issued.data ?? issued.error));
  const code = issued.data.code;

  const wrongApp = await A("POST", "/api/auth/handoff/redeem", { body: { code } });
  check("別のアプリ（発行元の A）では引き換えられない（401）", wrongApp.status === 401);
  check("形式が違うコードは引き換えられない（401）", (await callB("POST", "/api/auth/handoff/redeem", { body: { code: "short" } })).status === 401 && (await callB("POST", "/api/auth/handoff/redeem", { body: {} })).status === 401);

  const redeemed = await callB("POST", "/api/auth/handoff/redeem", { body: { code } });
  check("B で引き換えると、同じユーザーのトークンを受け取れる", redeemed.status === 200 && redeemed.data?.user?.id === user.id && !!redeemed.data?.token, `status=${redeemed.status} ${redeemed.error?.message}`);
  const meViaHandoff = (await callB("GET", "/api/auth/me", { token: redeemed.data?.token })).data;
  check("そのトークンで B の世帯にそのまま入れる（再ログイン不要）", meViaHandoff?.household_id === hhB.data.id && meViaHandoff?.email === user.email);
  check("同じコードは 2 回使えない（401）", (await callB("POST", "/api/auth/handoff/redeem", { body: { code } })).status === 401);

  const race = (await A("POST", "/api/auth/handoff", { token: user.token, body: { target: cfgB.appId } })).data.code;
  // 失敗はログインと同じレート制限（15分に10回）に数えられるので、同時の回数は少なめにする
  const results = await Promise.all(Array.from({ length: 4 }, () => callB("POST", "/api/auth/handoff/redeem", { body: { code: race } })));
  check("同じコードを同時に 4 回引き換えても、成功は 1 回だけ", results.filter((r) => r.status === 200).length === 1, results.map((r) => r.status).join(","));

  const reverse = await callB("POST", "/api/auth/handoff", { token: tokenB, body: { target: cfgA.appId } });
  const back = await A("POST", "/api/auth/handoff/redeem", { body: { code: reverse.data?.code } });
  check("B から A へも、同じように移動できる", reverse.status === 201 && back.status === 200 && back.data?.user?.id === user.id);

  if (process.env.VERIFY_EXPIRY === "1") {
    console.log("\n有効期限（約 65 秒待ちます）");
    const old = (await A("POST", "/api/auth/handoff", { token: user.token, body: { target: cfgB.appId } })).data.code;
    await sleep(65_000);
    const expired = await callB("POST", "/api/auth/handoff/redeem", { body: { code: old } });
    check("60 秒を過ぎたコードは使えない（401）", expired.status === 401, `status=${expired.status}（429 なら、直前の実行で引き換えの失敗がレート制限に達している。バックエンドを再起動して、もう一度）`);
  }
}

runMain(main);
