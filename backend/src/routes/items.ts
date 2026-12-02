import { Router } from "express";
import pool from "../config/database.js";
import { authMiddleware } from "../middleware/auth.js";
import { householdMiddleware } from "../middleware/household.js";
import { idempotency } from "../middleware/idempotency.js";
import { fail, asyncHandler } from "../lib/errors.js";
import { appConfig } from "../config/app-config.js";
import { dateInTimeZone, validDate } from "../lib/month.js";
import { MAX_TOTAL_AMOUNT, MAX_UNIT_PRICE, purchaseAmount, recordPurchase } from "../lib/purchase-history.js";

const router = Router();

// All routes require authentication and household
router.use(authMiddleware);
router.use(householdMiddleware);

// GET /api/items/:id - get single item
router.get("/:id", asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await pool.query(
    `SELECT i.*, c.name AS category_name, c.icon AS category_icon
     FROM items i
     LEFT JOIN categories c ON c.id = i.category_id
     WHERE i.id = $1 AND i.household_id = $2`,
    [id, req.householdId]
  );

  if (result.rows.length === 0) {
    fail("NOT_FOUND", "アイテムが見つかりません");
  }

  res.json({ success: true, data: result.rows[0] });
}));

// GET /api/items - list items (with optional category_id filter)
router.get("/", asyncHandler(async (req, res) => {
  const { category_id } = req.query;

  let query: string;
  let params: (string | undefined)[];

  if (category_id) {
    query = `SELECT i.*, c.name AS category_name, c.icon AS category_icon
             FROM items i
             LEFT JOIN categories c ON c.id = i.category_id
             WHERE i.household_id = $1 AND i.category_id = $2
             ORDER BY i.created_at DESC`;
    params = [req.householdId, category_id as string];
  } else {
    query = `SELECT i.*, c.name AS category_name, c.icon AS category_icon
             FROM items i
             LEFT JOIN categories c ON c.id = i.category_id
             WHERE i.household_id = $1
             ORDER BY i.created_at DESC`;
    params = [req.householdId];
  }

  const result = await pool.query(query, params);
  res.json({ success: true, data: result.rows });
}));

// POST /api/items - create item (with idempotency support)
router.post("/", idempotency(), asyncHandler(async (req, res) => {
  const { name, category_id, quantity, expiry_date, price, memo, image_url, purchased_at } =
    req.body;

  if (!name) {
    fail("VALIDATION_ERROR", "アイテム名は必須です", { field: "name" });
  }

  if (quantity !== undefined && (typeof quantity !== "number" || quantity < 0)) {
    fail("VALIDATION_ERROR", "数量は0以上の数値を指定してください", { field: "quantity" });
  }

  // 金額は「単価」（円）。出費の集計に使うので、不正な値は受け付けない
  if (price !== undefined && price !== null) {
    if (typeof price !== "number" || !Number.isInteger(price) || price < 0 || price > MAX_UNIT_PRICE) {
      fail("VALIDATION_ERROR", `金額は0〜${MAX_UNIT_PRICE.toLocaleString("ja-JP")}の整数（円）で指定してください`, { field: "price" });
    }
  }
  if (purchased_at !== undefined && purchased_at !== null && !validDate(purchased_at, dateInTimeZone(new Date()))) {
    fail("VALIDATION_ERROR", "購入日は今日以前の YYYY-MM-DD で指定してください", { field: "purchased_at" });
  }
  const recordsPurchase = appConfig.features.costTracking;
  if (recordsPurchase && (purchaseAmount(price, quantity ?? 0) ?? 0) > MAX_TOTAL_AMOUNT) {
    fail("VALIDATION_ERROR", "金額（単価 × 数量）が大きすぎます", { field: "price" });
  }

  // アイテムの登録と購入履歴の記録は、同じトランザクションで行う（片方だけ残らないように）
  const client = await pool.connect();
  let item;
  try {
    await client.query("BEGIN");
    const result = await client.query(
      `INSERT INTO items (household_id, category_id, name, quantity, expiry_date, price, memo, image_url, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        req.householdId,
        category_id || null,
        name,
        quantity ?? 0,
        expiry_date || null,
        price ?? null,
        memo || null,
        image_url || null,
        req.userId,
      ]
    );
    item = result.rows[0];

    // 出費の機能が有効なアプリだけ、登録時点の購入として記録する（金額が無い・0 のときは記録されない）
    if (recordsPurchase) {
      let categoryName: string | null = null;
      if (item.category_id) {
        const category = await client.query(
          "SELECT name FROM categories WHERE id = $1 AND household_id = $2",
          [item.category_id, req.householdId]
        );
        categoryName = category.rows[0]?.name ?? null;
      }
      await recordPurchase(client, {
        householdId: req.householdId!,
        itemId: item.id,
        itemName: item.name,
        categoryName,
        quantity: item.quantity,
        unitPrice: price,
        purchasedAt: purchased_at ?? undefined,
      });
    }
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }

  // Emit socket event if io is available
  const io = req.app.get("io");
  if (io) {
    io.to(req.householdId!).emit("item:created", item);
  }

  res.status(201).json({ success: true, data: item });
}));

// PUT /api/items/:id - update item
router.put("/:id", asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { name, category_id, quantity, expiry_date, price, memo, image_url } =
    req.body;

  const existing = await pool.query(
    "SELECT id FROM items WHERE id = $1 AND household_id = $2",
    [id, req.householdId]
  );
  if (existing.rows.length === 0) {
    fail("NOT_FOUND", "アイテムが見つかりません");
  }

  // 送られたフィールドだけ更新する。任意項目（期限・金額・メモ等）は
  // null / 空文字を送ると値を消せるよう、COALESCE ではなく「送信有無」で分岐する。
  const has = (key: string) =>
    Object.prototype.hasOwnProperty.call(req.body, key);

  const result = await pool.query(
    `UPDATE items
     SET name = COALESCE($1, name),
         category_id = CASE WHEN $2::boolean THEN $3::uuid ELSE category_id END,
         quantity = COALESCE($4, quantity),
         expiry_date = CASE WHEN $5::boolean THEN $6::date ELSE expiry_date END,
         price = CASE WHEN $7::boolean THEN $8::int ELSE price END,
         memo = CASE WHEN $9::boolean THEN $10::text ELSE memo END,
         image_url = CASE WHEN $11::boolean THEN $12::text ELSE image_url END,
         updated_at = NOW()
     WHERE id = $13 AND household_id = $14
     RETURNING *`,
    [
      name ?? null,
      has("category_id"),
      category_id || null,
      quantity ?? null,
      has("expiry_date"),
      expiry_date || null,
      has("price"),
      price ?? null,
      has("memo"),
      memo || null,
      has("image_url"),
      image_url || null,
      id,
      req.householdId,
    ]
  );

  const item = result.rows[0];

  const io = req.app.get("io");
  if (io) {
    io.to(req.householdId!).emit("item:updated", item);
  }

  res.json({ success: true, data: item });
}));

// DELETE /api/items/:id - delete item
router.delete("/:id", asyncHandler(async (req, res) => {
  const { id } = req.params;

  const result = await pool.query(
    "DELETE FROM items WHERE id = $1 AND household_id = $2 RETURNING id",
    [id, req.householdId]
  );

  if (result.rows.length === 0) {
    fail("NOT_FOUND", "アイテムが見つかりません");
  }

  const io = req.app.get("io");
  if (io) {
    io.to(req.householdId!).emit("item:deleted", { id });
  }

  res.json({ success: true, data: { id } });
}));

export default router;
