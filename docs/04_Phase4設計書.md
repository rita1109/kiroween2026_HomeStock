# Phase 4 設計書 — OCR・QR読み取り・PWA

## 目標

テンプレートの高度な共通機能（レシートOCR・QRコードスキャン）と、防災アプリ固有のPWAオフライン対応を実装する。

---

## 4-1. レシート撮影OCR（Tesseract.js）

### 実装状況

| 層 | 状態 | 内容 |
|---|---|---|
| バックエンド | ✅ 済 | `POST /api/ocr/scan` — base64画像 → Tesseract.js(jpn+eng) → レシートパース → アイテム候補返却 |
| フロントエンド | ✅ 済 | `AddItemChoice.tsx`（撮影/手入力選択）、`ScanReceipt.tsx`（カメラ撮影/画像選択 → OCR結果確認 → まとめて保存） |

### このPhaseで改善する項目

#### 4-1a. OCR精度向上

- レシートの前処理（コントラスト強調・グレースケール変換）をフロントエンドで実施してから送信
- Canvas APIで画像を処理し、Tesseract.jsの認識率を改善
- 対応ファイル: `ScanReceipt.tsx` に `preprocessImage()` 関数追加

#### 4-1b. OCR処理のプログレス表示

- Tesseract.jsの `progress` コールバックでOCR進捗率を取得
- バックエンドからSSE（Server-Sent Events）またはWebSocketで進捗を通知
- フロントエンドに進捗バー表示（「文字認識中... 65%」）

#### 4-1c. OCR結果の学習

- ユーザーが確認画面でアイテム名やカテゴリを修正した場合、その対応を記憶
- 次回同じ文字列が来たときに前回の修正結果を優先候補として表示
- DB: 新テーブル `ocr_corrections`（original_text, corrected_name, category_id, household_id）

---

## 4-2. QRコード読み取り

### 現状

- QRコード**生成**: `qrcode.react` で招待URLのQRコードを表示 ✅ 済
- QRコード**読み取り**: 未実装

### 実装内容

**ライブラリ:** `html5-qrcode`（設計書の技術スタック記載）

**フロントエンド:**
- `pages/QrScanner.tsx` — QRコードスキャン画面
  - カメラプレビュー表示
  - QRコードを検出したら招待コードを抽出
  - 自動で `/join?code=XXXXX` に遷移
- Family.tsx に「QRコードをスキャンして参加」ボタンを追加
- 追加先: `/family/scan` ルート

**package.json追加:** `"html5-qrcode": "^2.3.8"`

**フロー:**
```
家族管理画面 → 「QRスキャンで参加」ボタン
→ カメラ起動 → QR検出 → 招待コード抽出
→ /join?code=XXXXX → 自動参加
```

---

## 4-3. PWAオフライン対応（防災アプリ固有）

### 目的

災害時にネットが使えなくても備蓄一覧を確認できるようにする。

### 実装内容

#### Service Worker

- `frontend/public/sw.js` — Service Worker
  - キャッシュ戦略: App Shell（HTML/CSS/JS）は Cache First、APIデータは Network First with Fallback
  - オフライン時はキャッシュ済みのデータを返す

#### IndexedDB（ローカルデータ保存）

- `frontend/src/lib/offline-store.ts`
  - IndexedDB にアイテム一覧・カテゴリ・チェックリストをミラーリング
  - オンライン時にAPIレスポンスをIndexedDBに保存
  - オフライン時にIndexedDBから読み出し

#### マニフェスト

- `frontend/public/manifest.json`
  - name: "おうちストック 防災"
  - short_name: "防災ストック"
  - theme_color / background_color
  - icons（複数サイズ）
  - start_url: "/"
  - display: "standalone"

#### オフラインインジケーター

- `frontend/src/components/OfflineBanner.tsx`
  - `navigator.onLine` の変化を監視
  - オフライン時に画面上部に「オフラインモード — キャッシュデータを表示中」バナー表示

#### config連携

- `features.offline === true` のときのみ Service Worker を登録
- おうちストック（家庭向け）では SW を登録しない

**対応ファイル:**
- `frontend/public/sw.js`（新規）
- `frontend/public/manifest.json`（新規）
- `frontend/src/lib/offline-store.ts`（新規）
- `frontend/src/components/OfflineBanner.tsx`（新規）
- `frontend/src/main.tsx`（SW登録の条件分岐追加）

---

## テスト方針

- OCR: 日本語レシートの画像3枚で認識テスト。品名・金額の正答率を記録
- QRスキャン: Family画面で生成したQRを別ブラウザのカメラで読み取り、参加フローが通ることを確認
- PWA: Chrome DevToolsのApplication → Service Workersでオフライン状態を模擬し、備蓄一覧が表示されることを確認
- PWA: `features.offline === false` のconfig（家庭向け）ではSWが登録されないことを確認
