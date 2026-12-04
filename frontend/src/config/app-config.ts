// i18n-ignore-file: サーバーから設定が届く前の既定値。届いたあとは、サーバーが言語に合わせた内容を返す
export interface KiroConfig {
  personality: string;
  greetings: string[];
  expiryWarnings: string[];
  lowStockWarnings: string[];
  allGood: string[];
}

export interface AppConfig {
  appId: string;
  appName: string;
  appIcon: string;
  description: string;
  categories: {
    name: string;
    icon: string;
    /** 1人1日あたりの必要量（`unit` の個数）。未設定は充足率の計算から除く */
    perPersonPerDay?: number;
    unit?: string;
  }[];
  /** features.checklist が有効なアプリの避難袋の既定の持ち物（サーバー側で使う） */
  checklist?: { defaults: string[] };
  features: {
    costTracking: boolean;
    dealLinks: boolean;
    personCalculation: boolean;
    checklist: boolean;
    offline: boolean;
    shoppingMemo?: boolean;
    purchaseApproval?: boolean;
  };
  kiro: KiroConfig;
}

/** 同じアカウントで行き来できる、ほかのアプリ（URL が設定されているものだけ返る） */
export interface RelatedApp {
  appId: string;
  appName: string;
  appIcon: string;
  /** ホスト名の部分が `{host}` のことがある（開発環境。画面を開いているホスト名に置き換える） */
  url: string;
}

/** GET /api/config が返す公開設定（セリフ等は含まない） */
export type PublicAppConfig = Pick<
  AppConfig,
  "appId" | "appName" | "appIcon" | "description" | "features"
> & {
  approvalThreshold: number | null;
  relatedApps: RelatedApp[];
  /** 高額な買い物の登録画面で出す、稟議の提案のセリフ（機能が無効なアプリは null） */
  approvalSuggestion: string | null;
  /**
   * DB に日本語で保存されている初期の名前（カテゴリ・避難袋の持ち物）の、英語の名前（日本語 → 英語）。
   * 日本語のときは空。表示には `useDataLabel()` を使う
   */
  labels: Record<string, string>;
  /** 公開設定の取得が終わったか（取得前は、機能が無効なものとして扱われるため、404 を出すのを待つのに使う） */
  loaded: boolean;
};

const defaultConfig: AppConfig = {
  appId: "homestock",
  appName: "おうちストック",
  appIcon: "🏠",
  description: "家庭の在庫をスマートに管理",
  categories: [
    { name: "食べ物", icon: "🍎" },
    { name: "服", icon: "👕" },
    { name: "家具", icon: "🪑" },
    { name: "事務用品", icon: "📎" },
  ],
  features: {
    costTracking: true,
    dealLinks: true,
    personCalculation: false,
    checklist: false,
    offline: false,
  },
  kiro: {
    personality: "friendly_advisor",
    greetings: [
      "今日も在庫チェックしようね！",
      "おかえり！何か買ってきた？",
      "在庫は大丈夫かな？一緒に確認しよう！",
    ],
    expiryWarnings: [
      "{item}の期限が{days}日後だよ！早めに使おう",
      "{item}、もうすぐ期限切れ！今日使っちゃおう",
      "{item}の期限が近いよ。忘れないでね！",
    ],
    lowStockWarnings: [
      "{item}があと{qty}個。そろそろ買い足し時かも",
      "{item}が残り少ないよ！買い物リストに入れておこう",
      "{item}がもうすぐなくなるよ〜",
    ],
    allGood: [
      "在庫バッチリ！いい感じだね 👍",
      "全部揃ってるよ！さすが！",
      "ストック完璧！安心だね ✨",
    ],
  },
};

export default defaultConfig;
