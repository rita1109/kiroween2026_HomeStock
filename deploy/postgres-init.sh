#!/bin/sh
# 初回起動時（データが空のときだけ）に実行される。
# POSTGRES_DB（homestock）は PostgreSQL の起動処理が作成済み。
# 防災アプリ用のデータベースを追加し、両方に同じスキーマ（init.sql）を適用する。
set -e

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres <<EOSQL
CREATE DATABASE homestock_disaster OWNER "$POSTGRES_USER";
EOSQL

for db in "$POSTGRES_DB" homestock_disaster; do
  echo "init.sql を適用: $db"
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$db" -f /sql/init.sql
done
