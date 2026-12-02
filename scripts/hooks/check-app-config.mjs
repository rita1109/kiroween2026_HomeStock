#!/usr/bin/env node
/**
 * アプリ設定（apps/<アプリ>/config.json と seed.json）の整合チェック。
 *
 * このプロジェクトは設定駆動で、2つのアプリが同じコードを共有する。
 * 設定の食い違いは、画面が出ない・サンプルデータが入らないといった形で、あとから気づきにくい。
 * そのため、機械的に確かめられることは、エージェントへの確認依頼ではなくスクリプトで確かめる。
 *
 *   1. config.json が JSON として読めて、必須のキーがある
 *   2. 2つのアプリで、トップレベルと features のキーが揃っている
 *      （フラグは全アプリで宣言し、値だけを変える。片方にしか無いと、もう片方では undefined になる）
 *   3. categories の各要素に name / icon / keywords がある。name の重複がない
 *   4. seed.json の category が、同じアプリの categories に存在する（無いと在庫が投入されない）
 *
 * 使い方
 *   - PostFileSave フックから: 対象ファイルが保存されたとき（標準入力は使わない）
 *   - verify-project.mjs から: 作業終了時にも実行する（シェル経由の書き込みは保存イベントが出ないため）
 *
 * 問題があれば終了コード 2 で、標準エラー出力に場所と直し方を出す。
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { logHookEvent } from "./lib.mjs";

const REQUIRED_KEYS = ["appId", "appName", "categories", "alertRules", "features", "kiro"];

function readJson(path, problems, label) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    problems.push(`${label} を JSON として読めません: ${error instanceof Error ? error.message : error}`);
    return null;
  }
}

const sorted = (obj) => Object.keys(obj ?? {}).sort();
const diff = (a, b) => a.filter((k) => !b.includes(k));

/** 問題の一覧を返す（空なら整合している） */
export function checkAppConfigs(root) {
  const problems = [];
  const appsDir = join(root, "apps");
  if (!existsSync(appsDir)) return ["apps/ フォルダがありません"];

  const apps = readdirSync(appsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(appsDir, d.name, "config.json")))
    .map((d) => d.name)
    .sort();
  if (apps.length === 0) return ["apps/<アプリ>/config.json が1つもありません"];

  const configs = {};
  for (const app of apps) {
    const config = readJson(join(appsDir, app, "config.json"), problems, `apps/${app}/config.json`);
    if (!config) continue;
    configs[app] = config;

    for (const key of REQUIRED_KEYS) {
      if (!(key in config)) problems.push(`apps/${app}/config.json に "${key}" がありません`);
    }

    const names = new Set();
    (config.categories ?? []).forEach((category, i) => {
      const where = `apps/${app}/config.json の categories[${i}]`;
      if (!category?.name) problems.push(`${where} に name がありません`);
      if (!category?.icon) problems.push(`${where} に icon がありません`);
      if (!Array.isArray(category?.keywords)) problems.push(`${where} の keywords が配列ではありません`);
      if (category?.name) {
        if (names.has(category.name)) problems.push(`apps/${app}/config.json の categories に "${category.name}" が重複しています`);
        names.add(category.name);
      }
    });

    const seedPath = join(appsDir, app, "seed.json");
    if (existsSync(seedPath)) {
      const seed = readJson(seedPath, problems, `apps/${app}/seed.json`);
      for (const item of seed?.items ?? []) {
        if (!names.has(item.category)) {
          problems.push(
            `apps/${app}/seed.json の「${item.name}」のカテゴリ "${item.category}" が config.json の categories にありません（在庫が投入されません）`
          );
        }
      }
    }
  }

  // アプリ間でキーが揃っているか（基準は最初のアプリ）
  const [base, ...others] = Object.keys(configs);
  for (const other of others) {
    for (const [label, pick] of [
      ["トップレベル", (c) => sorted(c)],
      ["features", (c) => sorted(c.features)],
    ]) {
      const a = pick(configs[base]);
      const b = pick(configs[other]);
      for (const key of diff(a, b)) problems.push(`${label}のキー "${key}" が apps/${base} にあって apps/${other} にありません。値だけ変えて、両方に宣言してください`);
      for (const key of diff(b, a)) problems.push(`${label}のキー "${key}" が apps/${other} にあって apps/${base} にありません。値だけ変えて、両方に宣言してください`);
    }
  }
  return problems;
}

function main() {
  const root = process.env.CHECK_APP_CONFIG_ROOT || fileURLToPath(new URL("../../", import.meta.url));
  const problems = checkAppConfigs(root);
  logHookEvent("check-app-config", { result: problems.length === 0 ? "ok" : "problems", count: problems.length });
  if (problems.length > 0) {
    process.stderr.write(
      `check-app-config: ${problems.length} 件の不整合があります。\n${problems.map((p) => `  - ${p}`).join("\n")}\n`
    );
    process.exit(2);
  }
  console.log("check-app-config: 2つのアプリの設定は整合しています。");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
