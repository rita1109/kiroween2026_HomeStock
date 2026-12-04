import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { useAppConfig } from "../hooks/useAppConfig";
import { ApiError } from "../api/client";
import LanguageSwitch from "../components/LanguageSwitch";
import { useT } from "../i18n";

export default function Register() {
  const appConfig = useAppConfig();
  const t = useT();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { register } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const rawRedirect = searchParams.get("redirect") || "/";
  const redirect = rawRedirect.startsWith("/") && !rawRedirect.startsWith("//") ? rawRedirect : "/";

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await register(email, password, name);
      navigate(redirect);
    } catch (err) {
      // 「このメールアドレスは既に登録されています」「パスワードは8文字以上で…」など、
      // サーバーが返した具体的な理由をそのまま出す。
      setError(
        err instanceof ApiError
          ? err.message
          : t("登録に失敗しました。入力内容を確認してください。")
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="min-h-screen flex items-center justify-center p-4 cobweb relative overflow-hidden"
      style={{ backgroundColor: "var(--color-bg-primary)" }}
    >
      <div
        className="relative z-10 w-full max-w-sm rounded-2xl p-8 shadow-xl"
        style={{ backgroundColor: "var(--color-bg-card)" }}
      >
        <div className="flex justify-end mb-2">
          <LanguageSwitch />
        </div>
        <div className="text-center mb-8">
          <span className="text-5xl block mb-3">{appConfig.appIcon}</span>
          <h1 className="text-2xl font-bold text-[var(--color-text-primary)]">
            {t("新規登録")}
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)] mt-1">
            {t("{name}に参加しよう", { name: appConfig.appName })}
          </p>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-[var(--color-danger)]/10 border border-[var(--color-danger)]/30">
            <p className="text-sm text-[var(--color-danger)]">{error}</p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="name"
              className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1"
            >
              {t("名前")}
            </label>
            <input
              id="name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="w-full px-4 py-2.5 rounded-xl border border-[var(--color-bg-secondary)] bg-[var(--color-bg-primary)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)] transition-shadow"
              placeholder={t("表示名")}
              autoComplete="name"
            />
          </div>

          <div>
            <label
              htmlFor="email"
              className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1"
            >
              {t("メールアドレス")}
            </label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="w-full px-4 py-2.5 rounded-xl border border-[var(--color-bg-secondary)] bg-[var(--color-bg-primary)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)] transition-shadow"
              placeholder="email@example.com"
              autoComplete="email"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1"
            >
              {t("パスワード")}
            </label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
              className="w-full px-4 py-2.5 rounded-xl border border-[var(--color-bg-secondary)] bg-[var(--color-bg-primary)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)] transition-shadow"
              placeholder={t("8文字以上")}
              autoComplete="new-password"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl font-bold text-white transition-colors disabled:opacity-50"
            style={{ backgroundColor: "var(--color-accent-fill)" }}
            onMouseOver={(e) =>
              (e.currentTarget.style.backgroundColor =
                "var(--color-accent-fill-hover)")
            }
            onMouseOut={(e) =>
              (e.currentTarget.style.backgroundColor = "var(--color-accent-fill)")
            }
          >
            {loading ? t("登録中...") : t("登録する")}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-[var(--color-text-secondary)]">
          {t("すでにアカウントをお持ちの方は")}{" "}
          <Link
            to={`/login${redirect !== "/" ? `?redirect=${encodeURIComponent(redirect)}` : ""}`}
            className="text-[var(--color-accent)] hover:underline font-medium"
          >
            {t("ログイン")}
          </Link>
        </p>
      </div>
    </div>
  );
}
