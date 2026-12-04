#!/usr/bin/env node
/**
 * 稟議（購入の承認）API（/api/approvals）の動作確認。動いているバックエンドに対して実行する。
 *
 *   API_URL=http://localhost:3001 node scripts/verify-approvals-api.mjs
 *
 * 仕様は .kiro/specs/purchase-approval。同じ世帯の 3 人（A・B・C）と、別の世帯の 1 人（D）を作って確かめる。
 * 確認用のアカウントを作る。メールは実行ごとに変わるため、開発用 DB にだけ使うこと。
 */

import { API_URL, call, check, runMain } from "./lib/verify-helpers.mjs";

const SECRET = "verify-pass-1234";

async function register(label) {
  const email = `verify-ap-${label}-${Date.now()}@example.com`;
  const reg = await call("POST", "/api/auth/register", { body: { email, password: SECRET, name: `承認${label}` } });
  if (reg.status >= 300) throw new Error(`登録に失敗: ${reg.status} ${reg.error?.message}`);
  return { token: reg.data.token, id: reg.data.user.id };
}

async function main() {
  const config = (await call("GET", "/api/config")).data;
  console.log(`接続先: ${API_URL} / アプリ: ${config.appName}（${config.appId}）\n`);

  const A = await register("A");
  const household = await call("POST", "/api/households", { token: A.token, body: { name: "承認確認家" } });
  if (household.status !== 201) throw new Error("世帯の作成に失敗");

  if (!config.features.purchaseApproval) {
    console.log("機能フラグが無効なアプリ: すべて 404 になること");
    for (const [method, path] of [["GET", "/api/approvals"], ["POST", "/api/approvals"], ["PUT", "/api/approvals/00000000-0000-0000-0000-000000000000/approve"]]) {
      const r = await call(method, path, { token: A.token, body: method === "GET" ? undefined : { item_name: "x", amount: 1, reason: "x" } });
      check(`${method} ${path} → 404 NOT_FOUND`, r.status === 404 && r.error?.code === "NOT_FOUND", `status=${r.status}`);
    }
    return;
  }

  const list = async (u) => (await call("GET", "/api/approvals", { token: u.token })).data;
  const post = (u, body, headers) => call("POST", "/api/approvals", { token: u.token, body, headers });
  const decide = (u, id, kind, comment) => call("PUT", `/api/approvals/${id}/${kind}`, { token: u.token, body: comment === undefined ? {} : { comment } });
  const notifications = async (u) => (await call("GET", "/api/notifications", { token: u.token })).data;
  const valid = { item_name: "ドラム式洗濯機", amount: 150000, reason: "今の洗濯機が壊れた" };

  console.log("申請（要件1）");
  const empty = await list(A);
  check("最初は 0 件。Kiro のセリフが返る", empty.items.length === 0 && typeof empty.kiro_message === "string" && empty.kiro_message.length > 0, JSON.stringify(empty));
  check("世帯に自分だけなら、承認できる家族がいない（other_members = 0）", empty.other_members === 0);
  for (const [label, body] of [
    ["品名が空", { ...valid, item_name: "" }],
    ["品名が 101 文字", { ...valid, item_name: "あ".repeat(101) }],
    ["金額が 0", { ...valid, amount: 0 }],
    ["金額が小数", { ...valid, amount: 1.5 }],
    ["金額が文字列", { ...valid, amount: "1000" }],
    ["金額が上限超え", { ...valid, amount: 100_000_001 }],
    ["理由が空", { ...valid, reason: "  " }],
    ["理由が 1001 文字", { ...valid, reason: "あ".repeat(1001) }],
  ]) {
    const r = await post(A, body);
    check(`${label} → VALIDATION_ERROR`, r.status === 400 && r.error?.code === "VALIDATION_ERROR", `status=${r.status}`);
  }
  check("不正な申請は、作られない", (await list(A)).items.length === 0);

  const key = `verify-${Date.now()}`;
  const first = await post(A, valid, { "Idempotency-Key": key });
  await post(A, valid, { "Idempotency-Key": key });
  check("申請できる（201）。同じ冪等性キーの再送で、二重に作られない", first.status === 201 && (await list(A)).items.length === 1, `status=${first.status}`);
  const mine = (await list(A)).items[0];
  check("状態は保留中で、申請者の名前が付く", mine.status === "pending" && mine.requested_by_name === "承認A" && mine.amount === 150000);

  console.log("\n判断（要件2）");
  const own = await decide(A, mine.id, "approve");
  check("自分の申請は、自分では承認できない（403）", own.status === 403 && own.error?.code === "FORBIDDEN", `status=${own.status}`);
  check("自分の申請は、自分では却下もできない（403）", (await decide(A, mine.id, "reject")).status === 403);
  check("本人が判断しようとしても、状態は変わらない", (await list(A)).items[0].status === "pending");

  const B = await register("B");
  const C = await register("C");
  const joinB = await call("POST", "/api/households/join", { token: B.token, body: { invite_code: household.data.invite_code } });
  const joinC = await call("POST", "/api/households/join", { token: C.token, body: { invite_code: household.data.invite_code } });
  check("同じ世帯に B・C が参加できる", joinB.status === 200 && joinC.status === 200);

  const asB = await list(B);
  check("B から見ると、A の申請が承認待ちで 1 件（pending_for_me = 1）", asB.pending_for_me === 1 && asB.items.length === 1, JSON.stringify({ pending: asB.pending_for_me }));
  check("A から見ると、自分の申請は承認待ちに数えない（pending_for_me = 0）", (await list(A)).pending_for_me === 0);

  const bad = await decide(B, mine.id, "approve", "あ".repeat(501));
  check("コメントが 501 文字なら VALIDATION_ERROR（状態は変わらない）", bad.status === 400 && bad.error?.code === "VALIDATION_ERROR" && (await list(B)).items[0].status === "pending");

  const approved = await decide(B, mine.id, "approve", "いいよ、買おう");
  const approvedItem = approved.data?.items.find((i) => i.id === mine.id);
  check("B が承認できる。判断した人・コメントが記録される", approved.status === 200 && approvedItem?.status === "approved" && approvedItem?.reviewed_by_name === "承認B" && approvedItem?.review_comment === "いいよ、買おう", JSON.stringify(approvedItem));
  check("承認済みを、もう一度判断すると CONFLICT（結果は変わらない）", (await decide(C, mine.id, "reject")).status === 409 && (await list(A)).items[0].status === "approved");

  console.log("\n通知（要件1-1, 2-1）");
  const notesA = await notifications(A);
  check("A に、承認の結果が通知される（approval_result）", notesA.some((n) => n.type === "approval_result" && n.message.includes("承認されました") && n.message.includes("いいよ、買おう")), JSON.stringify(notesA.map((n) => n.type)));
  const second = await post(A, { item_name: "冷蔵庫", amount: 90000, reason: "古くなった" });
  check("2 件目を申請できる", second.status === 201);
  const notesB = await notifications(B);
  const notesAAfter = await notifications(A);
  check("B・C には、申請の通知（approval）が届く", notesB.some((n) => n.type === "approval" && n.message.includes("冷蔵庫")) && (await notifications(C)).some((n) => n.type === "approval"));
  check("申請者 A には、自分の申請の通知は届かない", !notesAAfter.some((n) => n.type === "approval"));
  check("B には、A 宛ての結果の通知（approval_result）が見えない", !notesB.some((n) => n.type === "approval_result"));
  const bNote = notesB.find((n) => n.type === "approval");
  check("他のユーザー宛ての通知は、既読にできない（404）", (await call("PUT", `/api/notifications/${bNote.id}/read`, { token: A.token })).status === 404);
  check("自分宛ての通知は、既読にできる", (await call("PUT", `/api/notifications/${bNote.id}/read`, { token: B.token })).status === 200);

  console.log("\n同時に判断されたとき（要件2-3）");
  const target = (await list(B)).items.find((i) => i.item_name === "冷蔵庫");
  const results = await Promise.all([decide(B, target.id, "approve", "B"), decide(C, target.id, "reject", "C")]);
  const codes = results.map((r) => r.status).sort();
  check("B と C が同時に判断しても、通るのは 1 回だけ（200 と 409）", codes[0] === 200 && codes[1] === 409, codes.join(","));
  const final = (await list(A)).items.find((i) => i.id === target.id);
  check("最終的な状態は、通った判断のもの", ["approved", "rejected"].includes(final.status) && final.reviewed_by_name === (final.status === "approved" ? "承認B" : "承認C"), JSON.stringify(final));

  console.log("\n世帯の分離（要件2-5）");
  const D = await register("D");
  await call("POST", "/api/households", { token: D.token, body: { name: "別の世帯" } });
  const asD = await list(D);
  check("別の世帯からは、申請が見えない", asD.items.length === 0 && asD.pending_for_me === 0);
  check("別の世帯からは、承認・却下できない（404）", (await decide(D, mine.id, "approve")).status === 404 && (await decide(D, target.id, "reject")).status === 404);
  check("形式が不正な ID は 404（500 にならない）", (await decide(B, "not-a-uuid", "approve")).status === 404);
  check("ログインなしでは使えない（401）", (await call("GET", "/api/approvals")).status === 401);
}

runMain(main);
