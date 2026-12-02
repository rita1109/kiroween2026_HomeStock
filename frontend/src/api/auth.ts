import client from "./client";

export interface User {
  id: string;
  email: string;
  name: string;
  household_id?: string;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export async function register(
  email: string,
  password: string,
  name: string
): Promise<AuthResponse> {
  const { data } = await client.post<AuthResponse>("/api/auth/register", {
    email,
    password,
    name,
  });
  return data;
}

export async function login(
  email: string,
  password: string
): Promise<AuthResponse> {
  const { data } = await client.post<AuthResponse>("/api/auth/login", {
    email,
    password,
  });
  return data;
}

export interface HandoffStart {
  code: string;
  expires_in: number;
  target: { appId: string; appName: string; url: string };
}

/** 別のアプリへ移るための、使い捨てのコードを発行する（60秒・1回限り） */
export async function startHandoff(targetAppId: string): Promise<HandoffStart> {
  const { data } = await client.post<HandoffStart>("/api/auth/handoff", { target: targetAppId });
  return data;
}

/** 移動元のアプリで発行されたコードを引き換えて、このアプリのログイン用トークンを受け取る */
export async function redeemHandoff(code: string): Promise<AuthResponse> {
  const { data } = await client.post<AuthResponse>("/api/auth/handoff/redeem", { code });
  return data;
}

export async function getMe(): Promise<User> {
  const { data } = await client.get<User>("/api/auth/me");
  return data;
}
