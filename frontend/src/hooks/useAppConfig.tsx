import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import client from "../api/client";
import defaultConfig, {
  type PublicAppConfig,
} from "../config/app-config";
import { syncOfflineSupport } from "../lib/offline";

/**
 * バックエンドが読み込んでいる config JSON（homestock / homestock-disaster）を
 * フロントエンドへ反映する。取得できるまでは既定値で表示する。
 */
const fallback: PublicAppConfig = {
  appId: defaultConfig.appId,
  appName: defaultConfig.appName,
  appIcon: defaultConfig.appIcon,
  description: defaultConfig.description,
  features: { ...defaultConfig.features, shoppingMemo: true },
  approvalThreshold: null,
  relatedApps: [],
  approvalSuggestion: null,
  loaded: false,
};

const AppConfigContext = createContext<PublicAppConfig>(fallback);

export function AppConfigProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<PublicAppConfig>(fallback);

  useEffect(() => {
    client
      .get<PublicAppConfig>("/api/config")
      .then(({ data }) => {
        setConfig({ ...data, loaded: true });
        // features.offline に合わせて、オフライン用のしくみ（Service Worker）を登録・解除する
        void syncOfflineSupport(data.features.offline);
      })
      .catch(() => {
        // 取得失敗時は既定値のまま動かす（登録も解除もしない。通信が切れているだけかもしれないため）
        setConfig((current) => ({ ...current, loaded: true }));
      });
  }, []);

  useEffect(() => {
    document.title = config.appName;
  }, [config.appName]);

  return (
    <AppConfigContext.Provider value={config}>
      {children}
    </AppConfigContext.Provider>
  );
}

export function useAppConfig(): PublicAppConfig {
  return useContext(AppConfigContext);
}
