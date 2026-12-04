#!/usr/bin/env node
/**
 * レシート読み取りの改善（.kiro/specs/ocr-improvements）を、実際のブラウザ（Chromium）で確かめる。
 * ブラウザの中で、日本語のレシート画像を描き、本番構成のアプリで実際に読み取らせる。
 *
 *   podman run --rm --network host -v <リポジトリ>/scripts/browser:/work/browser:ro hs-playwright node /work/browser/verify-ocr.mjs
 *
 * 確認すること: 進み具合が、結果より前に、複数回届く（中継で貯められない）／画面に進み具合が出る／
 *             直した内容が次の読み取りに反映される／他の世帯には反映されない。
 * 精度（実際のレシートで読み取りやすくなったか）は、ここでは確かめられない（実機で確かめる）。
 */
import { HOME, api, check, finish, launch, signUp } from "./lib.mjs";

const browser = await launch();

/** ブラウザの中で、レシート風の画像（PNG の data URI）を描く */
function drawReceipt(page, lines) {
  return page.evaluate((lines) => {
    const canvas = document.createElement("canvas");
    canvas.width = 900;
    canvas.height = 120 + lines.length * 90;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#000000";
    ctx.font = "44px 'IPAGothic', 'WenQuanYi Zen Hei', sans-serif";
    lines.forEach((line, i) => ctx.fillText(line, 40, 90 + i * 90));
    return canvas.toDataURL("image/png");
  }, lines);
}

/** ストリームを読み、各イベントの届いた時刻（ミリ秒）を記録する */
function scanWithTiming(page, image, token) {
  return page.evaluate(
    async ({ image, token }) => {
      const started = performance.now();
      const res = await fetch("/api/ocr/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/x-ndjson", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ image }),
      });
      const contentType = res.headers.get("content-type");
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let rest = "";
      const events = [];
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const text = rest + decoder.decode(value, { stream: true });
        const lines = text.split("\n");
        rest = lines.pop();
        for (const line of lines) if (line.trim()) events.push({ at: Math.round(performance.now() - started), ...JSON.parse(line) });
      }
      return { status: res.status, contentType, events };
    },
    { image, token }
  );
}

