import { Router } from "express";
import { appConfig, dataLabels, localizedConfig } from "../config/app-config.js";
import { relatedApps } from "../config/related-apps.js";
import { pickMessage } from "../lib/template.js";

const router = Router();

/**
 * GET /api/config
 * フロントエンドが画面を切り替えるための公開設定。
 * ログイン前の画面（ログイン・登録）でもアプリ名を出すため認証は不要。
 * セリフテンプレートや閾値など、画面表示に不要な値は返さない。
 * アプリ名・説明・セリフは、リクエストの言語（Accept-Language）に合わせる。
 */
router.get("/", (req, res) => {
  const config = localizedConfig(req.lang);
  res.json({
    success: true,
    data: {
      appId: appConfig.appId,
      appName: config.appName,
      appIcon: appConfig.appIcon,
      description: config.description,
      features: appConfig.features,
      approvalThreshold: appConfig.alertRules.approvalThreshold ?? null,
      // 同じアカウントで行き来できる、ほかのアプリ（URL が設定されているものだけ）
      // 相手のアプリ名は、英語のときは英語名（messages.en.json）。appNameEn は画面には返さない
      relatedApps: relatedApps.map(({ appNameEn, ...app }) => ({ ...app, appName: req.lang === "en" ? appNameEn ?? app.appName : app.appName })),
      // 高額な買い物を登録するときに出す、稟議の提案のセリフ（config のテンプレートから選ぶ）
      approvalSuggestion: appConfig.features.purchaseApproval
        ? pickMessage(config.kiro.approvalScreens?.suggest)
        : null,
      // DB に日本語で保存されている初期の名前（カテゴリ・単位・避難袋の持ち物）の、英語の名前。日本語のときは空
      labels: req.lang === "en" ? dataLabels() : {},
    },
  });
});

export default router;
