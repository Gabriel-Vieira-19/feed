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
  return canvasTexture(canvas);
}

/**
 * Painel de controles da chamada, igual ao do WhatsApp: vídeo, microfone, mais opções e o botão
 * vermelho de encerrar. Tudo numa imagem do tamanho exato do quadro (transparente fora do painel).
 * Desenhado em unidades de uma tela de 360 px de largura (u = W / 360), ancorado embaixo.
 */
export function callOverlay(aspect) {
  const H = 1280, W = Math.round(H * aspect), u = W / 360;
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  const ph = 112 * u, top = H - ph;

  // painel cinza-escuro com as pontas de cima arredondadas, indo até a borda de baixo
  ctx.fillStyle = "rgba(31,32,35,.96)";
  ctx.beginPath();
  const r = 20 * u;
  ctx.moveTo(0, H); ctx.lineTo(0, top + r); ctx.arcTo(0, top, r, top, r);
  ctx.lineTo(W - r, top); ctx.arcTo(W, top, W, top + r, r); ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  // alça do painel
  ctx.fillStyle = "rgba(255,255,255,.3)"; roundRect(ctx, W / 2 - 14 * u, top + 7 * u, 28 * u, 3 * u, 1.5 * u); ctx.fill();

  const d = 46 * u, pillW = 74 * u, gap = 14 * u, cy = top + 62 * u;
  const total = 3 * d + pillW + 3 * gap;
  let x = (W - total) / 2;
  const centers = [];
  for (let i = 0; i < 3; i++) { centers.push(x + d / 2); x += d + gap; }
  const pillX = x;

  const disc = (cx) => { ctx.fillStyle = "rgb(52,54,58)"; ctx.beginPath(); ctx.arc(cx, cy, d / 2, 0, Math.PI * 2); ctx.fill(); };
  const line = (w) => { ctx.strokeStyle = "#fff"; ctx.lineWidth = w * u; ctx.lineCap = "round"; ctx.lineJoin = "round"; };

  // 1) câmera de vídeo
  disc(centers[0]); line(1.9);
  const vx = centers[0];
  roundRect(ctx, vx - 11 * u, cy - 7 * u, 14 * u, 14 * u, 3 * u); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(vx + 3 * u, cy - 2.5 * u); ctx.lineTo(vx + 10 * u, cy - 6 * u); ctx.lineTo(vx + 10 * u, cy + 6 * u); ctx.lineTo(vx + 3 * u, cy + 2.5 * u); ctx.stroke();
  // 2) microfone
  disc(centers[1]); line(1.9);
  const mx = centers[1];
  roundRect(ctx, mx - 3.8 * u, cy - 11 * u, 7.6 * u, 14 * u, 3.8 * u); ctx.stroke();
  ctx.beginPath(); ctx.arc(mx, cy - 1 * u, 8.5 * u, 0.12 * Math.PI, 0.88 * Math.PI); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(mx, cy + 7.5 * u); ctx.lineTo(mx, cy + 11.5 * u); ctx.stroke();
  // 3) mais opções (três pontos na horizontal)
  disc(centers[2]); ctx.fillStyle = "#fff";
  for (const dx of [-8, 0, 8]) { ctx.beginPath(); ctx.arc(centers[2] + dx * u, cy, 2 * u, 0, Math.PI * 2); ctx.fill(); }
  // 4) encerrar: pílula vermelha com o fone desligando (ícone "call end" do Material Design, Apache-2.0)
  ctx.fillStyle = "#e0372f"; roundRect(ctx, pillX, cy - d / 2, pillW, d, d / 2); ctx.fill();
  ctx.save();
  const s = 0.95 * u;
  ctx.translate(pillX + pillW / 2 - 12 * s, cy - 12 * s);
  ctx.scale(s, s);
  ctx.fillStyle = "#fff";
  ctx.fill(new Path2D("M12 9c-1.6 0-3.15.25-4.6.72v3.1c0 .39-.23.74-.56.9-.98.49-1.87 1.12-2.66 1.85-.18.18-.43.28-.7.28-.28 0-.53-.11-.71-.29L.29 13.08a.956.956 0 0 1-.29-.7c0-.28.11-.53.29-.71C3.34 8.78 7.46 7 12 7s8.66 1.78 11.71 4.67c.18.18.29.43.29.71 0 .28-.11.53-.29.71l-2.48 2.48c-.18.18-.43.29-.71.29-.27 0-.52-.11-.7-.28a11.27 11.27 0 0 0-2.67-1.85.996.996 0 0 1-.56-.9v-3.1C15.15 9.25 13.6 9 12 9z"));
  ctx.restore();
  return canvasTexture(canvas);
}

/**
 * Medidas da chamada (unidades da cena: altura = 1, largura = aspecto), tiradas do modelo:
 * janelinha no canto de cima à direita (29% da largura, mesma proporção da tela).
 */
export function callMetrics(aspect) {
  const pipW = aspect * 0.292;
  const pipH = 0.294;
  const pipX = aspect * 0.606;
  const pipY = 1 - 0.019 - pipH;
  return { pipW, pipH, pipX, pipY };
}

/** Contorno arredondado da janelinha com a câmera de quem está gravando. */
export function pipFrame(aspect, radius, size = 512) {
  const w = size; const h = Math.round(size / aspect);
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d");
  stroke(ctx, "rgba(255,255,255,.3)", 3);
  roundRect(ctx, 2, 2, w - 4, h - 4, radius * h);
  ctx.stroke();
  return canvasTexture(canvas);
}
