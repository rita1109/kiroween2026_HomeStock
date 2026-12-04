/**
 * アプリ情報（Web App Manifest）とアイコン。どちらも config から作る（アプリごとのファイルを置かない）。
 */

export interface ManifestSource {
  appName: string;
  appIcon: string;
  description: string;
  pwa: { shortName: string; themeColor: string; backgroundColor: string };
}

const HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const FALLBACK_THEME = "#7c3aed";
const FALLBACK_BACKGROUND = "#1a1a2e";

/** 色は #rgb / #rrggbb だけを通す（manifest と SVG に、そのまま埋め込むため） */
export function safeColor(value: unknown, fallback: string): string {
  return typeof value === "string" && HEX_COLOR.test(value) ? value : fallback;
}

export function buildManifest(source: ManifestSource) {
  const pwa = source.pwa ?? ({} as ManifestSource["pwa"]);
  return {
    name: source.appName,
    short_name: pwa.shortName || source.appName,
    description: source.description,
    start_url: "/",
    scope: "/",
    display: "standalone",
    lang: "ja",
    theme_color: safeColor(pwa.themeColor, FALLBACK_THEME),
    background_color: safeColor(pwa.backgroundColor, FALLBACK_BACKGROUND),
    icons: [{ src: "/api/manifest-icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}

const escapeXml = (text: string): string =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** アプリのアイコン（絵文字）を、背景色の上に描いた SVG */
export function buildIconSvg(source: Pick<ManifestSource, "appIcon" | "pwa">): string {
  const background = safeColor(source.pwa?.backgroundColor, FALLBACK_BACKGROUND);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">` +
    `<rect width="512" height="512" rx="96" fill="${background}"/>` +
    `<text x="256" y="256" font-size="300" text-anchor="middle" dominant-baseline="central">${escapeXml(source.appIcon)}</text>` +
    `</svg>`
  );
}
