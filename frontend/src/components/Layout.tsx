import { Outlet, useNavigate } from "react-router-dom";
import BottomNav from "./BottomNav";
import { useAuth } from "../hooks/useAuth";
import { useAppConfig } from "../hooks/useAppConfig";
import { RealtimeBridge } from "../hooks/useRealtime";
import { useSwitchApp } from "../hooks/useSwitchApp";
import OfflineBanner from "./OfflineBanner";
import { useT } from "../i18n";

export default function Layout() {
  const { user } = useAuth();
  const appConfig = useAppConfig();
  const navigate = useNavigate();
  const t = useT();
  const { switchTo, switchingTo, error: switchError } = useSwitchApp();

  return (
    <div
      className="flex flex-col h-screen"
      style={{ backgroundColor: "var(--color-bg-primary)" }}
    >
      {/* Header */}
      <header
        className="flex items-center justify-between px-4 py-3 shrink-0 border-b border-[var(--color-bg-secondary)]"
        style={{ backgroundColor: "var(--color-bg-card)" }}
      >
        <div className="flex items-center gap-2">
          <span className="text-xl">{appConfig.appIcon}</span>
          <h1 className="text-lg font-bold text-[var(--color-text-primary)]">
            {appConfig.appName}
          </h1>
        </div>
        <div className="flex items-center gap-3">
          {/* 同じアカウントのまま、別のアプリへ移る（config の relatedApps で、URL が設定されているときだけ） */}
          {appConfig.relatedApps.map((app) => (
            <button
              key={app.appId}
              onClick={() => switchTo(app)}
              disabled={switchingTo !== null}
              className="flex items-center gap-1 px-2 py-1 rounded-lg text-xs border border-[var(--color-bg-secondary)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors disabled:opacity-50"
              aria-label={t("{name}を開く", { name: app.appName })}
            >
              <span aria-hidden="true">{app.appIcon}</span>
              <span className="hidden sm:inline">{t("{name}へ", { name: app.appName })}</span>
              <span className="sm:hidden">{t("切替")}</span>
            </button>
          ))}
          <button
            onClick={() => navigate("/settings")}
            className="flex items-center gap-2 text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors"
            aria-label={t("ユーザー設定")}
          >
            <span className="text-sm hidden sm:inline">{user?.name}</span>
            <span className="text-xl">👤</span>
          </button>
        </div>
      </header>

      <OfflineBanner />

      {switchError && (
        <p className="px-4 py-2 text-sm text-[var(--color-danger)] bg-[var(--color-danger)]/10" role="alert">
          {switchError}
        </p>
      )}

      {/* Main content */}
      <main className="flex-1 overflow-y-auto p-4 pb-20">
        <Outlet />
      </main>

      {/* 家族の操作をリアルタイムで受け取る（表示なし） */}
      <RealtimeBridge />

      {/* Bottom navigation */}
      <BottomNav />
    </div>
  );
}
