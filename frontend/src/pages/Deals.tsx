import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  addDealSite,
  deleteDealSite,
  displayHost,
  getDealSites,
  isSafeHttpUrl,
  type DealSite,
  type DealSites,
} from "../api/deals";
import { ApiError } from "../api/client";
import KiroBubble from "../components/KiroBubble";
import KiroLoading from "../components/KiroLoading";
import { useToast } from "../components/Toast";
import { useKiroCostume } from "../hooks/useKiroCostume";
import { generateIdempotencyKey } from "../lib/idempotency";
import { useT } from "../i18n";

const inputClass =
  "w-full px-4 py-2 rounded-xl border border-[var(--color-bg-secondary)] bg-[var(--color-bg-primary)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]";

export default function Deals() {
  const t = useT();
  const { costume } = useKiroCostume();
  const { showToast } = useToast();
  const [data, setData] = useState<DealSites | null>(null);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [icon, setIcon] = useState("");
  const [busy, setBusy] = useState(false);
  // 追加操作ごとに 1 つ。通信が不安定で再送しても、二重に追加されない
  const idempotencyKeyRef = useRef(generateIdempotencyKey());

  useEffect(() => {
    getDealSites()
      .then(setData)
      .catch((err) => setError(err instanceof ApiError ? err.message : t("お得情報の読み込みに失敗しました")));
  }, []);

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || !name.trim() || !url.trim()) return;
    setBusy(true);
    setError("");
    try {
      setData(
        await addDealSite({ name: name.trim(), url: url.trim(), ...(icon.trim() ? { icon: icon.trim() } : {}) }, idempotencyKeyRef.current)
      );
      setName("");
      setUrl("");
      setIcon("");
      idempotencyKeyRef.current = generateIdempotencyKey();
      showToast(t("追加しました"));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("追加に失敗しました"));
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (site: DealSite) => {
    if (busy || !confirm(t("「{name}」を削除しますか？", { name: site.name }))) return;
    setBusy(true);
    setError("");
    try {
      setData(await deleteDealSite(site.id));
      showToast(t("削除しました"));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("削除に失敗しました"));
    } finally {
      setBusy(false);
    }
  };

  if (!data && !error) return <KiroLoading costume={costume} />;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-[var(--color-text-primary)]">🏷️ {t("お得情報")}</h1>

      {error && (
        <div className="p-3 rounded-xl bg-[var(--color-danger)]/10 border border-[var(--color-danger)]/30">
          <p className="text-sm text-[var(--color-danger)]">{error}</p>
        </div>
      )}

      {data?.kiro_message && <KiroBubble message={data.kiro_message} costume={costume} />}

      {/* 追加フォーム */}
      <form onSubmit={handleAdd} className="rounded-xl p-4 space-y-3" style={{ backgroundColor: "var(--color-bg-card)" }}>
        <div className="flex gap-2">
          <input
            type="text"
            value={icon}
            onChange={(e) => setIcon(e.target.value)}
            placeholder="🛒"
            maxLength={8}
            className="w-16 px-2 py-2 rounded-xl text-center border border-[var(--color-bg-secondary)] bg-[var(--color-bg-primary)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
            aria-label={t("アイコン（絵文字）")}
          />
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("サイトの名前")}
            maxLength={100}
            required
            className={inputClass}
            aria-label={t("サイトの名前")}
          />
        </div>
        <input
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://example.com"
          required
          className={inputClass}
          aria-label="URL"
        />
        <button
          type="submit"
          disabled={busy || !name.trim() || !url.trim()}
          className="w-full py-2.5 rounded-xl text-sm font-bold text-white transition-colors disabled:opacity-50"
          style={{ backgroundColor: "var(--color-accent-fill)" }}
        >
          {t("追加")}
        </button>
      </form>

      {/* 一覧 */}
      {data && data.items.length > 0 && (
        <ul className="space-y-2">
          {data.items.map((site) => (
            <li key={site.id} className="rounded-xl flex items-center gap-2 pr-2" style={{ backgroundColor: "var(--color-bg-card)" }}>
              {isSafeHttpUrl(site.url) ? (
                <a
                  href={site.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 min-w-0 flex items-center gap-3 p-4"
                >
                  <span className="text-2xl shrink-0" aria-hidden="true">
                    {site.icon || "🛒"}
                  </span>
                  <span className="min-w-0">
                    <span className="block font-medium text-[var(--color-text-primary)] truncate">{site.name}</span>
                    <span className="block text-xs text-[var(--color-text-secondary)] truncate">{displayHost(site.url)} ↗</span>
                  </span>
                </a>
              ) : (
                <div className="flex-1 min-w-0 p-4">
                  <span className="block font-medium text-[var(--color-text-primary)] truncate">{site.name}</span>
                  <span className="block text-xs text-[var(--color-danger)]">{t("開けないURLです。削除してください")}</span>
                </div>
              )}
              <button
                onClick={() => handleDelete(site)}
                disabled={busy}
                className="p-2 rounded-lg text-[var(--color-danger)] hover:bg-[var(--color-danger)]/10 transition-colors shrink-0"
                aria-label={t("{name}を削除", { name: site.name })}
              >
                🗑️
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
