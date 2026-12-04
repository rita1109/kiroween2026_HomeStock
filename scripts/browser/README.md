# ブラウザでの確認（Playwright / Chromium）

画面の見た目と、オフライン対応の動作を、実際のブラウザで確かめるスクリプトです。Service Worker は本番ビルドでだけ動くので、**本番構成**（`docker-compose.prod.yml`、ホスト名は `home.localhost` / `disaster.localhost`）に対して実行します。

## 準備

```bash
# 1. 本番構成を起動する（.env.prod が必要。docs/06 を参照）
podman compose --env-file .env.prod -f docker-compose.prod.yml up -d --build

# 2. ブラウザの実行環境を作る（初回だけ。数分かかる）
podman build -t hs-playwright -f scripts/browser/Containerfile scripts/browser
```

## 実行

```bash
# オフライン対応の確認（28項目）
podman run --rm --network host -v "$PWD/scripts/browser:/work/browser:ro" hs-playwright \
  node /work/browser/verify-offline.mjs

# 2つのアプリの主な画面を、3つのテーマで撮影する（スマホ幅 390px）
podman run --rm --network host -v "$PWD/scripts/browser:/work/browser:ro" -v "$PWD/shots:/shots" hs-playwright \
  node /work/browser/screenshots.mjs
```

- `--network host` は、コンテナの中から、同じ WSL 上の Caddy（80番）へつなぐため
- `*.localhost` は、Chromium の起動オプション（`--host-resolver-rules`）で、同じマシンに向けている
- 確認用のアカウントとデータを作る。開発・手元の DB にだけ使うこと
- 接続先は `BASE_HOME` / `BASE_DISASTER` で変えられる
