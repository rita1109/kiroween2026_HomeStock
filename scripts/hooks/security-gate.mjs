#!/usr/bin/env node
/**
 * Kiro フック（PreToolUse / shell）: git commit・git push の前にセキュリティ検査を行う。
 *
 * 見つかったらブロック（exit 2）し、標準エラー出力に「何をどう直すか」を出す。
 * エージェントは指摘を直してから、もう一度 commit / push を実行する。
 *
 * 検査内容
 *   1. 秘密情報   : 秘密鍵、AWS キー、GitHub/Slack トークン、認証情報つき URL、
 *                   追跡されている .env / .pem / .key、JWT_SECRET の直書き
 *   2. 危険な書き方 : SQL への文字列連結、eval、dangerouslySetInnerHTML、無制限 CORS、TLS 検証の無効化
 *   3. 依存関係    : npm audit（high 以上）。push では常に、commit では package.json が変わったときだけ
 *
 * 設計上の約束
 *   - 検査自体が壊れたときは通さない（exit 2）。「検査できなかった」を「安全」と扱わない。
 *   - ネットワークがなく audit できないときだけ警告にとどめる（開発が止まるのを避ける）。
 *   - 誤検知の行には `security-gate:ignore` を書くと除外できる。
 *   - リポジトリのルートはこのファイルの場所から求める（stdin の cwd は信用しない）。
 *     テスト用に SECURITY_GATE_ROOT で上書きでき、SECURITY_GATE_SKIP_AUDIT=1 で audit を飛ばせる。
 */
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, copyFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, extname, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { block, commandOf, logHookEvent, parsePayload, readStdin, run } from "./lib.mjs";

export const IGNORE_MARKER = "security-gate:ignore";

// ---------- コマンド判定 ----------

