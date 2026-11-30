import express from "express";
import cors from "cors";
import helmet from "helmet";
import { createServer } from "node:http";
import { Server } from "socket.io";
import { appConfig } from "./config/app-config.js";
import { errorHandler } from "./middleware/error-handler.js";

// Route imports
import authRouter from "./routes/auth.js";
import householdsRouter from "./routes/households.js";
import categoriesRouter from "./routes/categories.js";
import itemsRouter from "./routes/items.js";
import notificationsRouter from "./routes/notifications.js";
import kiroRouter from "./routes/kiro.js";
import ocrRouter from "./routes/ocr.js";

const app = express();
const httpServer = createServer(app);

// Socket.io setup
const io = new Server(httpServer, {
  cors: {
    origin: process.env.FRONTEND_URL || "http://localhost:5173",
    methods: ["GET", "POST"],
  },
});

// Make io available to route handlers via app.get("io")
app.set("io", io);

// Middleware
app.use(cors());
app.use(helmet());
app.use(express.json({ limit: "10mb" }));

// Mount routes
app.use("/api/auth", authRouter);
app.use("/api/households", householdsRouter);
app.use("/api/categories", categoriesRouter);
app.use("/api/items", itemsRouter);
app.use("/api/notifications", notificationsRouter);
app.use("/api/kiro", kiroRouter);
app.use("/api/ocr", ocrRouter);

// Health check
app.get("/api/health", (_req, res) => {
  res.json({ success: true, data: { status: "ok", app: appConfig.appName } });
});

// Global error handler (must be after all routes)
app.use(errorHandler);

// Socket.io connection handling
io.on("connection", (socket) => {
  console.log(`Socket connected: ${socket.id}`);

  // Client joins their household room
  socket.on("join:household", (householdId: string) => {
    socket.join(householdId);
    console.log(`Socket ${socket.id} joined household ${householdId}`);
  });

  socket.on("disconnect", () => {
    console.log(`Socket disconnected: ${socket.id}`);
  });
});

// Start server
const PORT = process.env.PORT || 3001;

httpServer.listen(PORT, () => {
  console.log(`🚀 ${appConfig.appIcon} ${appConfig.appName} backend running on port ${PORT}`);
});
