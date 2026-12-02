# Phase 3 設計書 — 各アプリ固有機能

## 目標

テンプレートから派生する2つのアプリの差別化機能を実装する。Skeleton Crewの審査で「同じ骨格からここまで違うアプリが作れる」ことを実証する。

---

## おうちストック固有機能

### 3-1. お得情報サイト管理

**概要:** ユーザーが手動でお気に入りの通販・特売サイトのURLを登録し、一覧で確認できる。

**API:**
| メソッド | エンドポイント | 説明 |
|---|---|---|
| GET | `/api/deals` | サイト一覧取得 |
| POST | `/api/deals` | サイト追加（name, url, icon） |
| DELETE | `/api/deals/:id` | サイト削除 |

**DB:** `deal_sites` テーブル（作成済み）

**フロントエンド:**
- `pages/Deals.tsx` — お得情報一覧画面
  - サイト名・URL・アイコンのリスト表示
  - 追加フォーム（インライン）
  - 各サイトはタップで外部リンクとして開く
  - 削除ボタン
- ダッシュボードに「お得情報カード」を配置（登録サイト数を表示、タップで一覧へ）

**config連携:** `features.dealLinks === true` のときのみルートとカードを表示

### 3-2. 月別出費サマリー

**概要:** アイテムの購入金額を月別・カテゴリ別に集計し、出費の傾向を可視化する。

**API:**
| メソッド | エンドポイント | 説明 |
|---|---|---|
| GET | `/api/expenses/summary?period=YYYY-MM` | 月別合計金額 + 前月比 |
| GET | `/api/expenses/by-category?period=YYYY-MM` | カテゴリ別内訳 |

**ロジック:**
- `items` テーブルの `price` × `quantity` を `created_at` の月で集計
- purchase_history テーブルも活用可（将来的に購入日と登録日を分離）
- 前月比は (今月合計 - 前月合計) / 前月合計 × 100 で算出

**フロントエンド:**
- `pages/Expenses.tsx` — 出費サマリー画面
  - 月選択（前月/今月の切り替え）
  - 合計金額の大きな数字表示
  - 前月比（↑↓ + パーセント）
  - カテゴリ別の横棒グラフ（CSSのみ、ライブラリ不使用）
  - 金額の大きいアイテムTOP5リスト
- ダッシュボードに「出費サマリーカード」（今月の合計金額を表示）

**config連携:** `features.costTracking === true` のときのみ表示

### 3-3. ルーティング追加（おうちストック）

```
/deals     → Deals.tsx
/expenses  → Expenses.tsx
```

---

## おうちストック 防災固有機能

### 3-4. 世帯防災設定

**概要:** 世帯人数と目標備蓄日数を設定する。充足率計算の基礎データ。

**API:**
| メソッド | エンドポイント | 説明 |
|---|---|---|
| GET | `/api/disaster/settings` | 世帯防災設定取得 |
| PUT | `/api/disaster/settings` | 人数・目標日数更新 |

**DB:** `household_disaster_settings` テーブル（作成済み）

**フロントエンド:**
- `pages/DisasterSettings.tsx` — 世帯設定画面
  - 世帯人数（数値入力、+/−ボタン付き）
  - 目標備蓄日数（3日/5日/7日/10日の選択式）
  - 保存ボタン
  - Kiro吹き出し「○人で○日分を目標にするね！」

### 3-5. 備蓄充足率ダッシュボード

**概要:** カテゴリ別の備蓄充足率をプログレスバーで表示する。

**API:**
| メソッド | エンドポイント | 説明 |
|---|---|---|
| GET | `/api/disaster/sufficiency` | カテゴリ別充足率 + 総合充足率 |

**ロジック:**
- 各カテゴリの `sufficiency_standards`（1人1日あたり必要量）を取得
- 現在の在庫量 = items の quantity 合計（カテゴリ別）
- 必要量 = per_person_day × member_count × target_days
- 充足率 = 在庫量 / 必要量 × 100（上限100%）
- 総合充足率 = 全カテゴリの加重平均
- 「あと何日分」= 在庫量 / (per_person_day × member_count)

**フロントエンド:**
- `pages/Sufficiency.tsx` — 備蓄充足率画面（設計書ワイヤーフレーム準拠）
  - Kiro吹き出し「全体で○日分。あと少しで安心！」
  - 総合充足率プログレスバー + 目標日数表示
  - カテゴリ別プログレスバー（💧水 75%、🍚食料 62%…）
  - 色分け: 80%以上=green、50-79%=orange、50%未満=red
- ダッシュボードに「充足率カード」（総合充足率%を表示）

**初期データ:**
- 防災アプリの世帯作成時に `sufficiency_standards` のデフォルト値を挿入
  - 水: 3L/人/日
  - 食料: 3食/人/日
  - 医薬品: 1本/人/日
  - 衛生用品: 1個/人/日

### 3-6. 避難袋チェックリスト

**概要:** 避難袋に入れるべきアイテムのチェックリスト。月1回のリマインドと連携。

**API:**
| メソッド | エンドポイント | 説明 |
|---|---|---|
| GET | `/api/disaster/checklist` | チェックリスト一覧 |
| POST | `/api/disaster/checklist` | アイテム追加 |
| PUT | `/api/disaster/checklist/:id` | チェック切り替え |
| DELETE | `/api/disaster/checklist/:id` | アイテム削除 |

**DB:** `evacuation_checklist` テーブル（作成済み）

**フロントエンド:**
- `pages/Checklist.tsx` — 避難袋チェック画面（設計書ワイヤーフレーム準拠）
  - Kiro吹き出し「月1チェックの日だよ！」
  - チェックリスト（✅/☐ トグル）
  - 達成率表示（3/5 = 60%）
  - アイテム追加フォーム（インライン）
  - 並べ替え（sort_order）
