#!/usr/bin/env node
/**
 * Kiro フック（PreToolUse）: データベースの保存領域を消すコマンドを止める。
 *
 * 開発中に `podman compose down -v` を実行し、登録済みのアカウントや在庫データが
 * 消えたことがあるため。`-v` / `--volumes` は、コンテナだけでなくデータごと削除する。
 *
 * 止めたあと、ユーザーが明示的に了承した場合に限り、コマンドに
 * `ALLOW_VOLUME_DELETE` という語を含めて再実行すれば通る（例: `REM ALLOW_VOLUME_DELETE` を付ける）。
 * 該当しなければ何も出力せず、そのまま実行させる。
 */
import { fileURLToPath } from "node:url";
import { block, commandOf, logHookEvent, parsePayload, readStdin } from "./lib.mjs";

export const ESCAPE_WORD = "ALLOW_VOLUME_DELETE";

export function isVolumeDelete(text) {
  // compose の down に -v / -fv など / --volumes が付いている
  const composeDownWithVolumes =
    /compose[\s\S]{0,300}?\bdown\b[\s\S]{0,120}?(?:\s-[a-zA-Z]*v[a-zA-Z]*(?=[\s"\\]|$)|\s--volumes\b)/i;
  // ボリュームの直接削除
  const volumeCommand = /\bvolume\s+(?:rm|prune)\b/i;
  return composeDownWithVolumes.test(text) || volumeCommand.test(text);
}

async function main() {
  const raw = await readStdin();
  // 形式が想定外のときは、入力全体を対象にして取りこぼさない
  const command = commandOf(parsePayload(raw)) || raw;
  if (!isVolumeDelete(command)) return;
  if (command.includes(ESCAPE_WORD)) {
    logHookEvent("confirm-volume-delete", { result: "allowed-by-escape-word" });
    return;
  }
  logHookEvent("confirm-volume-delete", { result: "blocked" });
  block(
    "ブロックしました: データベースの保存領域（ボリューム）を削除するコマンドです。" +
      "登録済みのアカウント・世帯・在庫がすべて消えます。\n" +
      "コンテナだけ止めるなら -v を付けずに実行してください。" +
      `\nデータを消してよいとユーザーが明示的に了承した場合だけ、コマンドに ${ESCAPE_WORD} を含めて再実行できます。`
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
