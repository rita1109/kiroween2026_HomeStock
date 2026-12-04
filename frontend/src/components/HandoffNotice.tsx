import { useAuth } from "../hooks/useAuth";
import { useT } from "../i18n";

/**
 * 別のアプリから移ってきたときの、確認とエラーの表示。
 * - いま開いているアカウントと違う人としてログインしようとしているときだけ、確認を出す
 *   （他人が作ったリンクを開かされて、知らないアカウントに入らされないように）
 * - 期限切れ・使用済みのリンクのときは、理由を伝える
 */
export default function HandoffNotice() {
  const { pendingHandoff, confirmHandoff, cancelHandoff, handoffError, dismissHandoffError } = useAuth();
  const t = useT();

  if (pendingHandoff) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60" role="dialog" aria-modal="true" aria-labelledby="handoff-title">
        <div className="w-full max-w-sm rounded-2xl p-5 space-y-4" style={{ backgroundColor: "var(--color-bg-card)" }}>
          <h2 id="handoff-title" className="font-bold text-[var(--color-text-primary)]">
            {t("このアカウントでログインしますか？")}
          </h2>
          <div className="rounded-xl p-3" style={{ backgroundColor: "var(--color-bg-secondary)" }}>
            <p className="font-medium text-[var(--color-text-primary)]">{pendingHandoff.user.name}</p>
            <p className="text-sm text-[var(--color-text-secondary)] break-all">{pendingHandoff.user.email}</p>
          </div>
          <p className="text-xs text-[var(--color-text-secondary)]">
            {t("心当たりがないときは、「やめる」を選んでください。")}
          </p>
          <div className="flex gap-3">
            <button
              onClick={cancelHandoff}
              className="flex-1 py-3 rounded-xl font-bold border border-[var(--color-bg-secondary)] text-[var(--color-text-primary)]"
            >
              {t("やめる")}
            </button>
            <button
              onClick={confirmHandoff}
              className="flex-1 py-3 rounded-xl font-bold text-white"
              style={{ backgroundColor: "var(--color-accent-fill)" }}
            >
              {t("ログインする")}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (handoffError) {
    return (
      <div className="fixed top-0 left-0 right-0 z-50 p-3">
        <div className="mx-auto max-w-md rounded-xl p-3 flex items-start gap-3 shadow-lg border border-[var(--color-danger)]/40" style={{ backgroundColor: "var(--color-bg-card)" }} role="alert">
          <p className="flex-1 text-sm text-[var(--color-danger)]">{handoffError}</p>
          <button onClick={dismissHandoffError} className="text-[var(--color-text-secondary)]" aria-label={t("閉じる")}>
            ✕
          </button>
        </div>
      </div>
    );
  }

  return null;
}
