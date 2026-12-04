#!/usr/bin/env node
/**
 * apps/<アプリID>/messages.en.json（英語版のセリフ・名前）が、config.json（日本語）と食い違っていないか調べる。
 *
 *   node scripts/check-config-i18n.mjs
 *
 * 形式: config.json と同じ形のうち、翻訳する項目だけを書く。
 *   appName / description / pwa.shortName
 *   categories[]  : { name, unit }  （config.json と同じ順番・同じ件数。keywords や icon は書かない）
 *   checklist.defaults[]   （同じ順番・同じ件数）
 *   kiro.*        : config.json の kiro と同じ形。personality は書かない。trivia.daily[] は { message } だけ（month・day は書かない）
 * 調べること: 日本語の項目が、すべて英語にある / 配列の件数と順番が同じ / {item} {days} などの埋め込みが同じ /
 *            英語に日本語が混ざっていない / 余計な項目がない
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const appsDir = new URL("../apps/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const JP = /[\u3040-\u30ff\u3400-\u9fff]/;
const placeholders = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");

let problems = 0;
const report = (app, msg) => {
  problems++;
  console.log(`  NG [${app}] ${msg}`);
};

/** 翻訳する項目を、base（日本語）から取り出した形。overlay はこの部分集合 */
function translatable(base) {
  const out = {};
  for (const key of ["appName", "description"]) if (typeof base[key] === "string") out[key] = base[key];
  if (base.pwa?.shortName) out.pwa = { shortName: base.pwa.shortName };
  if (Array.isArray(base.categories)) out.categories = base.categories.map((c) => ({ name: c.name, ...(c.unit ? { unit: c.unit } : {}) }));
  if (base.checklist?.defaults) out.checklist = { defaults: base.checklist.defaults };
  if (base.kiro) {
    const { personality, ...rest } = base.kiro;
    void personality;
    out.kiro = JSON.parse(JSON.stringify(rest));
    // trivia.daily は message だけ
    if (out.kiro.trivia?.daily) out.kiro.trivia.daily = out.kiro.trivia.daily.map((d) => ({ message: d.message }));
  }
  return out;
}

/** 日本語（期待する形）と英語を、再帰的に比べる */
function compare(app, path, jp, en) {
  if (typeof jp === "string") {
    if (typeof en !== "string" || en.trim() === "") return report(app, `${path}: 英語がない`);
    if (JP.test(en)) report(app, `${path}: 英語に日本語が混ざっている: ${en.slice(0, 40)}`);
    if (placeholders(jp) !== placeholders(en)) report(app, `${path}: 埋め込みが食い違い: ${JSON.stringify(jp)} → ${JSON.stringify(en)}`);
    return;
  }
  if (Array.isArray(jp)) {
    if (!Array.isArray(en)) return report(app, `${path}: 配列であること`);
    if (jp.length !== en.length) return report(app, `${path}: 件数が違う（日本語 ${jp.length} / 英語 ${en.length}）`);
    jp.forEach((item, i) => compare(app, `${path}[${i}]`, item, en[i]));
    return;
  }
  if (jp && typeof jp === "object") {
    if (!en || typeof en !== "object" || Array.isArray(en)) return report(app, `${path}: オブジェクトであること`);
    for (const key of Object.keys(jp)) compare(app, `${path}.${key}`, jp[key], en[key]);
    for (const key of Object.keys(en)) if (!(key in jp)) report(app, `${path}.${key}: 日本語の設定にない項目`);
  }
}

const apps = readdirSync(appsDir, { withFileTypes: true }).filter((d) => d.isDirectory() && existsSync(join(appsDir, d.name, "config.json")));
for (const { name } of apps) {
  const base = JSON.parse(readFileSync(join(appsDir, name, "config.json"), "utf8"));
  const file = join(appsDir, name, "messages.en.json");
  if (!existsSync(file)) {
    report(name, "messages.en.json がない");
    continue;
  }
  let en;
  try {
    en = JSON.parse(readFileSync(file, "utf8"));
  } catch (err) {
    report(name, `messages.en.json が JSON として読めない: ${err.message}`);
    continue;
  }
  compare(name, "$", translatable(base), en);
  const count = JSON.stringify(en).match(/"[^"]+"/g)?.length ?? 0;
  console.log(`  ${name}: 英語の項目を ${count} 個読みました`);
}

console.log(`\n問題: ${problems} 件`);
process.exit(problems === 0 ? 0 : 1);
