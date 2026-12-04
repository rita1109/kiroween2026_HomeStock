import { useNavigate } from "react-router-dom";
import KiroCharacter from "../components/KiroCharacter";
import { useKiroCostume } from "../hooks/useKiroCostume";
import { useT } from "../i18n";

/**
 * アイテム追加方法の選択画面（設計書ワイヤーフレーム準拠）
 * 「📸 撮影で追加」or「✏️ 手入力で追加」
 */
export default function AddItemChoice() {
  const t = useT();
  const navigate = useNavigate();
  const { costume } = useKiroCostume();

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <button
          onClick={() => navigate(-1)}
          className="text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors"
          aria-label={t("戻る")}
        >
          {t("← 戻る")}
        </button>
        <h1 className="text-xl font-bold text-[var(--color-text-primary)]">
          {t("アイテム追加")}
        </h1>
      </div>

      {/* Kiro message */}
      <div
        className="rounded-2xl p-4 flex items-center gap-3"
        style={{ backgroundColor: "var(--color-bg-card)" }}
      >
        <KiroCharacter costume={costume} size={44} />
        <p className="text-sm text-[var(--color-text-primary)]">
          {t("どうやって追加する？")}
        </p>
      </div>

      {/* 撮影で追加 */}
      <button
        onClick={() => navigate("/items/scan")}
        className="w-full rounded-2xl p-6 text-left transition-transform hover:scale-[1.01]"
        style={{ backgroundColor: "var(--color-bg-card)" }}
      >
        <span className="text-3xl block mb-2">📸</span>
        <p className="text-lg font-bold text-[var(--color-text-primary)]">
          {t("撮影で追加")}
        </p>
        <p className="text-sm text-[var(--color-text-secondary)] mt-1">
          {t("レシートや商品を撮るだけ！")}
        </p>
      </button>

      {/* 手入力で追加 */}
      <button
        onClick={() => navigate("/items/new/manual")}
        className="w-full rounded-2xl p-6 text-left transition-transform hover:scale-[1.01]"
        style={{ backgroundColor: "var(--color-bg-card)" }}
      >
        <span className="text-3xl block mb-2">✏️</span>
        <p className="text-lg font-bold text-[var(--color-text-primary)]">
          {t("手入力で追加")}
        </p>
        <p className="text-sm text-[var(--color-text-secondary)] mt-1">
          {t("自分で入力する")}
        </p>
      </button>
    </div>
  );
}
