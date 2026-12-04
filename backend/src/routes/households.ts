import { Router } from "express";
import crypto from "node:crypto";
import pool from "../config/database.js";
import { authMiddleware } from "../middleware/auth.js";
import { appConfig } from "../config/app-config.js";
import { fail, asyncHandler } from "../lib/errors.js";
import { findHouseholdId } from "../lib/app-household.js";
import { requireText, requireUuidParam } from "../lib/validate.js";

const router = Router();

// All routes require authentication
router.use(authMiddleware);
router.param("id", requireUuidParam);

function generateInviteCode(): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let code = "";
  const bytes = crypto.randomBytes(8);
  for (let i = 0; i < 8; i++) {
    code += chars[bytes[i] % chars.length];
  }
  return code;
}

// POST /api/households - create household
router.post("/", asyncHandler(async (req, res) => {
  const name = requireText(req.body?.name, "世帯名", 100, "name");
  const userId = req.userId!;

  // このアプリの世帯にすでに所属していないか（別のアプリの世帯には、同時に所属できる）
  if (await findHouseholdId(pool, userId, appConfig.appId)) {
    fail("CONFLICT", "既に世帯に所属しています");
  }

  const inviteCode = generateInviteCode();

  // Start transaction
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // Create household
    const householdResult = await client.query(
      `INSERT INTO households (name, app_id, invite_code, created_by)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [name, appConfig.appId, inviteCode, userId]
    );
    const household = householdResult.rows[0];

    // Add creator as owner
    await client.query(
      `INSERT INTO household_members (household_id, user_id, role)
       VALUES ($1, $2, 'owner')`,
      [household.id, userId]
    );

    // Create default categories from app config
    for (let i = 0; i < appConfig.categories.length; i++) {
      const cat = appConfig.categories[i];
      await client.query(
        `INSERT INTO categories (household_id, name, icon, sort_order)
         VALUES ($1, $2, $3, $4)`,
        [household.id, cat.name, cat.icon, i]
      );
    }

    await client.query("COMMIT");

    res.status(201).json({ success: true, data: household });
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}));

// GET /api/households/:id - get household info with members
router.get("/:id", asyncHandler(async (req, res) => {
  const { id } = req.params;
  const userId = req.userId!;

  // Verify user belongs to this household
  const memberCheck = await pool.query(
    "SELECT id FROM household_members WHERE household_id = $1 AND user_id = $2",
    [id, userId]
  );
  if (memberCheck.rows.length === 0) {
    fail("FORBIDDEN", "この世帯へのアクセス権がありません");
  }

  // Get household
  const householdResult = await pool.query(
    "SELECT * FROM households WHERE id = $1",
    [id]
  );
  if (householdResult.rows.length === 0) {
    fail("NOT_FOUND", "世帯が見つかりません");
  }

  // Get members
  const membersResult = await pool.query(
    `SELECT hm.id, hm.role, hm.joined_at, u.id AS user_id, u.email, u.name
     FROM household_members hm
     JOIN users u ON u.id = hm.user_id
     WHERE hm.household_id = $1
     ORDER BY hm.joined_at`,
    [id]
  );

  res.json({
    success: true,
    data: {
      ...householdResult.rows[0],
      members: membersResult.rows,
    },
  });
}));

// POST /api/households/join - join by invite code
router.post("/join", asyncHandler(async (req, res) => {
  // 招待コードは短い英数字。文字列でない値や長すぎる値は、DB に渡さずに無効として返す
  const invite_code = requireText(req.body?.invite_code, "招待コード", 20, "invite_code");
  const userId = req.userId!;

  // このアプリの世帯にすでに所属していないか（別のアプリの世帯には、同時に所属できる）
  if (await findHouseholdId(pool, userId, appConfig.appId)) {
    fail("CONFLICT", "既に世帯に所属しています");
  }

  // Find household by invite code
  const householdResult = await pool.query(
    "SELECT * FROM households WHERE invite_code = $1",
    [invite_code]
  );
  if (householdResult.rows.length === 0) {
    fail("NOT_FOUND", "招待コードが無効です");
  }

  const household = householdResult.rows[0];

  // 別のアプリの世帯には参加できない（カテゴリや在庫の形がアプリごとに違うため）
  if (household.app_id !== appConfig.appId) {
    fail("VALIDATION_ERROR", "この招待コードは、別のアプリの世帯のものです。招待してくれた人に、このアプリの招待コードを聞いてください");
  }

  // Add user as member。ダブルタップなどで同時に 2 回届いても、2 回目が 500 にならないようにする
  await pool.query(
    `INSERT INTO household_members (household_id, user_id, role)
     VALUES ($1, $2, 'member')
     ON CONFLICT (household_id, user_id) DO NOTHING`,
    [household.id, userId]
  );

  res.json({ success: true, data: household });
}));

// GET /api/households/:id/qr - return invite URL for QR code generation
router.get("/:id/qr", asyncHandler(async (req, res) => {
  const { id } = req.params;
  const userId = req.userId!;

  // Verify user belongs to this household
  const memberCheck = await pool.query(
    "SELECT id FROM household_members WHERE household_id = $1 AND user_id = $2",
    [id, userId]
  );
  if (memberCheck.rows.length === 0) {
    fail("FORBIDDEN", "この世帯へのアクセス権がありません");
  }

  const householdResult = await pool.query(
    "SELECT invite_code FROM households WHERE id = $1",
    [id]
  );
  if (householdResult.rows.length === 0) {
    fail("NOT_FOUND", "世帯が見つかりません");
  }

  const inviteCode = householdResult.rows[0].invite_code;
  const inviteUrl = `${process.env.FRONTEND_URL || "http://localhost:5173"}/join?code=${inviteCode}`;

  res.json({
    success: true,
    data: {
      invite_code: inviteCode,
      invite_url: inviteUrl,
    },
  });
}));

export default router;
