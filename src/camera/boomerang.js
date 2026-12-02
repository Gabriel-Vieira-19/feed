/*
  Boomerang: captura alguns quadros do canvas, depois reproduz "ida e volta" num canvas
  de gravação e grava com MediaRecorder. O resultado é um vídeo curto (MP4 no Safari e no
  Chrome recente) que o feed repete em loop.
*/

const sleep = ms => new Promise(resolve => setTimeout(resolve, Math.max(0, ms)));
const even = value => Math.max(2, Math.round(value / 2) * 2); // H.264 exige dimensões pares

export function pickRecorderMime(candidates) {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") return null;
  return candidates.find(type => MediaRecorder.isTypeSupported(type)) || null;
}

export function boomerangSupported(settings) {
  const canCapture = typeof HTMLCanvasElement !== "undefined" && "captureStream" in HTMLCanvasElement.prototype;
  return canCapture && Boolean(pickRecorderMime(settings.mimeTypes));
}

async function snapshot(canvas) {
  if ("createImageBitmap" in window) {
    try {
      return await createImageBitmap(canvas);
    } catch {
      // cai para a cópia em canvas
    }
  }
  const copy = document.createElement("canvas");
  copy.width = canvas.width;
  copy.height = canvas.height;
  copy.getContext("2d").drawImage(canvas, 0, 0);
  return copy;
}

/**
 * source: canvas WebGL já com filtros, efeitos e moldura.
 * renderNow: função que desenha o quadro atual em `source`.
 * onProgress({ phase: "capture" | "encode", value })
 */
export async function recordBoomerang({ source, renderNow, settings, onProgress }) {
  const mimeType = pickRecorderMime(settings.mimeTypes);
  if (!mimeType) throw new Error("Este navegador não grava vídeo curto. Use o modo foto.");

  const scale = Math.min(1, settings.maxLongSide / Math.max(source.width, source.height));
  const width = even(source.width * scale);
  const height = even(source.height * scale);
  const interval = 1000 / settings.fps;

  const grab = document.createElement("canvas");
  grab.width = width;
  grab.height = height;
  const grabCtx = grab.getContext("2d", { alpha: false });
  grabCtx.imageSmoothingQuality = "high";

  const frames = [];
  try {
    for (let i = 0; i < settings.frames; i += 1) {
      const started = performance.now();
      renderNow();
      grabCtx.drawImage(source, 0, 0, width, height);
      frames.push(await snapshot(grab));
      onProgress?.({ phase: "capture", value: (i + 1) / settings.frames });
      await sleep(interval - (performance.now() - started));
    }

    // ida: 0..n-1   volta: n-2..1
    const indices = frames.map((_, index) => index);
    const order = [...indices, ...indices.slice(1, -1).reverse()];

    const out = document.createElement("canvas");
    out.width = width;
    out.height = height;
    const outCtx = out.getContext("2d", { alpha: false });
    outCtx.drawImage(frames[0], 0, 0);

    const stream = out.captureStream(settings.fps);
    const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: settings.videoBitsPerSecond });
    const chunks = [];
    recorder.ondataavailable = event => {
      if (event.data?.size) chunks.push(event.data);
    };
    const stopped = new Promise((resolve, reject) => {
      recorder.onstop = resolve;
      recorder.onerror = event => reject(event.error || new Error("Falha ao gravar o boomerang."));
    });

    recorder.start();
    for (let i = 0; i < order.length; i += 1) {
      const started = performance.now();
      outCtx.drawImage(frames[order[i]], 0, 0);
      onProgress?.({ phase: "encode", value: (i + 1) / order.length });
      await sleep(interval - (performance.now() - started));
    }
    await sleep(interval); // segura o último quadro para o encoder fechar o vídeo
    recorder.stop();
    await stopped;
    for (const track of stream.getTracks()) track.stop();

    const baseType = String(recorder.mimeType || mimeType).split(";")[0] || "video/mp4";
    const blob = new Blob(chunks, { type: baseType });
    if (!blob.size) throw new Error("O boomerang saiu vazio. Tente de novo.");
    return { blob, durationMs: Math.round(order.length * interval), width, height };
  } finally {
    for (const frame of frames) frame.close?.();
  }
}
