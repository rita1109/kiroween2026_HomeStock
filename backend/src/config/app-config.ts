import { existsSync, readFileSync } from "node:fs";
import { currentLang, type Lang } from "../lib/lang.js";
import { mergeOverlay } from "../lib/overlay.js";

export interface CategoryConfig {
  name: string;
  icon: string;
  /** OCRでアイテム名からカテゴリを推定するためのキーワード（アプリごとに設定） */
  keywords?: string[];
  /**
   * 1人が1日に必要な量（`unit` の個数）。備蓄充足率の計算に使う。
   * 未設定のカテゴリは充足率の計算から除く。
   */
  perPersonPerDay?: number;
  /** 数量の単位（例: "本(500ml)"、"食"）。数量はこの単位の個数として入力する */
  unit?: string;
}

/** 避難袋チェックリストの設定 */
export interface ChecklistConfig {
  /** 世帯が初めて防災設定を作るときに、一度だけ追加する持ち物 */
  defaults: string[];
}

export interface AlertRules {
  lowStock: { enabled: boolean; threshold: number };
  expiry: { enabled: boolean; daysBeforeWarning: number };
  sufficiency?: { enabled: boolean; targetDays: number };
  approvalThreshold?: number;
}

export interface Features {
  costTracking: boolean;
  dealLinks: boolean;
  personCalculation: boolean;
  checklist: boolean;
  offline: boolean;
  shoppingMemo?: boolean;
  purchaseApproval?: boolean;
}

export interface KiroConfig {
  personality: string;
  greetings: string[];
  expiryWarnings: string[];
  lowStockWarnings: string[];
  allGood: string[];
  trivia?: {
    daily?: { month: number; day: number; message: string }[];
    tips?: string[];
  };
  /** 備蓄充足率・避難袋チェックリストの画面で出すセリフ（機能が有効なアプリだけ設定する） */
  stockScreens?: StockScreenMessages;
  /** 出費サマリー画面で出すセリフ（features.costTracking が有効なアプリだけ設定する） */
  expenseScreens?: ExpenseScreenMessages;
  /** お得情報の画面で出すセリフ（features.dealLinks が有効なアプリだけ設定する） */
  dealScreens?: { empty: string[]; hasSites?: string[] };
  /**
   * 稟議のセリフ（features.purchaseApproval が有効なアプリだけ設定する）。
   * suggest: 高額な買い物を登録するときの提案。pending: 承認待ちがあるとき（`{count}`）。empty: 申請がまだないとき
   */
  approvalScreens?: { suggest: string[]; pending: string[]; empty: string[] };
}

/**
 * 出費サマリーのセリフのテンプレート。
 * `{total}`（今月の合計）、`{diff}`（前月との差の金額）、`{rate}`（増減率の%）を埋めて返す。
 */
export interface ExpenseScreenMessages {
  /** その月に記録がないとき */
  empty: string[];
  /** 前月に記録がなく、比べられないとき */
  noPrevious: string[];
  increase: string[];
  decrease: string[];
  /** 前月と同じ金額のとき */
  steady: string[];
}

/**
 * 画面ごとのセリフのテンプレート。`{days}` `{weakest}` `{remaining}` を埋めて返す。
 */
export interface StockScreenMessages {
  settings?: string[];
  /** 充足率の高さ別。high: 80%以上、mid: 50〜79%、low: 50%未満 */
  sufficiency?: { high: string[]; mid: string[]; low: string[]; empty?: string[] };
  checklist?: { progress: string[]; complete: string[]; empty: string[] };
}

export interface AppConfig {
  appId: string;
  appName: string;
  appIcon: string;
  description: string;
  categories: CategoryConfig[];
  alertRules: AlertRules;
  features: Features;
  /** アプリ情報（manifest）に使う名前と色。ホーム画面に追加したときの見た目になる */
  pwa: { shortName: string; themeColor: string; backgroundColor: string };
  /**
   * 同じアカウントで行き来できる、ほかのアプリの ID（apps/<ID>/）。
   * 名前・アイコンはそのアプリの config.json から読み、URL は環境変数 APP_URLS で渡す。
   * URL が設定されていないアプリは表示されない（単独でも動く）。
   */
  relatedApps: string[];
  /** features.checklist が有効なアプリで設定する */
  checklist?: ChecklistConfig;
  kiro: KiroConfig;
}

function configPath(): string {
  const path = process.env.APP_CONFIG;
  if (!path) {
    throw new Error("APP_CONFIG environment variable is not set");
  }
  return path;
}

function loadAppConfig(): AppConfig {
  const raw = readFileSync(configPath(), "utf-8");
  const config: AppConfig = JSON.parse(raw);
  return config;
}

/**
 * 日本語の設定（config.json）。ロジックと、DB に保存する名前（カテゴリ・避難袋の持ち物）は、こちらを使う。
 * 画面に出す文（アプリ名・説明・セリフ）は、`localizedConfig()` を使う。
 */
export const appConfig = loadAppConfig();

// ── 英語版（messages.en.json）──

/** 英語版の設定ファイル。config.json と同じフォルダにある。無ければ、英語でも日本語のまま */
function loadEnglishOverlay(): unknown {
  const path = configPath().replace(/config\.json$/, "messages.en.json");
  if (!existsSync(path)) return null;
  return JSON.parse(readFileSync(path, "utf-8"));
}

const englishConfig: AppConfig = mergeOverlay(appConfig, loadEnglishOverlay());

/** 画面に出す文（アプリ名・説明・Kiro のセリフ・カテゴリ名など）の設定。言語は、いまのリクエストに合わせる */
export function localizedConfig(lang: Lang = currentLang()): AppConfig {
  return lang === "en" ? englishConfig : appConfig;
}

/** 設定にない、データベース由来の表示名（日本語 → 英語） */
const EXTRA_LABELS: Record<string, string> = {
  未分類: "Uncategorized",
};

/**
 * DB に日本語で保存されている「初期の名前」の、英語の名前（日本語 → 英語）。カテゴリ名・単位・避難袋の持ち物。
 * 画面が、英語のときに表示を置き換えるのに使う（利用者が自分で付けた名前は、ここにないので、そのまま表示される）
 */
export function dataLabels(): Record<string, string> {
  const labels: Record<string, string> = { ...EXTRA_LABELS };
  appConfig.categories.forEach((category, i) => {
    const en = englishConfig.categories[i];
    if (en.name !== category.name) labels[category.name] = en.name;
    if (category.unit && en.unit && en.unit !== category.unit) labels[category.unit] = en.unit;
  });
  appConfig.checklist?.defaults.forEach((name, i) => {
    const en = englishConfig.checklist?.defaults[i];
    if (en && en !== name) labels[name] = en;
  });
  return labels;
}
