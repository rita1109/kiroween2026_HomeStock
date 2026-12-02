import client from "./client";

export interface DisasterSettings {
  member_count: number;
  target_days: number;
  updated_at: string;
  kiro_message: string | null;
}

export interface CategorySufficiency {
  name: string;
  icon: string;
  unit: string | null;
  stock: number;
  required: number;
  /** 0〜1 */
  ratio: number;
  days_covered: number;
}

export interface Sufficiency {
  member_count: number;
  target_days: number;
  overall: { ratio: number; days_covered: number; weakest: string } | null;
  categories: CategorySufficiency[];
  /** 1人1日あたりの量が未設定で、計算から除いたカテゴリ */
  excluded: string[];
  kiro_message: string | null;
}

export interface ChecklistItem {
  id: string;
  name: string;
  is_checked: boolean;
  sort_order: number;
}

export interface Checklist {
  items: ChecklistItem[];
  checked: number;
  total: number;
  /** 0〜1 */
  rate: number;
  kiro_message: string | null;
}

export async function getDisasterSettings(): Promise<DisasterSettings> {
  const { data } = await client.get<DisasterSettings>("/api/disaster/settings");
  return data;
}

export async function updateDisasterSettings(
  updates: Partial<Pick<DisasterSettings, "member_count" | "target_days">>
): Promise<DisasterSettings> {
  const { data } = await client.put<DisasterSettings>("/api/disaster/settings", updates);
  return data;
}

export async function getSufficiency(): Promise<Sufficiency> {
  const { data } = await client.get<Sufficiency>("/api/disaster/sufficiency");
  return data;
}

export async function getChecklist(): Promise<Checklist> {
  const { data } = await client.get<Checklist>("/api/disaster/checklist");
  return data;
}

/** 二重送信を防ぐため、同じ操作の再送には同じ idempotencyKey を渡す */
export async function addChecklistItem(name: string, idempotencyKey?: string): Promise<Checklist> {
  const headers: Record<string, string> = {};
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
  const { data } = await client.post<Checklist>("/api/disaster/checklist", { name }, { headers });
  return data;
}

export async function setChecklistItemChecked(id: string, isChecked: boolean): Promise<Checklist> {
  const { data } = await client.put<Checklist>(`/api/disaster/checklist/${id}`, { is_checked: isChecked });
  return data;
}

export async function deleteChecklistItem(id: string): Promise<Checklist> {
  const { data } = await client.delete<Checklist>(`/api/disaster/checklist/${id}`);
  return data;
}

/** 充足率の色分け。80%以上は緑、50〜79%は橙、50%未満は赤 */
export function levelColor(ratio: number): string {
  if (ratio >= 0.8) return "var(--color-success)";
  if (ratio >= 0.5) return "var(--color-warning)";
  return "var(--color-danger)";
}

export const percent = (ratio: number): number => Math.round(ratio * 100);
