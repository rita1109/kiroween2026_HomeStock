CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- users
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  email VARCHAR(255) UNIQUE NOT NULL,
  password VARCHAR(255) NOT NULL,
  name VARCHAR(100) NOT NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- households
CREATE TABLE households (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(100) NOT NULL,
  -- どのアプリの世帯か（アカウントは共通で、世帯はアプリごと）。db/migrations/002_shared_accounts.sql と同じ形
  app_id VARCHAR(50) NOT NULL,
  invite_code VARCHAR(20) UNIQUE NOT NULL,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- household_members
CREATE TABLE household_members (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  household_id UUID REFERENCES households(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  role VARCHAR(20) DEFAULT 'member',
  joined_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(household_id, user_id)
);

-- categories
CREATE TABLE categories (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  household_id UUID REFERENCES households(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  icon VARCHAR(10),
  sort_order INT DEFAULT 0,
  created_at TIMESTAMP DEFAULT NOW()
);

-- items
CREATE TABLE items (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  household_id UUID REFERENCES households(id) ON DELETE CASCADE,
  category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
  name VARCHAR(255) NOT NULL,
  quantity INT NOT NULL DEFAULT 0,
  expiry_date DATE,
  price INT,
  memo TEXT,
  image_url VARCHAR(500),
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- notifications
CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  household_id UUID REFERENCES households(id) ON DELETE CASCADE,
  item_id UUID REFERENCES items(id) ON DELETE CASCADE,
  type VARCHAR(20) NOT NULL,
  message TEXT NOT NULL,
  -- 英語版の文（db/migrations/005_notification_message_en.sql と同じ形）。NULL のときは message を使う
  message_en TEXT,
  is_read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT NOW(),
  read_at TIMESTAMP,
  -- 特定のユーザー宛ての通知（NULL は世帯全体向け）。db/migrations/003_purchase_requests.sql と同じ形
  user_id UUID REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX idx_notifications_user ON notifications (user_id) WHERE user_id IS NOT NULL;

-- purchase_requests（購入の稟議。db/migrations/003_purchase_requests.sql と同じ形）
CREATE TABLE purchase_requests (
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
CREATE INDEX idx_purchase_requests_household ON purchase_requests (household_id, created_at DESC);

-- kiro_settings
CREATE TABLE kiro_settings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE UNIQUE,
  costume VARCHAR(50) DEFAULT 'halloween',
  updated_at TIMESTAMP DEFAULT NOW()
);

-- App-specific tables (shared schema, used conditionally)

-- deal_sites (おうちストック)
CREATE TABLE deal_sites (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  household_id UUID REFERENCES households(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  url VARCHAR(500) NOT NULL,
  icon VARCHAR(10),
  created_at TIMESTAMP DEFAULT NOW()
);

-- purchase_history (おうちストック)
-- 登録した時点の購入の記録。アイテムを消しても残るよう、名前・カテゴリ名・数量をコピーして持つ。
-- price は「単価 × 数量」の合計金額。
-- 動いているDBの変更は db/migrations/001_purchase_history_snapshot.sql が行う（この定義と同じ形になる）。
CREATE TABLE purchase_history (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  item_id UUID REFERENCES items(id) ON DELETE SET NULL,
  household_id UUID REFERENCES households(id) ON DELETE CASCADE,
  item_name VARCHAR(255) NOT NULL,
  category_name VARCHAR(100),
  quantity INT NOT NULL DEFAULT 1,
  price INT NOT NULL,
  purchased_at DATE NOT NULL,
  created_at TIMESTAMP DEFAULT NOW()
);
CREATE INDEX idx_purchase_history_household_date ON purchase_history (household_id, purchased_at);

-- household_disaster_settings (防災)
CREATE TABLE household_disaster_settings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  household_id UUID REFERENCES households(id) ON DELETE CASCADE UNIQUE,
  member_count INT DEFAULT 2,
  target_days INT DEFAULT 7,
  updated_at TIMESTAMP DEFAULT NOW()
);

-- sufficiency_standards (防災)
CREATE TABLE sufficiency_standards (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  category_id UUID REFERENCES categories(id) ON DELETE CASCADE,
  per_person_day DECIMAL(10,2) NOT NULL,
  unit VARCHAR(20) NOT NULL,
  created_at TIMESTAMP DEFAULT NOW()
);

-- evacuation_checklist (防災)
CREATE TABLE evacuation_checklist (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  household_id UUID REFERENCES households(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  is_checked BOOLEAN DEFAULT FALSE,
  sort_order INT DEFAULT 0,
  updated_at TIMESTAMP DEFAULT NOW()
);

-- ocr_corrections（レシート読み取りの修正の学習。db/migrations/004_ocr_corrections.sql と同じ形）
CREATE TABLE ocr_corrections (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  household_id UUID NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  original_text VARCHAR(200) NOT NULL,
  corrected_name VARCHAR(100) NOT NULL,
  category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (household_id, original_text)
);
CREATE INDEX idx_ocr_corrections_household ON ocr_corrections (household_id, updated_at DESC);

-- login_handoffs（アプリ間の移動用の使い捨てコード。db/migrations/002_shared_accounts.sql と同じ形）
CREATE TABLE login_handoffs (
  code_hash CHAR(64) PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_app_id VARCHAR(50) NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_login_handoffs_expires ON login_handoffs (expires_at);

-- idempotency_keys（二重送信防止）
CREATE TABLE idempotency_keys (
  key VARCHAR(64) NOT NULL,
  household_id UUID NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  status_code INT NOT NULL,
  response_body TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  scope TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (key, household_id, scope)
);

-- shopping_items（買い物メモ）
CREATE TABLE shopping_items (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  household_id UUID REFERENCES households(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  note TEXT,
  added_by UUID REFERENCES users(id),
  status VARCHAR(20) DEFAULT 'open',
  done_at TIMESTAMP,
  sort_order INT DEFAULT 0,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);
