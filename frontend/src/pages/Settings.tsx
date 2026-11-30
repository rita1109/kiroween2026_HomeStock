import { useState } from "react";
import { useAuth } from "../hooks/useAuth";
import { useNavigate } from "react-router-dom";
import { useKiroCostume } from "../hooks/useKiroCostume";
import { useTheme, type Theme } from "../hooks/useTheme";
import KiroCharacter, { type Costume } from "../components/KiroCharacter";
import KiroLoading from "../components/KiroLoading";

const costumes: { value: Costume; label: string }[] = [
  { value: "halloween", label: "ハロウィン" },
  { value: "christmas", label: "クリスマス" },
  { value: "default", label: "デフォルト" },
];

const themes: { value: Theme; label: string; icon: string; preview: { bg: string; card: string; text: string } }[] = [
  {
    value: "dark",
    label: "ダーク",
    icon: "🌙",
    preview: { bg: "#1a1a2e", card: "#1e293b", text: "#e2e8f0" },
  },
  {
    value: "light",
    label: "ライト",
    icon: "☀️",
    preview: { bg: "#f8f9fa", card: "#ffffff", text: "#1a1a2e" },
  },
  {
    value: "kiro",
    label: "Kiro",
    icon: "👻",
    preview: { bg: "#2d1b69", card: "#3f2d7a", text: "#ede9fe" },
  },
];

export default function Settings() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { costume: currentCostume, setCostume, loading } = useKiroCostume();
  const { theme: currentTheme, setTheme } = useTheme();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const handleCostumeChange = async (newCostume: Costume) => {
    setSaving(true);
    setError("");
    try {
      await setCostume(newCostume);
    } catch {
      setError("設定の保存に失敗しました");
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  if (loading) {
    return <KiroLoading />;
  }

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold text-[var(--color-text-primary)]">
        設定
      </h1>

      {error && (
        <div className="p-3 rounded-xl bg-[var(--color-danger)]/10 border border-[var(--color-danger)]/30">
          <p className="text-sm text-[var(--color-danger)]">{error}</p>
        </div>
      )}

      {/* Theme */}
      <section>
        <h2 className="text-sm font-bold text-[var(--color-text-secondary)] mb-3">
          🎨 背景テーマ
        </h2>
        <div className="grid grid-cols-3 gap-3">
          {themes.map((t) => {
            const isSelected = currentTheme === t.value;
            return (
              <button
                key={t.value}
                onClick={() => setTheme(t.value)}
                className={`rounded-xl p-3 text-center transition-all ${
                  isSelected
                    ? "ring-2 ring-[var(--color-accent)] scale-105"
                    : "hover:scale-[1.02]"
                }`}
                style={{ backgroundColor: "var(--color-bg-card)" }}
                aria-label={`${t.label}テーマを選択`}
                aria-pressed={isSelected}
              >
                {/* カラープレビュー */}
                <div
                  className="rounded-lg mx-auto mb-2 flex items-center justify-center"
                  style={{
                    width: 52,
                    height: 40,
                    backgroundColor: t.preview.bg,
                    border: "1px solid rgba(128,128,128,0.2)",
                  }}
                >
                  <div
                    className="rounded"
                    style={{
                      width: 32,
                      height: 20,
                      backgroundColor: t.preview.card,
                      boxShadow: "0 1px 3px rgba(0,0,0,0.15)",
                    }}
                  />
                </div>
                <span className="text-lg block">{t.icon}</span>
                <span
                  className={`text-xs font-medium ${
                    isSelected
                      ? "text-[var(--color-accent)]"
                      : "text-[var(--color-text-secondary)]"
                  }`}
                >
                  {t.label}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Kiro costume */}
      <section>
        <h2 className="text-sm font-bold text-[var(--color-text-secondary)] mb-3">
          Kiroの着せ替え
        </h2>
        <div className="grid grid-cols-3 gap-3">
          {costumes.map((c) => {
            const isSelected = currentCostume === c.value;
            return (
              <button
                key={c.value}
                onClick={() => handleCostumeChange(c.value)}
                disabled={saving}
                className={`rounded-xl p-4 text-center transition-all ${
                  isSelected
                    ? "ring-2 ring-[var(--color-accent)] scale-105"
                    : "hover:scale-[1.02]"
                }`}
                style={{ backgroundColor: "var(--color-bg-card)" }}
                aria-label={`${c.label}を選択`}
                aria-pressed={isSelected}
              >
                <div className="flex justify-center mb-2">
                  <KiroCharacter
                    costume={c.value}
                    size={56}
                    animate={isSelected}
                  />
                </div>
                <span
                  className={`text-sm font-medium ${
                    isSelected
                      ? "text-[var(--color-accent)]"
                      : "text-[var(--color-text-secondary)]"
                  }`}
                >
                  {c.label}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* User info */}
      <section>
        <h2 className="text-sm font-bold text-[var(--color-text-secondary)] mb-3">
          👤 ユーザー情報
        </h2>
        <div
          className="rounded-xl p-4 space-y-3"
          style={{ backgroundColor: "var(--color-bg-card)" }}
        >
          <div>
            <p className="text-xs text-[var(--color-text-secondary)]">名前</p>
            <p className="text-[var(--color-text-primary)] font-medium">
              {user?.name || "—"}
            </p>
          </div>
          <div>
            <p className="text-xs text-[var(--color-text-secondary)]">
              メールアドレス
            </p>
            <p className="text-[var(--color-text-primary)] font-medium">
              {user?.email || "—"}
            </p>
          </div>
        </div>
      </section>

      {/* Family link */}
      <section>
        <button
          onClick={() => navigate("/family")}
          className="w-full rounded-xl p-4 flex items-center justify-between transition-transform hover:scale-[1.01]"
          style={{ backgroundColor: "var(--color-bg-card)" }}
        >
          <div className="flex items-center gap-3">
            <span className="text-xl">👨‍👩‍👧‍👦</span>
            <span className="text-[var(--color-text-primary)] font-medium">
              家族管理
            </span>
          </div>
          <span className="text-[var(--color-text-secondary)]">→</span>
        </button>
      </section>

      {/* Category management link */}
      <section>
        <button
          onClick={() => navigate("/categories")}
          className="w-full rounded-xl p-4 flex items-center justify-between transition-transform hover:scale-[1.01]"
          style={{ backgroundColor: "var(--color-bg-card)" }}
        >
          <div className="flex items-center gap-3">
            <span className="text-xl">📂</span>
            <span className="text-[var(--color-text-primary)] font-medium">
              カテゴリ管理
            </span>
          </div>
          <span className="text-[var(--color-text-secondary)]">→</span>
        </button>
      </section>

      {/* Logout */}
      <button
        onClick={handleLogout}
        className="w-full py-3 rounded-xl font-bold text-[var(--color-danger)] border border-[var(--color-danger)]/30 hover:bg-[var(--color-danger)]/10 transition-colors"
      >
        ログアウト
      </button>
    </div>
  );
}
