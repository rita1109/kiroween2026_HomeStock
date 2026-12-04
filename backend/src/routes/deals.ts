import { Router } from "express";
import type { Request } from "express";
import pool from "../config/database.js";
import { localizedConfig } from "../config/app-config.js";
import { authMiddleware } from "../middleware/auth.js";
import { householdMiddleware } from "../middleware/household.js";
import { createOnce } from "../middleware/idempotency.js";
import { requireFeature } from "../middleware/feature.js";
import { fail, asyncHandler } from "../lib/errors.js";
import { normalizeDealUrl } from "../lib/deal-url.js";
import { pickMessage } from "../lib/template.js";

/**
 * お得情報サイト（features.dealLinks）。世帯で共有する、お気に入りのサイトのリンク集。
 * 無効なアプリでは 404 になる。
 */

const router = Router();

router.use(authMiddleware);
router.use(householdMiddleware);
router.use(requireFeature("dealLinks"));

const MAX_SITES = 30;
const NAME_MAX = 100;
const ICON_MAX_CHARS = 4;
const DEFAULT_ICON = "🛒";
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function listSites(householdId: string, db: Pick<typeof pool, "query"> = pool) {
  const result = await db.query(
    `SELECT id, name, url, icon, created_at
     FROM deal_sites
     WHERE household_id = $1
     ORDER BY created_at, id`,
    [householdId]
  );
  return {
    items: result.rows,
    kiro_message: pickMessage(
      result.rows.length === 0 ? localizedConfig().kiro.dealScreens?.empty : localizedConfig().kiro.dealScreens?.hasSites,
      { count: result.rows.length }
    ),
  };
}

function validName(value: unknown): string {
  const name = typeof value === "string" ? value.trim() : "";
  if (name.length === 0 || name.length > NAME_MAX) {
    fail("VALIDATION_ERROR", `サイト名は1〜${NAME_MAX}文字で入力してください`, { field: "name" });
  }
  return name;
}

function validIcon(value: unknown): string {
  if (value === undefined || value === null || value === "") return DEFAULT_ICON;
  const icon = typeof value === "string" ? value.trim() : "";
  // 絵文字 1 つ程度。長い文字列を入れて表示を崩されないようにする
  if (icon.length === 0 || [...icon].length > ICON_MAX_CHARS) {
    fail("VALIDATION_ERROR", `アイコンは絵文字1つ（最大${ICON_MAX_CHARS}文字）で指定してください`, { field: "icon" });
  }
  return icon;
}

router.get(
  "/",
  asyncHandler(async (req, res) => {
    res.json({ success: true, data: await listSites(req.householdId!) });
  })
);

router.post(
  "/",
  asyncHandler(async (req, res) => {
    await createOnce(req, res, "deals.create", async (client) => {
      const name = validName(req.body?.name);
      const url = normalizeDealUrl(req.body?.url);
      if (!url) {
        fail("VALIDATION_ERROR", "URL は http:// か https:// で始まる正しい形式で入力してください（500文字まで）", { field: "url" });
      }
      const icon = validIcon(req.body?.icon);

      const duplicate = await client.query("SELECT id FROM deal_sites WHERE household_id = $1 AND url = $2", [req.householdId, url]);
      if (duplicate.rowCount && duplicate.rowCount > 0) {
        fail("CONFLICT", "この URL はすでに登録されています");
      }

      // 件数の確認と追加を 1 つの文で行う（同時に追加されても、上限を超えない）
      const inserted = await client.query(
        `INSERT INTO deal_sites (household_id, name, url, icon)
         SELECT $1, $2, $3, $4
         WHERE (SELECT COUNT(*) FROM deal_sites WHERE household_id = $1) < $5
         RETURNING id`,
        [req.householdId, name, url, icon, MAX_SITES]
      );
      if (inserted.rowCount === 0) {
        fail("VALIDATION_ERROR", `登録できるサイトは${MAX_SITES}件までです。使わないものを削除してください`);
      }

      return listSites(req.householdId!, client);
    });
  })
);

function siteId(req: Request): string {
  const id = String(req.params.id);
  if (!UUID_PATTERN.test(id)) fail("NOT_FOUND", "サイトが見つかりません");
  return id;
}

router.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const id = siteId(req);
    const result = await pool.query("DELETE FROM deal_sites WHERE id = $1 AND household_id = $2 RETURNING id", [id, req.householdId]);
    if (result.rowCount === 0) fail("NOT_FOUND", "サイトが見つかりません");
    res.json({ success: true, data: await listSites(req.householdId!) });
  })
);

export default router;
