import crypto from "node:crypto";

/**
 * アプリ間の移動（おうちストック ⇄ 防災）で使う、使い捨てのコード。
 *
 * 流れ: 移動元のアプリがコードを発行 → ブラウザが移動先のアプリへ（URL の # 以降に載せて）移動
 *       → 移動先のアプリがコードを引き換えて、ログイン済みの状態になる。
 *
 * - コードは 256 ビットの乱数。DB にはハッシュだけを保存する（DB が漏れてもコードは使えない）
 * - 有効期間は 60 秒で、1 回しか使えない
 * - 移動先のアプリ ID に結び付ける（別のアプリでは引き換えられない）
 */

export const HANDOFF_TTL_SECONDS = 60;

/** 43 文字の URL セーフな文字列（256 ビット） */
export function generateHandoffCode(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export function hashHandoffCode(code: string): string {
  return crypto.createHash("sha256").update(code).digest("hex");
}

/** 形式が正しいコードか。形式が違うものは、DB を引く前に弾く */
export function isWellFormedCode(code: unknown): code is string {
  return typeof code === "string" && /^[A-Za-z0-9_-]{43}$/.test(code);
}
