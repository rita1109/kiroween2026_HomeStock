import client from "./client";

export interface ShoppingItem {
  id: string;
  household_id: string;
  name: string;
  note: string | null;
  added_by: string;
  added_by_name?: string;
  status: "open" | "done" | "dropped";
  done_at: string | null;
  sort_order: number;
  created_at: string;
}

export async function getShoppingItems(): Promise<ShoppingItem[]> {
  const { data } = await client.get<ShoppingItem[]>("/api/shopping");
  return data;
}

export async function createShoppingItem(name: string, note?: string): Promise<ShoppingItem> {
  const { data } = await client.post<ShoppingItem>("/api/shopping", { name, note });
  return data;
}

export async function updateShoppingItem(
  id: string,
  updates: Partial<Pick<ShoppingItem, "name" | "note" | "status">>
): Promise<ShoppingItem> {
  const { data } = await client.put<ShoppingItem>(`/api/shopping/${id}`, updates);
  return data;
}

export async function deleteShoppingItem(id: string): Promise<void> {
  await client.delete(`/api/shopping/${id}`);
}

export async function clearDoneItems(): Promise<void> {
  await client.delete("/api/shopping/clear-done");
}
