#!/usr/bin/env node
/**
 * 画面の幅 4 種類（375 / 390 / 768 / 1280px）で、全画面を開き、見た目の崩れを自動で調べる。
 * 調べること: 横スクロールが出ていないか（画面の幅をはみ出す要素がないか）、画面の外に出ている操作部品（ボタン・入力欄）がないか。
 * 主な画面は、撮影もする（目で確かめるため）。
 *
 *   podman run --rm --network host -v <リポジトリ>/scripts/browser:/work/browser:ro -v <出力先>:/shots hs-playwright node /work/browser/verify-responsive.mjs
 */
import { DISASTER, HOME, api, check, finish, launch, signUp } from "./lib.mjs";

const OUT = process.env.OUT_DIR ?? "/shots";
const SIZES = [["iphone-se", 375, 667], ["iphone-14", 390, 844], ["ipad", 768, 1024], ["desktop", 1280, 800]];
const COMMON = ["/", "/items", "/items/new", "/items/new/manual", "/items/scan", "/shopping", "/notifications", "/categories", "/settings", "/family", "/approvals"];
const SHOOT = new Set(["/", "/items", "/family"]);

const browser = await launch();

try {
  for (const [label, base, extra] of [
    ["home", HOME, ["/expenses", "/deals"]],
    ["disaster", DISASTER, ["/disaster/sufficiency", "/disaster/checklist", "/disaster/settings"]],
  ]) {
    const setup = await browser.newContext();
    const setupPage = await setup.newPage();
    await setupPage.goto(`${base}/login`);
    await setupPage.getByRole("button", { name: /ログイン/ }).first().waitFor();
    const { token } = await signUp(setupPage, `resp-${label}`);
    const categories = (await api(setupPage, "GET", "/api/categories", { token })).data;
    const names = ["牛乳 1L（とても長い商品名のテスト用データです。画面の幅に収まるか確かめます）", "お米 5kg", "ボールペン"];
    for (const [i, name] of names.entries()) {
      await api(setupPage, "POST", "/api/items", { token, body: { name, category_id: categories[i % categories.length].id, quantity: i + 1, price: 300 } });
    }
    await setup.close();

    for (const [sizeName, width, height] of SIZES) {
      const context = await browser.newContext({ viewport: { width, height } });
      await context.addInitScript((t) => localStorage.setItem("token", t), token);
      const problems = [];
      for (const path of ["/login", "/no-such-page", ...COMMON, ...extra]) {
        const page = await context.newPage();
        if (path === "/login" || path === "/no-such-page") await page.addInitScript(() => localStorage.removeItem("token"));
        await page.goto(`${base}${path}`);
        await page.waitForLoadState("networkidle");
        await page.waitForTimeout(500);
        const result = await page.evaluate(() => {
          const doc = document.documentElement;
          const overflowX = doc.scrollWidth - doc.clientWidth;
          // 画面の左右の外に出ている操作部品
          const outside = [...document.querySelectorAll("button, a, input, select, textarea")]
            .filter((el) => {
              const r = el.getBoundingClientRect();
              const style = getComputedStyle(el);
              return r.width > 0 && r.height > 0 && style.visibility !== "hidden" && (r.right > doc.clientWidth + 1 || r.left < -1);
            })
            .slice(0, 3)
            .map((el) => `${el.tagName.toLowerCase()}[${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 20)}]`);
          return { overflowX, outside };
        });
        if (result.overflowX > 0 || result.outside.length > 0) problems.push(`${path}: はみ出し=${result.overflowX}px 画面の外=${result.outside.join(",")}`);
        if (SHOOT.has(path)) await page.screenshot({ path: `${OUT}/resp-${label}-${sizeName}-${path === "/" ? "home" : path.slice(1)}.png`, fullPage: true });
        await page.close();
      }
      check(`${label} / ${sizeName} (${width}px): 全画面で、横にはみ出さない`, problems.length === 0, problems.join(" | "));
      await context.close();
    }
  }
} finally {
  await browser.close();
}

finish();
