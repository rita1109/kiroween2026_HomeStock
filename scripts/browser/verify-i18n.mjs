#!/usr/bin/env node
/**
 * 英日切り替え（フロントエンド＋サーバー）を、実際のブラウザで確かめる。本番構成（Caddy）に対して実行する。
 *
 *   podman run --rm --network host -v <リポジトリ>/scripts/browser:/work/browser:ro -v <出力先>:/shots hs-playwright node /work/browser/verify-i18n.mjs
 *
 * 確認すること:
 *   - ブラウザの言語が英語なら、初回から英語で表示される（日本語なら日本語）
 *   - ログイン画面の切り替えボタンで、すぐ切り替わり、再読み込みしても保たれる
 *   - 英語のまま、ログイン後の主な画面に、日本語（ひらがな・カタカナ・漢字）が残っていない
 *     （利用者が入力した品名と、日本語の言語名「日本語」は除く）
 *   - 設定画面の切り替えで、日本語に戻せる
 * 主な画面は、英語の状態で撮影する（目で確かめるため）。
 */
import { DISASTER, HOME, check, finish, launch, signUp } from "./lib.mjs";

const OUT = process.env.OUT_DIR ?? "/shots";
const JP = /[\u3040-\u30ff\u3400-\u9fff]/;
const browser = await launch();

/** 画面に見えている文字のうち、日本語を含む行を返す（入力欄の中身・「日本語」というボタンは除く） */
async function japaneseLeft(page) {
  return page.evaluate(() => {
    const JPRE = /[\u3040-\u30ff\u3400-\u9fff]/;
    const found = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const text = node.textContent.trim();
      if (!text || !JPRE.test(text)) continue;
      const el = node.parentElement;
      if (!el || el.closest("[data-user-text]") || getComputedStyle(el).display === "none") continue;
      if (el.closest('[role="group"][aria-label^="Language"]')) continue; // 「日本語」ボタン
      // 検証用のアカウント名・世帯名（signUp が日本語で付ける）は、利用者が入力した文字なので、翻訳されない
      if (/ブラウザ/.test(text)) continue;
      // 設定画面の固定の二言語表記
      if (text.includes("言語 / Language")) continue;
      found.push(text.slice(0, 60));
    }
    // 属性（placeholder・aria-label・title）の日本語
    for (const el of document.querySelectorAll("[placeholder],[aria-label],[title],[alt]")) {
      if (el.closest('[role="group"][aria-label^="Language"]')) continue;
      for (const attr of ["placeholder", "aria-label", "title", "alt"]) {
        const v = el.getAttribute(attr);
        if (v && JPRE.test(v)) found.push(`[${attr}] ${v.slice(0, 60)}`);
      }
    }
    return found;
  });
}

