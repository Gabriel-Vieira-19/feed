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

function drawCover(ctx, image, x, y, w, h, focusY = 0.5) {
  const scale = Math.max(w / image.width, h / image.height);
  const dw = image.width * scale;
  const dh = image.height * scale;
  ctx.drawImage(image, x + (w - dw) / 2, y + (h - dh) * focusY, dw, dh);
}

/** Cor média das partes visíveis da imagem (ignora o transparente). */
function averageColor(image) {
  const size = 24;
  const c = document.createElement("canvas");
  c.width = size; c.height = size;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(image, 0, 0, size, size);
  const { data } = g.getImageData(0, 0, size, size);
  let r = 0, gr = 0, b = 0, n = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    r += data[i]; gr += data[i + 1]; b += data[i + 2]; n += 1;
  }
  return n ? [r / n, gr / n, b / n] : [22, 56, 95];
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

function stroke(ctx, color, width) { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = "round"; ctx.lineJoin = "round"; }

/** Fundo da chamada: o aniversariante ocupa a tela toda, como quem está do outro lado. */
export function callBackground(image, aspect = 9 / 16) {
  const h = 1280, w = Math.round(h * aspect);
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d");
  // Base na cor da própria foto: se algum canto for transparente, não aparece faixa de outra cor.
  const [r, g, b] = averageColor(image).map(Math.round);
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, `rgb(${r},${g},${b})`);
  grad.addColorStop(1, `rgb(${Math.round(r * 0.55)},${Math.round(g * 0.55)},${Math.round(b * 0.55)})`);
  ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
  // A foto sempre cobre a tela inteira (como a imagem do outro lado numa chamada), com o rosto mais para cima.
  drawCover(ctx, image, 0, 0, w, h, 0.3);
  // levíssimo escurecimento uniforme, como numa chamada de verdade
  ctx.fillStyle = "rgba(0,0,0,.12)"; ctx.fillRect(0, 0, w, h);
  return canvasTexture(canvas);
}

/** Topo da chamada: seta de voltar, nome, tempo e o botão de adicionar pessoa. */
export function callTop(name = "Pedro", time = "00:18") {
  const w = 1024; const h = 230;
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, "rgba(0,0,0,.55)"); g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  stroke(ctx, "#fff", 7);
  ctx.beginPath(); ctx.moveTo(86, 70); ctx.lineTo(56, 100); ctx.lineTo(86, 130); ctx.stroke(); // voltar
  ctx.fillStyle = "#fff"; ctx.textAlign = "left";
  ctx.font = "700 46px system-ui, -apple-system, sans-serif"; ctx.fillText(name, 128, 96);
  ctx.font = "400 30px system-ui, -apple-system, sans-serif"; ctx.globalAlpha = 0.85; ctx.fillText(time, 128, 138); ctx.globalAlpha = 1;
  // adicionar pessoa
  stroke(ctx, "#fff", 6);
  ctx.beginPath(); ctx.arc(930, 84, 20, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(900, 134); ctx.quadraticCurveTo(930, 104, 960, 134); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(982, 62); ctx.lineTo(982, 94); ctx.moveTo(966, 78); ctx.lineTo(998, 78); ctx.stroke();
  return canvasTexture(canvas);
}

