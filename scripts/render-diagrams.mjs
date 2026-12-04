#!/usr/bin/env node
/**
 * docs/07_アーキテクチャ図.md の Mermaid の図を、画像（PNG）にして docs/images/ に書き出す。
 * 同時に、書式が正しいか（描画できるか）の確認にもなる。描画には公開サービスの mermaid.ink を使う
 * （図の文章を送るだけ。秘密の情報は載せないこと）。
 *
 *   node scripts/render-diagrams.mjs
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const doc = join(root, "docs", "07_アーキテクチャ図.md");
const outDir = join(root, "docs", "images");
mkdirSync(outDir, { recursive: true });

// 図の名前（見出しの順）。ファイル名に使う
const NAMES = ["01-deployment", "02-config-driven", "03-backend-pipeline", "04-libraries", "05-database", "06-app-switch", "07-dev-environment", "08-kiro-workflow"];

const text = readFileSync(doc, "utf8");
const blocks = [...text.matchAll(/```mermaid\r?\n([\s\S]*?)```/g)].map((m) => m[1]);
console.log(`図: ${blocks.length} 個`);

let failed = 0;
for (const [i, source] of blocks.entries()) {
  const name = NAMES[i] ?? `diagram-${i + 1}`;
  const encoded = Buffer.from(source, "utf8").toString("base64url");
  // 幅を指定する（scale は、width か height を指定したときだけ使える）。横に広い図（DB）は、文字が小さくならないよう広くする
  const width = name === "05-database" ? 3200 : 1600;
  const url = `https://mermaid.ink/img/${encoded}?type=png&bgColor=white&width=${width}`;
  try {
    // 公開サービスは、一時的に 503 を返すことがある。間隔をあけて、何度か試す
    let res;
    for (let attempt = 1; attempt <= 4; attempt++) {
      res = await fetch(url);
      if (res.status !== 503 && res.status !== 429) break;
      await new Promise((r) => setTimeout(r, 3000 * attempt));
    }
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || !type.includes("image")) {
      failed++;
      console.log(`  FAIL ${name}: ${res.status} ${type}  ${(await res.text()).slice(0, 200)}`);
      continue;
    }
    const buf = Buffer.from(await res.arrayBuffer());
    writeFileSync(join(outDir, `${name}.png`), buf);
    console.log(`  ok   ${name}.png  (${Math.round(buf.length / 1024)} KB)`);
  } catch (err) {
    failed++;
    console.log(`  FAIL ${name}: ${err.message}`);
  }
}
console.log(failed === 0 ? "\nすべて描画できました" : `\n${failed} 個が失敗しました`);
process.exit(failed === 0 ? 0 : 1);