try {
  for (const [label, base] of [["home", HOME], ["disaster", DISASTER]]) {
    console.log(`\n${label}`);

    // 1. ブラウザの言語が英語 → 初回から英語
    const enContext = await browser.newContext({ locale: "en-US", viewport: { width: 390, height: 844 } });
    const page = await enContext.newPage();
    await page.goto(`${base}/login`);
    await page.getByRole("button", { name: /Log ?in|Sign in/i }).first().waitFor({ timeout: 15000 });
    check(`${label}: ブラウザが英語なら、初回から英語（<html lang="en">）`, (await page.evaluate(() => document.documentElement.lang)) === "en");
    check(`${label}: アプリ名が英語（HomeStock）`, /HomeStock/.test(await page.locator("h1").first().innerText()), await page.locator("h1").first().innerText());
    const loginLeft = await japaneseLeft(page);
    check(`${label}: ログイン画面に、日本語が残っていない`, loginLeft.length === 0, JSON.stringify(loginLeft));
    await page.screenshot({ path: `${OUT}/i18n-${label}-login-en.png`, fullPage: true });

    // 2. 切り替えボタン → 日本語 → 再読み込みしても保たれる → 英語に戻す
    await page.getByRole("button", { name: "日本語" }).click();
    // 見出し（アプリ名）は、サーバーの設定を日本語で取り直してから変わる。取り直しが終わるのを待つ
    await page.waitForFunction(() => /[\u3040-\u30ff\u3400-\u9fff]/.test(document.querySelector("h1")?.innerText ?? ""), null, { timeout: 8000 }).catch(() => undefined);
    check(`${label}: 「日本語」を押すと、日本語になる`, (await page.evaluate(() => document.documentElement.lang)) === "ja" && JP.test(await page.locator("h1").first().innerText()), await page.locator("h1").first().innerText());
    await page.reload();
    await page.locator("h1").first().waitFor();
    check(`${label}: 再読み込みしても、日本語のまま（保存される）`, (await page.evaluate(() => localStorage.getItem("homestock-lang"))) === "ja" && JP.test(await page.locator("h1").first().innerText()));
    await page.getByRole("button", { name: "English" }).click();
    await page.waitForFunction(() => !/[\u3040-\u30ff\u3400-\u9fff]/.test(document.querySelector("h1")?.innerText ?? ""), null, { timeout: 8000 }).catch(() => undefined);
    check(`${label}: 「English」を押すと、英語に戻る`, !JP.test(await page.locator("h1").first().innerText()), await page.locator("h1").first().innerText());

    // 3. 登録 → 世帯の作成（英語のまま）
    await page.goto(`${base}/register`);
    await page.locator("h1").first().waitFor();
    const registerLeft = await japaneseLeft(page);
    check(`${label}: 登録画面に、日本語が残っていない`, registerLeft.length === 0, JSON.stringify(registerLeft));

    const { token } = await signUp(page, `i18n-${label}`);
    // 英語で、アイテムを数件入れる（品名は、利用者の入力なので、そのまま表示される）
    const call = (method, path, body) =>
      page.evaluate(async ({ method, path, body, token }) => {
        const res = await fetch(path, { method, headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, "Accept-Language": "en" }, body: body ? JSON.stringify(body) : undefined });
        return (await res.json()).data;
      }, { method, path, body, token });
    const categories = await call("GET", "/api/categories");
    const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    await call("POST", "/api/items", { name: "Milk", category_id: categories[0].id, quantity: 1, price: 200, expiry_date: tomorrow });
    await call("POST", "/api/items", { name: "Rice", category_id: categories[1].id, quantity: 4, price: 2000 });
    await call("POST", "/api/shopping", { name: "Eggs", note: "Free-range" });
    await page.evaluate((t) => localStorage.setItem("token", t), token);

    // 4. ログイン後の主な画面を、英語で開き、日本語が残っていないか調べる
    const common = ["/", "/items", "/items/new", "/items/new/manual", "/items/scan", "/shopping", "/notifications", "/categories", "/settings", "/family", "/approvals", "/family/scan"];
    const extra = label === "home" ? ["/expenses", "/deals"] : ["/disaster/sufficiency", "/disaster/checklist", "/disaster/settings"];
    for (const path of [...common, ...extra]) {
      await page.goto(`${base}${path}`);
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(900);
      const left = await japaneseLeft(page);
      check(`${label} ${path}: 英語の画面に、日本語が残っていない`, left.length === 0, JSON.stringify(left.slice(0, 5)));
      if (["/", "/items", "/settings", "/approvals", ...extra].includes(path)) {
        await page.screenshot({ path: `${OUT}/i18n-${label}-${path === "/" ? "home" : path.slice(1).replace(/\//g, "-")}-en.png`, fullPage: true });
      }
    }

    // 4.5 別のアプリへ移っても、選んでいる言語が引き継がれる（アプリごとにドメインが違い、localStorage は共有されない）。
    //     日本語のブラウザで英語を選んでいる人が、移動先で日本語に戻ってしまわないように、言語も URL に載せて渡している
    const other = label === "home" ? DISASTER : HOME;
    await page.goto(`${base}/`);
    await page.waitForLoadState("networkidle");
    const switchButton = page.getByRole("button", { name: /Switch|HomeStock/ }).first();
    if (await switchButton.count()) {
      await switchButton.click();
      await page.waitForURL(new RegExp(`^${other.replace(/\./g, "\\.")}`), { timeout: 15000 });
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(1200);
      check(`${label}: アプリを切り替えても、言語が英語のまま`, (await page.evaluate(() => document.documentElement.lang)) === "en" && !JP.test((await page.locator("h1,h2").first().innerText().catch(() => "")) ?? ""), page.url());
      check(`${label}: 切り替え後、ログイン済み（パスワード不要）で、URL にコードが残っていない`, !/handoff|lang=/.test(page.url()) && !/\/login/.test(page.url()), page.url());
    }

    // 4.6 別の人としてログインしているときは、確認が出る（他人が作ったリンクで、知らないアカウントに入らされない）。
    //     移動先のオリジンに、別のアカウントでログインした状態を作ってから、元のアプリの「切替」で移る。
    //     localStorage はオリジンごとなので、移動元（page）のアカウントとは別の人になる
    const target = label === "home" ? DISASTER : HOME;
    const guardContext = await browser.newContext({ locale: "en-US", viewport: { width: 390, height: 844 } });
    const guard = await guardContext.newPage();
    await guard.goto(`${target}/login`);
    await guard.getByRole("button", { name: /Log ?in/i }).first().waitFor();
    const { token: strangerToken } = await signUp(guard, `i18n-other-${label}`);
    // 移動元のアプリで「切替」を押す。ただし、移動先のオリジンには、別の人（stranger）のトークンがある状態にする
    const mover = await guardContext.newPage();
    await mover.goto(`${base}/login`);
    await mover.evaluate((t) => localStorage.setItem("token", t), token);
    await mover.goto(`${base}/`);
    await mover.waitForLoadState("networkidle");
    const moverSwitch = mover.getByRole("button", { name: /Switch|HomeStock/ }).first();
    await moverSwitch.click();
    await mover.waitForURL(new RegExp(`^${target.replace(/\./g, "\\.")}`), { timeout: 15000 });
    await mover.waitForTimeout(1500);
    const confirmDialog = await mover.getByRole("dialog").count();
    check(`${label}: 別の人としてログイン中の端末へ移ると、確認が出る（勝手に別のアカウントに入らない）`, confirmDialog === 1 && strangerToken !== token, `dialog=${confirmDialog}`);
    const confirmLanguage = await mover.evaluate(() => document.documentElement.lang);
    check(`${label}: 確認の画面も、選んだ言語（英語）`, confirmLanguage === "en" && (await mover.getByRole("dialog").innerText()).includes("Log in with this account?"), confirmLanguage);
    await guardContext.close();

    // 5. 設定画面の切り替えで、日本語に戻せる。サーバーのセリフも日本語になる
    await page.goto(`${base}/`);
    await page.goto(`${base}/settings`);
    await page.getByRole("button", { name: "日本語" }).click();
    await page.goto(`${base}/`);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(900);
    const jaText = await page.locator("body").innerText();
    check(`${label}: 設定の切り替えで日本語に戻る（画面もサーバーのセリフも）`, JP.test(jaText) && !/Dashboard|Add item|Settings/.test(jaText), jaText.slice(0, 80).replace(/\n/g, " / "));
    await enContext.close();
  }
} finally {
  await browser.close();
}

finish();
