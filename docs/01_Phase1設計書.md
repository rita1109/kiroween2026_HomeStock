# Phase 1 設計書 — テンプレート骨格

## 目標

プロジェクト構造・DB・認証・基本CRUDの完成。

## 完了した機能

### バックエンド

- PostgreSQL 全13テーブル + idempotency_keys テーブル
- JWT認証（登録・ログイン・トークン検証）
- 世帯管理（作成・参加・QRコード招待URL）
- 世帯作成時に設定駆動でデフォルトカテゴリ自動生成
- カテゴリCRUD（item_count付き）
- アイテムCRUD（冪等性キー対応）
- 通知一覧・既読
- Kiro設定（着せ替え）・メッセージ生成（優先度判定: 期限切れ → 在庫少 → 挨拶）
- Socket.io リアルタイムイベント（item:created/updated/deleted）
- 構造化エラー（AppError + fail() + グローバルエラーハンドラ）
- ヘルスチェック

### フロントエンド

- React Router v7 によるSPAルーティング
- AuthContext による認証状態管理
- ダークモード基調のUI（CSS変数テーマ）
- ログイン/新規登録
- ダッシュボード（Kiro吹き出し + 通知サマリー + カテゴリ概要）
- アイテム一覧（カテゴリフィルタ・期限ハイライト・在庫少警告）
- アイテム追加/編集（冪等性キー付き送信）
- カテゴリ管理（インライン編集）
- 通知一覧（既読管理）
- 設定（Kiro着せ替え・ユーザー情報）
- 家族管理（世帯作成/参加・QRコード表示・招待コードコピー）
- Kiro吹き出しコンポーネント（🎃ハロウィンテーマ）
- 下部タブナビゲーション
- 構造化APIエラーハンドリング（ApiError クラス）

### インフラ

- docker-compose.yml（PostgreSQL + Backend + Frontend）
- Podman コンテナで `podman compose up -d` 一発起動
- ホットリロード対応（Backend: tsx watch, Frontend: Vite dev server）
- Vite プロキシで /api → Backend 転送

## 未着手（Phase 2以降）

- 共通UI（ダッシュボードのカスタムカード）
- 各アプリ固有機能（出費サマリー・充足率等）
- OCR・QR読み取り・PWAオフライン
