/**
 * 英語の辞書（グループ1: ログイン・登録・設定・レイアウト・共通部品・フック・API）
 */
const en: Record<string, string> = {
  // API のフォールバック（サーバーから文面が来なかったとき）
  "通信できませんでした。接続を確認してから、もう一度お試しください。": "Couldn't connect. Check your connection and try again.",
  "通信できません。接続を確認してから、もう一度お試しください。": "You're offline. Check your connection and try again.",
  "オフラインのため操作できません。通信が戻ってからお試しください。": "You're offline, so this isn't available right now. Try again once you're back online.",
  "文字の読み取りに失敗しました。もう一度お試しください。": "Couldn't read the text. Please try again.",
  "読み取りが途中で終わりました。もう一度お試しください。": "Scanning stopped before it finished. Please try again.",
  "{year}年{month}月": "{year}/{month}",

  // ナビゲーション・レイアウト
  "ホーム": "Home",
  "在庫": "Stock",
  "買い物": "Shopping",
  "通知": "Alerts",
  "設定": "Settings",
  "{name}を開く": "Open {name}",
  "{name}へ": "Go to {name}",
  "切替": "Switch",
  "ユーザー設定": "User settings",
  "📴 オフラインです。最後に取得したデータを表示しています（閲覧のみ）": "📴 You're offline. Showing the last data we loaded (view only).",

  // Kiro
  "Kiro（{costume}）": "Kiro ({costume})",
  "ハロウィン": "Halloween",
  "クリスマス": "Christmas",
  "デフォルト": "Default",
  "読み込み中...": "Loading...",
  "閉じる": "Close",
  "今日まで": "Until today",
  "あと{days}日": "{days} days left",
  "残り{count}個": "{count} left",
  "他 {count}件を表示する": "Show {count} more",

  // 別のアプリからの移動
  "このアカウントでログインしますか？": "Log in with this account?",
  "心当たりがないときは、「やめる」を選んでください。": "If you don't recognize it, choose \"Cancel\".",
  "やめる": "Cancel",
  "ログインする": "Log in",
  "別のアプリからの移動に失敗しました。もう一度お試しください": "Couldn't switch from the other app. Please try again.",
  "移動できませんでした。もう一度お試しください": "Couldn't switch apps. Please try again.",

  // リアルタイム通知（トースト）
  "家族が「{name}」を在庫に追加しました": "A family member added \"{name}\" to your stock",
  "家族から稟議が届きました。承認待ちを確認してください": "You have a new request from your family. Check the pending approvals.",
  "買い物メモに「{name}」が追加されました": "\"{name}\" was added to the shopping list",

  // ログイン・登録
  "ログインに失敗しました。もう一度お試しください。": "Couldn't log in. Please try again.",
  "登録に失敗しました。入力内容を確認してください。": "Couldn't sign up. Please check what you entered.",
  "メールアドレス": "Email",
  "パスワード": "Password",
  "ログイン": "Log in",
  "ログイン中...": "Logging in...",
  "アカウントがない方は": "Don't have an account?",
  "新規登録": "Sign up",
  "{name}に参加しよう": "Join {name}",
  "名前": "Name",
  "表示名": "Display name",
  "8文字以上": "At least 8 characters",
  "登録する": "Sign up",
  "登録中...": "Signing up...",
  "すでにアカウントをお持ちの方は": "Already have an account?",

  // 世帯への参加
  "既に世帯に所属しています。別の世帯に参加するには、現在の世帯を退出してください。": "You already belong to a household. To join another one, leave your current household first.",
  "参加に失敗しました。招待コードが正しいか確認してください。": "Couldn't join. Check that the invite code is correct.",
  "世帯に招待されました": "You've been invited to a household",
  "{name}で家族と在庫を共有しよう": "Share your stock with your family in {name}",
  "招待コードが見つかりません。QRコードを再度スキャンしてください。": "No invite code found. Please scan the QR code again.",
  "参加しました！ホームに移動します…": "You've joined! Taking you home…",
  "参加処理中...": "Joining...",
  "参加するにはログインまたは新規登録が必要です": "Log in or sign up to join",
  "ホームに戻る": "Back to home",

  // 見つからない画面
  "ここには何もないよ… 👻": "Nothing here… 👻",
  "開こうとしたページは、見つからなかったよ。{name}のホームから、もう一度探してみてね。": "We couldn't find the page you tried to open. Try again from the {name} home screen.",

  // 設定
  "設定の保存に失敗しました": "Couldn't save your settings",
  "🎨 背景テーマ": "🎨 Theme",
  "ダーク": "Dark",
  "ライト": "Light",
  "{name}テーマを選択": "Select {name} theme",
  "Kiroの着せ替え": "Kiro's costume",
  "{name}を選択": "Select {name}",
  "👤 ユーザー情報": "👤 Account",
  "家族管理": "Family",
  "カテゴリ管理": "Categories",
  "ログアウト": "Log out",
};

export default en;
