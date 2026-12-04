import { useState } from "react";
import KiroCharacter, { type Costume } from "./KiroCharacter";
import type { KiroAlertItem } from "../api/kiro";
import { useT } from "../i18n";

interface KiroBubbleProps {
  message: string;
  costume?: Costume;
  type?: string;
  items?: KiroAlertItem[];
}

const VISIBLE_COUNT = 3;

export default function KiroBubble({
  message,
  costume = "halloween",
  type,
  items,
}: KiroBubbleProps) {
  const t = useT();
  const [visible, setVisible] = useState(true);
  const [expanded, setExpanded] = useState(false);

  if (!visible) return null;

  const hasItems = items && items.length > 0;
  const isAlert = type === "expiry_warning" || type === "low_stock_warning";
  const visibleItems = expanded ? items : items?.slice(0, VISIBLE_COUNT);
  const hiddenCount = (items?.length ?? 0) - VISIBLE_COUNT;

  return (
    <div className="animate-fade-in space-y-2">
      {/* メインの吹き出し */}
      <div
        className="rounded-2xl p-4 shadow-lg relative flex items-end gap-3"
        style={{ backgroundColor: "var(--color-bg-card)" }}
      >
        <button
          className="absolute top-1 right-2 text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] text-sm"
          onClick={() => setVisible(false)}
          aria-label={t("閉じる")}
        >
          ✕
        </button>

        <p className="text-sm text-[var(--color-text-primary)] pr-6 flex-1">
          {message}
        </p>

        <KiroCharacter costume={costume} size={52} animate />
      </div>

      {/* アラート対象のアイテムリスト */}
      {isAlert && hasItems && (
        <div
          className="rounded-xl overflow-hidden"
          style={{ backgroundColor: "var(--color-bg-card)" }}
        >
          <ul>
            {visibleItems?.map((item, i) => (
              <li
                key={`${item.name}-${i}`}
                className="flex items-center justify-between px-4 py-3 border-b border-[var(--color-bg-secondary)] last:border-b-0"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-sm shrink-0">
                    {type === "expiry_warning" ? "⏰" : "📦"}
                  </span>
                  <span className="text-sm text-[var(--color-text-primary)] truncate">
                    {item.name}
                  </span>
                </div>
                <span
                  className="text-xs font-bold shrink-0 ml-2"
                  style={{
                    color:
                      type === "expiry_warning"
                        ? "var(--color-warning)"
                        : "var(--color-accent)",
                  }}
                >
                  {type === "expiry_warning"
                    ? item.days_left === 0
                      ? t("今日まで")
                      : t("あと{days}日", { days: item.days_left ?? 0 })
                    : t("残り{count}個", { count: item.quantity ?? 0 })}
                </span>
              </li>
            ))}
          </ul>

          {/* 「詳細をみる」/ 折りたたみ */}
          {hiddenCount > 0 && (
            <button
              onClick={() => setExpanded(!expanded)}
              className="w-full px-4 py-2.5 text-xs font-bold text-center transition-colors hover:bg-[var(--color-bg-secondary)]"
              style={{ color: "var(--color-accent)" }}
            >
              {expanded
                ? t("閉じる")
                : t("他 {count}件を表示する", { count: hiddenCount })}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
