import { Outlet, useNavigate } from "react-router-dom";
import BottomNav from "./BottomNav";
import { useAuth } from "../hooks/useAuth";
import { useAppConfig } from "../hooks/useAppConfig";
import { RealtimeBridge } from "../hooks/useRealtime";

export default function Layout() {
  const { user } = useAuth();
  const appConfig = useAppConfig();
  const navigate = useNavigate();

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
        <button
          onClick={() => navigate("/settings")}
          className="flex items-center gap-2 text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors"
          aria-label="ユーザー設定"
        >
          <span className="text-sm hidden sm:inline">{user?.name}</span>
          <span className="text-xl">👤</span>
        </button>
      </header>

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
