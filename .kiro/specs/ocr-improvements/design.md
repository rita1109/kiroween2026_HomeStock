# 設計: レシート読み取り（OCR）の改善

要件: [requirements.md](requirements.md)

## 1. 前処理（`frontend/src/lib/image-preprocess.ts`）

`enhanceContrast(data: Uint8ClampedArray): void`（RGBA を直接書き換える純粋関数）

- 各画素をグレースケール（輝度 = 0.299R + 0.587G + 0.114B）にする
- 輝度のヒストグラムから、下位 1%・上位 1% の値（`low`、`high`）を求め、`low`〜`high` を 0〜255 に引き伸ばす
- **`high - low` が小さい（単色・ほぼ単色）ときは、何もしない**（0 での割り算と、ノイズの増幅を避ける）
- すでにコントラストが十分（`low` ≤ 8 かつ `high` ≥ 247）なら、グレースケールにするだけ
- アルファ値は変えない（背景を白にする処理は、これまでどおり、描画の前に行う）

`prepareImage` は、縮小して描画したあと、`getImageData` → `enhanceContrast` → `putImageData` を行う。失敗したら、前処理なしの画像を使う。

## 2. 進み具合（NDJSON）

`POST /api/ocr/scan` に `Accept: application/x-ndjson` が付いているときだけ、本文を 1 行 1 JSON で順次返す。

```
{"type":"progress","value":0.35}
{"type":"progress","value":0.78}
{"type":"result","items":[...]}          // または
{"type":"error","code":"INTERNAL","message":"..."}
```

- 画像の検証（形式・大きさ）は、ストリームを始める前に行い、不正なら通常のエラー（400）で返す
- 進み具合は、Tesseract のワーカーの `logger`（`recognizing text`）から受け取る。同時に処理するのは 1 件だけ（既存のキュー）なので、現在の処理の通知先を 1 つ持つ。値は 2%以上進んだときだけ送る
- 指定がないクライアントには、これまでどおり 1 つの JSON を返す
- 中継（Caddy・Vite）で、応答が貯められずに流れることを、ブラウザの確認で確かめる

画面側: `fetch` の `ReadableStream` で読み、行ごとに解釈する（`lib/ndjson.ts` の純粋関数でテスト）。`response.body` が使えない環境では、全体を読んで、最後の `result` を使う。

## 3. 修正の学習

### DB（新テーブル `ocr_corrections`、マイグレーション 004）

| カラム | 型 | 備考 |
|---|---|---|
| id | UUID | PK |
| household_id | UUID | FK → households（CASCADE） |
| original_text | VARCHAR(200) | 読み取られた文字（正規化したもの） |
| corrected_name | VARCHAR(100) | 直した品名 |
| category_id | UUID | FK → categories（ON DELETE SET NULL）、nullable |
| created_at / updated_at | TIMESTAMPTZ | |

`UNIQUE (household_id, original_text)`。保存は `INSERT ... ON CONFLICT (household_id, original_text) DO UPDATE`（要件3-4）。

### 正規化（`lib/ocr-corrections.ts`）

`normalizeOcrText(text)`: NFKC（全角半角を揃える）→ 空白をすべて除く → 小文字にする。「牛乳 1L」と「牛乳１Ｌ」と「牛乳1l」が、同じ値になる。

### API

- `POST /api/ocr/scan`: 各候補に `original_text`（読み取られた文字）と `learned`（学習の反映か）を付ける。学習があれば、`name` と `category_suggestion` を置き換える
- `POST /api/ocr/corrections`: `{ corrections: [{ original_text, corrected_name, category_id? }] }`（最大 50 件）。検証（`validateCorrections`）、カテゴリが自分の世帯のものか確認、保存、世帯あたり 300 件を超えた古いものの削除

### 画面

`ScanReceipt.tsx`: 候補の `learned` が真なら「前回の修正を反映」を表示。保存のとき、品名・カテゴリが、読み取られた（提案された）ものから変わっている行を、`/api/ocr/corrections` に送る（失敗しても、在庫の保存は成功のまま）。

## テスト

- 単体（画面）: `scripts/tests/image-preprocess.test.mjs`（引き伸ばし・単色・十分なコントラスト・アルファを変えない・範囲外にならない）、`ndjson.test.mjs`（分割された行・空行・壊れた行）
- 単体（バックエンド）: `ocr-corrections.test.ts`（正規化・検証・適用）
- ブラウザ（Playwright）: ブラウザ上で日本語のレシート画像を作り、1) 進み具合が、結果より前に、複数回届く 2) 画面に進み具合が出る 3) 修正を保存 → 再読み取りで反映される 4) 他の世帯には反映されない

## 影響範囲

- 新規: `db/migrations/004_ocr_corrections.sql`、`lib/ocr-corrections.ts`、`lib/image-preprocess.ts`、`lib/ndjson.ts`
- 変更: `routes/ocr.ts`、`init.sql`、`types/index.ts`、`api/ocr.ts`、`ScanReceipt.tsx`
