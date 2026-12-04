import { NavLink } from "react-router-dom";
import { useAppConfig } from "../hooks/useAppConfig";
import { useT } from "../i18n";

export default function BottomNav() {
  const { features } = useAppConfig();
  const t = useT();

  const tabs = [
    { to: "/", icon: "🏠", label: t("ホーム") },
    { to: "/items", icon: "📦", label: t("在庫") },
    { to: "/shopping", icon: "📝", label: t("買い物"), feature: "shoppingMemo" as const },
    { to: "/notifications", icon: "🔔", label: t("通知") },
    { to: "/settings", icon: "⚙️", label: t("設定") },
  ];

  // config の features で無効なタブは出さない
  const visibleTabs = tabs.filter(
    (tab) => !tab.feature || features[tab.feature] !== false
  );

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 flex items-center justify-around border-t border-[var(--color-bg-secondary)]"
      style={{ backgroundColor: "var(--color-bg-card)" }}
    >
      {visibleTabs.map((tab) => (
        <NavLink
          key={tab.to}
          to={tab.to}
          end={tab.to === "/"}
          className={({ isActive }) =>
            `flex flex-col items-center py-2 px-4 text-xs transition-colors ${
              isActive
                ? "text-[var(--color-accent)]"
                : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
            }`
          }
        >
          <span className="text-xl mb-0.5">{tab.icon}</span>
          <span>{tab.label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
