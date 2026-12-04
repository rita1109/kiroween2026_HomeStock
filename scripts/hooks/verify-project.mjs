#!/usr/bin/env node
/**
 * Kiro フック共通の検証スクリプト。モードで呼び出し元を切り替える。
 *
 *   --mode stop       Agent Stop（エージェントの作業が終わったとき）
 *   --mode subagent   SubagentStop（サブエージェントの作業が終わったとき）
 *   --mode post-task  PostTaskExec（仕様のタスクを 1 つ実行し終えたとき）
 *   --mode pre-task   PreTaskExec（タスクを始める前。開発用コンテナが動いているかだけ確認する）
 *
 * 検証の中身（stop / subagent / post-task）:
 *   - バックエンドとフロントエンドの型チェック（tsc --noEmit。コンテナ内で実行）
 *   - バックエンドのテスト（npm test）
 *   - フック用スクリプトのテスト（node --test scripts/hooks）
 *
 * 失敗したら終了コード 2 で、標準エラー出力と標準出力に結果を出す。
 * ソースが前回の成功時から変わっていなければ何もしない（指紋で判定。状態は .git 内に保存）。
 * 失敗が続いてもエージェントを往復させ続けないよう、30 分以内に 3 回失敗したら、警告だけにして通す
 * （コードを直して状態が変わっても数え続ける。往復はクレジットを使うため）。
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkAppConfigs } from "./check-app-config.mjs";
import { logHookEvent, parsePayload, readStdin, run } from "./lib.mjs";

const BACKEND = "homestock-backend-1";
const FRONTEND = "homestock-frontend-1";
// 失敗が続いても、エージェントを際限なく往復させない（往復はクレジットを使う）。
// コードを直して状態が変わっても数え続けるため、時間枠の中の失敗の合計で打ち切る。
export const FAILURE_WINDOW_MS = 30 * 60 * 1000;
export const MAX_FAILURES_IN_WINDOW = 3;

/** 失敗を 1 回記録し、打ち切るべきか返す。純粋関数（テスト用に時刻を受け取る） */
export function recordFailure(state, now) {
  const recent = (state.failures ?? []).filter((t) => now - Date.parse(t) < FAILURE_WINDOW_MS);
  recent.push(new Date(now).toISOString());
  return { state: { ...state, failures: recent }, giveUp: recent.length >= MAX_FAILURES_IN_WINDOW, count: recent.length };
}
const MAX_REPORT_CHARS = 2500; // フックの出力が 3000 文字を超えるとファイルに退避されるため

const root = process.env.VERIFY_ROOT || fileURLToPath(new URL("../../", import.meta.url));

function parseMode(argv) {
  const i = argv.indexOf("--mode");
  const mode = i >= 0 ? argv[i + 1] : "";
  if (!["stop", "subagent", "post-task", "pre-task"].includes(mode)) {
    console.error("使い方: verify-project.mjs --mode stop|subagent|post-task|pre-task");
    process.exit(2);
  }
  return mode;
}

/** 実行中のコンテナ名一覧。podman が使えなければ null */
function runningContainers() {
  const r = run("podman", ["ps", "--format", "{{.Names}}"]);
  if (r.status !== 0) return null;
  return new Set(r.stdout.split(/\r?\n/).map((s) => s.trim()).filter(Boolean));
}

/** 検証対象ソースの指紋。変更がなければ前回と同じ値になる */
export function fingerprint(rootDir) {
  const listed = run("git", ["-C", rootDir, "ls-files", "-c", "-o", "--exclude-standard", "--", "backend", "frontend", "config", "apps", "scripts"]);
  if (listed.status !== 0) throw new Error(`git ls-files が失敗しました: ${listed.stderr.trim()}`);
  const hash = createHash("sha1");
  for (const file of listed.stdout.split(/\r?\n/).filter(Boolean).sort()) {
    hash.update(file);
    try {
      hash.update(readFileSync(join(rootDir, file)));
    } catch {
      hash.update("<deleted>");
    }
  }
  return hash.digest("hex");
}

function statePath(rootDir) {
  const r = run("git", ["-C", rootDir, "rev-parse", "--git-dir"]);
  const dir = r.stdout.trim() || ".git";
  return join(rootDir, dir, "homestock-verify-state.json");
}

function loadState(path) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return {};
  }
}

const tail = (text, n = 25) => text.trim().split(/\r?\n/).slice(-n).join("\n");

