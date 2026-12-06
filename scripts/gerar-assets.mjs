// Gera as imagens do app: rosto genérico do aniversariante, ícones dos efeitos e molduras.
// Uso: node scripts/gerar-assets.mjs     (os arquivos ficam em public/effects e public/frames)
import { mkdirSync, writeFileSync } from "node:fs";

const NAVY = "#071a33", NAVY2 = "#0b2442", GOLD = "#d8b36a", GOLD2 = "#ead39d", CREAM = "#f5efdf";
const SERIF = "Georgia, 'Times New Roman', serif";
const SANS = "'Helvetica Neue', Arial, sans-serif";
const W = 1080, H = 1920;

function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const svg = (w, h, body, defs = "") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><defs>${defs}</defs>${body}</svg>\n`;
const write = (path, text) => writeFileSync(path, text);

mkdirSync("public/effects", { recursive: true });
mkdirSync("public/frames", { recursive: true });

/* ---------- rosto genérico (raio 1, centrado em 0,0) ---------- */
const AVATAR = `
<g id="av">
  <clipPath id="avc"><circle r="1"/></clipPath>
  <g clip-path="url(#avc)">
    <circle r="1" fill="${GOLD}"/>
    <path d="M-1 1 Q-.7 .55 0 .55 Q.7 .55 1 1Z" fill="${NAVY}"/>
    <rect x="-.17" y=".3" width=".34" height=".34" rx=".1" fill="#e9b88f"/>
    <ellipse cx="0" cy="-.05" rx=".5" ry=".6" fill="#f2c9a5"/>
    <path d="M-.56 -.1 Q-.62 -.78 0 -.82 Q.62 -.78 .56 -.1 Q.5 -.5 .12 -.52 Q-.3 -.5 -.56 -.1Z" fill="#3b2415"/>
    <circle cx="-.2" cy="-.06" r=".055" fill="#2a1a10"/><circle cx=".2" cy="-.06" r=".055" fill="#2a1a10"/>
    <circle cx="-.3" cy=".12" r=".09" fill="#ee9a8a" opacity=".55"/><circle cx=".3" cy=".12" r=".09" fill="#ee9a8a" opacity=".55"/>
    <path d="M-.2 .2 Q0 .42 .2 .2" fill="none" stroke="#a24a3a" stroke-width=".05" stroke-linecap="round"/>
  </g>
</g>`;
write("public/effects/aniversariante.svg", svg(512, 512, `<use href="#av" transform="translate(256 256) scale(256)"/>`, AVATAR));

/* ---------- ícones dos efeitos ---------- */
const use = (x, y, r, extra = "") => `<use href="#av" transform="translate(${x} ${y}) scale(${r})" ${extra}/>`;
const skin = (x, y, rx, ry) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="#f2c9a5"/><circle cx="${x - rx * .36}" cy="${y - ry * .1}" r="${rx * .07}" fill="#2a1a10"/><circle cx="${x + rx * .36}" cy="${y - ry * .1}" r="${rx * .07}" fill="#2a1a10"/><path d="M${x - rx * .3} ${y + ry * .35} Q${x} ${y + ry * .6} ${x + rx * .3} ${y + ry * .35}" fill="none" stroke="#a24a3a" stroke-width="2.4" stroke-linecap="round"/>`;
const thumb = (name, body) => write(`public/effects/thumb-${name}.svg`, svg(96, 96, body, AVATAR));
thumb("tatuagem", skin(48, 50, 30, 38) + [[34, 30, 6], [60, 34, 5], [30, 52, 7], [64, 56, 6], [48, 72, 6], [48, 50, 4]].map(([x, y, r]) => use(x, y, r)).join(""));
thumb("confete", [[20, 22, 11], [70, 16, 9], [48, 46, 13], [20, 70, 9], [76, 62, 12], [50, 84, 8]].map(([x, y, r]) => use(x, y, r)).join(""));
thumb("orbita", skin(48, 52, 22, 28) + [[14, 48, 9], [28, 24, 8], [64, 22, 8], [82, 50, 9], [66, 80, 8], [30, 80, 8]].map(([x, y, r]) => use(x, y, r)).join(""));
thumb("gemeo", `<g opacity=".95">${use(40, 50, 28)}</g><g opacity=".6">${use(58, 46, 28)}</g>`);
thumb("bochechas", skin(48, 50, 32, 40) + use(28, 62, 13) + use(68, 62, 13));
thumb("chamada", `<rect x="18" y="8" width="60" height="80" rx="10" fill="${NAVY2}" stroke="${GOLD}" stroke-width="2.5"/><rect x="48" y="14" width="24" height="32" rx="6" fill="${CREAM}"/>${use(60, 30, 10)}<rect x="24" y="72" width="48" height="10" rx="5" fill="${GOLD}" opacity=".8"/>`);

