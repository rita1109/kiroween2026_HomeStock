import { Link } from "react-router-dom";
import KiroCharacter from "../components/KiroCharacter";
import { useAppConfig } from "../hooks/useAppConfig";
import { useKiroCostume } from "../hooks/useKiroCostume";
import { useT } from "../i18n";

/** 存在しない画面（または、このアプリでは使えない機能の画面）に来たときの表示 */
export default function NotFound() {
  const { appName, appIcon, loaded } = useAppConfig();
  const { costume } = useKiroCostume();
  const t = useT();

  // 設定の取得前は、機能が無効なものとして扱われる。本当に無いページかは、取得が終わってから決める
  if (!loaded) return null;

  return (
    <main
      className="min-h-screen flex items-center justify-center p-4 cobweb relative overflow-hidden"
      style={{ backgroundColor: "var(--color-bg-primary)" }}
    >
      <div className="relative z-10 w-full max-w-sm rounded-2xl p-8 shadow-xl text-center" style={{ backgroundColor: "var(--color-bg-card)" }}>
        <div className="flex justify-center mb-4">
          <KiroCharacter costume={costume} size={96} animate />
        </div>
        <p className="text-5xl font-bold text-[var(--color-accent)] mb-2" aria-hidden="true">
          404
        </p>
        <h1 className="text-xl font-bold text-[var(--color-text-primary)]">{t("ここには何もないよ… 👻")}</h1>
        <p className="text-sm text-[var(--color-text-secondary)] mt-2">
          {t("開こうとしたページは、見つからなかったよ。{name}のホームから、もう一度探してみてね。", { name: appName })}
        </p>
        <Link
          to="/"
          className="mt-6 block w-full py-3 rounded-xl font-bold text-white transition-colors"
          style={{ backgroundColor: "var(--color-accent-fill)" }}
        >
          {appIcon} {t("ホームに戻る")}
        </Link>
      </div>
    </main>
  );
}
