import { test } from "node:test";
import assert from "node:assert/strict";
import { pendingMigrations } from "./migrate.js";

test("未適用のものだけを番号順で返す", () => {
  const files = ["002_b.sql", "001_a.sql", "003_c.sql"];
  assert.deepEqual(pendingMigrations(files, ["001_a.sql"]), ["002_b.sql", "003_c.sql"]);
});

test("すべて適用済みなら空", () => {
  assert.deepEqual(pendingMigrations(["001_a.sql"], new Set(["001_a.sql"])), []);
});

test("マイグレーションでないファイルは無視する", () => {
  assert.deepEqual(pendingMigrations(["README.md", "1_a.sql", "001_a.sql", "001_a.sql.bak"], []), ["001_a.sql"]);
});
