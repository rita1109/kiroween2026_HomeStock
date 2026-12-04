import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";

/**
 * 「関連するアプリ」（同じアカウントで行き来できるアプリ）の一覧。
 *
 * config.json の `relatedApps` にはアプリ ID だけを書く。名前とアイコンは、そのアプリ自身の
 * config.json（apps/<ID>/config.json）から読む。URL は環境によって違う（開発・本番）ので、
 * 環境変数 `APP_URLS`（JSON）で渡す。
 *
 *   APP_URLS={"homestock":"https://home.example.com","homestock-disaster":"https://bousai.example.com"}
 *
 * 開発環境では、ホスト名の部分に `{host}` と書くと、画面を開いているホスト名に置き換えられる。
 *   {"homestock":"http://{host}:5173","homestock-disaster":"http://{host}:5174"}
 *
 * URL が設定されていないアプリは、一覧に出さない（単独で動かすときは、何も表示されない）。
 */

export interface RelatedApp {
  appId: string;
  appName: string;
  appIcon: string;
  /** `{host}` を含むことがある。http(s) のみ */
  url: string;
  /** 英語のアプリ名（相手の messages.en.json にあるとき） */
  appNameEn?: string;
}

const APP_ID_PATTERN = /^[a-z0-9-]+$/;

/** 環境変数 APP_URLS（JSON）を、アプリ ID → URL の対応にする。形式が違うものは捨てる */
export function parseAppUrls(raw: string | undefined): Record<string, string> {
  if (!raw) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {};
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
  const urls: Record<string, string> = {};
  for (const [appId, url] of Object.entries(parsed)) {
    // javascript: などを通さない。http(s) だけ許可する
    if (APP_ID_PATTERN.test(appId) && typeof url === "string" && /^https?:\/\/[^\s]+$/i.test(url)) {
      urls[appId] = url.replace(/\/+$/, "");
    }
  }
  return urls;
}

export type ConfigReader = (path: string) => { appName?: unknown; appIcon?: unknown } | null;

const readConfigFile: ConfigReader = (path) => {
  try {
    return JSON.parse(readFileSync(path, "utf-8"));
  } catch {
    return null;
  }
};

/**
 * @param ownAppId   このアプリの ID（自分自身は含めない）
 * @param relatedIds config.json の relatedApps
 * @param configPath このアプリの config.json のパス（同じ apps/ フォルダの兄弟を読む）
 */
export function loadRelatedApps(
  ownAppId: string,
  relatedIds: string[] | undefined,
  configPath: string,
  urls: Record<string, string>,
  read: ConfigReader = readConfigFile
): RelatedApp[] {
  const appsDir = dirname(dirname(configPath));
  const result: RelatedApp[] = [];
  for (const appId of relatedIds ?? []) {
    if (appId === ownAppId || !APP_ID_PATTERN.test(appId) || !urls[appId]) continue;
    const config = read(join(appsDir, appId, "config.json"));
    if (!config || typeof config.appName !== "string") continue;
    const english = read(join(appsDir, appId, "messages.en.json"));
    result.push({
      appId,
      appName: config.appName,
      appIcon: typeof config.appIcon === "string" ? config.appIcon : "",
      url: urls[appId],
      ...(typeof english?.appName === "string" ? { appNameEn: english.appName } : {}),
    });
  }
  return result;
}
