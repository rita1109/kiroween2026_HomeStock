import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from "react";
import {
  login as apiLogin,
  register as apiRegister,
  redeemHandoff,
  getMe,
  type AuthResponse,
  type User,
} from "../api/auth";
import { ApiError } from "../api/client";
import { readHandoffCode, userIdFromToken } from "../lib/handoff";
import { clearOfflineData } from "../lib/offline";

/**
 * 別のアプリから移ってきたときの、引き換え。
 *
 * URL の # 以降にあるコードを、取り出してすぐ URL から消し（履歴や共有に残さない）、1 回だけ引き換える。
 * 開発中の React.StrictMode は effect を 2 回動かすので、同じ Promise を使い回して二重に引き換えない。
 */
let handoffFromUrl: Promise<AuthResponse> | null | undefined;
function consumeHandoffFromUrl(): Promise<AuthResponse> | null {
  if (handoffFromUrl !== undefined) return handoffFromUrl;
  const code = readHandoffCode(window.location.hash);
  if (code) {
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
    handoffFromUrl = redeemHandoff(code);
  } else {
    handoffFromUrl = null;
  }
  return handoffFromUrl;
}

interface AuthContextValue {
  user: User | null;
  token: string | null;
  loading: boolean;
  /**
   * 別のアプリから移ってきて、いま開いているアカウントと違う人としてログインしようとしているとき。
   * 確認してから切り替える（他人が作ったリンクで、知らないアカウントに入らされないように）
   */
  pendingHandoff: AuthResponse | null;
  confirmHandoff: () => void;
  cancelHandoff: () => void;
  /** 移動コードの引き換えに失敗したときのメッセージ */
  handoffError: string;
  dismissHandoffError: () => void;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name: string) => Promise<void>;
  logout: () => void;
  /** 世帯の作成・参加後に、最新の household_id を取り直す */
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(
    localStorage.getItem("token")
  );
  const [loading, setLoading] = useState(true);
  const [handoff] = useState(consumeHandoffFromUrl);
  // 引き換えが終わるまでは、ログイン画面に飛ばさない
  const [handoffBusy, setHandoffBusy] = useState(handoff !== null);
  const [pendingHandoff, setPendingHandoff] = useState<AuthResponse | null>(null);
  const [handoffError, setHandoffError] = useState("");

  const acceptAuth = useCallback((response: AuthResponse) => {
    // 別のアカウントのデータが、オフライン用に残らないようにする
    void clearOfflineData();
    localStorage.setItem("token", response.token);
    setToken(response.token);
    setUser(response.user);
  }, []);

  useEffect(() => {
    if (!handoff) return;
    handoff
      .then((response) => {
        // 同じ人が行き来しているだけなら、そのまま切り替える。違う人なら、確認を挟む
        const currentUserId = userIdFromToken(localStorage.getItem("token"));
        if (currentUserId && currentUserId === response.user.id) {
          acceptAuth(response);
        } else {
          setPendingHandoff(response);
        }
      })
      .catch((err) => {
        setHandoffError(err instanceof ApiError ? err.message : "別のアプリからの移動に失敗しました。もう一度お試しください");
      })
      .finally(() => setHandoffBusy(false));
  }, [handoff, acceptAuth]);

  const confirmHandoff = useCallback(() => {
    if (pendingHandoff) acceptAuth(pendingHandoff);
    setPendingHandoff(null);
  }, [pendingHandoff, acceptAuth]);

  const cancelHandoff = useCallback(() => setPendingHandoff(null), []);
  const dismissHandoffError = useCallback(() => setHandoffError(""), []);

  useEffect(() => {
    if (token) {
      getMe()
        .then((userData) => setUser(userData))
        .catch((err) => {
          // ログインが無効になったとき（401）だけログアウトする。
          // 通信できないだけのとき（オフライン）は、ログインを保ったままにする
          if (err instanceof ApiError && err.status === 401) {
            void clearOfflineData();
            localStorage.removeItem("token");
            setToken(null);
            setUser(null);
          }
        })
        .finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, [token]);

  const login = useCallback(async (email: string, password: string) => {
    const response = await apiLogin(email, password);
    await clearOfflineData();
    localStorage.setItem("token", response.token);
    setToken(response.token);
    setUser(response.user);
  }, []);

  const register = useCallback(
    async (email: string, password: string, name: string) => {
      const response = await apiRegister(email, password, name);
      await clearOfflineData();
      localStorage.setItem("token", response.token);
      setToken(response.token);
      setUser(response.user);
    },
    []
  );

  const logout = useCallback(() => {
    // 共用の端末で、前の人の備蓄の情報が、オフライン用に残らないようにする
    void clearOfflineData();
    localStorage.removeItem("token");
    setToken(null);
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    const userData = await getMe();
    setUser(userData);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading: loading || handoffBusy,
        pendingHandoff,
        confirmHandoff,
        cancelHandoff,
        handoffError,
        dismissHandoffError,
        login,
        register,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
