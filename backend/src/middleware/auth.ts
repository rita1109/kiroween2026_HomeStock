import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";

export interface AuthPayload {
  userId: string;
}

declare global {
  namespace Express {
    interface Request {
      userId?: string;
      householdId?: string;
    }
  }
}

export function authMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "認証トークンがありません" } });
    return;
  }

  const token = authHeader.split(" ")[1];

  try {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      console.error("JWT_SECRET is not set");
      res
        .status(500)
        .json({ success: false, error: { code: "INTERNAL", message: "サーバーエラー" } });
      return;
    }

    const decoded = jwt.verify(token, secret, { algorithms: ["HS256"] }) as AuthPayload;
    req.userId = decoded.userId;
    next();
  } catch {
    res
      .status(401)
      .json({ success: false, error: { code: "UNAUTHORIZED", message: "無効なトークンです" } });
  }
}
