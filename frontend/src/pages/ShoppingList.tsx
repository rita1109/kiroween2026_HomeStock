import { useEffect, useState, type FormEvent } from "react";
import {
  getShoppingItems,
  createShoppingItem,
  updateShoppingItem,
  deleteShoppingItem,
  clearDoneItems,
  type ShoppingItem,
} from "../api/shopping";
import { ApiError } from "../api/client";
import KiroLoading from "../components/KiroLoading";
import { useToast } from "../components/Toast";
import { useRealtimeRefresh } from "../hooks/useRealtime";

export default function ShoppingList() {
  const { showToast } = useToast();
  const [items, setItems] = useState<ShoppingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Add form
  const [newName, setNewName] = useState("");
  const [newNote, setNewNote] = useState("");
  const [adding, setAdding] = useState(false);

  const loadItems = async () => {
    try {
      const data = await getShoppingItems();
      setItems(data);
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : "買い物メモの読み込みに失敗しました";
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadItems();
  }, []);

  // 家族が追加・更新・削除したら最新の一覧を取り直す
  useRealtimeRefresh("shopping:", loadItems);

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || adding) return;
    setAdding(true);
    try {
      const created = await createShoppingItem(
        newName.trim(),
        newNote.trim() || undefined
      );
      setItems((prev) => [created, ...prev]);
      setNewName("");
      setNewNote("");
      showToast("追加しました");
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : "追加に失敗しました";
      setError(message);
    } finally {
      setAdding(false);
    }
  };

  const handleToggle = async (item: ShoppingItem) => {
    const newStatus = item.status === "open" ? "done" : "open";
    try {
      const updated = await updateShoppingItem(item.id, {
        status: newStatus,
      });
      setItems((prev) => prev.map((i) => (i.id === item.id ? updated : i)));
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : "更新に失敗しました";
      setError(message);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("このメモを削除しますか？")) return;
    try {
      await deleteShoppingItem(id);
      setItems((prev) => prev.filter((i) => i.id !== id));
      showToast("削除しました");
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : "削除に失敗しました";
      setError(message);
    }
  };

  const handleClearDone = async () => {
    if (!confirm("完了済みのメモをすべて削除しますか？")) return;
    try {
      await clearDoneItems();
      setItems((prev) => prev.filter((i) => i.status !== "done"));
      showToast("完了済みをクリアしました");
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : "クリアに失敗しました";
      setError(message);
    }
  };

  const openItems = items.filter((i) => i.status === "open");
  const doneItems = items.filter((i) => i.status === "done");

  if (loading) {
    return <KiroLoading />;
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-[var(--color-text-primary)]">
        📝 買い物メモ
      </h1>

      {error && (
        <div className="p-3 rounded-xl bg-[var(--color-danger)]/10 border border-[var(--color-danger)]/30">
          <p className="text-sm text-[var(--color-danger)]">{error}</p>
        </div>
      )}

      {/* Inline add form */}
      <form
        onSubmit={handleAdd}
        className="rounded-xl p-4 space-y-3"
        style={{ backgroundColor: "var(--color-bg-card)" }}
      >
        <div className="flex gap-2">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="アイテム名"
            required
            className="flex-1 px-4 py-2 rounded-xl border border-[var(--color-bg-secondary)] bg-[var(--color-bg-primary)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
            aria-label="アイテム名"
          />
          <button
            type="submit"
            disabled={adding || !newName.trim()}
            className="px-4 py-2 rounded-xl text-sm font-bold text-white transition-colors disabled:opacity-50"
            style={{ backgroundColor: "var(--color-accent)" }}
          >
            追加
          </button>
        </div>
        <input
          type="text"
          value={newNote}
          onChange={(e) => setNewNote(e.target.value)}
          placeholder="メモ（任意）"
          className="w-full px-4 py-2 rounded-xl border border-[var(--color-bg-secondary)] bg-[var(--color-bg-primary)] text-[var(--color-text-secondary)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
          aria-label="メモ"
        />
      </form>

      {/* Item list */}
      {items.length === 0 ? (
        <div
          className="rounded-xl p-8 text-center"
          style={{ backgroundColor: "var(--color-bg-card)" }}
        >
          <p className="text-[var(--color-text-secondary)]">
            買い物メモがありません
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {/* Open items */}
          {openItems.map((item) => (
            <div
              key={item.id}
              className="rounded-xl p-4 flex items-center gap-3 transition-transform hover:scale-[1.01]"
              style={{ backgroundColor: "var(--color-bg-card)" }}
            >
              <button
                onClick={() => handleToggle(item)}
                className="w-6 h-6 rounded-full border-2 border-[var(--color-accent)] flex items-center justify-center shrink-0 transition-colors"
                aria-label={`${item.name}を完了にする`}
              />
              <div className="flex-1 min-w-0">
                <p className="font-medium text-[var(--color-text-primary)] truncate">
                  {item.name}
                </p>
                {item.note && (
                  <p className="text-xs text-[var(--color-text-secondary)] mt-0.5 truncate">
                    {item.note}
                  </p>
                )}
                {item.added_by_name && (
                  <p className="text-[10px] text-[var(--color-text-secondary)] opacity-60 mt-0.5">
                    {item.added_by_name}
                  </p>
                )}
              </div>
              <button
                onClick={() => handleDelete(item.id)}
                className="p-2 rounded-lg text-[var(--color-danger)] hover:bg-[var(--color-danger)]/10 transition-colors shrink-0"
                aria-label={`${item.name}を削除`}
              >
                🗑️
              </button>
            </div>
          ))}

          {/* Done items */}
          {doneItems.map((item) => (
            <div
              key={item.id}
              className="rounded-xl p-4 flex items-center gap-3 opacity-60"
              style={{ backgroundColor: "var(--color-bg-card)" }}
            >
              <button
                onClick={() => handleToggle(item)}
                className="w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-colors"
                style={{ backgroundColor: "var(--color-accent)" }}
                aria-label={`${item.name}を未完了に戻す`}
              >
                <span className="text-white text-xs">✓</span>
              </button>
              <div className="flex-1 min-w-0">
                <p className="font-medium text-[var(--color-text-primary)] line-through truncate">
                  {item.name}
                </p>
                {item.note && (
                  <p className="text-xs text-[var(--color-text-secondary)] mt-0.5 line-through truncate">
                    {item.note}
                  </p>
                )}
                {item.added_by_name && (
                  <p className="text-[10px] text-[var(--color-text-secondary)] opacity-60 mt-0.5">
                    {item.added_by_name}
                  </p>
                )}
              </div>
              <button
                onClick={() => handleDelete(item.id)}
                className="p-2 rounded-lg text-[var(--color-danger)] hover:bg-[var(--color-danger)]/10 transition-colors shrink-0"
                aria-label={`${item.name}を削除`}
              >
                🗑️
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Clear done button */}
      {doneItems.length > 0 && (
        <button
          onClick={handleClearDone}
          className="w-full py-3 rounded-xl text-sm font-bold border transition-colors"
          style={{
            color: "var(--color-danger)",
            borderColor: "var(--color-danger)",
          }}
        >
          完了済みをクリア（{doneItems.length}件）
        </button>
      )}
    </div>
  );
}
