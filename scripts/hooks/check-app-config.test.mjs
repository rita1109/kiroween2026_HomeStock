import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkAppConfigs } from "./check-app-config.mjs";
import { countTasks, nextTask } from "./session-context.mjs";

const script = fileURLToPath(new URL("./check-app-config.mjs", import.meta.url));

const baseConfig = (appId, features = { costTracking: true, checklist: false }) => ({
  appId,
  appName: appId,
  categories: [{ name: "食料", icon: "🍚", keywords: ["米"] }],
  alertRules: {},
  features,
  kiro: {},
});

let root;
const writeApp = (app, config, seed) => {
  mkdirSync(join(root, "apps", app), { recursive: true });
  writeFileSync(join(root, "apps", app, "config.json"), typeof config === "string" ? config : JSON.stringify(config));
  if (seed) writeFileSync(join(root, "apps", app, "seed.json"), JSON.stringify(seed));
};

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "hs-appcfg-"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

test("揃っている設定は問題なし", () => {
  writeApp("a", baseConfig("a"), { items: [{ name: "米", category: "食料" }] });
  writeApp("b", baseConfig("b", { costTracking: false, checklist: true }));
  assert.deepEqual(checkAppConfigs(root), []);
});

test("片方にしかない features フラグを見つける", () => {
  writeApp("a", baseConfig("a"));
  writeApp("b", baseConfig("b", { costTracking: false }));
  const problems = checkAppConfigs(root);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /featuresのキー "checklist" が apps\/a にあって apps\/b にありません/);
});

test("seed のカテゴリが config に無いと指摘する", () => {
  writeApp("a", baseConfig("a"), { items: [{ name: "水", category: "飲料" }] });
  const problems = checkAppConfigs(root);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /カテゴリ "飲料" が config\.json の categories にありません/);
});

test("必須キーの欠落・カテゴリの不備・名前の重複を指摘する", () => {
  const broken = baseConfig("a");
  delete broken.kiro;
  broken.categories = [{ name: "食料", icon: "🍚", keywords: ["米"] }, { name: "食料", keywords: "米" }];
  writeApp("a", broken);
  const text = checkAppConfigs(root).join("\n");
  assert.match(text, /"kiro" がありません/);
  assert.match(text, /categories\[1\] に icon がありません/);
  assert.match(text, /categories\[1\] の keywords が配列ではありません/);
  assert.match(text, /"食料" が重複/);
});

test("壊れた JSON は読めない旨を伝える", () => {
  writeApp("a", "{ not json");
  assert.match(checkAppConfigs(root).join("\n"), /config\.json を JSON として読めません/);
});

test("プロセスとして実行すると、問題があれば exit 2 で場所を示す", () => {
  writeApp("a", baseConfig("a"), { items: [{ name: "水", category: "飲料" }] });
  const env = { ...process.env, CHECK_APP_CONFIG_ROOT: root, HOOK_LOG_ROOT: root };
  const r = spawnSync(process.execPath, [script], { encoding: "utf8", env });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /apps\/a\/seed\.json/);
});

test("実際のリポジトリの2つのアプリは整合している", () => {
  const repoRoot = fileURLToPath(new URL("../../", import.meta.url));
  assert.deepEqual(checkAppConfigs(repoRoot), []);
});

test("tasks.md の進捗を数え、次のタスクを返す", () => {
  const md = ["- [x] 1. a", "  - [x] 1.1 b", "  - [ ] 1.2 c", "- [ ] 2. d", "  - [ ] 2.1 e"].join("\n");
  assert.deepEqual(countTasks(md), { done: 2, total: 5 });
  assert.equal(nextTask(md), "1.2 c");
  assert.equal(nextTask("- [x] 1. a"), null);
});
