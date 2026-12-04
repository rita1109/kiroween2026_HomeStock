import client from "./client";
import { tr } from "../i18n";

export interface ExpenseTopItem {
  name: string;
  /** 合計金額（単価 × 数量） */
  price: number;
  quantity: number;
  category: string | null;
  /** YYYY-MM-DD */
  date: string;
}

export interface ExpenseSummary {
  /** YYYY-MM */
  period: string;
  total: number;
  count: number;
  previous: { period: string; total: number };
  /** rate は前月が 0 円のとき null（0〜1 の小数。0.273 なら 27.3%） */
  change: { amount: number; rate: number | null };
  top: ExpenseTopItem[];
  kiro_message: string | null;
}

export interface ExpenseCategory {
  name: string;
  amount: number;
  /** 0〜1 */
  ratio: number;
}

export interface ExpenseByCategory {
  period: string;
  total: number;
  categories: ExpenseCategory[];
}

export async function getExpenseSummary(period?: string): Promise<ExpenseSummary> {
  const { data } = await client.get<ExpenseSummary>("/api/expenses/summary", { params: period ? { period } : {} });
  return data;
}

export async function getExpensesByCategory(period?: string): Promise<ExpenseByCategory> {
  const { data } = await client.get<ExpenseByCategory>("/api/expenses/by-category", { params: period ? { period } : {} });
  return data;
}

export const formatYen = (amount: number): string => `¥${amount.toLocaleString("ja-JP")}`;

/** 月（YYYY-MM）を前後に動かす。年をまたぐ（2026-12 の翌月は 2027-01） */
export function shiftPeriod(period: string, delta: number): string {
  const [year, month] = period.split("-").map(Number);
  const index = year * 12 + (month - 1) + delta;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}

/** 「2026年12月」の形式 */
export function periodLabel(period: string): string {
  const [year, month] = period.split("-").map(Number);
  return tr("{year}年{month}月", { year, month });
}

/** 今月（YYYY-MM）。端末のタイムゾーンで決める */
export function thisMonth(now: Date = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}
