/**
 * サーバーが返すエラーの文（日本語）を、英語にする辞書。
 *
 * コードの中では、これまでどおり日本語の文を `fail("…")` で書く。英語のリクエストのときだけ、返す直前に、この辞書で引く
 * （lib/lang.ts の languageMiddleware）。辞書にない文は、日本語のまま返る（エラーの理由は伝わる）。
 *
 * 数値や項目名が入る文は、`{name}` で書く。例:
 *   "品名は1〜{max}文字で入力してください": "Item name must be 1 to {max} characters"
 * 日本語の文のうち `{name}` の部分に当たる文字は、取り出して英語にそろえる（項目名は下の辞書で引く。数字はそのまま）。
 */
const ENTRIES: [ja: string, en: string][] = [
  // ── 項目名（validate.ts の requireText などが、`{label}は必須です` の形で使う）──
  ["アイテム名", "Item name"],
  ["カテゴリ名", "Category name"],
  ["アイコン", "Icon"],
  ["並び順", "Sort order"],
  ["数量", "Quantity"],
  ["金額", "Price"],
  ["消費期限", "Expiry date"],
  ["メモ", "Memo"],
  ["画像URL", "Image URL"],
  ["世帯名", "Household name"],
  ["招待コード", "Invite code"],

  // ── validate.ts ──
  ["{label}は必須です", "{label} is required"],
  ["{label}の形式が正しくありません", "{label} has an invalid format"],
  ["{label}は{max}文字以内で入力してください", "{label} must be {max} characters or fewer"],
  ["{label}は{min}〜{max}の整数で指定してください", "{label} must be a whole number from {min} to {max}"],
  ["{label}は YYYY-MM-DD の形式で、実在する日付を指定してください", "{label} must be a real date in YYYY-MM-DD format"],
  ["見つかりません", "Not found"],

  // ── 認証・世帯 ──
  ["認証トークンがありません", "Authentication token is missing"],
  ["無効なトークンです", "Invalid token"],
  ["認証が必要です", "Authentication required"],
  ["世帯に所属していません", "You don't belong to a household"],
  ["サーバーエラー", "Server error"],
  ["email, password, name は必須です", "Email, password and name are required"],
  ["email と password は必須です", "Email and password are required"],
  ["メールアドレスの形式が正しくありません", "The email address is not valid"],
  ["名前は{max}文字以内で入力してください", "Name must be {max} characters or fewer"],
  ["パスワードは8文字以上で入力してください", "Password must be at least 8 characters"],
  ["パスワードは{max}文字以内で入力してください", "Password must be {max} characters or fewer"],
  ["このメールアドレスは既に登録されています", "This email address is already registered"],
  ["メールアドレスまたはパスワードが正しくありません", "Incorrect email address or password"],
  ["ユーザーが見つかりません", "User not found"],
  ["既に世帯に所属しています", "You already belong to a household"],
  ["この世帯へのアクセス権がありません", "You don't have access to this household"],
  ["世帯が見つかりません", "Household not found"],
  ["招待コードが無効です", "The invite code is not valid"],
  [
    "この招待コードは、別のアプリの世帯のものです。招待してくれた人に、このアプリの招待コードを聞いてください",
    "This invite code belongs to a household in the other app. Ask the person who invited you for an invite code for this app",
  ],
  ["移動先のアプリが正しくありません", "The destination app is not valid"],
  [
    "リンクの有効期限が切れたか、すでに使われています。もとのアプリからもう一度開いてください",
    "This link has expired or was already used. Please open it again from the original app",
  ],

  // ── アイテム・カテゴリ・買い物メモ・通知 ──
  ["アイテムが見つかりません", "Item not found"],
  ["カテゴリが見つかりません", "Category not found"],
  ["カテゴリが正しくありません", "The category is not valid"],
  ["買い物メモが見つかりません", "Shopping item not found"],
  ["状態が正しくありません", "The status is not valid"],
  ["通知が見つかりません", "Notification not found"],
  ["金額は0〜{max}の整数（円）で指定してください", "Price must be a whole number of yen from 0 to {max}"],
  ["購入日は今日以前の YYYY-MM-DD で指定してください", "Purchase date must be today or earlier, in YYYY-MM-DD format"],
  ["金額（単価 × 数量）が大きすぎます", "The amount (unit price × quantity) is too large"],
  ["costume は必須です", "costume is required"],
  ["costume が正しくありません", "costume is not valid"],
  ["この機能は利用できません", "This feature is not available"],

  // ── 稟議 ──
  ["申請が見つかりません", "Request not found"],
  ["自分の申請は、自分では承認・却下できません", "You can't approve or reject your own request"],
  ["この申請は、すでに承認または却下されています", "This request was already approved or rejected"],
  ["品名は1〜{max}文字で入力してください", "Item name must be 1 to {max} characters"],
  ["予定金額は1円以上{max}円以下の整数で入力してください", "Amount must be a whole number from ¥1 to ¥{max}"],
  ["購入の理由は1〜{max}文字で入力してください", "Reason must be 1 to {max} characters"],
  ["コメントは文字列で入力してください", "Comment must be text"],
  ["コメントは{max}文字以内で入力してください", "Comment must be {max} characters or fewer"],

  // ── お得情報・出費 ──
  ["サイト名は1〜{max}文字で入力してください", "Site name must be 1 to {max} characters"],
  ["アイコンは絵文字1つ（最大{max}文字）で指定してください", "Icon must be a single emoji (up to {max} characters)"],
  ["URL は http:// か https:// で始まる正しい形式で入力してください（500文字まで）", "URL must be valid and start with http:// or https:// (up to 500 characters)"],
  ["この URL はすでに登録されています", "This URL is already saved"],
  ["登録できるサイトは{max}件までです。使わないものを削除してください", "You can save up to {max} sites. Please delete ones you don't use"],
  ["サイトが見つかりません", "Site not found"],
  ["月は YYYY-MM の形式で指定してください（例: 2026-12）", "Month must be in YYYY-MM format (e.g. 2026-12)"],

  // ── 防災 ──
  ["人数は{min}〜{max}の整数で指定してください", "Number of people must be a whole number from {min} to {max}"],
  ["目標日数は{min}〜{max}の整数で指定してください", "Target days must be a whole number from {min} to {max}"],
  ["人数か目標日数を指定してください", "Please specify the number of people or the target days"],
  ["持ち物の名前は1〜{max}文字で入力してください", "Item name must be 1 to {max} characters"],
  ["持ち物が見つかりません", "Checklist item not found"],
  ["名前かチェックの状態を指定してください", "Please specify a name or the checked state"],
  ["チェックの状態は true / false で指定してください", "The checked state must be true or false"],

  // ── レシート読み取り ──
  ["読み取りが混み合っています。少し待ってからもう一度お試しください", "Receipt scanning is busy. Please wait a moment and try again"],
  ["画像データが必要です", "An image is required"],
  ["対応している画像形式は PNG と JPEG です", "Supported image formats are PNG and JPEG"],
  ["画像が大きすぎます（6MBまで）", "The image is too large (up to 6 MB)"],
  ["画像として読み取れません。PNG か JPEG を選んでください", "This file can't be read as an image. Please choose a PNG or JPEG"],
  ["画像の解像度が高すぎます。小さくしてからお試しください", "The image resolution is too high. Please make it smaller and try again"],
  ["文字の読み取りに失敗しました。もう一度お試しください", "Couldn't read the text. Please try again"],
  ["corrections は配列で指定してください", "corrections must be an array"],
  ["一度に保存できるのは{max}件までです", "You can save up to {max} corrections at a time"],
  ["original_text と corrected_name は文字列で指定してください", "original_text and corrected_name must be strings"],
  ["読み取られた文字は1〜{max}文字で指定してください", "The scanned text must be 1 to {max} characters"],
  ["品名は1〜{max}文字で指定してください", "Item name must be 1 to {max} characters"],
  ["category_id の形式が正しくありません", "category_id has an invalid format"],

  // ── 共通のエラー ──
  ["送信するデータが大きすぎます", "The data you sent is too large"],
  ["リクエストの形式が正しくありません", "The request format is not valid"],
  ["処理に失敗しました。時間をおいて、もう一度お試しください。", "Something went wrong. Please try again in a moment"],
  ["リクエストが多すぎます。少し待ってからお試しください", "Too many requests. Please wait a moment and try again"],
  ["ログインの失敗が続いています。15分ほど待ってからお試しください", "Too many failed sign-in attempts. Please try again in about 15 minutes"],
  ["登録の回数が多すぎます。しばらく待ってからお試しください", "Too many sign-ups. Please try again later"],
  ["読み取りの回数が多すぎます。少し待ってからお試しください", "Too many scans. Please wait a moment and try again"],
];

