import { test } from "node:test";
import assert from "node:assert/strict";
import { enhanceContrast } from "../../frontend/src/lib/image-preprocess.ts";

/** 0〜255 の輝度の列から、RGBA の画素を作る（アルファは 255） */
function pixels(grays) {
  const data = new Uint8ClampedArray(grays.length * 4);
  grays.forEach((g, i) => {
    data[i * 4] = g;
    data[i * 4 + 1] = g;
    data[i * 4 + 2] = g;
    data[i * 4 + 3] = 255;
  });
  return data;
}
const grayAt = (data, i) => data[i * 4];

test("薄いレシート（明るさが 100〜160 に収まる）を、0〜255 に引き伸ばす（要件1-1）", () => {
  // 薄い印字: 背景は 160、文字は 100
  const grays = [...Array(500).fill(160), ...Array(500).fill(100)];
  const data = pixels(grays);
  assert.equal(enhanceContrast(data), true);
  assert.equal(grayAt(data, 0), 255); // 背景は白に
  assert.equal(grayAt(data, 999), 0); // 文字は黒に
});

test("すべての画素が、同じ輝度の灰色（R=G=B）になる（グレースケール）", () => {
  const data = new Uint8ClampedArray([200, 100, 50, 255, 10, 220, 30, 255, 120, 120, 250, 255, 255, 255, 255, 255]);
  enhanceContrast(data);
  for (let i = 0; i < 4; i++) {
    assert.equal(data[i * 4], data[i * 4 + 1]);
    assert.equal(data[i * 4], data[i * 4 + 2]);
  }
});

test("アルファ値は変えない（要件1-3）", () => {
  const grays = [...Array(500).fill(160), ...Array(500).fill(100)];
  const data = pixels(grays);
  data[3] = 128;
  data[7] = 0;
  enhanceContrast(data);
  assert.equal(data[3], 128);
  assert.equal(data[7], 0);
  assert.equal(data[11], 255);
});

test("単色の画像は、引き伸ばさない（0 での割り算・ノイズの増幅を避ける・要件1-2）", () => {
  const white = pixels(Array(1000).fill(255));
  assert.equal(enhanceContrast(white), false);
  assert.ok(white.every((v, i) => (i % 4 === 3 ? v === 255 : v === 255)));

  const gray = pixels(Array(1000).fill(128));
  assert.equal(enhanceContrast(gray), false);
  assert.equal(grayAt(gray, 0), 128);

  // ほぼ単色（わずかなムラ）も、引き伸ばさない
  const nearly = pixels([...Array(500).fill(200), ...Array(500).fill(210)]);
  assert.equal(enhanceContrast(nearly), false);
});

test("すでにコントラストが十分な画像は、グレースケールにするだけで、明るさを変えない（要件1-2）", () => {
  const grays = [...Array(500).fill(255), ...Array(500).fill(0)];
  const data = pixels(grays);
  assert.equal(enhanceContrast(data), false);
  assert.equal(grayAt(data, 0), 255);
  assert.equal(grayAt(data, 999), 0);
});

test("極端な外れ値（ごく一部の真っ白・真っ黒）に、引き伸ばしが引きずられない", () => {
  // 大半は 100〜160。1000 画素のうち、真っ黒が 3 画素、真っ白が 3 画素
  const grays = [...Array(497).fill(160), ...Array(497).fill(100), 0, 0, 0, 255, 255, 255];
  const data = pixels(grays);
  assert.equal(enhanceContrast(data), true);
  assert.equal(grayAt(data, 0), 255);
  assert.equal(grayAt(data, 600), 0);
});

test("結果は、いつも 0〜255 に収まる。空の入力でも例外にしない", () => {
  const data = pixels(Array.from({ length: 1000 }, (_, i) => 90 + (i % 60)));
  enhanceContrast(data);
  assert.ok(data.every((v) => v >= 0 && v <= 255));
  assert.equal(enhanceContrast(new Uint8ClampedArray(0)), false);
});

test("階調（暗い順・明るい順）は、引き伸ばしのあとも保たれる", () => {
  const grays = Array.from({ length: 1000 }, (_, i) => 80 + Math.floor((i / 1000) * 100)); // 80〜179 の連続
  const data = pixels(grays);
  enhanceContrast(data);
  for (let i = 1; i < 1000; i++) assert.ok(grayAt(data, i) >= grayAt(data, i - 1), `順序が保たれる: ${i}`);
});
