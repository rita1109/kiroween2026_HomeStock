import { NavLink } from "react-router-dom";
import { useAppConfig } from "../hooks/useAppConfig";

const tabs = [
  { to: "/", icon: "🏠", label: "ホーム" },
  { to: "/items", icon: "📦", label: "在庫" },
  { to: "/shopping", icon: "📝", label: "買い物", feature: "shoppingMemo" as const },
  { to: "/notifications", icon: "🔔", label: "通知" },
  { to: "/settings", icon: "⚙️", label: "設定" },
];

export default function BottomNav() {
  const { features } = useAppConfig();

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
