import express from "express";
import cors from "cors";
import helmet from "helmet";
import jwt from "jsonwebtoken";
import { createServer } from "node:http";
import { Server } from "socket.io";
import { appConfig } from "./config/app-config.js";
import { errorHandler } from "./middleware/error-handler.js";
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

// ── Startup validation ──
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  console.error("FATAL: JWT_SECRET environment variable is not set");
  process.exit(1);
}

const FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:5173";

const app = express();
const httpServer = createServer(app);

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

// [FIX] CORS: restrict to actual frontend origin (was: allow all)
app.use(cors({ origin: FRONTEND_URL }));
app.use(helmet());

// Default body limit 1MB, OCR route overrides to 10MB
app.use(express.json({ limit: "1mb" }));

// Mount routes (OCR gets its own body limit)
app.use("/api/config", configRouter);
app.use("/api/auth", authRouter);
app.use("/api/households", householdsRouter);
app.use("/api/categories", categoriesRouter);
app.use("/api/items", itemsRouter);
app.use("/api/notifications", notificationsRouter);
app.use("/api/kiro", kiroRouter);
app.use("/api/ocr", express.json({ limit: "10mb" }), ocrRouter);
app.use("/api/shopping", shoppingRouter);

// Health check
app.get("/api/health", (_req, res) => {
  res.json({ success: true, data: { status: "ok", app: appConfig.appName } });
});

// Global error handler (must be after all routes)
app.use(errorHandler);

// ── Socket.io with authentication ──
// [FIX] Verify JWT on connection and restrict room joins to user's own household
io.on("connection", async (socket) => {
  const token = socket.handshake.auth?.token as string | undefined;
  if (!token) {
    socket.disconnect(true);
    return;
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET) as { userId: string };
    const result = await pool.query(
      "SELECT household_id FROM household_members WHERE user_id = $1 LIMIT 1",
      [payload.userId]
    );

    if (result.rows.length > 0) {
      const householdId = result.rows[0].household_id;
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

httpServer.listen(PORT, () => {
  console.log(`🚀 ${appConfig.appIcon} ${appConfig.appName} backend running on port ${PORT}`);
});
