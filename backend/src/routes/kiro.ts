import { Router, Request, Response } from "express";
import pool from "../config/database.js";
import { authMiddleware } from "../middleware/auth.js";
import { householdMiddleware } from "../middleware/household.js";
import { appConfig } from "../config/app-config.js";
import { generateNotifications } from "../lib/notifications.js";

const router = Router();

// All routes require authentication
router.use(authMiddleware);

// GET /api/kiro/settings - get user's kiro settings
router.get("/settings", async (req: Request, res: Response) => {
  try {
    const result = await pool.query(
      "SELECT * FROM kiro_settings WHERE user_id = $1",
      [req.userId]
    );

    if (result.rows.length === 0) {
      // Return default settings
      res.json({
        success: true,
        data: {
          user_id: req.userId,
          costume: "halloween",
        },
      });
      return;
    }

    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    console.error("Get kiro settings error:", err);
    res.status(500).json({ success: false, error: "サーバーエラー" });
  }
});

// PUT /api/kiro/settings - update costume
router.put("/settings", async (req: Request, res: Response) => {
  try {
    const { costume } = req.body;

    if (!costume) {
      res.status(400).json({ success: false, error: "costume は必須です" });
      return;
    }

    const result = await pool.query(
      `INSERT INTO kiro_settings (user_id, costume, updated_at)
       VALUES ($1, $2, NOW())
       ON CONFLICT (user_id)
       DO UPDATE SET costume = $2, updated_at = NOW()
       RETURNING *`,
      [req.userId, costume]
    );

    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    console.error("Update kiro settings error:", err);
    res.status(500).json({ success: false, error: "サーバーエラー" });
  }
});

// GET /api/kiro/message - generate a Kiro message based on current state
router.get("/message", householdMiddleware, async (req: Request, res: Response) => {
  try {
    const householdId = req.householdId!;

    // メッセージ生成前に通知を自動生成
    await generateNotifications(householdId);

    const kiro = appConfig.kiro;
    const alertRules = appConfig.alertRules;

    // 1. Check for items expiring within daysBeforeWarning days
    if (alertRules.expiry.enabled) {
      const daysBeforeWarning = alertRules.expiry.daysBeforeWarning;
      const expiringItems = await pool.query(
        `SELECT name, expiry_date,
                (expiry_date - CURRENT_DATE)::int AS days_left
         FROM items
         WHERE household_id = $1
           AND expiry_date IS NOT NULL
           AND expiry_date <= CURRENT_DATE + ($2::int) * INTERVAL '1 day'
           AND expiry_date >= CURRENT_DATE
         ORDER BY expiry_date
         LIMIT 5`,
        [householdId, daysBeforeWarning]
      );

      if (expiringItems.rows.length > 0) {
        const item = expiringItems.rows[0];
        const template =
          kiro.expiryWarnings[
            Math.floor(Math.random() * kiro.expiryWarnings.length)
          ];
        const message = template
          .replace("{item}", item.name)
          .replace("{days}", String(item.days_left));

        res.json({
          success: true,
          data: {
            type: "expiry_warning",
            message,
            items: expiringItems.rows,
          },
        });
        return;
      }
    }

    // 2. Check for items with low stock
    if (alertRules.lowStock.enabled) {
      const threshold = alertRules.lowStock.threshold;
      const lowStockItems = await pool.query(
        `SELECT name, quantity
         FROM items
         WHERE household_id = $1
           AND quantity <= $2
         ORDER BY quantity
         LIMIT 5`,
        [householdId, threshold]
      );

      if (lowStockItems.rows.length > 0) {
        const item = lowStockItems.rows[0];
        const template =
          kiro.lowStockWarnings[
            Math.floor(Math.random() * kiro.lowStockWarnings.length)
          ];
        const message = template
          .replace("{item}", item.name)
          .replace("{qty}", String(item.quantity));

        res.json({
          success: true,
          data: {
            type: "low_stock_warning",
            message,
            items: lowStockItems.rows,
          },
        });
        return;
      }
    }

    // 3. Trivia — 今日は何の日 or ランダム豆知識（50%の確率で表示）
    const trivia = kiro.trivia;

    if (trivia && Math.random() < 0.5) {
      const now = new Date();
      const month = now.getMonth() + 1;
      const day = now.getDate();

      // 今日の日付に一致する豆知識があればそれを優先
      const todayTrivia = trivia.daily?.find(
        (t) => t.month === month && t.day === day
      );
      if (todayTrivia) {
        res.json({
          success: true,
          data: { type: "trivia", message: todayTrivia.message },
        });
        return;
      }

      // なければランダムTips
      if (trivia.tips && trivia.tips.length > 0) {
        const tip = trivia.tips[Math.floor(Math.random() * trivia.tips.length)];
        res.json({
          success: true,
          data: { type: "trivia", message: tip },
        });
        return;
      }
    }

    // 4. If nothing else, return a time-based greeting or allGood message
    const hour = new Date().getHours();
    let timeGreetings: string[];
    if (hour >= 5 && hour < 12) {
      timeGreetings = ["おはよう！今日の在庫をチェックしよう", "朝のうちに在庫確認しておこう！"];
    } else if (hour >= 12 && hour < 18) {
      timeGreetings = ["お昼だね！買い物の予定はある？", "午後も在庫管理がんばろう！"];
    } else {
      timeGreetings = ["おつかれさま！明日の準備はOK？", "夜の在庫チェック、えらい！"];
    }
    const allMessages = [...timeGreetings, ...kiro.greetings, ...kiro.allGood];
    const message = allMessages[Math.floor(Math.random() * allMessages.length)];

    res.json({
      success: true,
      data: {
        type: "greeting",
        message,
      },
    });
  } catch (err) {
    console.error("Get kiro message error:", err);
    res.status(500).json({ success: false, error: "サーバーエラー" });
  }
});

export default router;
