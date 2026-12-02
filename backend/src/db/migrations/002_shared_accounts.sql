-- 1つのアカウントで、2つのアプリを使えるようにする（アカウント共通・世帯はアプリごと）
--
-- 1) households.app_id: その世帯がどのアプリのものか。世帯・在庫・カテゴリは、アプリごとに別々に持つ。
--    同じユーザーが、おうちストックと防災のそれぞれに世帯を持てる。
-- 2) login_handoffs: アプリ間の移動で再ログインしなくて済むようにする、使い捨てのコード。
--
-- 何度実行しても安全。既存の行は消さない。

ALTER TABLE households ADD COLUMN IF NOT EXISTS app_id VARCHAR(50);

-- 既存の世帯（この変更より前に作られたもの）の振り分け。
-- 防災のカテゴリ（水・医薬品）を持つ世帯は防災、それ以外はおうちストックとみなす。
-- 新しいDBには既存の世帯がないので、何も起きない。
UPDATE households h
SET app_id = 'homestock-disaster'
WHERE h.app_id IS NULL
  AND EXISTS (SELECT 1 FROM categories c WHERE c.household_id = h.id AND c.name = '水')
  AND EXISTS (SELECT 1 FROM categories c WHERE c.household_id = h.id AND c.name = '医薬品');

UPDATE households SET app_id = 'homestock' WHERE app_id IS NULL;

ALTER TABLE households ALTER COLUMN app_id SET NOT NULL;

-- アプリ間の移動用の、使い捨てコード。コードそのものは保存せず、ハッシュだけを持つ。
CREATE TABLE IF NOT EXISTS login_handoffs (
  code_hash CHAR(64) PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_app_id VARCHAR(50) NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_login_handoffs_expires ON login_handoffs (expires_at);
