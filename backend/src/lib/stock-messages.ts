import { dataLabels, localizedConfig, type StockScreenMessages } from "../config/app-config.js";
import { currentLang } from "./lang.js";
import { levelOf, type SufficiencyResult } from "./sufficiency.js";
import { pickMessage } from "./template.js";

/**
 * 備蓄の画面で Kiro が話すセリフ。文面は config（kiro.stockScreens）のテンプレートから選ぶ。
 * テンプレートが無いアプリでは null を返す（画面はセリフなしで表示する）。
 * 言語は、いまのリクエストに合わせる（英語のときは、messages.en.json の文面）。
 */

const screens = (): StockScreenMessages | undefined => localizedConfig().kiro.stockScreens;

/** セリフに入れるカテゴリ名。DB には日本語で保存されているので、英語のときは英語の名前にする */
const labelOf = (name: string): string => (currentLang() === "en" ? dataLabels()[name] ?? name : name);

export function settingsMessage(random?: () => number): string | null {
  return pickMessage(screens()?.settings, {}, random);
}

export function sufficiencyMessage(result: SufficiencyResult, random?: () => number): string | null {
  const s = screens()?.sufficiency;
  if (!s) return null;
  if (!result.overall) return pickMessage(s.empty, {}, random);
  const level = levelOf(result.overall.ratio);
  return pickMessage(s[level], { days: result.overall.days_covered, weakest: labelOf(result.overall.weakest) }, random);
}

export function checklistMessage(checked: number, total: number, random?: () => number): string | null {
  const c = screens()?.checklist;
  if (!c) return null;
  if (total === 0) return pickMessage(c.empty, {}, random);
  if (checked >= total) return pickMessage(c.complete, {}, random);
  return pickMessage(c.progress, { remaining: total - checked }, random);
}
