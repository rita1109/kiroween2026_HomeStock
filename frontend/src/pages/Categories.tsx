import { useEffect, useState, type FormEvent } from "react";
import {
  getCategories,
  createCategory,
  updateCategory,
  deleteCategory,
  type Category,
} from "../api/categories";
import KiroLoading from "../components/KiroLoading";

export default function Categories() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Add form
  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState("");
  const [newIcon, setNewIcon] = useState("");

  // Edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editIcon, setEditIcon] = useState("");

  const loadCategories = async () => {
    try {
      const data = await getCategories();
      setCategories(data);
    } catch {
      setError("カテゴリの読み込みに失敗しました");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCategories();
  }, []);

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    try {
      await createCategory({ name: newName, icon: newIcon || "📁" });
      setNewName("");
      setNewIcon("");
      setShowAdd(false);
      await loadCategories();
    } catch {
      setError("カテゴリの追加に失敗しました");
    }
  };

  const handleEdit = async (id: string) => {
    if (!editName.trim()) return;
    try {
      await updateCategory(id, { name: editName, icon: editIcon });
      setEditingId(null);
      await loadCategories();
    } catch {
      setError("カテゴリの更新に失敗しました");
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("このカテゴリを削除しますか？")) return;
    try {
      await deleteCategory(id);
      await loadCategories();
    } catch {
      setError("カテゴリの削除に失敗しました");
    }
  };

  const startEdit = (cat: Category) => {
    setEditingId(cat.id);
    setEditName(cat.name);
    setEditIcon(cat.icon);
  };

  if (loading) {
    return <KiroLoading />;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-[var(--color-text-primary)]">
          カテゴリ管理
        </h1>
        <button
          onClick={() => setShowAdd(!showAdd)}
          className="px-4 py-2 rounded-xl text-sm font-bold text-white transition-colors"
          style={{ backgroundColor: "var(--color-accent-fill)" }}
        >
          {showAdd ? "キャンセル" : "＋ 追加"}
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-[var(--color-danger)]/10 border border-[var(--color-danger)]/30">
          <p className="text-sm text-[var(--color-danger)]">{error}</p>
        </div>
      )}

      {/* Add form */}
      {showAdd && (
        <form
          onSubmit={handleAdd}
          className="rounded-xl p-4 space-y-3"
          style={{ backgroundColor: "var(--color-bg-card)" }}
        >
          <div className="flex gap-3">
            <input
              type="text"
              value={newIcon}
              onChange={(e) => setNewIcon(e.target.value)}
              placeholder="📁"
              className="w-16 px-3 py-2 rounded-xl border border-[var(--color-bg-secondary)] bg-[var(--color-bg-primary)] text-[var(--color-text-primary)] text-center focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
              aria-label="アイコン"
            />
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="カテゴリ名"
              required
              className="flex-1 px-4 py-2 rounded-xl border border-[var(--color-bg-secondary)] bg-[var(--color-bg-primary)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
              aria-label="カテゴリ名"
            />
          </div>
          <button
            type="submit"
            className="w-full py-2 rounded-xl font-bold text-white text-sm transition-colors"
            style={{ backgroundColor: "var(--color-accent-fill)" }}
          >
            追加する
          </button>
        </form>
      )}

      {/* Category list */}
      {categories.length === 0 ? (
        <div
          className="rounded-xl p-8 text-center"
          style={{ backgroundColor: "var(--color-bg-card)" }}
        >
          <p className="text-[var(--color-text-secondary)]">
            カテゴリがありません
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {categories.map((cat) => (
            <div
              key={cat.id}
              className="rounded-xl p-4"
              style={{ backgroundColor: "var(--color-bg-card)" }}
            >
              {editingId === cat.id ? (
                <div className="space-y-3">
                  <div className="flex gap-3">
                    <input
                      type="text"
                      value={editIcon}
                      onChange={(e) => setEditIcon(e.target.value)}
                      className="w-16 px-3 py-2 rounded-xl border border-[var(--color-bg-secondary)] bg-[var(--color-bg-primary)] text-[var(--color-text-primary)] text-center focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
                      aria-label="アイコン"
                    />
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="flex-1 px-4 py-2 rounded-xl border border-[var(--color-bg-secondary)] bg-[var(--color-bg-primary)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
                      aria-label="カテゴリ名"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleEdit(cat.id)}
                      className="flex-1 py-2 rounded-xl text-sm font-bold text-white"
                      style={{ backgroundColor: "var(--color-success)" }}
                    >
                      保存
                    </button>
                    <button
                      onClick={() => setEditingId(null)}
                      className="flex-1 py-2 rounded-xl text-sm font-bold text-[var(--color-text-secondary)] border border-[var(--color-bg-secondary)]"
                    >
                      キャンセル
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">{cat.icon}</span>
                    <span className="font-medium text-[var(--color-text-primary)]">
                      {cat.name}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => startEdit(cat)}
                      className="px-3 py-1.5 rounded-lg text-sm text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] border border-[var(--color-bg-secondary)] transition-colors"
                      aria-label={`${cat.name}を編集`}
                    >
                      編集
                    </button>
                    <button
                      onClick={() => handleDelete(cat.id)}
                      className="px-3 py-1.5 rounded-lg text-sm text-[var(--color-danger)] hover:bg-[var(--color-danger)]/10 border border-[var(--color-danger)]/30 transition-colors"
                      aria-label={`${cat.name}を削除`}
                    >
                      削除
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
