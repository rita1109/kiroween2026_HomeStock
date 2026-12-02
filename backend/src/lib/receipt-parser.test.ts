import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeLine, parseReceiptText } from "./receipt-parser.js";

const categories = [
  { name: "食べ物", keywords: ["牛乳", "パン", "卵"] },
  { name: "事務用品", keywords: ["ペン", "ノート"] },
];

// Tesseract（jpn+eng）が実際に出力したテキスト（画像生成したレシート）。
// 文字間の空白、¥→\ の誤認識、桁区切りの「.」、認識ミスをそのまま含む。
const REAL_OCR_OUTPUT = `スー パー お うち 駅 前 店
2026 年 11 月 30 日 18:42
牛乳 1L\\198

食パン 6 枚 切 \\148
卵 10 個 入 ¥248

トイ レッ トペ ー パ ー \\398
ポー ル ペ ッ ン 黒 \\110
小計 \\1,102

消費 税 \\88

合計 \\1,190

お 預り \\2.000
`;

test("normalizeLine: 文字間の空白を詰め、\\ を ¥ に直す", () => {
  assert.equal(normalizeLine("トイ レッ トペ ー パ ー \\398"), "トイレットペーパー ¥398");
  assert.equal(normalizeLine("卵 10 個 入 ¥248"), "卵 10個入 ¥248");
});

test("normalizeLine: 全角の数字と円記号を半角にする", () => {
  assert.equal(normalizeLine("牛乳　１Ｌ　￥１９８"), "牛乳 1L ¥198");
});

test("parseReceiptText: 実際のOCR出力から商品だけを取り出す", () => {
  const items = parseReceiptText(REAL_OCR_OUTPUT, categories);

  assert.deepEqual(
    items.map((i) => [i.name, i.price]),
    [
      ["牛乳 1L", 198],
      ["食パン 6枚切", 148],
      ["卵 10個入", 248],
      ["トイレットペーパー", 398],
      ["ポールペッン黒", 110], // 認識ミスは直せない。確認画面で修正する
    ]
  );
});

test("parseReceiptText: 日付・時刻・合計・お預りは商品にしない", () => {
  const items = parseReceiptText(REAL_OCR_OUTPUT, categories);
  const names = items.map((i) => i.name).join("|");

  assert.ok(!names.includes("2026"), "日付行を商品にしていない");
  assert.ok(!names.includes("計"), "小計・合計を商品にしていない");
  assert.ok(!names.includes("預"), "お預りを商品にしていない");
  assert.ok(!items.some((i) => i.price === 42), "時刻 18:42 の 42 を金額にしていない");
});

test("parseReceiptText: カテゴリ候補は渡された設定のキーワードで決まる", () => {
  const items = parseReceiptText("牛乳 1L ¥198\n水 2L ¥100", categories);

  assert.equal(items[0].category_suggestion, "食べ物");
  // 「水」は上の設定にキーワードがないので提案しない（別アプリの設定なら別の結果になる）
  assert.equal(items[1].category_suggestion, null);

  const disaster = [{ name: "水", keywords: ["水"] }];
  assert.equal(parseReceiptText("水 2L ¥100", disaster)[0].category_suggestion, "水");
});

test("parseReceiptText: 「×2」を数量として取り出す", () => {
  const [item] = parseReceiptText("ヨーグルト ×3 ¥504", categories);
  assert.equal(item.name, "ヨーグルト");
  assert.equal(item.quantity, 3);
  assert.equal(item.price, 504);
});

test("parseReceiptText: 数字だけの行や金額のない行は無視する", () => {
  assert.deepEqual(parseReceiptText("4901234567894\nスーパーおうち\n\n", categories), []);
});
