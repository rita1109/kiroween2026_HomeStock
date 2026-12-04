# 🏠 おうちストック テンプレート

> **Kiroween 2026** — Skeleton Crew カテゴリ

「在庫管理」を抽象化したテンプレートから、目的の異なる2つのアプリを派生させるプロジェクトです。

## 提出・審査・運用の入口

| 目的 | 参照先 |
|---|---|
| 実際に試す | [家庭用ログイン](https://home.54-79-28-109.sslip.io/login)・[防災用ログイン](https://bousai.54-79-28-109.sslip.io/login) |
| 提出する | [Devpost用英文・審査手順](docs/en/DEVPOST.md)・[確定動画（2分59秒）](docs/en/video/HomeStock-Kiroween.mp4)・[英語字幕](docs/en/video/HomeStock-Kiroween.en.srt) |
| 設計とKiroの使い方を見る | [構成図](docs/07_アーキテクチャ図.md)・[Specs](.kiro/specs/)・[Hooks](.kiro/hooks/)・[Steering](.kiro/steering/) |
| Lightsailを更新する | [デプロイ・更新手順](docs/06_Lightsailデプロイ手順.md)・[ブラウザー検証](scripts/browser/README.md) |

## 2つのアプリ

アプリ1つ分の中身は、それぞれ `apps/` の下の独立したフォルダにあります。

| | [おうちストック](apps/homestock/) | [おうちストック 防災](apps/homestock-disaster/) |
|---|---|---|
| アイコン | 🏠 | 🛡️ |
| 目的 | 日常の節約・便利 | 緊急時の安全 |
| カテゴリ | 食べ物・服・家具・事務用品 | 水・食料・医薬品・衛生用品 |
| Kiroの性格 | フレンドリーな生活アドバイザー | 頼れる防災パートナー |
| フォルダ | `apps/homestock/` | `apps/homestock-disaster/` |

## 主な機能

### テンプレート共通
- アイテムCRUD（登録・編集・削除・一覧）
- レシート撮影OCR登録（Tesseract.js）。**精度は限定的です**: 描いた画像では動きますが、スマホで斜めに撮った実際のレシートでは、ほとんど読み取れませんでした（傾き補正・切り出しなどの対応は、時間切れで未実装）。確認画面で品名・金額を直して保存する前提の機能で、直した内容は世帯ごとに学習されます
- カテゴリ分類 & 在庫数管理
- 消費期限管理 + 自動通知生成
- 買い物メモ（家族で共有するチェックリスト）
- QRコードによる家族共有
- Kiroキャラクター吹き出しUI（着せ替え対応・豆知識つき）
- 3テーマ切り替え（ダーク / ライト / Kiro紫）
- 設定駆動（Config-driven）アーキテクチャ（アプリ名・機能・セリフ・豆知識をJSONで切り替え）
- 冪等性キーによる二重送信防止
- Socket.ioによる家族間のリアルタイム同期（在庫・買い物メモの更新を即時反映）

### アーキテクチャ図

コンテナ構成・設定駆動の仕組み・ライブラリ・DB・アプリ間の移動などを、図にまとめています: [docs/07_アーキテクチャ図.md](docs/07_アーキテクチャ図.md)（画像は `docs/images/`）

### テンプレート共通（追加）
- QRコードで世帯に参加（カメラで読み取り。カメラが使えないときは招待コードの入力）
- 購入の稟議（高額な買い物を家族に申請し、承認・却下。金額のしきい値は config で決まる）
- レシート読み取りの改善: 送信前のコントラスト補正、文字認識の進み具合の表示、確認画面で直した品名・カテゴリを世帯ごとに覚えて次の読み取りに反映（**実際のレシートの写真では、精度が上がらず、ほとんど読み取れませんでした**。進み具合の表示と学習は動作します）
- 存在しないページの 404 画面（3 テーマ対応）
- 英語 / 日本語の切り替え（ログイン・登録・設定の画面にボタン。画面の文字、Kiro のセリフ、通知、エラーが、選んだ言語になる。初回はブラウザの言語に合わせ、選んだ言語は保存される）。英語版の文は、アプリごとの `apps/<ID>/messages.en.json` と、画面の辞書（`frontend/src/i18n/en/`）にある。English README: [README.en.md](README.en.md)

### おうちストック固有
- 月別出費サマリー（前月比・カテゴリ別・高額な買い物。登録時点の購入履歴から集計）
- お得情報サイト管理（世帯で共有するお気に入りのリンク集）

### おうちストック 防災固有
- 世帯人数×日数の備蓄充足率（カテゴリ別・全体、「あと何日分」）
- 避難袋チェックリスト
- PWAオフライン対応（ネットが切れても、備蓄の一覧・充足率・避難袋を閲覧できる）

## 技術スタック

| 要素 | 技術 |
|---|---|
| フロントエンド | React 19 + TypeScript + Vite 6 + Tailwind CSS v4 |
| バックエンド | Node.js 22 + Express + TypeScript |
| DB | PostgreSQL 16 |
| OCR | Tesseract.js 5 |
| リアルタイム | Socket.io |
| 認証 | JWT + bcrypt |
| コンテナ | Podman (docker-compose互換) |

## セットアップ

```bash
# 1. 環境変数ファイルを用意（DBパスワードとJWT秘密鍵。必ず自分の値に変更してください）
cp .env.example .env        # Windows: copy .env.example .env

# 2. 起動（PostgreSQL + Backend + Frontend が立ち上がります）
podman compose up -d --build

# 3. アクセス
# Frontend: http://localhost:5173
# Backend:  http://localhost:3001
# ※ WSL環境の場合は localhost の代わりに WSL の IP を使用
```

`.env` は git 管理外です。`JWT_SECRET` が未設定だとバックエンドは起動しません。

### 本番環境（AWS Lightsail）

1台のサーバーで2つのアプリを HTTPS で公開できます。手順は [docs/06_Lightsailデプロイ手順.md](docs/06_Lightsailデプロイ手順.md) を参照してください。

```bash
cp .env.prod.example .env.prod   # 値を編集
docker compose --env-file .env.prod -f docker-compose.prod.yml up -d --build
```

### アプリの切り替え（開発環境）

使うアプリは、`apps/` の下のフォルダで決まります。共通の `docker-compose.yml` に、アプリごとの `compose.yml` を重ねて起動します。

```bash
# おうちストック（家庭向け）。何も重ねなくても、これが既定です
podman compose -f docker-compose.yml -f apps/homestock/compose.yml up -d --build

# おうちストック 防災
podman compose -f docker-compose.yml -f apps/homestock-disaster/compose.yml up -d --build
```

**2つのアプリを同時に動かす**には、上のおうちストックを起動したあとに、防災を別のポートで足します（DBは共有）。

```bash
podman compose -f docker-compose.disaster-dev.yml up -d --build
# おうちストック: 画面 :5173 / API :3001    防災: 画面 :5174 / API :3002
# 止めるとき: podman compose -f docker-compose.disaster-dev.yml down   （-v は付けない）
```

**同じアカウントで、2つのアプリを行き来できます。** アカウントは共通で、世帯・在庫・買い物メモはアプリごとに別です。画面の上の「〇〇へ」ボタンを押すと、再ログインなしで、もう一方のアプリが開きます（60秒・1回限りの使い捨てコードを使い、URLの `#` 以降に載せるのでサーバーのログにも残りません）。行き来できるアプリは config の `relatedApps`、移動先の URL は環境変数 `APP_URLS` で決まります。URL がなければボタンは出ず、1つのアプリだけでも動きます。

1つの物は、片方のアプリにだけ登録します（両方に登録すると二重に数えます）。日常にも使う備蓄（ローリングストック）は、防災の在庫として登録してください。

アプリ名・アイコン・機能の表示は、バックエンドの `GET /api/config` を通じて画面に反映されます。各アプリの詳細は [apps/homestock](apps/homestock/README.md)、[apps/homestock-disaster](apps/homestock-disaster/README.md) を参照してください。

### 開発用のテストデータ

DBを作り直した後や、動作確認・デモの前に、サンプルの在庫と買い物メモを一括で入れられます（Node.js 18 以上が必要）。

```bash
node scripts/seed-dev.mjs

# WSL 上で動かしている場合は、WSL の IP を指定する
API_URL=http://172.28.37.127:3001 node scripts/seed-dev.mjs    # Windows: set API_URL=... を先に実行
```

- 動いているアプリ（おうちストック / 防災）を自動で判定し、`apps/<アプリ>/seed.json` のデータを入れます。
- 何度実行しても、同じ名前のデータは重複しません。
- 期限は「今日から○日後」で作るので、いつ実行しても期限の警告が出ます。
- 既定ではデモ用アカウント `demo@example.com` / `demo1234` に入れます。自分のアカウントに入れたいときは `SEED_EMAIL` と `SEED_PASSWORD` を指定します。
- 公開サーバーに誤って投入しないよう、手元・社内ネットワーク以外が接続先のときは中止します。

## Skeleton Crew アピール

共通のテンプレート（`backend/`、`frontend/`）の上に、アプリごとの設定を置くだけで、まったく異なる目的のアプリが派生します。コードはアプリ固有の分岐を持たず、違いはすべて `apps/<アプリ>/config.json` から読み込みます。

```
apps/
├── homestock/                ← アプリ1: 家庭向け
│   ├── config.json           設定（これがアプリそのもの）
│   ├── seed.json             サンプルデータ
│   └── compose.yml           開発環境での起動設定
└── homestock-disaster/       ← アプリ2: 防災向け
    ├── config.json
    ├── seed.json
    └── compose.yml
```

切り替わるもの:
- アプリ名・アイコン
- デフォルトカテゴリ（世帯作成時に自動生成）
- アラートルール（閾値・有効/無効）
- 有効な機能フラグ
- Kiroのセリフテンプレート（性格ごとのバリエーション）

## プロジェクト構造

```
HomeStock/
├── .kiro/                  # Kiro steering docs
├── apps/                   # 2つのアプリ（設定・サンプルデータ・起動設定）
│   ├── homestock/
│   └── homestock-disaster/
├── deploy/                 # 本番用（Caddy・DB初期化）
├── scripts/                # 開発用スクリプト（テストデータ投入）
├── docs/                   # 設計書・運用ログ
├── backend/                # Node.js + Express
│   ├── src/
│   │   ├── routes/         # API ルーター
│   │   ├── middleware/     # 認証・世帯・冪等性・エラーハンドラ
│   │   ├── lib/            # エラー・通知生成
│   │   ├── config/         # DB接続・アプリ設定読み込み
│   │   └── db/init.sql     # 全テーブル定義
│   └── Dockerfile
├── frontend/               # React + Vite
│   ├── src/
│   │   ├── pages/          # 画面コンポーネント
│   │   ├── components/     # 共通UI（Kiroキャラ・ナビ等）
│   │   ├── api/            # APIクライアント
│   │   ├── hooks/          # Auth・Costume・Theme Context
│   │   └── lib/            # 冪等性キー等
│   └── Dockerfile
├── docker-compose.yml
├── LICENSE                 # MIT
└── README.md
```

## Kiroの活用

このプロジェクトはKiro IDE を使って開発しました。使い方は `.kiro/` にあります。

### Steering
`.kiro/steering/開発ルール.md` に、コーディング規約（構造化エラー・パラメータ化クエリ・冪等性キー）と、設定駆動の方針（共通コードにアプリ固有の分岐を書かない）を置き、Kiroの実装がこの方針から外れないようにしています。

### Specs
`.kiro/specs/` に、アプリ固有機能の **要件・設計・タスク** を、実装の前に書いています。

| spec | 内容 |
|---|---|
| [disaster-stock](.kiro/specs/disaster-stock/) | 防災: 備蓄充足率と避難袋チェックリスト |
| [expense-summary](.kiro/specs/expense-summary/) | おうちストック: 月別の出費サマリー |

spec を書く過程で、実装前に設計上の問題が見つかりました。たとえば出費は、在庫の数量から集計すると「食べるたびに出費が減る」ため、購入時点の履歴を別に記録する設計にしました。

これらの spec より前に作った機能（認証・在庫・OCR・買い物メモ・リアルタイム同期など）は、`docs/` の設計書をもとにKiroと対話しながら実装したもので、spec は書いていません。

### Hooks
`.kiro/hooks/` に、開発中に実際に起きた不具合を防ぐフックを置いています。

| フック | 防ぐもの |
|---|---|
| `security-gate-before-push` | 秘密情報・危険なコード・脆弱な依存関係がそのまま GitHub に上がること。`git commit` / `git push` の前に検査し、問題があればブロックする。エージェントは指摘を直してから再実行する（PreToolUse） |
| `verify-on-agent-stop` / `verify-subagent-work` | 作業が終わったと報告されても、型チェックやテストが通っていないこと。エージェント終了時（Stop）とサブエージェント終了時（SubagentStop）に実行し、失敗したら直させる |
| `spec-task-preflight` / `spec-task-verify` / `spec-task-trace` | spec のタスクを、環境が整わないまま始めること、検証せずに完了扱いにすること、受け入れ基準と突き合わせずに終えること（PreTaskExec / PostTaskExec） |
| `confirm-volume-delete` | `compose down -v` で、登録済みのアカウントや在庫データが黙って消えること。実行をブロックする。ユーザーが了承したときだけ `ALLOW_VOLUME_DELETE` を付けて再実行できる |
| `schema-and-deps-reminder` | `init.sql` の変更が既存DBに反映されないこと、`package.json` の変更後にコンテナの再ビルドを忘れること |
| `check-app-config-on-save` | `apps/*/config.json` / `seed.json` を変えたとき、2つのアプリで features のキーが揃っていない、必須キーが無い、seed のカテゴリが config に無い（在庫が投入されない）こと。スクリプトで機械的に確かめる（Stop 時の検証にも含む） |
| `app-config-consistency` | 上のスクリプトで確かめられない、判断が要る確認（型への反映、アプリ固有の処理の混入） |
| `session-context` | セッションが変わって作業の現在地が失われること。git の状態・コンテナの起動状況・spec のタスク進捗を、開始時にエージェントへ渡す（SessionStart） |

フックが実際に動いたかは、`.kiro/hooks.log`（git 管理外。時刻・フック名・結果だけを記録し、コマンドの中身は書かない）で確かめられます。保存イベントに頼る検査は、エージェントがシェル経由でファイルを書くと発火しないことがあるため、同じ検査を作業終了時の検証にも入れています。セキュリティ検査は `git commit` / `push` の時点で動くので、ファイルをどう書いたかに左右されません。

フックの実体は `scripts/hooks/` にあり、単体テスト（`node --test scripts/hooks/*.test.mjs`）があります。セキュリティ検査の対象は、API キー・秘密鍵・認証情報つき URL・`.env` の追跡・SQL への文字列連結・`eval`・無制限の CORS・TLS 検証の無効化・`npm audit`（high 以上）です。誤検知の行は `security-gate:ignore` で除外できます。

### そのほか
- **並行作業**: 画面とAPIの実装を、サブエージェントに分けて並行で進めました。
- **検証**: セキュリティレビューで見つかった問題の修正、OCRの実レシート風画像での検証、本番構成（2アプリ・HTTPS中継・ネットワークなしのOCR）の動作確認も、Kiroと行いました。

## ライセンス

MIT
