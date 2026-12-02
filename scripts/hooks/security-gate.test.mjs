import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { detectGitOperation, interpretAudit, isForbiddenFileName, scanCode, scanSecrets } from "./security-gate.mjs";

const script = fileURLToPath(new URL("./security-gate.mjs", import.meta.url));

// テスト用の偽の秘密は実行時に組み立てる（このファイル自体が検査に引っかからないように）
const fakeAwsKey = "AK" + "IA" + "ABCDEFGHIJKLMNOP";
const fakeGithubToken = "gh" + "p_" + "a".repeat(36);
const fakePrivateKey = "-----BEGIN " + "RSA PRIVATE KEY-----";

test("git commit / push を見つける", () => {
  assert.deepEqual(detectGitOperation("git commit -m x"), { commit: true, push: false });
  assert.deepEqual(detectGitOperation("git push origin main"), { commit: false, push: true });
  assert.deepEqual(detectGitOperation('cmd /c "git add -A && git commit -F msg.txt && git push"'), { commit: true, push: true });
  assert.deepEqual(detectGitOperation("git -C c:\\repo commit -m x"), { commit: true, push: false });
  assert.deepEqual(detectGitOperation("git --no-pager push"), { commit: false, push: true });
});

test("git の他の操作は対象にしない", () => {
  assert.deepEqual(detectGitOperation("git status --short"), { commit: false, push: false });
  assert.deepEqual(detectGitOperation("git log --oneline"), { commit: false, push: false });
  assert.deepEqual(detectGitOperation("echo commit"), { commit: false, push: false });
  assert.deepEqual(detectGitOperation("git diff HEAD~1"), { commit: false, push: false });
});

test("秘密情報を見つける", () => {
  const rules = (text) => scanSecrets("a.txt", text).map((f) => f.rule);
  assert.deepEqual(rules(`key=${fakeAwsKey}`), ["aws-access-key"]);
  assert.deepEqual(rules(`token: ${fakeGithubToken}`), ["github-token"]);
  assert.deepEqual(rules(fakePrivateKey), ["private-key"]);
  assert.deepEqual(rules("DATABASE_URL=postgres://user:hunter22@db.example.com/app"), ["url-credentials"]); // security-gate:ignore テスト用の偽データ
  assert.deepEqual(rules("JWT_SECRET=abcdefgh12345678"), ["jwt-secret-literal"]); // security-gate:ignore テスト用の偽データ
});

test("環境変数の参照やプレースホルダーは秘密扱いしない", () => {
  const rules = (text) => scanSecrets("a.txt", text).map((f) => f.rule);
  assert.deepEqual(rules("JWT_SECRET: ${JWT_SECRET}"), []);
  assert.deepEqual(rules("const JWT_SECRET = process.env.JWT_SECRET;"), []);
  assert.deepEqual(rules("JWT_SECRET: ${JWT_SECRET:?JWT_SECRET を設定してください}"), []);
  assert.deepEqual(rules('const JWT_SECRET = "abcdefgh12345678";'), ["jwt-secret-literal"]); // security-gate:ignore テスト用の偽データ
  assert.deepEqual(rules("JWT_SECRET=<ここに32文字以上>"), []);
  assert.deepEqual(rules("postgres://user:${DB_PASSWORD}@db/app"), []);
  assert.deepEqual(rules("https://example.com/path"), []);
  assert.deepEqual(rules(`key=${fakeAwsKey} // security-gate:ignore 例示用`), []);
});

test(".env 系のファイル名を禁止し、.example は許可する", () => {
  assert.equal(isForbiddenFileName(".env"), true);
  assert.equal(isForbiddenFileName("deploy/.env.prod"), true);
  assert.equal(isForbiddenFileName("certs/server.pem"), true);
  assert.equal(isForbiddenFileName(".env.example"), false);
  assert.equal(isForbiddenFileName(".env.prod.example"), false);
  assert.equal(isForbiddenFileName("README.md"), false);
});

test("危険な書き方を見つける（コードのみ）", () => {
  const rules = (file, text) => scanCode(file, text).map((f) => f.rule);
  assert.deepEqual(rules("backend/src/a.ts", "await pool.query(`SELECT * FROM items WHERE id = ${id}`)"), ["sql-template-literal"]);
  assert.deepEqual(rules("backend/src/a.ts", 'await pool.query("SELECT * FROM items WHERE id = " + id)'), ["sql-concat"]);
  assert.deepEqual(rules("backend/src/a.ts", "eval(code)"), ["eval"]);
  assert.deepEqual(rules("frontend/src/A.tsx", "<div dangerouslySetInnerHTML={{ __html: x }} />"), ["dangerously-set-inner-html"]);
  assert.deepEqual(rules("backend/src/a.ts", "app.use(cors())"), ["cors-allow-all"]);
  assert.deepEqual(rules("backend/src/a.ts", "{ rejectUnauthorized: false }"), ["tls-verify-off"]);
});

