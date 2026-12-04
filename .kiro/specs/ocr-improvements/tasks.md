# タスク: レシート読み取り（OCR）の改善

要件: [requirements.md](requirements.md) / 設計: [design.md](design.md)

- [x] 1. 前処理
  - [x] 1.1 `lib/image-preprocess.ts` に `enhanceContrast` を実装する（要件1）
  - [x] 1.2 `scripts/tests/image-preprocess.test.mjs` を書き、通す
  - [x] 1.3 `prepareImage` に組み込む（失敗時は元の画像）

- [x] 2. 進み具合
  - [x] 2.1 `routes/ocr.ts`: NDJSON の応答、Tesseract の進み具合の取得（要件2-2, 2-4, 2-5）
  - [x] 2.2 `lib/ndjson.ts` と `api/ocr.ts`（ストリームの読み取り・フォールバック）、テスト
  - [x] 2.3 `ScanReceipt.tsx` の進み具合の表示（要件2-1）

- [x] 3. 修正の学習
  - [x] 3.1 `004_ocr_corrections.sql`、`init.sql`、型
  - [x] 3.2 `lib/ocr-corrections.ts`（正規化・検証・適用）とテスト（要件3-2, 3-6）
  - [x] 3.3 `POST /api/ocr/corrections` と、スキャン結果への反映（要件3-1〜3-5）
  - [x] 3.4 `ScanReceipt.tsx`: 「前回の修正を反映」の表示と、保存時の送信（要件3-7）

- [ ] 4. 確認
  - [x] 4.1 ブラウザで、進み具合・学習の反映・世帯の分離を確認する（`scripts/browser/verify-ocr.mjs`。確認した結果は、下の「確認の記録」）
  - [x] 4.2 README を更新する
  - [x] 4.3 実機で、実際のレシートの読み取りを確認する（確認した。**結果: 前処理で精度は上がらず、斜めに撮った写真では、ほとんど読み取れなかった**。傾き補正・切り出し・読み取りモードの変更は、時間切れで未実施。詳細は docs/operations/2026-12.md）

## 確認の記録

- 型チェック（frontend / backend）と、backend のテスト 68 件、`scripts/` のテスト 63 件が通る。
- ブラウザ（Chromium）の確認: `verify-ocr.mjs`。進み具合が結果より前に複数回届くこと、画面に「文字認識中... ○%」の帯が出ること、
  直した内容が次の読み取りに反映されること、別の世帯には反映されないことを確かめる。
- 確かめていないこと: 前処理で、実際のレシートが読み取りやすくなるか（実機の作業 4.3）。
  ブラウザの確認で使うのは、描いた画像であり、実際のレシートの写真ではない。
