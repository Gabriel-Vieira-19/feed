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

/* ---------- molduras ---------- */
const star4 = (x, y, r, fill, extra = "") => `<path d="M${x} ${y - r} Q${x + r * .12} ${y - r * .12} ${x + r} ${y} Q${x + r * .12} ${y + r * .12} ${x} ${y + r} Q${x - r * .12} ${y + r * .12} ${x - r} ${y} Q${x - r * .12} ${y - r * .12} ${x} ${y - r}Z" fill="${fill}" ${extra}/>`;
const edgeShade = (opacity = .45, color = NAVY) => `<rect width="${W}" height="${H}" fill="url(#edge)"/>`;
const edgeDefs = (color = NAVY, a = .5) => `<radialGradient id="edge" cx="50%" cy="50%" r="75%"><stop offset="62%" stop-color="${color}" stop-opacity="0"/><stop offset="100%" stop-color="${color}" stop-opacity="${a}"/></radialGradient>`;

// 1. Ouro clássico (casamento)
function corner(x, y, sx, sy) {
  return `<g transform="translate(${x} ${y}) scale(${sx} ${sy})" fill="none" stroke="${GOLD}" stroke-width="3" stroke-linecap="round">
    <path d="M0 150 Q0 0 150 0"/><path d="M26 170 Q26 26 170 26" opacity=".7"/>
    <path d="M60 60 q30 -10 40 -40 q-10 30 -40 40z" fill="${GOLD}" stroke="none" opacity=".9"/>
    <circle cx="14" cy="14" r="7" fill="${GOLD2}" stroke="none"/>
    <path d="M40 190 q0 -30 18 -48" opacity=".6"/><path d="M190 40 q-30 0 -48 18" opacity=".6"/>
  </g>`;
}
const ouro = svg(W, H, `
  ${edgeShade()}
  <rect x="40" y="40" width="${W - 80}" height="${H - 80}" rx="34" fill="none" stroke="${GOLD}" stroke-width="4"/>
  <rect x="62" y="62" width="${W - 124}" height="${H - 124}" rx="22" fill="none" stroke="${GOLD2}" stroke-width="1.6" opacity=".8"/>
  ${corner(40, 40, 1, 1)}${corner(W - 40, 40, -1, 1)}${corner(40, H - 40, 1, -1)}${corner(W - 40, H - 40, -1, -1)}
  <g transform="translate(${W / 2} 96)"><path d="M-170 0 H-40 M40 0 H170" stroke="${GOLD}" stroke-width="2"/>${star4(0, 0, 22, GOLD)}<circle cx="-30" cy="0" r="4" fill="${GOLD2}"/><circle cx="30" cy="0" r="4" fill="${GOLD2}"/></g>
  <g transform="translate(${W / 2} ${H - 150})" text-anchor="middle">
    <path d="M-330 -10 H-200 M200 -10 H330" stroke="${GOLD}" stroke-width="2"/>
    <text y="0" font-family="${SERIF}" font-style="italic" font-size="74" fill="${CREAM}" letter-spacing="3">Pedro</text>
    <text y="62" font-family="${SERIF}" font-size="34" fill="${GOLD}" letter-spacing="16">18  ANOS</text>
  </g>`, edgeDefs(NAVY, .55));
write("public/frames/ouro.svg", ouro);

