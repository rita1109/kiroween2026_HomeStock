import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  addChecklistItem,
  deleteChecklistItem,
  getChecklist,
  percent,
  setChecklistItemChecked,
  type Checklist as ChecklistData,
  type ChecklistItem,
} from "../api/disaster";
import { ApiError } from "../api/client";
import KiroBubble from "../components/KiroBubble";
import KiroLoading from "../components/KiroLoading";
import { useToast } from "../components/Toast";
import { useKiroCostume } from "../hooks/useKiroCostume";
import { useRealtimeRefresh } from "../hooks/useRealtime";
import { generateIdempotencyKey } from "../lib/idempotency";
import { useT } from "../i18n";
import { useDataLabel } from "../i18n/data-label";

const NAME_MAX = 100;

export default function Checklist() {
  const t = useT();
  const label = useDataLabel();
  const { costume } = useKiroCostume();
  const { showToast } = useToast();
  const [data, setData] = useState<ChecklistData | null>(null);
  const [error, setError] = useState("");
  const [newName, setNewName] = useState("");
  const [busy, setBusy] = useState(false);
  // 追加操作ごとに 1 つ。通信が不安定で再送しても、二重に追加されない
  const idempotencyKeyRef = useRef(generateIdempotencyKey());

  const load = async () => {
    try {
      setData(await getChecklist());
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("チェックリストの読み込みに失敗しました"));
    }
  };

  useEffect(() => {
    load();
  }, []);

  useRealtimeRefresh("disaster:checklist", load);

  const run = async (action: () => Promise<ChecklistData>, failureMessage: string): Promise<boolean> => {
    if (busy) return false;
    setBusy(true);
    setError("");
    try {
      setData(await action());
      return true;
    } catch (err) {
      setError(err instanceof ApiError ? err.message : failureMessage);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    const ok = await run(() => addChecklistItem(name, idempotencyKeyRef.current), t("追加に失敗しました"));
    if (ok) {
      setNewName("");
      idempotencyKeyRef.current = generateIdempotencyKey();
      showToast(t("追加しました"));
    }
  };

  const handleToggle = (item: ChecklistItem) =>
    run(() => setChecklistItemChecked(item.id, !item.is_checked), t("更新に失敗しました"));

  const handleDelete = async (item: ChecklistItem) => {
    if (!confirm(t("「{name}」を削除しますか？", { name: label(item.name) }))) return;
    const ok = await run(() => deleteChecklistItem(item.id), t("削除に失敗しました"));
    if (ok) showToast(t("削除しました"));
  };

  if (!data && !error) return <KiroLoading costume={costume} />;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-[var(--color-text-primary)]">🎒 {t("避難袋チェックリスト")}</h1>

      {error && (
        <div className="p-3 rounded-xl bg-[var(--color-danger)]/10 border border-[var(--color-danger)]/30">
          <p className="text-sm text-[var(--color-danger)]">{error}</p>
        </div>
      )}

      {data?.kiro_message && <KiroBubble message={data.kiro_message} costume={costume} />}

      {data && (
        <>
          {/* 達成率 */}
          <section className="rounded-xl p-4" style={{ backgroundColor: "var(--color-bg-card)" }}>
            <p className="text-center text-2xl font-bold text-[var(--color-text-primary)]">
              {t("{checked}/{total}（{percent}%）", { checked: data.checked, total: data.total, percent: percent(data.rate) })}
            </p>
            <div
              className="h-2 rounded-full mt-3 overflow-hidden"
              style={{ backgroundColor: "var(--color-bg-secondary)" }}
              role="progressbar"
              aria-valuenow={percent(data.rate)}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={t("避難袋の準備の達成率")}
            >
              <div
                className="h-full rounded-full"
                style={{ width: `${percent(data.rate)}%`, backgroundColor: "var(--color-success)" }}
              />
            </div>
          </section>

          {/* 追加 */}
          <form
            onSubmit={handleAdd}
            className="rounded-xl p-4 flex gap-2"
            style={{ backgroundColor: "var(--color-bg-card)" }}
          >
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={t("持ち物を追加")}
              maxLength={NAME_MAX}
              className="flex-1 px-4 py-2 rounded-xl border border-[var(--color-bg-secondary)] bg-[var(--color-bg-primary)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
              aria-label={t("持ち物の名前")}
            />
            <button
              type="submit"
              disabled={busy || !newName.trim()}
              className="px-4 py-2 rounded-xl text-sm font-bold text-white transition-colors disabled:opacity-50"
              style={{ backgroundColor: "var(--color-accent-fill)" }}
            >
              {t("追加")}
            </button>
          </form>

          {/* 一覧 */}
          <ul className="space-y-2">
            {data.items.map((item) => (
              <li
                key={item.id}
                className="rounded-xl p-4 flex items-center gap-3"
                style={{ backgroundColor: "var(--color-bg-card)", opacity: item.is_checked ? 0.7 : 1 }}
              >
                <button
                  onClick={() => handleToggle(item)}
                  disabled={busy}
                  role="checkbox"
                  aria-checked={item.is_checked}
                  aria-label={item.is_checked ? t("{name}のチェックを外す", { name: label(item.name) }) : t("{name}をチェックする", { name: label(item.name) })}
                  className="w-6 h-6 rounded-md border-2 flex items-center justify-center shrink-0 transition-colors"
                  style={{
                    borderColor: "var(--color-accent)",
                    backgroundColor: item.is_checked ? "var(--color-accent-fill)" : "transparent",
                  }}
                >
                  {item.is_checked && <span className="text-white text-xs">✓</span>}
                </button>
                <p
                  className={`flex-1 min-w-0 truncate font-medium text-[var(--color-text-primary)] ${
                    item.is_checked ? "line-through" : ""
                  }`}
                >
                  {label(item.name)}
                </p>
                <button
                  onClick={() => handleDelete(item)}
                  disabled={busy}
                  className="p-2 rounded-lg text-[var(--color-danger)] hover:bg-[var(--color-danger)]/10 transition-colors shrink-0"
                  aria-label={t("{name}を削除", { name: label(item.name) })}
                >
                  🗑️
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
