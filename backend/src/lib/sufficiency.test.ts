import { test } from "node:test";
import assert from "node:assert/strict";
import { calculateSufficiency, levelOf, type SufficiencyCategory } from "./sufficiency.js";

const water: SufficiencyCategory = { name: "水", icon: "💧", unit: "本(500ml)", perPersonPerDay: 6 };
const food: SufficiencyCategory = { name: "食料", icon: "🍚", unit: "食", perPersonPerDay: 3 };
const medicine: SufficiencyCategory = { name: "医薬品", icon: "💊" };

test("必要量は 1人1日の量 × 人数 × 日数。充足率と日数を返す（要件2-1,2-3,2-4）", () => {
  const r = calculateSufficiency({
    memberCount: 4,
    targetDays: 7,
    categories: [water],
    stockByCategory: { 水: 90 },
  });
  assert.equal(r.categories[0].required, 168);
  assert.equal(r.categories[0].stock, 90);
  assert.equal(r.categories[0].ratio, 0.5357);
  assert.equal(r.categories[0].days_covered, 3.75); // 90 ÷ (6 × 4)
});

test("人数や日数を変えると結果が変わる（要件2-8）", () => {
  const base = { categories: [water], stockByCategory: { 水: 84 } };
  const two = calculateSufficiency({ ...base, memberCount: 2, targetDays: 7 });
  const four = calculateSufficiency({ ...base, memberCount: 4, targetDays: 7 });
  const twoLong = calculateSufficiency({ ...base, memberCount: 2, targetDays: 14 });
  assert.equal(two.categories[0].ratio, 1); // 必要 84、在庫 84
  assert.equal(four.categories[0].ratio, 0.5); // 必要 168
  assert.equal(twoLong.categories[0].ratio, 0.5); // 必要 168
  assert.equal(two.categories[0].days_covered, 7);
  assert.equal(four.categories[0].days_covered, 3.5);
});

test("充足率は 100% が上限。日数は上限なし", () => {
  const r = calculateSufficiency({
    memberCount: 2,
    targetDays: 7,
    categories: [water],
    stockByCategory: { 水: 500 },
  });
  assert.equal(r.categories[0].ratio, 1);
  assert.equal(r.categories[0].days_covered, 41.67);
});

test("在庫が 0 のカテゴリ、在庫の行が無いカテゴリは 0% / 0日（要件2-2）", () => {
  const r = calculateSufficiency({
    memberCount: 2,
    targetDays: 7,
    categories: [water, food],
    stockByCategory: { 水: 0 },
  });
  for (const c of r.categories) {
    assert.equal(c.stock, 0);
    assert.equal(c.ratio, 0);
    assert.equal(c.days_covered, 0);
  }
  assert.equal(r.overall?.ratio, 0);
});

test("1人1日の量が未設定のカテゴリは計算から除き、除いたと分かる（要件2-6）", () => {
  const r = calculateSufficiency({
    memberCount: 2,
    targetDays: 7,
    categories: [water, medicine],
    stockByCategory: { 水: 84, 医薬品: 5 },
  });
  assert.deepEqual(r.categories.map((c) => c.name), ["水"]);
  assert.deepEqual(r.excluded, ["医薬品"]);
});

test("0 以下の量も未設定と同じく除く（0 での割り算を避ける）", () => {
  const r = calculateSufficiency({
    memberCount: 2,
    targetDays: 7,
    categories: [{ name: "壊れた設定", icon: "x", perPersonPerDay: 0 }],
    stockByCategory: { 壊れた設定: 10 },
  });
  assert.equal(r.overall, null);
  assert.deepEqual(r.excluded, ["壊れた設定"]);
});

test("全体の日数は、いちばん少ないカテゴリの日数。率は平均（要件2-5）", () => {
  const r = calculateSufficiency({
    memberCount: 2,
    targetDays: 7,
    categories: [water, food],
    // 水: 84 ÷ (6×2) = 7日 / 食料: 21 ÷ (3×2) = 3.5日
    stockByCategory: { 水: 84, 食料: 21 },
  });
  assert.equal(r.overall?.days_covered, 3.5);
  assert.equal(r.overall?.weakest, "食料");
  // 水 100%、食料 21 ÷ 42 = 50% → 平均 75%
  assert.equal(r.overall?.ratio, 0.75);
});

test("計算できるカテゴリがなければ overall は null", () => {
  const r = calculateSufficiency({ memberCount: 2, targetDays: 7, categories: [medicine], stockByCategory: {} });
  assert.equal(r.overall, null);
  assert.deepEqual(r.categories, []);
});

test("色分けの境界: 80% 以上は high、50〜79% は mid、50% 未満は low（要件2-7）", () => {
  assert.equal(levelOf(1), "high");
  assert.equal(levelOf(0.8), "high");
  assert.equal(levelOf(0.79), "mid");
  assert.equal(levelOf(0.5), "mid");
  assert.equal(levelOf(0.49), "low");
  assert.equal(levelOf(0), "low");
});
