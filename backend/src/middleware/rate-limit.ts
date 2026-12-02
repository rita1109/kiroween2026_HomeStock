import rateLimit from "express-rate-limit";

/**
 * 公開サーバー向けのレート制限（IPアドレス単位）。
 * リバースプロキシの後ろでは TRUST_PROXY を設定しないと、全員が同じIPに見えてしまう。
 */
function limiter(options: { windowMs: number; limit: number; message: string; skipSuccessfulRequests?: boolean }) {
  return rateLimit({
    windowMs: options.windowMs,
    limit: options.limit,
    skipSuccessfulRequests: options.skipSuccessfulRequests ?? false,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: {
      success: false,
      error: { code: "TOO_MANY_REQUESTS", message: options.message },
    },
  });
}

/** API全体: 1分に300回まで */
export const apiLimiter = limiter({
  windowMs: 60_000,
  limit: 300,
  message: "リクエストが多すぎます。少し待ってからお試しください",
});

/** ログイン: 失敗を15分に10回まで（成功は数えない。パスワード総当たり対策） */
export const loginLimiter = limiter({
  windowMs: 15 * 60_000,
  limit: 10,
  skipSuccessfulRequests: true,
  message: "ログインの失敗が続いています。15分ほど待ってからお試しください",
});

/** 新規登録: 1時間に10回まで（アカウントの大量作成対策） */
export const registerLimiter = limiter({
  windowMs: 60 * 60_000,
  limit: 10,
  message: "登録の回数が多すぎます。しばらく待ってからお試しください",
});

/** レシート読み取り: 1分に10回まで（CPUを使う処理のため） */
export const ocrLimiter = limiter({
  windowMs: 60_000,
  limit: 10,
  message: "読み取りの回数が多すぎます。少し待ってからお試しください",
});
