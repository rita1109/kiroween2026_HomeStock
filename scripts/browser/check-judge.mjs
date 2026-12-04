#!/usr/bin/env node
/**
 * 審査員用のアカウントで、公開サーバーに実際に入って、一通りの操作が通ることを確かめる（seed-judge-demo.mjs で作ったあと）。
 *
 *   podman run --rm -e JUDGE_PASSWORD=<パスワード> -e BASE_HOME=https://home.<IP>.sslip.io -e BASE_DISASTER=https://bousai.<IP>.sslip.io \
 *     -v <リポジトリ>/scripts/browser:/work/browser:ro -v <出力先>:/shots hs-playwright node /work/browser/check-judge.mjs
 *
 * 確認すること: 英語で、ログインできる / 画面に日本語が残っていない / 在庫・買い物メモ・お得情報などのデータがある /
 *             2 人目の画面に、承認待ちの稟議が出て、承認できる / 「切替」で、再ログインなしに、もう一方のアプリへ入れる
 * パスワードは環境変数で受け取る（リポジトリには書かない）。
 */
import { check, finish, launch } from "./lib.mjs";

const PASSWORD = process.env.JUDGE_PASSWORD;
if (!PASSWORD) {
  console.error("JUDGE_PASSWORD を指定してください");
  process.exit(1);
}
const HOME = process.env.BASE_HOME;
const DISASTER = process.env.BASE_DISASTER;
if (!HOME || !DISASTER) {
  console.error("BASE_HOME と BASE_DISASTER を指定してください");
  process.exit(1);
}
const OUT = process.env.OUT_DIR ?? "/shots";
const JP = /[\u3040-\u30ff\u3400-\u9fff]/;

const browser = await launch();

async function japaneseLeft(page) {
  return page.evaluate(() => {
    const re = /[\u3040-\u30ff\u3400-\u9fff]/;
    const found = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const text = walker.currentNode.textContent.trim();
      const el = walker.currentNode.parentElement;
      if (text && re.test(text) && el && getComputedStyle(el).display !== "none" && !el.closest('[role="group"][aria-label^="Language"]')) found.push(text.slice(0, 50));
    }
    return found;
  });
}

/** 起動直後のブラウザは、ネットワークの変化を検知して、最初の読み込みが中断される（ERR_NETWORK_CHANGED）ことがある。何度か試す */
async function gotoWithRetry(page, url) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      await page.goto(url, { timeout: 30000 });
      return;
    } catch (err) {
      if (attempt === 4) throw err;
      await page.waitForTimeout(1500);
    }
  }
}

async function login(context, base, email) {
  const page = await context.newPage();
  await gotoWithRetry(page, `${base}/login`);
  // 起動直後は、最初の読み込みが中断されて、画面の枠だけが出て、アプリ（JavaScript）が動いていないことがある
  // （本文が空のまま）。そのときは、再読み込みする
  for (let attempt = 1; attempt <= 4; attempt++) {
    const started = await page.getByLabel("Email").waitFor({ timeout: 8000 }).then(() => true, () => false);
    if (started) break;
    if (attempt === 4) {
      console.log(`  画面: url=${page.url()} lang=${await page.evaluate(() => document.documentElement.lang)} body=${JSON.stringify((await page.locator("body").innerText().catch(() => "")).slice(0, 200))}`);
      await page.screenshot({ path: `${OUT}/judge-login-failed.png` }).catch(() => undefined);
      throw new Error("ログイン画面が表示されませんでした");
    }
    await page.reload({ timeout: 30000 }).catch(() => undefined);
  }
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: /^Log ?in$/i }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 20000 });
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1000);
  return page;
}

