# 設計: お得情報サイト管理

要件: [requirements.md](requirements.md)

## 方針

- 既存の `deal_sites` テーブルを使い、**スキーマは変えない**（`household_id`、`name`、`url`、`icon`、`created_at`）。同じ URL の重複は、アプリ側で確かめる
- URL の検証は純粋関数にして単体テストする。**外部へのリンクとして画面に出すため、スキームの検証が安全上の要**になる
- 機能の有効・無効は `requireFeature("dealLinks")`（`disaster-stock` と共用）で判定する

## URL の検証（`backend/src/lib/deal-url.ts`）

```ts
normalizeDealUrl(value: unknown): string | null
```

- 文字列で、前後の空白を除いて 500 文字以内
- `new URL()` で解釈でき、`protocol` が `http:` か `https:` であること（`javascript:`、`data:`、`file:` などは null）
- ホスト名があること。ユーザー名・パスワードつきの URL（`@` の前に認証情報を書く形式）は null（見た目と行き先がずれるため）
- 返す値は、`URL` が整えた文字列（ホスト名の小文字化など）。重複の判定にもこの値を使う

## API

認証・世帯ミドルウェアと `requireFeature("dealLinks")` を通す。エラーは `fail()` で投げる。

| メソッド | パス | 内容 |
|---|---|---|
| GET | `/api/deals` | 自分の世帯のサイトを登録順に返す |
| POST | `/api/deals` | `{ name, url, icon? }` を追加（冪等性キー対応）。201 で追加したサイトを返す |
| DELETE | `/api/deals/:id` | 自分の世帯のサイトを削除。形式が不正な ID、他の世帯の ID は `NOT_FOUND` |

追加は、件数の確認と挿入を同じ文で行い（`INSERT ... SELECT ... WHERE (件数) < 30`）、同時に追加されても 30 件を超えないようにする。同じ URL は、整えた URL で `SELECT` して `CONFLICT` にする。

## 画面（frontend）

| ファイル | 内容 |
|---|---|
| `api/deals.ts` | 上記APIのクライアント |
| `pages/Deals.tsx` | 追加フォーム、一覧（アイコン・名前・ドメイン、外部リンク、削除）、空の状態の吹き出し |
| `pages/Dashboard.tsx` | `features.dealLinks` のとき「お得情報」カードを追加 |
| `App.tsx` | 同じフラグでルート `/deals` を登録 |

外部リンクは `<a href target="_blank" rel="noopener noreferrer">`。表示するドメインは、保存した URL から取り出す。

## Kiro のセリフ

空の状態の吹き出しは、config のテンプレート（`kiro.dealScreens.empty`）から選ぶ。

## テスト

- 単体: `deal-url.test.ts` — 正しい URL、`javascript:`・`data:`・`file:`・認証情報つき・長すぎる・空・文字列でない値、整えた値
- API: 追加・一覧・削除／不正な入力／重複／30 件の上限／他の世帯のサイトを見られない・消せない／防災のconfigでは404／冪等性キーの再送
- 手動: 3テーマで画面を確認

## 影響範囲

- 変更: `backend/src/index.ts`、`backend/src/config/app-config.ts`、`apps/homestock/config.json`（セリフ）、`apps/homestock/seed.json`、`scripts/seed-dev.mjs`、`frontend` のルート・ダッシュボード
- 新規: `lib/deal-url.ts`、`routes/deals.ts`、`api/deals.ts`、`pages/Deals.tsx`
- DB: 変更なし
