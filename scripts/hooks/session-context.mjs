#!/usr/bin/env node
/**
 * Kiro フック（SessionStart）: セッション開始時に、作業の現在地をエージェントへ渡す。
 *
 * セッションが変わると、直前まで何をしていたかが失われる。次の 3 つを標準出力に出す
 * （SessionStart の標準出力はエージェントの文脈に入る）。
 *   1. git の状態（ブランチ、未コミットの変更、直近のコミット）
 *   2. 開発用コンテナが動いているか
 *   3. 仕様（.kiro/specs/*）ごとのタスクの進み具合
 *
 * 情報提供だけで、ブロックはしない。取得に失敗した項目は黙って省く。
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { logHookEvent, run } from "./lib.mjs";

const root = process.env.SESSION_CONTEXT_ROOT || fileURLToPath(new URL("../../", import.meta.url));
const CONTAINERS = ["homestock-db-1", "homestock-backend-1", "homestock-frontend-1"];

/** tasks.md のチェックボックスを数える。サブタスク（インデントあり）も 1 件として数える */
export function countTasks(markdown) {
  let done = 0;
  let total = 0;
  for (const line of markdown.split(/\r?\n/)) {
    const m = line.match(/^\s*- \[([ xX])\]/);
    if (!m) continue;
    total += 1;
    if (m[1] !== " ") done += 1;
  }
  return { done, total };
}

/** 次に着手するタスク（最初の未完了のサブタスク。無ければ未完了の親タスク）の見出し */
export function nextTask(markdown) {
  const open = markdown.split(/\r?\n/).filter((l) => /^\s*- \[ \]/.test(l));
  const sub = open.find((l) => /^\s+- \[ \]/.test(l));
  const line = sub ?? open[0];
  return line ? line.replace(/^\s*- \[ \]\s*/, "").trim() : null;
}

function gitSection() {
  const status = run("git", ["-C", root, "status", "-sb"]);
  if (status.status !== 0) return null;
  const log = run("git", ["-C", root, "log", "--oneline", "-5"]);
  return `## Git\n${status.stdout.trim()}\n\n直近のコミット:\n${log.stdout.trim()}`;
}

function containerSection() {
  const r = run("podman", ["ps", "--format", "{{.Names}}"]);
  if (r.status !== 0) return "## 開発用コンテナ\npodman に接続できません（起動していない可能性があります）";
  const running = new Set(r.stdout.split(/\r?\n/).map((s) => s.trim()));
  const lines = CONTAINERS.map((n) => `- ${n}: ${running.has(n) ? "起動中" : "停止"}`);
  return `## 開発用コンテナ\n${lines.join("\n")}`;
}

function specSection() {
  const dir = join(root, ".kiro", "specs");
  if (!existsSync(dir)) return null;
  const lines = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const file = join(dir, entry.name, "tasks.md");
    if (!entry.isDirectory() || !existsSync(file)) continue;
    const md = readFileSync(file, "utf8");
    const { done, total } = countTasks(md);
    const next = nextTask(md);
    lines.push(`- ${entry.name}: ${done}/${total} 完了${next ? `。次: ${next}` : "（すべて完了）"}`);
  }
  return lines.length > 0 ? `## 仕様のタスク進捗\n${lines.join("\n")}` : null;
}

function main() {
  const sections = [gitSection(), containerSection(), specSection()].filter(Boolean);
  logHookEvent("session-context", { sections: sections.length });
  console.log(`# HomeStock の現在地\n\n${sections.join("\n\n")}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