/* ---------- molduras ----------
   Desenhos sóbrios, no estilo das molduras de eventos reais: linhas finas, tipografia limpa,
   nada sobreposto e centro sempre livre. Para trocar o texto, mude NOME e IDADE abaixo. */
const NOME = "PEDRO", IDADE = "18";
const MONO = "'Courier New', monospace";
const frame = (name, body, defs = "") => write(`public/frames/${name}.svg`, svg(W, H, body, defs));
const old = ["ouro", "floral", "neon", "editorial", "filme", "brilho"];

// 1. Clássica: filete fino com a plaquinha do nome sobre a linha
frame("classica", `
  <rect x="54" y="54" width="${W - 108}" height="${H - 108}" fill="none" stroke="${CREAM}" stroke-width="3"/>
  <rect x="${W / 2 - 300}" y="${H - 54 - 52}" width="600" height="104" fill="${NAVY}"/>
  <rect x="${W / 2 - 300}" y="${H - 54 - 52}" width="600" height="104" fill="none" stroke="${GOLD}" stroke-width="3"/>
  <text x="${W / 2}" y="${H - 54 - 6}" text-anchor="middle" font-family="${SANS}" font-weight="700" font-size="44" fill="${CREAM}" letter-spacing="14">${NOME} ${IDADE}</text>
  <text x="${W / 2}" y="${H - 54 + 30}" text-anchor="middle" font-family="${SANS}" font-weight="500" font-size="20" fill="${GOLD}" letter-spacing="10">FESTA DE ANIVERSÁRIO</text>`);

// 2. Monograma (casamento): borda dupla com cantos chanfrados e selo no topo
{
  const c = 36, o = 54, i = 76;
  const path = (m) => `M${m + c} ${m} H${W - m - c} A${c} ${c} 0 0 0 ${W - m} ${m + c} V${H - m - c} A${c} ${c} 0 0 0 ${W - m - c} ${H - m} H${m + c} A${c} ${c} 0 0 0 ${m} ${H - m - c} V${m + c} A${c} ${c} 0 0 0 ${m + c} ${m}Z`;
  frame("monograma", `
  <path d="${path(o)}" fill="none" stroke="${GOLD}" stroke-width="4"/>
  <path d="${path(i)}" fill="none" stroke="${GOLD2}" stroke-width="1.6"/>
  <circle cx="${W / 2}" cy="${o}" r="62" fill="${NAVY}" stroke="${GOLD}" stroke-width="3"/>
  <text x="${W / 2}" y="${o + 14}" text-anchor="middle" font-family="${SERIF}" font-style="italic" font-size="42" fill="${CREAM}">P · ${IDADE}</text>
  <text x="${W / 2}" y="${H - 178}" text-anchor="middle" font-family="${SERIF}" font-style="italic" font-size="92" fill="${CREAM}">Pedro</text>
  <text x="${W / 2}" y="${H - 126}" text-anchor="middle" font-family="${SANS}" font-weight="500" font-size="26" fill="${GOLD}" letter-spacing="16">${IDADE} ANOS</text>`);
}

