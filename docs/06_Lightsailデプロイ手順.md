# Lightsail デプロイ手順

1台の Lightsail インスタンスで、「おうちストック」と「おうちストック 防災」の2つを公開する手順です。

```
        インターネット
             │ 80 / 443
        ┌────▼─────┐   ホスト名で振り分け
        │   web    │   home.example.com    → backend-home
        │ (Caddy)  │   bousai.example.com  → backend-disaster
        └────┬─────┘   画面の配信と HTTPS（証明書は自動取得）
   ┌─────────┴─────────┐
   │ backend-home      │ backend-disaster │   同じイメージ、設定JSONだけ違う
   └─────────┬─────────┘
        ┌────▼─────┐
        │    db    │   homestock の1つのDB（2つのアプリで共有）
        └──────────┘
```

アカウント（`users`）は2つのアプリで共通で、同じメール・パスワードでどちらにもログインできます。世帯・在庫・買い物メモはアプリごとに分かれます（`households.app_id`）。アプリ間の移動は、画面の「〇〇へ」ボタン（使い捨てのコードで再ログイン不要）で、移動先の URL には `.env.prod` の `HOME_URL` / `DISASTER_URL` が使われます。

公開されるのは 80 と 443 だけです。DB とバックエンドはサーバーの外から届きません。

## 0. 事前に決めること

| 項目 | 内容 |
|---|---|
| ドメイン | 2つのホスト名（例: `home.example.com`、`bousai.example.com`）が必要です。HTTPS の証明書を取るために、名前でアクセスできる必要があります。 |
| プラン | メモリ 2GB 以上を推奨します（OCR・DB・ビルドで使います）。手元の環境で動かした実測はなく、見込みです。小さいプランでビルド中に落ちる場合はスワップを足してください。 |

ドメインがない場合は、`home.<IPアドレスをハイフン区切り>.sslip.io` のような名前も使えます（例: IP が `203.0.113.10` なら `home.203-0-113-10.sslip.io`）。ただし共有ドメインなので、証明書の発行が制限に当たることがあります。提出用の公開には、自分のドメインのほうが確実です。

## 1. Lightsail の準備

1. インスタンスを作成します（OS: Ubuntu 24.04 LTS を想定）。
2. **静的IP** を作成して、インスタンスにアタッチします（再起動で IP が変わらないようにするため）。
3. ネットワーキングのファイアウォールで、**TCP 80、TCP 443** を許可します（22 は初期設定のまま。可能なら自分のIPに限定します）。
4. DNS で、2つのホスト名の **A レコード** を静的IPに向けます。反映されるまで数分〜かかります。

## 2. サーバーに Docker を入れる

```bash
ssh ubuntu@<静的IP>

curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
exit   # ログインし直して、docker を sudo なしで使えるようにする
```

## 3. アプリを配置する

**近道（sslip.io を使うとき）**: 2〜4 を 1 コマンドで行うスクリプトがあります。Docker の導入、スワップ 2GB の作成、`.env.prod` の生成（パスワードと `JWT_SECRET` はサーバー上で乱数から作り、画面には出しません）、ビルドと起動までを行い、何度実行しても安全です。

```bash
git clone https://github.com/rita1109/kiroween2026_HomeStock.git
cd kiroween2026_HomeStock
bash deploy/bootstrap-lightsail.sh <静的IP>
# 証明書が取れないときは、HTTP だけで動かす:
#   SCHEME=http bash deploy/bootstrap-lightsail.sh <静的IP>
```

自分のドメインを使うときや、手で確かめながら進めたいときは、以下の手順で行います。

```bash
ssh ubuntu@<静的IP>
git clone https://github.com/rita1109/kiroween2026_HomeStock.git
cd kiroween2026_HomeStock

cp .env.prod.example .env.prod
nano .env.prod
```

`.env.prod` に入れる値です。

| 変数 | 内容 |
|---|---|
| `POSTGRES_PASSWORD` | `openssl rand -hex 24` で生成（`-base64` は `/` や `+` が混ざり、DB の接続URLを壊すことがあるので使わない） |
| `JWT_SECRET` | `openssl rand -hex 32` で生成（32文字以上でないと起動しません） |
| `HOME_HOST` / `DISASTER_HOST` | ドメイン名だけ（`https://` は付けない） |
| `HOME_URL` / `DISASTER_URL` | `https://` 付きの公開URL |

`.env.prod` は git に入りません。**他人に見せたり、チャットに貼ったりしないでください。**

## 4. 起動

```bash
docker compose --env-file .env.prod -f docker-compose.prod.yml up -d --build
docker compose --env-file .env.prod -f docker-compose.prod.yml ps
```

初回のビルドは数分かかります。2つのバックエンドが `healthy` になり、`web` が起動すれば完了です。

## 5. 動作確認

1. `https://<HOME_HOST>` を開きます。「おうちストック」のログイン画面（🏠）が出ます。
2. `https://<DISASTER_HOST>` を開きます。「おうちストック 防災」（🛡️）が出ます。
3. それぞれで新規登録 → 世帯を作成 → カテゴリが、アプリごとの内容（食べ物…／水・食料…）になっていることを確認します。
4. スマホで開き、レシート撮影（OCR）を試します。

証明書が取れないときは、`docker compose ... logs web` を見ます。多くは DNS が静的IPに向いていないか、80/443 が開いていないのが原因です。

## 6. 更新・停止・バックアップ

```bash
# 更新（最新コードを取り込んで再ビルド）
git pull
docker compose --env-file .env.prod -f docker-compose.prod.yml up -d --build

# ログ
docker compose --env-file .env.prod -f docker-compose.prod.yml logs -f backend-home

# 停止（データは残る）
docker compose --env-file .env.prod -f docker-compose.prod.yml down

# DBのバックアップ（2つのアプリで1つのDB）
docker compose --env-file .env.prod -f docker-compose.prod.yml exec -T db \
  pg_dump -U homestock homestock > backup.sql
```

- **`down -v` は使わないでください。** DB のデータと取得済みの証明書が消えます。証明書は発行回数に制限があるため、消すと再取得できないことがあります。
- Lightsail の**スナップショット**もバックアップになります。公開前と大きな変更の前に取っておくと安心です。
- スキーマ（`init.sql`）は**初回起動時の空のDBにだけ**適用されます。テーブルを変更するときは、`backend/src/db/migrations/` に冪等なSQLを足してください。バックエンドの起動時に、未適用のものが自動で適用されます（`schema_migrations` に記録）。適用の前には `pg_dump` かスナップショットを取ってください。

## 7. 公開するときの注意

- **レシート画像はサーバーに保存されません**（読み取って候補を返すだけです）。ただしレシートは個人情報なので、他の人に使ってもらう前に利用方法を考えてください。
- 新規登録はだれでもできます。審査用の公開であれば問題ありませんが、期間が終わったら停止するか、登録を制限してください。
- ログイン失敗・登録・OCR にはレート制限をかけています（IPアドレス単位）。
- 費用は、Lightsail の料金ページと AWS Budgets（予算アラート）で確認・管理してください。使わないインスタンスと静的IPは削除すると課金されません。

## 8. まだ入っていないもの

| 項目 | 状況 |
|---|---|
| DBの自動バックアップ | 手動の `pg_dump` かスナップショットのみ |
| スキーマのマイグレーション | 対応済み（`backend/src/db/migrations/`。起動時に自動で適用。適用前のバックアップは手動） |
| 監視・アラート | 未対応（`docker compose ps` と `logs` で確認） |
| JWT の保存場所 | localStorage のまま（XSS 対策は今後） |
