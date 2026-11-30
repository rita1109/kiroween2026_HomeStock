import axios from "axios";

/**
 * 構造化APIエラー（BudgetApp の ApiError パターン）
 *
 * バックエンドの { error: { code, message, details? } } を
 * 型安全にキャッチ・判定できる。
 */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
    readonly details?: unknown
  ) {
    super(message);
    this.name = "ApiError";
  }
}

const client = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "",
});

client.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

client.interceptors.response.use(
  (response) => {
    // Unwrap the { success, data } envelope from the backend
    if (response.data && typeof response.data === "object" && "success" in response.data) {
      response.data = response.data.data;
    }
    return response;
  },
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem("token");
      window.location.href = "/login";
    }

    // 構造化エラーレスポンスを ApiError に変換
    const status = error.response?.status ?? 0;
    const body = error.response?.data;
    const errInfo = body?.error;

    const message =
      errInfo?.message ??
      "通信できませんでした。接続を確認してから、もう一度お試しください。";
    const code = errInfo?.code;
    const details = errInfo?.details;

    return Promise.reject(new ApiError(message, status, code, details));
  }
);

export default client;
