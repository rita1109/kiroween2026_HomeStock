import { useEffect, useState } from "react";
import {
  formatYen,
  getExpenseSummary,
  getExpensesByCategory,
  periodLabel,
  shiftPeriod,
  thisMonth,
  type ExpenseByCategory,
  type ExpenseSummary,
} from "../api/expenses";
import { ApiError } from "../api/client";
import KiroBubble from "../components/KiroBubble";
import KiroLoading from "../components/KiroLoading";
import { useKiroCostume } from "../hooks/useKiroCostume";
import { useRealtimeRefresh } from "../hooks/useRealtime";
import { useT } from "../i18n";
import { useDataLabel } from "../i18n/data-label";

/** 前月比の表示。増えたら ↑（警告色）、減ったら ↓（成功色）。前月が 0 円のときは比べない */
function ChangeLine({ summary }: { summary: ExpenseSummary }) {
  const t = useT();
  const { change, previous } = summary;
  if (previous.total === 0 || change.rate === null) {
    return <p className="text-sm text-[var(--color-text-secondary)] mt-2">{t("前月のデータなし")}</p>;
  }
  if (change.amount === 0) {
    return <p className="text-sm text-[var(--color-text-secondary)] mt-2">{t("前月と同じ（{amount}）", { amount: formatYen(previous.total) })}</p>;
  }
  const up = change.amount > 0;
  return (
    <p className="text-sm mt-2" style={{ color: up ? "var(--color-warning)" : "var(--color-success)" }}>
      <span aria-hidden="true">{up ? "↑" : "↓"}</span> {t("前月比")} {up ? "+" : "−"}
      {formatYen(Math.abs(change.amount))}
      {t("（{sign}{rate}%）", { sign: up ? "+" : "−", rate: Math.round(Math.abs(change.rate) * 1000) / 10 })}
      <span className="sr-only">{up ? t("増えました") : t("減りました")}</span>
    </p>
  );
}

export default function Expenses() {
  const t = useT();
  const label = useDataLabel();
  const { costume } = useKiroCostume();
  const [period, setPeriod] = useState(thisMonth());
  const [summary, setSummary] = useState<ExpenseSummary | null>(null);
  const [byCategory, setByCategory] = useState<ExpenseByCategory | null>(null);
  const [error, setError] = useState("");
  const current = thisMonth();

  const load = async (target: string) => {
    try {
      const [s, c] = await Promise.all([getExpenseSummary(target), getExpensesByCategory(target)]);
      setSummary(s);
      setByCategory(c);
      setError("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("出費の読み込みに失敗しました"));
    }
  };

  useEffect(() => {
    setSummary(null);
    load(period);
  }, [period]);

  // 家族が在庫を登録したら取り直す
  useRealtimeRefresh("item:", () => load(period));

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-[var(--color-text-primary)]">💰 {t("出費サマリー")}</h1>

      {/* 月の切り替え */}
      <div className="flex items-center justify-between rounded-xl p-2" style={{ backgroundColor: "var(--color-bg-card)" }}>
        <button
          onClick={() => setPeriod(shiftPeriod(period, -1))}
          className="px-4 py-2 rounded-lg text-[var(--color-text-primary)] hover:bg-[var(--color-bg-secondary)]"
          aria-label={t("前の月へ")}
        >
          ◀
        </button>
        <p className="font-bold text-[var(--color-text-primary)]">{periodLabel(period)}</p>
        <button
          onClick={() => setPeriod(shiftPeriod(period, 1))}
          disabled={period >= current}
          className="px-4 py-2 rounded-lg text-[var(--color-text-primary)] hover:bg-[var(--color-bg-secondary)] disabled:opacity-30"
          aria-label={t("次の月へ")}
        >
          ▶
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-[var(--color-danger)]/10 border border-[var(--color-danger)]/30">
          <p className="text-sm text-[var(--color-danger)]">{error}</p>
        </div>
      )}

      {!summary && !error && <KiroLoading costume={costume} />}

      {summary && byCategory && (
        <>
          {summary.kiro_message && <KiroBubble message={summary.kiro_message} costume={costume} />}

          {/* 合計と前月比 */}
          <section className="rounded-xl p-5 text-center" style={{ backgroundColor: "var(--color-bg-card)" }}>
            <p className="text-sm text-[var(--color-text-secondary)]">{t("{period}の出費", { period: periodLabel(summary.period) })}</p>
            <p className="text-4xl font-bold text-[var(--color-text-primary)] mt-1">{formatYen(summary.total)}</p>
            <p className="text-xs text-[var(--color-text-secondary)] mt-1">{t("{count}件", { count: summary.count })}</p>
            {summary.count > 0 && <ChangeLine summary={summary} />}
          </section>

          {summary.count > 0 && (
            <>
              {/* カテゴリ別（外部ライブラリを使わず、CSS で描く） */}
              <section className="rounded-xl p-4 space-y-3" style={{ backgroundColor: "var(--color-bg-card)" }}>
                <h2 className="text-sm font-bold text-[var(--color-text-secondary)]">{t("カテゴリ別")}</h2>
                {byCategory.categories.map((c) => (
                  <div key={c.name}>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-[var(--color-text-primary)]">{label(c.name)}</span>
                      <span className="text-[var(--color-text-secondary)]">
                        {formatYen(c.amount)}
                        {t("（{percent}%）", { percent: Math.round(c.ratio * 100) })}
                      </span>
                    </div>
                    <div
                      className="h-2 rounded-full mt-1 overflow-hidden"
                      style={{ backgroundColor: "var(--color-bg-secondary)" }}
                      role="progressbar"
                      aria-valuenow={Math.round(c.ratio * 100)}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={t("{name}の割合", { name: label(c.name) })}
                    >
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${Math.round(c.ratio * 100)}%`, backgroundColor: "var(--color-accent-fill)" }}
                      />
                    </div>
                  </div>
                ))}
              </section>

              {/* 高額な買い物 */}
              <section className="rounded-xl overflow-hidden" style={{ backgroundColor: "var(--color-bg-card)" }}>
                <h2 className="text-sm font-bold text-[var(--color-text-secondary)] px-4 pt-4 pb-2">{t("高額な買い物 上位{count}件", { count: summary.top.length })}</h2>
                <ol>
                  {summary.top.map((top, i) => (
                    <li
                      key={`${top.name}-${top.date}-${i}`}
                      className="flex items-center justify-between px-4 py-3 border-t border-[var(--color-bg-secondary)]"
                    >
                      <div className="min-w-0">
                        <p className="text-sm text-[var(--color-text-primary)] truncate">
                          {i + 1}. {top.name}
                          {top.quantity > 1 && <span className="text-[var(--color-text-secondary)]"> ×{top.quantity}</span>}
                        </p>
                        <p className="text-xs text-[var(--color-text-secondary)]">
                          {top.date}
                          {top.category ? t(" ・ {category}", { category: label(top.category) }) : ""}
                        </p>
                      </div>
                      <p className="font-bold text-[var(--color-text-primary)] shrink-0 ml-3">{formatYen(top.price)}</p>
                    </li>
                  ))}
                </ol>
              </section>
            </>
          )}
        </>
      )}
    </div>
  );
}
