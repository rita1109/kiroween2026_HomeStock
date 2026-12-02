import { Router, Request, Response } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import pool from "../config/database.js";
import { authMiddleware } from "../middleware/auth.js";
import { appConfig } from "../config/app-config.js";
import { findHouseholdId } from "../lib/app-household.js";

const router = Router();

// [FIX] Email format validation
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// [FIX] Dummy hash for constant-time login (prevents email enumeration via timing)
const DUMMY_HASH = "$2a$12$000000000000000000000000000000000000000000000000000000";

// POST /api/auth/register
router.post("/register", async (req: Request, res: Response) => {
  try {
    const { email, password, name } = req.body;

    if (!email || !password || !name) {
      res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "email, password, name は必須です" } });
      return;
    }

    // [FIX] Email format validation
    if (!EMAIL_RE.test(email)) {
      res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "メールアドレスの形式が正しくありません" } });
      return;
    }

    // [FIX] Password strength: minimum 8 characters
    if (typeof password !== "string" || password.length < 8) {
      res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "パスワードは8文字以上で入力してください" } });
      return;
    }

    const existing = await pool.query(
      "SELECT id FROM users WHERE email = $1",
      [email]
    );
    if (existing.rows.length > 0) {
      res.status(409).json({ success: false, error: { code: "CONFLICT", message: "このメールアドレスは既に登録されています" } });
      return;
    }

    // [FIX] bcrypt salt rounds: 12 (OWASP recommendation)
    const salt = await bcrypt.genSalt(12);
    const hashedPassword = await bcrypt.hash(password, salt);

    const result = await pool.query(
      `INSERT INTO users (email, password, name)
       VALUES ($1, $2, $3)
       RETURNING id, email, name, created_at`,
      [email, hashedPassword, name]
    );

    const user = result.rows[0];

    // [FIX] JWT_SECRET validated at startup (index.ts), safe to use here
    const secret = process.env.JWT_SECRET!;
    const token = jwt.sign({ userId: user.id }, secret, {
      expiresIn: "7d",
      algorithm: "HS256",
    });

    res.status(201).json({
      success: true,
      data: {
        user: { id: user.id, email: user.email, name: user.name, created_at: user.created_at },
        token,
      },
    });
  } catch (err) {
    console.error("Register error:", err);
    res.status(500).json({ success: false, error: { code: "INTERNAL", message: "サーバーエラー" } });
  }
});

// POST /api/auth/login
router.post("/login", async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "email と password は必須です" } });
      return;
    }

    const result = await pool.query(
      "SELECT id, email, password, name, created_at FROM users WHERE email = $1",
      [email]
    );

    // [FIX] Constant-time comparison: always run bcrypt.compare even if user not found
    const user = result.rows[0];
    const hashToCompare = user?.password ?? DUMMY_HASH;
    const isValid = await bcrypt.compare(password, hashToCompare);

    if (!user || !isValid) {
      res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "メールアドレスまたはパスワードが正しくありません" } });
      return;
    }

    const secret = process.env.JWT_SECRET!;
    const token = jwt.sign({ userId: user.id }, secret, {
      expiresIn: "7d",
      algorithm: "HS256",
    });

    res.json({
      success: true,
      data: {
        user: { id: user.id, email: user.email, name: user.name, created_at: user.created_at },
        token,
      },
    });
  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ success: false, error: { code: "INTERNAL", message: "サーバーエラー" } });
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
      res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "ユーザーが見つかりません" } });
      return;
    }

    const user = userResult.rows[0];

    // このアプリの世帯だけを返す（アカウントは共通だが、世帯はアプリごと）
    const householdId = await findHouseholdId(pool, req.userId!, appConfig.appId);

    res.json({
      success: true,
      data: {
        ...user,
        household_id: householdId,
      },
    });
  } catch (err) {
    console.error("Get me error:", err);
    res.status(500).json({ success: false, error: { code: "INTERNAL", message: "サーバーエラー" } });
  }
});

export default router;
