/**
 * 購入の稟議（承認）の、入力の検証（純粋関数）。DB や HTTP には依存しない。
 */

export const ITEM_NAME_MAX = 100;
export const REASON_MAX = 1000;
export const COMMENT_MAX = 500;
/** 予定金額の上限（円）。誤入力の桁あふれを防ぐ */
export const AMOUNT_MAX = 100_000_000;

export interface ApprovalInput {
  itemName: string;
  amount: number;
  reason: string;
}

export type Validation<T> = { ok: true; value: T } | { ok: false; field: string; message: string };

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

/** 申請の入力を検証する。前後の空白は取り除く */
export function validateApprovalRequest(body: unknown): Validation<ApprovalInput> {
  const input = (body ?? {}) as Record<string, unknown>;

  const itemName = text(input.item_name);
  if (itemName.length === 0 || itemName.length > ITEM_NAME_MAX) {
    return { ok: false, field: "item_name", message: `品名は1〜${ITEM_NAME_MAX}文字で入力してください` };
  }

  const amount = input.amount;
  if (typeof amount !== "number" || !Number.isInteger(amount) || amount < 1 || amount > AMOUNT_MAX) {
    return { ok: false, field: "amount", message: `予定金額は1円以上${AMOUNT_MAX.toLocaleString("ja-JP")}円以下の整数で入力してください` };
  }

  const reason = text(input.reason);
  if (reason.length === 0 || reason.length > REASON_MAX) {
    return { ok: false, field: "reason", message: `購入の理由は1〜${REASON_MAX}文字で入力してください` };
  }

  return { ok: true, value: { itemName, amount, reason } };
}

/** 承認・却下のコメント（任意）を検証する。空なら null */
export function validateComment(value: unknown): Validation<string | null> {
  if (value === undefined || value === null) return { ok: true, value: null };
  if (typeof value !== "string") return { ok: false, field: "comment", message: "コメントは文字列で入力してください" };
  const comment = value.trim();
  if (comment.length > COMMENT_MAX) {
    return { ok: false, field: "comment", message: `コメントは${COMMENT_MAX}文字以内で入力してください` };
  }
  return { ok: true, value: comment.length === 0 ? null : comment };
}

export type ApprovalStatus = "pending" | "approved" | "rejected";

/**
 * 判断が通らなかった理由。判断は 1 つの UPDATE 文で行うので、0 件のときに、原因を調べて返す。
 * 申請が見つからない（他の世帯のものを含む）→ not_found、本人 → forbidden、判断済み → conflict
 */
export function decisionFailure(
  request: { requested_by: string; status: ApprovalStatus } | undefined,
  userId: string
): "not_found" | "forbidden" | "conflict" {
  if (!request) return "not_found";
  if (request.requested_by === userId) return "forbidden";
  return "conflict";
}
