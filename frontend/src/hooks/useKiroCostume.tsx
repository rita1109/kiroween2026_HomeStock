import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from "react";
import { getKiroSettings, updateKiroSettings } from "../api/kiro";
import { useAuth } from "./useAuth";
import type { Costume } from "../components/KiroCharacter";
import { tr } from "../i18n";

interface KiroCostumeContextValue {
  costume: Costume;
  setCostume: (costume: Costume) => Promise<void>;
  loading: boolean;
}

const KiroCostumeContext = createContext<KiroCostumeContextValue | null>(null);

export function KiroCostumeProvider({ children }: { children: ReactNode }) {
  const [costume, setCostumeState] = useState<Costume>("halloween");
  const [loading, setLoading] = useState(true);

  // ログインしているときだけ読み込む（ログイン前に呼ぶと 401 になり、公開ページ以外では
  // ログイン画面に飛ばされてしまう。404 の画面がログイン前に見られなかった原因）。
  // ログイン・ログアウトでトークンが変わったら、読み込み直す
  const { token } = useAuth();
  useEffect(() => {
    if (!token) {
      setCostumeState("halloween");
      setLoading(false);
      return;
    }
    let cancelled = false;
    getKiroSettings()
      .then((settings) => {
        if (!cancelled && settings?.costume) {
          setCostumeState(settings.costume as Costume);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  // 着せ替え変更（APIに保存 + stateを即時反映）
  const setCostume = useCallback(async (newCostume: Costume) => {
    setCostumeState(newCostume); // 先にUIを即時更新
    try {
      await updateKiroSettings(newCostume);
    } catch {
      // 保存失敗時は元に戻す
      setCostumeState(costume);
      throw new Error(tr("設定の保存に失敗しました"));
    }
  }, [costume]);

  return (
    <KiroCostumeContext.Provider value={{ costume, setCostume, loading }}>
      {children}
    </KiroCostumeContext.Provider>
  );
}

export function useKiroCostume(): KiroCostumeContextValue {
  const context = useContext(KiroCostumeContext);
  if (!context) {
    throw new Error("useKiroCostume must be used within a KiroCostumeProvider");
  }
  return context;
}
