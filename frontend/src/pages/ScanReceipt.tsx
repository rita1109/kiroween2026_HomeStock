import { useState, useRef, type ChangeEvent } from "react";
import { useNavigate } from "react-router-dom";
import { saveOcrCorrections, scanReceipt, type OcrItemCandidate } from "../api/ocr";
import { enhanceContrast } from "../lib/image-preprocess";
import { createItem, type CreateItemData } from "../api/items";
import { getCategories, type Category } from "../api/categories";
import { ApiError } from "../api/client";
import { generateIdempotencyKey } from "../lib/idempotency";
import KiroCharacter from "../components/KiroCharacter";
import KiroLoading from "../components/KiroLoading";
import { useKiroCostume } from "../hooks/useKiroCostume";
import { useEffect } from "react";
import { useT } from "../i18n";
import { useDataLabel } from "../i18n/data-label";

interface EditableItem extends OcrItemCandidate {
  key: string;
  category_id: string;
  checked: boolean;
  /** 読み取り直後（学習の反映を含む）の品名・カテゴリ。直したかどうかの判定に使う */
  initialName: string;
  initialCategoryId: string;
}

export default function ScanReceipt() {
  const t = useT();
  const label = useDataLabel();
  const navigate = useNavigate();
  const { costume } = useKiroCostume();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<"capture" | "scanning" | "review">("capture");
  const [items, setItems] = useState<EditableItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  // 文字認識の進み具合（0〜1）。サーバーが返せないときは null のまま
  const [progress, setProgress] = useState<number | null>(null);

  // カテゴリ一覧を取得
  useEffect(() => {
    getCategories().then(setCategories).catch(() => {});
  }, []);

  const handleFileSelect = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError("");
    setProgress(null);
    setStep("scanning");

    // 同じ画像を選び直しても change イベントが出るようにする
    e.target.value = "";

    try {
      // スマホの写真は大きいので、縮小してJPEGにしてから送る
      const base64 = await prepareImage(file).catch(() => null);
      if (!base64) {
        setError(t("この画像は読み込めませんでした。JPEG か PNG の画像を選んでください。"));
        setStep("capture");
        return;
      }

      // OCR実行
      const candidates = await scanReceipt(base64, setProgress);

      if (candidates.length === 0) {
        setError(t("レシートからアイテムを読み取れませんでした。手入力で追加してください。"));
        setStep("capture");
        return;
      }

      // カテゴリ候補をIDに変換
      const editableItems: EditableItem[] = candidates.map((c, i) => {
        const categoryId = matchCategoryId(c.category_suggestion, categories);
        return {
          ...c,
          key: `ocr-${i}-${Date.now()}`,
          category_id: categoryId,
          checked: true,
          initialName: c.name,
          initialCategoryId: categoryId,
        };
      });

      setItems(editableItems);
      setStep("review");
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError(t("OCR処理に失敗しました。もう一度お試しください。"));
      }
      setStep("capture");
    }
  };

  const updateItem = (key: string, field: string, value: string | number | boolean) => {
    setItems((prev) =>
      prev.map((item) =>
        item.key === key ? { ...item, [field]: value } : item
      )
    );
  };

  const handleSaveAll = async () => {
    const toSave = items.filter((item) => item.checked);
    if (toSave.length === 0) return;

    setSaving(true);
    setError("");

    try {
      for (const item of toSave) {
        const data: CreateItemData = {
          name: item.name,
          category_id: item.category_id,
          quantity: item.quantity,
          price: item.price,
          memo: null,
        };
        await createItem(data, generateIdempotencyKey());
      }

      // 確認画面で直した品名・カテゴリを、次の読み取りのために学習させる。
      // 学習に失敗しても、在庫の保存は成功のまま（要件3-7）。
      const corrections = toSave
        .filter((item) => item.original_text && (item.name.trim() !== item.initialName || item.category_id !== item.initialCategoryId))
        .map((item) => ({
          original_text: item.original_text as string,
          corrected_name: item.name.trim(),
          ...(item.category_id ? { category_id: item.category_id } : {}),
        }));
      await saveOcrCorrections(corrections).catch(() => undefined);

      navigate("/items");
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError(t("保存に失敗しました"));
      }
    } finally {
      setSaving(false);
    }
  };

  // === ステップ: スキャン中 ===
  if (step === "scanning") {
    const percent = progress === null ? null : Math.round(progress * 100);
    return (
      <div>
        <KiroLoading message={percent === null ? t("レシートを読み取り中...") : t("文字認識中... {percent}%", { percent })} costume={costume} />
        {percent !== null && (
          <div className="px-8">
            <div
              className="h-2 rounded-full overflow-hidden"
              style={{ backgroundColor: "var(--color-bg-secondary)" }}
              role="progressbar"
              aria-valuenow={percent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={t("文字認識の進み具合")}
            >
              <div className="h-full rounded-full transition-all" style={{ width: `${percent}%`, backgroundColor: "var(--color-accent-fill)" }} />
            </div>
          </div>
        )}
      </div>
    );
  }

  // === ステップ: 撮影/アップロード ===
  if (step === "capture") {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate("/items/new")}
            className="text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors"
            aria-label={t("戻る")}
          >
            {t("← 戻る")}
          </button>
          <h1 className="text-xl font-bold text-[var(--color-text-primary)]">
            {t("レシート撮影")}
          </h1>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-[var(--color-danger)]/10 border border-[var(--color-danger)]/30">
            <p className="text-sm text-[var(--color-danger)]">{error}</p>
          </div>
        )}

        {/* Kiro message */}
        <div
          className="rounded-2xl p-4 flex items-center gap-3"
          style={{ backgroundColor: "var(--color-bg-card)" }}
        >
          <KiroCharacter costume={costume} size={44} />
          <p className="text-sm text-[var(--color-text-primary)]">
            {t("レシートの写真を撮るか、画像を選んでね！")}
          </p>
        </div>

        {/* カメラ撮影 */}
        <button
          onClick={() => {
            fileInputRef.current?.setAttribute("capture", "environment");
            fileInputRef.current?.click();
          }}
          className="w-full rounded-2xl p-6 text-center transition-transform hover:scale-[1.01]"
          style={{ backgroundColor: "var(--color-bg-card)" }}
        >
          <span className="text-4xl block mb-2">📷</span>
          <p className="font-bold text-[var(--color-text-primary)]">
            {t("カメラで撮影")}
          </p>
        </button>

        {/* ギャラリーから選択 */}
        <button
          onClick={() => {
            fileInputRef.current?.removeAttribute("capture");
            fileInputRef.current?.click();
          }}
          className="w-full rounded-2xl p-6 text-center transition-transform hover:scale-[1.01]"
          style={{ backgroundColor: "var(--color-bg-card)" }}
        >
          <span className="text-4xl block mb-2">🖼️</span>
          <p className="font-bold text-[var(--color-text-primary)]">
            {t("画像を選択")}
          </p>
        </button>

        {/* Hidden file input */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleFileSelect}
        />
      </div>
    );
  }

  // === ステップ: OCR結果確認 ===
  const missingCategory = items.some((i) => i.checked && !i.category_id);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <button
          onClick={() => setStep("capture")}
          className="text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors"
          aria-label={t("戻る")}
        >
          {t("← 戻る")}
        </button>
        <h1 className="text-xl font-bold text-[var(--color-text-primary)]">
          {t("撮影結果の確認")}
        </h1>
      </div>

      {/* Kiro message */}
      <div
        className="rounded-2xl p-4 flex items-center gap-3"
        style={{ backgroundColor: "var(--color-bg-card)" }}
      >
        <KiroCharacter costume={costume} size={44} />
        <p className="text-sm text-[var(--color-text-primary)]">
          {t("レシートを読み取ったよ！合ってるか確認してね")}
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-[var(--color-danger)]/10 border border-[var(--color-danger)]/30">
          <p className="text-sm text-[var(--color-danger)]">{error}</p>
        </div>
      )}

      {/* Item list */}
      <div className="space-y-3">
        {items.map((item) => (
          <div
            key={item.key}
            className="rounded-xl p-4 space-y-3"
            style={{ backgroundColor: "var(--color-bg-card)" }}
          >
            <div className="flex items-center justify-between">
              <input
                type="text"
                value={item.name}
                onChange={(e) => updateItem(item.key, "name", e.target.value)}
                className="flex-1 min-w-0 px-3 py-1.5 rounded-lg border border-[var(--color-bg-secondary)] bg-[var(--color-bg-primary)] text-[var(--color-text-primary)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
                aria-label={t("品名")}
              />
              {item.learned && (
                <span
                  className="ml-2 text-[10px] font-bold px-2 py-1 rounded-full border shrink-0"
                  style={{ color: "var(--color-accent)", borderColor: "var(--color-accent)" }}
                  title={t("以前に直した内容を反映しています")}
                >
                  {t("前回の修正を反映")}
                </span>
              )}
              <label className="ml-3 flex items-center gap-1 shrink-0">
                <input
                  type="checkbox"
                  checked={item.checked}
                  onChange={(e) => updateItem(item.key, "checked", e.target.checked)}
                  className="w-5 h-5 accent-[var(--color-accent)]"
                />
              </label>
            </div>

            <div className="flex gap-2">
              <select
                value={item.category_id}
                onChange={(e) => updateItem(item.key, "category_id", e.target.value)}
                className="flex-1 px-2 py-1.5 rounded-lg border border-[var(--color-bg-secondary)] bg-[var(--color-bg-primary)] text-[var(--color-text-primary)] text-xs focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
              >
                <option value="">{t("カテゴリ")}</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.icon} {label(cat.name)}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1">
                <span className="text-xs text-[var(--color-text-secondary)]">¥</span>
                <input
                  type="number"
                  value={item.price ?? ""}
                  onChange={(e) => updateItem(item.key, "price", e.target.value ? Number(e.target.value) : 0)}
                  className="w-20 px-2 py-1.5 rounded-lg border border-[var(--color-bg-secondary)] bg-[var(--color-bg-primary)] text-[var(--color-text-primary)] text-xs focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
                  placeholder={t("単価")}
                  aria-label={t("単価（円）")}
                />
              </div>

              <div className="flex items-center gap-1">
                <span className="text-xs text-[var(--color-text-secondary)]">×</span>
                <input
                  type="number"
                  min={1}
                  value={item.quantity}
                  onChange={(e) => updateItem(item.key, "quantity", Number(e.target.value) || 1)}
                  className="w-14 px-2 py-1.5 rounded-lg border border-[var(--color-bg-secondary)] bg-[var(--color-bg-primary)] text-[var(--color-text-primary)] text-xs text-center focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
                />
              </div>
            </div>
          </div>
        ))}
      </div>

      <p className="text-xs text-[var(--color-text-secondary)]">
        {t("¥は")}<strong>{t("1個あたりの単価")}</strong>{t("です。出費は 単価 × 数量 で記録されます。レシートの金額は、その行の合計のことが多いので、数量は1のままにしてください。")}
      </p>

      {missingCategory && (
        <p className="text-xs text-[var(--color-warning)]">
          {t("カテゴリが未選択のアイテムがあります。選んでから保存してください。")}
        </p>
      )}

      {/* Save button */}
      <button
        onClick={handleSaveAll}
        disabled={saving || missingCategory || items.filter((i) => i.checked).length === 0}
        className="w-full py-3 rounded-xl font-bold text-white transition-colors disabled:opacity-50"
        style={{ backgroundColor: "var(--color-accent-fill)" }}
      >
        {saving
          ? t("保存中...")
          : t("まとめて保存（{count}件）", { count: items.filter((i) => i.checked).length })}
      </button>
    </div>
  );
}

// ===== ユーティリティ =====

// 長辺をこの大きさまで縮小する。レシートの文字を読むには十分で、通信量とOCR時間を抑えられる
const MAX_IMAGE_EDGE = 2000;

async function prepareImage(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));

  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas unavailable");
  ctx.fillStyle = "#ffffff"; // 透過PNGの背景が黒くならないように
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  // グレースケールにして、明るさの範囲を引き伸ばす（薄い印字・暗い場所の写真を、読み取りやすくする）。
  // 失敗しても、前処理なしの画像で読み取りを続ける
  try {
    const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    enhanceContrast(image.data);
    ctx.putImageData(image, 0, 0);
  } catch {
    // 何もしない
  }

  return canvas.toDataURL("image/jpeg", 0.85);
}

// OCRの提案とカテゴリ名が一致したものだけ選択済みにする。
// 一致しないときに先頭カテゴリを黙って割り当てると在庫の分類を誤るため、未選択のままにする。
function matchCategoryId(suggestion: string | null, categories: Category[]): string {
  if (!suggestion) return "";
  const match = categories.find((c) => c.name === suggestion);
  return match?.id ?? "";
}
