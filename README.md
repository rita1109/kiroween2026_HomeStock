# 🏠 おうちストック テンプレート

> **Kiroween 2026** — Skeleton Crew カテゴリ

「在庫管理」を抽象化したテンプレートから、目的の異なる2つのアプリを派生させるプロジェクトです。

## 2つのアプリ

| | おうちストック | おうちストック 防災 |
|---|---|---|
| アイコン | 🏠 | 🛡️ |
| 目的 | 日常の節約・便利 | 緊急時の安全 |
| カテゴリ | 食べ物・服・家具・事務用品 | 水・食料・医薬品・衛生用品 |
| Kiroの性格 | フレンドリーな生活アドバイザー | 頼れる防災パートナー |
| 設定ファイル | `config/homestock.json` | `config/homestock-disaster.json` |

## 主な機能

### テンプレート共通
- アイテムCRUD（登録・編集・削除・一覧）
- レシート撮影OCR登録（Tesseract.js）
- カテゴリ分類 & 在庫数管理
- 消費期限管理 + 自動通知生成
- QRコードによる家族共有
- Kiroキャラクター吹き出しUI（着せ替え対応）
- 3テーマ切り替え（ダーク / ライト / Kiro紫）
- 設定駆動（Config-driven）アーキテクチャ
- 冪等性キーによる二重送信防止
- Socket.ioリアルタイム同期

### おうちストック固有（開発中）
- お得情報サイト管理
- 月別出費サマリー

### おうちストック 防災固有（開発中）
- 世帯人数×日数の備蓄充足率
- 避難袋チェックリスト
- PWAオフライン対応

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
# 起動（PostgreSQL + Backend + Frontend が立ち上がります）
podman compose up -d --build

# アクセス
# Frontend: http://localhost:5173
# Backend:  http://localhost:3001
# ※ WSL環境の場合は localhost の代わりに WSL の IP を使用
```

## Skeleton Crew アピール

設定ファイル（JSON）を差し替えるだけで、まったく異なる目的のアプリが派生します。

```
config/
├── homestock.json          ← 家庭向け
└── homestock-disaster.json ← 防災向け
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
├── config/                 # 設定駆動JSON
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

このプロジェクトはKiro IDE を使って開発しました。

- **Steering**: `.kiro/steering/開発ルール.md` でコーディング規約・設定駆動の方針を定義
- **Spec-driven**: 設計資料（`design-doc.md`）からPhase別に機能を実装
- **対話型開発**: BudgetAppの設計パターン（構造化エラー・冪等性キー・ドキュメント構成）を分析し、適用可能なパターンをHomeStockに取り込み

## ライセンス

MIT
