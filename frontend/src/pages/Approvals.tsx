import { useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { createApproval, decideApproval, getApprovals, type Approval, type Approvals as ApprovalsData } from "../api/approvals";
import { ApiError } from "../api/client";
import KiroBubble from "../components/KiroBubble";
import KiroLoading from "../components/KiroLoading";
import { useToast } from "../components/Toast";
import { useKiroCostume } from "../hooks/useKiroCostume";
import { useRealtimeRefresh } from "../hooks/useRealtime";
import { generateIdempotencyKey } from "../lib/idempotency";
import { getLanguage, useT } from "../i18n";

type Tab = "request" | "pending" | "history";

const inputClass =
  "w-full px-4 py-2.5 rounded-xl border border-[var(--color-bg-secondary)] bg-[var(--color-bg-primary)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]";

const yen = (n: number) => `¥${n.toLocaleString("ja-JP")}`;
const dateText = (iso: string) => new Date(iso).toLocaleDateString(getLanguage() === "en" ? "en-US" : "ja-JP");

/** 状態のバッジ。色だけに頼らず、記号と文字も付ける */
function StatusBadge({ status }: { status: Approval["status"] }) {
  const t = useT();
  const map = {
    pending: { icon: "⏳", label: t("保留中"), color: "var(--color-warning)" },
    approved: { icon: "✅", label: t("承認済み"), color: "var(--color-success)" },
    rejected: { icon: "❌", label: t("却下"), color: "var(--color-danger)" },
  } as const;
  const s = map[status];
  return (
    <span className="text-xs font-bold px-2 py-1 rounded-full border shrink-0" style={{ color: s.color, borderColor: s.color }}>
      {s.icon} {s.label}
    </span>
  );
}

export default function Approvals() {
  const t = useT();
  const navigate = useNavigate();
  const { costume } = useKiroCostume();
  const { showToast } = useToast();
  const [params] = useSearchParams();
  const prefilled = params.has("item") || params.has("amount");

  const [data, setData] = useState<ApprovalsData | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab | null>(prefilled ? "request" : null);
  const [busy, setBusy] = useState(false);

  // 申請フォーム（登録画面からの提案で、品名と金額を引き継ぐ）
  const [itemName, setItemName] = useState(params.get("item") ?? "");
  const [amount, setAmount] = useState(params.get("amount") ?? "");
  const [reason, setReason] = useState("");
  const idempotencyKeyRef = useRef(generateIdempotencyKey());

  // 承認待ちのコメント（申請ごと）
  const [comments, setComments] = useState<Record<string, string>>({});
  const [openId, setOpenId] = useState<string | null>(null);

  const load = async () => {
    try {
      const next = await getApprovals();
      setData(next);
      // 最初の表示だけ、承認待ちがあれば、そのタブを開く
      setTab((current) => current ?? (next.pending_for_me > 0 ? "pending" : "request"));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("稟議の読み込みに失敗しました"));
    }
  };

  useEffect(() => {
    load();
  }, []);

  // 家族の申請・判断を、すぐ反映する
  useRealtimeRefresh("approval:", load);

  const run = async (action: () => Promise<ApprovalsData>, failure: string): Promise<boolean> => {
    if (busy) return false;
    setBusy(true);
    setError("");
    try {
      setData(await action());
      return true;
    } catch (err) {
      setError(err instanceof ApiError ? err.message : failure);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await run(
      () => createApproval({ item_name: itemName.trim(), amount: Number(amount), reason: reason.trim() }, idempotencyKeyRef.current),
      t("申請に失敗しました")
    );
    if (ok) {
      setItemName("");
      setAmount("");
      setReason("");
      idempotencyKeyRef.current = generateIdempotencyKey();
      showToast(t("申請しました。家族の承認を待ちます"));
      setTab("history");
    }
  };

  const handleDecide = async (approval: Approval, decision: "approve" | "reject") => {
    const ok = await run(() => decideApproval(approval.id, decision, comments[approval.id]?.trim()), t("操作に失敗しました"));
    if (ok) {
      showToast(decision === "approve" ? t("承認しました") : t("却下しました"));
      setComments((prev) => ({ ...prev, [approval.id]: "" }));
    }
  };

  if (!data && !error) return <KiroLoading costume={costume} />;

  const pending = data?.items.filter((a) => a.status === "pending" && a.requested_by !== data.me) ?? [];
  const tabs: { id: Tab; label: string }[] = [
    { id: "request", label: t("申請する") },
    { id: "pending", label: pending.length > 0 ? t("承認待ち（{count}）", { count: pending.length }) : t("承認待ち") },
    { id: "history", label: t("履歴") },
  ];

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-[var(--color-text-primary)]">📋 {t("稟議")}</h1>

      {error && (
        <div className="p-3 rounded-xl bg-[var(--color-danger)]/10 border border-[var(--color-danger)]/30" role="alert">
          <p className="text-sm text-[var(--color-danger)]">{error}</p>
        </div>
      )}

      {data?.kiro_message && <KiroBubble message={data.kiro_message} costume={costume} />}

      {data && data.other_members === 0 && (
        <div className="p-3 rounded-xl border border-[var(--color-warning)]/50" style={{ backgroundColor: "var(--color-bg-card)" }}>
          <p className="text-sm text-[var(--color-warning)]">
            {t("承認できる家族がいません。申請は保留のまま残ります。先に、家族を招待してください。")}
          </p>
          <button onClick={() => navigate("/family")} className="mt-2 text-sm font-bold text-[var(--color-accent)] hover:underline">
            {t("家族を招待する →")}
          </button>
        </div>
      )}

      {/* タブ */}
      <div role="tablist" className="grid grid-cols-3 gap-2">
        {tabs.map((tabItem) => (
          <button
            key={tabItem.id}
            role="tab"
            aria-selected={tab === tabItem.id}
            onClick={() => setTab(tabItem.id)}
            className="py-2.5 rounded-xl text-sm font-bold border transition-colors"
            style={{
              backgroundColor: tab === tabItem.id ? "var(--color-accent-fill)" : "transparent",
              color: tab === tabItem.id ? "#fff" : "var(--color-text-primary)",
              borderColor: "var(--color-accent)",
            }}
          >
            {tabItem.label}
          </button>
        ))}
      </div>

      {/* 申請する */}
      {tab === "request" && (
        <form onSubmit={handleSubmit} className="rounded-xl p-4 space-y-3" style={{ backgroundColor: "var(--color-bg-card)" }}>
          <div>
            <label htmlFor="ap-item" className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1">
              {t("品名")}
            </label>
            <input id="ap-item" className={inputClass} value={itemName} onChange={(e) => setItemName(e.target.value)} maxLength={100} required placeholder={t("例: ドラム式洗濯機")} />
          </div>
          <div>
            <label htmlFor="ap-amount" className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1">
              {t("予定金額（円）")}
            </label>
            <input id="ap-amount" className={inputClass} type="number" min={1} step={1} value={amount} onChange={(e) => setAmount(e.target.value)} required placeholder="150000" />
          </div>
          <div>
            <label htmlFor="ap-reason" className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1">
              {t("購入の理由")}
            </label>
            <textarea id="ap-reason" className={`${inputClass} min-h-24`} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} required placeholder={t("なぜ必要か、いつまでに必要かなど")} />
          </div>
          <button
            type="submit"
            disabled={busy || !itemName.trim() || !amount || !reason.trim()}
            className="w-full py-3 rounded-xl font-bold text-white disabled:opacity-50"
            style={{ backgroundColor: "var(--color-accent-fill)" }}
          >
            {t("申請する")}
          </button>
        </form>
      )}

      {/* 承認待ち */}
      {tab === "pending" && (
        <div className="space-y-3">
          {pending.length === 0 && (
            <p className="rounded-xl p-6 text-center text-sm text-[var(--color-text-secondary)]" style={{ backgroundColor: "var(--color-bg-card)" }}>
              {t("承認待ちの申請はありません")}
            </p>
          )}
          {pending.map((a) => (
            <article key={a.id} className="rounded-xl p-4 space-y-3" style={{ backgroundColor: "var(--color-bg-card)" }}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-bold text-[var(--color-text-primary)] break-words">{a.item_name}</h2>
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    {t("{name}さん ・ {date}", { name: a.requested_by_name, date: dateText(a.created_at) })}
                  </p>
                </div>
                <p className="text-lg font-bold text-[var(--color-text-primary)] shrink-0">{yen(a.amount)}</p>
              </div>
              <p className="text-sm text-[var(--color-text-primary)] whitespace-pre-wrap break-words">{a.reason}</p>
              <label className="sr-only" htmlFor={`comment-${a.id}`}>
                {t("コメント（任意）")}
              </label>
              <input
                id={`comment-${a.id}`}
                className={inputClass}
                placeholder={t("コメント（任意）")}
                maxLength={500}
                value={comments[a.id] ?? ""}
                onChange={(e) => setComments((prev) => ({ ...prev, [a.id]: e.target.value }))}
              />
              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => handleDecide(a, "reject")}
                  disabled={busy}
                  className="py-2.5 rounded-xl font-bold border disabled:opacity-50"
                  style={{ color: "var(--color-danger)", borderColor: "var(--color-danger)" }}
                >
                  {t("却下")}
                </button>
                <button
                  onClick={() => handleDecide(a, "approve")}
                  disabled={busy}
                  className="py-2.5 rounded-xl font-bold text-white disabled:opacity-50"
                  style={{ backgroundColor: "var(--color-success-fill)" }}
                >
                  {t("承認")}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* 履歴 */}
      {tab === "history" && (
        <ul className="space-y-2">
          {data?.items.length === 0 && (
            <li className="rounded-xl p-6 text-center text-sm text-[var(--color-text-secondary)]" style={{ backgroundColor: "var(--color-bg-card)" }}>
              {t("申請はまだありません")}
            </li>
          )}
          {data?.items.map((a) => {
            const open = openId === a.id;
            return (
              <li key={a.id} className="rounded-xl" style={{ backgroundColor: "var(--color-bg-card)" }}>
                <button
                  onClick={() => setOpenId(open ? null : a.id)}
                  aria-expanded={open}
                  className="w-full text-left p-4 flex items-start justify-between gap-3"
                >
                  <span className="min-w-0">
                    <span className="block font-medium text-[var(--color-text-primary)] break-words">{a.item_name}</span>
                    <span className="block text-xs text-[var(--color-text-secondary)]">
                      {t("{who} ・ {date} ・ {amount}", {
                        who: a.requested_by === data.me ? t("自分") : t("{name}さん", { name: a.requested_by_name }),
                        date: dateText(a.created_at),
                        amount: yen(a.amount),
                      })}
                    </span>
                  </span>
                  <StatusBadge status={a.status} />
                </button>
                {open && (
                  <div className="px-4 pb-4 space-y-2 text-sm border-t border-[var(--color-bg-secondary)] pt-3">
                    <p>
                      <span className="text-[var(--color-text-secondary)]">{t("理由: ")}</span>
                      <span className="text-[var(--color-text-primary)] whitespace-pre-wrap break-words">{a.reason}</span>
                    </p>
                    {a.status !== "pending" && (
                      <p>
                        <span className="text-[var(--color-text-secondary)]">
                          {t("{name}さん（{date}）:", { name: a.reviewed_by_name ?? t("家族"), date: a.reviewed_at ? dateText(a.reviewed_at) : "" })}{" "}
                        </span>
                        <span className="text-[var(--color-text-primary)] whitespace-pre-wrap break-words">{a.review_comment ?? t("コメントなし")}</span>
                      </p>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
