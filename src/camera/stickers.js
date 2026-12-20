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

/**
 * Recorte sem fundo: a pessoa inteira (PNG com transparência) encaixada num quadrado, sem moldura nem círculo.
 * shadow: sombra suave que destaca o recorte (confete).
 */
export function cutoutSticker(image, { size = 384, shadow = false, radius = 0 } = {}) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const room = size * (shadow ? 0.88 : 0.96);
  const scale = Math.min(room / image.width, room / image.height);
  const w = image.width * scale; const h = image.height * scale;
  if (shadow) { ctx.shadowColor = "rgba(0,0,0,.4)"; ctx.shadowBlur = size * 0.04; ctx.shadowOffsetY = size * 0.015; }
  ctx.imageSmoothingQuality = "high";
  // radius (0..0.5 do menor lado): cantos da imagem arredondados.
  if (radius > 0) { roundRect(ctx, (size - w) / 2, (size - h) / 2, w, h, Math.min(w, h) * radius); ctx.clip(); }
  ctx.drawImage(image, (size - w) / 2, (size - h) / 2, w, h);
  return canvasTexture(canvas);
}

/**
 * Gêmeo com recorte: o rosto sem fundo, no tamanho do rosto de quem está na câmera (proporção 1 : 1,18, a mesma do sprite).
 * O "centro" do rosto fica um pouco abaixo do meio da imagem (por causa do cabelo), então ela desce um pouco.
 */
export function cutoutTwin(image, { size = 512 } = {}) {
  const canvas = document.createElement("canvas");
  canvas.width = size; canvas.height = Math.round(size * 1.18);
  const ctx = canvas.getContext("2d");
  const w = size * 0.74; const h = w * image.height / image.width;
  const top = canvas.height / 2 - h * 0.55;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, (size - w) / 2, Math.max(0, top), w, h);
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

/**
 * Desfoque barato que funciona em qualquer navegador (ctx.filter não existe no Safari):
 * desenha a imagem minúscula e amplia em duas etapas, suavizando.
 */
function softFill(ctx, image, w, h) {
  const step = (cw, ch, source, focusY) => {
    const c = document.createElement("canvas");
    c.width = cw; c.height = ch;
    const g = c.getContext("2d");
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
    if (focusY === undefined) g.drawImage(source, 0, 0, cw, ch);
    else drawCover(g, source, 0, 0, cw, ch, focusY);
    return c;
  };
  const tiny = step(16, Math.max(2, Math.round(16 * h / w)), image, 0.4);
  const mid = step(96, Math.max(2, Math.round(96 * h / w)), tiny);
  ctx.save();
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
  ctx.drawImage(mid, 0, 0, w, h);
  ctx.restore();
}

/**
 * Fundo da chamada: a imagem do aniversariante na tela toda, como quem está do outro lado da linha.
 * Foto em pé (ou quase): preenche a tela. Imagem quadrada/redonda (como o avatar): aparece INTEIRA, sem zoom,
 * sobre um fundo suave feito da própria imagem — nunca uma faixa de outra cor.
 */
export function callBackground(image, aspect = 9 / 16) {
  const h = 1280, w = Math.round(h * aspect);
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d");

  const [r, g, b] = averageColor(image).map(Math.round);
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, `rgb(${r},${g},${b})`);
  grad.addColorStop(1, `rgb(${Math.round(r * 0.5)},${Math.round(g * 0.5)},${Math.round(b * 0.5)})`);
  ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);

  const imageAspect = image.width / image.height;
  const keeps = Math.min(aspect / imageAspect, imageAspect / aspect); // quanto da imagem sobra no "cover"
  if (keeps >= 0.7) {
    drawCover(ctx, image, 0, 0, w, h, 0.3);
  } else {
    softFill(ctx, image, w, h);
    ctx.fillStyle = "rgba(0,0,0,.18)"; ctx.fillRect(0, 0, w, h);
    const scale = Math.min(w / image.width, h / image.height);
    const dw = image.width * scale, dh = image.height * scale;
    const top = Math.max(0, Math.min(h - dh, h * 0.42 - dh / 2));
    ctx.drawImage(image, (w - dw) / 2, top, dw, dh);
  }
  return canvasTexture(canvas);
}

/**
 * Menu da chamada, como o do WhatsApp: folha escura no rodapé, com a alça em cima e os botões
 * vídeo, microfone, mais opções e o encerrar vermelho. Imagem do tamanho exato do quadro (transparente
 * fora do menu), desenhada em unidades de uma tela de 360 px de largura (u = W / 360), ancorada embaixo.
 */
