import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { getItems, deleteItem, type Item } from "../api/items";
import { getCategories, type Category } from "../api/categories";
import KiroLoading from "../components/KiroLoading";
import { useRealtimeRefresh } from "../hooks/useRealtime";
import { useLanguage, useT } from "../i18n";
import { useDataLabel } from "../i18n/data-label";

export default function Items() {
  const t = useT();
  const { lang } = useLanguage();
  const label = useDataLabel();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const categoryFilter = searchParams.get("category") || "";

  const [items, setItems] = useState<Item[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadData = async () => {
    try {
      const [itemData, catData] = await Promise.all([
        getItems(categoryFilter || undefined),
        getCategories(),
      ]);
      setItems(itemData);
      setCategories(catData);
    } catch {
      setError(t("データの読み込みに失敗しました"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setLoading(true);
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categoryFilter]);

  // 家族が在庫を追加・更新・削除したら最新の一覧を取り直す
  useRealtimeRefresh("item:", loadData);

  const handleDelete = async (id: string) => {
    if (!confirm(t("このアイテムを削除しますか？"))) return;
    try {
      await deleteItem(id);
      setItems((prev) => prev.filter((item) => item.id !== id));
    } catch {
      setError(t("削除に失敗しました"));
    }
  };

  const getDaysUntilExpiry = (expiryDate: string): number => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const expiry = new Date(expiryDate);
    const diffMs = expiry.getTime() - today.getTime();
    return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  };

  const getExpiryStyle = (expiryDate?: string | null) => {
    if (!expiryDate) return {};
    const days = getDaysUntilExpiry(expiryDate);
    if (days <= 0) return { color: "var(--color-danger)" };
    if (days <= 3) return { color: "var(--color-warning)" };
    return { color: "var(--color-text-secondary)" };
  };

  const getExpiryLabel = (expiryDate?: string | null) => {
    if (!expiryDate) return null;
    const days = getDaysUntilExpiry(expiryDate);
    if (days <= 0) return t("期限切れ");
    if (days === 1) return t("明日まで");
    if (days <= 3) return t("あと{days}日", { days });
    return new Date(expiryDate).toLocaleDateString(lang === "en" ? "en-US" : "ja-JP");
  };

  if (loading) {
    return <KiroLoading />;
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-[var(--color-text-primary)]">
        {t("在庫一覧")}
      </h1>

      {error && (
        <div className="p-3 rounded-xl bg-[var(--color-danger)]/10 border border-[var(--color-danger)]/30">
          <p className="text-sm text-[var(--color-danger)]">{error}</p>
        </div>
      )}

      {/* Category filter */}
      <div>
        <select
          value={categoryFilter}
          onChange={(e) => {
            if (e.target.value) {
              setSearchParams({ category: e.target.value });
            } else {
              setSearchParams({});
            }
          }}
          className="w-full px-4 py-2.5 rounded-xl border border-[var(--color-bg-secondary)] bg-[var(--color-bg-card)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
          aria-label={t("カテゴリで絞り込み")}
        >
          <option value="">{t("すべてのカテゴリ")}</option>
          {categories.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {cat.icon} {label(cat.name)}
            </option>
          ))}
        </select>
      </div>

      {/* Item list */}
      {items.length === 0 ? (
        <div
          className="rounded-xl p-8 text-center"
          style={{ backgroundColor: "var(--color-bg-card)" }}
        >
          <p className="text-[var(--color-text-secondary)]">
            {t("アイテムがありません")}
          </p>
          <button
            onClick={() => navigate("/items/new")}
            className="mt-3 text-sm text-[var(--color-accent)] hover:underline"
          >
            {t("アイテムを追加する →")}
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          {items.map((item) => (
            <div
              key={item.id}
              className="rounded-xl p-4 flex items-center justify-between transition-transform hover:scale-[1.01]"
              style={{ backgroundColor: "var(--color-bg-card)" }}
            >
              <button
                onClick={() => navigate(`/items/${item.id}/edit`)}
                className="flex items-center gap-3 flex-1 min-w-0 text-left"
              >
                <span className="text-2xl">
                  {item.category_icon || "📦"}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-[var(--color-text-primary)] truncate">
                    {item.name}
                  </p>
                  <div className="flex items-center gap-3 text-xs mt-1">
                    <span className="text-[var(--color-text-secondary)]">
                      {label(item.category_name)}
                    </span>
                    {item.expiry_date && (
                      <span style={getExpiryStyle(item.expiry_date)}>
                        {getExpiryLabel(item.expiry_date)}
                      </span>
                    )}
                  </div>
                </div>
              </button>
              <div className="flex items-center gap-3 shrink-0">
                <span
                  className={`text-lg font-bold ${
                    item.quantity <= 2
                      ? "text-[var(--color-warning)]"
                      : "text-[var(--color-text-primary)]"
                  }`}
                >
                  ×{item.quantity}
                </span>
                <button
                  onClick={() => handleDelete(item.id)}
                  className="p-2 rounded-lg text-[var(--color-danger)] hover:bg-[var(--color-danger)]/10 transition-colors"
                  aria-label={t("{name}を削除", { name: item.name })}
                >
                  🗑️
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* FAB */}
      <button
        onClick={() => navigate("/items/new")}
        className="fixed bottom-24 right-4 w-14 h-14 rounded-full text-white text-2xl shadow-lg flex items-center justify-center transition-transform hover:scale-110"
        style={{ backgroundColor: "var(--color-accent-fill)" }}
        aria-label={t("アイテムを追加")}
      >
        {t("＋")}
      </button>
    </div>
  );
}
