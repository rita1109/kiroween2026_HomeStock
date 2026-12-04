import express from "express";
import cors from "cors";
import helmet from "helmet";
import jwt from "jsonwebtoken";
import { createServer } from "node:http";
import { Server } from "socket.io";
import { appConfig } from "./config/app-config.js";
import { errorHandler } from "./middleware/error-handler.js";
import {
  apiLimiter,
  loginLimiter,
  registerLimiter,
  ocrLimiter,
} from "./middleware/rate-limit.js";
import pool from "./config/database.js";

// Route imports
import authRouter from "./routes/auth.js";
import householdsRouter from "./routes/households.js";
import categoriesRouter from "./routes/categories.js";
import itemsRouter from "./routes/items.js";
import notificationsRouter from "./routes/notifications.js";
import kiroRouter from "./routes/kiro.js";
import ocrRouter from "./routes/ocr.js";
import shoppingRouter from "./routes/shopping.js";
import configRouter from "./routes/config.js";
import disasterRouter from "./routes/disaster.js";
import expensesRouter from "./routes/expenses.js";
import handoffRouter from "./routes/handoff.js";
import dealsRouter from "./routes/deals.js";
import manifestRouter from "./routes/manifest.js";
import approvalsRouter from "./routes/approvals.js";
import { runMigrations } from "./db/migrate.js";
import { languageMiddleware } from "./lib/lang.js";
import { findHouseholdId } from "./lib/app-household.js";

// ── Startup validation ──
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  console.error("FATAL: JWT_SECRET environment variable is not set");
  process.exit(1);
}

// 本番では、短い秘密鍵や開発用の既定値のままの起動を許さない
if (process.env.NODE_ENV === "production") {
  if (JWT_SECRET.length < 32 || JWT_SECRET.startsWith("dev-secret")) {
    console.error(
      "FATAL: JWT_SECRET is too weak for production (use 32+ random characters)"
    );
    process.exit(1);
  }
}

const FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:5173";

const app = express();
const httpServer = createServer(app);

// リバースプロキシ（Caddy）の背後では、実際のクライアントIPを X-Forwarded-For から読む。
// レート制限がIP単位で働くために必要。値は信頼するプロキシの段数。
if (process.env.TRUST_PROXY) {
  app.set("trust proxy", Number(process.env.TRUST_PROXY));
}

// Socket.io setup
const io = new Server(httpServer, {
  cors: {
    origin: FRONTEND_URL,
    methods: ["GET", "POST"],
  },
});

// Make io available to route handlers via app.get("io")
app.set("io", io);

// ── Middleware ──

// CORS: restrict to actual frontend origin
app.use(cors({ origin: FRONTEND_URL }));
app.use(helmet());

// 画像を送る OCR だけ 10MB まで許可する。
// 全体用のパーサー（1MB）より先に登録すること。先に本文を読んだパーサーが優先され、
// 後ろにある全体用はスキップされる。順序を逆にすると OCR の画像が 413 で弾かれる。
app.use("/api/ocr", express.json({ limit: "10mb" }));
app.use(express.json({ limit: "1mb" }));

// 言語（Accept-Language: ja | en）。英語のときは、エラーの文も英語にする。
// レート制限のエラー（429）も英語にできるよう、その前に置く
app.use("/api", languageMiddleware);

// Rate limiting
app.use("/api", apiLimiter);
app.use("/api/auth/login", loginLimiter);
app.use("/api/auth/register", registerLimiter);
// アプリ間の移動コードの引き換え。コードの総当たりを防ぐため、ログインと同じ制限をかける
app.use("/api/auth/handoff/redeem", loginLimiter);
app.use("/api/ocr", ocrLimiter);

// Mount routes
app.use("/api/config", configRouter);
// アプリ情報（manifest）とアイコン。認証なし
app.use("/api", manifestRouter);
app.use("/api/auth/handoff", handoffRouter);
app.use("/api/auth", authRouter);
app.use("/api/households", householdsRouter);
app.use("/api/categories", categoriesRouter);
app.use("/api/items", itemsRouter);
app.use("/api/notifications", notificationsRouter);
app.use("/api/kiro", kiroRouter);
app.use("/api/ocr", ocrRouter);
app.use("/api/shopping", shoppingRouter);
// 機能フラグ（personCalculation / checklist）が無効なアプリでは、中で 404 になる
app.use("/api/disaster", disasterRouter);
// 機能フラグ（costTracking）が無効なアプリでは、中で 404 になる
app.use("/api/expenses", expensesRouter);
// 機能フラグ（dealLinks）が無効なアプリでは、中で 404 になる
app.use("/api/deals", dealsRouter);
// 機能フラグ（purchaseApproval）が無効なアプリでは、中で 404 になる
app.use("/api/approvals", approvalsRouter);

// Health check
app.get("/api/health", (_req, res) => {
  res.json({ success: true, data: { status: "ok", app: appConfig.appName } });
});

// Global error handler (must be after all routes)
app.use(errorHandler);

// ── Socket.io with authentication ──
// Verify JWT on connection and restrict room joins to user's own household
io.on("connection", async (socket) => {
  const token = socket.handshake.auth?.token as string | undefined;
  if (!token) {
    socket.disconnect(true);
    return;
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET, {
      algorithms: ["HS256"],
    }) as { userId: string };
    // このアプリの世帯の部屋にだけ参加させる（アカウントは共通だが、世帯はアプリごと）
    const householdId = await findHouseholdId(pool, payload.userId, appConfig.appId);

    if (householdId) {
      socket.join(householdId);
      socket.data.userId = payload.userId;
      socket.data.householdId = householdId;
    }
  } catch {
    socket.disconnect(true);
  }
});

// Start server
const PORT = process.env.PORT || 3001;

// スキーマの変更（db/migrations）を、データを消さずに適用してから受け付けを始める
runMigrations()
  .then(() => {
    httpServer.listen(PORT, () => {
      console.log(`🚀 ${appConfig.appIcon} ${appConfig.appName} backend running on port ${PORT}`);
    });
  })
  .catch((err) => {
    console.error("FATAL: データベースのマイグレーションに失敗しました", err);
    process.exit(1);
  });
