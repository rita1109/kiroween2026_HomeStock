# タスク: 防災備蓄（備蓄充足率・避難袋チェックリスト）

要件: [requirements.md](requirements.md) / 設計: [design.md](design.md)

- [x] 1. 設定の土台
  - [x] 1.1 `CategoryConfig` に `perPersonPerDay`・`unit`、`AppConfig` に `checklist.defaults` を追加する（要件4-1, 4-2）
  - [x] 1.2 `apps/homestock-disaster/config.json` に必要量・単位・既定の持ち物を追加する（要件4）
  - [x] 1.3 `requireFeature` ミドルウェアを作る（要件1-4, 3-6）

- [x] 2. 充足率の計算
  - [x] 2.1 `lib/sufficiency.ts` に純粋関数を実装する（要件2-1〜2-6）
  - [x] 2.2 `sufficiency.test.ts` を書き、通す（人数・日数・上限・未設定カテゴリ・在庫0・最小日数）

- [x] 3. API
  - [x] 3.1 `GET/PUT /api/disaster/settings`。初回は既定値と既定の持ち物を作る（要件1, 3-1）
  - [x] 3.2 `GET /api/disaster/sufficiency`（要件2）
  - [x] 3.3 `/api/disaster/checklist` の一覧・追加・切り替え・削除。世帯の範囲に限定する（要件3）
  - [x] 3.4 `index.ts` に登録し、家庭向けconfigで404、防災configで200になることを確認する

- [x] 4. 画面（型チェックと本番ビルドは通過。ブラウザでの表示確認は 5.4）
  - [x] 4.1 `api/disaster.ts`
  - [x] 4.2 `DisasterSettings.tsx`（要件1, 5-1）
  - [x] 4.3 `Sufficiency.tsx`（要件2-7, 5-1）
  - [x] 4.4 `Checklist.tsx`（要件3-3, 5-1）
  - [x] 4.5 ルートとダッシュボードのカードを、機能フラグで出し分ける（要件4-4, 5-2）

- [ ] 5. データと確認
  - [x] 5.1 `seed.json` と `seed-dev.mjs` に、避難袋の持ち物と、単位に合わせた数量を反映する
  - [x] 5.2 本番構成（2アプリ）で、両方のホスト名から動作を確認する
  - [x] 5.3 `apps/homestock-disaster/README.md` の「実装の状況」と README を更新する
  - [ ] 5.4 ブラウザで、3つのテーマ（ダーク・ライト・Kiro）と画面幅（スマホ）の表示を目視で確認する（要件5-3）

## 確認の記録

- 単体テスト: `sufficiency.test.ts`（9件）、`template.test.ts`（3件）。バックエンド全体で 19 件成功
- API: `node scripts/verify-disaster-api.mjs` — 防災の開発環境・本番構成（`disaster.localhost`）で 34 項目すべて成功。おうちストックは開発環境・本番構成（`home.localhost`）の両方で、5 つの API がすべて 404 `NOT_FOUND`
- 確認した受け入れ基準: 1-1〜1-4、2-1〜2-6、2-8、3-1〜3-6（同時に開いても既定の持ち物が重複しないこと、同じ冪等性キーの再送で二重に追加されないこと、他の世帯のデータに触れないことを含む）、4-1〜4-3
- 画面の確認は型チェックと `npm run build` まで。**2-7（色分けの見た目）、4-4（画面の出し分け）、5-1〜5-3 は、ブラウザでの目視が済むまで未確認**（色分けの境界値の判定は `levelOf` の単体テストで確認済み）
