import { getTheme } from "./layouts.js";

/*
  Desenha uma colagem em um canvas 2D. A mesma função serve para a prévia (escala pequena, com os
  quadros vazios) e para o arquivo final (escala 1, só com as fotos).
  photos: array do tamanho dos slots; cada item é uma imagem (ImageBitmap/HTMLImageElement) ou null.
*/

function roundedPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawCover(ctx, image, x, y, w, h) {
  const iw = image.width || image.naturalWidth;
  const ih = image.height || image.naturalHeight;
  const scale = Math.max(w / iw, h / ih);
  const sw = w / scale, sh = h / scale;
  ctx.drawImage(image, (iw - sw) / 2, (ih - sh) / 2, sw, sh, x, y, w, h);
}

function star(ctx, cx, cy, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const rad = i % 2 ? r * 0.42 : r;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    ctx.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
  }
  ctx.closePath();
  ctx.fill();
}

export function drawCollage(ctx, layout, themeId, photos, { scale = 1, showEmpty = false, activeIndex = -1 } = {}) {
  const theme = getTheme(themeId);
  ctx.save();
  ctx.scale(scale, scale);
  ctx.fillStyle = layout.film ? "#0a0a0c" : theme.bg;
  ctx.fillRect(0, 0, layout.w, layout.h);

  if (layout.film) {
    // furinhos de filme em cima e embaixo
    ctx.fillStyle = "#f5efdf";
    const holeW = 34, holeH = 26, step = 60;
    for (const y of [34, layout.h - 34 - holeH]) {
      for (let x = 24; x < layout.w - holeW; x += step) {
        roundedPath(ctx, x, y, holeW, holeH, 7);
        ctx.fill();
      }
    }
  }

  layout.slots.forEach((slot, index) => {
    const image = photos[index];
    if (image) {
      ctx.save();
      roundedPath(ctx, slot.x, slot.y, slot.w, slot.h, layout.radius);
      ctx.clip();
      drawCover(ctx, image, slot.x, slot.y, slot.w, slot.h);
      ctx.restore();
      if (!layout.film) {
        ctx.lineWidth = 4;
        ctx.strokeStyle = theme.edge;
        roundedPath(ctx, slot.x, slot.y, slot.w, slot.h, layout.radius);
        ctx.stroke();
      }
    } else if (showEmpty) {
      ctx.fillStyle = layout.film ? "rgba(245,239,223,.09)" : theme.empty;
      roundedPath(ctx, slot.x, slot.y, slot.w, slot.h, layout.radius);
      ctx.fill();
      ctx.setLineDash([18, 14]);
      ctx.lineWidth = index === activeIndex ? 6 : 4;
      ctx.strokeStyle = layout.film ? "#d8b36a" : theme.edge;
      ctx.globalAlpha = index === activeIndex ? 1 : 0.7;
      roundedPath(ctx, slot.x + 2, slot.y + 2, slot.w - 4, slot.h - 4, layout.radius);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
      // "+" no centro
      const cx = slot.x + slot.w / 2, cy = slot.y + slot.h / 2, arm = Math.min(slot.w, slot.h) * 0.11;
      ctx.lineCap = "round";
      ctx.lineWidth = Math.max(6, arm * 0.35);
      ctx.strokeStyle = layout.film ? "#f5efdf" : theme.ink;
      ctx.beginPath();
      ctx.moveTo(cx - arm, cy); ctx.lineTo(cx + arm, cy);
      ctx.moveTo(cx, cy - arm); ctx.lineTo(cx, cy + arm);
      ctx.stroke();
    }
  });

  if (layout.footer) {
    // assinatura discreta da tira de cabine: três estrelas
    ctx.fillStyle = theme.edge;
    const cx = layout.w / 2, cy = layout.h - 95;
    star(ctx, cx - 70, cy, 20);
    star(ctx, cx, cy, 30);
    star(ctx, cx + 70, cy, 20);
  }
  ctx.restore();
}

/** Posição de um toque (em px do elemento) -> índice do quadro, ou -1. */
export function hitSlot(layout, x, y, displayWidth) {
  const k = layout.w / displayWidth;
  const px = x * k, py = y * k;
  return layout.slots.findIndex(s => px >= s.x && px <= s.x + s.w && py >= s.y && py <= s.y + s.h);
}

export function collageToBlob(layout, themeId, photos) {
  const canvas = document.createElement("canvas");
  canvas.width = layout.w;
  canvas.height = layout.h;
  drawCollage(canvas.getContext("2d"), layout, themeId, photos, { scale: 1, showEmpty: false });
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => (blob ? resolve({ blob, width: layout.w, height: layout.h }) : reject(new Error("Não foi possível montar a colagem."))), "image/jpeg", 0.92);
  });
}

export async function loadBitmap(blob) {
  if ("createImageBitmap" in window) {
    try { return await createImageBitmap(blob); } catch { /* cai para <img> */ }
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    // a imagem já foi decodificada; o objectURL pode ser liberado depois do desenho
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
}