- ダッシュボードに「避難袋カード」（達成率を表示）

**初期データ:**
- 防災アプリの世帯作成時にデフォルトチェックリストを挿入
  - 懐中電灯、携帯充電器、現金、保険証コピー、ホイッスル、救急セット、非常食（3日分）、水（3L）

### 3-7. ルーティング追加（防災）

```
/disaster/settings    → DisasterSettings.tsx
/disaster/sufficiency → Sufficiency.tsx
/disaster/checklist   → Checklist.tsx
```

### 3-8. 設定駆動でルーティングを切り替え

- App.tsx のルート定義で `appConfig.features` を参照
- `features.dealLinks` → /deals, /expenses ルートを登録
- `features.checklist` → /disaster/* ルートを登録
- `features.purchaseApproval` → /approvals ルートを登録
- BottomNav のタブも features に応じて動的に変更（5タブ化は Phase 2 で実施済み）

---

## テンプレート共通 — 稟議（購入承認）機能

### 3-9. 稟議（購入承認）

**概要:** 高額な買い物について、購入理由を書いて申請し、世帯メンバーが承認/却下する。夫婦間の「これ買っていい？」をアプリ上で管理する。

テンプレート共通の基盤としてDB・API・画面を実装し、閾値は config で切り替える。Skeleton Crew の設定駆動アピールにもなる。

**DB: `purchase_requests`（新規テーブル）**

| カラム | 型 | 備考 |
|---|---|---|
| id | UUID | PK |
| household_id | UUID | FK → households |
| requested_by | UUID | FK → users（申請者） |
| reviewed_by | UUID | FK → users（承認/却下者）nullable |
| item_name | VARCHAR | 「ドラム式洗濯機」等 |
| amount | INT | 予定金額（円） |
| reason | TEXT | 購入理由 |
| status | VARCHAR | "pending" / "approved" / "rejected" |
| review_comment | TEXT | 承認・却下コメント。nullable |
| reviewed_at | TIMESTAMP | nullable |
| created_at | TIMESTAMP | |
| updated_at | TIMESTAMP | |

**API:**

| メソッド | エンドポイント | 説明 |
|---|---|---|
| GET | `/api/approvals` | 一覧（自分の申請 + 世帯の承認依頼） |
| POST | `/api/approvals` | 申請（item_name, amount, reason） |
| PUT | `/api/approvals/:id/approve` | 承認（review_comment） |
| PUT | `/api/approvals/:id/reject` | 却下（review_comment） |

**フロントエンド: `pages/Approvals.tsx`**

タブ切替で3つのビュー:

1. **申請する**
   - 品名、予定金額、購入理由（テキストエリア）の入力フォーム
   - 送信 → 世帯メンバー全員に Socket.io 通知（approval:created イベント）

2. **承認待ち**
   - 他のメンバーからの申請カード一覧
   - 品名・金額・理由・申請者名を表示
   - 「承認」「却下」ボタン + コメント入力欄
   - 承認/却下 → Socket.io 通知（approval:reviewed イベント）

3. **履歴**
   - 全申請の時系列リスト
   - ステータスバッジ: 承認済み ✅ / 却下 ❌ / 保留中 ⏳
   - タップで詳細（理由・コメント）を展開

**通知連携:**
- 新規申請 → notifications テーブルに type="approval" の通知を自動挿入
- 承認/却下 → 申請者に type="approval_result" の通知を自動挿入
- 通知一覧画面に「承認依頼」タイプのアイコン（📋）を追加

**config連携:**

```jsonc
// apps/homestock/config.json
{
  "features": {
    "purchaseApproval": true,
    // ...
  },
  "alertRules": {
    "approvalThreshold": 30000  // 3万円以上で稟議を促す
  }
}

// apps/homestock-disaster/config.json
{
  "features": {
    "purchaseApproval": true,
    // ...
  },
  "alertRules": {
    "approvalThreshold": 10000  // 1万円以上で稟議を促す
  }
}
```

**Kiro連携:**
- アイテム登録時に price >= approvalThreshold の場合:
  「これ高めの買い物だね。稟議を出しておく？」と吹き出しで提案
- 承認待ちの申請がある場合:
  「承認待ちの稟議が○件あるよ。確認してね！」

**ルーティング:**
```
/approvals → Approvals.tsx
```
`features.purchaseApproval === true` のときのみ登録。

**対応ファイル:**
- `backend/src/routes/approvals.ts`（新規）
- `backend/src/db/init.sql`（purchase_requests テーブル追加）
- `backend/src/index.ts`（ルーターマウント追加）
- `frontend/src/api/approvals.ts`（新規）
- `frontend/src/pages/Approvals.tsx`（新規）
- `frontend/src/pages/ItemForm.tsx`（稟議提案の吹き出し追加）
- `backend/src/routes/kiro.ts`（承認待ち件数の判定追加）
- `apps/homestock/config.json`・`apps/homestock-disaster/config.json`（features + alertRules 追加）

---

## テスト方針

- 2つの config JSON を切り替えて `podman compose up` し、各アプリの固有画面が正しく表示/非表示になることを確認
- 充足率計算: member_count=2, target_days=7, 水の在庫=30L → 30/(3×2)=5日分, 充足率=5/7×100≈71%
- 出費サマリー: テストデータの金額合計が正しく集計されることをAPI直叩きで確認
- 稟議フロー: ユーザーA が申請 → ユーザーB の承認待ちに表示 → 承認 → ユーザーA の通知に結果表示
- 稟議閾値: おうちストック(3万円)と防災(1万円)で、アイテム登録時のKiro提案が切り替わることを確認
- 稟議 Socket.io: 2ブラウザで申請→即時に相手の通知一覧に反映を確認
