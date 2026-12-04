#!/usr/bin/env node
/**
 * オフライン対応（.kiro/specs/offline-mode）を、実際のブラウザ（Chromium）で確かめる。
 * 本番構成（Service Worker は本番ビルドでだけ動く）の、2 つのホスト名に対して実行する。
 *
 *   podman run --rm --network host -v <リポジトリ>/scripts/browser:/work/browser:ro hs-playwright node /work/browser/verify-offline.mjs
 */
import { DISASTER, HOME, api, check, finish, launch, signUp } from "./lib.mjs";

const browser = await launch();

/** 画面の本文（バナー・ヘッダー・ナビを除く）の文字 */
const mainText = (page) => page.locator("main").innerText();
// Kiro chooses among equivalent lines on each fetch. Compare the inventory and progress shown underneath.
async function stockText(page, path) {
  if (path === "/disaster/sufficiency" || path === "/disaster/checklist") {
    await page.getByRole("main").getByRole("button", { name: "閉じる", exact: true }).first().click();
  }
  return mainText(page);
}
const swKeys = (page) => page.evaluate(async () => (await caches.keys()).sort());
const apiCachePaths = (page) =>
  page.evaluate(async () => {
    const names = (await caches.keys()).filter((n) => n.startsWith("homestock-api-"));
    const paths = [];
    for (const n of names) for (const r of await (await caches.open(n)).keys()) paths.push(new URL(r.url).pathname);
    return paths;
  });

