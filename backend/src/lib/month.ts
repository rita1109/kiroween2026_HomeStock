/**
 * 月（`YYYY-MM`）と日付（`YYYY-MM-DD`）の扱い。純粋関数で、DB や HTTP には依存しない。
 *
 * 「今月」「今日」は、サーバーの時刻ではなく、アプリの利用地域のタイムゾーンで決める。
 * サーバー（コンテナ）は UTC で動くことが多く、そのままだと日本時間の月初の朝（UTC では前月末）に
 * 買い物を登録すると、前の月の出費になってしまうため。
 */

export const DEFAULT_TIME_ZONE = "Asia/Tokyo";
const MIN_YEAR = 2000;
const MAX_YEAR = 2100;
const PERIOD_PATTERN = /^(\d{4})-(0[1-9]|1[0-2])$/;
const DATE_PATTERN = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

export function appTimeZone(): string {
  return process.env.APP_TIMEZONE || DEFAULT_TIME_ZONE;
}

const pad = (n: number): string => String(n).padStart(2, "0");

/** `YYYY-MM` を年と月に分ける。形式や範囲が正しくなければ null */
export function parsePeriod(period: unknown): { year: number; month: number } | null {
  if (typeof period !== "string") return null;
  const m = PERIOD_PATTERN.exec(period);
  if (!m) return null;
  const year = Number(m[1]);
  if (year < MIN_YEAR || year > MAX_YEAR) return null;
  return { year, month: Number(m[2]) };
}

export function formatPeriod(year: number, month: number): string {
  return `${year}-${pad(month)}`;
}

/** 前の月。年をまたぐ（2026-01 の前月は 2025-12） */
export function previousPeriod(period: string): string {
  const p = parsePeriod(period);
  if (!p) throw new Error(`月の形式が正しくありません: ${period}`);
  return p.month === 1 ? formatPeriod(p.year - 1, 12) : formatPeriod(p.year, p.month - 1);
}

/** `[from, to)` の範囲（from は月初、to は翌月初）。集計は `>= from AND < to` で行う */
export function periodRange(period: string): { from: string; to: string } {
  const p = parsePeriod(period);
  if (!p) throw new Error(`月の形式が正しくありません: ${period}`);
  const next = p.month === 12 ? { year: p.year + 1, month: 1 } : { year: p.year, month: p.month + 1 };
  return { from: `${formatPeriod(p.year, p.month)}-01`, to: `${formatPeriod(next.year, next.month)}-01` };
}

/** 指定したタイムゾーンでの、その時刻の日付（YYYY-MM-DD） */
export function dateInTimeZone(now: Date, timeZone: string = appTimeZone()): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** 指定したタイムゾーンでの、その時刻の月（YYYY-MM） */
export function currentPeriod(now: Date, timeZone: string = appTimeZone()): string {
  return dateInTimeZone(now, timeZone).slice(0, 7);
}

/**
 * 日付の文字列（YYYY-MM-DD）が、実在する日付で、2000年以降、今日より後でなければ、そのまま返す。
 * そうでなければ null。
 */
export function validDate(value: unknown, today: string): string | null {
  if (typeof value !== "string") return null;
  const m = DATE_PATTERN.exec(value);
  if (!m) return null;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (year < MIN_YEAR) return null;
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null; // 2月30日など
  return value <= today ? value : null;
}
