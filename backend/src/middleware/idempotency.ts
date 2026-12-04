import type { Request, Response } from "express";
import type { PoolClient } from "pg";
import pool from "../config/database.js";
import { fail } from "../lib/errors.js";

/** Commit the mutation and its replayable response together, before notifying clients. */
export async function createOnce<T>(
  req: Request,
  res: Response,
  operation: string,
  create: (db: PoolClient) => Promise<T>,
  afterCommit?: (data: T) => void
): Promise<void> {
  const header = req.get("Idempotency-Key");
  const key = header && header.length <= 64 ? header : undefined;
  const scope = JSON.stringify([req.userId, operation]);
  const client = await pool.connect();
  let data: T;
  let replay = false;
  try {
    await client.query("BEGIN");
    let cached;
    if (key) {
      const identity = JSON.stringify([req.householdId, scope, key]);
      await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [identity]);
      const result = await client.query(
        "SELECT scope, response_body FROM idempotency_keys WHERE key = $1 AND household_id = $2 AND scope IN ($3, '')",
        [key, req.householdId, scope]
      );
      cached = result.rows[0];
      if (cached?.scope === "") fail("CONFLICT", "This request predates the update. Check the saved entry before retrying.");
    }
    if (cached) {
      data = JSON.parse(cached.response_body).data;
      replay = true;
    } else {
      data = await create(client);
      if (key) {
        await client.query(
          "INSERT INTO idempotency_keys (key, household_id, scope, status_code, response_body) VALUES ($1, $2, $3, 201, $4)",
          [key, req.householdId, scope, JSON.stringify({ success: true, data })]
        );
      }
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
  if (key && Math.random() < 0.01) {
    pool.query("DELETE FROM idempotency_keys WHERE created_at < NOW() - INTERVAL '7 days'")
      .catch((error: unknown) => console.error("Idempotency cleanup error:", error));
  }
  if (replay) res.setHeader("Idempotent-Replay", "true");
  else afterCommit?.(data);
  res.status(201).json({ success: true, data });
}
