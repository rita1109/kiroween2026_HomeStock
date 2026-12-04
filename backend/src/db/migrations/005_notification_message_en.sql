-- 通知の英語版の文。通知は作った時点の文を保存するので、日本語と英語の両方を持たせ、読むときに言語で選ぶ。
-- 既存の通知（英語版がないもの）は、英語のときも日本語の文のまま表示される。
-- 何度実行しても安全（IF NOT EXISTS）。init.sql にも同じ列を足している。
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS message_en TEXT;