// 2. Floral (botânico)
function sprig(x, y, rot, scale, seed) {
  const r = rng(seed);
  let leaves = "";
  const n = 9;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const px = t * 300, py = -Math.sin(t * 2.2) * 70;
    const side = i % 2 ? 1 : -1;
    const len = 62 - t * 22 + r() * 12;
    const fill = i % 3 === 0 ? CREAM : i % 3 === 1 ? GOLD : GOLD2;
    leaves += `<ellipse cx="${px + 22}" cy="${py + side * 26}" rx="${len / 2}" ry="${len / 4.6}" transform="rotate(${side * (38 + r() * 14)} ${px} ${py})" fill="${fill}" opacity="${.78 + r() * .2}"/>`;
    if (i % 3 === 1) leaves += `<circle cx="${px + 10}" cy="${py - side * 20}" r="${5 + r() * 4}" fill="${GOLD2}"/>`;
  }
  return `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${scale})"><path d="M0 0 Q150 -90 300 -70 Q330 -66 350 -40" fill="none" stroke="${GOLD}" stroke-width="5" stroke-linecap="round"/>${leaves}
    <g transform="translate(350 -40)"><circle r="26" fill="${CREAM}"/>${[0, 72, 144, 216, 288].map(a => `<ellipse cx="0" cy="-26" rx="11" ry="20" transform="rotate(${a})" fill="${CREAM}" stroke="${GOLD}" stroke-width="1.5"/>`).join("")}<circle r="9" fill="${GOLD}"/></g></g>`;
}
write("public/frames/floral.svg", svg(W, H, `
  <rect width="${W}" height="${H}" fill="url(#soft)"/>
  ${sprig(-30, 190, 18, 1.15, 3)}${sprig(-40, 330, 62, .75, 9)}
  ${sprig(W + 30, H - 190, 198, 1.15, 5)}${sprig(W + 40, H - 330, 242, .75, 11)}
  ${sprig(W + 20, 120, 160, .8, 21)}${sprig(-20, H - 120, -20, .8, 27)}
  <g transform="translate(${W / 2} ${H - 86})" text-anchor="middle"><text font-family="${SERIF}" font-style="italic" font-size="58" fill="${CREAM}">Pedro · 18 anos</text></g>`,
  `<linearGradient id="soft" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${NAVY}" stop-opacity=".45"/><stop offset=".22" stop-color="${NAVY}" stop-opacity="0"/><stop offset=".78" stop-color="${NAVY}" stop-opacity="0"/><stop offset="1" stop-color="${NAVY}" stop-opacity=".6"/></linearGradient>`));

// 3. Neon (jovem)
write("public/frames/neon.svg", svg(W, H, `
  <rect x="46" y="46" width="${W - 92}" height="${H - 92}" rx="70" fill="none" stroke="${GOLD}" stroke-width="22" opacity=".8" filter="url(#glow)"/>
  <rect x="46" y="46" width="${W - 92}" height="${H - 92}" rx="70" fill="none" stroke="#fff8e6" stroke-width="6"/>
  <rect x="86" y="86" width="${W - 172}" height="${H - 172}" rx="44" fill="none" stroke="${GOLD2}" stroke-width="2" opacity=".55"/>
  ${star4(150, 170, 54, "#fff8e6", 'filter="url(#glow2)"')}${star4(W - 140, 250, 30, GOLD2)}${star4(W - 170, H - 330, 44, "#fff8e6", 'filter="url(#glow2)"')}${star4(130, H - 260, 28, GOLD2)}${star4(W - 100, 150, 18, GOLD)}
  <g text-anchor="middle" filter="url(#glow2)"><text x="${W / 2}" y="${H - 150}" font-family="${SANS}" font-weight="800" font-size="120" fill="#fff8e6" letter-spacing="6">PEDRO 18</text></g>
  <text x="${W / 2}" y="${H - 96}" text-anchor="middle" font-family="${SANS}" font-weight="600" font-size="30" fill="${GOLD2}" letter-spacing="14">AFTER PARTY</text>`,
  `<filter id="glow" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="16"/></filter><filter id="glow2" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="7" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`));

