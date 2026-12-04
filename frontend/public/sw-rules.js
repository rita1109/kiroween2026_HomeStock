/**
 * オフライン対応（Service Worker）の判断ルール。純粋関数だけで、ブラウザの機能には依存しない。
 * sw.js が importScripts で読み、Node の単体テスト（scripts/tests/sw-rules.test.mjs）も同じファイルを読む。
 *
 * 方針: 認証が要る API の応答を端末に保存するので、「何でも保存」にはしない。
 *       保存してよい API を、ここで一覧にして決める（一覧にないものは、通常どおりネットワークへ）。
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.SwRules = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  var UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

  /** 保存してよい API（GET のみ）。パス名だけで判定する（クエリは問わない） */
  var CACHEABLE_API = [
    /^\/api\/config$/,
    /^\/api\/auth\/me$/,
    new RegExp("^/api/items(/" + UUID + ")?$", "i"),
    /^\/api\/categories$/,
    /^\/api\/shopping$/,
    /^\/api\/notifications$/,
    /^\/api\/kiro\/(message|settings)$/,
    /^\/api\/disaster\/(settings|sufficiency|checklist)$/,
    // 世帯の情報。招待コードを含む /qr は保存しない
    new RegExp("^/api/households/" + UUID + "$", "i"),
  ];

  var STATIC_FILE = /\.(?:js|css|svg|png|jpg|jpeg|gif|webp|ico|woff2?)$/i;

  /**
   * リクエストの扱いを決める。
   *   "api"      許可リストの API の GET  → ネットワーク優先。成功したら保存し、失敗したら保存分を返す
   *   "navigate" 画面の移動               → ネットワーク優先。失敗したら保存した画面の枠（/）を返す
   *   "shell"    画面の枠のファイル        → 保存があればそれを返す（なければ取得して保存）
   *   "skip"     それ以外                 → 何もしない（通常どおりネットワークへ）
   */
  function classifyRequest(method, urlString, mode, origin) {
    if (String(method).toUpperCase() !== "GET") return "skip";

    var url;
    try {
      url = new URL(urlString);
    } catch (e) {
      return "skip";
    }
    if (url.origin !== origin) return "skip";

    var path = url.pathname;
    if (path.indexOf("/api/") === 0) {
      return CACHEABLE_API.some(function (re) {
        return re.test(path);
      })
        ? "api"
        : "skip";
    }
    if (path.indexOf("/socket.io/") === 0) return "skip";
    // Service Worker 自身と判断ルールは、いつも最新を取る
    if (path === "/sw.js" || path === "/sw-rules.js") return "skip";

    if (mode === "navigate") return "navigate";
    if (path.indexOf("/assets/") === 0 || STATIC_FILE.test(path)) return "shell";
    return "skip";
  }

  /** 画面の枠の HTML から、読み込むファイル（/assets/...）を取り出す。初回に、まとめて保存するために使う */
  function assetUrlsFromHtml(html) {
    var urls = [];
    var re = /(?:src|href)="(\/assets\/[^"?#]+)"/g;
    var m;
    while ((m = re.exec(html)) !== null) {
      if (urls.indexOf(m[1]) === -1) urls.push(m[1]);
    }
    return urls;
  }

  return {
    API_CACHE: "homestock-api-v1",
    SHELL_CACHE: "homestock-shell-v1",
    API_TIMEOUT_MS: 4000,
    classifyRequest: classifyRequest,
    assetUrlsFromHtml: assetUrlsFromHtml,
  };
});