try {
  // ── 防災アプリ（features.offline が有効） ──
  console.log("防災アプリ: Service Worker の登録と、オンライン中の保存");
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto(`${DISASTER}/login`);
  await page.getByRole("button", { name: /ログイン/ }).first().waitFor();

  const manifest = await api(page, "GET", "/api/manifest.webmanifest");
  const manifestText = await page.evaluate(async () => (await fetch("/api/manifest.webmanifest")).text());
  check("manifest が config から作られる（防災の名前・色）", manifestText.includes("おうちストック 防災") && manifestText.includes("#a855f7"), manifestText.slice(0, 120));
  void manifest;

  await signUp(page, "d");
  await page.goto(`${DISASTER}/`);
  await page.getByText("備蓄の充足率").first().waitFor({ timeout: 15000 });

  await page.waitForFunction(() => navigator.serviceWorker?.getRegistrations().then((r) => r.length > 0), null, { timeout: 15000 });
  check("Service Worker が登録される（features.offline が有効）", true);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // 登録後の最初の読み込みは、Service Worker の管理外なので、もう一度開く
  await page.getByText("備蓄の充足率").first().waitFor();
  check("Service Worker が画面を管理している", await page.evaluate(() => !!navigator.serviceWorker.controller));

  const pagesToOpen = ["/disaster/sufficiency", "/disaster/checklist", "/disaster/settings", "/items", "/shopping", "/notifications"];
  const onlineText = {};
  for (const path of pagesToOpen) {
    await page.goto(`${DISASTER}${path}`);
    await page.locator("main h1, main h2").first().waitFor({ timeout: 15000 });
    await page.waitForTimeout(800); // API の応答が保存されるのを待つ
    onlineText[path] = await stockText(page, path);
  }
  const names = await swKeys(page);
  check("画面の枠と API 用の 2 つのキャッシュができる", names.includes("homestock-shell-v1") && names.includes("homestock-api-v1"), names.join(","));
  const cachedPaths = await apiCachePaths(page);
  for (const p of ["/api/config", "/api/auth/me", "/api/disaster/sufficiency", "/api/disaster/checklist", "/api/items", "/api/shopping", "/api/notifications"]) {
    check(`API の応答を保存している: ${p}`, cachedPaths.includes(p), cachedPaths.join(","));
  }
  check("保存してはいけない API は保存していない（ログイン・書き込み・OCR）", !cachedPaths.some((p) => /login|register|handoff|ocr|\/qr$/.test(p)), cachedPaths.join(","));

  console.log("\n防災アプリ: オフライン（要件1）");
  await context.setOffline(true);
  await page.getByText("オフラインです").waitFor({ timeout: 5000 });
  check("通信が切れると、バナー「オフラインです…（閲覧のみ）」が出る", /閲覧のみ/.test(await page.getByRole("status").innerText()));

  for (const path of ["/disaster/sufficiency", "/disaster/checklist", "/items"]) {
    await page.goto(`${DISASTER}${path}`);
    await page.locator("main h1, main h2").first().waitFor({ timeout: 15000 });
    await page.waitForTimeout(500);
    const text = await stockText(page, path);
    // 食い違ったときに、どの行が違うかが分かるよう、違う行だけを出す
    const onlineLines = onlineText[path].split("\n");
    const offlineLines = text.split("\n");
    const diff = offlineLines.filter((l) => !onlineLines.includes(l)).concat(onlineLines.filter((l) => !offlineLines.includes(l))).slice(0, 6);
    check(`オフラインで開き直しても、オンラインのときと同じ内容が見える: ${path}`, text === onlineText[path], `違う行: ${JSON.stringify(diff)}`);
  }
  await page.getByText("オフラインです").waitFor();
  check("開き直しても、バナーが出ている", true);

  await page.goto(`${DISASTER}/disaster/checklist`);
  await page.getByLabel("持ち物の名前").waitFor();
  await page.getByLabel("持ち物の名前").fill("オフラインで追加した持ち物");
  await page.getByRole("button", { name: "追加" }).click();
  await page.getByText("オフラインのため操作できません").waitFor({ timeout: 8000 });
  check("オフラインで追加しようとすると、「オフラインのため操作できません」と案内される", true);
  check("データは変わらない（一覧に追加されていない）", !(await mainText(page)).includes("オフラインで追加した持ち物"));

  await page.goto(`${DISASTER}/categories`); // 一度も開いていない画面
  await page.waitForTimeout(1500);
  const unsaved = await page.locator("body").innerText();
  check("一度も開いていない画面も、画面の枠は出る（真っ白にならない）", unsaved.includes("オフラインです") && unsaved.length > 40, unsaved.slice(0, 80));
  console.log(`  （参考）未保存の画面の表示: ${unsaved.replace(/\s+/g, " ").slice(0, 140)}`);

  console.log("\n防災アプリ: 通信が戻ったとき");
  await page.goto(`${DISASTER}/disaster/checklist`);
  await page.getByLabel("持ち物の名前").waitFor();
  await context.setOffline(false);
  await page.getByText("オフラインです").waitFor({ state: "detached", timeout: 10000 });
  check("通信が戻ると、バナーが消える", true);
  await page.getByLabel("持ち物の名前").waitFor({ timeout: 10000 });
  await page.getByLabel("持ち物の名前").fill("通信が戻ってから追加");
  await page.getByRole("button", { name: "追加" }).click();
  await page.getByText("通信が戻ってから追加").first().waitFor({ timeout: 8000 });
  check("通信が戻ったら、追加できる", true);

  console.log("\n防災アプリ: データの安全（要件2）");
  await page.goto(`${DISASTER}/settings`);
  await page.getByRole("button", { name: "ログアウト" }).click();
  await page.getByRole("button", { name: /ログイン/ }).first().waitFor();
  await page.waitForTimeout(800);
  const afterLogout = await apiCachePaths(page);
  const leaked = afterLogout.filter((p) => /\/api\/(items|categories|shopping|notifications|disaster|auth\/me|kiro|households)/.test(p));
  check("ログアウトすると、保存していた個人のデータがすべて消える", leaked.length === 0, leaked.join(","));
  check("画面の枠のキャッシュは残る（次回もオフラインで開ける）", (await swKeys(page)).includes("homestock-shell-v1"));
  await context.setOffline(true);
  await page.goto(`${DISASTER}/disaster/sufficiency`);
  await page.getByRole("button", { name: /ログイン/ }).first().waitFor({ timeout: 10000 });
  const loggedOutText = await page.locator("body").innerText();
  check("ログアウト後は、オフラインでも他の人の備蓄は見えない（ログイン画面になる）", !loggedOutText.includes("充足率"), loggedOutText.slice(0, 80));
  await context.close();

  // ── おうちストック（features.offline が無効） ──
  console.log("\nおうちストック: オフライン用のしくみを動かさない（要件3-1）");
  const homeContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const home = await homeContext.newPage();
  await home.goto(`${HOME}/login`);
  await home.getByRole("button", { name: /ログイン/ }).first().waitFor();
  await home.waitForTimeout(2000);
  const regs = await home.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length);
  const homeCaches = await swKeys(home);
  check("Service Worker は登録されない", regs === 0, `registrations=${regs}`);
  check("オフライン用のキャッシュも作られない", !homeCaches.some((n) => n.startsWith("homestock-")), homeCaches.join(","));
  const homeManifest = await home.evaluate(async () => (await fetch("/api/manifest.webmanifest")).text());
  check("manifest はおうちストックの名前・色になる（config から作られる）", homeManifest.includes('"name":"おうちストック"') && homeManifest.includes("#f97316"), homeManifest.slice(0, 100));
  await homeContext.close();
} finally {
  await browser.close();
}

finish();
