/**
 * 稟議（購入の承認）の、画面側の判断（純粋関数）。
 */

/**
 * 在庫の登録画面で、稟議を勧めるか。「単価 × 数量」が、config の稟議を促す金額以上のとき。
 * 金額か数量が未入力・0 のとき、しきい値が未設定（null）のときは勧めない。
 */
export function shouldSuggestApproval(unitPrice: number | null, quantity: number, threshold: number | null): boolean {
  if (threshold === null || !Number.isFinite(threshold) || threshold <= 0) return false;
  if (unitPrice === null || !Number.isFinite(unitPrice) || unitPrice <= 0) return false;
  if (!Number.isFinite(quantity) || quantity <= 0) return false;
  return unitPrice * quantity >= threshold;
}

/** 稟議の画面へ、品名と金額を引き継ぐための、アプリ内の移動先 */
export function approvalPath(itemName: string, amount: number): string {
  const params = new URLSearchParams();
  if (itemName.trim()) params.set("item", itemName.trim().slice(0, 100));
  if (Number.isFinite(amount) && amount > 0) params.set("amount", String(Math.round(amount)));
  const query = params.toString();
  return query ? `/approvals?${query}` : "/approvals";
}
