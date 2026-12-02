import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [tailwindcss()],
  build: {
    target: "es2020",
    // Three.js e MediaPipe ficam em chunks separados, carregados só ao abrir a câmera.
    chunkSizeWarningLimit: 900,
  },
});
