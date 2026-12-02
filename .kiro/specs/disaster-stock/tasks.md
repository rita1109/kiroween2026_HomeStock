# タスク: 防災備蓄（備蓄充足率・避難袋チェックリスト）

要件: [requirements.md](requirements.md) / 設計: [design.md](design.md)

- [ ] 1. 設定の土台
  - [ ] 1.1 `CategoryConfig` に `perPersonPerDay`・`unit`、`AppConfig` に `checklist.defaults` を追加する（要件4-1, 4-2）
  - [ ] 1.2 `apps/homestock-disaster/config.json` に必要量・単位・既定の持ち物を追加する（要件4）
  - [ ] 1.3 `requireFeature` ミドルウェアを作る（要件1-4, 3-6）

- [ ] 2. 充足率の計算
  - [ ] 2.1 `lib/sufficiency.ts` に純粋関数を実装する（要件2-1〜2-6）
  - [ ] 2.2 `sufficiency.test.ts` を書き、通す（人数・日数・上限・未設定カテゴリ・在庫0・最小日数）

- [ ] 3. API
  - [ ] 3.1 `GET/PUT /api/disaster/settings`。初回は既定値と既定の持ち物を作る（要件1, 3-1）
  - [ ] 3.2 `GET /api/disaster/sufficiency`（要件2）
  - [ ] 3.3 `/api/disaster/checklist` の一覧・追加・切り替え・削除。世帯の範囲に限定する（要件3）
  - [ ] 3.4 `index.ts` に登録し、家庭向けconfigで404、防災configで200になることを確認する

- [ ] 4. 画面
  - [ ] 4.1 `api/disaster.ts`
  - [ ] 4.2 `DisasterSettings.tsx`（要件1, 5-1）
  - [ ] 4.3 `Sufficiency.tsx`（要件2-7, 5-1）
  - [ ] 4.4 `Checklist.tsx`（要件3-3, 5-1）
  - [ ] 4.5 ルートとダッシュボードのカードを、機能フラグで出し分ける（要件4-4, 5-2）

- [ ] 5. データと確認
  - [ ] 5.1 `seed.json` と `seed-dev.mjs` に、避難袋の持ち物と、単位に合わせた数量を反映する
  - [ ] 5.2 本番構成（2アプリ）で、両方のホスト名から動作を確認する
  - [ ] 5.3 `apps/homestock-disaster/README.md` の「実装の状況」と README を更新する
