import client from "./client";

export type ApprovalStatus = "pending" | "approved" | "rejected";

export interface Approval {
  id: string;
  item_name: string;
  /** 予定金額（円） */
  amount: number;
  reason: string;
  status: ApprovalStatus;
  review_comment: string | null;
  reviewed_at: string | null;
  created_at: string;
  requested_by: string;
  requested_by_name: string;
  reviewed_by: string | null;
  reviewed_by_name: string | null;
}

export interface Approvals {
  items: Approval[];
  /** 自分のユーザー ID（自分の申請かの判定に使う） */
  me: string;
  /** 自分が承認・却下できる、保留中の申請の件数 */
  pending_for_me: number;
  /** 自分以外の世帯のメンバー数（0 のときは、承認できる人がいない） */
  other_members: number;
  kiro_message: string | null;
}

export async function getApprovals(): Promise<Approvals> {
  const { data } = await client.get<Approvals>("/api/approvals");
  return data;
}

/** 二重送信を防ぐため、同じ操作の再送には同じ idempotencyKey を渡す */
export async function createApproval(
  request: { item_name: string; amount: number; reason: string },
  idempotencyKey?: string
): Promise<Approvals> {
  const headers: Record<string, string> = {};
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
  const { data } = await client.post<Approvals>("/api/approvals", request, { headers });
  return data;
}

export async function decideApproval(id: string, decision: "approve" | "reject", comment?: string): Promise<Approvals> {
  const { data } = await client.put<Approvals>(`/api/approvals/${id}/${decision}`, { comment: comment || undefined });
  return data;
}
