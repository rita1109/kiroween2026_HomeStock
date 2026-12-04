import { useEffect, useState } from "react";
import { useSearchParams, useNavigate, Link } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { joinHousehold } from "../api/households";
import { ApiError } from "../api/client";
import { useAppConfig } from "../hooks/useAppConfig";
import { tr, useT } from "../i18n";

export default function JoinHousehold() {
  const appConfig = useAppConfig();
  const t = useT();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, loading: authLoading, refreshUser } = useAuth();

  const code = searchParams.get("code") || "";
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  // ログイン済みかつコードありなら自動参加を試みる
  useEffect(() => {
    if (authLoading || !code || !user || joining || success) return;

    async function autoJoin() {
      setJoining(true);
      setError("");
      try {
        await joinHousehold(code);
        await refreshUser();
        setSuccess(true);
        setTimeout(() => navigate("/"), 2000);
      } catch (err) {
        if (err instanceof ApiError) {
          if (err.code === "CONFLICT") {
            // 既に世帯に所属している
            setError(tr("既に世帯に所属しています。別の世帯に参加するには、現在の世帯を退出してください。"));
          } else {
            setError(err.message);
          }
        } else {
          setError(tr("参加に失敗しました。招待コードが正しいか確認してください。"));
        }
      } finally {
        setJoining(false);
      }
    }

    autoJoin();
  }, [authLoading, code, user, joining, success, navigate]);

  if (authLoading) {
    return (
      <div
        className="min-h-screen flex items-center justify-center"
        style={{ backgroundColor: "var(--color-bg-primary)" }}
      >
        <div className="text-5xl animate-pulse">🎃</div>
      </div>
    );
  }

  return (
    <div
      className="min-h-screen flex items-center justify-center p-4 cobweb relative overflow-hidden"
      style={{ backgroundColor: "var(--color-bg-primary)" }}
    >
      <div
        className="relative z-10 w-full max-w-sm rounded-2xl p-8 shadow-xl text-center"
        style={{ backgroundColor: "var(--color-bg-card)" }}
      >
        <span className="text-5xl block mb-3">{appConfig.appIcon}</span>
        <h1 className="text-2xl font-bold text-[var(--color-text-primary)] mb-2">
          {t("世帯に招待されました")}
        </h1>
        <p className="text-sm text-[var(--color-text-secondary)] mb-6">
          {t("{name}で家族と在庫を共有しよう", { name: appConfig.appName })}
        </p>

        {!code && (
          <div className="p-3 rounded-xl bg-[var(--color-danger)]/10 border border-[var(--color-danger)]/30 mb-4">
            <p className="text-sm text-[var(--color-danger)]">
              {t("招待コードが見つかりません。QRコードを再度スキャンしてください。")}
            </p>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-xl bg-[var(--color-danger)]/10 border border-[var(--color-danger)]/30 mb-4">
            <p className="text-sm text-[var(--color-danger)]">{error}</p>
          </div>
        )}

        {success && (
          <div className="p-4 rounded-xl bg-[var(--color-success)]/10 border border-[var(--color-success)]/30 mb-4">
            <p className="text-lg mb-1">🎉</p>
            <p className="text-sm text-[var(--color-success)] font-bold">
              {t("参加しました！ホームに移動します…")}
            </p>
          </div>
        )}

        {joining && (
          <div className="py-4">
            <div className="text-3xl animate-pulse mb-2">🎃</div>
            <p className="text-sm text-[var(--color-text-secondary)]">
              {t("参加処理中...")}
            </p>
          </div>
        )}

        {!user && code && (
          <>
            <p className="text-sm text-[var(--color-text-secondary)] mb-4">
              {t("参加するにはログインまたは新規登録が必要です")}
            </p>
            <div className="space-y-3">
              <Link
                to={`/login?redirect=/join?code=${encodeURIComponent(code)}`}
                className="block w-full py-3 rounded-xl font-bold text-white text-center transition-colors"
                style={{ backgroundColor: "var(--color-accent-fill)" }}
              >
                {t("ログイン")}
              </Link>
              <Link
                to={`/register?redirect=/join?code=${encodeURIComponent(code)}`}
                className="block w-full py-3 rounded-xl font-bold text-center text-[var(--color-text-secondary)] border border-[var(--color-bg-secondary)] transition-colors hover:text-[var(--color-text-primary)]"
              >
                {t("新規登録")}
              </Link>
            </div>
          </>
        )}

        {!success && !joining && user && error && (
          <button
            onClick={() => navigate("/")}
            className="mt-4 w-full py-3 rounded-xl font-bold text-white transition-colors"
            style={{ backgroundColor: "var(--color-accent-fill)" }}
          >
            {t("ホームに戻る")}
          </button>
        )}
      </div>
    </div>
  );
}
