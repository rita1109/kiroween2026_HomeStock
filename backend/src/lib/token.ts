import jwt from "jsonwebtoken";

/** ログイン用の JWT を発行する。JWT_SECRET は起動時（index.ts）に検証済み */
export function signAuthToken(userId: string): string {
  return jwt.sign({ userId }, process.env.JWT_SECRET!, { expiresIn: "7d", algorithm: "HS256" });
}