export function callOverlay(aspect) {
  const H = 1280, W = Math.round(H * aspect), u = Math.min(W / 360, H / 640); // em quadro deitado o menu segue o tamanho de uma tela em pé
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  const sheetH = 112 * u, top = H - sheetH, r = 22 * u;

  ctx.fillStyle = "rgba(24,26,29,.97)";
  ctx.beginPath();
  ctx.moveTo(0, H); ctx.lineTo(0, top + r); ctx.arcTo(0, top, r, top, r);
  ctx.lineTo(W - r, top); ctx.arcTo(W, top, W, top + r, r); ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.28)"; roundRect(ctx, W / 2 - 18 * u, top + 8 * u, 36 * u, 4 * u, 2 * u); ctx.fill();

  const d = 48 * u, pillW = 82 * u, gap = 16 * u, cy = top + 62 * u;
  const total = 3 * d + pillW + 3 * gap;
  let x = (W - total) / 2;
  const cx = [];
  for (let i = 0; i < 3; i += 1) { cx.push(x + d / 2); x += d + gap; }
  const pillX = x;

  const disc = c => { ctx.fillStyle = "rgb(46,48,52)"; ctx.beginPath(); ctx.arc(c, cy, d / 2, 0, Math.PI * 2); ctx.fill(); };
  const line = w => { ctx.strokeStyle = "#fff"; ctx.lineWidth = w * u; ctx.lineCap = "round"; ctx.lineJoin = "round"; };

  // 1) vídeo
  disc(cx[0]); line(2);
  roundRect(ctx, cx[0] - 12 * u, cy - 7.5 * u, 15 * u, 15 * u, 3.5 * u); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx[0] + 3.5 * u, cy - 2.5 * u); ctx.lineTo(cx[0] + 11 * u, cy - 6.5 * u); ctx.lineTo(cx[0] + 11 * u, cy + 6.5 * u); ctx.lineTo(cx[0] + 3.5 * u, cy + 2.5 * u); ctx.stroke();
  // 2) microfone
  disc(cx[1]); line(2);
  roundRect(ctx, cx[1] - 4 * u, cy - 11.5 * u, 8 * u, 15 * u, 4 * u); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx[1], cy - 1 * u, 9 * u, 0.12 * Math.PI, 0.88 * Math.PI); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx[1], cy + 8 * u); ctx.lineTo(cx[1], cy + 12 * u); ctx.stroke();
  // 3) mais opções
  disc(cx[2]); ctx.fillStyle = "#fff";
  for (const dx of [-8.5, 0, 8.5]) { ctx.beginPath(); ctx.arc(cx[2] + dx * u, cy, 2.1 * u, 0, Math.PI * 2); ctx.fill(); }
  // 4) encerrar: pílula vermelha com o fone desligando (ícone "call end" do Material Design, Apache-2.0)
  ctx.fillStyle = "#e0372f"; roundRect(ctx, pillX, cy - d / 2, pillW, d, d / 2); ctx.fill();
  ctx.save();
  const k = 1.05 * u;
  ctx.translate(pillX + pillW / 2 - 12 * k, cy - 12 * k);
  ctx.scale(k, k);
  ctx.fillStyle = "#fff";
  ctx.fill(new Path2D("M12 9c-1.6 0-3.15.25-4.6.72v3.1c0 .39-.23.74-.56.9-.98.49-1.87 1.12-2.66 1.85-.18.18-.43.28-.7.28-.28 0-.53-.11-.71-.29L.29 13.08a.956.956 0 0 1-.29-.7c0-.28.11-.53.29-.71C3.34 8.78 7.46 7 12 7s8.66 1.78 11.71 4.67c.18.18.29.43.29.71 0 .28-.11.53-.29.71l-2.48 2.48c-.18.18-.43.29-.71.29-.27 0-.52-.11-.7-.28a11.27 11.27 0 0 0-2.67-1.85.996.996 0 0 1-.56-.9v-3.1C15.15 9.25 13.6 9 12 9z"));
  ctx.restore();
  return canvasTexture(canvas);
}

/**
 * Medidas da chamada (unidades da cena: altura = 1, largura = aspecto). A janelinha da câmera fica no canto de
 * cima à esquerda, como no modelo: 25% da largura e a mesma proporção da tela (a imagem não estica).
 */
export function callMetrics(aspect) {
  const margin = aspect * 0.035;
  const pipW = aspect * 0.255;
  const pipH = 0.255;
  return { pipW, pipH, pipX: margin, pipY: 1 - margin - pipH };
}

/** Folga em volta da janelinha (fração da altura dela) reservada para a sombra: a imagem é maior que a janelinha. */
export const PIP_PAD = 0.05;

/** Contorno fino e sombra suave da janelinha com a câmera de quem está gravando (o vídeo aparece dentro dela). */
export function pipFrame(aspect, radius, size = 512) {
  const f = 1 + 2 * PIP_PAD;
  const w = size; const h = Math.round(size / aspect);
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d");
  const iw = w / f, ih = h / f, x = (w - iw) / 2, y = (h - ih) / 2, r = radius * ih;
  // sombra: preenche o retângulo com sombra e depois apaga o miolo, sobrando só o brilho escuro em volta
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,.4)"; ctx.shadowBlur = ih * 0.045; ctx.shadowOffsetY = ih * 0.008;
  ctx.fillStyle = "#000"; roundRect(ctx, x, y, iw, ih, r); ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.globalCompositeOperation = "destination-out";
  ctx.fillStyle = "#000"; roundRect(ctx, x, y, iw, ih, r); ctx.fill();
  ctx.restore();
  stroke(ctx, "rgba(255,255,255,.32)", Math.max(2, ih * 0.006));
  roundRect(ctx, x + 1, y + 1, iw - 2, ih - 2, r); ctx.stroke();
  return canvasTexture(canvas);
}
