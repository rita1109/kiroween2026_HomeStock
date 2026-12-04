/**
 * QR コードから読み取った文字列を扱う（純粋関数）。
 *
 * 読み取った文字列は信用しない。招待コードだけを取り出し、移動先は、こちらで決めた
 * `/join?code=...` に固定する（読み取った URL そのものへは移動しない）。
 */

const INVITE_CODE = /^[A-Za-z0-9]{6,20}$/;

/**
 * 招待URL（…/join?code=XXXX）または招待コードそのものから、招待コードを取り出す。
 * 形式が正しくなければ null。
 */
export function extractInviteCode(text: string): string | null {
  const value = String(text ?? "").trim();
  if (value.length === 0 || value.length > 2000) return null;

  let candidate = value;
  if (/^https?:\/\//i.test(value)) {
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      return null;
    }
    // 招待URL（/join）だけを受け付ける。ほかのパスの URL は、招待用ではない
    if (url.pathname.replace(/\/+$/, "") !== "/join") return null;
    const code = url.searchParams.get("code");
    if (!code) return null;
    candidate = code.trim();
  }

  return INVITE_CODE.test(candidate) ? candidate : null;
}

/** 参加の画面への、アプリ内の移動先 */
export function joinPath(code: string): string {
  return `/join?code=${encodeURIComponent(code)}`;
}
