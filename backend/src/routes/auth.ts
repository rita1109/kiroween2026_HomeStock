import { Router, Request, Response } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import pool from "../config/database.js";
import { authMiddleware } from "../middleware/auth.js";
import { appConfig } from "../config/app-config.js";
import { findHouseholdId } from "../lib/app-household.js";
import { normalizeEmail } from "../lib/validate.js";

const router = Router();

// [FIX] Email format validation
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ログイン時に、存在しないメールでも同じ時間をかけて照合するための、本物の bcrypt ハッシュ（起動時に 1 回作る）。
// 以前は、ゼロを並べた作り物の文字列だった。形式が正しくないハッシュは、照合が一瞬で終わる実装があり、
// 「メールが存在しない」ときだけ応答が速くなって、登録済みのメールを推測されるおそれがあった。
const DUMMY_HASH = bcrypt.hashSync("timing-equalizer-not-a-real-password", 12);

// 入力の上限（DB の列の長さ。パスワードは、極端に長い文字列で bcrypt に負荷をかけられないようにする）
const MAX_EMAIL = 255;
const MAX_NAME = 100;
const MAX_PASSWORD = 128;

// POST /api/auth/register
router.post("/register", async (req: Request, res: Response) => {
  try {
    const { password, name: rawName } = req.body ?? {};
    // メールは小文字にそろえる。スマホで先頭が大文字になっても、同じアカウントとして扱うため
    const email = normalizeEmail(req.body?.email);
    const name = typeof rawName === "string" ? rawName.trim() : "";

    if (!email || !password || !name) {
      res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "email, password, name は必須です" } });
      return;
    }

    // [FIX] Email format validation
    if (email.length > MAX_EMAIL || !EMAIL_RE.test(email)) {
      res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "メールアドレスの形式が正しくありません" } });
      return;
    }

    if (name.length > MAX_NAME) {
      res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: `名前は${MAX_NAME}文字以内で入力してください` } });
      return;
    }

    // [FIX] Password strength: minimum 8 characters
    if (typeof password !== "string" || password.length < 8) {
      res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "パスワードは8文字以上で入力してください" } });
      return;
    }
    if (password.length > MAX_PASSWORD) {
      res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: `パスワードは${MAX_PASSWORD}文字以内で入力してください` } });
      return;
    }

    // 過去に大文字を含むまま登録されたメールとも突き合わせるため、lower() で比べる
    const existing = await pool.query(
      "SELECT id FROM users WHERE lower(email) = $1",
      [email]
    );
    if (existing.rows.length > 0) {
      res.status(409).json({ success: false, error: { code: "CONFLICT", message: "このメールアドレスは既に登録されています" } });
      return;
    }

    // [FIX] bcrypt salt rounds: 12 (OWASP recommendation)
    const salt = await bcrypt.genSalt(12);
    const hashedPassword = await bcrypt.hash(password, salt);

    let result;
    try {
      result = await pool.query(
        `INSERT INTO users (email, password, name)
         VALUES ($1, $2, $3)
         RETURNING id, email, name, created_at`,
        [email, hashedPassword, name]
      );
    } catch (err) {
      // 同じメールで同時に 2 回登録されたとき（ダブルタップなど）。上の存在確認をすり抜けて、ここで一意制約に当たる
      if ((err as { code?: string }).code === "23505") {
        res.status(409).json({ success: false, error: { code: "CONFLICT", message: "このメールアドレスは既に登録されています" } });
        return;
      }
      throw err;
    }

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
    const email = normalizeEmail(req.body?.email);
    const password = req.body?.password;

    // 文字列でない値（配列やオブジェクト）は、bcrypt に渡すと例外になるので、ここで 400 にする
    if (!email || typeof password !== "string" || password === "" || email.length > MAX_EMAIL || password.length > MAX_PASSWORD) {
      res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "email と password は必須です" } });
      return;
    }

    // 大文字を含むまま登録された以前のアカウントでも、小文字で入力して入れるように、lower() で比べる
    const result = await pool.query(
      "SELECT id, email, password, name, created_at FROM users WHERE lower(email) = $1",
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
