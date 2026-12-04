import { Router } from "express";
import pool from "../config/database.js";
import { authMiddleware } from "../middleware/auth.js";
import { householdMiddleware } from "../middleware/household.js";
import { appConfig } from "../config/app-config.js";
import { generateNotifications } from "../lib/notifications.js";
import { fail, asyncHandler } from "../lib/errors.js";
import { fillTemplate } from "../lib/template.js";
import { localizedConfig } from "../config/app-config.js";

const router = Router();

const ALLOWED_COSTUMES = ["halloween", "christmas", "default"];

// All routes require authentication
router.use(authMiddleware);

// GET /api/kiro/settings - get user's kiro settings
router.get("/settings", asyncHandler(async (req, res) => {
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
}));

// PUT /api/kiro/settings - update costume
router.put("/settings", asyncHandler(async (req, res) => {
  const costume = req.body?.costume;

  if (!costume) {
    fail("VALIDATION_ERROR", "costume は必須です");
  }

  if (typeof costume !== "string" || !ALLOWED_COSTUMES.includes(costume)) {
    fail("VALIDATION_ERROR", "costume が正しくありません");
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
}));

// GET /api/kiro/message - generate a Kiro message based on current state
router.get("/message", householdMiddleware, asyncHandler(async (req, res) => {
  const householdId = req.householdId!;

  // メッセージ生成前に通知を自動生成
  await generateNotifications(householdId);

  // セリフは、リクエストの言語の設定（英語のときは messages.en.json を重ねたもの）から選ぶ
  const kiro = localizedConfig(req.lang).kiro;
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
      // String.replace に文字列を渡すと、品名の中の $& や $1 が特殊な置換として解釈されるので、関数で埋める
      const message = fillTemplate(template, { item: item.name, days: item.days_left });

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
      const message = fillTemplate(template, { item: item.name, qty: item.quantity });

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
  const en = req.lang === "en";
  let timeGreetings: string[];
  if (hour >= 5 && hour < 12) {
    timeGreetings = en
      ? ["Good morning! Let's check your stock today", "Let's check your stock while it's still morning!"]
      : ["おはよう！今日の在庫をチェックしよう", "朝のうちに在庫確認しておこう！"];
  } else if (hour >= 12 && hour < 18) {
    timeGreetings = en
      ? ["Afternoon! Any shopping planned?", "Let's keep your stock tidy this afternoon!"]
      : ["お昼だね！買い物の予定はある？", "午後も在庫管理がんばろう！"];
  } else {
    timeGreetings = en
      ? ["Good work today! Ready for tomorrow?", "Checking stock at night. Nice job!"]
      : ["おつかれさま！明日の準備はOK？", "夜の在庫チェック、えらい！"];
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
}));

export default router;
