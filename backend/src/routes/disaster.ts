import { Router } from "express";
import type { Request } from "express";
import pool from "../config/database.js";
import { appConfig } from "../config/app-config.js";
import { authMiddleware } from "../middleware/auth.js";
import { householdMiddleware } from "../middleware/household.js";
import { createOnce } from "../middleware/idempotency.js";
import { requireFeature } from "../middleware/feature.js";
import { fail, asyncHandler } from "../lib/errors.js";
import { calculateSufficiency } from "../lib/sufficiency.js";
import { checklistMessage, settingsMessage, sufficiencyMessage } from "../lib/stock-messages.js";

/**
 * 備蓄充足率（personCalculation）と避難袋チェックリスト（checklist）。
 * どちらも config の機能フラグが無効なアプリでは 404 になる。必要量・単位・既定の持ち物は config から読む。
 */

const router = Router();

router.use(authMiddleware);
router.use(householdMiddleware);

const MEMBER_COUNT_RANGE = { min: 1, max: 20 };
const TARGET_DAYS_RANGE = { min: 1, max: 30 };
const CHECKLIST_NAME_MAX = 100;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function emit(req: Request, event: string): void {
  const io = req.app.get("io");
  if (io && req.householdId) io.to(req.householdId).emit(event, {});
}

function integerInRange(value: unknown, range: { min: number; max: number }): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= range.min && value <= range.max;
}

interface DisasterSettings {
  member_count: number;
  target_days: number;
  updated_at: string;
}

/**
 * 世帯の設定を返す。なければ既定値（2人・7日）で作る。
 * 作れたとき（＝この世帯で初めてのとき）だけ、config の既定の持ち物を追加する。
 * 同時に開かれても、ON CONFLICT DO NOTHING により作成は 1 回だけで、持ち物も重複しない。
 */
async function ensureSettings(householdId: string): Promise<DisasterSettings> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const created = await client.query(
      `INSERT INTO household_disaster_settings (household_id)
       VALUES ($1)
       ON CONFLICT (household_id) DO NOTHING
       RETURNING id`,
      [householdId]
    );
    const defaults = appConfig.checklist?.defaults ?? [];
    if (created.rowCount === 1 && appConfig.features.checklist && defaults.length > 0) {
      await client.query(
        `INSERT INTO evacuation_checklist (household_id, name, sort_order)
         SELECT $1, d.name, d.ord
         FROM unnest($2::text[]) WITH ORDINALITY AS d(name, ord)`,
        [householdId, defaults]
      );
    }
    const settings = await client.query(
      `SELECT member_count, target_days, updated_at
       FROM household_disaster_settings
       WHERE household_id = $1`,
      [householdId]
    );
    await client.query("COMMIT");
    return settings.rows[0];
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

// ── 設定 ──────────────────────────────────────────────

router.get(
  "/settings",
  requireFeature("personCalculation"),
  asyncHandler(async (req, res) => {
    const settings = await ensureSettings(req.householdId!);
    res.json({ success: true, data: { ...settings, kiro_message: settingsMessage() } });
  })
);

router.put(
  "/settings",
  requireFeature("personCalculation"),
  asyncHandler(async (req, res) => {
    const { member_count, target_days } = req.body ?? {};

    if (member_count !== undefined && !integerInRange(member_count, MEMBER_COUNT_RANGE)) {
      fail("VALIDATION_ERROR", `人数は${MEMBER_COUNT_RANGE.min}〜${MEMBER_COUNT_RANGE.max}の整数で指定してください`, {
        field: "member_count",
      });
    }
    if (target_days !== undefined && !integerInRange(target_days, TARGET_DAYS_RANGE)) {
      fail("VALIDATION_ERROR", `目標日数は${TARGET_DAYS_RANGE.min}〜${TARGET_DAYS_RANGE.max}の整数で指定してください`, {
        field: "target_days",
      });
    }
    if (member_count === undefined && target_days === undefined) {
      fail("VALIDATION_ERROR", "人数か目標日数を指定してください");
    }

    await ensureSettings(req.householdId!);
    const result = await pool.query(
      `UPDATE household_disaster_settings
       SET member_count = COALESCE($1, member_count),
           target_days = COALESCE($2, target_days),
           updated_at = NOW()
       WHERE household_id = $3
       RETURNING member_count, target_days, updated_at`,
      [member_count ?? null, target_days ?? null, req.householdId]
    );

    emit(req, "disaster:settings");
    res.json({ success: true, data: { ...result.rows[0], kiro_message: settingsMessage() } });
  })
);

// ── 充足率 ────────────────────────────────────────────

