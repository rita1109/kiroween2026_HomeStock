/**
 * 英語の単数形。キーは「日本語の文|one」で、数（count か days）が 1 のときだけ使う（i18n/index.tsx の translate）。
 * 複数形は、通常の辞書のほうに書く。
 */
const en: Record<string, string> = {
  "{count}件|one": "{count} item",
  "{days}日分|one": "{days} day",
  "{days}日|one": "{days} day",
  "あと{days}日|one": "{days} day left",
  "{count}時間前|one": "{count}h ago",
  "{count}日前|one": "{count}d ago",
  "メンバー {count}人|one": "Members: {count}",
  "高額な買い物 上位{count}件|one": "Top {count} purchase",
  "残り{count}個|one": "{count} left",
  "他 {count}件を表示する|one": "Show {count} more",
  "承認待ち {count}件|one": "{count} awaiting approval",
  "承認待ち（{count}）|one": "Pending ({count})",
  "まとめて保存（{count}件）|one": "Save all ({count})",
  "完了済みをクリア（{count}件）|one": "Clear completed ({count})",
};

export default en;
