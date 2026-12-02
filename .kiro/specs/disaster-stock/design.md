# 設計: 防災備蓄（備蓄充足率・避難袋チェックリスト）

要件: [requirements.md](requirements.md)

## 方針

- 既存のテーブル（`household_disaster_settings`、`evacuation_checklist`）を使い、**スキーマは変えない**。`init.sql` は空のDBの初回起動時にしか効かないため、変更すると動いているDBに反映できない
- 計算は純粋関数に切り出して単体テストする（DBやHTTPに依存させない）
- 機能の有効・無効は config の `features` で判定し、共通コードにアプリ名を書かない

## config の追加項目

`apps/homestock-disaster/config.json`

```jsonc
{
  "categories": [
    { "name": "水", "icon": "💧", "keywords": ["..."], "perPersonPerDay": 6, "unit": "本(500ml)" },
    { "name": "食料", "icon": "🍚", "perPersonPerDay": 3, "unit": "食" }
    // ...
  ],
  "checklist": {
    "defaults": ["懐中電灯", "携帯充電器", "現金", "保険証コピー", "ホイッスル", "救急セット", "非常食（3日分）", "水（3L）"]
  }
}
```

`perPersonPerDay` のないカテゴリは、充足率の計算から除く（おうちストックのカテゴリには付けない）。型は `backend/src/config/app-config.ts` の `CategoryConfig` と `AppConfig` に追加する。

## API

すべて認証・世帯ミドルウェアを通し、`requireFeature(...)` で機能フラグを確認する。エラーは `fail()` で投げる。

| メソッド | パス | フラグ | 内容 |
|---|---|---|---|
| GET | `/api/disaster/settings` | personCalculation | 設定を返す。なければ既定値で作成し、避難袋の既定の持ち物も追加する。`INSERT ... ON CONFLICT DO NOTHING` で作成し、**実際に作成できたときだけ**持ち物を追加する（同時に開いても重複しない）。`household_disaster_settings.household_id` は UNIQUE |
| PUT | `/api/disaster/settings` | personCalculation | `member_count`（1〜20）、`target_days`（1〜30）を更新 |
| GET | `/api/disaster/sufficiency` | personCalculation | 充足率の計算結果 |
| GET | `/api/disaster/checklist` | checklist | 持ち物の一覧と達成率 |
| POST | `/api/disaster/checklist` | checklist | 持ち物を追加（冪等性キー対応） |
| PUT | `/api/disaster/checklist/:id` | checklist | チェックの切り替え・名前の変更 |
| DELETE | `/api/disaster/checklist/:id` | checklist | 削除 |

### 充足率のレスポンス

```jsonc
{
  "member_count": 4, "target_days": 7,
  "overall": { "ratio": 0.62, "days_covered": 2.6, "weakest": "医薬品" },
  "categories": [
    { "name": "水", "icon": "💧", "unit": "本(500ml)", "stock": 90, "required": 168, "ratio": 0.54, "days_covered": 3.75 }
  ],
  "excluded": ["衛生用品"]   // 1人1日あたりの量が未設定のカテゴリ
}
```

### 計算（`backend/src/lib/sufficiency.ts`）

```
required     = perPersonPerDay × memberCount × targetDays
ratio        = min(stock / required, 1)
daysCovered  = stock / (perPersonPerDay × memberCount)
overall.ratio = ratio の平均
overall.days  = daysCovered の最小（最も弱いカテゴリ）
```

`stock` は `SELECT category_id, SUM(quantity) FROM items WHERE household_id = $1 GROUP BY category_id`。カテゴリの量の基準は、config のカテゴリ名とDBのカテゴリ名の一致で結びつける（`sufficiency_standards` テーブルは使わず、config を正とする。テーブルを使うと世帯ごとの行の初期化が必要になり、既存の世帯に反映できないため）。

## 機能フラグの確認

`backend/src/middleware/feature.ts`

```ts
export const requireFeature = (name: keyof Features) => (_req, _res, next) =>
  appConfig.features[name] ? next() : fail("NOT_FOUND", "この機能は利用できません");
```

## 画面（frontend）

| ファイル | 内容 |
|---|---|
| `api/disaster.ts` | 上記APIのクライアント |
| `pages/DisasterSettings.tsx` | 人数（＋/−ボタン）と目標日数（3/5/7/10日）、Kiroの吹き出し |
| `pages/Sufficiency.tsx` | 全体の充足率、カテゴリ別のバー（色分け）、「あと何日分」、除外カテゴリの注記 |
| `pages/Checklist.tsx` | チェックの切り替え、達成率、追加・削除 |
| `pages/Dashboard.tsx` | `features.personCalculation` / `features.checklist` のときだけカードを追加 |
| `App.tsx` | 同じフラグでルートを登録（`/disaster/*`） |

`useAppConfig()` の `features` を使う。色は CSS 変数（`--color-success` `--color-warning` `--color-danger`）。

## テスト

- 単体: `sufficiency.test.ts` — 人数・日数を変えた計算、上限100%、量が未設定のカテゴリの除外、在庫0、日数の最小値
- API: 家庭向けのconfigのとき `/api/disaster/*` が404になる／防災のconfigでは使える／他の世帯のデータを読み書きできない
- 手動: 3テーマで画面を確認

## 影響範囲

- 変更: `apps/homestock-disaster/config.json`、`backend/src/config/app-config.ts`、`backend/src/index.ts`、`frontend` のルートとダッシュボード、`scripts/seed-dev.mjs`（避難袋の持ち物の投入）
- 新規: `routes/disaster.ts`、`lib/sufficiency.ts`、`middleware/feature.ts`、画面3つ
- DB: 変更なし
