import { Router, Request, Response } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import pool from "../config/database.js";
import { authMiddleware } from "../middleware/auth.js";

const router = Router();

// POST /api/auth/register
router.post("/register", async (req: Request, res: Response) => {
  try {
    const { email, password, name } = req.body;

    if (!email || !password || !name) {
      res
        .status(400)
        .json({ success: false, error: "email, password, name は必須です" });
      return;
    }

    // Check if email already exists
    const existing = await pool.query(
      "SELECT id FROM users WHERE email = $1",
      [email]
    );
    if (existing.rows.length > 0) {
      res
        .status(409)
        .json({ success: false, error: "このメールアドレスは既に登録されています" });
      return;
    }

    // Hash password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Insert user
    const result = await pool.query(
      `INSERT INTO users (email, password, name)
       VALUES ($1, $2, $3)
       RETURNING id, email, name, created_at`,
      [email, hashedPassword, name]
    );

    const user = result.rows[0];

    // Generate JWT
    const secret = process.env.JWT_SECRET!;
    const token = jwt.sign({ userId: user.id }, secret, { expiresIn: "7d" });

    res.status(201).json({
      success: true,
      data: {
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          created_at: user.created_at,
        },
        token,
      },
    });
  } catch (err) {
    console.error("Register error:", err);
    res.status(500).json({ success: false, error: "サーバーエラー" });
  }
});

// POST /api/auth/login
router.post("/login", async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      res
        .status(400)
        .json({ success: false, error: "email と password は必須です" });
      return;
    }

    // Find user
    const result = await pool.query(
      "SELECT id, email, password, name, created_at FROM users WHERE email = $1",
      [email]
    );

    if (result.rows.length === 0) {
      res
        .status(401)
        .json({ success: false, error: "メールアドレスまたはパスワードが正しくありません" });
      return;
    }

    const user = result.rows[0];

    // Verify password
    const isValid = await bcrypt.compare(password, user.password);
    if (!isValid) {
      res
        .status(401)
        .json({ success: false, error: "メールアドレスまたはパスワードが正しくありません" });
      return;
    }

    // Generate JWT
    const secret = process.env.JWT_SECRET!;
    const token = jwt.sign({ userId: user.id }, secret, { expiresIn: "7d" });

    res.json({
      success: true,
      data: {
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          created_at: user.created_at,
        },
        token,
      },
    });
  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ success: false, error: "サーバーエラー" });
  }
});

// GET /api/auth/me
router.get("/me", authMiddleware, async (req: Request, res: Response) => {
  try {
    const userResult = await pool.query(
      "SELECT id, email, name, created_at, updated_at FROM users WHERE id = $1",
      [req.userId]
    );

    if (userResult.rows.length === 0) {
      res.status(404).json({ success: false, error: "ユーザーが見つかりません" });
      return;
    }

    const user = userResult.rows[0];

    // Also get household_id if the user belongs to one
    const memberResult = await pool.query(
      "SELECT household_id FROM household_members WHERE user_id = $1 LIMIT 1",
      [req.userId]
    );

    res.json({
      success: true,
      data: {
        ...user,
        household_id: memberResult.rows[0]?.household_id || null,
      },
    });
  } catch (err) {
    console.error("Get me error:", err);
    res.status(500).json({ success: false, error: "サーバーエラー" });
  }
});

export default router;
