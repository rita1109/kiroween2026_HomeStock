-- レシート読み取り（OCR）の「修正の学習」（spec: ocr-improvements）
--
-- 確認画面で直した「読み取られた文字 → 品名・カテゴリ」を世帯ごとに覚え、次の読み取りに反映する。
-- 何度実行しても安全。既存のデータには影響しない（新しいテーブルを足すだけ）。

CREATE TABLE IF NOT EXISTS ocr_corrections (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  household_id UUID NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  -- 読み取られた文字（空白・全角半角・大文字小文字を揃えたもの）
  original_text VARCHAR(200) NOT NULL,
  corrected_name VARCHAR(100) NOT NULL,
  category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (household_id, original_text)
);

CREATE INDEX IF NOT EXISTS idx_ocr_corrections_household
  ON ocr_corrections (household_id, updated_at DESC);
