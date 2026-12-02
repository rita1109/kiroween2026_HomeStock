-- 購入履歴を「登録時点の記録」にする（spec: expense-summary）
--
-- 変更前: purchase_history は items を参照し、アイテムを消すと履歴も消えた（ON DELETE CASCADE）。
-- 変更後: アイテム名・カテゴリ名・数量を履歴にコピーして持ち、アイテムを消しても履歴は残る。
--
-- 何度実行しても安全（IF NOT EXISTS・存在の確認つき）。既存の行は消さない。

ALTER TABLE purchase_history ADD COLUMN IF NOT EXISTS item_name VARCHAR(255);
ALTER TABLE purchase_history ADD COLUMN IF NOT EXISTS category_name VARCHAR(100);
ALTER TABLE purchase_history ADD COLUMN IF NOT EXISTS quantity INT NOT NULL DEFAULT 1;

-- 既に履歴があるとき（旧スキーマ）は、いま分かる名前を埋める
UPDATE purchase_history ph
SET item_name = i.name
FROM items i
WHERE ph.item_id = i.id AND ph.item_name IS NULL;

UPDATE purchase_history ph
SET category_name = c.name
FROM items i
JOIN categories c ON c.id = i.category_id
WHERE ph.item_id = i.id AND ph.category_name IS NULL;

UPDATE purchase_history SET item_name = '（名前不明）' WHERE item_name IS NULL;
ALTER TABLE purchase_history ALTER COLUMN item_name SET NOT NULL;

-- items への外部キーを ON DELETE SET NULL に付け替える（すでに SET NULL なら何もしない）
DO $$
DECLARE
  fk_name text;
BEGIN
  SELECT c.conname INTO fk_name
  FROM pg_constraint c
  WHERE c.conrelid = 'purchase_history'::regclass
    AND c.contype = 'f'
    AND c.confrelid = 'items'::regclass
    AND c.confdeltype <> 'n';
  IF fk_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE purchase_history DROP CONSTRAINT %I', fk_name);
    ALTER TABLE purchase_history
      ADD CONSTRAINT purchase_history_item_id_fkey
      FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE SET NULL;
  END IF;
END $$;

-- 月別の集計を速くする
CREATE INDEX IF NOT EXISTS idx_purchase_history_household_date
  ON purchase_history (household_id, purchased_at);
