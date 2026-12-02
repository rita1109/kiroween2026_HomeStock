import { Router } from "express";
import pool from "../config/database.js";
import { appConfig } from "../config/app-config.js";
import { relatedApps } from "../config/related-apps.js";
import { authMiddleware } from "../middleware/auth.js";
import { fail, asyncHandler } from "../lib/errors.js";
import { HANDOFF_TTL_SECONDS, generateHandoffCode, hashHandoffCode, isWellFormedCode } from "../lib/handoff.js";
import { signAuthToken } from "../lib/token.js";

/**
 * アプリ間の移動（同じアカウントで、おうちストック ⇄ 防災 を行き来する）。
 *
 *   POST /api/auth/handoff         移動元のアプリ: 移動先を指定して、使い捨てのコードを発行する（要ログイン）
 *   POST /api/auth/handoff/redeem  移動先のアプリ: コードを引き換えて、ログイン用のトークンを受け取る
 *
 * コードは 60 秒・1 回限りで、移動先のアプリ ID に結び付く（lib/handoff.ts）。
 * 引き換えはログイン失敗と同じレート制限をかける（index.ts）。
 */

const router = Router();

// POST /api/auth/handoff  { target: "<移動先のアプリ ID>" }
router.post(
  "/",
  authMiddleware,
  asyncHandler(async (req, res) => {
    const target = relatedApps.find((a) => a.appId === req.body?.target);
    if (!target) {
      fail("VALIDATION_ERROR", "移動先のアプリが正しくありません", { field: "target" });
    }

    const code = generateHandoffCode();
    // 期限切れのコードは、発行のついでに片付ける
    await pool.query("DELETE FROM login_handoffs WHERE expires_at < NOW()");
    await pool.query(
      `INSERT INTO login_handoffs (code_hash, user_id, target_app_id, expires_at)
       VALUES ($1, $2, $3, NOW() + make_interval(secs => $4))`,
      [hashHandoffCode(code), req.userId, target.appId, HANDOFF_TTL_SECONDS]
    );

    res.status(201).json({
      success: true,
      data: { code, expires_in: HANDOFF_TTL_SECONDS, target: { appId: target.appId, appName: target.appName, url: target.url } },
    });
  })
);

// POST /api/auth/handoff/redeem  { code }
router.post(
  "/redeem",
  asyncHandler(async (req, res) => {
    const { code } = req.body ?? {};
    const invalid = () => fail("UNAUTHORIZED", "リンクの有効期限が切れたか、すでに使われています。もとのアプリからもう一度開いてください");

    if (!isWellFormedCode(code)) invalid();

    // 取り出しと削除を 1 回の文で行う（同じコードを同時に使われても、通るのは 1 回だけ）。
    // このアプリ宛てでないコードは、削除もしない。
    const result = await pool.query(
      `DELETE FROM login_handoffs
       WHERE code_hash = $1 AND target_app_id = $2 AND expires_at > NOW()
       RETURNING user_id`,
      [hashHandoffCode(code as string), appConfig.appId]
    );
    if (result.rowCount === 0) invalid();

    const user = await pool.query("SELECT id, email, name, created_at FROM users WHERE id = $1", [result.rows[0].user_id]);
    if (user.rowCount === 0) invalid();

    const u = user.rows[0];
    res.json({
      success: true,
      data: { user: { id: u.id, email: u.email, name: u.name, created_at: u.created_at }, token: signAuthToken(u.id) },
    });
  })
);

export default router;
