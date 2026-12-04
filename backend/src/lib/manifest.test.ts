import { test } from "node:test";
import assert from "node:assert/strict";
import { buildIconSvg, buildManifest, safeColor } from "./manifest.js";

const source = {
  appName: "おうちストック 防災",
  appIcon: "🛡️",
  description: "もしもの備えを、いつもの安心に",
  pwa: { shortName: "防災ストック", themeColor: "#a855f7", backgroundColor: "#1a1a2e" },
};

test("config の値から manifest を作る（アプリ名・色・アイコン）", () => {
  const m = buildManifest(source);
  assert.equal(m.name, "おうちストック 防災");
  assert.equal(m.short_name, "防災ストック");
  assert.equal(m.theme_color, "#a855f7");
  assert.equal(m.background_color, "#1a1a2e");
  assert.equal(m.start_url, "/");
  assert.equal(m.display, "standalone");
  assert.deepEqual(m.icons[0], { src: "/api/manifest-icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" });
});

test("短い名前が空なら、アプリ名を使う。pwa が無い config でも壊れない", () => {
  assert.equal(buildManifest({ ...source, pwa: { ...source.pwa, shortName: "" } }).short_name, "おうちストック 防災");
  const noPwa = buildManifest({ ...source, pwa: undefined as never });
  assert.equal(noPwa.short_name, "おうちストック 防災");
  assert.match(noPwa.theme_color, /^#[0-9a-f]{6}$/i);
});

test("色は #rgb / #rrggbb だけを通し、それ以外は既定の色にする", () => {
  assert.equal(safeColor("#fff", "#000000"), "#fff");
  assert.equal(safeColor("#A855F7", "#000000"), "#A855F7");
  for (const bad of ["red", "#ggg", "#12345", "url(javascript:alert(1))", '"/><script>', "", null, undefined, 5]) {
    assert.equal(safeColor(bad, "#000000"), "#000000", `通さないはず: ${String(bad)}`);
  }
});

test("アイコンの SVG に、絵文字が入り、特殊文字はエスケープされる", () => {
  const svg = buildIconSvg(source);
  assert.match(svg, /^<svg /);
  assert.ok(svg.includes("🛡️"));
  assert.ok(svg.includes('fill="#1a1a2e"'));
  const evil = buildIconSvg({ appIcon: '<script>alert(1)</script>&"', pwa: { ...source.pwa, backgroundColor: '"/><script>' } });
  assert.ok(!evil.includes("<script>"));
  assert.ok(evil.includes("&lt;script&gt;"));
  assert.ok(evil.includes('fill="#1a1a2e"')); // 不正な色は既定の色に置き換わる
});
