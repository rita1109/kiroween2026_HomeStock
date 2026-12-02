import { test } from "node:test";
import assert from "node:assert/strict";
import { FAILURE_WINDOW_MS, MAX_FAILURES_IN_WINDOW, recordFailure } from "./verify-project.mjs";

const T0 = Date.parse("2026-12-02T10:00:00Z");

test("失敗が上限に達するまでは打ち切らない", () => {
  let state = {};
  for (let i = 1; i < MAX_FAILURES_IN_WINDOW; i += 1) {
    const r = recordFailure(state, T0 + i * 1000);
    assert.equal(r.giveUp, false);
    assert.equal(r.count, i);
    state = r.state;
  }
});

test("上限に達したら打ち切る（コードが変わって何度失敗しても数え続ける）", () => {
  let state = {};
  let last;
  for (let i = 0; i < MAX_FAILURES_IN_WINDOW; i += 1) {
    last = recordFailure(state, T0 + i * 60 * 1000);
    state = last.state;
  }
  assert.equal(last.giveUp, true);
  assert.equal(last.count, MAX_FAILURES_IN_WINDOW);
});

test("時間枠を過ぎた古い失敗は数えない", () => {
  const old = recordFailure(recordFailure({}, T0).state, T0 + 1000).state;
  const r = recordFailure(old, T0 + FAILURE_WINDOW_MS + 5000);
  assert.equal(r.count, 1);
  assert.equal(r.giveUp, false);
});

test("渡した状態を書き換えない", () => {
  const state = { passedFingerprint: "abc", failures: [] };
  recordFailure(state, T0);
  assert.deepEqual(state, { passedFingerprint: "abc", failures: [] });
});
