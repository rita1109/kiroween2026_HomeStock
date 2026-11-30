import { Router, Request, Response } from "express";
import crypto from "node:crypto";
import pool from "../config/database.js";
import { authMiddleware } from "../middleware/auth.js";
import { appConfig } from "../config/app-config.js";

const router = Router();

// All routes require authentication
router.use(authMiddleware);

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
router.post("/", async (req: Request, res: Response) => {
  try {
    const { name } = req.body;
    const userId = req.userId!;

    if (!name) {
      res.status(400).json({ success: false, error: "世帯名は必須です" });
      return;
    }

    // Check if user is already in a household
    const existingMembership = await pool.query(
      "SELECT id FROM household_members WHERE user_id = $1",
      [userId]
    );
    if (existingMembership.rows.length > 0) {
      res
        .status(409)
        .json({ success: false, error: "既に世帯に所属しています" });
      return;
    }

    const inviteCode = generateInviteCode();

    // Start transaction
    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      // Create household
      const householdResult = await client.query(
        `INSERT INTO households (name, invite_code, created_by)
         VALUES ($1, $2, $3)
         RETURNING *`,
        [name, inviteCode, userId]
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
  } catch (err) {
    console.error("Create household error:", err);
    res.status(500).json({ success: false, error: "サーバーエラー" });
  }
});

// GET /api/households/:id - get household info with members
router.get("/:id", async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.userId!;

    // Verify user belongs to this household
    const memberCheck = await pool.query(
      "SELECT id FROM household_members WHERE household_id = $1 AND user_id = $2",
      [id, userId]
    );
    if (memberCheck.rows.length === 0) {
      res.status(403).json({ success: false, error: "この世帯へのアクセス権がありません" });
      return;
    }

    // Get household
    const householdResult = await pool.query(
      "SELECT * FROM households WHERE id = $1",
      [id]
    );
    if (householdResult.rows.length === 0) {
      res.status(404).json({ success: false, error: "世帯が見つかりません" });
      return;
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
  } catch (err) {
    console.error("Get household error:", err);
    res.status(500).json({ success: false, error: "サーバーエラー" });
  }
});

// POST /api/households/join - join by invite code
router.post("/join", async (req: Request, res: Response) => {
  try {
    const { invite_code } = req.body;
    const userId = req.userId!;

    if (!invite_code) {
      res.status(400).json({ success: false, error: "招待コードは必須です" });
      return;
    }

    // Check if user is already in a household
    const existingMembership = await pool.query(
      "SELECT id FROM household_members WHERE user_id = $1",
      [userId]
    );
    if (existingMembership.rows.length > 0) {
      res
        .status(409)
        .json({ success: false, error: "既に世帯に所属しています" });
      return;
    }

    // Find household by invite code
    const householdResult = await pool.query(
      "SELECT * FROM households WHERE invite_code = $1",
      [invite_code]
    );
    if (householdResult.rows.length === 0) {
      res.status(404).json({ success: false, error: "招待コードが無効です" });
      return;
    }

    const household = householdResult.rows[0];

    // Add user as member
    await pool.query(
      `INSERT INTO household_members (household_id, user_id, role)
       VALUES ($1, $2, 'member')`,
      [household.id, userId]
    );

    res.json({ success: true, data: household });
  } catch (err) {
    console.error("Join household error:", err);
    res.status(500).json({ success: false, error: "サーバーエラー" });
  }
});

// GET /api/households/:id/qr - return invite URL for QR code generation
router.get("/:id/qr", async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.userId!;

    // Verify user belongs to this household
    const memberCheck = await pool.query(
      "SELECT id FROM household_members WHERE household_id = $1 AND user_id = $2",
      [id, userId]
    );
    if (memberCheck.rows.length === 0) {
      res.status(403).json({ success: false, error: "この世帯へのアクセス権がありません" });
      return;
    }

    const householdResult = await pool.query(
      "SELECT invite_code FROM households WHERE id = $1",
      [id]
    );
    if (householdResult.rows.length === 0) {
      res.status(404).json({ success: false, error: "世帯が見つかりません" });
      return;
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
  } catch (err) {
    console.error("Get QR error:", err);
    res.status(500).json({ success: false, error: "サーバーエラー" });
  }
});

export default router;
