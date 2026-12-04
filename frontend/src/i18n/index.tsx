import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

/**
 * 英語・日本語の切り替え（依存ライブラリなし）。
 *
 * 使い方: 画面の文字は、日本語の文そのものをキーにして `t("日本語の文")` と書く。
 *   - 日本語のときは、キーがそのまま表示される（辞書は要らない）
 *   - 英語のときは、`i18n/en/*.ts` の辞書から探す。見つからなければ、日本語のまま出る
 *   - 値を埋めるときは `t("残り{count}個", { count: 3 })`（日本語・英語どちらにも `{count}` を書く）
 *   - コンポーネントの中では `const t = useT();`、コンポーネントの外（関数・API）では `tr("…")`
 * 辞書の抜け・`{}` の不一致は、`node scripts/check-i18n.mjs` が見つける。
 *
 * サーバーには、言語を `Accept-Language: ja | en` ヘッダーで伝える（api/client.ts）。
 */

export type Lang = "ja" | "en";
export const LANGUAGES: { code: Lang; label: string }[] = [
  { code: "ja", label: "日本語" },
  { code: "en", label: "English" },
];

const STORAGE_KEY = "homestock-lang";

function detectLanguage(): Lang {
  // 別のアプリから移ってきたとき、URL の # 以降に、移動元で選ばれていた言語がある（アプリごとにドメインが違い、
  // localStorage は引き継がれないため）。それを優先して、保存する。# 以降は、コードの引き換え（useAuth）が消す
  try {
    const fromHandoff = new URLSearchParams(window.location.hash.replace(/^#/, "")).get("lang");
    if (fromHandoff === "ja" || fromHandoff === "en") {
      localStorage.setItem(STORAGE_KEY, fromHandoff);
      return fromHandoff;
    }
  } catch {
    // 無視して、通常の判定へ
  }
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "ja" || stored === "en") return stored;
  } catch {
    // localStorage が使えない環境では、ブラウザの言語だけで決める
  }
  const browser = typeof navigator !== "undefined" ? navigator.language : "ja";
  return browser.toLowerCase().startsWith("ja") ? "ja" : "en";
}

// i18n/en/ の中のファイルを、すべて自動で集める（default export が { "日本語": "English" } の形）。
// 辞書ファイルを足しても、ここは変更しなくてよい
const modules = import.meta.glob<Record<string, string>>("./en/*.ts", { eager: true, import: "default" });
const EN: Record<string, string> = Object.assign({}, ...Object.values(modules));

let currentLang: Lang = detectLanguage();

/** いまの言語（コンポーネントの外で使う） */
export function getLanguage(): Lang {
  return currentLang;
}

/** 文字の翻訳。`{name}` を params で埋める */
export function translate(key: string, params?: Record<string, string | number>, lang: Lang = currentLang): string {
  let text = lang === "en" ? EN[key] ?? key : key;
  // 英語の単数形: 辞書に `"{count}件|one": "1 item"` のようなキーがあり、数が 1 のときは、そちらを使う。
  // 数は、params の count か days（辞書のキーに入っている {count} {days} のうち、最初に見つかったもの）で決める
  if (lang === "en" && params) {
    const amount = params.count ?? params.days;
    if (amount === 1) text = EN[`${key}|one`] ?? text;
  }
  if (params) {
    text = text.replace(/\{(\w+)\}/g, (whole, name: string) => (name in params ? String(params[name]) : whole));
  }
  return text;
}

/** コンポーネントの外（API・関数）で使う翻訳。いまの言語で訳す */
export const tr = (key: string, params?: Record<string, string | number>): string => translate(key, params);

interface LanguageContextValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(currentLang);

  const setLang = useCallback((next: Lang) => {
    currentLang = next;
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // 保存できなくても、このページの間は切り替わる
    }
    setLangState(next);
  }, []);

  // スクリーンリーダーや翻訳機能が、ページの言語を正しく判断できるように
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  return <LanguageContext.Provider value={{ lang, setLang }}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  const context = useContext(LanguageContext);
  if (!context) throw new Error("useLanguage must be used within a LanguageProvider");
  return context;
}

/** コンポーネントの中で使う翻訳関数。言語が切り替わると、使っている画面が描き直される */
export function useT(): (key: string, params?: Record<string, string | number>) => string {
  const { lang } = useLanguage();
  return useCallback((key, params) => translate(key, params, lang), [lang]);
}
