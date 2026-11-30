import { Request, Response, NextFunction } from "express";
import pool from "../config/database.js";

export async function householdMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.userId;

    if (!userId) {
      res.status(401).json({ success: false, error: "認証が必要です" });
      return;
    }

    const result = await pool.query(
      `SELECT household_id FROM household_members WHERE user_id = $1 LIMIT 1`,
      [userId]
    );

    if (result.rows.length === 0) {
      res
        .status(403)
        .json({ success: false, error: "世帯に所属していません" });
      return;
    }

    req.householdId = result.rows[0].household_id;
    next();
  } catch (err) {
    console.error("Household middleware error:", err);
    res.status(500).json({ success: false, error: "サーバーエラー" });
  }
}
