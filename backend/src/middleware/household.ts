import { Request, Response, NextFunction } from "express";
import pool from "../config/database.js";
import { appConfig } from "../config/app-config.js";
import { findHouseholdId } from "../lib/app-household.js";

export async function householdMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.userId;

    if (!userId) {
      res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "認証が必要です" } });
      return;
    }

    // このアプリの世帯だけを探す（アカウントは共通だが、世帯はアプリごと）
    const householdId = await findHouseholdId(pool, userId, appConfig.appId);

    if (!householdId) {
      res
        .status(403)
        .json({ success: false, error: { code: "FORBIDDEN", message: "世帯に所属していません" } });
      return;
    }

    req.householdId = householdId;
    next();
  } catch (err) {
    console.error("Household middleware error:", err);
    res.status(500).json({ success: false, error: { code: "INTERNAL", message: "サーバーエラー" } });
  }
}
