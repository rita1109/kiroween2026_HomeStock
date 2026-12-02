import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("./confirm-volume-delete.mjs", import.meta.url));
// 本物のフック記録（.kiro/hooks.log）を、テストで汚さない
const testEnv = { ...process.env, HOOK_LOG_ROOT: mkdtempSync(join(tmpdir(), "hs-volume-log-")) };

/** フックを実際のプロセスとして実行し、Kiro と同じように JSON を標準入力へ渡す */
function runHook(command) {
  const payload = JSON.stringify({
    hook_event_name: "PreToolUse",
    tool_name: "execute_pwsh",
    tool_input: { command },
  });
  return spawnSync(process.execPath, [script], { input: payload, encoding: "utf8", env: testEnv });
}

const blocks = (command) => {
  const r = runHook(command);
  assert.equal(r.status, 2, `ブロックされるはず: ${command}`);
  assert.match(r.stderr, /ALLOW_VOLUME_DELETE/);
};
const passes = (command) => {
  const r = runHook(command);
  assert.equal(r.status, 0, `そのまま通るはず: ${command}\n${r.stderr}`);
  assert.equal(r.stderr, "");
};

test("compose down -v はブロックする", () => {
  blocks("podman compose down -v");
  blocks("podman compose down --volumes");
  blocks("docker compose -f docker-compose.prod.yml down -v --remove-orphans");
});

test("引用符で包まれたコマンドの中でも見つける", () => {
  blocks('cmd /c "cd /d c:\\Kiro\\HomeStock && podman compose down -v && podman compose up -d --build"');
  blocks("podman compose --env-file .env.prod -f docker-compose.prod.yml down -fv");
});

test("ボリュームの直接削除もブロックする", () => {
  blocks("podman volume rm homestock_pgdata");
  blocks("podman volume prune -f");
});

test("了承済みの合言葉があれば通す", () => {
  passes("REM ALLOW_VOLUME_DELETE && podman compose down -v");
});

test("データを消さない操作は止めない", () => {
  passes("podman compose down");
  passes("podman compose up -d --build");
  passes("podman compose --env-file .env.prod -f docker-compose.prod.yml down");
  passes("podman logs -v homestock-backend-1");
  passes("git status --short");
});

test("JSON でない入力でも取りこぼさない", () => {
  const r = spawnSync(process.execPath, [script], { input: "podman compose down -v", encoding: "utf8", env: testEnv });
  assert.equal(r.status, 2);
});
