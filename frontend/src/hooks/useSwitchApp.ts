import { useCallback, useState } from "react";
import { startHandoff } from "../api/auth";
import { ApiError } from "../api/client";
import { buildHandoffUrl } from "../lib/handoff";
import type { RelatedApp } from "../config/app-config";
import { getLanguage, tr } from "../i18n";

/**
 * 同じアカウントのまま、別のアプリ（おうちストック ⇄ 防災）へ移る。
 * 使い捨てのコードを発行し、移動先の URL（# 以降にコード）へ移動する。再ログインは要らない。
 */
export function useSwitchApp() {
  const [switchingTo, setSwitchingTo] = useState<string | null>(null);
  const [error, setError] = useState("");

  const switchTo = useCallback(async (app: RelatedApp) => {
    if (switchingTo) return;
    setSwitchingTo(app.appId);
    setError("");
    try {
      const { code } = await startHandoff(app.appId);
      window.location.href = buildHandoffUrl(app.url, window.location.hostname, code, getLanguage());
    } catch (err) {
      setError(err instanceof ApiError ? err.message : tr("移動できませんでした。もう一度お試しください"));
      setSwitchingTo(null);
    }
  }, [switchingTo]);

  return { switchTo, switchingTo, error };
}
