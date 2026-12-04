import { test } from "node:test";
import assert from "node:assert/strict";
import {
  applyCorrections,
  MAX_CORRECTIONS_PER_REQUEST,
  normalizeOcrText,
  validateCorrections,
  type LearnedCorrection,
} from "./ocr-corrections.js";

const CATEGORY = "123e4567-e89b-12d3-a456-426614174000";

test("全角半角・空白・大文字小文字の違いを除いて、同じ値にする（要件3-2）", () => {
  const a = normalizeOcrText("牛乳 1L");
  assert.equal(a, "牛乳1l");
  assert.equal(normalizeOcrText("牛乳１Ｌ"), a);
  assert.equal(normalizeOcrText("牛乳1l"), a);
  assert.equal(normalizeOcrText("  牛 乳　1 L  "), a);
  assert.notEqual(normalizeOcrText("牛乳 2L"), a);
});

test("正しい入力を通し、読み取られた文字は正規化する", () => {
  const r = validateCorrections({ corrections: [{ original_text: "ポー ル ペ ッ ン 黒", corrected_name: "ボールペン 黒", category_id: CATEGORY }] });
  assert.deepEqual(r, { ok: true, value: [{ originalText: "ポールペッン黒", correctedName: "ボールペン 黒", categoryId: CATEGORY }] });
});

test("カテゴリが未指定でもよい（品名だけ直したとき）", () => {
  const r = validateCorrections({ corrections: [{ original_text: "ポールペッン", corrected_name: "ボールペン" }] });
  assert.equal(r.ok && r.value[0].categoryId, null);
});

test("学ぶことがないもの（品名が同じで、カテゴリの指定もない）は除く", () => {
  const r = validateCorrections({ corrections: [{ original_text: "牛乳 1L", corrected_name: "牛乳１Ｌ" }] });
  assert.deepEqual(r, { ok: true, value: [] });
  // カテゴリがあれば、品名が同じでも学ぶ（カテゴリを直したため）
  const withCategory = validateCorrections({ corrections: [{ original_text: "牛乳 1L", corrected_name: "牛乳 1L", category_id: CATEGORY }] });
  assert.equal(withCategory.ok && withCategory.value.length, 1);
});

test("同じ文字が複数あれば、あとのものを使う（要件3-4）", () => {
  const r = validateCorrections({
    corrections: [
      { original_text: "ポールペン", corrected_name: "古い" },
      { original_text: "ポール ペン", corrected_name: "新しい" },
    ],
  });
  assert.deepEqual(r.ok && r.value.map((c) => c.correctedName), ["新しい"]);
});

test("不正な入力は通さない（要件3-6）", () => {
  const bad = [
    undefined,
    null,
    {},
    { corrections: "x" },
    { corrections: [null] },
    { corrections: [{ original_text: 1, corrected_name: "a" }] },
    { corrections: [{ original_text: "a", corrected_name: 1 }] },
    { corrections: [{ original_text: "   ", corrected_name: "a" }] },
    { corrections: [{ original_text: "a".repeat(201), corrected_name: "b" }] },
    { corrections: [{ original_text: "a", corrected_name: "" }] },
    { corrections: [{ original_text: "a", corrected_name: "あ".repeat(101) }] },
    { corrections: [{ original_text: "a", corrected_name: "b", category_id: "not-a-uuid" }] },
    { corrections: [{ original_text: "a", corrected_name: "b", category_id: 5 }] },
    { corrections: Array.from({ length: MAX_CORRECTIONS_PER_REQUEST + 1 }, (_, i) => ({ original_text: `x${i}`, corrected_name: "y" })) },
  ];
  for (const body of bad) assert.equal(validateCorrections(body).ok, false, `通さないはず: ${JSON.stringify(body)?.slice(0, 60)}`);
});

test("学習した内容を、読み取り結果に反映する（要件3-2）", () => {
  const learned = new Map<string, LearnedCorrection>([[normalizeOcrText("ポールペッン黒"), { correctedName: "ボールペン 黒", categoryName: "事務用品" }]]);
  const items = [
    { name: "牛乳 1L", quantity: 1, price: 198, category_suggestion: "食べ物" },
    { name: "ポール ペッン黒", quantity: 1, price: 110, category_suggestion: null },
  ];
  const result = applyCorrections(items, learned);
  assert.deepEqual(result[0], { ...items[0], original_text: "牛乳 1L", learned: false });
  assert.equal(result[1].name, "ボールペン 黒");
  assert.equal(result[1].category_suggestion, "事務用品");
  assert.equal(result[1].original_text, "ポール ペッン黒"); // 読み取られた文字は、そのまま残す
  assert.equal(result[1].learned, true);
  assert.equal(result[1].price, 110);
});

test("学習したカテゴリがなければ、キーワードからの提案を保つ", () => {
  const learned = new Map<string, LearnedCorrection>([[normalizeOcrText("牛にゅう"), { correctedName: "牛乳", categoryName: null }]]);
  const [item] = applyCorrections([{ name: "牛にゅう", quantity: 1, price: null, category_suggestion: "食べ物" }], learned);
  assert.equal(item.name, "牛乳");
  assert.equal(item.category_suggestion, "食べ物");
  assert.equal(item.learned, true);
});

test("学習がなければ、何も変えない", () => {
  const items = [{ name: "卵", quantity: 1, price: 248, category_suggestion: null }];
  assert.deepEqual(applyCorrections(items, new Map())[0], { ...items[0], original_text: "卵", learned: false });
});