try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto(`${HOME}/login`);
  await page.getByRole("button", { name: /ログイン/ }).first().waitFor();
  const { token } = await signUp(page, "ocr");

  const receipt = await drawReceipt(page, ["スーパーおうち駅前店", "牛乳 1L ¥198", "食パン 6枚切 ¥148", "卵 10個入 ¥248", "合計 ¥594"]);

  console.log("進み具合（要件2）");
  const scan = await scanWithTiming(page, receipt, token);
  const progress = scan.events.filter((e) => e.type === "progress");
  const result = scan.events.find((e) => e.type === "result");
  check("応答は NDJSON で返る", scan.status === 200 && /ndjson/.test(scan.contentType ?? ""), `${scan.status} ${scan.contentType}`);
  check("進み具合が、複数回届く", progress.length >= 3, `回数=${progress.length}`);
  check("進み具合は、0〜1 の範囲で、減らない", progress.every((p, i) => p.value >= 0 && p.value <= 1 && (i === 0 || p.value >= progress[i - 1].value)), progress.map((p) => p.value).join(","));
  check("結果の前に、進み具合が届く（最後にまとめてではない）", !!result && progress.length > 0 && progress[0].at < result.at, `最初の進み具合=${progress[0]?.at}ms 結果=${result?.at}ms`);
  // 中継が応答を貯めていると、すべての行が 1 つの塊でまとめて届き、届いた時刻がほぼ同じになる。
  // 読み取りは速いので（0.7 秒ほど）、「結果の何ミリ秒前か」ではなく、届いた時刻が散らばっていることで確かめる
  const spread = progress.length > 1 ? progress[progress.length - 1].at - progress[0].at : 0;
  check("進み具合が、時間をおいて、少しずつ届く（中継で貯められていない）", spread >= 40, `最初=${progress[0]?.at}ms 最後=${progress[progress.length - 1]?.at}ms 結果=${result?.at}ms`);
  check("結果が届く。商品が読み取られている", !!result && result.items.length >= 2, JSON.stringify(result?.items));
  console.log(`  （参考）読み取り結果: ${(result?.items ?? []).map((i) => `${i.name}=${i.price}`).join(" / ")}`);
  check("各商品に、読み取られた文字（original_text）が付く。最初は学習なし", (result?.items ?? []).every((i) => typeof i.original_text === "string" && i.learned === false));

  // 指定がないクライアントには、これまでどおり 1 つの JSON（要件2-5）
  const plain = await page.evaluate(async ({ image, token }) => {
    const res = await fetch("/api/ocr/scan", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ image }) });
    const body = await res.json();
    return { status: res.status, contentType: res.headers.get("content-type"), count: body.data?.items?.length };
  }, { image: receipt, token });
  check("Accept の指定がなければ、1 つの JSON で返す", plain.status === 200 && /json/.test(plain.contentType) && !/ndjson/.test(plain.contentType) && plain.count >= 2, JSON.stringify(plain));

  const bad = await page.evaluate(async (token) => {
    const res = await fetch("/api/ocr/scan", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/x-ndjson", Authorization: `Bearer ${token}` }, body: JSON.stringify({ image: "data:text/plain;base64,AAAA" }) });
    return { status: res.status, contentType: res.headers.get("content-type") };
  }, token);
  check("不正な画像は、ストリームを始める前に、通常のエラー（400）で返す", bad.status === 400 && /json/.test(bad.contentType) && !/ndjson/.test(bad.contentType), JSON.stringify(bad));

  console.log("\n修正の学習（要件3）");
  const first = result.items[0];
  const categories = (await api(page, "GET", "/api/categories", { token })).data;
  const food = categories.find((c) => c.name === "食べ物") ?? categories[0];

  const invalid = await api(page, "POST", "/api/ocr/corrections", { token, body: { corrections: [{ original_text: first.original_text, corrected_name: "" }] } });
  check("不正な修正（品名が空）は VALIDATION_ERROR", invalid.status === 400);
  const foreign = await api(page, "POST", "/api/ocr/corrections", { token, body: { corrections: [{ original_text: first.original_text, corrected_name: "x", category_id: "00000000-0000-0000-0000-000000000000" }] } });
  check("自分の世帯にないカテゴリは VALIDATION_ERROR", foreign.status === 400);

  const learnedName = `${first.name}（学習した名前）`;
  const saved = await api(page, "POST", "/api/ocr/corrections", { token, body: { corrections: [{ original_text: first.original_text, corrected_name: learnedName, category_id: food.id }] } });
  check("直した内容を保存できる", saved.status === 200 && saved.data?.saved === 1, JSON.stringify(saved));

  const again = await scanWithTiming(page, receipt, token);
  const learnedItem = again.events.find((e) => e.type === "result")?.items.find((i) => i.original_text === first.original_text);
  check("次の読み取りで、直した品名とカテゴリが反映される（学習した印つき）", learnedItem?.name === learnedName && learnedItem?.category_suggestion === food.name && learnedItem?.learned === true, JSON.stringify(learnedItem));
  const others = again.events.find((e) => e.type === "result")?.items.filter((i) => i.original_text !== first.original_text) ?? [];
  check("ほかの商品は、変わらない", others.length >= 1 && others.every((i) => i.learned === false));

  const spaced = await api(page, "POST", "/api/ocr/corrections", { token, body: { corrections: [{ original_text: "ＡＢ　ｃｄ", corrected_name: "ABCD商品" }] } });
  check("全角半角・空白・大文字小文字の違いは、同じ文字として扱う（保存できる）", spaced.status === 200 && spaced.data.saved === 1);

  const replaced = await api(page, "POST", "/api/ocr/corrections", { token, body: { corrections: [{ original_text: first.original_text, corrected_name: "もう一度直した名前" }] } });
  const third = await scanWithTiming(page, receipt, token);
  const replacedItem = third.events.find((e) => e.type === "result")?.items.find((i) => i.original_text === first.original_text);
  check("あとから別の内容に直すと、新しい内容で置き換わる", replaced.status === 200 && replacedItem?.name === "もう一度直した名前", JSON.stringify(replacedItem));

  // 読み取りは、1 分に 10 回まで（ocrLimiter）。ここまでの回数で、上限に近づくので、制限の枠が空くのを待つ
  console.log("\n（読み取りの回数制限が空くのを、約 62 秒待ちます）");
  await page.waitForTimeout(62_000);

  console.log("\n世帯の分離（要件3-3）");
  const otherContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const other = await otherContext.newPage();
  await other.goto(`${HOME}/login`);
  await other.getByRole("button", { name: /ログイン/ }).first().waitFor();
  const { token: otherToken } = await signUp(other, "ocr2");
  const otherScan = await scanWithTiming(other, receipt, otherToken);
  const otherItems = otherScan.events.find((e) => e.type === "result")?.items ?? [];
  check("別の世帯には、学習した内容が反映されない", otherItems.length >= 2 && otherItems.every((i) => i.learned === false), JSON.stringify(otherScan.events.filter((e) => e.type !== "progress")));
  await otherContext.close();

  console.log("\n画面（要件2-1, 3-2）");
  await page.evaluate((t) => localStorage.setItem("token", t), token);
  await page.goto(`${HOME}/items/scan`);
  // 進み具合の表示を確かめられるよう、読み取りに数秒かかる、行の多いレシートを使う
  const filler = Array.from({ length: 26 }, (_, i) => `日用品${i + 1} ¥${100 + i * 10}`);
  const longReceipt = await drawReceipt(page, ["スーパーおうち駅前店", "牛乳 1L ¥198", "食パン 6枚切 ¥148", "卵 10個入 ¥248", ...filler, "合計 ¥9999"]);
  const png = Buffer.from(longReceipt.split(",")[1], "base64");
  await page.locator('input[type="file"]').setInputFiles({ name: "receipt.png", mimeType: "image/png", buffer: png });
  await page.getByRole("progressbar", { name: "文字認識の進み具合" }).waitFor({ timeout: 30000 });
  check("読み取り中に、進み具合の帯が出る", true);
  const percentText = (await page.getByText(/文字認識中\.\.\. \d+%/).first().innerText().catch(() => "")) || "";
  check("「文字認識中... ○%」と数字が出る", /文字認識中\.\.\. \d+%/.test(percentText), percentText);
  await page.getByText("前回の修正を反映").first().waitFor({ timeout: 60000 });
  check("確認画面に、「前回の修正を反映」と出る", true);
  await page.screenshot({ path: process.env.SHOT_PATH ?? "/tmp/ocr-review.png", fullPage: true });

  // 品名を直して保存 → 学習される（要件3-1）
  // 学習していない商品の品名を直して保存する。長いレシートは、短いレシートと読み取られ方が少し違うので、
  // 確認画面にある品名の欄から、学習済みでない商品を 1 つ選ぶ
  const nameInputs = page.getByLabel("品名");
  const count = await nameInputs.count();
  let target = -1;
  let targetName = "";
  for (let i = 0; i < count; i++) {
    const value = (await nameInputs.nth(i).inputValue()).trim();
    if (value && value !== "もう一度直した名前" && !value.includes("（学習した名前）")) {
      target = i;
      targetName = value;
      break;
    }
  }
  check("直せる商品が、確認画面にある", target >= 0, `品名の欄=${count} 選んだ品名=${targetName}`);
  if (target >= 0) {
    await nameInputs.nth(target).fill("たまご Lサイズ");
    // カテゴリが未選択の商品があると、保存できない（仕様）。選ばれていないものを、すべて選ぶ
    const selects = page.locator("select");
    const selectCount = await selects.count();
    for (let i = 0; i < selectCount; i++) {
      if (!(await selects.nth(i).inputValue())) await selects.nth(i).selectOption({ index: 1 });
    }
    check("未選択のカテゴリを選ぶと、保存ボタンが押せる", await page.getByRole("button", { name: /まとめて保存/ }).isEnabled());
    await page.getByRole("button", { name: /保存/ }).click();
    await page.waitForURL(/\/items$/, { timeout: 90000 });
    const after = await scanWithTiming(page, longReceipt, token);
    const fixed = after.events.find((e) => e.type === "result")?.items.find((i) => i.name === "たまご Lサイズ");
    check("画面で直して保存すると、次の読み取りに反映される", fixed?.learned === true, JSON.stringify(fixed));
  }
  await context.close();
} finally {
  await browser.close();
}

finish();
