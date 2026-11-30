import { Router, Request, Response } from "express";
import pool from "../config/database.js";
import { authMiddleware } from "../middleware/auth.js";
import { householdMiddleware } from "../middleware/household.js";
import { generateNotifications } from "../lib/notifications.js";

const router = Router();

// All routes require authentication and household
router.use(authMiddleware);
router.use(householdMiddleware);

// GET /api/notifications - list notifications for household
router.get("/", async (req: Request, res: Response) => {
  try {
    // 通知一覧取得前に自動生成を実行
    await generateNotifications(req.householdId!);

    const result = await pool.query(
      `SELECT n.*, i.name AS item_name
       FROM notifications n
       LEFT JOIN items i ON i.id = n.item_id
       WHERE n.household_id = $1
       ORDER BY n.created_at DESC`,
      [req.householdId]
    );

    res.json({ success: true, data: result.rows });
  } catch (err) {
    console.error("List notifications error:", err);
    res.status(500).json({ success: false, error: "サーバーエラー" });
  }
});

// PUT /api/notifications/:id/read - mark as read
router.put("/:id/read", async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const result = await pool.query(
      `UPDATE notifications
       SET is_read = TRUE, read_at = NOW()
       WHERE id = $1 AND household_id = $2
       RETURNING *`,
      [id, req.householdId]
    );

    if (result.rows.length === 0) {
      res.status(404).json({ success: false, error: "通知が見つかりません" });
      return;
    }

    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    console.error("Mark notification read error:", err);
    res.status(500).json({ success: false, error: "サーバーエラー" });
  }
});

export default router;
