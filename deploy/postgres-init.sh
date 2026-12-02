#!/bin/sh
# 初回起動時（データが空のときだけ）に実行される。
# POSTGRES_DB（homestock）は PostgreSQL の起動処理が作成済み。ここにスキーマ（init.sql）を適用する。
#
# 2つのアプリは同じデータベースを使う。アカウント（users）は共通で、
# 世帯・在庫は households.app_id でアプリごとに分かれる。
set -e

echo "init.sql を適用: $POSTGRES_DB"
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -f /sql/init.sql
