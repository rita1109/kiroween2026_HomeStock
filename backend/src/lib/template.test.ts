import { test } from "node:test";
import assert from "node:assert/strict";
import { fillTemplate, pickMessage } from "./template.js";

test("プレースホルダーを埋める。知らない名前はそのまま残す", () => {
  assert.equal(fillTemplate("{weakest}が{days}日分", { weakest: "水", days: 2.5 }), "水が2.5日分");
  assert.equal(fillTemplate("あと{remaining}個、{other}", { remaining: 3 }), "あと3個、{other}");
});

test("候補から選んで埋める。乱数で選ぶ位置が変わる", () => {
  const list = ["A{n}", "B{n}", "C{n}"];
  assert.equal(pickMessage(list, { n: 1 }, () => 0), "A1");
  assert.equal(pickMessage(list, { n: 1 }, () => 0.5), "B1");
  assert.equal(pickMessage(list, { n: 1 }, () => 0.999), "C1");
});

test("候補が無いときは null", () => {
  assert.equal(pickMessage(undefined), null);
  assert.equal(pickMessage([]), null);
});
