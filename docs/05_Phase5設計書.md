# Phase 5 設計書 — 仕上げ・提出

## 目標

デザイン調整・デモ動画・README・devpost提出物の準備を完了し、Kiroween 2026に提出する。

---

## 5-1. Skeleton Crew用リポジトリ構造

ハッカソンルール「Skeleton Crewプロジェクトは2つの別フォルダを含むこと」への対応。

### 構造（実装済み）

```
kiroween2026_HomeStock/
├── .kiro/                        # Kiro（steering・specs・hooks）
├── backend/ frontend/            # 共通のテンプレート本体（アプリ固有の分岐を持たない）
├── apps/
│   ├── homestock/                # アプリ1: おうちストック
│   │   ├── config.json           # アプリそのもの（カテゴリ・閾値・機能・Kiroのセリフ）
│   │   ├── seed.json             # サンプルデータ
│   │   ├── compose.yml           # 開発環境での起動設定（APP_CONFIG を指定）
│   │   └── README.md
│   └── homestock-disaster/       # アプリ2: おうちストック 防災
│       ├── config.json
│       ├── seed.json
│       ├── compose.yml
│       └── README.md
├── deploy/                       # 本番用（Caddy・DB初期化）
├── scripts/                      # 開発用スクリプト
├── docs/
├── docker-compose.yml            # 開発用（共通）
├── docker-compose.prod.yml       # 本番用（2アプリを1台で公開）
├── LICENSE
└── README.md
```

開発環境では、共通の `docker-compose.yml` に各アプリの `compose.yml` を重ねて起動する（`APP_CONFIG` のパスだけが切り替わる）。本番では、同じイメージを `APP_CONFIG` を変えて2つ起動する。

---

## 5-2. デザイン調整

### ハロウィンアクセント強化

- ログイン画面の背景にうっすら蜘蛛の巣パターン（CSS背景）
- ダッシュボードのカードにハロウィンカラーのアクセントボーダー
- 404ページ: Kiroが「ここには何もないよ… 👻」

### レスポンシブ確認

- iPhone SE (375px) / iPhone 14 (390px) / iPad (768px) / Desktop (1280px) の4サイズで全画面を確認
- タブレット以上では2カラムレイアウトの余白を最適化

### アクセシビリティ

- 全インタラクティブ要素に aria-label
- キーボードナビゲーション対応（タブ順序）
- カラーコントラスト比: WCAG AA 基準（4.5:1 以上）を3テーマで確認

---

## 5-3. デモ動画（2〜3分）

設計書のデモ動画構成に準拠:

| 時間 | 内容 | 見せるもの |
|---|---|---|
| 0:00-0:15 | オープニング | ロゴ + "One skeleton, two apps" |
| 0:15-0:30 | テンプレート説明 | config JSONの差分を並べて見せる |
| 0:30-1:15 | おうちストック デモ | ログイン → ダッシュボード → レシート撮影OCR → 期限アラート → お得情報 → 出費サマリー → QR招待 |
| 1:15-2:00 | 防災アプリ デモ | ダッシュボード → 備蓄充足率 → 世帯設定 → 避難袋チェックリスト → オフラインモード実演 → Kiro防災アドバイス |
| 2:00-2:15 | 比較 | 画面を並べて「同じ骨格、違う目的」 |
| 2:15-2:30 | クロージング | Kiroハロウィンverが手を振る + GitHub URL |

**撮影:**
- Podmanで両アプリをローカル起動して画面録画
- YouTube にアップロード（公開設定）

---

## 5-4. README最終化

設計書のREADME構成に準拠:

1. 概要（プロジェクト紹介）
2. 2つのアプリの説明 + スクリーンショット
3. 主な機能一覧
4. デモ動画リンク（YouTube）
5. 技術スタック
6. セットアップ手順（`podman compose up -d --build`）
7. Skeleton Crewアピール（テンプレートの汎用性 + config差分 + 比較表）
8. Kiroの活用方法
9. ライセンス（MIT）

---

## 5-5. Devpost 提出物チェックリスト

| # | 項目 | 状態 |
|---|---|---|
| 1 | カテゴリ選択: Skeleton Crew | ☐ |
| 2 | GitHub URL（public、MITライセンス、.kiroディレクトリあり） | ☐ |
| 3 | 2つのアプリフォルダ（apps/homestock, apps/homestock-disaster） | ☐ |
| 4 | 動作するアプリのURL（またはローカル起動手順） | ☐ |
| 5 | テキスト説明（機能・特徴） | ☐ |
| 6 | デモ動画（YouTube、3分以内、公開） | ☐ |
| 7 | Kiro活用の説明（steering, specs, hooks, 対話型開発） | ☐ |
| 8 | ボーナス賞の対象確認 | ☐ |
| 9 | 動画に第三者の商標・著作物が含まれていないか確認 | ☐ |
| 10 | .kiro ディレクトリが .gitignore に入っていないか確認 | ☐ |

---

## 5-6. 提出前の最終確認

```bash
# 1. クリーンな環境で起動テスト
podman compose down -v
podman compose up -d --build

# 2. 新規ユーザーで全フロー確認
#    登録 → 世帯作成 → カテゴリ確認 → アイテム追加(手入力) → アイテム追加(OCR)
#    → 通知確認 → 設定(テーマ/着せ替え) → 家族招待(QR表示)

# 3. config切り替えて防災アプリも確認
#    apps/homestock-disaster/compose.yml を重ねて起動
#    podman compose -f docker-compose.yml -f apps/homestock-disaster/compose.yml up -d
#    → ダッシュボード → 充足率 → チェックリスト → オフラインテスト

# 4. git push
git add -A && git commit -m "Final submission" && git push
```

---

## タイムライン（提出日: 2026/12/4 14:00 PST）

| 日付 | タスク |
|---|---|
| 〜12/1 | Phase 3 + Phase 4 の残り実装 |
| 12/1-12/2 | デザイン調整・レスポンシブ確認 |
| 12/2-12/3 | デモ動画撮影・YouTube アップロード |
| 12/3 | README最終化・Devpost記入 |
| 12/4 午前 | 最終確認・提出 |
