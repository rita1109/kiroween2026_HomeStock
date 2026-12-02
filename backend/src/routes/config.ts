import { Router } from "express";
import { appConfig } from "../config/app-config.js";
import { relatedApps } from "../config/related-apps.js";

const router = Router();

/**
 * GET /api/config
 * フロントエンドが画面を切り替えるための公開設定。
 * ログイン前の画面（ログイン・登録）でもアプリ名を出すため認証は不要。
 * セリフテンプレートや閾値など、画面表示に不要な値は返さない。
 */
router.get("/", (_req, res) => {
  res.json({
    success: true,
    data: {
      appId: appConfig.appId,
      appName: appConfig.appName,
      appIcon: appConfig.appIcon,
      description: appConfig.description,
      features: appConfig.features,
      approvalThreshold: appConfig.alertRules.approvalThreshold ?? null,
      // 同じアカウントで行き来できる、ほかのアプリ（URL が設定されているものだけ）
      relatedApps,
    },
  });
});

export default router;