/** git commit / git push を含むコマンドか。`git -C dir commit` のようなオプション付きも拾う */
export function detectGitOperation(command) {
  const re = /(?:^|[\s;&|"'(])git(?:\s+-{1,2}[\w-]+(?:=\S+)?(?:\s+[^\s-]\S*)?)*\s+(commit|push)\b/g;
  const found = new Set();
  for (const m of command.matchAll(re)) found.add(m[1]);
  return { commit: found.has("commit"), push: found.has("push") };
}

// ---------- 秘密情報 ----------

const SECRET_RULES = [
  { id: "private-key", re: /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY(?: BLOCK)?-----/, hint: "秘密鍵を含めない。環境変数かシークレット管理に移す" },
  { id: "aws-access-key", re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/, hint: "AWS のアクセスキー。無効化して再発行し、環境変数に移す" },
  { id: "github-token", re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}\b|\bgithub_pat_[A-Za-z0-9_]{40,}\b/, hint: "GitHub トークン。失効させて再発行する" },
  { id: "slack-token", re: /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/, hint: "Slack トークン。失効させて再発行する" },
  { id: "url-credentials", re: /\b[a-z][a-z0-9+.-]*:\/\/[^\s/:@'"`]+:(?![\s$<{])[^\s/@'"`$]{3,}@[^\s'"`]+/i, hint: "URL にユーザー名とパスワードを埋め込まない。環境変数から組み立てる" },
  // 値が直接書かれているもの。引用符つきの文字列、または .env 形式（行末まで英数字などだけ）。
  // `process.env.JWT_SECRET` のような、コードが環境変数を参照する行は含めない
  { id: "jwt-secret-literal", re: /\bJWT_SECRET\s*[:=]\s*(?:(['"])(?![$<{])[^'"\s]{8,}\1|[A-Za-z0-9+/_=-]{12,}\s*$)/, hint: "JWT_SECRET を値ごと書かない。${JWT_SECRET} のように環境変数を参照する" },
];

/** 内容に対する秘密情報の指摘 */
export function scanSecrets(file, text) {
  const findings = [];
  const lines = text.split(/\r?\n/);
  lines.forEach((line, i) => {
    if (line.includes(IGNORE_MARKER)) return;
    for (const rule of SECRET_RULES) {
      if (rule.re.test(line)) {
        findings.push({ file, line: i + 1, rule: rule.id, hint: rule.hint });
      }
    }
  });
  return findings;
}

/** 追跡してはいけないファイル名か（.env.example などは除く） */
export function isForbiddenFileName(path) {
  const name = basename(path);
  if (/\.(example|sample|template)$/i.test(name)) return false;
  return (
    name === ".env" ||
    /^\.env\./.test(name) ||
    /\.(pem|key|p12|pfx)$/i.test(name) ||
    /^id_(rsa|dsa|ecdsa|ed25519)$/.test(name)
  );
}

// ---------- 危険な書き方 ----------

const CODE_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"]);

const CODE_RULES = [
  { id: "sql-template-literal", re: /\.query\(\s*`[^`]*\$\{/, hint: "SQL にテンプレート文字列で値を埋め込まない。$1, $2 のパラメータ化クエリにする" },
  { id: "sql-concat", re: /\.query\(\s*(['"])[^'"]*\1\s*\+/, hint: "SQL を文字列連結で組み立てない。$1, $2 のパラメータ化クエリにする" },
  { id: "eval", re: /(?<![\w.])eval\s*\(|new\s+Function\s*\(/, hint: "eval / new Function を使わない" },
  { id: "dangerously-set-inner-html", re: /dangerouslySetInnerHTML/, hint: "生の HTML を差し込まない。React の通常のレンダリングを使う" },
  { id: "cors-allow-all", re: /(?<![\w.])cors\(\s*\)/, hint: "cors() を無引数で使うと全オリジンを許可する。許可するオリジンを明示する" },
  { id: "tls-verify-off", re: /rejectUnauthorized\s*:\s*false|NODE_TLS_REJECT_UNAUTHORIZED\s*=\s*['"]?0/, hint: "TLS 証明書の検証を無効にしない" },
];

/** コード（.ts/.js 等）に対する危険な書き方の指摘 */
export function scanCode(file, text) {
  if (!CODE_EXTENSIONS.has(extname(file).toLowerCase())) return [];
  // フック自身とテストは、検査パターンの文字列を含むので対象外
  if (file.startsWith("scripts/hooks/") || /\.test\.[cm]?[jt]sx?$/.test(file)) return [];
  const findings = [];
  text.split(/\r?\n/).forEach((line, i) => {
    if (line.includes(IGNORE_MARKER)) return;
    for (const rule of CODE_RULES) {
      if (rule.re.test(line)) findings.push({ file, line: i + 1, rule: rule.id, hint: rule.hint });
    }
  });
  return findings;
}

// ---------- git ----------

function git(root, args) {
  const r = run("git", ["-C", root, ...args]);
  if (r.status !== 0) throw new Error(`git ${args.join(" ")} が失敗しました: ${r.stderr.trim() || r.error?.message}`);
  return r.stdout.split(/\r?\n/).filter(Boolean);
}

/** 検査対象のファイル一覧（作業ツリーの変更、ステージ済み、push 対象のコミット） */
export function collectChangedFiles(root, { push }) {
  const files = new Set([
    ...git(root, ["ls-files", "-m", "-o", "--exclude-standard"]),
    ...git(root, ["diff", "--cached", "--name-only", "--diff-filter=ACMR"]),
  ]);
  if (push) {
    // 上流ブランチが無い（初回 push）ときは、HEAD までの全コミットを対象にする
    const upstream = run("git", ["-C", root, "rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{u}"]);
    const args = upstream.status === 0
      ? ["diff", "--name-only", "--diff-filter=ACMR", `${upstream.stdout.trim()}..HEAD`]
      : ["ls-tree", "-r", "--name-only", "HEAD"];
    for (const f of git(root, args)) files.add(f);
  }
  return [...files].map((f) => f.replace(/\\/g, "/"));
}

function readTextFile(root, file) {
  const path = join(root, file);
  try {
    const stat = statSync(path);
    if (!stat.isFile() || stat.size > 1024 * 1024) return null;
    const buf = readFileSync(path);
    if (buf.includes(0)) return null; // バイナリ
    return buf.toString("utf8");
  } catch {
    return null; // 削除済みなど
  }
}

// ---------- 依存関係 ----------

/** package.json だけを一時フォルダへコピーして lock を作り、npm audit する（node_modules は不要） */
const CONTAINERS = { backend: "homestock-backend-1", frontend: "homestock-frontend-1" };

/** コンテナ内で実行するシェル。標準入力の package.json を一時フォルダに置いて audit する */
const CONTAINER_AUDIT_SCRIPT =
  'd=$(mktemp -d); cat > "$d/package.json"; cd "$d"; ' +
  "npm install --package-lock-only --ignore-scripts --no-audit --no-fund >/dev/null 2>&1 || { echo INSTALL_FAILED; exit 0; }; " +
  "npm audit --omit=dev --audit-level=high --json || true";

/** audit の JSON 結果を判定にまとめる */
export function interpretAudit(stdout) {
  if (stdout.includes("INSTALL_FAILED")) return { offline: true, detail: "依存関係の解決に失敗しました（ネットワークを確認）" };
  let json;
  try {
    json = JSON.parse(stdout);
  } catch {
    return { offline: true, detail: "npm audit の結果を読めませんでした" };
  }
  if (json.error) return { offline: true, detail: String(json.error.summary ?? json.error.code ?? "npm audit error") };
  const v = json.metadata?.vulnerabilities ?? {};
  const high = (v.high ?? 0) + (v.critical ?? 0);
  const names = Object.entries(json.vulnerabilities ?? {})
    .filter(([, info]) => info.severity === "high" || info.severity === "critical")
    .map(([name, info]) => `${name} (${info.severity})`);
  return { high, names };
}

/**
 * package.json だけを使って lock を作り、npm audit する（node_modules は不要）。
 * ホストに npm があればホストで、なければ開発用コンテナの中で実行する。
 */
export function auditPackage(root, dir) {
  const src = join(root, dir, "package.json");
  if (!existsSync(src)) return { skipped: true };

  const npm = process.platform === "win32" ? "npm.cmd" : "npm";
  const hostShell = process.platform === "win32";
  if (run(npm, ["--version"], { shell: hostShell }).status === 0) {
    const work = mkdtempSync(join(tmpdir(), "hs-audit-"));
    try {
      copyFileSync(src, join(work, "package.json"));
      const opts = { cwd: work, shell: hostShell };
      const lock = run(npm, ["install", "--package-lock-only", "--ignore-scripts", "--no-audit", "--no-fund"], opts);
      if (lock.status !== 0) return { offline: true, detail: (lock.stderr || "").trim().split("\n")[0] };
      return interpretAudit(run(npm, ["audit", "--omit=dev", "--audit-level=high", "--json"], opts).stdout);
    } finally {
      rmSync(work, { recursive: true, force: true });
    }
  }

  const container = CONTAINERS[dir];
  const r = run("podman", ["exec", "-i", container, "sh", "-c", CONTAINER_AUDIT_SCRIPT], { input: readFileSync(src) });
  if (r.status !== 0) return { offline: true, detail: `npm も ${container} も使えません。コンテナを起動してください` };
  return interpretAudit(r.stdout);
}

// ---------- 本体 ----------

export function runGate({ root, command }) {
  const op = detectGitOperation(command);
  if (!op.commit && !op.push) return { checked: false, problems: [], warnings: [] };

  const files = collectChangedFiles(root, { push: op.push });
  const problems = [];
  const warnings = [];

  for (const file of files) {
    if (isForbiddenFileName(file)) {
      problems.push({ file, line: 0, rule: "forbidden-file", hint: "秘密情報を含むファイルはコミットしない。.gitignore に追加し、追跡されているなら git rm --cached する" });
    }
    const text = readTextFile(root, file);
    if (text === null) continue;
    problems.push(...scanSecrets(file, text), ...scanCode(file, text));
  }

  // すでに追跡されている禁止ファイル（変更していなくても push で公開される）
  if (op.push) {
    for (const file of git(root, ["ls-files"])) {
      if (isForbiddenFileName(file) && !problems.some((p) => p.file === file && p.rule === "forbidden-file")) {
        problems.push({ file, line: 0, rule: "forbidden-file", hint: "追跡されている。git rm --cached して .gitignore に追加し、中の秘密は失効させる" });
      }
    }
  }

  if (process.env.SECURITY_GATE_SKIP_AUDIT !== "1") {
    for (const dir of ["backend", "frontend"]) {
      const changed = files.includes(`${dir}/package.json`);
      if (!op.push && !changed) continue;
      const result = auditPackage(root, dir);
      if (result.skipped) continue;
      if (result.offline) {
        warnings.push(`${dir}: npm audit を実行できませんでした（${result.detail}）。ネットワークを確認して再実行してください`);
      } else if (result.high > 0) {
        problems.push({ file: `${dir}/package.json`, line: 0, rule: "npm-audit", hint: `high 以上の脆弱性: ${result.names.join(", ")}。npm audit fix か、該当パッケージの更新・overrides で直す` });
      }
    }
  }

  return { checked: true, fileCount: files.length, problems, warnings };
}

export function formatReport(result) {
  const lines = [];
  if (result.problems.length > 0) {
    lines.push(`security-gate: ${result.problems.length} 件の問題が見つかったため commit / push を止めました。直してから、もう一度実行してください。`);
    for (const p of result.problems) {
      lines.push(`  - [${p.rule}] ${p.file}${p.line ? `:${p.line}` : ""}\n      ${p.hint}`);
    }
    lines.push(`誤検知の行には、コメントで ${IGNORE_MARKER} と書くと除外できます（理由も添えてください）。`);
  }
  for (const w of result.warnings) lines.push(`security-gate 警告: ${w}`);
  return lines.join("\n");
}

async function main() {
  try {
    const payload = parsePayload(await readStdin());
    const command = commandOf(payload);
    const root = process.env.SECURITY_GATE_ROOT || fileURLToPath(new URL("../../", import.meta.url));
    const result = runGate({ root, command });
    if (!result.checked) return;
    const report = formatReport(result);
    logHookEvent("security-gate", {
      result: result.problems.length > 0 ? "blocked" : "ok",
      problems: result.problems.map((p) => p.rule),
      warnings: result.warnings.length,
    });
    if (result.problems.length > 0) block(report);
    console.log(`security-gate: OK（${result.fileCount} ファイルを検査）${report ? `\n${report}` : ""}`);
  } catch (error) {
    // 検査が壊れたときは通さない
    logHookEvent("security-gate", { result: "error" });
    block(`security-gate: 検査中にエラーが起きたため止めました。${error instanceof Error ? error.message : error}`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
