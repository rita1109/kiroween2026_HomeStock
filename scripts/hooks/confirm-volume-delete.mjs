#!/usr/bin/env node
/**
 * Kiro フック（PreToolUse）: データベースの保存領域を消すコマンドの前に、実行してよいか確認する。
 *
 * 開発中に `podman compose down -v` を実行し、登録済みのアカウントや在庫データが
 * 消えたことがあるため。`-v` / `--volumes` は、コンテナだけでなくデータごと削除する。
 *
 * Kiro から渡される JSON（標準入力）の形式には依存せず、文字列全体からコマンドを探す。
 * 該当しなければ何も出力せず、そのまま実行させる。
 */

let input = "";
process.stdin.setEncoding("utf8");
for await (const chunk of process.stdin) input += chunk;

export function isVolumeDelete(text) {
  // compose の down に -v / -fv など / --volumes が付いている
  const composeDownWithVolumes =
    /compose[\s\S]{0,300}?\bdown\b[\s\S]{0,120}?(?:\s-[a-zA-Z]*v[a-zA-Z]*(?=[\s"\\]|$)|\s--volumes\b)/i;
  // ボリュームの直接削除
  const volumeCommand = /\bvolume\s+(?:rm|prune)\b/i;
  return composeDownWithVolumes.test(text) || volumeCommand.test(text);
}

if (isVolumeDelete(input)) {
  console.log(
    JSON.stringify({
      hookSpecificOutput: {
        permissionDecision: "ask",
        permissionDecisionReason:
          "データベースの保存領域（ボリューム）を削除するコマンドです。" +
          "登録済みのアカウント・世帯・在庫がすべて消えます。実行してよいか確認してください。" +
          "コンテナだけ止めるなら -v を付けずに実行できます。",
      },
    })
  );
}
