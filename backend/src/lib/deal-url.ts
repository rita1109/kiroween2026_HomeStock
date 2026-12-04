/**
 * お得情報サイトの URL の検証（純粋関数）。
 *
 * 登録した URL は、画面で外部リンクとして開かれる。`javascript:` などを通すと、リンクを押した人の
 * ブラウザでスクリプトが動いてしまうため、http と https だけを許可する。
 */

export const MAX_URL_LENGTH = 500;

/**
 * 正しい URL なら、整えた文字列（ホスト名の小文字化など）を返す。重複の判定にも、この値を使う。
 * 正しくなければ null。
 */
export function normalizeDealUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (text.length === 0 || text.length > MAX_URL_LENGTH) return null;
  // 制御文字や空白を含むものは、リンクとして不正（URL の解釈が実装ごとにずれる原因になる）
  if (/[\u0000-\u0020\u007f]/.test(text)) return null;

  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (!url.hostname) return null;
  // https://user:pass@host は、見た目の宛先と実際の行き先がずれるので受け付けない（説明用の例） // security-gate:ignore 例示であり、実際の認証情報ではない
  if (url.username || url.password) return null;

  const normalized = url.toString();
  return normalized.length <= MAX_URL_LENGTH ? normalized : null;
}

/** 画面に出す短い名前（ドメイン）。URL が不正なら null */
export function displayHost(value: string): string | null {
  try {
    return new URL(value).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}
