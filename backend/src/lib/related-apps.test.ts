import { test } from "node:test";
import assert from "node:assert/strict";
import { loadRelatedApps, parseAppUrls, type ConfigReader } from "./related-apps.js";

test("APP_URLS を読む。末尾のスラッシュは取る", () => {
  assert.deepEqual(parseAppUrls('{"homestock":"https://home.example.com/","homestock-disaster":"http://{host}:5174"}'), {
    homestock: "https://home.example.com",
    "homestock-disaster": "http://{host}:5174",
  });
});

test("壊れた JSON・未設定・形式違いは空にする", () => {
  assert.deepEqual(parseAppUrls(undefined), {});
  assert.deepEqual(parseAppUrls(""), {});
  assert.deepEqual(parseAppUrls("not json"), {});
  assert.deepEqual(parseAppUrls('["a"]'), {});
  assert.deepEqual(parseAppUrls("null"), {});
});

test("http(s) 以外の URL と、不正なアプリ ID は捨てる（javascript: を通さない）", () => {
  const raw = JSON.stringify({
    ok: "https://a.example.com",
    evil: "javascript:alert(1)",
    data: "data:text/html,x",
    "../etc": "https://b.example.com",
    Upper: "https://c.example.com",
    num: 5,
  });
  assert.deepEqual(parseAppUrls(raw), { ok: "https://a.example.com" });
});

const reader: ConfigReader = (path) => {
  const normalized = path.replace(/\\/g, "/");
  if (normalized.endsWith("/apps/homestock-disaster/config.json")) return { appName: "防災", appIcon: "🛡️" };
  if (normalized.endsWith("/apps/homestock/config.json")) return { appName: "おうちストック", appIcon: "🏠" };
  return null;
};
const urls = { homestock: "https://h", "homestock-disaster": "https://d" };

test("関連アプリの名前・アイコンは、そのアプリの config から読み、URL を添える", () => {
  const apps = loadRelatedApps("homestock", ["homestock-disaster"], "/app/apps/homestock/config.json", urls, reader);
  assert.deepEqual(apps, [{ appId: "homestock-disaster", appName: "防災", appIcon: "🛡️", url: "https://d" }]);
});

test("自分自身・URL 未設定・config が読めないアプリは出さない", () => {
  const configPath = "/app/apps/homestock/config.json";
  assert.deepEqual(loadRelatedApps("homestock", ["homestock"], configPath, urls, reader), []);
  assert.deepEqual(loadRelatedApps("homestock", ["homestock-disaster"], configPath, {}, reader), []);
  assert.deepEqual(loadRelatedApps("homestock", ["unknown-app"], configPath, { "unknown-app": "https://x" }, reader), []);
  assert.deepEqual(loadRelatedApps("homestock", undefined, configPath, urls, reader), []);
});

test("不正なアプリ ID では、ファイルを読みにいかない（パスの書き換え対策）", () => {
  let reads = 0;
  const counting: ConfigReader = () => {
    reads++;
    return { appName: "x" };
  };
  loadRelatedApps("homestock", ["../../etc", "a/b"], "/app/apps/homestock/config.json", { "../../etc": "https://x", "a/b": "https://y" }, counting);
  assert.equal(reads, 0);
});
