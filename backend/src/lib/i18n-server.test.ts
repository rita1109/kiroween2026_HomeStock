import { test } from "node:test";
import assert from "node:assert/strict";
import { parseLang } from "./lang.js";
import { mergeOverlay } from "./overlay.js";
import { MESSAGE_ENTRIES, translateMessage } from "./server-messages.js";

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");

test("parseLang: 先頭の言語だけを見る。英語以外・未指定は日本語", () => {
  assert.equal(parseLang("en"), "en");
  assert.equal(parseLang("en-US,en;q=0.9"), "en");
  assert.equal(parseLang("EN-gb"), "en");
  assert.equal(parseLang("ja"), "ja");
  assert.equal(parseLang("ja,en-US;q=0.9"), "ja");
  assert.equal(parseLang("fr-FR,en;q=0.8"), "ja");
  assert.equal(parseLang(undefined), "ja");
  assert.equal(parseLang(""), "ja");
});

test("translateMessage: 完全に一致する文を、英語にする", () => {
  assert.equal(translateMessage("アイテムが見つかりません"), "Item not found");
  assert.equal(translateMessage("無効なトークンです"), "Invalid token");
  assert.equal(translateMessage("メールアドレスまたはパスワードが正しくありません"), "Incorrect email address or password");
});

test("translateMessage: 数値や項目名が入る文を、英語にする（項目名も英語にそろえる）", () => {
  assert.equal(translateMessage("アイテム名は必須です"), "Item name is required");
  assert.equal(translateMessage("アイテム名は255文字以内で入力してください"), "Item name must be 255 characters or fewer");
  assert.equal(translateMessage("数量は0〜1,000,000の整数で指定してください"), "Quantity must be a whole number from 0 to 1,000,000");
  assert.equal(translateMessage("消費期限は YYYY-MM-DD の形式で、実在する日付を指定してください"), "Expiry date must be a real date in YYYY-MM-DD format");
  assert.equal(translateMessage("金額は0〜10,000,000の整数（円）で指定してください"), "Price must be a whole number of yen from 0 to 10,000,000");
  assert.equal(translateMessage("品名は1〜100文字で入力してください"), "Item name must be 1 to 100 characters");
  assert.equal(translateMessage("登録できるサイトは30件までです。使わないものを削除してください"), "You can save up to 30 sites. Please delete ones you don't use");
});

test("translateMessage: 辞書にない文は、そのまま返す（理由は伝わる）", () => {
  assert.equal(translateMessage("知らない文です"), "知らない文です");
  assert.equal(translateMessage(""), "");
});

test("辞書: 日本語と英語の {} が同じで、英語に日本語が混ざらない", () => {
  for (const [ja, en] of MESSAGE_ENTRIES) {
    assert.equal(placeholders(ja), placeholders(en), `{} が食い違い: ${ja}`);
    assert.ok(!/[\u3040-\u30ff\u3400-\u9fff]/.test(en), `英語に日本語が混ざっている: ${en}`);
    assert.ok(en.trim().length > 0, `英語が空: ${ja}`);
  }
});

test("辞書: 同じ日本語の文が、2 回登録されていない", () => {
  const seen = new Set<string>();
  for (const [ja] of MESSAGE_ENTRIES) {
    assert.ok(!seen.has(ja), `重複: ${ja}`);
    seen.add(ja);
  }
});

test("mergeOverlay: 文字列を置き換え、英語版にない項目は日本語のまま残す", () => {
  const base = { appName: "おうち", icon: "🏠", pwa: { shortName: "お", themeColor: "#fff" } };
  const merged = mergeOverlay(base, { appName: "Home", pwa: { shortName: "H" } });
  assert.deepEqual(merged, { appName: "Home", icon: "🏠", pwa: { shortName: "H", themeColor: "#fff" } });
  assert.equal(base.appName, "おうち", "元の設定を書き換えない");
});

test("mergeOverlay: オブジェクトの配列は、同じ位置どうしを重ねる（keywords などは残る）", () => {
  const base = { categories: [{ name: "水", icon: "💧", keywords: ["水"] }, { name: "食料", icon: "🍚", keywords: ["米"] }] };
  const merged = mergeOverlay(base, { categories: [{ name: "Water" }, { name: "Food" }] });
  assert.deepEqual(merged.categories, [
    { name: "Water", icon: "💧", keywords: ["水"] },
    { name: "Food", icon: "🍚", keywords: ["米"] },
  ]);
});

test("mergeOverlay: 文字列の配列は丸ごと置き換える。件数が違うときは日本語のまま", () => {
  assert.deepEqual(mergeOverlay({ lines: ["あ", "い"] }, { lines: ["a", "b"] }), { lines: ["a", "b"] });
  assert.deepEqual(mergeOverlay({ lines: ["あ", "い"] }, { lines: ["a"] }), { lines: ["あ", "い"] });
});

test("mergeOverlay: trivia.daily は message だけ重ね、month・day は残る", () => {
  const base = { daily: [{ month: 9, day: 1, message: "防災の日" }] };
  assert.deepEqual(mergeOverlay(base, { daily: [{ message: "Disaster Prevention Day" }] }), { daily: [{ month: 9, day: 1, message: "Disaster Prevention Day" }] });
});

test("mergeOverlay: 英語版がない・型が違うときは、日本語のまま", () => {
  const base = { a: "あ", n: 3, o: { x: "え" } };
  assert.deepEqual(mergeOverlay(base, null), base);
  assert.deepEqual(mergeOverlay(base, undefined), base);
  assert.deepEqual(mergeOverlay(base, { a: 5, o: "string" }), base);
  assert.deepEqual(mergeOverlay(base, { unknown: "x" }), base);
});
