import { useCallback } from "react";
import { useAppConfig } from "../hooks/useAppConfig";
import { useLanguage } from "./index";

/**
 * データベースに日本語で保存されている「初期の名前」（カテゴリ名・避難袋の持ち物など）を、英語のときに英語で表示する。
 *
 * DB の中身は日本語のまま（防災の充足率の計算が、カテゴリ名で設定と突き合わせているため）。
 * 英語の名前は、サーバーが `GET /api/config` の `labels`（日本語 → 英語）で返す。
 * 利用者が自分で付けた名前（辞書にないもの）は、そのまま表示する。
 *
 * 使い方: `const label = useDataLabel();`  →  `{label(item.category_name)}`
 */
export function useDataLabel(): (name: string | null | undefined) => string {
  const { lang } = useLanguage();
  const { labels } = useAppConfig();
  return useCallback(
    (name) => {
      if (!name) return "";
      return lang === "en" ? labels[name] ?? name : name;
    },
    [lang, labels]
  );
}
