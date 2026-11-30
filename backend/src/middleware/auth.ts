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
    res.status(401).json({ success: false, error: "認証トークンがありません" });
    return;
  }

  const token = authHeader.split(" ")[1];

  try {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      res
        .status(500)
        .json({ success: false, error: "JWT_SECRET が設定されていません" });
      return;
    }

    const decoded = jwt.verify(token, secret) as AuthPayload;
    req.userId = decoded.userId;
    next();
  } catch {
    res
      .status(401)
      .json({ success: false, error: "無効なトークンです" });
  }
}
