import * as THREE from "three";

/*
  Texturas dos efeitos feitas a partir do rosto do aniversariante.
  Qualquer imagem serve (PNG com fundo transparente fica melhor): ela é recortada e estilizada aqui.
*/

export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => (image.naturalWidth ? resolve(image) : reject(new Error("imagem vazia")));
    image.onerror = () => reject(new Error(`não carregou: ${src}`));
    image.src = src;
  });
}

export async function loadFirstImage(sources) {
  let lastError = null;
  for (const src of sources) {
    try { return await loadImage(src); } catch (error) { lastError = error; }
  }
  throw lastError || new Error("Nenhuma imagem do aniversariante encontrada.");
}

function canvasTexture(canvas) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function drawCover(ctx, image, x, y, w, h) {
  const scale = Math.max(w / image.width, h / image.height);
  const dw = image.width * scale;
  const dh = image.height * scale;
  ctx.drawImage(image, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

/** Adesivo redondo. border: borda branca/dourada; soft: borda esfumada (efeito "tatuagem"). */
export function circleSticker(image, { border = "#ffffff", soft = false, size = 256 } = {}) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const c = size / 2;
  const pad = size * 0.06;
  ctx.save();
  if (!soft && border) {
    ctx.shadowColor = "rgba(0,0,0,.35)";
    ctx.shadowBlur = size * 0.04;
    ctx.fillStyle = border;
    ctx.beginPath(); ctx.arc(c, c, c - pad, 0, Math.PI * 2); ctx.fill();
    ctx.restore(); ctx.save();
  }
  const inner = soft ? c - pad : c - pad - size * 0.045;
  ctx.beginPath(); ctx.arc(c, c, inner, 0, Math.PI * 2); ctx.clip();
  drawCover(ctx, image, c - inner, c - inner, inner * 2, inner * 2);
  ctx.restore();
  if (soft) {
    // bordas esfumadas: parece impresso na pele
    ctx.globalCompositeOperation = "destination-in";
    const g = ctx.createRadialGradient(c, c, inner * 0.55, c, c, inner);
    g.addColorStop(0, "rgba(0,0,0,1)"); g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
  }
  return canvasTexture(canvas);
}

/** Rosto grande com bordas esfumadas, para "vestir" o rosto de quem está na câmera. */
export function featherFace(image, size = 512) {
  const canvas = document.createElement("canvas");
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext("2d");
  drawCover(ctx, image, 0, 0, size, size);
  ctx.globalCompositeOperation = "destination-in";
  ctx.save();
  ctx.translate(size / 2, size / 2); ctx.scale(0.86, 1);
  const g = ctx.createRadialGradient(0, 0, size * 0.22, 0, 0, size * 0.5);
  g.addColorStop(0, "rgba(0,0,0,1)"); g.addColorStop(0.7, "rgba(0,0,0,.9)"); g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g; ctx.fillRect(-size, -size, size * 2, size * 2);
  ctx.restore();
  return canvasTexture(canvas);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

/** Janelinha de vídeo-chamada (canto da tela). */
export function callWindow(image, label = "") {
  const w = 384; const h = 512;
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,.45)"; ctx.shadowBlur = 24;
  roundRect(ctx, 14, 14, w - 28, h - 28, 34);
  ctx.fillStyle = "#f5efdf"; ctx.fill();
  ctx.restore();
  ctx.save();
  roundRect(ctx, 22, 22, w - 44, h - 44, 28); ctx.clip();
  drawCover(ctx, image, 22, 22, w - 44, h - 44);
  if (label) {
    const g = ctx.createLinearGradient(0, h - 130, 0, h);
    g.addColorStop(0, "rgba(7,26,51,0)"); g.addColorStop(1, "rgba(7,26,51,.85)");
    ctx.fillStyle = g; ctx.fillRect(0, h - 130, w, 130);
    ctx.fillStyle = "#f5efdf"; ctx.font = "700 34px system-ui, sans-serif"; ctx.textAlign = "center";
    ctx.fillText(label, w / 2, h - 46);
  }
  ctx.restore();
  return canvasTexture(canvas);
}

/** Barra de botões de uma chamada de vídeo (estética de chamada, só enfeite). */
export function callBar() {
  const w = 1024; const h = 230;
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d");
  roundRect(ctx, 6, 40, w - 12, h - 40, 52);
  ctx.fillStyle = "rgba(7,26,51,.72)"; ctx.fill();
  ctx.fillStyle = "rgba(245,239,223,.5)"; roundRect(ctx, w / 2 - 36, 52, 72, 8, 4); ctx.fill();
  const items = [["★", "efeitos", "rgba(245,239,223,.18)"], ["•", "mudo", "rgba(245,239,223,.18)"], ["◉", "virar", "rgba(245,239,223,.18)"], ["✕", "encerrar", "#d8463c"]];
  items.forEach(([glyph, text, color], i) => {
    const x = 128 + i * 256;
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, 128, 48, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#f5efdf"; ctx.font = "700 44px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(glyph, x, 130);
    ctx.font = "500 26px system-ui, sans-serif"; ctx.textBaseline = "alphabetic";
    ctx.fillText(text, x, 206);
  });
  return canvasTexture(canvas);
}
