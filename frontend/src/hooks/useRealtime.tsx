import { useEffect, useRef } from "react";
import { io } from "socket.io-client";
import { useAuth } from "./useAuth";
import { useToast } from "../components/Toast";
import { tr } from "../i18n";

const REALTIME_EVENT = "homestock:realtime";

const WATCHED_EVENTS = [
  "item:created",
  "item:updated",
  "item:deleted",
  "shopping:created",
  "shopping:updated",
  "shopping:deleted",
  "disaster:settings",
  "disaster:checklist",
  "approval:created",
  "approval:reviewed",
] as const;

/**
 * Socket.io に接続し、家族の操作を受け取る。
 * - 他のメンバーが追加したときはトーストで知らせる
 * - 受信した全イベントを window イベントとして流し、各画面が再読み込みできるようにする
 * ログイン中のみ接続し、サーバー側で JWT を検証して世帯ルームへ自動参加させる。
 */
export function RealtimeBridge() {
  const { token, user } = useAuth();
  const { showToast } = useToast();
  const userIdRef = useRef(user?.id);
  const toastRef = useRef(showToast);

  useEffect(() => {
    userIdRef.current = user?.id;
    toastRef.current = showToast;
  });

  useEffect(() => {
    if (!token) return;

    const socket = io({ auth: { token } });

    for (const event of WATCHED_EVENTS) {
      socket.on(event, (payload: Record<string, unknown>) => {
        window.dispatchEvent(
          new CustomEvent(REALTIME_EVENT, { detail: { event } })
        );

        // 自分の操作ではトーストを出さない
        if (event === "item:created" && payload.created_by !== userIdRef.current) {
          toastRef.current(tr("家族が「{name}」を在庫に追加しました", { name: String(payload.name) }));
        }
        if (event === "approval:created" && payload.by !== userIdRef.current) {
          toastRef.current(tr("家族から稟議が届きました。承認待ちを確認してください"));
        }
        if (event === "shopping:created" && payload.added_by !== userIdRef.current) {
          toastRef.current(tr("買い物メモに「{name}」が追加されました", { name: String(payload.name) }));
        }
      });
    }

    return () => {
      socket.disconnect();
    };
  }, [token]);

  return null;
}

/**
 * 指定した接頭辞（例: "shopping:"）のイベントを受け取ったら callback を呼ぶ。
 * 一覧画面で最新データを取り直すために使う。
 */
export function useRealtimeRefresh(prefix: string, callback: () => void) {
  const callbackRef = useRef(callback);

  useEffect(() => {
    callbackRef.current = callback;
  });

  useEffect(() => {
    const handler = (e: Event) => {
      const { event } = (e as CustomEvent<{ event: string }>).detail;
      if (event.startsWith(prefix)) callbackRef.current();
    };
    window.addEventListener(REALTIME_EVENT, handler);
    return () => window.removeEventListener(REALTIME_EVENT, handler);
  }, [prefix]);
}
