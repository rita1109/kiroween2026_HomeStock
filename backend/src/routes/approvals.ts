import { Router } from "express";
import type { Request } from "express";
import pool from "../config/database.js";
import { appConfig } from "../config/app-config.js";
import { authMiddleware } from "../middleware/auth.js";
import { householdMiddleware } from "../middleware/household.js";
import { idempotency } from "../middleware/idempotency.js";
import { requireFeature } from "../middleware/feature.js";
import { fail, asyncHandler } from "../lib/errors.js";
import { decisionFailure, validateApprovalRequest, validateComment } from "../lib/approval.js";
import { pickMessage } from "../lib/template.js";

/**
 * 購入の稟議（承認）。features.purchaseApproval が無効なアプリでは 404 になる。
 * 同じ世帯の、申請者以外のメンバーが承認・却下できる。判断は 1 つの UPDATE 文で行い、
 * 同時に判断されても、本人が判断しようとしても、結果が壊れないようにする。
 */

const router = Router();

router.use(authMiddleware);
router.use(householdMiddleware);
router.use(requireFeature("purchaseApproval"));

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LIST_LIMIT = 200;
const yen = (n: number) => `¥${n.toLocaleString("ja-JP")}`;

function emit(req: Request, event: string, payload: Record<string, unknown> = {}): void {
  const io = req.app.get("io");
  if (io && req.householdId) io.to(req.householdId).emit(event, payload);
}

/** 一覧と、自分が判断できる件数（GET と、変更系 API の応答で共通） */
async function listPayload(householdId: string, userId: string) {
  const [requests, members] = await Promise.all([
    pool.query(
      `SELECT r.id, r.item_name, r.amount, r.reason, r.status, r.review_comment, r.reviewed_at, r.created_at,
              r.requested_by, ru.name AS requested_by_name,
              r.reviewed_by, vu.name AS reviewed_by_name
       FROM purchase_requests r
       JOIN users ru ON ru.id = r.requested_by
       LEFT JOIN users vu ON vu.id = r.reviewed_by
       WHERE r.household_id = $1
       ORDER BY r.created_at DESC, r.id
       LIMIT $2`,
      [householdId, LIST_LIMIT]
    ),
    pool.query("SELECT COUNT(*) AS others FROM household_members WHERE household_id = $1 AND user_id <> $2", [householdId, userId]),
  ]);
  const items = requests.rows;
  const pendingForMe = items.filter((r) => r.status === "pending" && r.requested_by !== userId).length;
  const otherMembers = Number(members.rows[0].others);
  const messages = appConfig.kiro.approvalScreens;
  return {
    items,
    me: userId,
    pending_for_me: pendingForMe,
    other_members: otherMembers,
    kiro_message:
      pendingForMe > 0
        ? pickMessage(messages?.pending, { count: pendingForMe })
        : items.length === 0
          ? pickMessage(messages?.empty)
          : null,
  };
}

router.get(
  "/",
  asyncHandler(async (req, res) => {
    res.json({ success: true, data: await listPayload(req.householdId!, req.userId!) });
  })
);

router.post(
  "/",
  idempotency(),
  asyncHandler(async (req, res) => {
    const parsed = validateApprovalRequest(req.body);
    if (!parsed.ok) fail("VALIDATION_ERROR", parsed.message, { field: parsed.field });
    const { itemName, amount, reason } = parsed.value;

    // 申請と、ほかのメンバーへの通知は、同じトランザクションで行う
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const requester = await client.query("SELECT name FROM users WHERE id = $1", [req.userId]);
      await client.query(
        `INSERT INTO purchase_requests (household_id, requested_by, item_name, amount, reason)
         VALUES ($1, $2, $3, $4, $5)`,
        [req.householdId, req.userId, itemName, amount, reason]
      );
      await client.query(
        `INSERT INTO notifications (household_id, user_id, type, message)
         SELECT $1, hm.user_id, 'approval', $2
         FROM household_members hm
         WHERE hm.household_id = $1 AND hm.user_id <> $3`,
        [req.householdId, `${requester.rows[0]?.name ?? "家族"}さんが「${itemName}」（${yen(amount)}）の購入を申請しました`, req.userId]
      );
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }

    emit(req, "approval:created", { by: req.userId });
    res.status(201).json({ success: true, data: await listPayload(req.householdId!, req.userId!) });
  })
);

/** 承認・却下。状態の遷移を 1 つの文で行う（同時に判断されても、通るのは 1 回だけ） */
function decide(status: "approved" | "rejected") {
  return asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    if (!UUID_PATTERN.test(id)) fail("NOT_FOUND", "申請が見つかりません");

    const comment = validateComment(req.body?.comment);
    if (!comment.ok) fail("VALIDATION_ERROR", comment.message, { field: comment.field });

    const client = await pool.connect();
    let decided;
    try {
      await client.query("BEGIN");
      const updated = await client.query(
        `UPDATE purchase_requests
         SET status = $1, reviewed_by = $2, review_comment = $3, reviewed_at = NOW(), updated_at = NOW()
         WHERE id = $4 AND household_id = $5 AND status = 'pending' AND requested_by <> $2
         RETURNING id, item_name, amount, requested_by`,
        [status, req.userId, comment.value, id, req.householdId]
      );
      if (updated.rowCount === 0) {
        // 通らなかった理由を調べて返す（見つからない／本人／判断済み）
        const existing = await client.query(
          "SELECT requested_by, status FROM purchase_requests WHERE id = $1 AND household_id = $2",
          [id, req.householdId]
        );
        await client.query("ROLLBACK");
        const reason = decisionFailure(existing.rows[0], req.userId!);
        if (reason === "not_found") fail("NOT_FOUND", "申請が見つかりません");
        if (reason === "forbidden") fail("FORBIDDEN", "自分の申請は、自分では承認・却下できません");
        fail("CONFLICT", "この申請は、すでに承認または却下されています");
      }
      decided = updated.rows[0];

      const reviewer = await client.query("SELECT name FROM users WHERE id = $1", [req.userId]);
      const verdict = status === "approved" ? "承認" : "却下";
      const note = comment.value ? `（${comment.value}）` : "";
      await client.query(
        `INSERT INTO notifications (household_id, user_id, type, message)
         VALUES ($1, $2, 'approval_result', $3)`,
        [req.householdId, decided.requested_by, `「${decided.item_name}」の購入が、${reviewer.rows[0]?.name ?? "家族"}さんに${verdict}されました${note}`]
      );
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }

    emit(req, "approval:reviewed", { id, status });
    res.json({ success: true, data: await listPayload(req.householdId!, req.userId!) });
  });
}

router.put("/:id/approve", decide("approved"));
router.put("/:id/reject", decide("rejected"));

export default router;
