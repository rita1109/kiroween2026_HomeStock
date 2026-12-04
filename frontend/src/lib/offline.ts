/**
 * オフライン対応（Service Worker）の登録・解除と、保存したデータの削除。
 * 判断のルールは public/sw-rules.js、取得と保存は public/sw.js。仕様は .kiro/specs/offline-mode。
 */

const CACHE_PREFIX = "homestock-";
/** sw-rules.js の API_CACHE と同じ接頭辞。ユーザーのデータ（API の応答）を入れるキャッシュ */
const API_CACHE_PREFIX = "homestock-api-";

function supported(): boolean {
  return typeof navigator !== "undefined" && "serviceWorker" in navigator && typeof caches !== "undefined";
}

/**
 * 保存していたユーザーのデータ（API の応答）を消す。
 * ログアウト・ログイン・登録のときに呼ぶ（共用の端末で、前の人のデータが残らないように）。
 * 画面の枠（HTML・JS・CSS）には個人のデータがないので、残す。
 */
export async function clearOfflineData(): Promise<void> {
  if (typeof caches === "undefined") return;
  try {
    const names = await caches.keys();
    await Promise.all(names.filter((n) => n.startsWith(API_CACHE_PREFIX)).map((n) => caches.delete(n)));
  } catch {
    // 消せなくても、ログイン・ログアウトの処理は止めない
  }
}

/**
 * config の features.offline に合わせて、Service Worker を登録・解除する。
 * - 有効なアプリ: 登録する。ただし本番ビルドのみ（開発中は、変更のたびに変わるファイルを保存してしまい、反映されなくなるため）
 * - 無効なアプリ: 以前に登録されたものがあれば解除し、保存したデータもすべて消す
 */
export async function syncOfflineSupport(enabled: boolean): Promise<void> {
  if (!supported()) return;
  try {
    if (enabled) {
      if (import.meta.env.PROD) await navigator.serviceWorker.register("/sw.js");
      return;
    }
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(registrations.map((r) => r.unregister()));
    const names = await caches.keys();
    await Promise.all(names.filter((n) => n.startsWith(CACHE_PREFIX)).map((n) => caches.delete(n)));
  } catch (err) {
    console.warn("オフライン対応の設定に失敗しました", err); // i18n-ignore: 開発者向けのログ
  }
}
