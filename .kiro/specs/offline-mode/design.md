# 設計: オフライン対応（PWA）

要件: [requirements.md](requirements.md)

## 方針

- **応答をそのまま保存する**（Service Worker + Cache Storage）。画面のコードを、オフライン用に書き換えない
- 保存する API は、**一覧（許可リスト）で決める**。認証が要る応答を保存するので、「何でも保存」にはしない
- 保存したデータは、ログアウト・別アカウントでのログインで消す（共用端末への配慮）
- 判断（どの URL をどう扱うか）は、純粋関数にして単体テストする。Service Worker 本体は薄く保つ
- 機能の有効・無効は config の `features.offline`

## Service Worker（`frontend/public/sw.js`）

| 対象 | 戦略 |
|---|---|
| 画面の枠（HTML、`/assets/*` の JS・CSS） | **Cache First**。初回に取得して保存。ナビゲーション（画面遷移）でオフラインのときは、保存した `/` を返す（SPA） |
| 許可リストの API の GET | **Network First**（4秒で時間切れ）。成功したら保存し、失敗・時間切れなら保存した応答を返す |
| それ以外（POST などの書き込み、許可リストにない API、外部のURL） | 何もしない（通常どおりネットワークへ） |

許可リスト: `/api/config`、`/api/auth/me`、`/api/items`、`/api/categories`、`/api/shopping`、`/api/notifications`、`/api/kiro/`、`/api/disaster/`、`/api/households/`（`/qr` は除く）。

`sw-rules.js`（判断の純粋関数）を、`sw.js` が `importScripts` で読む。同じファイルを、Node の単体テストからも読む（`module.exports` の有無で両対応）。

## 登録と解除（`frontend/src/lib/offline.ts`）

- `/api/config` を取得したあと、`features.offline` が有効で、本番ビルド（`import.meta.env.PROD`）のときだけ登録する
- 無効なアプリでは、登録済みの Service Worker を解除し、キャッシュも消す
- `clearOfflineCache()`: ログアウト、ログイン、登録のときに呼び、保存したデータを消す（`caches.delete`）

## アプリ情報（manifest）

`GET /api/manifest.webmanifest`（認証なし）を、config から作って返す。名前・短い名前・色・アイコンは config（`appName`、`appIcon`、`pwa.themeColor` など）から決める。アイコンは、`appIcon`（絵文字）を描いた SVG を `GET /api/manifest-icon.svg` で返す。`index.html` から `<link rel="manifest">` で参照する。

config の追加: `pwa: { shortName, themeColor, backgroundColor }`（両アプリで宣言）。

## バナー（`OfflineBanner.tsx`）

`navigator.onLine` と `online` / `offline` イベントを監視する。オフラインのとき、画面の上に表示する。オンラインに戻ったら消し、`window` に `homestock:back-online` を流して、各画面が取り直せるようにする（Layout で受けて、現在の画面を再読み込み）。

## 書き込みの扱い

オフライン中の書き込みは、通信エラーになる。`client.ts` のエラー変換で、`navigator.onLine === false`、またはネットワークエラーのときは、「オフラインのため操作できません。通信が戻ってからお試しください」にする。

## テスト

- 単体: `sw-rules.test.mjs` — 許可リストの判定（許可するもの・しないもの）、書き込みを保存しないこと、画面の枠の判定
- ブラウザ（Playwright）: 本番構成で、1) 防災では Service Worker が登録され、おうちストックでは登録されない 2) オンラインで開いた画面が、オフラインで開き直せる 3) バナー 4) オフラインでの書き込みの案内 5) ログアウトで保存が消える
- 手動: 実機で機内モード

## 影響範囲

- 新規: `public/sw.js`、`public/sw-rules.js`、`lib/offline.ts`、`components/OfflineBanner.tsx`、`routes/manifest.ts`
- 変更: `index.html`、`Layout.tsx`、`useAuth.tsx`、`api/client.ts`、`useAppConfig.tsx`、両アプリの `config.json`、`Caddyfile`（`/sw.js` を再検証させる）
