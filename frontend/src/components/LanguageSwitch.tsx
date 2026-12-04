import { LANGUAGES, useLanguage } from "../i18n";

/**
 * 言語の切り替え（日本語 / English）。ログイン・登録・設定の画面に置く。
 * どちらの言語を使っている人にも読めるよう、ラベルは常に「日本語」「English」と書く。
 */
export default function LanguageSwitch({ className = "" }: { className?: string }) {
  const { lang, setLang } = useLanguage();

  return (
    <div
      role="group"
      aria-label="Language / 言語" /* i18n-ignore: どちらの言語の人にも読める、固定の二言語表記 */
      className={`inline-flex rounded-full overflow-hidden border border-[var(--color-bg-secondary)] text-xs font-bold ${className}`}
    >
      {LANGUAGES.map((l) => {
        const selected = l.code === lang;
        return (
          <button
            key={l.code}
            type="button"
            lang={l.code}
            aria-pressed={selected}
            onClick={() => setLang(l.code)}
            className="px-3 py-1.5 transition-colors"
            style={{
              backgroundColor: selected ? "var(--color-accent-fill)" : "transparent",
              color: selected ? "#ffffff" : "var(--color-text-secondary)",
            }}
          >
            {l.label}
          </button>
        );
      })}
    </div>
  );
}
