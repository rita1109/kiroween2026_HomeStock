#!/usr/bin/env bash
# Lightsail（Ubuntu）の新しいサーバーで、おうちストック 2 アプリを公開するまでを 1 コマンドで行う。
#
#   git clone https://github.com/rita1109/kiroween2026_HomeStock.git
#   cd kiroween2026_HomeStock
#   bash deploy/bootstrap-lightsail.sh <静的IP>            # HTTPS（既定）
#   SCHEME=http bash deploy/bootstrap-lightsail.sh <静的IP> # 証明書が取れないとき（HTTP のみ）
#
# やること（何度実行しても安全）:
#   1. Docker を入れる（なければ）
#   2. スワップ 2GB を作る（なければ。ビルド中のメモリ不足を防ぐ）
#   3. .env.prod を作る（なければ。パスワードと JWT_SECRET はこのサーバー上で乱数から作る。画面には出さない）
#   4. 本番構成をビルドして起動する
#
# ホスト名は sslip.io（IP をそのままドメイン名にしてくれる共有サービス）を使うので、DNS の設定は要らない。
#   IP が 203.0.113.10 なら home.203-0-113-10.sslip.io / bousai.203-0-113-10.sslip.io
set -euo pipefail

IP="${1:-}"
SCHEME="${SCHEME:-https}"
if [[ ! "$IP" =~ ^[0-9]{1,3}(\.[0-9]{1,3}){3}$ ]]; then
  echo "使い方: bash deploy/bootstrap-lightsail.sh <静的IP（例: 203.0.113.10）>" >&2
  exit 1
fi
if [[ "$SCHEME" != "https" && "$SCHEME" != "http" ]]; then
  echo "SCHEME は https か http にしてください" >&2
  exit 1
fi

cd "$(dirname "$0")/.."
DASHED="${IP//./-}"
HOME_HOST="home.${DASHED}.sslip.io"
DISASTER_HOST="bousai.${DASHED}.sslip.io"

echo "== 1/4 Docker"
if ! command -v docker >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com | sudo sh
fi
# 再ログインなしで動くよう、このスクリプトの中では sudo docker を使う
DOCKER="sudo docker"

echo "== 2/4 スワップ"
if ! swapon --show | grep -q .; then
  sudo fallocate -l 2G /swapfile
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile >/dev/null
  sudo swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
  echo "スワップ 2GB を作りました"
else
  echo "スワップは設定済みです"
fi

echo "== 3/4 .env.prod"
if [[ -f .env.prod ]]; then
  echo ".env.prod は既にあります（変更しません）"
else
  umask 077
  # 16 進数にする。base64 だと / や + が混ざり、DATABASE_URL（URL の一部）を壊すことがある。
  # OS の乱数（/dev/urandom）から作るので、openssl が無くても動く
  rand_hex() { head -c "$1" /dev/urandom | od -An -vtx1 | tr -d ' \n'; }
  cat > .env.prod <<EOF
POSTGRES_USER=homestock
POSTGRES_PASSWORD=$(rand_hex 24)
JWT_SECRET=$(rand_hex 32)
HOME_HOST=$([[ "$SCHEME" == "http" ]] && echo "http://")${HOME_HOST}
DISASTER_HOST=$([[ "$SCHEME" == "http" ]] && echo "http://")${DISASTER_HOST}
HOME_URL=${SCHEME}://${HOME_HOST}
DISASTER_URL=${SCHEME}://${DISASTER_HOST}
EOF
  echo ".env.prod を作りました（パスワードと JWT_SECRET は、画面には出しません）"
fi

echo "== 4/4 ビルドと起動（初回は数分かかります）"
$DOCKER compose --env-file .env.prod -f docker-compose.prod.yml up -d --build
$DOCKER compose --env-file .env.prod -f docker-compose.prod.yml ps

URL_HOME="$(grep '^HOME_URL=' .env.prod | cut -d= -f2-)"
URL_DISASTER="$(grep '^DISASTER_URL=' .env.prod | cut -d= -f2-)"
echo
echo "完了しました。ブラウザで開いてください:"
echo "  おうちストック      : ${URL_HOME}"
echo "  おうちストック 防災 : ${URL_DISASTER}"
echo "証明書の取得には、初回アクセスから数十秒かかることがあります。"
echo "うまく開けないときは: $DOCKER compose --env-file .env.prod -f docker-compose.prod.yml logs web"
