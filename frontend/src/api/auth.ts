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

export async function getMe(): Promise<User> {
  const { data } = await client.get<User>("/api/auth/me");
  return data;
}
