import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import KiroBubble from "../components/KiroBubble";
import KiroLoading from "../components/KiroLoading";
import { getKiroMessage, type KiroMessage } from "../api/kiro";
import { getCategories, type Category } from "../api/categories";
import { getNotifications, type Notification } from "../api/notifications";
import { useKiroCostume } from "../hooks/useKiroCostume";
import { getShoppingItems } from "../api/shopping";
import { formatYen, getExpenseSummary, type ExpenseSummary } from "../api/expenses";
import { getDealSites } from "../api/deals";
import { getApprovals } from "../api/approvals";
import {
  getChecklist,
  getSufficiency,
  levelColor,
  percent,
  type Checklist,
  type Sufficiency,
} from "../api/disaster";
import { useAppConfig } from "../hooks/useAppConfig";
import { useAuth } from "../hooks/useAuth";
import { useT } from "../i18n";
import { useDataLabel } from "../i18n/data-label";

export default function Dashboard() {
  const t = useT();
  const label = useDataLabel();
  const navigate = useNavigate();
  const { costume } = useKiroCostume();
  const { features } = useAppConfig();
  const { user } = useAuth();
  // 登録直後は世帯がなく、在庫系のAPIは使えないため、先に世帯の作成・参加へ誘導する
  const noHousehold = !!user && !user.household_id;
  const [kiroMessage, setKiroMessage] = useState<KiroMessage | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [shoppingCount, setShoppingCount] = useState(0);
  // 機能フラグが有効なアプリだけ取得する（世帯がないうちは取得しない）
  const [sufficiency, setSufficiency] = useState<Sufficiency | null>(null);
  const [checklist, setChecklist] = useState<Checklist | null>(null);
  const [expenses, setExpenses] = useState<ExpenseSummary | null>(null);
  const [dealCount, setDealCount] = useState<number | null>(null);
  // 自分が承認できる、保留中の稟議の件数（features.purchaseApproval が有効なアプリだけ）
  const [approvalCount, setApprovalCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function load() {
      try {
        const [msg, cats, notifs, shopItems, suff, check, expense, deals, approvals] = await Promise.all([
          getKiroMessage().catch(() => null),
          getCategories().catch(() => []),
          getNotifications().catch(() => []),
          getShoppingItems().catch(() => []),
          features.personCalculation && !noHousehold ? getSufficiency().catch(() => null) : null,
          features.checklist && !noHousehold ? getChecklist().catch(() => null) : null,
          features.costTracking && !noHousehold ? getExpenseSummary().catch(() => null) : null,
          features.dealLinks && !noHousehold ? getDealSites().catch(() => null) : null,
          features.purchaseApproval && !noHousehold ? getApprovals().catch(() => null) : null,
        ]);
        setKiroMessage(msg);
        setCategories(cats);
        setNotifications(notifs);
        setShoppingCount(shopItems.filter((s: { status: string }) => s.status === "open").length);
        setSufficiency(suff);
        setChecklist(check);
        setExpenses(expense);
        setDealCount(deals ? deals.items.length : null);
        setApprovalCount(approvals ? approvals.pending_for_me : null);
      } catch {
        setError(t("データの読み込みに失敗しました"));
      } finally {
        setLoading(false);
      }
    }
    load();
    // 機能フラグ・世帯の有無が分かってから取り直す
  }, [features.personCalculation, features.checklist, features.costTracking, features.dealLinks, features.purchaseApproval, noHousehold]);

  const unreadNotifications = notifications.filter((n) => !n.is_read);
  const expiryCount = unreadNotifications.filter(
    (n) => n.type === "expiry"
  ).length;
  const lowStockCount = unreadNotifications.filter(
    (n) => n.type === "low_stock"
  ).length;

  if (loading) {
    return <KiroLoading costume={costume} />;
  }

  if (error) {
    return (
      <div className="text-center py-12">
        <p className="text-[var(--color-danger)]">{error}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 世帯未所属ユーザーへの案内 */}
      {noHousehold && (
        <div className="space-y-3">
          <KiroBubble
            message={t("ようこそ！まずは世帯を作るか、家族から届いた招待コードで参加しよう")}
            costume={costume}
          />
          <button
            onClick={() => navigate("/family")}
            className="w-full py-3 rounded-xl font-bold text-white transition-colors"
            style={{ backgroundColor: "var(--color-accent-fill)" }}
          >
            {t("世帯を作る / 参加する →")}
          </button>
        </div>
      )}

      {/* Kiro bubble */}
      {kiroMessage && (
        <KiroBubble
          message={kiroMessage.message}
          costume={costume}
          type={kiroMessage.type}
          items={kiroMessage.items}
        />
      )}

      {/* Notification summary */}
      {(expiryCount > 0 || lowStockCount > 0) && (
        <section>
          <h2 className="text-sm font-bold text-[var(--color-text-secondary)] mb-3">
            {t("⚠️ おしらせ")}
          </h2>
          <div className="grid grid-cols-2 gap-3 dashboard-cards [&>*:last-child:nth-child(odd)]:col-span-2">
            {expiryCount > 0 && (
              <button
                onClick={() => navigate("/notifications")}
                className="rounded-xl p-4 text-left transition-transform hover:scale-[1.02]"
                style={{ backgroundColor: "var(--color-bg-card)" }}
              >
                <span className="text-2xl block mb-1">⏰</span>
                <p className="text-sm text-[var(--color-warning)] font-bold">
                  {t("期限切れ近い")}
                </p>
                <p className="text-2xl font-bold text-[var(--color-text-primary)]">
                  {t("{count}件", { count: expiryCount })}
                </p>
              </button>
            )}
            {lowStockCount > 0 && (
              <button
                onClick={() => navigate("/notifications")}
                className="rounded-xl p-4 text-left transition-transform hover:scale-[1.02]"
                style={{ backgroundColor: "var(--color-bg-card)" }}
              >
                <span className="text-2xl block mb-1">📦</span>
                <p className="text-sm text-[var(--color-accent)] font-bold">
                  {t("在庫少ない")}
                </p>
                <p className="text-2xl font-bold text-[var(--color-text-primary)]">
                  {t("{count}件", { count: lowStockCount })}
                </p>
              </button>
            )}
          </div>
        </section>
      )}

      {/* 機能ごとのカード（config-driven）を、1 つのグリッドに並べる。 */}
      {/* features.dealLinks / costTracking / personCalculation / checklist / shoppingMemo のうち、有効なものだけが出る。 */}
      {/* 別々のグリッドにすると、カードが奇数枚のところで、半分空いた段ができてしまう。 */}
      <section>
          {/* 枚数が奇数のとき、最後の 1 枚は横幅いっぱいに広げる（半分空いた段を作らない） */}
          <div className="grid grid-cols-2 gap-3 dashboard-cards [&>*:last-child:nth-child(odd)]:col-span-2">
            {approvalCount !== null && (
              <button
                onClick={() => navigate("/approvals")}
                className="rounded-xl p-4 text-left transition-transform hover:scale-[1.02]"
                style={{ backgroundColor: "var(--color-bg-card)" }}
              >
                <span className="text-2xl block mb-1">📋</span>
                <p className="text-sm text-[var(--color-text-secondary)]">{t("稟議")}</p>
                <p
                  className="text-xl font-bold"
                  style={{ color: approvalCount > 0 ? "var(--color-warning)" : "var(--color-text-primary)" }}
                >
                  {approvalCount > 0 ? t("承認待ち {count}件", { count: approvalCount }) : t("なし")}
                </p>
              </button>
            )}
            {dealCount !== null && (
              <button
                onClick={() => navigate("/deals")}
                className="rounded-xl p-4 text-left transition-transform hover:scale-[1.02]"
                style={{ backgroundColor: "var(--color-bg-card)" }}
              >
                <span className="text-2xl block mb-1">🏷️</span>
                <p className="text-sm text-[var(--color-text-secondary)]">{t("お得情報")}</p>
                <p className="text-xl font-bold text-[var(--color-text-primary)]">
                  {dealCount}
                  <span className="text-sm font-normal text-[var(--color-text-secondary)] ml-1">{t("サイト")}</span>
                </p>
              </button>
            )}
            {expenses && (
            <button
              onClick={() => navigate("/expenses")}
              className="rounded-xl p-4 text-left transition-transform hover:scale-[1.02]"
              style={{ backgroundColor: "var(--color-bg-card)" }}
            >
              <span className="text-2xl block mb-1">💰</span>
              <p className="text-sm text-[var(--color-text-secondary)]">{t("今月の出費")}</p>
              <p className="text-xl font-bold text-[var(--color-text-primary)]">{formatYen(expenses.total)}</p>
              {expenses.previous.total > 0 && expenses.change.amount !== 0 && (
                <p
                  className="text-xs"
                  style={{ color: expenses.change.amount > 0 ? "var(--color-warning)" : "var(--color-success)" }}
                >
                  {expenses.change.amount > 0 ? "↑" : "↓"} {t("前月比")} {expenses.change.amount > 0 ? "+" : "−"}
                  {formatYen(Math.abs(expenses.change.amount))}
                </p>
              )}
            </button>
            )}
            {sufficiency && (
              <button
                onClick={() => navigate("/disaster/sufficiency")}
                className="rounded-xl p-4 text-left transition-transform hover:scale-[1.02]"
                style={{ backgroundColor: "var(--color-bg-card)" }}
              >
                <span className="text-2xl block mb-1">📊</span>
                <p className="text-sm text-[var(--color-text-secondary)]">{t("備蓄の充足率")}</p>
                {sufficiency.overall ? (
                  <>
                    <p className="text-xl font-bold" style={{ color: levelColor(sufficiency.overall.ratio) }}>
                      {percent(sufficiency.overall.ratio)}%
                    </p>
                    <p className="text-xs text-[var(--color-text-secondary)]">
                      {t("{days}日分", { days: Math.round(sufficiency.overall.days_covered * 10) / 10 })}
                    </p>
                  </>
                ) : (
                  <p className="text-sm text-[var(--color-text-secondary)]">{t("未計算")}</p>
                )}
              </button>
            )}
            {checklist && (
              <button
                onClick={() => navigate("/disaster/checklist")}
                className="rounded-xl p-4 text-left transition-transform hover:scale-[1.02]"
                style={{ backgroundColor: "var(--color-bg-card)" }}
              >
                <span className="text-2xl block mb-1">🎒</span>
                <p className="text-sm text-[var(--color-text-secondary)]">{t("避難袋")}</p>
                <p className="text-xl font-bold text-[var(--color-text-primary)]">
                  {checklist.checked}/{checklist.total}
                </p>
                <p className="text-xs text-[var(--color-text-secondary)]">{percent(checklist.rate)}%</p>
              </button>
            )}
            {features.shoppingMemo !== false && (
          <button
            onClick={() => navigate("/shopping")}
            className="rounded-xl p-4 text-left transition-transform hover:scale-[1.02]"
            style={{ backgroundColor: "var(--color-bg-card)" }}
          >
            <span className="text-2xl block mb-1">📝</span>
            <p className="text-sm text-[var(--color-text-secondary)]">{t("買い物メモ")}</p>
            <p className="text-xl font-bold text-[var(--color-text-primary)]">
              {shoppingCount}<span className="text-sm font-normal text-[var(--color-text-secondary)] ml-1">{t("件")}</span>
            </p>
          </button>
            )}
          </div>
        </section>

      {/* Category overview */}
      <section>
        <h2 className="text-sm font-bold text-[var(--color-text-secondary)] mb-3">
          {t("📦 カテゴリ概要")}
        </h2>
        {categories.length === 0 ? (
          <div
            className="rounded-xl p-6 text-center"
            style={{ backgroundColor: "var(--color-bg-card)" }}
          >
            <p className="text-[var(--color-text-secondary)]">
              {t("カテゴリがありません")}
            </p>
            <button
              onClick={() => navigate("/categories")}
              className="mt-3 text-sm text-[var(--color-accent)] hover:underline"
            >
              {t("カテゴリを追加する →")}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {categories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => navigate(`/items?category=${cat.id}`)}
                className="rounded-xl p-4 text-left transition-transform hover:scale-[1.02]"
                style={{ backgroundColor: "var(--color-bg-card)" }}
              >
                <span className="text-3xl block mb-2">{cat.icon}</span>
                <p className="text-sm text-[var(--color-text-secondary)]">
                  {label(cat.name)}
                </p>
                <p className="text-xl font-bold text-[var(--color-text-primary)]">
                  {cat.item_count ?? 0}
                  <span className="text-sm font-normal text-[var(--color-text-secondary)] ml-1">
                    {t("個")}
                  </span>
                </p>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
