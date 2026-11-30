import { Router } from "express";
import pool from "../config/database.js";
import { authMiddleware } from "../middleware/auth.js";
import { householdMiddleware } from "../middleware/household.js";
import { fail, asyncHandler } from "../lib/errors.js";

const router = Router();

// All routes require authentication and household
router.use(authMiddleware);
router.use(householdMiddleware);

// GET /api/shopping - list shopping items for household
router.get("/", asyncHandler(async (req, res) => {
  const result = await pool.query(
    `SELECT si.*, u.name AS added_by_name
     FROM shopping_items si
     LEFT JOIN users u ON u.id = si.added_by
     WHERE si.household_id = $1
     ORDER BY
       CASE WHEN si.status = 'open' THEN 0 ELSE 1 END,
       si.sort_order,
       si.created_at DESC`,
    [req.householdId]
  );

  res.json({ success: true, data: result.rows });
}));

// POST /api/shopping - create shopping item
router.post("/", asyncHandler(async (req, res) => {
  const { name, note } = req.body;

  if (!name) {
    fail("VALIDATION_ERROR", "アイテム名は必須です", { field: "name" });
  }

  const result = await pool.query(
    `INSERT INTO shopping_items (household_id, name, note, added_by)
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [req.householdId, name, note || null, req.userId]
  );

  const item = result.rows[0];

  const io = req.app.get("io");
  if (io) {
    io.to(req.householdId!).emit("shopping:created", item);
  }

  res.status(201).json({ success: true, data: item });
}));

// DELETE /api/shopping/clear-done - delete all done/dropped items
router.delete("/clear-done", asyncHandler(async (req, res) => {
  const result = await pool.query(
    `DELETE FROM shopping_items
     WHERE household_id = $1 AND status IN ('done', 'dropped')
     RETURNING id`,
    [req.householdId]
  );

  res.json({ success: true, data: { deleted: result.rowCount } });
}));

// PUT /api/shopping/:id - update shopping item
router.put("/:id", asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { name, note, status } = req.body;

  const existing = await pool.query(
    "SELECT id FROM shopping_items WHERE id = $1 AND household_id = $2",
    [id, req.householdId]
  );
  if (existing.rows.length === 0) {
    fail("NOT_FOUND", "買い物メモが見つかりません");
  }

  const result = await pool.query(
    `UPDATE shopping_items
     SET name = COALESCE($1, name),
         note = COALESCE($2, note),
         status = COALESCE($3, status),
         done_at = CASE WHEN $3 = 'done' THEN NOW() ELSE done_at END,
         updated_at = NOW()
     WHERE id = $4 AND household_id = $5
     RETURNING *`,
    [name, note, status, id, req.householdId]
  );

  const item = result.rows[0];

  const io = req.app.get("io");
  if (io) {
    io.to(req.householdId!).emit("shopping:updated", item);
  }

  res.json({ success: true, data: item });
}));

// DELETE /api/shopping/:id - delete shopping item
router.delete("/:id", asyncHandler(async (req, res) => {
  const { id } = req.params;

  const result = await pool.query(
    "DELETE FROM shopping_items WHERE id = $1 AND household_id = $2 RETURNING id",
    [id, req.householdId]
  );

  if (result.rows.length === 0) {
    fail("NOT_FOUND", "買い物メモが見つかりません");
  }

  const io = req.app.get("io");
  if (io) {
    io.to(req.householdId!).emit("shopping:deleted", { id });
  }

  res.json({ success: true, data: { id } });
}));

export default router;
