/**
 * 日本語の設定（config.json）の上に、英語版（messages.en.json）を重ねる（純粋関数）。
 *
 * - 文字列・数値: 英語版の値で置き換える（型が違うときは、日本語のまま）
 * - オブジェクト: 項目ごとに重ねる。英語版にない項目は、日本語のまま（icon や keywords など）
 * - 配列: 要素がオブジェクトなら、同じ位置どうしを重ねる（categories・trivia.daily）。
 *   文字列の配列は、英語版で丸ごと置き換える。件数が違うときは、日本語のまま
 *   （件数の食い違いは、scripts/check-config-i18n.mjs が見つける）
 */
export function mergeOverlay<T>(base: T, overlay: unknown): T {
  if (overlay === undefined || overlay === null) return base;
  if (Array.isArray(base)) {
    if (!Array.isArray(overlay) || overlay.length !== base.length) return base;
    return base.map((item, i) => (typeof item === "object" && item !== null ? mergeOverlay(item, overlay[i]) : overlay[i] ?? item)) as T;
  }
  if (typeof base === "object" && base !== null) {
    if (typeof overlay !== "object" || Array.isArray(overlay)) return base;
    const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
    for (const key of Object.keys(out)) {
      if (key in (overlay as Record<string, unknown>)) out[key] = mergeOverlay(out[key], (overlay as Record<string, unknown>)[key]);
    }
    return out as T;
  }
  return typeof overlay === typeof base ? (overlay as T) : base;
}
