import { readFileSync } from "node:fs";

export interface CategoryConfig {
  name: string;
  icon: string;
  /** OCRでアイテム名からカテゴリを推定するためのキーワード（アプリごとに設定） */
  keywords?: string[];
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
}

export interface AppConfig {
  appId: string;
  appName: string;
  appIcon: string;
  description: string;
  categories: CategoryConfig[];
  alertRules: AlertRules;
  features: Features;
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
