import { readFileSync } from "node:fs";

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
  /** features.checklist が有効なアプリで設定する */
  checklist?: ChecklistConfig;
  kiro: KiroConfig;
}

function loadAppConfig(): AppConfig {
  const configPath = process.env.APP_CONFIG;
  if (!configPath) {
    throw new Error("APP_CONFIG environment variable is not set");
  }

  const raw = readFileSync(configPath, "utf-8");
  const config: AppConfig = JSON.parse(raw);
  return config;
}

export const appConfig = loadAppConfig();
