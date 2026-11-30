/**
 * 冪等性キー生成ユーティリティ
 *
 * フォーム送信時に一意のキーを生成し、Idempotency-Key ヘッダで送る。
 * 同じキーの再送はバックエンドが前回のレスポンスを返すため二重登録を防げる。
 */
export function generateIdempotencyKey(): string {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 10);
  return `${timestamp}-${random}`;
}