// 4. Filme
const holes = (x) => Array.from({ length: 22 }, (_, i) => `<rect x="${x}" y="${50 + i * 86}" width="30" height="44" rx="9" fill="#0a0a0a" opacity=".95"/>`).join("");
write("public/frames/filme.svg", svg(W, H, `
  <rect x="0" y="0" width="92" height="${H}" fill="#0b0b0e"/><rect x="${W - 92}" y="0" width="92" height="${H}" fill="#0b0b0e"/>
  ${holes(31)}${holes(W - 61)}
  <rect x="0" y="0" width="${W}" height="150" fill="#0b0b0e"/><rect x="0" y="${H - 190}" width="${W}" height="190" fill="#0b0b0e"/>
  <rect x="92" y="150" width="${W - 184}" height="${H - 340}" fill="none" stroke="${GOLD}" stroke-width="3" opacity=".9"/>
  <g font-family="'Courier New', monospace" fill="${GOLD2}" font-size="32" letter-spacing="4"><text x="120" y="92">▶ PLAY</text><text x="${W - 120}" y="92" text-anchor="end">PEDRO 18</text><circle cx="${W / 2}" cy="80" r="10" fill="#e5483c"/></g>
  <g font-family="'Courier New', monospace" fill="${CREAM}" font-size="34" letter-spacing="5"><text x="120" y="${H - 104}">REC ● 00:18:00</text><text x="${W - 120}" y="${H - 104}" text-anchor="end">1998 → 2026</text></g>
  <text x="${W / 2}" y="${H - 52}" text-anchor="middle" font-family="${SANS}" font-weight="700" font-size="28" fill="${GOLD}" letter-spacing="12">FESTA DE ANIVERSÁRIO</text>`));

// 5. Confete dourado
{
  const r = rng(77); let parts = "";
  const cols = [GOLD, GOLD2, CREAM, "#7fa6d6", GOLD, "#ffffff"];
  for (let i = 0; i < 190; i++) {
    const x = r() * W, y = r() * H;
    const dx = Math.min(x, W - x) / (W / 2), dy = Math.min(y, H - y) / (H / 2);
    const edge = Math.min(dx * 1.1, dy * .75);
    if (r() < edge * 1.15) continue;
    const c = cols[Math.floor(r() * cols.length)], s = 10 + r() * 26, a = Math.floor(r() * 360), o = (.65 + r() * .35).toFixed(2);
    const k = Math.floor(r() * 4);
    parts += k === 0 ? `<rect x="${x}" y="${y}" width="${s}" height="${s * .45}" rx="3" fill="${c}" opacity="${o}" transform="rotate(${a} ${x} ${y})"/>`
      : k === 1 ? `<circle cx="${x}" cy="${y}" r="${s / 3}" fill="${c}" opacity="${o}"/>`
      : k === 2 ? `<path d="M${x} ${y} l${s} 0 l${-s / 2} ${s * .87}z" fill="${c}" opacity="${o}" transform="rotate(${a} ${x} ${y})"/>`
      : star4(x, y, s * .6, c, `opacity="${o}"`);
  }
  write("public/frames/confete.svg", svg(W, H, `${parts}
  <g text-anchor="middle"><text x="${W / 2}" y="${H - 120}" font-family="${SERIF}" font-weight="700" font-size="190" fill="none" stroke="${GOLD2}" stroke-width="3">18</text>
  <text x="${W / 2}" y="${H - 64}" font-family="${SANS}" font-weight="700" font-size="30" fill="${CREAM}" letter-spacing="14">PEDRO</text></g>`));
}

