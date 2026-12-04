-- 購入の稟議（承認）機能（spec: purchase-approval）
--
-- 1) purchase_requests: 購入の申請と、その判断（承認・却下）
-- 2) notifications.user_id: 特定のユーザー宛ての通知（NULL は、これまでどおり世帯全体向け）
--
-- 何度実行しても安全。既存の通知は変わらない（user_id が NULL のまま）。

CREATE TABLE IF NOT EXISTS purchase_requests (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  household_id UUID NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  requested_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  item_name VARCHAR(100) NOT NULL,
  amount INT NOT NULL CHECK (amount > 0),
  reason TEXT NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  review_comment TEXT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_purchase_requests_household
  ON purchase_requests (household_id, created_at DESC);

ALTER TABLE notifications ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_notifications_user
  ON notifications (user_id) WHERE user_id IS NOT NULL;
