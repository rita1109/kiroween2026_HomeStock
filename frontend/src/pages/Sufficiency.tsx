import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getSufficiency, levelColor, percent, type Sufficiency as SufficiencyData } from "../api/disaster";
import { ApiError } from "../api/client";
import KiroBubble from "../components/KiroBubble";
import KiroLoading from "../components/KiroLoading";
import { useKiroCostume } from "../hooks/useKiroCostume";
import { useRealtimeRefresh } from "../hooks/useRealtime";
import { getLanguage, useT } from "../i18n";
import { useDataLabel } from "../i18n/data-label";

/** 日数は小数1桁まで（整数なら小数点なし） */
const formatDays = (days: number): string => String(Math.round(days * 10) / 10);

export default function Sufficiency() {
  const t = useT();
  const label = useDataLabel();
  // 「1日」だけ単数形にする（英語）。小数のときは複数形
  const daysText = (days: number) => (formatDays(days) === "1" ? t("1日分") : t("{days}日分", { days: formatDays(days) }));
  const navigate = useNavigate();
  const { costume } = useKiroCostume();
  const [data, setData] = useState<SufficiencyData | null>(null);
  const [error, setError] = useState("");

  const load = async () => {
    try {
      setData(await getSufficiency());
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("充足率の読み込みに失敗しました"));
    }
  };

  useEffect(() => {
    load();
  }, []);

  // 在庫や設定が変わったら取り直す
  useRealtimeRefresh("item:", load);
  useRealtimeRefresh("disaster:settings", load);

  if (!data && !error) return <KiroLoading costume={costume} />;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-[var(--color-text-primary)]">📊 {t("備蓄の充足率")}</h1>

      {error && (
        <div className="p-3 rounded-xl bg-[var(--color-danger)]/10 border border-[var(--color-danger)]/30">
          <p className="text-sm text-[var(--color-danger)]">{error}</p>
        </div>
      )}

      {data?.kiro_message && <KiroBubble message={data.kiro_message} costume={costume} />}

      {data && (
        <>
          {/* 全体 */}
          <section className="rounded-xl p-5 text-center" style={{ backgroundColor: "var(--color-bg-card)" }}>
            {data.overall ? (
              <>
                <p className="text-sm text-[var(--color-text-secondary)]">
                  {t("{members}人 × {days}日分を目標にした場合", { members: data.member_count, days: data.target_days })}
                </p>
                <p className="text-5xl font-bold mt-2" style={{ color: levelColor(data.overall.ratio) }}>
                  {percent(data.overall.ratio)}
                  <span className="text-2xl">%</span>
                </p>
                <p className="text-sm text-[var(--color-text-primary)] mt-2">
                  {t("備えは")} <strong>{daysText(data.overall.days_covered)}</strong>
                </p>
                <p className="text-xs text-[var(--color-text-secondary)] mt-1">
                  {t("いちばん少ない「{name}」に合わせた日数です", { name: label(data.overall.weakest) })}
                </p>
              </>
            ) : (
              <p className="text-sm text-[var(--color-text-secondary)]">{t("計算できるカテゴリがありません")}</p>
            )}
          </section>

          {/* カテゴリ別 */}
          <section className="space-y-2">
            {data.categories.map((c) => {
              const color = levelColor(c.ratio);
              return (
                <div key={c.name} className="rounded-xl p-4" style={{ backgroundColor: "var(--color-bg-card)" }}>
                  <div className="flex items-center justify-between">
                    <p className="font-medium text-[var(--color-text-primary)]">
                      <span className="mr-2">{c.icon}</span>
                      {label(c.name)}
                    </p>
                    <p className="text-sm font-bold" style={{ color }}>
                      {percent(c.ratio)}%
                    </p>
                  </div>
                  <div
                    className="h-2 rounded-full mt-2 overflow-hidden"
                    style={{ backgroundColor: "var(--color-bg-secondary)" }}
                    role="progressbar"
                    aria-valuenow={percent(c.ratio)}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={t("{name}の充足率", { name: label(c.name) })}
                  >
                    <div className="h-full rounded-full" style={{ width: `${percent(c.ratio)}%`, backgroundColor: color }} />
                  </div>
                  <p className="text-xs text-[var(--color-text-secondary)] mt-2">
                    {t("あと")} <strong>{daysText(c.days_covered)}</strong>
                    {t("（在庫 {stock}{unit} / 必要 {required}{unit}）", { stock: c.stock, required: c.required, unit: label(c.unit) })}
                  </p>
                </div>
              );
            })}
          </section>

          {data.excluded.length > 0 && (
            <p className="text-xs text-[var(--color-text-secondary)]">
              {t("※ 1人1日あたりの量が決まっていない{names}は、計算に含めていません。", {
                names: data.excluded.map((name) => t("「{name}」", { name: label(name) })).join(getLanguage() === "en" ? ", " : ""),
              })}
            </p>
          )}

          <button
            onClick={() => navigate("/disaster/settings")}
            className="w-full py-3 rounded-xl text-sm font-bold border transition-colors"
            style={{ color: "var(--color-accent)", borderColor: "var(--color-accent)" }}
          >
            {t("人数・目標日数を変える")}
          </button>
        </>
      )}
    </div>
  );
}
