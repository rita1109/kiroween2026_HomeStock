#!/usr/bin/env node
/**
 * 入力検証・認証まわりの修正（セキュリティ・不具合の見直し）の動作確認。動いているバックエンドに対して実行する。
 *
 *   API_URL=http://localhost:3001 node scripts/verify-hardening-api.mjs
 *
 * 以前は、想定外の入力が DB まで届いて 500 になったり、他の世帯のカテゴリに結び付いたりしていた。
 * ここでは「400 / 404 になること」「正しい入力は今までどおり通ること」を確かめる。
 * 確認用のアカウントを作る。メールは実行ごとに変わるため、開発用 DB にだけ使うこと。
 */

import { API_URL, call, check, runMain } from "./lib/verify-helpers.mjs";

const SECRET = "verify-pass-1234";
const stamp = Date.now();

async function main() {
  const config = (await call("GET", "/api/config")).data;
  console.log(`接続先: ${API_URL} / アプリ: ${config.appName}（${config.appId}）\n`);

  // ── 認証 ──
  console.log("認証");
  const mixed = `Verify-Hard-${stamp}@Example.COM`;
  const reg = await call("POST", "/api/auth/register", { body: { email: `  ${mixed}  `, password: SECRET, name: " 確認 " } });
  check("大文字・前後の空白つきのメールで登録できる（小文字にそろえて保存）", reg.status === 201 && reg.data.user.email === mixed.toLowerCase(), `${reg.status} ${reg.data?.user?.email}`);
  const token = reg.data?.token;

  const dup = await call("POST", "/api/auth/register", { body: { email: mixed.toLowerCase(), password: SECRET, name: "二重" } });
  check("大文字小文字だけが違うメールでの二重登録は、409", dup.status === 409, String(dup.status));

  for (const email of [mixed, mixed.toLowerCase(), mixed.toUpperCase()]) {
    const login = await call("POST", "/api/auth/login", { body: { email, password: SECRET } });
    check(`ログインできる: ${email === mixed ? "登録時の書き方" : email === mixed.toLowerCase() ? "小文字" : "大文字"}`, login.status === 200, String(login.status));
  }
  const badLogin = await call("POST", "/api/auth/login", { body: { email: mixed, password: "wrong-password" } });
  check("パスワードが違えば 401", badLogin.status === 401, String(badLogin.status));
  for (const [label, body] of [["メールが配列", { email: ["a@b.co"], password: SECRET }], ["パスワードがオブジェクト", { email: mixed, password: { a: 1 } }], ["パスワードが長すぎる", { email: mixed, password: "x".repeat(129) }]]) {
    const r = await call("POST", "/api/auth/login", { body });
    check(`ログインの不正な入力は 400（500 にならない）: ${label}`, r.status === 400, String(r.status));
  }
  const longName = await call("POST", "/api/auth/register", { body: { email: `long-${stamp}@example.com`, password: SECRET, name: "あ".repeat(101) } });
  check("101 文字の名前での登録は 400（500 にならない）", longName.status === 400, String(longName.status));
  const longPassword = await call("POST", "/api/auth/register", { body: { email: `long2-${stamp}@example.com`, password: "x".repeat(129), name: "確認" } });
  check("129 文字のパスワードでの登録は 400", longPassword.status === 400, String(longPassword.status));

  const noAuth = await call("GET", "/api/items");
  check("未ログインは 401 で、{ code, message } の形", noAuth.status === 401 && noAuth.error?.code === "UNAUTHORIZED" && typeof noAuth.error?.message === "string", JSON.stringify(noAuth.error));

  const noHousehold = await call("GET", "/api/items", { token });
  check("世帯がないと 403 で、{ code, message } の形", noHousehold.status === 403 && noHousehold.error?.code === "FORBIDDEN", JSON.stringify(noHousehold.error));

  // ── 世帯 ──
  console.log("\n世帯");
  const badName = await call("POST", "/api/households", { token, body: { name: ["x"] } });
  check("世帯名が配列なら 400", badName.status === 400, String(badName.status));
  const longHousehold = await call("POST", "/api/households", { token, body: { name: "あ".repeat(101) } });
  check("101 文字の世帯名は 400", longHousehold.status === 400, String(longHousehold.status));
  const household = await call("POST", "/api/households", { token, body: { name: "確認家" } });
  check("世帯を作れる", household.status === 201, String(household.status));
  const notUuid = await call("GET", "/api/households/not-a-uuid", { token });
  check("世帯 ID が UUID でなければ 404（500 にならない）", notUuid.status === 404, String(notUuid.status));

  const other = await call("POST", "/api/auth/register", { body: { email: `verify-hard-b-${stamp}@example.com`, password: SECRET, name: "別の人" } });
  const joinBadType = await call("POST", "/api/households/join", { token: other.data.token, body: { invite_code: { $ne: null } } });
  check("招待コードがオブジェクトなら 400", joinBadType.status === 400, String(joinBadType.status));
  const joinLong = await call("POST", "/api/households/join", { token: other.data.token, body: { invite_code: "x".repeat(21) } });
  check("招待コードが長すぎれば 400", joinLong.status === 400, String(joinLong.status));
  const join1 = await call("POST", "/api/households/join", { token: other.data.token, body: { invite_code: household.data.invite_code } });
  check("招待コードで参加できる", join1.status === 200, String(join1.status));

  // ── カテゴリ ──
  console.log("\nカテゴリ");
  const categories = (await call("GET", "/api/categories", { token })).data;
  const categoryId = categories[0].id;
  const catEmpty = await call("POST", "/api/categories", { token, body: { name: "  " } });
  check("空のカテゴリ名は 400", catEmpty.status === 400, String(catEmpty.status));
  const catLong = await call("POST", "/api/categories", { token, body: { name: "あ".repeat(101) } });
  check("101 文字のカテゴリ名は 400", catLong.status === 400, String(catLong.status));
  const catIcon = await call("POST", "/api/categories", { token, body: { name: "新しい", icon: "🍎".repeat(11) } });
  check("11 文字のアイコンは 400", catIcon.status === 400, String(catIcon.status));
  const catOk = await call("POST", "/api/categories", { token, body: { name: "確認用", icon: "🍎", sort_order: 3 } });
  check("正しいカテゴリは作れる", catOk.status === 201, String(catOk.status));
  const catBadId = await call("PUT", "/api/categories/xyz", { token, body: { name: "x" } });
  check("カテゴリ ID が UUID でなければ 404", catBadId.status === 404, String(catBadId.status));

  // ── アイテム ──
  console.log("\nアイテム");
  const item = await call("POST", "/api/items", { token, body: { name: "  牛乳  ", category_id: categoryId, quantity: 2, expiry_date: "2027-03-01", price: 200, memo: "メモ" } });
  check("正しいアイテムは、今までどおり登録できる（名前は前後の空白を取る）", item.status === 201 && item.data.name === "牛乳", `${item.status} ${item.data?.name}`);
  const cases = [
    ["名前が配列", { name: ["a"] }],
    ["名前が 256 文字", { name: "あ".repeat(256) }],
    ["数量が小数", { name: "a", quantity: 1.5 }],
    ["数量が負", { name: "a", quantity: -1 }],
    ["数量が巨大", { name: "a", quantity: 2_000_000_000 }],
    ["数量が文字列", { name: "a", quantity: "3" }],
    ["消費期限が存在しない日付", { name: "a", expiry_date: "2027-02-30" }],
    ["消費期限が日付でない", { name: "a", expiry_date: "あした" }],
    ["メモが長すぎる", { name: "a", memo: "あ".repeat(2001) }],
    ["カテゴリが UUID でない", { name: "a", category_id: "xyz" }],
    ["他の世帯・存在しないカテゴリ", { name: "a", category_id: "00000000-0000-0000-0000-000000000000" }],
  ];
  for (const [label, body] of cases) {
    const r = await call("POST", "/api/items", { token, body });
    check(`登録の不正な入力は 400: ${label}`, r.status === 400, String(r.status));
  }
  const id = item.data?.id;
  const putCases = [
    ["名前が空", { name: "" }],
    ["数量が負", { quantity: -5 }],
    ["金額が小数", { price: 1.5 }],
    ["金額が負", { price: -1 }],
    ["金額が巨大", { price: 99_999_999_999 }],
    ["消費期限が存在しない日付", { expiry_date: "2027-13-01" }],
    ["カテゴリが他の世帯のもの", { category_id: "00000000-0000-0000-0000-000000000000" }],
  ];
  for (const [label, body] of putCases) {
    const r = await call("PUT", `/api/items/${id}`, { token, body });
    check(`更新の不正な入力は 400（500 にならない）: ${label}`, r.status === 400, String(r.status));
  }
  const putOk = await call("PUT", `/api/items/${id}`, { token, body: { quantity: 5, price: null, expiry_date: null, memo: null } });
  check("正しい更新は通る。任意項目は null で消せる", putOk.status === 200 && putOk.data.quantity === 5 && putOk.data.price === null && putOk.data.expiry_date === null && putOk.data.memo === null, JSON.stringify(putOk.data));
  const partial = await call("PUT", `/api/items/${id}`, { token, body: { name: "牛乳（特売）" } });
  check("名前だけの更新では、ほかの値は変わらない", partial.status === 200 && partial.data.quantity === 5 && partial.data.name === "牛乳（特売）", JSON.stringify(partial.data));
  const getBad = await call("GET", "/api/items/not-a-uuid", { token });
  check("アイテム ID が UUID でなければ 404（500 にならない）", getBad.status === 404, String(getBad.status));
  const delBad = await call("DELETE", "/api/items/not-a-uuid", { token });
  check("削除も、UUID でなければ 404", delBad.status === 404, String(delBad.status));
  const filterBad = await call("GET", "/api/items?category_id=xyz", { token });
  check("カテゴリの絞り込みが UUID でなければ 400", filterBad.status === 400, String(filterBad.status));
  const filterEmpty = await call("GET", "/api/items?category_id=", { token });
  check("カテゴリの絞り込みが空なら、全件（今までどおり）", filterEmpty.status === 200, String(filterEmpty.status));

  // ── 他の世帯のカテゴリ（実在する、別の世帯のカテゴリ ID）──
  console.log("\n他の世帯のカテゴリ");
  const stranger = (await call("POST", "/api/auth/register", { body: { email: `verify-hard-c-${stamp}@example.com`, password: SECRET, name: "他の世帯" } })).data.token;
  await call("POST", "/api/households", { token: stranger, body: { name: "他の家" } });
  const foreignCategory = (await call("GET", "/api/categories", { token: stranger })).data[0].id;
  const useForeignOnCreate = await call("POST", "/api/items", { token, body: { name: "横取り", category_id: foreignCategory } });
  check("他の世帯の実在するカテゴリでは、アイテムを登録できない（400）", useForeignOnCreate.status === 400, String(useForeignOnCreate.status));
  const useForeignOnUpdate = await call("PUT", `/api/items/${id}`, { token, body: { category_id: foreignCategory } });
  check("他の世帯の実在するカテゴリへは、更新で付け替えられない（400）", useForeignOnUpdate.status === 400, String(useForeignOnUpdate.status));
  const ownCategoryUpdate = await call("PUT", `/api/items/${id}`, { token, body: { category_id: categoryId } });
  check("自分の世帯のカテゴリへは付け替えられる", ownCategoryUpdate.status === 200 && ownCategoryUpdate.data.category_id === categoryId, String(ownCategoryUpdate.status));

  // ── 冪等性 ──
  console.log("\n冪等性キー");
  const key = `verify-${stamp}`.slice(0, 60);
  const first = await call("POST", "/api/items", { token, headers: { "Idempotency-Key": key }, body: { name: "" } });
  const second = await call("POST", "/api/items", { token, headers: { "Idempotency-Key": key }, body: { name: "直した名前", quantity: 1 } });
  check("失敗した応答は記録されない。同じキーでも、入力を直せば通る", first.status === 400 && second.status === 201, `${first.status} → ${second.status}`);
  const third = await call("POST", "/api/items", { token, headers: { "Idempotency-Key": key }, body: { name: "別の名前" } });
  check("成功した応答は、同じキーなら同じ応答を返す（二重登録しない）", third.status === 201 && third.data.id === second.data.id, `${third.status} ${third.data?.id === second.data?.id}`);
  const headers = { "Idempotency-Key": key + "-parallel" };
  const name = "Concurrent registration " + stamp;
  const sends = await Promise.all(Array.from({ length: 8 }, () =>
    call("POST", "/api/items", { token, headers, body: { name, quantity: 1 } })
  ));
  const inventory = (await call("GET", "/api/items", { token })).data;
  check("同時送信でも同じ登録結果を返し、在庫は1件だけ増える",
    sends.every(r => r.status === 201 && r.data.id === sends[0].data.id) &&
    inventory.filter(item => item.name === name).length === 1);
  if (config.features.dealLinks) {
    const url = "https://example.com/" + stamp;
    const deal = await call("POST", "/api/deals", { token, headers, body: { name, url } });
    check("別の登録操作では同じキーでも独立して処理する",
      deal.status === 201 && deal.data?.items?.some(site => site.url === url));
  }
  const longKey = await call("POST", "/api/items", { token, headers: { "Idempotency-Key": "k".repeat(100) }, body: { name: "長いキー" } });
  check("長すぎる冪等性キーは無視して、通常どおり登録する", longKey.status === 201, String(longKey.status));

  // ── 買い物メモ ──
  console.log("\n買い物メモ");
  const shopBad = await call("POST", "/api/shopping", { token, body: { name: { a: 1 } } });
  check("名前がオブジェクトなら 400", shopBad.status === 400, String(shopBad.status));
  const shopLong = await call("POST", "/api/shopping", { token, body: { name: "x", note: "あ".repeat(1001) } });
  check("メモが長すぎれば 400", shopLong.status === 400, String(shopLong.status));
  const shop = await call("POST", "/api/shopping", { token, body: { name: "卵", note: "特売" } });
  check("正しい買い物メモは作れる", shop.status === 201, String(shop.status));
  const badStatus = await call("PUT", `/api/shopping/${shop.data.id}`, { token, body: { status: "hacked" } });
  check("不正な状態は 400", badStatus.status === 400, String(badStatus.status));
  const done = await call("PUT", `/api/shopping/${shop.data.id}`, { token, body: { status: "done" } });
  check("完了にすると、完了日時が入る", done.status === 200 && done.data.status === "done" && done.data.done_at !== null, JSON.stringify(done.data));
  const reopened = await call("PUT", `/api/shopping/${shop.data.id}`, { token, body: { status: "open" } });
  check("未完了に戻すと、完了日時が消える", reopened.status === 200 && reopened.data.status === "open" && reopened.data.done_at === null, JSON.stringify(reopened.data));

  // ── セリフ ──
  console.log("\nセリフ（品名の特殊文字）");
  const special = await call("POST", "/api/items", { token, body: { name: "牛乳$&$1特売", quantity: 1, expiry_date: new Date(Date.now() + 86_400_000).toISOString().slice(0, 10) } });
  check("特殊な文字を含む品名で登録できる", special.status === 201, String(special.status));
  // 期限が近い物があると、セリフは期限の警告になる。テンプレートは毎回ランダムに選ばれるので、何回か取って見る
  const messages = [];
  for (let i = 0; i < 15; i++) {
    const msg = await call("GET", "/api/kiro/message", { token });
    if (msg.data?.type === "expiry_warning") messages.push(msg.data.message);
  }
  check("期限の警告のセリフが返る", messages.length > 0, `${messages.length} 件`);
  check("品名が、そのまま入るセリフがある（$& が展開されない）", messages.some((m) => m.includes("牛乳$&$1特売")), JSON.stringify(messages.slice(0, 2)));
  check("埋め込み忘れ（{item}）が残るセリフはない", messages.every((m) => !m.includes("{item}")));

  // 後始末（確認用の世帯の物は、確認用アカウントごと残る。開発用 DB だけで使うこと）
}

runMain(main);