router.get(
  "/sufficiency",
  requireFeature("personCalculation"),
  asyncHandler(async (req, res) => {
    const settings = await ensureSettings(req.householdId!);

    // config のカテゴリ名と、世帯のカテゴリ名の一致で在庫を結びつける
    const stock = await pool.query(
      `SELECT c.name, COALESCE(SUM(i.quantity), 0) AS stock
       FROM categories c
       LEFT JOIN items i ON i.category_id = c.id AND i.household_id = $1
       WHERE c.household_id = $1
       GROUP BY c.name`,
      [req.householdId]
    );
    const stockByCategory: Record<string, number> = {};
    for (const row of stock.rows) stockByCategory[row.name] = Number(row.stock);

    const result = calculateSufficiency({
      memberCount: settings.member_count,
      targetDays: settings.target_days,
      categories: appConfig.categories,
      stockByCategory,
    });

    res.json({ success: true, data: { ...result, kiro_message: sufficiencyMessage(result) } });
  })
);

// ── 避難袋チェックリスト ───────────────────────────────

/** 一覧と達成率（GET と、変更系 API の応答で共通） */
async function checklistPayload(householdId: string, db: Pick<typeof pool, "query"> = pool) {
  const result = await db.query(
    `SELECT id, name, is_checked, sort_order
     FROM evacuation_checklist
     WHERE household_id = $1
     ORDER BY sort_order, name`,
    [householdId]
  );
  const items = result.rows as { id: string; name: string; is_checked: boolean; sort_order: number }[];
  const checked = items.filter((i) => i.is_checked).length;
  const total = items.length;
  return {
    items,
    checked,
    total,
    rate: total === 0 ? 0 : Math.round((checked / total) * 10000) / 10000,
    kiro_message: checklistMessage(checked, total),
  };
}

function validateName(value: unknown): string {
  const name = typeof value === "string" ? value.trim() : "";
  if (name.length === 0 || name.length > CHECKLIST_NAME_MAX) {
    fail("VALIDATION_ERROR", `持ち物の名前は1〜${CHECKLIST_NAME_MAX}文字で入力してください`, { field: "name" });
  }
  return name;
}

function checklistId(req: Request): string {
  const id = String(req.params.id);
  if (!UUID_PATTERN.test(id)) fail("NOT_FOUND", "持ち物が見つかりません");
  return id;
}

router.get(
  "/checklist",
  requireFeature("checklist"),
  asyncHandler(async (req, res) => {
    // 初めて開いたときに、既定の持ち物を作る
    await ensureSettings(req.householdId!);
    res.json({ success: true, data: await checklistPayload(req.householdId!) });
  })
);

router.post(
  "/checklist",
  requireFeature("checklist"),
  asyncHandler(async (req, res) => {
    await ensureSettings(req.householdId!);
    await createOnce(req, res, "disaster.create", async (client) => {
      const name = validateName(req.body?.name);
      await client.query(
        `INSERT INTO evacuation_checklist (household_id, name, sort_order)
         VALUES ($1, $2, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM evacuation_checklist WHERE household_id = $1))`,
        [req.householdId, name]
      );
      return checklistPayload(req.householdId!, client);
    }, () => emit(req, "disaster:checklist"));
  })
);

router.put(
  "/checklist/:id",
  requireFeature("checklist"),
  asyncHandler(async (req, res) => {
    const id = checklistId(req);
    const { name, is_checked } = req.body ?? {};

    if (name === undefined && is_checked === undefined) {
      fail("VALIDATION_ERROR", "名前かチェックの状態を指定してください");
    }
    if (is_checked !== undefined && typeof is_checked !== "boolean") {
      fail("VALIDATION_ERROR", "チェックの状態は true / false で指定してください", { field: "is_checked" });
    }
    const newName = name === undefined ? null : validateName(name);

    const result = await pool.query(
      `UPDATE evacuation_checklist
       SET name = COALESCE($1, name),
           is_checked = COALESCE($2, is_checked),
           updated_at = NOW()
       WHERE id = $3 AND household_id = $4
       RETURNING id`,
      [newName, is_checked ?? null, id, req.householdId]
    );
    if (result.rowCount === 0) fail("NOT_FOUND", "持ち物が見つかりません");

    emit(req, "disaster:checklist");
    res.json({ success: true, data: await checklistPayload(req.householdId!) });
  })
);

router.delete(
  "/checklist/:id",
  requireFeature("checklist"),
  asyncHandler(async (req, res) => {
    const id = checklistId(req);
    const result = await pool.query(
      "DELETE FROM evacuation_checklist WHERE id = $1 AND household_id = $2 RETURNING id",
      [id, req.householdId]
    );
    if (result.rowCount === 0) fail("NOT_FOUND", "持ち物が見つかりません");

    emit(req, "disaster:checklist");
    res.json({ success: true, data: await checklistPayload(req.householdId!) });
  })
);

export default router;
