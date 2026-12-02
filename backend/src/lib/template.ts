/** セリフのテンプレートを扱う純粋関数（config に依存しない） */

type Vars = Record<string, string | number>;

/** `{days}` などのプレースホルダーを埋める。知らない名前はそのまま残す */
export function fillTemplate(template: string, vars: Vars): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => (key in vars ? String(vars[key]) : whole));
}

/** 候補から 1 つ選んで埋める。候補が空なら null（random はテスト用に差し替えられる） */
export function pickMessage(
  candidates: string[] | undefined,
  vars: Vars = {},
  random: () => number = Math.random
): string | null {
  if (!candidates || candidates.length === 0) return null;
  const index = Math.min(candidates.length - 1, Math.floor(random() * candidates.length));
  return fillTemplate(candidates[index], vars);
}
