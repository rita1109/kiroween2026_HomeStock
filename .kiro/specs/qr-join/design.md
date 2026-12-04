# 設計: QRコードで世帯に参加

要件: [requirements.md](requirements.md)

## 方針

- 読み取った文字列は**信用しない**。招待コードだけを取り出し、画面の移動先は、こちらで決めた `/join?code=...` に固定する
- 取り出しの規則は、純粋関数（`frontend/src/lib/qr.ts`）にして、単体テストする
- 読み取りは、設計書どおり `html5-qrcode` を使う（カメラの扱いの差が大きい端末ごとの違いを、ライブラリに任せる）

## 招待コードの取り出し（`lib/qr.ts`）

```ts
extractInviteCode(text: string): string | null
```

- 前後の空白を除く
- `http://` か `https://` の URL で、パスが `/join`、クエリに `code` があれば、その値
- URL でなければ、全体を招待コードとみなす
- 取り出した値が `^[A-Za-z0-9]{6,20}$` に合えば返し、合わなければ null

サーバーが作る招待コードは、英数字 8 文字（`households.ts` の `generateInviteCode`）。

## 画面

| ファイル | 内容 |
|---|---|
| `pages/QrScanner.tsx` | カメラの映像と読み取り。読み取れたら `/join?code=` へ移動。カメラが使えないときは理由を表示。手入力の欄 |
| `pages/Family.tsx` | 世帯に未所属のとき「QRコードで参加」ボタン（`/family/scan` へ） |
| `App.tsx` | ルート `/family/scan` |

カメラは、画面を離れるとき（`useEffect` の後始末）に必ず止める。React の StrictMode は effect を 2 回動かすので、開始と停止が重なっても壊れないようにする。

## テスト

- 単体: `scripts/tests/qr.test.mjs` — 招待URL・コードだけ・不正な値（別のパス、短すぎる、記号、スクリプト、別のホストの URL からもコードだけを取る）
- ブラウザ: 手入力の経路で、コードを入れて参加の画面へ移動する
- 実機: カメラで、家族管理画面の QR を読み取る（あなたの作業）

## 影響範囲

- 新規: `lib/qr.ts`、`pages/QrScanner.tsx`
- 変更: `pages/Family.tsx`、`App.tsx`、`frontend/package.json`（`html5-qrcode`）
