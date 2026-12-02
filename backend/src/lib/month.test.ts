import { test } from "node:test";
import assert from "node:assert/strict";
import { currentPeriod, dateInTimeZone, parsePeriod, periodRange, previousPeriod, validDate } from "./month.js";

test("月の形式を検証する（要件2-4）", () => {
  assert.deepEqual(parsePeriod("2026-12"), { year: 2026, month: 12 });
  for (const bad of ["2026-13", "2026-00", "2026-1", "26-12", "2026/12", "2026-12-01", "", " 2026-12", "1999-12", "2101-01", null, undefined, 202612]) {
    assert.equal(parsePeriod(bad), null, `不正なはず: ${String(bad)}`);
  }
});

test("月の範囲は [月初, 翌月初)。12月は翌年1月になる", () => {
  assert.deepEqual(periodRange("2026-12"), { from: "2026-12-01", to: "2027-01-01" });
  assert.deepEqual(periodRange("2026-02"), { from: "2026-02-01", to: "2026-03-01" });
});

test("前月は年をまたぐ", () => {
  assert.equal(previousPeriod("2026-01"), "2025-12");
  assert.equal(previousPeriod("2026-12"), "2026-11");
});

test("不正な月を範囲や前月に渡すと例外", () => {
  assert.throws(() => periodRange("2026-13"));
  assert.throws(() => previousPeriod("abc"));
});

test("「今月」は UTC ではなく指定したタイムゾーンで決まる", () => {
  // UTC では 11月30日 23:30 だが、日本時間ではすでに 12月1日 08:30
  const instant = new Date("2026-11-30T23:30:00Z");
  assert.equal(dateInTimeZone(instant, "UTC"), "2026-11-30");
  assert.equal(dateInTimeZone(instant, "Asia/Tokyo"), "2026-12-01");
  assert.equal(currentPeriod(instant, "UTC"), "2026-11");
  assert.equal(currentPeriod(instant, "Asia/Tokyo"), "2026-12");
});

test("日付の検証: 実在する日付で、今日以前のものだけ通す", () => {
  assert.equal(validDate("2026-11-15", "2026-12-02"), "2026-11-15");
  assert.equal(validDate("2026-12-02", "2026-12-02"), "2026-12-02");
  assert.equal(validDate("2026-12-03", "2026-12-02"), null); // 未来
  assert.equal(validDate("2026-02-30", "2026-12-02"), null); // 実在しない
  assert.equal(validDate("2026-2-3", "2026-12-02"), null);
  assert.equal(validDate("1999-12-31", "2026-12-02"), null);
  assert.equal(validDate(20261115, "2026-12-02"), null);
  assert.equal(validDate("2024-02-29", "2026-12-02"), "2024-02-29"); // うるう日
});