/** Controles de chamada de vídeo: mais, vídeo, microfone, virar câmera e encerrar (vermelho). */
export function callControls() {
  const w = 1024; const h = 300;
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "rgba(24,28,34,.88)";
  ctx.beginPath();
  ctx.moveTo(0, h); ctx.lineTo(0, 70); ctx.quadraticCurveTo(0, 20, 50, 20); ctx.lineTo(w - 50, 20); ctx.quadraticCurveTo(w, 20, w, 70); ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.35)"; roundRect(ctx, w / 2 - 40, 34, 80, 8, 4); ctx.fill();

  const cy = 160; const xs = [112, 312, 512, 712, 912];
  const circle = (x, color) => { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, cy, 58, 0, Math.PI * 2); ctx.fill(); };
  const soft = "rgba(255,255,255,.14)";
  // 1) mais opções (três pontos na vertical)
  circle(xs[0], soft); ctx.fillStyle = "#fff";
  for (const dy of [-22, 0, 22]) { ctx.beginPath(); ctx.arc(xs[0], cy + dy, 6, 0, Math.PI * 2); ctx.fill(); }
  // 2) câmera de vídeo
  circle(xs[1], soft); stroke(ctx, "#fff", 6);
  roundRect(ctx, xs[1] - 30, cy - 18, 40, 36, 8); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(xs[1] + 14, cy - 8); ctx.lineTo(xs[1] + 32, cy - 18); ctx.lineTo(xs[1] + 32, cy + 18); ctx.lineTo(xs[1] + 14, cy + 8); ctx.stroke();
  // 3) microfone
  circle(xs[2], soft); stroke(ctx, "#fff", 6);
  roundRect(ctx, xs[2] - 11, cy - 30, 22, 38, 11); ctx.stroke();
  ctx.beginPath(); ctx.arc(xs[2], cy + 2, 21, 0.1 * Math.PI, 0.9 * Math.PI); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(xs[2], cy + 23); ctx.lineTo(xs[2], cy + 34); ctx.stroke();
  // 4) virar câmera (duas setas em ciclo)
  circle(xs[3], soft); stroke(ctx, "#fff", 6);
  ctx.beginPath(); ctx.arc(xs[3], cy, 24, Math.PI * 1.15, Math.PI * 1.95); ctx.stroke();
  ctx.beginPath(); ctx.arc(xs[3], cy, 24, Math.PI * 0.15, Math.PI * 0.95); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(xs[3] + 25, cy - 20); ctx.lineTo(xs[3] + 25, cy - 4); ctx.lineTo(xs[3] + 9, cy - 4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(xs[3] - 25, cy + 20); ctx.lineTo(xs[3] - 25, cy + 4); ctx.lineTo(xs[3] - 9, cy + 4); ctx.stroke();
  // 5) encerrar: o fone de telefone desligando (ícone "call end" do Material Design, Apache-2.0)
  circle(xs[4], "#ea4b4b");
  ctx.save();
  ctx.translate(xs[4] - 30, cy - 26);
  ctx.scale(2.5, 2.5);
  ctx.fillStyle = "#fff";
  ctx.fill(new Path2D("M12 9c-1.6 0-3.15.25-4.6.72v3.1c0 .39-.23.74-.56.9-.98.49-1.87 1.12-2.66 1.85-.18.18-.43.28-.7.28-.28 0-.53-.11-.71-.29L.29 13.08a.956.956 0 0 1-.29-.7c0-.28.11-.53.29-.71C3.34 8.78 7.46 7 12 7s8.66 1.78 11.71 4.67c.18.18.29.43.29.71 0 .28-.11.53-.29.71l-2.48 2.48c-.18.18-.43.29-.71.29-.27 0-.52-.11-.7-.28a11.27 11.27 0 0 0-2.67-1.85.996.996 0 0 1-.56-.9v-3.1C15.15 9.25 13.6 9 12 9z"));
  ctx.restore();
  return canvasTexture(canvas);
}

/**
 * Tela inteira da chamada em UMA só imagem, do tamanho exato do quadro (sem frestas nas bordas):
 * degradês, barra de cima (voltar, nome, tempo, adicionar pessoa) e barra de baixo com os controles.
 */
export function callOverlay(aspect, name = "Pedro", time = "00:18") {
  const H = 1280, W = Math.round(H * aspect), k = W / 1024;
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  const top = callTop(name, time), bar = callControls();
  // o degradê do topo começa na borda de cima (y = 0), sem sobrar faixa
  const g = ctx.createLinearGradient(0, 0, 0, 260 * k);
  g.addColorStop(0, "rgba(0,0,0,.3)"); g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, 260 * k);
  ctx.drawImage(top.image, 0, 0, W, 230 * k);
  ctx.drawImage(bar.image, 0, H - 300 * k, W, 300 * k);
  top.dispose(); bar.dispose();
  return canvasTexture(canvas);
}

/** Medidas da chamada (unidades da cena: altura = 1, largura = aspecto). */
export function callMetrics(aspect) {
  const barH = aspect * (300 / 1024);
  const pipW = aspect * 0.3;
  const pipH = pipW / aspect;
  const pipX = aspect - pipW - aspect * 0.04;
  const pipY = barH + 0.025;
  return { barH, pipW, pipH, pipX, pipY };
}

/** Contorno arredondado da janelinha com a câmera de quem está gravando. */
export function pipFrame(aspect, radius, size = 512) {
  const w = size; const h = Math.round(size / aspect);
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d");
  stroke(ctx, "rgba(255,255,255,.95)", 7);
  roundRect(ctx, 4, 4, w - 8, h - 8, radius * h);
  ctx.stroke();
  return canvasTexture(canvas);
}
