import client from "./client";

export interface KiroSettings {
  id: string;
  user_id: string;
  costume: "halloween" | "christmas" | "default";
  updated_at: string;
}

export interface KiroAlertItem {
  name: string;
  quantity?: number;
  days_left?: number;
  expiry_date?: string;
}

export interface KiroMessage {
  message: string;
  type: "greeting" | "expiry_warning" | "low_stock_warning" | "all_good";
  items?: KiroAlertItem[];
}

export async function getKiroSettings(): Promise<KiroSettings> {
  const { data } = await client.get<KiroSettings>("/api/kiro/settings");
  return data;
}

export async function updateKiroSettings(
  costume: string
): Promise<KiroSettings> {
  const { data } = await client.put<KiroSettings>("/api/kiro/settings", {
    costume,
  });
  return data;
}

export async function getKiroMessage(): Promise<KiroMessage> {
  const { data } = await client.get<KiroMessage>("/api/kiro/message");
  return data;
}