const exact = new Map<string, string>();
const patterns: { regex: RegExp; names: string[]; en: string }[] = [];

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

for (const [ja, en] of ENTRIES) {
  if (!/\{\w+\}/.test(ja)) {
    exact.set(ja, en);
    continue;
  }
  // 「{name}」の部分を、任意の文字（最短）に置き換えた正規表現にする
  const names: string[] = [];
  const source = ja
    .split(/(\{\w+\})/)
    .map((part) => {
      const m = /^\{(\w+)\}$/.exec(part);
      if (!m) return escapeRegExp(part);
      names.push(m[1]);
      return "(.+?)";
    })
    .join("");
  patterns.push({ regex: new RegExp(`^${source}$`), names, en });
}

/** 辞書の項目（日本語の文）の一覧。テストで、日本語と英語の `{}` が同じかを確かめるのに使う */
export const MESSAGE_ENTRIES = ENTRIES;

/** 日本語のエラーの文を、英語にする。辞書にない文は、そのまま返す */
export function translateMessage(ja: string): string {
  const hit = exact.get(ja);
  if (hit !== undefined) return hit;

  for (const { regex, names, en } of patterns) {
    const m = regex.exec(ja);
    if (!m) continue;
    const values: Record<string, string> = {};
    names.forEach((name, i) => {
      // 項目名（アイテム名など）は英語にする。数字や、辞書にない文字は、そのまま
      values[name] = exact.get(m[i + 1]) ?? m[i + 1];
    });
    return en.replace(/\{(\w+)\}/g, (whole, name: string) => values[name] ?? whole);
  }
  return ja;
}
