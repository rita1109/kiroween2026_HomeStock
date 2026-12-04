import client from "./client";

export interface Notification {
  id: string;
  household_id: string;
  item_id?: string | null;
  type: "expiry" | "low_stock" | "reminder" | "approval" | "approval_result";
  message: string;
  is_read: boolean;
  created_at: string;
  read_at?: string | null;
}

export async function getNotifications(): Promise<Notification[]> {
  const { data } = await client.get<Notification[]>("/api/notifications");
  return data;
}

export async function markAsRead(id: string): Promise<Notification> {
  const { data } = await client.put<Notification>(
    `/api/notifications/${id}/read`
  );
  return data;
}
