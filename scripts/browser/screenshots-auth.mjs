#!/usr/bin/env node
/**
 * ログイン画面と、存在しないページ（404）を、2 つのアプリ × 3 つのテーマで撮影する（スマホ幅 390px）。
 * 蜘蛛の巣の飾り（.cobweb）が、3 つのテーマで読みやすさを損なっていないかの確認に使う。
 *
 *   podman run --rm --network host -v <リポジトリ>/scripts/browser:/work/browser:ro -v <出力先>:/shots hs-playwright node /work/browser/screenshots-auth.mjs
 */
import { DISASTER, HOME, check, finish, launch } from "./lib.mjs";

const OUT = process.env.OUT_DIR ?? "/shots";
const THEMES = ["dark", "light", "kiro"];
const browser = await launch();

try {
  for (const [label, base] of [["home", HOME], ["disaster", DISASTER]]) {
    for (const theme of THEMES) {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
      await context.addInitScript((t) => localStorage.setItem("homestock-theme", t), theme);
      const page = await context.newPage();

      await page.goto(`${base}/login`);
      await page.getByRole("button", { name: /ログイン/ }).first().waitFor();
      await page.waitForTimeout(800);
      await page.screenshot({ path: `${OUT}/${label}-login-${theme}.png`, fullPage: true });

      await page.goto(`${base}/no-such-page`);
      const heading = page.getByRole("heading", { name: /ここには何もないよ/ });
      await heading.waitFor({ timeout: 15000 }).catch(async (error) => {
        // 原因を調べやすいように、そのときの画面と本文を残してから、失敗にする
        await page.screenshot({ path: `${OUT}/${label}-404-${theme}-FAILED.png`, fullPage: true });
        console.log(`  url=${page.url()} 本文=${JSON.stringify((await page.locator("body").innerText()).slice(0, 200))}`);
        throw error;
      });
      await page.waitForTimeout(800);
      await page.screenshot({ path: `${OUT}/${label}-404-${theme}.png`, fullPage: true });
      check(`${label} / ${theme}: 存在しないページで、404 の画面が出る`, await page.getByRole("link", { name: /ホームに戻る/ }).isVisible());
      await context.close();
    }
  }
} finally {
  await browser.close();
}

finish();