function checks(containers) {
  const list = [];
  if (containers.has(BACKEND)) {
    list.push({ name: "バックエンドの型チェック", cmd: "podman", args: ["exec", "-w", "/app", BACKEND, "npx", "tsc", "--noEmit", "-p", "tsconfig.json"] });
    list.push({ name: "バックエンドのテスト", cmd: "podman", args: ["exec", "-w", "/app", BACKEND, "npm", "test"] });
  }
  if (containers.has(FRONTEND)) {
    list.push({ name: "フロントエンドの型チェック", cmd: "podman", args: ["exec", "-w", "/app", FRONTEND, "npx", "tsc", "--noEmit", "-p", "tsconfig.json"] });
  }
  list.push({ name: "フック用スクリプトと Service Worker のルールのテスト", cmd: process.execPath, args: ["--test", "scripts/hooks/*.test.mjs", "scripts/tests/*.test.mjs"], cwd: root });
  return list;
}

function preTask() {
  const containers = runningContainers();
  if (containers === null) {
    logHookEvent("verify-project", { mode: "pre-task", result: "skipped-no-podman" });
    console.log("pre-task: podman に接続できないため、開発用コンテナの確認を飛ばしました。");
    return 0;
  }
  const missing = [BACKEND, FRONTEND].filter((n) => !containers.has(n));
  logHookEvent("verify-project", { mode: "pre-task", result: missing.length > 0 ? "blocked-containers-down" : "ok" });
  if (missing.length > 0) {
    process.stderr.write(
      `pre-task: 開発用コンテナが動いていません（${missing.join(", ")}）。` +
        "タスクの結果を検証できないため、先に `podman compose up -d`（またはアプリ別の compose ファイル付き）で起動してください。\n"
    );
    return 2;
  }
  console.log("pre-task: 開発用コンテナは起動済みです。このタスクの完了後に型チェックとテストを自動で実行します。");
  return 0;
}

function verify(mode) {
  const containers = runningContainers() ?? new Set();
  // コンテナが無いときも、コンテナを使わない検査（設定の整合・フック用テスト）は行う
  const complete = containers.has(BACKEND);

  const path = statePath(root);
  const state = loadState(path);
  const fp = fingerprint(root);
  if (complete && state.passedFingerprint === fp) {
    logHookEvent("verify-project", { mode, result: "skipped-unchanged" });
    return 0; // 前回の成功から変更なし
  }

  const failures = [];
  const configProblems = checkAppConfigs(root);
  if (configProblems.length > 0) {
    failures.push(`■ アプリ設定の整合チェックが失敗\n${configProblems.map((p) => `  - ${p}`).join("\n")}`);
  }
  for (const check of checks(containers)) {
    const r = run(check.cmd, check.args, { cwd: check.cwd ?? root });
    if (r.status !== 0) failures.push(`■ ${check.name} が失敗\n${tail(`${r.stdout}\n${r.stderr}`)}`);
  }

  if (failures.length === 0) {
    if (!complete) {
      logHookEvent("verify-project", { mode, result: "partial-no-containers" });
      console.log(`${mode}: 開発用コンテナが動いていないため、型チェックとバックエンドのテストは飛ばしました（設定の整合とフックのテストは成功）。コンテナを起動して検証してください。`);
      return 0;
    }
    writeFileSync(path, JSON.stringify({ passedFingerprint: fp, failures: [] }));
    logHookEvent("verify-project", { mode, result: "passed" });
    console.log(`${mode}: 型チェックとテストに成功しました。`);
    return 0;
  }

  const recorded = recordFailure(state, Date.now());
  writeFileSync(path, JSON.stringify(recorded.state));
  logHookEvent("verify-project", { mode, result: "failed", failuresInWindow: recorded.count, failedChecks: failures.length, gaveUp: recorded.giveUp });

  let report = failures.join("\n\n");
  if (report.length > MAX_REPORT_CHARS) report = `${report.slice(0, MAX_REPORT_CHARS)}\n…（以下省略）`;

  if (recorded.giveUp) {
    console.log(`${mode}: ${FAILURE_WINDOW_MS / 60000} 分以内に ${recorded.count} 回失敗しています。往復が増え続けないよう今回は通します。直さずに、ユーザーに未解決の失敗として報告してください。\n${report}`);
    return 0;
  }
  const message = `${mode}: 検証に失敗しました。直してから完了を報告してください。\n${report}`;
  process.stderr.write(`${message}\n`);
  console.log(message);
  // SubagentStop は exit 1 + stderr で「作業を続けさせる」仕様。それ以外は exit 2
  return mode === "subagent" ? 1 : 2;
}

async function main() {
  const mode = parseMode(process.argv.slice(2));
  try {
    parsePayload(await readStdin()); // 入力は使わないが、読み切っておく
    process.exitCode = mode === "pre-task" ? preTask() : verify(mode);
  } catch (error) {
    // 検証そのものが壊れたときは、作業を止めず原因だけ伝える
    console.log(`${mode}: 検証スクリプトでエラーが起きました。${error instanceof Error ? error.message : error}`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
