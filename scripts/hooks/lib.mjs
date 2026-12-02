/**
 * Kiro フック共通の補助関数。
 *
 * 終了コードの約束（Kiro のドキュメントと createHook の説明が食い違うため、どちらでも動く形にしている）:
 *   0 = 許可（標準出力はエージェントへの情報）
 *   2 = ブロック（標準エラー出力の内容がエージェントに渡る）
 * 判定のために exit 1 は使わない。
 */
import { spawnSync } from "node:child_process";

/** 標準入力を全部読む */
export async function readStdin() {
  let input = "";
  process.stdin.setEncoding("utf8");
  for await (const chunk of process.stdin) input += chunk;
  return input;
}

/** Kiro から渡される JSON を読む。JSON でなければ null */
export function parsePayload(raw) {
  try {
    const value = JSON.parse(raw);
    return value && typeof value === "object" ? value : null;
  } catch {
    return null;
  }
}

/** PreToolUse の対象コマンド文字列を取り出す */
export function commandOf(payload) {
  const command = payload?.tool_input?.command;
  return typeof command === "string" ? command : "";
}

/** ブロックして終了する。理由は標準エラー出力へ */
export function block(message) {
  process.stderr.write(`${message}\n`);
  process.exit(2);
}

/** プロセスを実行して結果を返す（シェルを介さない） */
export function run(cmd, args, options = {}) {
  const result = spawnSync(cmd, args, {
    encoding: "utf8",
    windowsHide: true,
    maxBuffer: 32 * 1024 * 1024,
    ...options,
  });
  return {
    status: result.status ?? -1,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
    error: result.error,
  };
}
