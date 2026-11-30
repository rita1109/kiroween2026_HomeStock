import client from "./client";

export interface Item {
  id: string;
  household_id: string;
  category_id: string;
  name: string;
  quantity: number;
  expiry_date?: string | null;
  price?: number | null;
  memo?: string | null;
  image_url?: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  category_name?: string;
  category_icon?: string;
}

export interface CreateItemData {
  name: string;
  category_id: string;
  quantity: number;
  expiry_date?: string | null;
  price?: number | null;
  memo?: string | null;
}

export async function getItems(categoryId?: string): Promise<Item[]> {
  const params = categoryId ? { category_id: categoryId } : {};
  const { data } = await client.get<Item[]>("/api/items", { params });
  return data;
}

export async function getItem(id: string): Promise<Item> {
  const { data } = await client.get<Item>(`/api/items/${id}`);
  return data;
}

/**
 * アイテム作成（冪等性キー対応）
 * idempotencyKey を渡すと Idempotency-Key ヘッダが送られ、
 * 同じキーでの二重送信はバックエンドが前回のレスポンスを返す。
 */
export async function createItem(
  itemData: CreateItemData,
  idempotencyKey?: string
): Promise<Item> {
  const headers: Record<string, string> = {};
  if (idempotencyKey) {
    headers["Idempotency-Key"] = idempotencyKey;
  }
  const { data } = await client.post<Item>("/api/items", itemData, { headers });
  return data;
}

export async function updateItem(
  id: string,
  itemData: Partial<CreateItemData>
): Promise<Item> {
  const { data } = await client.put<Item>(`/api/items/${id}`, itemData);
  return data;
}

export async function deleteItem(id: string): Promise<void> {
  await client.delete(`/api/items/${id}`);
}
