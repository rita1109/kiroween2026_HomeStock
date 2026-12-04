import { test } from "node:test";
import assert from "node:assert/strict";
import { parseNdjsonChunk } from "../../frontend/src/lib/ndjson.ts";

test("完全な行を、順番に取り出す", () => {
  const r = parseNdjsonChunk("", '{"type":"progress","value":0.1}\n{"type":"progress","value":0.5}\n');
  assert.deepEqual(r.events, [
    { type: "progress", value: 0.1 },
    { type: "progress", value: 0.5 },
  ]);
  assert.equal(r.rest, "");
});

test("行の途中で切れて届いたら、残りを持ち越して、次の塊とつなげる", () => {
  const first = parseNdjsonChunk("", '{"type":"progress","val');
  assert.deepEqual(first.events, []);
  assert.equal(first.rest, '{"type":"progress","val');
  const second = parseNdjsonChunk(first.rest, 'ue":0.9}\n{"type":"result","items":[]}\n');
  assert.deepEqual(second.events, [{ type: "progress", value: 0.9 }, { type: "result", items: [] }]);
  assert.equal(second.rest, "");
});

test("日本語（複数バイトの文字）を含む行も読める", () => {
  const r = parseNdjsonChunk("", '{"type":"result","items":[{"name":"牛乳 1L"}]}\n');
  assert.deepEqual(r.events, [{ type: "result", items: [{ name: "牛乳 1L" }] }]);
});

test("空行・壊れた行は読み飛ばし、あとの行は読む", () => {
  const r = parseNdjsonChunk("", '\n   \nnot json\n{"type":"result","items":[]}\n');
  assert.deepEqual(r.events, [{ type: "result", items: [] }]);
});

test("末尾に改行がない最後の行は、次の塊まで持ち越す（まだ完全ではない）", () => {
  const r = parseNdjsonChunk("", '{"type":"result","items":[]}');
  assert.deepEqual(r.events, []);
  assert.equal(r.rest, '{"type":"result","items":[]}');
  // ストリームの終わりで、残りを改行つきで渡せば、読み取れる
  assert.deepEqual(parseNdjsonChunk(r.rest, "\n").events, [{ type: "result", items: [] }]);
});

test("CRLF の改行でも読める", () => {
  assert.deepEqual(parseNdjsonChunk("", '{"a":1}\r\n{"a":2}\r\n').events, [{ a: 1 }, { a: 2 }]);
});
