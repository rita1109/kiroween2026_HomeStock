import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("./confirm-volume-delete.mjs", import.meta.url));

/** フックを実際のプロセスとして実行し、Kiro と同じように JSON を標準入力へ渡す */
function runHook(command) {
  const payload = JSON.stringify({ tool_name: "execute_pwsh", tool_input: { command } });
  const result = spawnSync(process.execPath, [script], { input: payload, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}

const asks = (command) => {
  const out = runHook(command);
  assert.notEqual(out, "", `確認が出るはず: ${command}`);
  assert.equal(JSON.parse(out).hookSpecificOutput.permissionDecision, "ask");
};
const passes = (command) => assert.equal(runHook(command), "", `そのまま通るはず: ${command}`);

test("compose down -v は確認する", () => {
  asks("podman compose down -v");
  asks("podman compose down --volumes");
  asks("docker compose -f docker-compose.prod.yml down -v --remove-orphans");
});

test("引用符で包まれたコマンドの中でも見つける", () => {
  asks('cmd /c "cd /d c:\\Kiro\\HomeStock && podman compose down -v && podman compose up -d --build"');
  asks("podman compose --env-file .env.prod -f docker-compose.prod.yml down -fv");
});

test("ボリュームの直接削除も確認する", () => {
  asks("podman volume rm homestock_pgdata");
  asks("podman volume prune -f");
});

test("データを消さない操作は止めない", () => {
  passes("podman compose down");
  passes("podman compose up -d --build");
  passes("podman compose --env-file .env.prod -f docker-compose.prod.yml down");
  passes("podman logs -v homestock-backend-1");
  passes("git status --short");
});
