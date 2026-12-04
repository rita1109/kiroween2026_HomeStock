#!/usr/bin/env node
/**
 * アクセシビリティの自動検査（axe-core。WCAG 2.x の A / AA）。2 つのアプリの主な画面を、3 つのテーマで調べる。
 * 色のコントラスト（AA: 通常の文字 4.5:1）、ボタン・入力欄の名前（aria-label）、見出しの構造などを検査する。
 *
 *   podman run --rm --network host -v <リポジトリ>/scripts/browser:/work/browser:ro hs-playwright node /work/browser/audit-a11y.mjs
 *   英語の画面を検査するときは、-e LANG_UI=en を付ける
 *
 * 自動検査で見つけられるのは、問題の一部（一般に、3 割ほど）。キーボードだけでの操作や、読み上げの自然さは、
 * 人の目と耳で確かめる必要がある。
 */
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { DISASTER, HOME, api, check, finish, launch, signUp } from "./lib.mjs";

const require = createRequire(import.meta.url);
const axeSource = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

const THEMES = ["dark", "light", "kiro"];
const PUBLIC_PAGES = [["ログイン", "/login"], ["新規登録", "/register"], ["404", "/no-such-page"]];
const COMMON_PAGES = [
  ["ホーム", "/"], ["在庫", "/items"], ["追加の選び方", "/items/new"], ["手入力", "/items/new/manual"], ["レシート撮影", "/items/scan"],
  ["買い物メモ", "/shopping"], ["通知", "/notifications"], ["カテゴリ", "/categories"], ["設定", "/settings"], ["家族", "/family"],
  ["稟議", "/approvals"],
];
const HOME_PAGES = [["出費", "/expenses"], ["お得情報", "/deals"]];
const DISASTER_PAGES = [["充足率", "/disaster/sufficiency"], ["チェックリスト", "/disaster/checklist"], ["防災の設定", "/disaster/settings"]];

const browser = await launch();
const summary = new Map(); // ルール → { impact, help, count, examples }

async function audit(page, label) {
  await page.evaluate(axeSource);
  const result = await page.evaluate(() =>
    // eslint-disable-next-line no-undef
    axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } })
  );
  for (const v of result.violations) {
    for (const node of v.nodes) {
      // コントラストの問題は、色の組み合わせ（文字色 × 背景色 × 大きさ）ごとにまとめる。同じ原因の指摘が、画面の数だけ並ばないようにする
      const data = node.any.find((c) => c.data && c.data.fgColor)?.data;
      const key = data ? `${v.id} 文字=${data.fgColor} 背景=${data.bgColor} 比=${data.contrastRatio} ${data.fontSize}/${data.fontWeight}` : v.id;
      const entry = summary.get(key) ?? { impact: v.impact, help: v.help, count: 0, examples: [] };
      entry.count += 1;
      const example = `${label} :: ${node.target.join(" ")} :: ${(node.html ?? "").replace(/\s+/g, " ").slice(0, 90)}`;
      if (entry.examples.length < 3 && !entry.examples.some((e) => e.split(" :: ")[1] === node.target.join(" "))) entry.examples.push(example);
      summary.set(key, entry);
    }
  }
  return result.violations;
}

try {
  for (const [appLabel, base, extra] of [["home", HOME, HOME_PAGES], ["disaster", DISASTER, DISASTER_PAGES]]) {
    // アカウントは、アプリごとに 1 つだけ作る（登録は 1 時間に 10 回までのため）
    const setup = await browser.newContext({ locale: process.env.LANG_UI === "en" ? "en-US" : "ja-JP" });
    const setupPage = await setup.newPage();
    await setupPage.goto(`${base}/login`);
    await setupPage.getByRole("button", { name: /ログイン|Log ?in/i }).first().waitFor();
    const { token } = await signUp(setupPage, `a11y-${appLabel}`);
    const categories = (await api(setupPage, "GET", "/api/categories", { token })).data;
    for (const [name, quantity] of [["牛乳", 2], ["お米", 1]]) {
      await api(setupPage, "POST", "/api/items", { token, body: { name, category_id: categories[0].id, quantity, price: 200 } });
    }
    await api(setupPage, "POST", "/api/shopping", { token, body: { name: "牛乳" } });
    await setup.close();

    for (const theme of THEMES) {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: process.env.LANG_UI === "en" ? "en-US" : "ja-JP" });
      // 画面の言語（LANG=en で、英語の画面を検査する。英語は文字が長くなりやすく、折り返しや、はみ出しの確認にもなる）
      const lang = process.env.LANG_UI === "en" ? "en" : "ja";
      await context.addInitScript(({ token, theme, lang }) => {
        localStorage.setItem("homestock-theme", theme);
        localStorage.setItem("homestock-lang", lang);
      }, { token, theme, lang });
      const pages = [...PUBLIC_PAGES.map((p) => [...p, false]), ...[...COMMON_PAGES, ...extra].map((p) => [...p, true])];
      for (const [name, path, needsLogin] of pages) {
        const page = await context.newPage();
        if (needsLogin) await page.addInitScript((t) => localStorage.setItem("token", t), token);
        else await page.addInitScript(() => localStorage.removeItem("token"));
        await page.goto(`${base}${path}`);
        await page.waitForLoadState("networkidle");
        await page.waitForTimeout(700);
        const violations = await audit(page, `${appLabel}/${theme}/${name}`);
        check(`${appLabel} / ${theme} / ${name}: 検査で見つかった問題がない`, violations.length === 0, violations.map((v) => `${v.id}×${v.nodes.length}`).join(" "));
        await page.close();
      }
      await context.close();
    }
  }
} finally {
  await browser.close();
}

console.log("\n=== 問題の種類ごとの集計 ===");
for (const [id, e] of [...summary.entries()].sort((a, b) => b[1].count - a[1].count)) {
  console.log(`${id} [${e.impact}] ×${e.count}`);
  for (const ex of e.examples) console.log(`    ${ex}`);
}
finish();
