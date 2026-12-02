# Phase 2 設計書 — 共通UI

## 目標

ダッシュボード・Kiro吹き出し・テーマ対応など、2つのアプリで共通して使うUI層の完成。

## 実装状況

### 完了済み

| 機能 | 備考 |
|---|---|
| ダッシュボード | Kiro吹き出し + 通知サマリーカード + カテゴリ概要グリッド |
| Kiroキャラクター | 公式ゴーストSVG（`icon.svg`ベース）+ drop-shadow |
| Kiro着せ替え | halloween / christmas / default、KiroCostumeContext で全画面同期 |
| Kiro吹き出しUI | KiroBubble コンポーネント、メッセージ優先度判定（期限切れ→在庫少→挨拶） |
| テーマ切り替え | dark / light / kiro(紫)、ThemeContext + CSS変数 + localStorage保存 |
| レスポンシブUI | スマホファースト、2カラムグリッド、下部タブナビ |
| ローディング | KiroLoading 共通コンポーネント（ふわふわアニメーション） |
| 通知自動生成 | generateNotifications() — 期限切れ・在庫不足を自動でnotificationsテーブルに挿入 |

### このPhaseで追加実装する項目

#### 2-1. ダッシュボードのアプリ固有カードスロット

設計書の画面一覧にある「各アプリ固有の画面はホームのダッシュボードにカードとして配置する」を実現する。

- ダッシュボードに「拡張カードエリア」を追加
- configの `features` フラグに応じて表示するカードを切り替え
- おうちストック: 出費サマリーカード・お得情報カード
- 防災: 充足率ゲージカード・避難袋達成率カード

```typescript
// Dashboard.tsx の拡張カードエリア（イメージ）
{appConfig.features.costTracking && <ExpenseSummaryCard />}
{appConfig.features.dealLinks && <DealLinksCard />}
{appConfig.features.personCalculation && <SufficiencyCard />}
{appConfig.features.checklist && <ChecklistCard />}
```

#### 2-2. Kiroメッセージのバリエーション強化

- 時間帯による挨拶の変化（朝/昼/夜）
- 新規登録直後の初回メッセージ（「ようこそ！まずは世帯を作ろう」）
- 世帯未作成時の誘導メッセージ

#### 2-3. トースト通知

- Socket.ioのリアルタイムイベント受信時に画面下部にトースト表示
- 家族がアイテムを追加/更新したときに「○○さんが牛乳を追加しました」

#### 2-4. 買い物メモ（家族共有チェックリスト）

**概要:** 世帯メンバー全員で共有する買い物リスト。「あれ買ってきて」をアプリ上で伝えられる。両アプリ共通で使える機能。

**DB: `shopping_items`（新規テーブル）**

| カラム | 型 | 備考 |
|---|---|---|
| id | UUID | PK |
| household_id | UUID | FK → households |
| name | VARCHAR | 「牛乳」「電池」等 |
| note | TEXT | nullable。「安かったら2つ」等 |
| added_by | UUID | FK → users（誰が追加したか） |
| status | VARCHAR | "open" / "done" / "dropped" |
| done_at | TIMESTAMP | nullable。完了日時 |
| sort_order | INT | 並べ替え |
| created_at | TIMESTAMP | |
| updated_at | TIMESTAMP | |

**API:**

| メソッド | エンドポイント | 説明 |
|---|---|---|
| GET | `/api/shopping` | 一覧（open優先、done済みも含む） |
| POST | `/api/shopping` | 追加（name, note） |
| PUT | `/api/shopping/:id` | 名前・メモ変更、チェック切替（status変更） |
| DELETE | `/api/shopping/:id` | 削除 |

**フロントエンド: `pages/ShoppingList.tsx`**

- 未完了アイテムのチェックリスト（タップで done 切替）
- 各アイテムに追加者名を小さく表示
- インライン追加フォーム（名前 + 任意メモ）
- 完了済みアイテムは取り消し線 + 薄く表示
- 「完了済みをクリア」ボタン（status を "dropped" に変更）
- Socket.io でリアルタイム同期（shopping:created / shopping:updated / shopping:deleted イベント）

**下部タブナビ変更:**

現在の4タブ → 5タブに拡張:
```
🏠 ホーム │ 📦 在庫 │ 📝 買い物 │ 🔔 通知 │ ⚙️ 設定
```

**config連携:** `features.shoppingMemo: true`（両アプリで有効）

**Kiro連携:**
- 在庫が少ないアイテムを検出したとき「買い物メモに追加する？」と提案
- 買い物メモが空のとき「今日の買い物はなさそうだね！」

**対応ファイル:**
- `backend/src/routes/shopping.ts`（新規）
- `backend/src/db/init.sql`（shopping_items テーブル追加）
- `frontend/src/api/shopping.ts`（新規）
- `frontend/src/pages/ShoppingList.tsx`（新規）
- `frontend/src/components/BottomNav.tsx`（5タブ化）
- `apps/homestock/config.json`・`apps/homestock-disaster/config.json`（features.shoppingMemo 追加）

**対応ファイル（既存のトースト通知関連）:**
- `frontend/src/components/Toast.tsx`（新規）
- `frontend/src/pages/Dashboard.tsx`（カードスロット追加）
- `backend/src/routes/kiro.ts`（時間帯分岐追加）

## テスト方針

- ダッシュボードのカード表示: configのfeaturesフラグをtrue/falseに切り替えて確認
- テーマ: 3テーマ×3コスチュームの組み合わせで表示崩れがないか目視確認
- 通知自動生成: テストデータの期限を当日〜3日後に設定し、通知一覧に表示されることを確認
- 買い物メモ: 2つのブラウザで同一世帯にログインし、一方で追加→もう一方にリアルタイム反映を確認
- 買い物メモ: チェック切替 → 完了済み表示 → クリアの一連フローを確認
