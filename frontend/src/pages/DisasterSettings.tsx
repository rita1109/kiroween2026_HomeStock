import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getDisasterSettings, updateDisasterSettings, type DisasterSettings as Settings } from "../api/disaster";
import { ApiError } from "../api/client";
import KiroBubble from "../components/KiroBubble";
import KiroLoading from "../components/KiroLoading";
import { useToast } from "../components/Toast";
import { useKiroCostume } from "../hooks/useKiroCostume";
import { useRealtimeRefresh } from "../hooks/useRealtime";
import { useT } from "../i18n";

const MEMBER_RANGE = { min: 1, max: 20 };
const TARGET_DAY_CHOICES = [3, 5, 7, 10];

export default function DisasterSettings() {
  const t = useT();
  const daysText = (days: number) => (days === 1 ? t("1日") : t("{days}日", { days }));
  const navigate = useNavigate();
  const { costume } = useKiroCostume();
  const { showToast } = useToast();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = async () => {
    try {
      setSettings(await getDisasterSettings());
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("設定の読み込みに失敗しました"));
    }
  };

  useEffect(() => {
    load();
  }, []);

  // 家族が変更したら取り直す
  useRealtimeRefresh("disaster:settings", load);

  const save = async (updates: { member_count?: number; target_days?: number }) => {
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      setSettings(await updateDisasterSettings(updates));
      showToast(t("保存しました"));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("保存に失敗しました"));
    } finally {
      setSaving(false);
    }
  };

  if (!settings && !error) return <KiroLoading costume={costume} />;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-[var(--color-text-primary)]">👨‍👩‍👧 {t("備蓄の設定")}</h1>

      {error && (
        <div className="p-3 rounded-xl bg-[var(--color-danger)]/10 border border-[var(--color-danger)]/30">
          <p className="text-sm text-[var(--color-danger)]">{error}</p>
        </div>
      )}

      {settings?.kiro_message && <KiroBubble message={settings.kiro_message} costume={costume} />}

      {settings && (
        <>
          <section className="rounded-xl p-4 space-y-3" style={{ backgroundColor: "var(--color-bg-card)" }}>
            <h2 className="text-sm font-bold text-[var(--color-text-secondary)]">{t("家族の人数")}</h2>
            <div className="flex items-center justify-center gap-6">
              <button
                onClick={() => save({ member_count: settings.member_count - 1 })}
                disabled={saving || settings.member_count <= MEMBER_RANGE.min}
                className="w-12 h-12 rounded-full text-2xl font-bold text-white disabled:opacity-40"
                style={{ backgroundColor: "var(--color-accent-fill)" }}
                aria-label={t("人数を減らす")}
              >
                −
              </button>
              <p className="text-4xl font-bold text-[var(--color-text-primary)] w-24 text-center">
                {settings.member_count}
                <span className="text-base font-normal text-[var(--color-text-secondary)] ml-1">{settings.member_count === 1 ? t("1人") : t("人")}</span>
              </p>
              <button
                onClick={() => save({ member_count: settings.member_count + 1 })}
                disabled={saving || settings.member_count >= MEMBER_RANGE.max}
                className="w-12 h-12 rounded-full text-2xl font-bold text-white disabled:opacity-40"
                style={{ backgroundColor: "var(--color-accent-fill)" }}
                aria-label={t("人数を増やす")}
              >
                {"＋" /* i18n-ignore */}
              </button>
            </div>
          </section>

          <section className="rounded-xl p-4 space-y-3" style={{ backgroundColor: "var(--color-bg-card)" }}>
            <h2 className="text-sm font-bold text-[var(--color-text-secondary)]">{t("何日分を備える？")}</h2>
            <div className="flex flex-wrap gap-2">
              {TARGET_DAY_CHOICES.map((days) => {
                const selected = settings.target_days === days;
                return (
                  <button
                    key={days}
                    onClick={() => save({ target_days: days })}
                    disabled={saving}
                    aria-pressed={selected}
                    className="px-4 py-2 rounded-xl text-sm font-bold border transition-colors disabled:opacity-60"
                    style={{
                      backgroundColor: selected ? "var(--color-accent-fill)" : "transparent",
                      color: selected ? "#fff" : "var(--color-text-primary)",
                      borderColor: "var(--color-accent)",
                    }}
                  >
                    {daysText(days)}
                  </button>
                );
              })}
            </div>
            {!TARGET_DAY_CHOICES.includes(settings.target_days) && (
              <p className="text-xs text-[var(--color-text-secondary)]">{t("現在の設定: {days}", { days: daysText(settings.target_days) })}</p>
            )}
          </section>

          <button
            onClick={() => navigate("/disaster/sufficiency")}
            className="w-full py-3 rounded-xl font-bold text-white transition-colors"
            style={{ backgroundColor: "var(--color-accent-fill)" }}
          >
            {t("備蓄の充足率を見る →")}
          </button>
        </>
      )}
    </div>
  );
}
