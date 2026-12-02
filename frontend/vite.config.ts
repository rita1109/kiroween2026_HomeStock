import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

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
        target: "http://backend:3001",
        changeOrigin: true,
      },
      // Socket.io（WebSocket含む）もバックエンドへ中継する
      "/socket.io": {
        target: "http://backend:3001",
        changeOrigin: true,
        ws: true,
      },
    },
  },
});
