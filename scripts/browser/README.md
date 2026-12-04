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

# レシート読み取りの確認（約 3 分。読み取りの回数制限が空くのを 62 秒待つ）
podman run --rm --network host -v "$PWD/scripts/browser:/work/browser:ro" hs-playwright \
  node /work/browser/verify-ocr.mjs

# アクセシビリティの自動検査 / 画面幅 4 種類での崩れの検査
podman run --rm --network host -v "$PWD/scripts/browser:/work/browser:ro" hs-playwright node /work/browser/audit-a11y.mjs
podman run --rm --network host -v "$PWD/scripts/browser:/work/browser:ro" -v "$PWD/shots:/shots" hs-playwright \
  node /work/browser/verify-responsive.mjs

# ログイン画面と、存在しないページ（404）を、2つのアプリ × 3つのテーマで撮影する
podman run --rm --network host -v "$PWD/scripts/browser:/work/browser:ro" -v "$PWD/shots:/shots" hs-playwright \
  node /work/browser/screenshots-auth.mjs
```

- `audit-a11y.mjs`: アクセシビリティの自動検査（axe-core。WCAG 2.1 の A / AA）。2 つのアプリ × 3 テーマ × 全画面（約 100 画面）を調べる。色のコントラスト・ボタンの名前・画像の代替テキストなどが対象で、約 10 分かかる。自動で見つけられるのは、問題の一部。キーボード操作や読み上げは、人が確かめる
- `verify-responsive.mjs`: 画面の幅 375 / 390 / 768 / 1280px で全画面を開き、横スクロールや画面外の操作部品がないかを調べる。主な画面は撮影する
- `verify-ocr.mjs` は、描いたレシート画像で確かめる。**実際のレシートの読み取り精度は確かめられない**（実機で確認する）
- 登録の回数制限（1 時間に 10 回）が、メモリ上で数えられている。続けて何度も実行して 429 になったら、本番構成のバックエンドを再起動する（`podman restart homestock-prod-backend-home-1 homestock-prod-backend-disaster-1`）
- `--network host` は、コンテナの中から、同じ WSL 上の Caddy（80番）へつなぐため
- `*.localhost` は、Chromium の起動オプション（`--host-resolver-rules`）で、同じマシンに向けている
- 確認用のアカウントとデータを作る。開発・手元の DB にだけ使うこと
- 接続先は `BASE_HOME` / `BASE_DISASTER` で変えられる
