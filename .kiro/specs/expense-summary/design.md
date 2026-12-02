# 設計: 出費サマリー

要件: [requirements.md](requirements.md)

## 方針

- 出費は `items` からではなく、登録時に作る `purchase_history` から集計する（在庫の増減・削除に影響されないため）
- そのために `purchase_history` を変更する。**`init.sql` は空のDBの初回起動時にしか実行されない**ので、動いているDBには別にマイグレーションを当てる
- 集計は SQL で行い、金額の計算（単価 × 数量）と月の範囲は純粋関数にして単体テストする
- 機能の有効・無効は config の `features.costTracking` で判定する

## スキーマの変更

現在の `purchase_history` は `item_id ... ON DELETE CASCADE` のため、アイテムを削除すると履歴も消える。次のように変える。

| カラム | 変更 |
|---|---|
| `item_id` | 外部キーを `ON DELETE SET NULL` に変更 |
| `item_name` | 追加。登録時のアイテム名（`VARCHAR(255) NOT NULL`） |
| `category_name` | 追加。登録時のカテゴリ名（`VARCHAR(100)`、カテゴリ削除後も集計できるように） |
| `quantity` | 追加。登録時の数量（`INT NOT NULL DEFAULT 1`） |
| `price` | 既存。**登録時の合計金額**（単価 × 数量）を入れる |
| `purchased_at` | 既存。登録した日 |

加えて、月別の集計を速くするため `(household_id, purchased_at)` のインデックスを足す。

### マイグレーション

`backend/src/db/migrations/001_purchase_history_snapshot.sql` に、**何度実行しても安全な**文だけで書く（`ADD COLUMN IF NOT EXISTS`、制約は存在を確かめてから付け替える）。

起動時に `schema_migrations` テーブルで適用済みを記録しながら `migrations/*.sql` を順に実行する小さな実行処理（`db/migrate.ts`）を作り、開発DB・本番DBのどちらにも、データを消さずに反映する。`init.sql` にも同じ内容を反映し、新しいDBでも同じ形になるようにする。

## 記録（`lib/purchase-history.ts`）

```ts
recordPurchase(client, { householdId, itemId, itemName, categoryName, quantity, unitPrice, purchasedAt })
// 合計 = unitPrice × quantity。price が無い・0 のときは何もしない
```

`POST /api/items` の中で、アイテムのINSERTと**同じトランザクション**で呼ぶ。`features.costTracking` が無効なアプリでは呼ばない。レシートの一括保存は、フロントが1件ずつ `POST /api/items` を呼んでいるので、追加の対応は要らない。冪等性キーの再送では、`idempotency` ミドルウェアが先に応答を返すため、二重に記録されない。

## API

認証・世帯ミドルウェアと `requireFeature("costTracking")` を通す。

| メソッド | パス | 内容 |
|---|---|---|
| GET | `/api/expenses/summary?period=YYYY-MM` | 合計・件数・前月の合計・増減額・増減率 |
| GET | `/api/expenses/by-category?period=YYYY-MM` | カテゴリ別の金額・割合 |
| GET | `/api/expenses/top?period=YYYY-MM` | 金額の大きい買い物（上位5件） |

画面が3回呼ぶ代わりに、1つにまとめる案もある。まずは設計書（`docs/03_Phase3設計書.md`）の2本に揃え、上位5件は `summary` の中に含める。

### レスポンス

```jsonc
// GET /api/expenses/summary?period=2026-12
{
  "period": "2026-12",
  "total": 12480, "count": 19,
  "previous": { "period": "2026-11", "total": 9800 },
  "change": { "amount": 2680, "rate": 0.273 },      // 前月が0のときは rate が null
  "top": [ { "name": "デスクライト", "price": 3480, "category": "家具", "date": "2026-12-02" } ]
}

// GET /api/expenses/by-category?period=2026-12
{ "period": "2026-12", "total": 12480,
  "categories": [ { "name": "家具", "amount": 5740, "ratio": 0.46 } ] }
```

### 月の範囲（`lib/month.ts`）

`period` を検証し（`^\d{4}-(0[1-9]|1[0-2])$`）、`[月初, 翌月初)` の範囲に変換する。前月は年をまたぐ（2026-01 の前月は 2025-12）。集計は `purchased_at >= $2 AND purchased_at < $3` のパラメータ化クエリ。

## 画面（frontend）

| ファイル | 内容 |
|---|---|
| `api/expenses.ts` | 上記APIのクライアント |
| `pages/Expenses.tsx` | 月の切り替え、合計（大きな数字）、前月比（↑↓）、カテゴリ別の横棒、高額な買い物 |
| `pages/Dashboard.tsx` | `features.costTracking` のとき「今月の出費」カードを追加 |
| `pages/ItemForm.tsx` | 「金額」の表記を「単価（円）」に変更（未決事項1） |
| `App.tsx` | `features.costTracking` のときルート `/expenses` を登録 |

## テスト

- 単体: `month.test.ts`（範囲・年またぎ・不正な形式）、金額の計算（単価 × 数量、価格なし・0）
- API: 登録で履歴が増える／アイテムを削除しても集計が変わらない／在庫数を変えても変わらない／価格なしでは増えない／他の世帯の履歴が混ざらない／防災のconfigでは404／冪等性キーの再送で二重にならない
- マイグレーション: 既存のDB（旧スキーマ）に当てて、データが残ること。2回実行しても失敗しないこと
- 手動: 3テーマで画面を確認

## 影響範囲

- 変更: `backend/src/db/init.sql`、`routes/items.ts`、`index.ts`、`frontend` のルート・ダッシュボード・入力画面、`apps/homestock/seed.json`（購入日の幅を持たせる）
- 新規: `db/migrate.ts`、`db/migrations/001_*.sql`、`lib/purchase-history.ts`、`lib/month.ts`、`routes/expenses.ts`、`middleware/feature.ts`（`disaster-stock` と共用）、画面1つ
