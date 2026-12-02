import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import pool from "../config/database.js";

/**
 * 小さなマイグレーション実行処理。
 *
 * `init.sql` は「空のデータベースの初回起動時」にしか実行されないため、動いているデータベースの
 * スキーマを変えるには別の仕組みが要る。`migrations/NNN_名前.sql` を番号順に実行し、
 * 適用済みを `schema_migrations` に記録する。バックエンドの起動時に呼ぶので、開発DBにも本番DBにも、
 * データを消さずに反映できる。
 *
 * - 各ファイルは 1 つのトランザクションで実行する（途中で失敗したら、そのファイルは何も反映しない）
 * - 複数のバックエンドが同時に起動しても、アドバイザリロックで 1 つずつ実行する
 * - 新しい DB は init.sql で最新の形になるが、マイグレーションも（何度実行しても安全な書き方なので）そのまま通る
 *
 * 手動実行: `npm run migrate`
 */

const MIGRATIONS_DIR = new URL("./migrations/", import.meta.url);
const LOCK_ID = 727274;
const FILE_PATTERN = /^\d{3}_[\w-]+\.sql$/;

/** 未適用のマイグレーションを、番号順で返す（純粋関数） */
export function pendingMigrations(files: string[], applied: Iterable<string>): string[] {
  const done = new Set(applied);
  return files.filter((f) => FILE_PATTERN.test(f) && !done.has(f)).sort();
}

export async function runMigrations(log: (message: string) => void = console.log): Promise<string[]> {
  const client = await pool.connect();
  const appliedNow: string[] = [];
  try {
    await client.query("SELECT pg_advisory_lock($1)", [LOCK_ID]);
    await client.query(
      `CREATE TABLE IF NOT EXISTS schema_migrations (
         name VARCHAR(255) PRIMARY KEY,
         applied_at TIMESTAMP DEFAULT NOW()
       )`
    );
    const done = await client.query("SELECT name FROM schema_migrations");
    const files = await readdir(MIGRATIONS_DIR);

    for (const file of pendingMigrations(files, done.rows.map((r) => r.name as string))) {
      const sql = await readFile(new URL(file, MIGRATIONS_DIR), "utf8");
      try {
        await client.query("BEGIN");
        await client.query(sql);
        await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [file]);
        await client.query("COMMIT");
      } catch (err) {
        await client.query("ROLLBACK").catch(() => undefined);
        throw new Error(`マイグレーション ${file} に失敗しました: ${err instanceof Error ? err.message : err}`);
      }
      appliedNow.push(file);
      log(`マイグレーションを適用: ${file}`);
    }
    return appliedNow;
  } finally {
    await client.query("SELECT pg_advisory_unlock($1)", [LOCK_ID]).catch(() => undefined);
    client.release();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  runMigrations()
    .then((applied) => {
      console.log(applied.length === 0 ? "適用するマイグレーションはありません" : `${applied.length} 件を適用しました`);
      return pool.end();
    })
    .catch((err) => {
      console.error(err instanceof Error ? err.message : err);
      process.exit(1);
    });
}
