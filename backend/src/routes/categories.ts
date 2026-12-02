import { Router } from "express";
import pool from "../config/database.js";
import { authMiddleware } from "../middleware/auth.js";
import { householdMiddleware } from "../middleware/household.js";
import { fail, asyncHandler } from "../lib/errors.js";

const router = Router();

// All routes require authentication and household
router.use(authMiddleware);
router.use(householdMiddleware);

// GET /api/categories - list categories for household
router.get("/", asyncHandler(async (req, res) => {
  const result = await pool.query(
    `SELECT c.*, COALESCE(cnt.item_count, 0)::int AS item_count
     FROM categories c
     LEFT JOIN (
       SELECT category_id, COUNT(*)::int AS item_count
       FROM items
       WHERE household_id = $1
       GROUP BY category_id
     ) cnt ON cnt.category_id = c.id
     WHERE c.household_id = $1
     ORDER BY c.sort_order, c.created_at`,
    [req.householdId]
  );

  res.json({ success: true, data: result.rows });
}));

// POST /api/categories - create category
router.post("/", asyncHandler(async (req, res) => {
  const { name, icon, sort_order } = req.body;

  if (!name) {
    fail("VALIDATION_ERROR", "カテゴリ名は必須です");
  }

  const result = await pool.query(
    `INSERT INTO categories (household_id, name, icon, sort_order)
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [req.householdId, name, icon || null, sort_order ?? 0]
  );

  res.status(201).json({ success: true, data: result.rows[0] });
}));

// PUT /api/categories/:id - update category
router.put("/:id", asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { name, icon, sort_order } = req.body;

  // Verify category belongs to user's household
  const existing = await pool.query(
    "SELECT id FROM categories WHERE id = $1 AND household_id = $2",
    [id, req.householdId]
  );
  if (existing.rows.length === 0) {
    fail("NOT_FOUND", "カテゴリが見つかりません");
  }

  const result = await pool.query(
    `UPDATE categories
     SET name = COALESCE($1, name),
         icon = COALESCE($2, icon),
         sort_order = COALESCE($3, sort_order)
     WHERE id = $4 AND household_id = $5
     RETURNING *`,
    [name, icon, sort_order, id, req.householdId]
  );

  res.json({ success: true, data: result.rows[0] });
}));

// DELETE /api/categories/:id - delete category
router.delete("/:id", asyncHandler(async (req, res) => {
  const { id } = req.params;

  const result = await pool.query(
    "DELETE FROM categories WHERE id = $1 AND household_id = $2 RETURNING id",
    [id, req.householdId]
  );

  if (result.rows.length === 0) {
    fail("NOT_FOUND", "カテゴリが見つかりません");
  }

  res.json({ success: true, data: { id } });
}));

export default router;
