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
 * Controles da chamada (modelo do FaceTime): três botões redondos no rodapé, sem painel —
 * virar câmera (branco), encerrar (vermelho) e silenciar (branco). Imagem do tamanho exato do quadro,
 * transparente fora dos botões. Desenhada em unidades de uma tela de 415 px de largura (u = W / 415).
 */
export function callOverlay(aspect) {
  const H = 1280, W = Math.round(H * aspect), u = W / 415;
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  const d = 72 * u, cy = H - 87 * u, cx = [W / 2 - 98 * u, W / 2, W / 2 + 98 * u];

  const disc = (x, color) => {
    ctx.save(); ctx.shadowColor = "rgba(0,0,0,.25)"; ctx.shadowBlur = 14 * u; ctx.shadowOffsetY = 3 * u;
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, cy, d / 2, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  };
  const line = (color, w) => { ctx.strokeStyle = color; ctx.lineWidth = w * u; ctx.lineCap = "round"; ctx.lineJoin = "round"; };
  const dark = "#303034";

  // 1) virar câmera: câmera fotográfica com duas setas girando
  disc(cx[0], "rgba(255,255,255,.96)"); line(dark, 2.6);
  const x0 = cx[0];
  ctx.beginPath();
  ctx.moveTo(x0 - 18 * u, cy - 9 * u); ctx.lineTo(x0 - 9 * u, cy - 9 * u); ctx.lineTo(x0 - 6.5 * u, cy - 14 * u);
  ctx.lineTo(x0 + 6.5 * u, cy - 14 * u); ctx.lineTo(x0 + 9 * u, cy - 9 * u); ctx.lineTo(x0 + 18 * u, cy - 9 * u);
  ctx.arcTo(x0 + 21 * u, cy - 9 * u, x0 + 21 * u, cy - 6 * u, 3 * u); ctx.lineTo(x0 + 21 * u, cy + 12 * u);
  ctx.arcTo(x0 + 21 * u, cy + 15 * u, x0 + 18 * u, cy + 15 * u, 3 * u); ctx.lineTo(x0 - 18 * u, cy + 15 * u);
  ctx.arcTo(x0 - 21 * u, cy + 15 * u, x0 - 21 * u, cy + 12 * u, 3 * u); ctx.lineTo(x0 - 21 * u, cy - 6 * u);
  ctx.arcTo(x0 - 21 * u, cy - 9 * u, x0 - 18 * u, cy - 9 * u, 3 * u); ctx.closePath(); ctx.stroke();
  line(dark, 2.2);
  ctx.beginPath(); ctx.arc(x0, cy + 3 * u, 7.5 * u, Math.PI * 1.05, Math.PI * 1.85); ctx.stroke();
  ctx.beginPath(); ctx.arc(x0, cy + 3 * u, 7.5 * u, Math.PI * 0.05, Math.PI * 0.85); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x0 + 7.3 * u, cy - 3.5 * u); ctx.lineTo(x0 + 7.3 * u, cy - 0.5 * u); ctx.lineTo(x0 + 4.5 * u, cy - 0.5 * u); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x0 - 7.3 * u, cy + 9.5 * u); ctx.lineTo(x0 - 7.3 * u, cy + 6.5 * u); ctx.lineTo(x0 - 4.5 * u, cy + 6.5 * u); ctx.stroke();

  // 2) encerrar: círculo vermelho com o fone desligando (ícone "call end" do Material Design, Apache-2.0)
  disc(cx[1], "#ee3d33");
  ctx.save();
  const k = 1.55 * u;
  ctx.translate(cx[1] - 12 * k, cy - 12 * k);
  ctx.scale(k, k);
  ctx.fillStyle = "#fff";
  ctx.fill(new Path2D("M12 9c-1.6 0-3.15.25-4.6.72v3.1c0 .39-.23.74-.56.9-.98.49-1.87 1.12-2.66 1.85-.18.18-.43.28-.7.28-.28 0-.53-.11-.71-.29L.29 13.08a.956.956 0 0 1-.29-.7c0-.28.11-.53.29-.71C3.34 8.78 7.46 7 12 7s8.66 1.78 11.71 4.67c.18.18.29.43.29.71 0 .28-.11.53-.29.71l-2.48 2.48c-.18.18-.43.29-.71.29-.27 0-.52-.11-.7-.28a11.27 11.27 0 0 0-2.67-1.85.996.996 0 0 1-.56-.9v-3.1C15.15 9.25 13.6 9 12 9z"));
  ctx.restore();

  // 3) silenciar: microfone riscado
  disc(cx[2], "rgba(255,255,255,.96)"); line(dark, 2.6);
  const mx = cx[2];
  roundRect(ctx, mx - 5.5 * u, cy - 17 * u, 11 * u, 20 * u, 5.5 * u); ctx.stroke();
  ctx.beginPath(); ctx.arc(mx, cy - 3 * u, 11.5 * u, 0.1 * Math.PI, 0.9 * Math.PI); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(mx, cy + 8.5 * u); ctx.lineTo(mx, cy + 14 * u); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(mx - 15 * u, cy - 18 * u); ctx.lineTo(mx + 15 * u, cy + 16 * u); ctx.stroke();
  return canvasTexture(canvas);
}

/**
 * Medidas da chamada (unidades da cena: altura = 1, largura = aspecto), tiradas do modelo:
 * janelinha pequena no canto de cima à esquerda, com cantos bem arredondados.
 */
export function callMetrics(aspect) {
  const pipW = aspect * 0.255;
  const pipH = 0.249;
  const pipX = aspect * 0.024;
  const pipY = 1 - 0.078 - pipH;
  return { pipW, pipH, pipX, pipY };
}

/** Contorno arredondado da janelinha com a câmera de quem está gravando. */
export function pipFrame(aspect, radius, size = 512) {
  const w = size; const h = Math.round(size / aspect);
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d");
  stroke(ctx, "rgba(255,255,255,.22)", 2);
  roundRect(ctx, 2, 2, w - 4, h - 4, radius * h);
  ctx.stroke();
  return canvasTexture(canvas);
}