// 6. Editorial (capa de revista)
const bars = Array.from({ length: 22 }, (_, i) => `<rect x="${i * 7}" y="0" width="${(i % 3) + 2}" height="60" fill="${CREAM}"/>`).join("");
write("public/frames/editorial.svg", svg(W, H, `
  <rect width="${W}" height="${H}" fill="url(#ed)"/>
  <g text-anchor="middle">
    <text x="${W / 2}" y="250" font-family="${SERIF}" font-weight="700" font-size="330" fill="none" stroke="${CREAM}" stroke-width="3" letter-spacing="-8">18</text>
    <text x="${W / 2}" y="108" font-family="${SANS}" font-weight="700" font-size="30" fill="${GOLD2}" letter-spacing="18">EDIÇÃO ESPECIAL</text>
  </g>
  <path d="M70 ${H - 290} H${W - 70}" stroke="${CREAM}" stroke-width="2" opacity=".7"/>
  <text x="70" y="${H - 190}" font-family="${SERIF}" font-style="italic" font-size="96" fill="${CREAM}">Pedro</text>
  <text x="70" y="${H - 130}" font-family="${SANS}" font-weight="600" font-size="28" fill="${GOLD}" letter-spacing="10">A NOITE QUE NINGUÉM VAI ESQUECER</text>
  <g transform="translate(${W - 70 - 154} ${H - 230})" opacity=".9">${bars}</g>
  <text x="70" y="${H - 70}" font-family="${SANS}" font-size="24" fill="${CREAM}" opacity=".75" letter-spacing="6">Nº 18 · DEZEMBRO · FESTA</text>`,
  `<linearGradient id="ed" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${NAVY}" stop-opacity=".7"/><stop offset=".26" stop-color="${NAVY}" stop-opacity="0"/><stop offset=".74" stop-color="${NAVY}" stop-opacity="0"/><stop offset="1" stop-color="${NAVY}" stop-opacity=".85"/></linearGradient>`));

// 7. Arco (convite de casamento)
{
  const ax = 110, aw = W - 220, top = 250, bottom = H - 420, rr = aw / 2;
  const arch = (inset) => `M${ax + inset} ${bottom - inset} V${top + rr} A${rr - inset} ${rr - inset} 0 0 1 ${ax + aw - inset} ${top + rr} V${bottom - inset} Z`;
  const rs = rng(99);
  const stars = Array.from({ length: 16 }, (_, i) => { const r = rs; return star4(40 + r() * (W - 80), 30 + r() * 190, 6 + r() * 12, i % 2 ? GOLD2 : CREAM, `opacity="${.6 + r() * .4}"`); }).join("");
  write("public/frames/arco.svg", svg(W, H, `
    <path fill-rule="evenodd" fill="${NAVY}" fill-opacity=".92" d="M0 0H${W}V${H}H0Z ${arch(0)}"/>
    <path d="${arch(0)}" fill="none" stroke="${GOLD}" stroke-width="5"/>
    <path d="${arch(22)}" fill="none" stroke="${GOLD2}" stroke-width="1.6" opacity=".8"/>
    ${stars}
    <g text-anchor="middle">
      <text x="${W / 2}" y="${H - 300}" font-family="${SANS}" font-weight="600" font-size="26" fill="${GOLD}" letter-spacing="16">CELEBRANDO</text>
      <text x="${W / 2}" y="${H - 190}" font-family="${SERIF}" font-style="italic" font-size="120" fill="${CREAM}">Pedro</text>
      <path d="M${W / 2 - 150} ${H - 130} H${W / 2 - 24} M${W / 2 + 24} ${H - 130} H${W / 2 + 150}" stroke="${GOLD}" stroke-width="2"/>${star4(W / 2, H - 130, 14, GOLD)}
      <text x="${W / 2}" y="${H - 66}" font-family="${SERIF}" font-size="44" fill="${GOLD2}" letter-spacing="14">18 ANOS</text>
    </g>`));
}

// 8. Brilho (sparkle)
{
  const r = rng(404); let sp = "";
  for (let i = 0; i < 46; i++) {
    const x = r() * W, y = r() * H;
    const edge = Math.min(Math.min(x, W - x) / (W / 2), Math.min(y, H - y) / (H / 2));
    if (r() < edge * 1.3) continue;
    const s = 12 + r() * 40;
    sp += star4(x, y, s, r() < .5 ? "#fff8e6" : GOLD2, `filter="url(#g)" opacity="${.7 + r() * .3}"`);
  }
  write("public/frames/brilho.svg", svg(W, H, `${sp}
    <text x="${W / 2}" y="${H - 96}" text-anchor="middle" font-family="${SERIF}" font-style="italic" font-size="84" fill="#fff8e6" filter="url(#g)">Pedro 18</text>`,
    `<filter id="g" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="3.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`));
}
console.log("Imagens geradas.");
