import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import { ApiError } from "../api/client";
import { useAuth } from "../hooks/useAuth";
import {
  getHousehold,
  createHousehold,
  joinHousehold,
  getQrCode,
  type Household,
} from "../api/households";
import KiroLoading from "../components/KiroLoading";
import { useT } from "../i18n";

export default function Family() {
  const t = useT();
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [household, setHousehold] = useState<Household | null>(null);
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Create form
  const [householdName, setHouseholdName] = useState("");
  const [creating, setCreating] = useState(false);

  // Join form
  const [inviteCode, setInviteCode] = useState("");
  const [joining, setJoining] = useState(false);

  // Copied state
  const [copied, setCopied] = useState(false);

  const loadHousehold = async (householdId: string) => {
    try {
      const [hh, qr] = await Promise.all([
        getHousehold(householdId),
        getQrCode(householdId).catch(() => null),
      ]);
      setHousehold(hh);
      if (qr) setInviteUrl(qr.invite_url);
    } catch {
      setError(t("世帯情報の読み込みに失敗しました"));
    }
  };

  useEffect(() => {
    async function load() {
      if (user?.household_id) {
        await loadHousehold(user.household_id);
      }
      setLoading(false);
    }
    load();
  }, [user?.household_id]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!householdName.trim()) return;
    setCreating(true);
    setError("");
    try {
      const created = await createHousehold(householdName);
      // Reload the full household with members
      await loadHousehold(created.id);
      await refreshUser();
    } catch {
      setError(t("世帯の作成に失敗しました"));
    } finally {
      setCreating(false);
    }
  };

  const handleJoin = async (e: FormEvent) => {
    e.preventDefault();
    if (!inviteCode.trim()) return;
    setJoining(true);
    setError("");
    try {
      const joined = await joinHousehold(inviteCode);
      await loadHousehold(joined.id);
      await refreshUser();
    } catch (err) {
      // 別のアプリの招待コードのときなど、サーバーが理由を返す
      setError(err instanceof ApiError ? err.message : t("招待コードが正しくありません"));
    } finally {
      setJoining(false);
    }
  };

  const handleCopyCode = async () => {
    if (!household?.invite_code) return;
    try {
      await navigator.clipboard.writeText(household.invite_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API might not be available
    }
  };

  if (loading) {
    return <KiroLoading />;
  }

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold text-[var(--color-text-primary)]">
        {t("家族管理")}
      </h1>

      {error && (
        <div className="p-3 rounded-xl bg-[var(--color-danger)]/10 border border-[var(--color-danger)]/30">
          <p className="text-sm text-[var(--color-danger)]">{error}</p>
        </div>
      )}

      {household ? (
        <>
          {/* Household info */}
          <section
            className="rounded-xl p-5"
            style={{ backgroundColor: "var(--color-bg-card)" }}
          >
            <div className="flex items-center gap-3 mb-4">
              <span className="text-3xl">🏠</span>
              <div>
                <h2 className="text-lg font-bold text-[var(--color-text-primary)]">
                  {household.name}
                </h2>
                <p className="text-sm text-[var(--color-text-secondary)]">
                  {t("メンバー {count}人", { count: household.members?.length ?? 0 })}
                </p>
              </div>
            </div>

            {/* Members */}
            <div className="space-y-2">
              {household.members?.map((member) => (
                <div
                  key={member.id}
                  className="flex items-center justify-between py-2 border-t border-[var(--color-bg-secondary)]"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-lg">👤</span>
                    <span className="text-[var(--color-text-primary)]">
                      {member.name}
                    </span>
                  </div>
                  <span
                    className={`text-xs px-2 py-1 rounded-full ${
                      member.role === "owner"
                        ? "bg-[var(--color-accent)]/20 text-[var(--color-text-primary)] border border-[var(--color-accent)]"
                        : "bg-[var(--color-bg-secondary)] text-[var(--color-text-secondary)]"
                    }`}
                  >
                    {member.role === "owner" ? t("オーナー") : t("メンバー")}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* QR Code */}
          <section
            className="rounded-xl p-5 text-center"
            style={{ backgroundColor: "var(--color-bg-card)" }}
          >
            <h2 className="text-sm font-bold text-[var(--color-text-secondary)] mb-4">
              {t("家族を招待する")}
            </h2>

            {inviteUrl && (
              <div className="bg-white rounded-xl p-4 inline-block mb-4">
                <QRCodeSVG value={inviteUrl} size={180} level="M" role="img" aria-label={t("家族を招待するQRコード（カメラで読み取ると、この世帯に参加できます）")} />
              </div>
            )}

            <div className="flex items-center gap-2 mt-3">
              <div className="flex-1 px-4 py-2.5 rounded-xl bg-[var(--color-bg-primary)] text-[var(--color-text-primary)] text-sm font-mono text-center border border-[var(--color-bg-secondary)]">
                {household.invite_code}
              </div>
              <button
                onClick={handleCopyCode}
                className="px-4 py-2.5 rounded-xl text-sm font-bold text-white transition-colors shrink-0"
                style={{
                  backgroundColor: copied
                    ? "var(--color-success-fill)"
                    : "var(--color-accent-fill)",
                }}
              >
                {copied ? t("コピー済み") : t("コピー")}
              </button>
            </div>
          </section>
        </>
      ) : (
        <>
          {/* Create household */}
          <section
            className="rounded-xl p-5"
            style={{ backgroundColor: "var(--color-bg-card)" }}
          >
            <h2 className="text-lg font-bold text-[var(--color-text-primary)] mb-3">
              {t("🏠 世帯を作成する")}
            </h2>
            <p className="text-sm text-[var(--color-text-secondary)] mb-4">
              {t("新しく世帯を作成して、家族を招待しましょう")}
            </p>
            <form onSubmit={handleCreate} className="space-y-3">
              <input
                type="text"
                value={householdName}
                onChange={(e) => setHouseholdName(e.target.value)}
                required
                placeholder={t("例: 田中家")}
                className="w-full px-4 py-2.5 rounded-xl border border-[var(--color-bg-secondary)] bg-[var(--color-bg-primary)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
                aria-label={t("世帯名")}
              />
              <button
                type="submit"
                disabled={creating}
                className="w-full py-3 rounded-xl font-bold text-white transition-colors disabled:opacity-50"
                style={{ backgroundColor: "var(--color-accent-fill)" }}
              >
                {creating ? t("作成中...") : t("作成する")}
              </button>
            </form>
          </section>

          {/* Join household */}
          <section
            className="rounded-xl p-5"
            style={{ backgroundColor: "var(--color-bg-card)" }}
          >
            <h2 className="text-lg font-bold text-[var(--color-text-primary)] mb-3">
              {t("👥 世帯に参加する")}
            </h2>
            <p className="text-sm text-[var(--color-text-secondary)] mb-4">
              {t("招待コードを入力して、既存の世帯に参加しましょう")}
            </p>
            <button
              type="button"
              onClick={() => navigate("/family/scan")}
              className="w-full mb-4 py-3 rounded-xl font-bold border transition-colors"
              style={{ color: "var(--color-accent)", borderColor: "var(--color-accent)" }}
            >
              {t("📷 QRコードをスキャンして参加")}
            </button>
            <form onSubmit={handleJoin} className="space-y-3">
              <input
                type="text"
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value)}
                required
                placeholder={t("招待コードを入力")}
                className="w-full px-4 py-2.5 rounded-xl border border-[var(--color-bg-secondary)] bg-[var(--color-bg-primary)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
                aria-label={t("招待コード")}
              />
              <button
                type="submit"
                disabled={joining}
                className="w-full py-3 rounded-xl font-bold text-white transition-colors disabled:opacity-50"
                style={{ backgroundColor: "var(--color-accent-fill)" }}
              >
                {joining ? t("参加中...") : t("参加する")}
              </button>
            </form>
          </section>
        </>
      )}
    </div>
  );
}
