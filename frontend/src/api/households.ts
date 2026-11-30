import client from "./client";

export interface HouseholdMember {
  id: string;
  user_id: string;
  name: string;
  email: string;
  role: "owner" | "member";
  joined_at: string;
}

export interface Household {
  id: string;
  name: string;
  invite_code: string;
  created_by: string;
  members: HouseholdMember[];
  created_at: string;
}

export interface QrCodeResponse {
  invite_code: string;
  invite_url: string;
}

export async function createHousehold(name: string): Promise<Household> {
  const { data } = await client.post<Household>("/api/households", { name });
  return data;
}

export async function getHousehold(id: string): Promise<Household> {
  const { data } = await client.get<Household>(`/api/households/${id}`);
  return data;
}

export async function joinHousehold(inviteCode: string): Promise<Household> {
  const { data } = await client.post<Household>("/api/households/join", {
    invite_code: inviteCode,
  });
  return data;
}

export async function getQrCode(id: string): Promise<QrCodeResponse> {
  const { data } = await client.get<QrCodeResponse>(
    `/api/households/${id}/qr`
  );
  return data;
}