try {
  // ── 1 人目（judge）: おうちストック ──
  const context = await browser.newContext({ locale: "en-US", viewport: { width: 390, height: 844 } });
  const home = await login(context, HOME, "judge@homestock.example");
  check("HomeStock: judge でログインできる（英語の画面）", /Home/.test(await home.locator("nav").innerText()), home.url());
  const homeText = await home.locator("body").innerText();
  check("HomeStock: ダッシュボードに、在庫・出費のデータがある", /Spending this month/.test(homeText) && /¥/.test(homeText), homeText.slice(0, 120).replace(/\n/g, " / "));
  const homeLeft = await japaneseLeft(home);
  check("HomeStock: 英語の画面に、日本語が残っていない", homeLeft.length === 0, JSON.stringify(homeLeft.slice(0, 5)));
  await home.screenshot({ path: `${OUT}/judge-home-dashboard.png`, fullPage: true });

  await gotoWithRetry(home, `${HOME}/items`);
  await home.waitForLoadState("networkidle");
  const itemsText = await home.locator("body").innerText();
  check("HomeStock: 在庫に、サンプルのアイテムがある", /Milk 1 L/.test(itemsText) && /Rice 5 kg/.test(itemsText));
  await home.goto(`${HOME}/deals`);
  await home.waitForLoadState("networkidle");
  check("HomeStock: お得情報に、リンクがある（example）", /example/i.test(await home.locator("body").innerText()));
  await home.goto(`${HOME}/expenses`);
  await home.waitForLoadState("networkidle");
  await home.waitForTimeout(800);
  check("HomeStock: 出費のサマリーが見られる", /¥/.test(await home.locator("body").innerText()));
  await home.screenshot({ path: `${OUT}/judge-home-expenses.png`, fullPage: true });

  // ── 切替: 再ログインなしで、防災アプリへ ──
  await home.goto(`${HOME}/`);
  await home.waitForLoadState("networkidle");
  await home.getByRole("button", { name: /Switch|HomeStock Disaster/ }).first().click();
  await home.waitForURL(new RegExp(`^${DISASTER.replace(/\./g, "\\.")}`), { timeout: 20000 });
  await home.waitForLoadState("networkidle");
  await home.waitForTimeout(1500);
  const afterSwitch = await home.locator("body").innerText();
  check("切替: 防災アプリに、再ログインなし・確認なしで入れる", !/\/login/.test(home.url()) && /Stock sufficiency|Disaster|Heads up/i.test(afterSwitch), home.url());
  check("切替: 選んだ言語（英語）が引き継がれる", (await home.evaluate(() => document.documentElement.lang)) === "en" && (await japaneseLeft(home)).length === 0);
  await home.goto(`${DISASTER}/disaster/sufficiency`);
  await home.waitForLoadState("networkidle");
  await home.waitForTimeout(800);
  const suff = await home.locator("body").innerText();
  check("防災: 備蓄の充足率に、カテゴリ別の日数が出る（4 人 × 7 日）", /4 people|Stock sufficiency/.test(suff) && /Water/.test(suff), suff.slice(0, 120).replace(/\n/g, " / "));
  await home.screenshot({ path: `${OUT}/judge-disaster-sufficiency.png`, fullPage: true });
  await home.goto(`${DISASTER}/disaster/checklist`);
  await home.waitForLoadState("networkidle");
  check("防災: 避難袋のチェックリストに、持ち物がある（英語）", /Flashlight/.test(await home.locator("body").innerText()));

  // ── 2 人目（judge2）: 承認待ちの稟議が見えて、承認できる ──
  const context2 = await browser.newContext({ locale: "en-US", viewport: { width: 390, height: 844 } });
  const second = await login(context2, HOME, "judge2@homestock.example");
  await second.goto(`${HOME}/approvals`);
  await second.waitForLoadState("networkidle");
  await second.waitForTimeout(800);
  const approvalsText = await second.locator("body").innerText();
  check("2 人目: 承認待ちの稟議（Washing machine）が見える", /Washing machine/.test(approvalsText), approvalsText.slice(0, 160).replace(/\n/g, " / "));
  check("2 人目: 稟議の画面に、日本語が残っていない", (await japaneseLeft(second)).length === 0);
  await second.screenshot({ path: `${OUT}/judge-home-approvals.png`, fullPage: true });
  // 承認の操作そのものは、ここでは行わない。審査員に見せる「承認待ち」が、1 件なくなってしまうため
  // （承認の動作は、scripts/verify-approvals-api.mjs が、使い捨てのアカウントで確かめている）
  check("2 人目: 承認・却下のボタンがある", (await second.getByRole("button", { name: /^Approve$/i }).count()) >= 1 && (await second.getByRole("button", { name: /^Reject$/i }).count()) >= 1);

  await context.close();
  await context2.close();
} finally {
  await browser.close();
}

finish();
void JP;
