/**
 * 備蓄充足率の計算（純粋関数）。DB や HTTP には依存しない。
 *
 *   必要量    = 1人1日あたりの量 × 人数 × 目標日数
 *   充足率    = min(在庫量 ÷ 必要量, 1)
 *   日数      = 在庫量 ÷ (1人1日あたりの量 × 人数)
 *   全体の率  = 各カテゴリの充足率の平均
 *   全体の日数 = 各カテゴリの日数の最小値（いちばん弱いカテゴリに合わせる）
 *
 * 1人1日あたりの量が未設定のカテゴリは計算から除き、`excluded` に名前を入れる。
 */

export interface SufficiencyCategory {
  name: string;
  icon: string;
  unit?: string;
  perPersonPerDay?: number;
}

export interface SufficiencyInput {
  memberCount: number;
  targetDays: number;
  categories: SufficiencyCategory[];
  /** カテゴリ名 → 在庫の数量の合計（無いカテゴリは 0 とみなす） */
  stockByCategory: Record<string, number>;
}

export interface CategorySufficiency {
  name: string;
  icon: string;
  unit: string | null;
  stock: number;
  required: number;
  /** 0〜1。必要量を超えていても 1 */
  ratio: number;
  days_covered: number;
}

export interface SufficiencyResult {
  member_count: number;
  target_days: number;
  /** 計算できるカテゴリがひとつもないときは null */
  overall: { ratio: number; days_covered: number; weakest: string } | null;
  categories: CategorySufficiency[];
  excluded: string[];
}

/** 画面の色分けの段階。high: 80%以上、mid: 50〜79%、low: 50%未満 */
export type SufficiencyLevel = "high" | "mid" | "low";

export function levelOf(ratio: number): SufficiencyLevel {
  if (ratio >= 0.8) return "high";
  if (ratio >= 0.5) return "mid";
  return "low";
}

const round = (value: number, digits: number): number => {
  const m = 10 ** digits;
  return Math.round(value * m) / m;
};

export function calculateSufficiency(input: SufficiencyInput): SufficiencyResult {
  const { memberCount, targetDays, categories, stockByCategory } = input;
  const computed: CategorySufficiency[] = [];
  const excluded: string[] = [];

  for (const category of categories) {
    const perDay = category.perPersonPerDay;
    if (perDay === undefined || !(perDay > 0)) {
      excluded.push(category.name);
      continue;
    }
    const stock = Math.max(0, stockByCategory[category.name] ?? 0);
    const dailyNeed = perDay * memberCount;
    const required = dailyNeed * targetDays;
    computed.push({
      name: category.name,
      icon: category.icon,
      unit: category.unit ?? null,
      stock,
      required: round(required, 2),
      ratio: round(Math.min(stock / required, 1), 4),
      days_covered: round(stock / dailyNeed, 2),
    });
  }

  let overall: SufficiencyResult["overall"] = null;
  if (computed.length > 0) {
    const weakest = computed.reduce((min, c) => (c.days_covered < min.days_covered ? c : min));
    overall = {
      ratio: round(computed.reduce((sum, c) => sum + c.ratio, 0) / computed.length, 4),
      days_covered: weakest.days_covered,
      weakest: weakest.name,
    };
  }

  return { member_count: memberCount, target_days: targetDays, overall, categories: computed, excluded };
}
