import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// 画面の /api と /socket.io の中継先。通常は同じネットワークの backend。
// 2つのアプリを同時に動かすとき（docker-compose.disaster-dev.yml）だけ、環境変数で変える。
const apiTarget = process.env.API_PROXY_TARGET || "http://backend:3001";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // WSL/Podmanボリュームマウントではinotifyが届かないためポーリングで検知
    watch: {
      usePolling: true,
      interval: 1000,
    },
    proxy: {
      "/api": {
        target: apiTarget,
        changeOrigin: true,
      },
      // Socket.io（WebSocket含む）もバックエンドへ中継する
      "/socket.io": {
        target: apiTarget,
        changeOrigin: true,
        ws: true,
      },
    },
  },
});
