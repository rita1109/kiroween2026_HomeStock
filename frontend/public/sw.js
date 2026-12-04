/**
 * Service Worker（オフライン対応）。config の features.offline が有効なアプリだけが登録する。
 * 判断のルールは sw-rules.js（単体テストあり）。ここは、そのルールに従って取得と保存をするだけ。
 *
 * 画面の枠（HTML・JS・CSS）は保存したものを使い、許可リストの API は、ネットワークを優先して、
 * つながらないときだけ最後に取得した応答を返す。書き込み（POST など）には関与しない。
 */
importScripts("/sw-rules.js");

var API_CACHE = SwRules.API_CACHE;
var SHELL_CACHE = SwRules.SHELL_CACHE;

/** 時間内に応答がなければ失敗として扱う（電波が弱くて待たされ続けるより、保存分を出すほうがよい） */
function fetchWithTimeout(request, ms) {
  var controller = new AbortController();
  var timer = setTimeout(function () {
    controller.abort();
  }, ms);
  return fetch(request, { signal: controller.signal }).finally(function () {
    clearTimeout(timer);
  });
}

function offlineResponse() {
  return new Response(
    JSON.stringify({
      success: false,
      error: { code: "OFFLINE", message: "まだ保存されていません。通信できるときに、一度開いてください / Not saved yet. Open this page once while you are online." }, // i18n-ignore: 2言語を併記（Service Worker では画面の言語を知れない）
    }),
    { status: 503, headers: { "Content-Type": "application/json" } }
  );
}

// 初回の登録時に、画面の枠をまとめて保存する（登録の前に読み込んだファイルは、このあとの取得では通らないため）
self.addEventListener("install", function (event) {
  event.waitUntil(
    (async function () {
      var cache = await caches.open(SHELL_CACHE);
      var response = await fetch("/", { cache: "reload" });
      if (!response.ok) throw new Error("画面の枠を取得できませんでした");
      var html = await response.clone().text();
      await cache.put("/", response);
      await Promise.all(
        SwRules.assetUrlsFromHtml(html).map(function (url) {
          return cache.add(url).catch(function () {});
        })
      );
      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    (async function () {
      var keep = [API_CACHE, SHELL_CACHE];
      var names = await caches.keys();
      await Promise.all(
        names
          .filter(function (name) {
            return name.indexOf("homestock-") === 0 && keep.indexOf(name) === -1;
          })
          .map(function (name) {
            return caches.delete(name);
          })
      );
      await self.clients.claim();
    })()
  );
});

async function networkFirstApi(request) {
  var cache = await caches.open(API_CACHE);
  try {
    var response = await fetchWithTimeout(request, SwRules.API_TIMEOUT_MS);
    if (response.ok) {
      cache.put(request, response.clone());
      return response;
    }
    // サーバーの不調（5xx）のときは、保存分があればそれを返す。認証エラーなどは、そのまま返す
    if (response.status >= 500) {
      var fallback = await cache.match(request, { ignoreVary: true });
      if (fallback) return fallback;
    }
    return response;
  } catch (e) {
    var cached = await cache.match(request, { ignoreVary: true });
    return cached || offlineResponse();
  }
}

async function navigateWithFallback(request) {
  var cache = await caches.open(SHELL_CACHE);
  try {
    var response = await fetchWithTimeout(request, SwRules.API_TIMEOUT_MS);
    // どの画面も同じ枠（SPA）なので、最新の枠を保存しておく
    if (response.ok) cache.put("/", response.clone());
    return response;
  } catch (e) {
    return (await cache.match("/")) || Response.error();
  }
}

async function cacheFirstShell(request) {
  var cache = await caches.open(SHELL_CACHE);
  var cached = await cache.match(request);
  if (cached) return cached;
  var response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

self.addEventListener("fetch", function (event) {
  var request = event.request;
  var kind = SwRules.classifyRequest(request.method, request.url, request.mode, self.location.origin);
  if (kind === "skip") return;
  if (kind === "api") event.respondWith(networkFirstApi(request));
  else if (kind === "navigate") event.respondWith(navigateWithFallback(request));
  else event.respondWith(cacheFirstShell(request));
});
