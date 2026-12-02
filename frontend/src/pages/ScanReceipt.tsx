import { useState, useRef, type ChangeEvent } from "react";
import { useNavigate } from "react-router-dom";
import { scanReceipt, type OcrItemCandidate } from "../api/ocr";
import { createItem, type CreateItemData } from "../api/items";
import { getCategories, type Category } from "../api/categories";
import { ApiError } from "../api/client";
import { generateIdempotencyKey } from "../lib/idempotency";
import KiroCharacter from "../components/KiroCharacter";
import KiroLoading from "../components/KiroLoading";
import { useKiroCostume } from "../hooks/useKiroCostume";
import { useEffect } from "react";

interface EditableItem extends OcrItemCandidate {
  key: string;
  category_id: string;
  checked: boolean;
}

export default function ScanReceipt() {
  const navigate = useNavigate();
  const { costume } = useKiroCostume();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<"capture" | "scanning" | "review">("capture");
  const [items, setItems] = useState<EditableItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // カテゴリ一覧を取得
  useEffect(() => {
    getCategories().then(setCategories).catch(() => {});
  }, []);

  const handleFileSelect = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError("");
    setStep("scanning");

    // 同じ画像を選び直しても change イベントが出るようにする
    e.target.value = "";

    try {
      // スマホの写真は大きいので、縮小してJPEGにしてから送る
      const base64 = await prepareImage(file).catch(() => null);
      if (!base64) {
        setError("この画像は読み込めませんでした。JPEG か PNG の画像を選んでください。");
        setStep("capture");
        return;
      }

      // OCR実行
      const candidates = await scanReceipt(base64);

      if (candidates.length === 0) {
        setError("レシートからアイテムを読み取れませんでした。手入力で追加してください。");
        setStep("capture");
        return;
      }

      // カテゴリ候補をIDに変換
      const editableItems: EditableItem[] = candidates.map((c, i) => ({
        ...c,
        key: `ocr-${i}-${Date.now()}`,
        category_id: matchCategoryId(c.category_suggestion, categories),
        checked: true,
      }));

      setItems(editableItems);
      setStep("review");
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("OCR処理に失敗しました。もう一度お試しください。");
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
      navigate("/items");
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("保存に失敗しました");
      }
    } finally {
      setSaving(false);
    }
  };

  // === ステップ: スキャン中 ===
  if (step === "scanning") {
    return <KiroLoading message="レシートを読み取り中..." costume={costume} />;
  }

  // === ステップ: 撮影/アップロード ===
  if (step === "capture") {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate("/items/new")}
            className="text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors"
            aria-label="戻る"
          >
            ← 戻る
          </button>
          <h1 className="text-xl font-bold text-[var(--color-text-primary)]">
            レシート撮影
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
            レシートの写真を撮るか、画像を選んでね！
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
            カメラで撮影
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
            画像を選択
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
          aria-label="戻る"
        >
          ← 戻る
        </button>
        <h1 className="text-xl font-bold text-[var(--color-text-primary)]">
          撮影結果の確認
        </h1>
      </div>

      {/* Kiro message */}
      <div
        className="rounded-2xl p-4 flex items-center gap-3"
        style={{ backgroundColor: "var(--color-bg-card)" }}
      >
        <KiroCharacter costume={costume} size={44} />
        <p className="text-sm text-[var(--color-text-primary)]">
          レシートを読み取ったよ！合ってるか確認してね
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
                className="flex-1 px-3 py-1.5 rounded-lg border border-[var(--color-bg-secondary)] bg-[var(--color-bg-primary)] text-[var(--color-text-primary)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
              />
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
                <option value="">カテゴリ</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.icon} {cat.name}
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
                  placeholder="単価"
                  aria-label="単価（円）"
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
        ¥は<strong>1個あたりの単価</strong>です。出費は 単価 × 数量 で記録されます。レシートの金額は、その行の合計のことが多いので、数量は1のままにしてください。
      </p>

      {missingCategory && (
        <p className="text-xs text-[var(--color-warning)]">
          カテゴリが未選択のアイテムがあります。選んでから保存してください。
        </p>
      )}

      {/* Save button */}
      <button
        onClick={handleSaveAll}
        disabled={saving || missingCategory || items.filter((i) => i.checked).length === 0}
        className="w-full py-3 rounded-xl font-bold text-white transition-colors disabled:opacity-50"
        style={{ backgroundColor: "var(--color-accent)" }}
      >
        {saving
          ? "保存中..."
          : `まとめて保存（${items.filter((i) => i.checked).length}件）`}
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

  return canvas.toDataURL("image/jpeg", 0.85);
}

// OCRの提案とカテゴリ名が一致したものだけ選択済みにする。
// 一致しないときに先頭カテゴリを黙って割り当てると在庫の分類を誤るため、未選択のままにする。
function matchCategoryId(suggestion: string | null, categories: Category[]): string {
  if (!suggestion) return "";
  const match = categories.find((c) => c.name === suggestion);
  return match?.id ?? "";
}
