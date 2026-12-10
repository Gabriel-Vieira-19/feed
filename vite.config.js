import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";

// Identificador desta versão do app: o commit que a Vercel está publicando (ou a hora do build).
// Ele vai para dentro do código (__BUILD_ID__) e para /version.json. O app compara os dois para saber se saiu versão nova.
const BUILD_ID = (process.env.VERCEL_GIT_COMMIT_SHA || "").slice(0, 7) || Date.now().toString(36);

const emitVersionFile = () => ({
  name: "emit-version-file",
  generateBundle() {
    this.emitFile({ type: "asset", fileName: "version.json", source: JSON.stringify({ build: BUILD_ID }) });
  },
});

export default defineConfig({
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
  plugins: [tailwindcss(), emitVersionFile()],
  build: {
    target: "es2020",
    // Three.js e MediaPipe ficam em chunks separados, carregados só ao abrir a câmera.
    chunkSizeWarningLimit: 900,
  },
});
