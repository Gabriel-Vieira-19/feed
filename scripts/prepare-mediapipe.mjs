// Roda automaticamente antes do "vite build" (script prebuild).
// Copia os arquivos WASM do MediaPipe para public/ e tenta baixar o modelo do
// Face Landmarker, para que o rastreamento de rosto não dependa de CDN durante a festa.
// Se algo falhar, o app cai para as URLs de CDN definidas em src/camera/filtrosConfig.js.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "public", "mediapipe");
const wasmSource = path.join(root, "node_modules", "@mediapipe", "tasks-vision", "wasm");
const modelPath = path.join(outDir, "face_landmarker.task");
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

fs.mkdirSync(outDir, { recursive: true });

if (fs.existsSync(wasmSource)) {
  const wasmOut = path.join(outDir, "wasm");
  fs.mkdirSync(wasmOut, { recursive: true });
  for (const name of fs.readdirSync(wasmSource)) {
    fs.copyFileSync(path.join(wasmSource, name), path.join(wasmOut, name));
  }
  console.log(`[mediapipe] WASM copiado para public/mediapipe/wasm (${fs.readdirSync(wasmOut).length} arquivos).`);
} else {
  console.warn("[mediapipe] WASM não encontrado em node_modules; o app usará a CDN em tempo de execução.");
}

if (!fs.existsSync(modelPath)) {
  try {
    const response = await fetch(MODEL_URL);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    fs.writeFileSync(modelPath, Buffer.from(await response.arrayBuffer()));
    console.log("[mediapipe] Modelo face_landmarker.task baixado.");
  } catch (error) {
    console.warn(`[mediapipe] Não foi possível baixar o modelo (${error.message}); o app usará a CDN em tempo de execução.`);
  }
}
