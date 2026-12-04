#!/usr/bin/env node
/**
 * 英語化の抜けを調べる（frontend/src）。
 *
 *   node scripts/check-i18n.mjs            # 全体を調べる
 *   node scripts/check-i18n.mjs pages/Login.tsx pages/Register.tsx   # 指定したファイルだけ、抜けを調べる
 *
 * 調べること:
 *   1. 日本語が、t("…") / tr("…") の外に残っていないか（画面に出る文字の書き忘れ）。コメント・import・
 *      className・データ（辞書ファイルそのもの）は除く
 *   2. t("…") / tr("…") の日本語のキーが、英語の辞書（src/i18n/en/*.ts）にあるか
 *   3. 辞書の英語に、日本語のキーと同じ {name} が入っているか（埋め込みの書き忘れ・食い違い）
 *   4. 辞書に、使われていないキーがないか（情報として表示）
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const root = new URL("../frontend/src/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const JP = /[\u3040-\u30ff\u3400-\u9fff\uff00-\uffef]/;

function walk(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

// ── 辞書を読む ──
const dictFiles = walk(join(root, "i18n", "en")).filter((f) => f.endsWith(".ts"));
const dict = new Map();
for (const f of dictFiles) {
  const text = readFileSync(f, "utf8");
  // "日本語": "English",  （どちらも二重引用符。\" と \\ のエスケープに対応）
  const re = /^\s*("(?:[^"\\]|\\.)*")\s*:\s*("(?:[^"\\]|\\.)*")\s*,?\s*$/gm;
  let m;
  while ((m = re.exec(text))) {
    try {
      const key = JSON.parse(m[1]);
      const value = JSON.parse(m[2]);
      if (dict.has(key) && dict.get(key).value !== value) console.log(`  注意: 同じキーが別の訳で重複: ${JSON.stringify(key)} （${relative(root, f)}）`);
      dict.set(key, { value, file: relative(root, f) });
    } catch {
      // 読めない行は無視
    }
  }
}

const placeholders = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");

let problems = 0;
const report = (msg) => {
  problems++;
  console.log(`  NG ${msg}`);
};

// ── 辞書の整合 ──
for (const [key, { value, file }] of dict) {
  if (value.trim() === "") report(`英語が空: ${JSON.stringify(key)} （${file}）`);
  if (placeholders(key) !== placeholders(value)) report(`{} が食い違い: ${JSON.stringify(key)} → ${JSON.stringify(value)} （${file}）`);
  if (JP.test(value)) report(`英語に日本語が残っている: ${JSON.stringify(value)} （${file}）`);
}

// ── ソースの検査 ──
const only = process.argv.slice(2).map((p) => p.replace(/\\/g, "/"));
const sources = walk(root).filter((f) => /\.(ts|tsx)$/.test(f) && !f.includes(`${join(root, "i18n")}`));
const used = new Set();
const T_CALL = /\b(?:t|tr)\(\s*("(?:[^"\\]|\\.)*"|`(?:[^`\\]|\\.)*`)/g;

for (const f of sources) {
  const rel = relative(root, f).replace(/\\/g, "/");
  const lines = readFileSync(f, "utf8").split("\n");

  // t("…") のキー
  const text = lines.join("\n");
  let m;
  while ((m = T_CALL.exec(text))) {
    let key = m[1];
    if (key.startsWith("`")) {
      if (/\$\{/.test(key)) {
        report(`${rel}: t(\`…\${}…\`) は使えない。{name} と params で書く: ${key.slice(0, 60)}`);
        continue;
      }
      key = JSON.stringify(key.slice(1, -1));
    }
    let k;
    try {
      k = JSON.parse(key);
    } catch {
      continue;
    }
    used.add(k);
    if (JP.test(k) && !dict.has(k) && (only.length === 0 || only.some((o) => rel.endsWith(o)))) report(`${rel}: 辞書にない: ${JSON.stringify(k)}`);
  }

  if (only.length > 0 && !only.some((o) => rel.endsWith(o))) continue;
  // ファイル全体を対象外にする目印（サーバーが日本語を返す前の、既定の値など）
  if (lines.slice(0, 8).some((l) => l.includes("i18n-ignore-file"))) continue;

  // t() の外に残った日本語（画面に出る文字）
  let inBlockComment = false;
  lines.forEach((raw, i) => {
    let line = raw;
    // 日本語のままにする行（「日本語」という言語名など）の目印
    if (line.includes("i18n-ignore")) return;
    if (inBlockComment) {
      if (line.includes("*/")) inBlockComment = false;
      return;
    }
    const trimmed = line.trim();
    if (trimmed.startsWith("/*") && !trimmed.includes("*/")) {
      inBlockComment = true;
      return;
    }
    if (trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("/*") || trimmed.startsWith("{/*")) return;
    line = line.replace(/\/\/.*$/, ""); // 行末のコメント
    line = line.replace(/\b(?:t|tr)\(\s*("(?:[^"\\]|\\.)*"|`(?:[^`\\]|\\.)*`)/g, ""); // t("…") の中は、翻訳される
    line = line.replace(/\{\/\*.*?\*\/\}/g, "").replace(/\/\*.*?\*\//g, "");
    if (JP.test(line)) report(`${rel}:${i + 1}: 翻訳されていない日本語: ${line.trim().slice(0, 100)}`);
  });
}

// ── 使われていないキー（情報） ──
const unused = [...dict.keys()].filter((k) => !used.has(k));
if (unused.length > 0 && only.length === 0) console.log(`  情報: 辞書にあるが、t() で使われていないキー: ${unused.length} 件`);

console.log(`\n辞書: ${dict.size} 件 / 問題: ${problems} 件`);
process.exit(problems === 0 ? 0 : 1);