// 3. Cabine: margens azuis com faixa de texto embaixo
frame("cabine", `
  <path fill-rule="evenodd" fill="${NAVY}" d="M0 0H${W}V${H}H0Z M52 52H${W - 52}V${H - 330}H52Z"/>
  <rect x="52" y="52" width="${W - 104}" height="${H - 382}" fill="none" stroke="${GOLD}" stroke-width="2"/>
  <text x="62" y="${H - 160}" font-family="${SANS}" font-weight="800" font-size="150" fill="${CREAM}" letter-spacing="-2">${NOME}</text>
  <text x="${W - 62}" y="${H - 160}" text-anchor="end" font-family="${SANS}" font-weight="800" font-size="150" fill="${GOLD}">${IDADE}</text>
  <path d="M62 ${H - 110} H${W - 62}" stroke="${CREAM}" stroke-width="2" opacity=".5"/>
  <text x="62" y="${H - 62}" font-family="${MONO}" font-size="28" fill="${CREAM}" letter-spacing="6">FESTA DE ANIVERSÁRIO</text>
  <text x="${W - 62}" y="${H - 62}" text-anchor="end" font-family="${MONO}" font-size="28" fill="${CREAM}" letter-spacing="6">Nº ${IDADE}</text>`);

// 4. Ingresso: canhoto de ingresso com picote e código de barras
{
  const bandY = H - 340, split = W - 270;
  const bars = Array.from({ length: 26 }, (_, i) => `<rect x="${i * 8}" y="0" width="${i % 3 === 0 ? 6 : 3}" height="190" fill="${NAVY}"/>`).join("");
  frame("ingresso", `
  <path fill-rule="evenodd" fill="${CREAM}" d="M0 ${bandY}H${W}V${H}H0Z M${split - 30} ${bandY}a30 30 0 0 0 60 0 M${split - 30} ${H}a30 30 0 0 1 60 0"/>
  <path d="M${split} ${bandY + 40} V${H - 40}" stroke="${NAVY}" stroke-width="4" stroke-dasharray="4 14" stroke-linecap="round"/>
  <text x="60" y="${bandY + 70}" font-family="${MONO}" font-size="30" fill="${NAVY}" letter-spacing="8">ADMIT ONE · FESTA</text>
  <text x="56" y="${bandY + 210}" font-family="${SANS}" font-weight="900" font-size="150" fill="${NAVY}" letter-spacing="-3">${NOME}</text>
  <text x="60" y="${H - 44}" font-family="${SANS}" font-weight="600" font-size="30" fill="${NAVY}" letter-spacing="10">${IDADE} ANOS · ENTRADA LIVRE</text>
  <g transform="translate(${split + 38} ${bandY + 70})">${bars}</g>
  <text x="${split + 135}" y="${H - 44}" text-anchor="middle" font-family="${MONO}" font-size="26" fill="${NAVY}" letter-spacing="4">Nº 0${IDADE}</text>`);
}

// 5. Número: tipografia grande no canto
frame("numero", `
  <rect width="${W}" height="${H}" fill="url(#g)"/>
  <text x="54" y="118" font-family="${SANS}" font-weight="800" font-size="46" fill="${CREAM}" letter-spacing="12">${NOME}</text>
  <text x="${W - 54}" y="118" text-anchor="end" font-family="${SANS}" font-weight="500" font-size="30" fill="${GOLD2}" letter-spacing="10">2026</text>
  <path d="M54 146 H${W - 54}" stroke="${CREAM}" stroke-width="2" opacity=".7"/>
  <text x="40" y="${H - 96}" font-family="${SANS}" font-weight="900" font-size="520" fill="none" stroke="${GOLD}" stroke-width="5" letter-spacing="-18">${IDADE}</text>
  <text x="${W - 54}" y="${H - 96}" text-anchor="end" font-family="${SANS}" font-weight="700" font-size="42" fill="${CREAM}" letter-spacing="12">ANOS</text>`,
  `<linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${NAVY}" stop-opacity=".6"/><stop offset=".16" stop-color="${NAVY}" stop-opacity="0"/><stop offset=".62" stop-color="${NAVY}" stop-opacity="0"/><stop offset="1" stop-color="${NAVY}" stop-opacity=".75"/></linearGradient>`);

