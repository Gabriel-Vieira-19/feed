/*
  Tipos de colagem. Para criar um novo, adicione um item em `layouts`.
  Cada layout tem tamanho final (w x h em pixels) e a lista de quadros (slots) onde entram as fotos.
  Os quadros são calculados por helpers para manter margem e espaçamento iguais.
*/

export const themes = [
  { id: "noite", label: "Noite", bg: "#071a33", edge: "#d8b36a", ink: "#f5efdf", empty: "rgba(245,239,223,.09)" },
  { id: "ouro", label: "Ouro", bg: "#d8b36a", edge: "#071a33", ink: "#071a33", empty: "rgba(7,26,51,.12)" },
  { id: "creme", label: "Creme", bg: "#f5efdf", edge: "#b8924a", ink: "#071a33", empty: "rgba(7,26,51,.08)" },
  { id: "preto", label: "Preto", bg: "#0a0a0c", edge: "#f5efdf", ink: "#f5efdf", empty: "rgba(245,239,223,.09)" },
];

const W = 1080;

/** Grade de colunas x linhas dentro de uma área, com margem (pad) e espaço entre quadros (gap). */
function grid({ w, h, cols, rows, pad, gap, top = pad, bottom = pad }) {
  const cw = (w - pad * 2 - gap * (cols - 1)) / cols;
  const ch = (h - top - bottom - gap * (rows - 1)) / rows;
  const slots = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) slots.push({ x: pad + c * (cw + gap), y: top + r * (ch + gap), w: cw, h: ch });
  }
  return slots;
}

export const layouts = [
  {
    id: "duplo", label: "Duplo", hint: "2 fotos", w: W, h: 1350, radius: 34,
    slots: grid({ w: W, h: 1350, cols: 1, rows: 2, pad: 48, gap: 36 }),
  },
  {
    id: "tira", label: "Tira de cabine", hint: "4 fotos", w: 660, h: 1980, radius: 18, footer: true,
    slots: grid({ w: 660, h: 1980, cols: 1, rows: 4, pad: 44, gap: 28, bottom: 190 }),
  },
  {
    id: "quadrado", label: "Quadrado", hint: "4 fotos", w: W, h: 1350, radius: 30,
    slots: grid({ w: W, h: 1350, cols: 2, rows: 2, pad: 44, gap: 32 }),
  },
  {
    id: "trio", label: "Trio", hint: "3 fotos", w: W, h: 1350, radius: 32,
    slots: (() => {
      const pad = 44, gap = 32, topH = 760;
      const bw = (W - pad * 2 - gap) / 2;
      return [
        { x: pad, y: pad, w: W - pad * 2, h: topH },
        { x: pad, y: pad + topH + gap, w: bw, h: 1350 - pad * 2 - topH - gap },
        { x: pad + bw + gap, y: pad + topH + gap, w: bw, h: 1350 - pad * 2 - topH - gap },
      ];
    })(),
  },
  {
    id: "quinteto", label: "Quinteto", hint: "5 fotos", w: W, h: 1920, radius: 30,
    slots: (() => {
      const pad = 44, gap = 30, topH = 880;
      const bw = (W - pad * 2 - gap) / 2, bh = (1920 - pad * 2 - topH - gap * 2) / 2;
      return [
        { x: pad, y: pad, w: W - pad * 2, h: topH },
        { x: pad, y: pad + topH + gap, w: bw, h: bh },
        { x: pad + bw + gap, y: pad + topH + gap, w: bw, h: bh },
        { x: pad, y: pad + topH + gap * 2 + bh, w: bw, h: bh },
        { x: pad + bw + gap, y: pad + topH + gap * 2 + bh, w: bw, h: bh },
      ];
    })(),
  },
  {
    id: "mosaico", label: "Mosaico", hint: "6 fotos", w: W, h: 1620, radius: 26,
    slots: grid({ w: W, h: 1620, cols: 2, rows: 3, pad: 40, gap: 28 }),
  },
  {
    id: "cinema", label: "Cinema", hint: "3 fotos", w: 780, h: 1980, radius: 10, film: true,
    slots: grid({ w: 780, h: 1980, cols: 1, rows: 3, pad: 110, gap: 26, top: 44, bottom: 44 }),
  },
];

export const getLayout = id => layouts.find(item => item.id === id) || layouts[0];
export const getTheme = id => themes.find(item => item.id === id) || themes[0];
