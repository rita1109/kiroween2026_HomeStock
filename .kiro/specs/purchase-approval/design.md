# 設計: 購入の稟議（承認）

要件: [requirements.md](requirements.md)

## 方針

- 申請と判断は、**状態遷移を 1 つの SQL 文で行う**（`UPDATE ... WHERE status = 'pending' AND requested_by <> $user`）。同時に 2 人が判断しても、通るのは 1 回だけで、本人による承認も、同じ文の中で防ぐ
- 通知は、既存の `notifications` テーブルに入れる。**スキーマの変更は、新しいテーブル `purchase_requests` の追加と、通知のユーザー宛先**（下記）。`init.sql` と、マイグレーション（`003_purchase_requests.sql`）の両方に、同じ形で反映する
- 判断の規則（金額の検証、稟議を促すか）は、純粋関数にして単体テストする

## DB

`purchase_requests`（新規。設計書どおり）

| カラム | 型 | 備考 |
|---|---|---|
| id | UUID | PK |
| household_id | UUID | FK → households（ON DELETE CASCADE） |
| requested_by | UUID | FK → users（申請者） |
| reviewed_by | UUID | FK → users、nullable |
| item_name | VARCHAR(100) | |
| amount | INT | 予定金額（円） |
| reason | TEXT | |
| status | VARCHAR(20) | `pending` / `approved` / `rejected`（CHECK 制約） |
| review_comment | TEXT | nullable |
| reviewed_at | TIMESTAMPTZ | nullable |
| created_at / updated_at | TIMESTAMPTZ | |

インデックス: `(household_id, created_at DESC)`。

### 通知の宛先

既存の `notifications` は世帯単位（`household_id`）で、特定のユーザー宛てにできない。稟議の通知は、「申請者に結果を知らせる」「自分以外のメンバーに申請を知らせる」ので、宛先が要る。`notifications` に **`user_id UUID NULL`**（NULL なら世帯全体向け）を足す。通知の一覧 API は、`user_id IS NULL OR user_id = 自分` で絞る。（既存の通知は NULL のままで、動作は変わらない）

## API

認証・世帯ミドルウェアと `requireFeature("purchaseApproval")` を通す。

| メソッド | パス | 内容 |
|---|---|---|
| GET | `/api/approvals` | 世帯の申請を新しい順に返す。`pending_for_me`（自分が判断できる保留中の件数）、`members`（自分以外のメンバー数）を含める |
| POST | `/api/approvals` | `{ item_name, amount, reason }`（冪等性キー対応）。201。他のメンバーに通知（`approval`）と、`approval:created` のリアルタイム通知 |
| PUT | `/api/approvals/:id/approve` | `{ comment? }`。承認 |
| PUT | `/api/approvals/:id/reject` | `{ comment? }`。却下 |

判断は 1 つの文で行う。

```sql
UPDATE purchase_requests
SET status = $1, reviewed_by = $2, review_comment = $3, reviewed_at = NOW(), updated_at = NOW()
WHERE id = $4 AND household_id = $5 AND status = 'pending' AND requested_by <> $2
RETURNING *
```

0 件のときは、理由を調べて返す: 申請がない（または他の世帯）→ `NOT_FOUND`、本人 → `FORBIDDEN`、すでに判断済み → `CONFLICT`。

判断のあと、申請者に `approval_result` の通知（`user_id` = 申請者）と、`approval:reviewed` のリアルタイム通知。

## 稟議を促す（要件4）

- `GET /api/config` の `approvalThreshold`（既存）を使う。画面（ItemForm）は「単価 × 数量 ≥ しきい値」のとき、Kiro の吹き出しで提案する。しきい値が未設定（null）なら出さない
- ダッシュボードのカードは、`pending_for_me` を出す

## 画面

| ファイル | 内容 |
|---|---|
| `api/approvals.ts` | 上記APIのクライアント |
| `pages/Approvals.tsx` | 3 つのタブ: 申請する／承認待ち（承認・却下・コメント）／履歴（バッジ、タップで詳細）。世帯が 1 人のときの案内 |
| `pages/ItemForm.tsx` | 金額が大きいときの提案（吹き出し。稟議の画面へのリンク） |
| `pages/Dashboard.tsx` | 承認待ちの件数のカード |
| `hooks/useRealtime.tsx` | `approval:*` のイベントを受ける |
| `App.tsx` | `features.purchaseApproval` のとき `/approvals` |

通知の種類 `approval` / `approval_result` を、通知画面で 📋 のアイコンで表示する。

## Kiro のセリフ

提案・承認待ちのセリフは、config（`kiro.approvalScreens`）のテンプレートから選ぶ。

## テスト

- 単体: `lib/approval.ts`（金額・文字数の検証、促すかの判定）
- API: 申請（検証・冪等性）／他のメンバーだけが判断できる／本人は不可（403）／二重の判断（409、同時に判断しても 1 回）／他の世帯は見えない・判断できない（404）／通知が宛先どおり／フラグが無効なら 404
- ブラウザ: 申請 → 別のユーザーが承認 → 申請者に通知、の流れ
- マイグレーション: 旧スキーマに当てて、既存の通知が残ること、2 回実行しても失敗しないこと

## 影響範囲

- 新規: `db/migrations/003_purchase_requests.sql`、`lib/approval.ts`、`routes/approvals.ts`、`api/approvals.ts`、`pages/Approvals.tsx`
- 変更: `init.sql`、`routes/notifications.ts`、`index.ts`、`app-config.ts`（型）、両アプリの `config.json`、`ItemForm.tsx`、`Dashboard.tsx`、`Notifications.tsx`、`useRealtime.tsx`、`App.tsx`
