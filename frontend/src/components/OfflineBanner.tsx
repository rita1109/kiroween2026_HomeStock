import { useEffect, useState } from "react";
import { useAppConfig } from "../hooks/useAppConfig";
import { useT } from "../i18n";

/** 画面を取り直すと、入力途中の内容が消える画面（登録・編集のフォーム） */
const FORM_PATHS = /^\/items\/(new|scan|[^/]+\/edit)/;

function useOnline(): boolean {
  const [online, setOnline] = useState(() => navigator.onLine);

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  return online;
}

/**
 * 通信が切れているときに、画面の上に出す帯（features.offline が有効なアプリだけ）。
 * - 閲覧のみで、最後に取得したデータを表示していることを伝える
 * - 通信が戻ったら帯を消し、画面を最新のデータに取り直す（入力途中のフォームは、そのまま）
 */
export default function OfflineBanner() {
  const { features } = useAppConfig();
  const online = useOnline();
  const t = useT();
  const [wasOffline, setWasOffline] = useState(false);

  useEffect(() => {
    if (!features.offline) return;
    if (!online) {
      setWasOffline(true);
    } else if (wasOffline) {
      setWasOffline(false);
      if (!FORM_PATHS.test(window.location.pathname)) window.location.reload();
    }
  }, [online, wasOffline, features.offline]);

  if (!features.offline || online) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="px-4 py-2 text-sm text-center shrink-0 border-b"
      style={{
        backgroundColor: "var(--color-bg-secondary)",
        color: "var(--color-warning)",
        borderColor: "var(--color-warning)",
      }}
    >
      {t("📴 オフラインです。最後に取得したデータを表示しています（閲覧のみ）")}
    </div>
  );
}
