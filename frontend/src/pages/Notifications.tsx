import { useEffect, useState } from "react";
import {
  getNotifications,
  markAsRead,
  type Notification,
} from "../api/notifications";
import KiroLoading from "../components/KiroLoading";
import KiroCharacter from "../components/KiroCharacter";
import { useLanguage, useT } from "../i18n";

export default function Notifications() {
  const t = useT();
  const { lang } = useLanguage();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadNotifications = async () => {
    try {
      const data = await getNotifications();
      setNotifications(data);
    } catch {
      setError(t("通知の読み込みに失敗しました"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadNotifications();
  }, []);

  const handleMarkAsRead = async (id: string) => {
    try {
      await markAsRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
      );
    } catch {
      setError(t("操作に失敗しました"));
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      const unread = notifications.filter((n) => !n.is_read);
      await Promise.all(unread.map((n) => markAsRead(n.id)));
      setNotifications((prev) =>
        prev.map((n) => ({ ...n, is_read: true }))
      );
    } catch {
      setError(t("操作に失敗しました"));
    }
  };

  const getTypeIcon = (type: string) => {
    switch (type) {
      case "expiry":
        return "⚠️";
      case "low_stock":
        return "📦";
      case "reminder":
        return "🔔";
      case "approval":
      case "approval_result":
        return "📋";
      default:
        return "💬";
    }
  };

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffHours / 24);

    if (diffHours < 1) return t("たった今");
    if (diffHours < 24) return t("{count}時間前", { count: diffHours });
    if (diffDays < 7) return t("{count}日前", { count: diffDays });
    return date.toLocaleDateString(lang === "en" ? "en-US" : "ja-JP");
  };

  if (loading) {
    return <KiroLoading />;
  }

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-[var(--color-text-primary)]">
          {t("通知")}
        </h1>
        {unreadCount > 0 && (
          <button
            onClick={handleMarkAllAsRead}
            className="text-sm text-[var(--color-accent)] hover:underline"
          >
            {t("すべて既読にする")}
          </button>
        )}
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-[var(--color-danger)]/10 border border-[var(--color-danger)]/30">
          <p className="text-sm text-[var(--color-danger)]">{error}</p>
        </div>
      )}

      {notifications.length === 0 ? (
        <div
          className="rounded-xl p-8 text-center"
          style={{ backgroundColor: "var(--color-bg-card)" }}
        >
          <div className="flex justify-center mb-3">
            <KiroCharacter size={48} />
          </div>
          <p className="text-[var(--color-text-secondary)]">
            {t("通知はありません")}
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {notifications.map((notif) => (
            <button
              key={notif.id}
              onClick={() => !notif.is_read && handleMarkAsRead(notif.id)}
              className={`w-full text-left rounded-xl p-4 flex items-start gap-3 transition-colors ${
                notif.is_read ? "" : "font-medium"
              }`}
              style={{
                backgroundColor: "var(--color-bg-card)",
                borderLeft: notif.is_read
                  ? "3px solid transparent"
                  : "3px solid var(--color-accent)",
              }}
              aria-label={notif.is_read ? t("既読") : t("タップで既読にする")}
            >
              <span className="text-xl shrink-0 mt-0.5">
                {getTypeIcon(notif.type)}
              </span>
              <div className="flex-1 min-w-0">
                <p className="text-sm text-[var(--color-text-primary)]">
                  {notif.message}
                </p>
                <p className="text-xs text-[var(--color-text-secondary)] mt-1">
                  {formatDate(notif.created_at)}
                </p>
              </div>
              {!notif.is_read && (
                <span className="w-2 h-2 rounded-full bg-[var(--color-accent)] shrink-0 mt-2" />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
