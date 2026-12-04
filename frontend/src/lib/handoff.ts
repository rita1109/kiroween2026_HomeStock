/**
 * アプリ間の移動（おうちストック ⇄ 防災）の、画面側の部品。
 * コードは URL の `#` 以降に載せる。`#` 以降はサーバーに送られないので、アクセスログにも残らない。
 */

const HASH_KEY = "handoff";

/** 移動先の URL。ホスト名が `{host}` のときは、いま開いているホスト名に置き換える */
export function resolveAppUrl(template: string, currentHost: string): string {
  return template.replace("{host}", currentHost).replace(/\/+$/, "");
}

/**
 * 移動先に渡す URL（コードは # 以降）。
 * 言語も一緒に渡す: アプリごとに別のドメインなので、localStorage の言語の選択は、移動先に引き継がれない。
 * 日本語のブラウザで英語を選んでいる人が、移動先で日本語に戻ってしまわないようにする。
 */
export function buildHandoffUrl(template: string, currentHost: string, code: string, lang?: string): string {
  const langPart = lang === "ja" || lang === "en" ? `&lang=${lang}` : "";
  return `${resolveAppUrl(template, currentHost)}/#${HASH_KEY}=${encodeURIComponent(code)}${langPart}`;
}

/** URL の # 以降から、移動元で選ばれていた言語を取り出す。なければ null */
export function readHandoffLang(hash: string): "ja" | "en" | null {
  const lang = new URLSearchParams(hash.replace(/^#/, "")).get("lang");
  return lang === "ja" || lang === "en" ? lang : null;
}

/** URL の # 以降から、移動元が発行したコードを取り出す。なければ null */
export function readHandoffCode(hash: string): string | null {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const code = params.get(HASH_KEY);
  return code && /^[A-Za-z0-9_-]{43}$/.test(code) ? code : null;
}

/** JWT の中のユーザー ID（署名の検証はしない。「同じ人か」の見分けだけに使う） */
export function userIdFromToken(token: string | null): string | null {
  if (!token) return null;
  try {
    const payload = token.split(".")[1];
    const json = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
    const id = (JSON.parse(json) as { userId?: unknown }).userId;
    return typeof id === "string" ? id : null;
  } catch {
    return null;
  }
}
