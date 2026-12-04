import { Router } from "express";
import { appConfig } from "../config/app-config.js";
import { buildIconSvg, buildManifest } from "../lib/manifest.js";

/**
 * アプリ情報（manifest）とアイコン。認証なし。どちらも config から作る。
 *   GET /api/manifest.webmanifest
 *   GET /api/manifest-icon.svg
 */

const router = Router();

router.get("/manifest.webmanifest", (_req, res) => {
  res.type("application/manifest+json").json(buildManifest(appConfig));
});

router.get("/manifest-icon.svg", (_req, res) => {
  res.type("image/svg+xml").send(buildIconSvg(appConfig));
});

export default router;
