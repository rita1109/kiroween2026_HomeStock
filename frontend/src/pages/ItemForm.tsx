import { useEffect, useState, useRef, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  getItem,
  createItem,
  updateItem,
  type CreateItemData,
} from "../api/items";
import { ApiError } from "../api/client";
import { getCategories, type Category } from "../api/categories";
import { generateIdempotencyKey } from "../lib/idempotency";
import KiroBubble from "../components/KiroBubble";
import KiroLoading from "../components/KiroLoading";
import { useAppConfig } from "../hooks/useAppConfig";
import { useKiroCostume } from "../hooks/useKiroCostume";
import { approvalPath, shouldSuggestApproval } from "../lib/approval";

export default function ItemForm() {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const isEditing = Boolean(id);

  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [showBubble, setShowBubble] = useState(false);

  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [expiryDate, setExpiryDate] = useState("");
  const [price, setPrice] = useState("");
  const [memo, setMemo] = useState("");

  // 稟議の提案。「単価 × 数量」が、config の稟議を促す金額以上のときだけ（新規の登録のみ）
  const { features, approvalThreshold, approvalSuggestion } = useAppConfig();
  const { costume } = useKiroCostume();
  const suggestApproval =
    !isEditing &&
    features.purchaseApproval === true &&
    shouldSuggestApproval(price ? Number(price) : null, quantity, approvalThreshold);

  // 冪等性キー: マウント時に1回だけ生成し、送信成功まで使い回す
  const idempotencyKeyRef = useRef(generateIdempotencyKey());

  useEffect(() => {
    async function load() {
      try {
        const cats = await getCategories();
        setCategories(cats);

        if (id) {
          const item = await getItem(id);
          setName(item.name);
          setCategoryId(item.category_id);
          setQuantity(item.quantity);
          setExpiryDate(item.expiry_date || "");
          setPrice(item.price != null ? String(item.price) : "");
          setMemo(item.memo || "");
        }
      } catch {
        setError("データの読み込みに失敗しました");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [id]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setSaving(true);

    const data: CreateItemData = {
      name,
      category_id: categoryId,
      quantity,
      expiry_date: expiryDate || null,
      price: price ? Number(price) : null,
      memo: memo || null,
    };

    try {
      if (isEditing && id) {
        await updateItem(id, data);
      } else {
        // 新規作成は冪等性キー付きで送信
        await createItem(data, idempotencyKeyRef.current);
      }
      setShowBubble(true);
      setTimeout(() => navigate("/items"), 1200);
    } catch (err) {
      // 構造化エラーから詳細メッセージを取得
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("保存に失敗しました");
      }
      setSaving(false);
    }
  };

  if (loading) {
    return <KiroLoading />;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <button
          onClick={() => navigate(-1)}
          className="text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors"
          aria-label="戻る"
        >
          ← 戻る
        </button>
        <h1 className="text-xl font-bold text-[var(--color-text-primary)]">
          {isEditing ? "アイテム編集" : "アイテム追加"}
        </h1>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-[var(--color-danger)]/10 border border-[var(--color-danger)]/30">
          <p className="text-sm text-[var(--color-danger)]">{error}</p>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl p-6 space-y-5"
        style={{ backgroundColor: "var(--color-bg-card)" }}
      >
        {/* Name */}
        <div>
          <label
            htmlFor="itemName"
            className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1"
          >
            アイテム名 <span className="text-[var(--color-danger)]">*</span>
          </label>
          <input
            id="itemName"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className="w-full px-4 py-2.5 rounded-xl border border-[var(--color-bg-secondary)] bg-[var(--color-bg-primary)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
            placeholder="例: 牛乳"
          />
        </div>

        {/* Category */}
        <div>
          <label
            htmlFor="category"
            className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1"
          >
            カテゴリ <span className="text-[var(--color-danger)]">*</span>
          </label>
          <select
            id="category"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            required
            className="w-full px-4 py-2.5 rounded-xl border border-[var(--color-bg-secondary)] bg-[var(--color-bg-primary)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
          >
            <option value="">カテゴリを選択</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.icon} {cat.name}
              </option>
            ))}
          </select>
        </div>

        {/* Quantity */}
        <div>
          <label
            htmlFor="quantity"
            className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1"
          >
            数量 <span className="text-[var(--color-danger)]">*</span>
          </label>
          <input
            id="quantity"
            type="number"
            min={1}
            value={quantity}
            onChange={(e) => setQuantity(Number(e.target.value))}
            required
            className="w-full px-4 py-2.5 rounded-xl border border-[var(--color-bg-secondary)] bg-[var(--color-bg-primary)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
          />
        </div>

        {/* Expiry date */}
        <div>
          <label
            htmlFor="expiryDate"
            className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1"
          >
            消費期限
          </label>
          <input
            id="expiryDate"
            type="date"
            value={expiryDate}
            onChange={(e) => setExpiryDate(e.target.value)}
            className="w-full px-4 py-2.5 rounded-xl border border-[var(--color-bg-secondary)] bg-[var(--color-bg-primary)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
          />
        </div>

        {/* Price */}
        <div>
          <label
            htmlFor="price"
            className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1"
          >
            単価（円）<span className="font-normal opacity-70">（1個あたり。出費は 単価 × 数量）</span>
          </label>
          <input
            id="price"
            type="number"
            min={0}
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            className="w-full px-4 py-2.5 rounded-xl border border-[var(--color-bg-secondary)] bg-[var(--color-bg-primary)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
            placeholder="0"
          />
        </div>

        {/* 高額な買い物のとき、稟議を勧める（登録は妨げない。config の features.purchaseApproval / approvalThreshold） */}
        {suggestApproval && approvalSuggestion && (
          <div className="space-y-2">
            <KiroBubble message={approvalSuggestion} costume={costume} />
            <button
              type="button"
              onClick={() => navigate(approvalPath(name, Number(price) * quantity))}
              className="w-full py-2.5 rounded-xl text-sm font-bold border transition-colors"
              style={{ color: "var(--color-accent)", borderColor: "var(--color-accent)" }}
            >
              📋 稟議を出す（{(Number(price) * quantity).toLocaleString("ja-JP")}円）
            </button>
          </div>
        )}

        {/* Memo */}
        <div>
          <label
            htmlFor="memo"
            className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1"
          >
            メモ
          </label>
          <textarea
            id="memo"
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            rows={3}
            className="w-full px-4 py-2.5 rounded-xl border border-[var(--color-bg-secondary)] bg-[var(--color-bg-primary)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)] resize-none"
            placeholder="自由にメモ"
          />
        </div>

        {/* Buttons */}
        <div className="flex gap-3 pt-2">
          <button
            type="submit"
            disabled={saving}
            className="flex-1 py-3 rounded-xl font-bold text-white transition-colors disabled:opacity-50"
            style={{ backgroundColor: "var(--color-accent)" }}
          >
            {saving ? "保存中..." : "保存する"}
          </button>
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="flex-1 py-3 rounded-xl font-bold text-[var(--color-text-secondary)] border border-[var(--color-bg-secondary)] transition-colors hover:text-[var(--color-text-primary)]"
          >
            キャンセル
          </button>
        </div>
      </form>

      {showBubble && (
        <KiroBubble
          message={
            isEditing
              ? "更新できたよ！いい感じ 👍"
              : "登録できたよ！ストックが増えたね ✨"
          }
        />
      )}
    </div>
  );
}