// 6. Visor: interface de câmera
{
  const m = 62, L = 96, t = 7;
  const br = (x, y, sx, sy) => `<path transform="translate(${x} ${y}) scale(${sx} ${sy})" d="M0 ${L} V0 H${L}" fill="none" stroke="${CREAM}" stroke-width="${t}" stroke-linecap="square"/>`;
  frame("visor", `
  ${br(m, m, 1, 1)}${br(W - m, m, -1, 1)}${br(m, H - m, 1, -1)}${br(W - m, H - m, -1, -1)}
  <circle cx="${m + 14}" cy="${m + 86}" r="14" fill="#e5483c"/>
  <text x="${m + 44}" y="${m + 98}" font-family="${MONO}" font-weight="700" font-size="38" fill="${CREAM}" letter-spacing="6">REC</text>
  <text x="${W - m - 14}" y="${m + 98}" text-anchor="end" font-family="${MONO}" font-weight="700" font-size="38" fill="${CREAM}" letter-spacing="6">${NOME} ${IDADE}</text>
  <text x="${m + 14}" y="${H - m - 60}" font-family="${MONO}" font-size="30" fill="${CREAM}" letter-spacing="5">ISO 400   1/60   F2.8</text>
  <g transform="translate(${W - m - 14 - 86} ${H - m - 92})" fill="none" stroke="${CREAM}" stroke-width="4"><rect width="76" height="36" rx="6"/><rect x="80" y="11" width="6" height="14" fill="${CREAM}" stroke="none"/><rect x="7" y="7" width="48" height="22" fill="${CREAM}" stroke="none"/></g>`);
}

// 7. Arco: janela em arco sobre fundo azul
{
  const ax = 96, aw = W - 192, top = 250, bottom = H - 400, rr = aw / 2;
  const arch = (inset) => `M${ax + inset} ${bottom - inset} V${top + rr} A${rr - inset} ${rr - inset} 0 0 1 ${ax + aw - inset} ${top + rr} V${bottom - inset} Z`;
  frame("arco", `
  <path fill-rule="evenodd" fill="${NAVY}" fill-opacity=".95" d="M0 0H${W}V${H}H0Z ${arch(0)}"/>
  <path d="${arch(0)}" fill="none" stroke="${GOLD}" stroke-width="4"/>
  <path d="${arch(16)}" fill="none" stroke="${GOLD2}" stroke-width="1.5" opacity=".8"/>
  <text x="${W / 2}" y="150" text-anchor="middle" font-family="${SANS}" font-weight="600" font-size="26" fill="${GOLD}" letter-spacing="18">CELEBRANDO</text>
  <text x="${W / 2}" y="${H - 230}" text-anchor="middle" font-family="${SERIF}" font-style="italic" font-size="120" fill="${CREAM}">Pedro</text>
  <text x="${W / 2}" y="${H - 150}" text-anchor="middle" font-family="${SANS}" font-weight="500" font-size="32" fill="${GOLD2}" letter-spacing="18">${IDADE} ANOS</text>`);
}

// 8. Confete: peças achatadas nos cantos, sem encostar umas nas outras
{
  const r = rng(2026); const placed = []; let parts = "";
  const cols = [GOLD, GOLD2, CREAM, "#6f9bd1", "#f08a7e"];
  const zones = [[0, 0, 360, 520], [W - 360, 0, 360, 520], [0, H - 560, 330, 560], [W - 330, H - 560, 330, 560], [0, 520, 110, H - 1080], [W - 110, 520, 110, H - 1080]];
  for (let n = 0; n < 4000 && placed.length < 78; n++) {
    const [zx, zy, zw, zh] = zones[Math.floor(r() * zones.length)];
    const x = zx + r() * zw, y = zy + r() * zh, s = 26 + r() * 30;
    if (placed.some(([px, py, ps]) => Math.hypot(px - x, py - y) < (ps + s) * .95)) continue;
    placed.push([x, y, s]);
    const c = cols[Math.floor(r() * cols.length)], a = Math.floor(r() * 360), k = Math.floor(r() * 3);
    parts += k === 0 ? `<rect x="${x - s / 2}" y="${y - s / 5}" width="${s}" height="${s * .4}" rx="4" fill="${c}" transform="rotate(${a} ${x} ${y})"/>`
      : k === 1 ? `<circle cx="${x}" cy="${y}" r="${s / 4}" fill="${c}"/>`
      : `<path d="M${x - s / 2} ${y + s / 3} L${x} ${y - s / 2.2} L${x + s / 2} ${y + s / 3}Z" fill="${c}" transform="rotate(${a} ${x} ${y})"/>`;
  }
  frame("confete", parts);
}
import { rmSync, existsSync } from "node:fs";
for (const n of old) if (existsSync(`public/frames/${n}.svg`)) rmSync(`public/frames/${n}.svg`);
console.log("Imagens geradas.");
