import { localizedConfig } from "../config/app-config.js";
import { pickMessage } from "./template.js";

/**
 * 出費サマリーで Kiro が話すセリフ。文面は config（kiro.expenseScreens）のテンプレートから選ぶ。
 * テンプレートが無いアプリでは null を返す。
 */

const yen = (n: number): string => n.toLocaleString("ja-JP");

export function expenseMessage(
  summary: { total: number; count: number; previousTotal: number; changeAmount: number; changeRate: number | null },
  random?: () => number
): string | null {
  const screens = localizedConfig().kiro.expenseScreens;
  if (!screens) return null;
  if (summary.count === 0) return pickMessage(screens.empty, {}, random);
  if (summary.previousTotal === 0 || summary.changeRate === null) {
    return pickMessage(screens.noPrevious, { total: yen(summary.total) }, random);
  }
  const vars = {
    total: yen(summary.total),
    diff: yen(Math.abs(summary.changeAmount)),
    rate: Math.round(Math.abs(summary.changeRate) * 100),
  };
  if (summary.changeAmount > 0) return pickMessage(screens.increase, vars, random);
  if (summary.changeAmount < 0) return pickMessage(screens.decrease, vars, random);
  return pickMessage(screens.steady, vars, random);
}