test("正しい書き方・コード以外・テストは指摘しない", () => {
  const rules = (file, text) => scanCode(file, text).map((f) => f.rule);
  assert.deepEqual(rules("backend/src/a.ts", "await pool.query('SELECT * FROM items WHERE id = $1', [id])"), []);
  assert.deepEqual(rules("backend/src/a.ts", "app.use(cors({ origin: allowed }))"), []);
  assert.deepEqual(rules("backend/src/a.ts", "const x = retrieval(1)"), []);
  assert.deepEqual(rules("docs/a.md", "eval(code)"), []);
  assert.deepEqual(rules("backend/src/a.test.ts", "eval(code)"), []);
  assert.deepEqual(rules("backend/src/a.ts", "eval(code) // security-gate:ignore テスト用"), []);
});

test("npm audit の結果を判定する", () => {
  const clean = JSON.stringify({ metadata: { vulnerabilities: { high: 0, critical: 0, moderate: 2 } }, vulnerabilities: {} });
  assert.deepEqual(interpretAudit(clean), { high: 0, names: [] });

  const bad = JSON.stringify({
    metadata: { vulnerabilities: { high: 1, critical: 1 } },
    vulnerabilities: { ws: { severity: "high" }, foo: { severity: "critical" }, bar: { severity: "low" } },
  });
  assert.deepEqual(interpretAudit(bad), { high: 2, names: ["ws (high)", "foo (critical)"] });
});

test("npm audit を実行できないときは「安全」ではなく警告として扱う", () => {
  assert.equal(interpretAudit("INSTALL_FAILED").offline, true);
  assert.equal(interpretAudit("not json").offline, true);
  assert.equal(interpretAudit(JSON.stringify({ error: { code: "ENOTFOUND", summary: "network" } })).offline, true);
});

// ---- プロセス全体（一時リポジトリ） ----

let repo;
const sh = (args) => spawnSync("git", ["-C", repo, ...args], { encoding: "utf8" });

before(() => {
  repo = mkdtempSync(join(tmpdir(), "hs-gate-test-"));
  sh(["init", "-q"]);
  sh(["config", "user.email", "t@example.com"]);
  sh(["config", "user.name", "t"]);
  mkdirSync(join(repo, "backend", "src"), { recursive: true });
  writeFileSync(join(repo, "README.md"), "# test\n");
  sh(["add", "-A"]);
  sh(["commit", "-q", "-m", "init"]);
});

after(() => rmSync(repo, { recursive: true, force: true }));

function runGate(command) {
  const payload = JSON.stringify({ hook_event_name: "PreToolUse", tool_name: "execute_pwsh", tool_input: { command } });
  return spawnSync(process.execPath, [script], {
    input: payload,
    encoding: "utf8",
    env: { ...process.env, SECURITY_GATE_ROOT: repo, SECURITY_GATE_SKIP_AUDIT: "1", HOOK_LOG_ROOT: repo },
  });
}

test("git 以外のコマンドは何もせず通す", () => {
  const r = runGate("npm test");
  assert.equal(r.status, 0);
  assert.equal(r.stdout, "");
});

test("問題がなければ commit を通す", () => {
  writeFileSync(join(repo, "backend", "src", "ok.ts"), "export const a = 1;\n");
  const r = runGate("git add -A && git commit -m ok");
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /security-gate: OK/);
});

test("秘密情報とSQL連結があれば commit をブロックし、場所と直し方を示す", () => {
  writeFileSync(join(repo, "backend", "src", "bad.ts"), `const k = "${fakeAwsKey}";\npool.query(\`SELECT \${x}\`);\n`);
  const r = runGate("git add -A && git commit -m bad");
  assert.equal(r.status, 2);
  assert.match(r.stderr, /aws-access-key\] backend\/src\/bad\.ts:1/);
  assert.match(r.stderr, /sql-template-literal\] backend\/src\/bad\.ts:2/);
  assert.match(r.stderr, /パラメータ化/);
  rmSync(join(repo, "backend", "src", "bad.ts"));
});

test(".env を作ってもブロックする（.gitignore が無い場合）", () => {
  writeFileSync(join(repo, ".env"), "X=1\n");
  const r = runGate("git commit -am x");
  assert.equal(r.status, 2);
  assert.match(r.stderr, /forbidden-file\] \.env/);
  rmSync(join(repo, ".env"));
});

test("検査が失敗したら通さない（git リポジトリではない）", () => {
  const notRepo = mkdtempSync(join(tmpdir(), "hs-gate-none-"));
  try {
    const payload = JSON.stringify({ tool_input: { command: "git commit -m x" } });
    const r = spawnSync(process.execPath, [script], {
      input: payload,
      encoding: "utf8",
      env: { ...process.env, SECURITY_GATE_ROOT: notRepo, SECURITY_GATE_SKIP_AUDIT: "1", HOOK_LOG_ROOT: notRepo },
    });
    assert.equal(r.status, 2);
    assert.match(r.stderr, /エラーが起きたため止めました/);
  } finally {
    rmSync(notRepo, { recursive: true, force: true });
  }
});
