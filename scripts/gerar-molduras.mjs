// Gera as molduras (SVG 1080x1920, centro livre) em public/frames.  Uso: node scripts/gerar-molduras.mjs
// Só figuras e elementos, sem texto. O brilho de metal vem de um filtro de iluminação do SVG (bevel + sombra).
// A moldura "camcorder" é desenhada no navegador (data e hora em tempo real): veja src/camera/StageRenderer.js.
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";

const W = 1080, H = 1920;
const GOLD = "url(#gold)";
mkdirSync("public/frames", { recursive: true });
for (const f of readdirSync("public/frames")) if (f.endsWith(".svg")) rmSync(`public/frames/${f}`);

function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const out = (name, body) => writeFileSync(`public/frames/${name}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><defs>${DEFS}</defs>${body}</svg>\n`);

/* ---------- materiais ---------- */
const DEFS = `
<linearGradient id="gold" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="260" y2="260" spreadMethod="reflect">
  <stop offset="0" stop-color="#f6df9a"/><stop offset=".22" stop-color="#d9a93d"/><stop offset=".5" stop-color="#8a5a16"/><stop offset=".74" stop-color="#e2bb62"/><stop offset="1" stop-color="#6a4210"/>
</linearGradient>
<filter id="metal" x="0" y="0" width="${W}" height="${H}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
  <feGaussianBlur in="SourceAlpha" stdDeviation="2.4" result="b"/>
  <feSpecularLighting in="b" surfaceScale="5" specularConstant=".85" specularExponent="22" lighting-color="#ffe9a8" result="s"><feDistantLight azimuth="225" elevation="48"/></feSpecularLighting>
  <feComposite in="s" in2="SourceAlpha" operator="in" result="si"/>
  <feComposite in="SourceGraphic" in2="si" operator="arithmetic" k1="0" k2="1" k3=".6" k4="0" result="lit"/>
  <feDropShadow in="lit" dx="3" dy="6" stdDeviation="4.5" flood-color="#000" flood-opacity=".55"/>
</filter>
<radialGradient id="ruby" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#ff9a9a"/><stop offset=".45" stop-color="#d4202e"/><stop offset="1" stop-color="#5c0610"/></radialGradient>
<radialGradient id="sapphire" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#a8c8ff"/><stop offset=".45" stop-color="#1f56c4"/><stop offset="1" stop-color="#071f55"/></radialGradient>
<radialGradient id="emerald" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#9af0c0"/><stop offset=".45" stop-color="#139a5a"/><stop offset="1" stop-color="#03391f"/></radialGradient>
<linearGradient id="ice" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4fbff"/><stop offset=".35" stop-color="#9fc0e6"/><stop offset=".7" stop-color="#3f6aa6"/><stop offset="1" stop-color="#16325f"/></linearGradient>
<linearGradient id="crimson" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#5a0b17"/><stop offset=".5" stop-color="#b3202f"/><stop offset="1" stop-color="#5a0b17"/></linearGradient>
<radialGradient id="pearl" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff"/><stop offset=".6" stop-color="#e9e2d2"/><stop offset="1" stop-color="#9d968a"/></radialGradient>
<radialGradient id="ballShade" cx=".34" cy=".3" r=".85"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".5"/></radialGradient>
<radialGradient id="ground" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#000" stop-opacity=".55"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
<linearGradient id="beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff8dc" stop-opacity=".55"/><stop offset="1" stop-color="#fff8dc" stop-opacity="0"/></linearGradient>
<linearGradient id="silk" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".25"/><stop offset=".5" stop-color="#fff" stop-opacity=".18"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></linearGradient>`;

const metal = (inner) => `<g filter="url(#metal)">${inner}</g>`;
const T = (x, y, s = 1, r = 0, inner = "") => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})">${inner}</g>`;
const line = (d, w = 4) => `<path d="${d}" fill="none" stroke="${GOLD}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const fill = (d) => `<path d="${d}" fill="${GOLD}" stroke="#5b3b0b" stroke-width="1.8" stroke-linejoin="round" stroke-opacity=".7"/>`;
const diamond = (x, y, r) => fill(`M${x} ${y - r} L${x + r * .7} ${y} L${x} ${y + r} L${x - r * .7} ${y}Z`);
const dot = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${GOLD}"/>`;
const star = (x, y, R, r = R * .42, rot = -90) => { const pts = []; for (let i = 0; i < 10; i++) { const a = (rot + i * 36) * Math.PI / 180, q = i % 2 ? r : R; pts.push(`${(x + Math.cos(a) * q).toFixed(1)} ${(y + Math.sin(a) * q).toFixed(1)}`); } return `<path d="M${pts.join("L")}Z" fill="${GOLD}"/>`; };
const gem = (x, y, r, kind) => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#${kind})" stroke="#3a2608" stroke-width="1.5"/><circle cx="${x - r * .3}" cy="${y - r * .32}" r="${r * .22}" fill="#fff" opacity=".8"/>`;

/* ---------- ornamentos (estilo filigrana dourada) ---------- */
// canto superior esquerdo, com o canto da moldura em (0,0); espelhado para os outros cantos
const VOL = "M0 0 C64 0 118 34 118 90 C118 132 86 156 54 156 C28 156 10 136 10 112 C10 92 26 78 44 78 C58 78 68 88 68 100";
const LEAF = "M0 0 C16 -28 48 -32 76 -20 C52 -8 24 10 0 0Z";
function cornerOrnament(len = 300) {
  const half = `
    ${line(VOL, 5)}${fill(LEAF.replace(/M0 0/, "M0 0")).replace('d="', 'transform="translate(118 36) rotate(-18)" d="')}
    ${dot(68, 100, 6)}${dot(8, 8, 8)}`;
  const mirror = `<g transform="matrix(0 1 1 0 0 0)">${half}</g>`;
  const rails = `${line(`M30 0 H${len}`, 3)}${line(`M0 30 V${len}`, 3)}${diamond(len + 18, 0, 11)}${diamond(0, len + 18, 11)}${dot(len + 44, 0, 4)}${dot(0, len + 44, 4)}${dot(len + 60, 0, 3)}${dot(0, len + 60, 3)}`;
  return half + mirror + rails;
}
const corners = (m, s = 1, len = 300) => [
  T(m, m, s, 0, cornerOrnament(len)),
  T(W - m, m, s, 0, `<g transform="scale(-1 1)">${cornerOrnament(len)}</g>`).replace("scale(" + s + ")", "scale(" + s + ")"),
  T(m, H - m, s, 0, `<g transform="scale(1 -1)">${cornerOrnament(len)}</g>`),
  T(W - m, H - m, s, 0, `<g transform="scale(-1 -1)">${cornerOrnament(len)}</g>`),
].join("");
// filigrana vertical nas laterais
function sideScroll(x, flip) {
  const sx = flip ? -1 : 1;
  const unit = `${line("M0 0 C22 -18 46 -18 58 0 C68 16 52 30 38 24 C28 20 30 8 38 6", 3.5)}${line("M0 0 C-22 18 -46 18 -58 0 C-68 -16 -52 -30 -38 -24 C-28 -20 -30 -8 -38 -6", 3.5)}${diamond(0, 0, 9)}`;
  const spots = [H * .36, H * .5, H * .64];
  return `<g transform="translate(${x} 0) scale(${sx} 1)">${line(`M0 420 V${H - 420}`, 3)}${spots.map(y => T(0, y, .9, 90, unit)).join("")}${dot(0, 400, 5)}${dot(0, H - 400, 5)}</g>`;
}

/* ---------- figuras 3D ----------
   Regra: o filtro "metal" fica FORA de qualquer transformação (ele usa coordenadas da tela inteira).
   Cada figura devolve a parte dourada dentro de metal(T(...)) e as pedras/cores fora do filtro. */
function ball(x, y, r) {
  const id = `bc${Math.round(x)}${Math.round(y)}`;
  const pent = (cx, cy, pr, rot) => { const p = []; for (let i = 0; i < 5; i++) { const a = (rot + i * 72) * Math.PI / 180; p.push(`${(cx + Math.cos(a) * pr).toFixed(1)} ${(cy + Math.sin(a) * pr).toFixed(1)}`); } return `M${p.join("L")}Z`; };
  let patches = `<path d="${pent(0, 0, r * .3, -90)}" fill="#14171c"/>`, seams = "";
  for (let i = 0; i < 5; i++) {
    const a = (-90 + i * 72) * Math.PI / 180, px = Math.cos(a) * r * .86, py = Math.sin(a) * r * .86;
    patches += `<path d="${pent(px, py, r * .28, -90 + i * 72 + 36)}" fill="#14171c"/>`;
    seams += `<path d="M${Math.cos(a) * r * .3} ${Math.sin(a) * r * .3} L${px * .78} ${py * .78}" stroke="#9aa0a8" stroke-width="3" fill="none"/>`;
  }
  return `<ellipse cx="${x + r * .1}" cy="${y + r * 1.04}" rx="${r * .95}" ry="${r * .2}" fill="url(#ground)"/>
  <g transform="translate(${x} ${y})"><clipPath id="${id}"><circle r="${r}"/></clipPath><circle r="${r}" fill="#f4f1ea"/><g clip-path="url(#${id})">${seams}${patches}</g><circle r="${r}" fill="url(#ballShade)"/><circle r="${r}" fill="none" stroke="#2a2a2a" stroke-opacity=".5" stroke-width="2"/></g>`;
}
function trophy(x, y, s = 1) {
  const cup = "M-96 -150 H96 C96 -52 64 16 0 30 C-64 16 -96 -52 -96 -150Z";
  const handles = line("M-96 -128 C-156 -128 -156 -40 -78 -22", 12) + line("M96 -128 C156 -128 156 -40 78 -22", 12);
  const stem = "M-16 28 H16 L22 96 H-22Z";
  const base = "M-78 156 H78 L58 110 H-58Z M-42 110 H42 L36 94 H-36Z";
  const place = (inner) => T(x, y, s, 0, inner);
  return metal(place(`${fill(cup)}${handles}${fill(stem)}${fill(base)}${star(0, -76, 36)}${line("M-92 -138 H92", 6)}`))
    + place(`<path d="M-80 -140 C-72 -60 -50 -6 0 14" stroke="#fff" stroke-opacity=".4" stroke-width="8" fill="none" stroke-linecap="round"/>${gem(0, 134, 10, "ruby")}${gem(-40, 130, 6, "pearl")}${gem(40, 130, 6, "pearl")}`);
}
// ramo de louro: folhas ao longo de um arco (ramo da esquerda; o da direita é o espelho em torno de x = cx)
function laurelBranch(cx, cy, R, from, to) {
  let leaves = "";
  const n = 13;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), a = (from + (to - from) * t) * Math.PI / 180;
    const px = cx + Math.cos(a) * R, py = cy + Math.sin(a) * R, tan = (a * 180) / Math.PI + 90;
    for (const side of [-1, 1]) leaves += `<path transform="translate(${px.toFixed(1)} ${py.toFixed(1)}) rotate(${(tan + side * 40).toFixed(1)}) scale(${(1.15 - t * .4).toFixed(2)})" d="M0 0 C12 -20 38 -22 54 -9 C34 1 12 10 0 0Z" fill="${GOLD}" stroke="#5b3b0b" stroke-width="1.4" stroke-opacity=".6"/>`;
  }
  const p0 = [cx + Math.cos(from * Math.PI / 180) * R, cy + Math.sin(from * Math.PI / 180) * R], p1 = [cx + Math.cos(to * Math.PI / 180) * R, cy + Math.sin(to * Math.PI / 180) * R];
  return `<path d="M${p0[0].toFixed(1)} ${p0[1].toFixed(1)} A${R} ${R} 0 0 1 ${p1[0].toFixed(1)} ${p1[1].toFixed(1)}" fill="none" stroke="${GOLD}" stroke-width="6" stroke-linecap="round"/>${leaves}`;
}
const laurelPair = (cx, cy, R, from = 98, to = 214) => laurelBranch(cx, cy, R, from, to) + `<g transform="translate(${2 * cx} 0) scale(-1 1)">${laurelBranch(cx, cy, R, from, to)}</g>`;
/* ---------- figuras góticas ---------- */
const eng = (d, w = 2.4, o = .5) => `<path d="${d}" fill="none" stroke="#5b3b0b" stroke-width="${w}" stroke-linecap="round" opacity="${o}"/>`;
const hi = (d, w = 2) => `<path d="${d}" fill="none" stroke="#fff6d6" stroke-width="${w}" stroke-linecap="round" opacity=".55"/>`;
const mirrorX = (inner) => `<g transform="scale(-1 1)">${inner}</g>`;
const both = (inner) => inner + mirrorX(inner);
const diaGem = (x, y, w, h, fillId = "ice") => `<g transform="translate(${x} ${y})"><path d="M0 ${-h / 2} L${w / 2} 0 L0 ${h / 2} L${-w / 2} 0Z" fill="url(#${fillId})" stroke="#3a2608" stroke-width="2"/><path d="M0 ${-h / 2} L${w / 2} 0 L0 ${h / 2} L${-w / 2} 0Z M${-w / 2} 0 H${w / 2} M0 ${-h / 2} V${h / 2}" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="1.4"/><path d="M${-w * .2} ${-h * .1} L0 ${-h * .32} L${w * .12} ${-h * .1}Z" fill="#fff" opacity=".7"/></g>`;

// Coroa gótica: lâminas em chama, volutas, pedras em losango. Origem no centro da base.
function crown(x, y, s = 1) {
  const yt = (px) => { const t = (px + 292) / 584; return -60 + 2 * t * (1 - t) * 40; };
  const yb = (px) => { const t = (px + 300) / 600; return 2 * t * (1 - t) * 40; };
  const band = "M-300 0 Q0 40 300 0 L292 -60 Q0 -20 -292 -60Z";
  const centerBlade = "M-62 -42 C-62 -130 -36 -220 0 -350 C36 -220 62 -130 62 -42Z";
  const secBlade = "M-198 -46 C-210 -130 -226 -205 -244 -300 C-198 -240 -142 -150 -108 -46Z";
  const outBlade = "M-298 -52 C-310 -112 -322 -152 -346 -222 C-304 -182 -242 -112 -214 -48Z";
  const hook = "M-50 -190 C-90 -208 -104 -250 -78 -274 C-64 -286 -48 -274 -58 -260";
  const fill1 = "M-92 -52 C-108 -92 -88 -126 -68 -112 C-54 -102 -62 -84 -74 -92";
  const fill2 = "M-206 -50 C-222 -86 -206 -112 -190 -100 C-178 -92 -184 -78 -194 -84";
  const hook2 = "M-170 -160 C-196 -170 -204 -200 -188 -214 C-178 -222 -166 -214 -172 -204";
  const studs = [-250, -200, -150, -100, -50, 50, 100, 150, 200, 250].map(px => `<circle cx="${px}" cy="${((yt(px) + yb(px)) / 2).toFixed(1)}" r="7.5" fill="${GOLD}"/>`).join("");
  const goldHalf = `${fill(secBlade)}${fill(outBlade)}${line(hook2, 8)}${line(fill1, 9)}${line(fill2, 8)}`;
  const gold = fill(band) + fill(centerBlade) + line(hook, 9) + mirrorX(line(hook, 9)) + both(goldHalf)
    + `<circle cx="0" cy="-352" r="11" fill="${GOLD}"/>${both(`<circle cx="-244" cy="-304" r="9" fill="${GOLD}"/><circle cx="-346" cy="-226" r="8" fill="${GOLD}"/>`)}${studs}`;
  const detail = both(eng("M-198 -52 C-208 -130 -222 -200 -238 -284") + eng("M-298 -56 C-308 -112 -320 -150 -340 -214", 2) + eng("M-108 -54 C-130 -120 -170 -190 -230 -262", 2) + hi("M-196 -60 C-204 -130 -216 -190 -230 -262"))
    + eng("M-58 -50 C-58 -130 -34 -220 -2 -336", 2.6) + eng("M58 -50 C58 -130 34 -220 2 -336", 2.6) + hi("M-50 -70 C-50 -130 -30 -210 -4 -300")
    + eng(`M-292 -60 Q0 -20 292 -60`, 2.6) + eng(`M-300 0 Q0 40 300 0`, 2.6, .4) + hi("M-286 -66 Q0 -26 286 -66", 2.4);
  // fios em chama que correm pelas lâminas (gravação)
  const strands = [-.55, -.3, .3, .55].map(k => eng(`M${(k * 70).toFixed(0)} -50 C${(k * 70).toFixed(0)} -140 ${(k * 36).toFixed(0)} -230 ${(k * 6).toFixed(0)} -320`, 1.8, .4)).join("")
    + both([.2, .45, .7].map(k => eng(`M${(-198 + k * 70).toFixed(0)} -52 C${(-208 + k * 50).toFixed(0)} -130 ${(-222 + k * 30).toFixed(0)} -200 ${(-238 + k * 20).toFixed(0)} -280`, 1.6, .35)).join(""))
    + both(`<path d="M-250 -22 q14 -14 28 0 q-14 14 -28 0Z M-150 -24 q14 -14 28 0 q-14 14 -28 0Z" fill="#5b3b0b" opacity=".5"/>`);
  const place = (inner) => T(x, y, s, 0, inner);
  const gems = strands + diaGem(0, -178, 46, 74) + both(diaGem(-152, -126, 30, 50) + diaGem(-268, -98, 22, 36))
    + [0, 1, 2, 3, 4].map(i => { const px = (i - 2) * 100; return diaGem(px, ((yt(px) + yb(px)) / 2 - 1).toFixed(1), i === 2 ? 34 : 24, i === 2 ? 44 : 32, i === 2 ? "ruby" : "ice"); }).join("");
  return metal(place(gold)) + place(detail + gems);
}
// Cruz gótica ornamentada: extremidades em flor-de-lis, volutas e rosácea central. Origem no cruzamento.
function cross(x, y, s = 1) {
  const term = `<path d="M0 0 C-27 -28 -32 -70 0 -122 C32 -70 27 -28 0 0Z" fill="${GOLD}"/>`
    + both(`<path d="M10 -12 C46 -14 76 -36 72 -76 C56 -58 36 -54 14 -56Z" fill="${GOLD}"/><path d="M72 -76 C86 -98 70 -118 50 -108 C40 -102 44 -88 54 -90" fill="none" stroke="${GOLD}" stroke-width="9" stroke-linecap="round"/><circle cx="53" cy="-91" r="6" fill="${GOLD}"/>`)
    + `<rect x="-24" y="-8" width="48" height="12" rx="6" fill="${GOLD}"/><circle cx="0" cy="-132" r="8" fill="${GOLD}"/>`;
  const termDetail = eng("M0 -6 C-18 -34 -20 -70 0 -108", 2.2) + eng("M0 -6 C18 -34 20 -70 0 -108", 2.2) + hi("M-9 -22 C-16 -48 -12 -76 -2 -98", 2) + both(eng("M16 -22 C46 -26 62 -44 62 -68", 2.2));
  const arm = (len) => `<rect x="-17" y="${-len}" width="34" height="${len}" fill="${GOLD}"/>`;
  const at = (tx, ty, rot, inner) => `<g transform="translate(${tx} ${ty}) rotate(${rot})">${inner}</g>`;
  const scroll = `<path d="M24 -24 C60 -30 92 -60 90 -98 C88 -128 56 -134 50 -108 C46 -90 66 -84 70 -98" fill="none" stroke="${GOLD}" stroke-width="10" stroke-linecap="round"/><path d="M62 -52 C84 -44 108 -52 116 -72 C100 -78 78 -74 62 -52Z" fill="${GOLD}"/><circle cx="70" cy="-98" r="7" fill="${GOLD}"/>`;
  const petals = Array.from({ length: 12 }, (_, i) => `<path transform="rotate(${i * 30})" d="M0 -40 C-14 -56 -10 -78 0 -90 C10 -78 14 -56 0 -40Z" fill="${GOLD}"/>`).join("");
  const beads = [-170, -140, 130, 160, 190, 220].map(by => `<circle cx="0" cy="${by}" r="6" fill="${GOLD}" opacity="0"/>`).join("");
  const gold = `<g transform="translate(0 -60)">${at(0, 0, 0, arm(120))}${at(0, 0, 180, arm(250))}${at(0, 0, -90, arm(100))}${at(0, 0, 90, arm(100))}`
    + `${at(0, -118, 0, term)}${at(-98, 0, -90, term)}${at(98, 0, 90, term)}${at(0, 248, 180, term)}`
    + `${scroll}${mirrorX(scroll)}<g transform="scale(1 -1)">${scroll}${mirrorX(scroll)}</g>`
    + `${petals}<circle r="48" fill="${GOLD}"/></g>`;
  const engr = `<g transform="translate(0 -60)">${eng("M0 -230 V300", 3, .35)}${eng("M-210 0 H210", 3, .35)}${hi("M-6 -230 V300", 1.6)}${hi("M-210 -6 H210", 1.6)}${at(0, -118, 0, termDetail)}${at(-98, 0, -90, termDetail)}${at(98, 0, 90, termDetail)}${at(0, 248, 180, termDetail)}`
    + `<circle r="48" fill="none" stroke="#5b3b0b" stroke-width="3" opacity=".6"/><circle r="38" fill="#12254a"/><circle r="38" fill="none" stroke="#f0dba3" stroke-width="3"/>${gem(0, 0, 22, "ruby")}`
    + [0, 90, 180, 270].map(a => `<g transform="rotate(${a})">${gem(0, -30, 5, "pearl")}</g>`).join("") + `</g>`;
  const place = (inner) => T(x, y, s, 0, inner);
  return metal(place(gold)) + place(engr);
}
// Selo imponente: borda serrilhada, contas, coroa de louros, sol gravado, quadrifólio gótico e fitas.
function seal(x, y, R = 150) {
  const place = (inner) => T(x, y, 1, 0, inner);
  const k = R / 150;
  const rays = Array.from({ length: 64 }, (_, i) => { const a = (i / 64) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? R * .9 : R; return `${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`; });
  const bead = Array.from({ length: 56 }, (_, i) => { const a = (i / 56) * Math.PI * 2; return `<circle cx="${(Math.cos(a) * R * .8).toFixed(1)}" cy="${(Math.sin(a) * R * .8).toFixed(1)}" r="${(3.6 * k).toFixed(1)}" fill="${GOLD}"/>`; }).join("");
  let wreath = "";
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2, rr = R * .6;
    wreath += `<g transform="translate(${(Math.cos(a) * rr).toFixed(1)} ${(Math.sin(a) * rr).toFixed(1)}) rotate(${((a * 180) / Math.PI + 90).toFixed(1)}) scale(${(k * 1.25).toFixed(2)})"><path d="M0 0 C16 -10 38 -8 48 4 C34 14 14 14 0 0Z" fill="${GOLD}" transform="rotate(-24)"/><path d="M0 0 C-16 -10 -38 -8 -48 4 C-34 14 -14 14 0 0Z" fill="${GOLD}" transform="rotate(24)"/></g>`;
  }
  const sun = Array.from({ length: 48 }, (_, i) => { const a = (i / 48) * Math.PI * 2; return `<path d="M${(Math.cos(a) * R * .12).toFixed(1)} ${(Math.sin(a) * R * .12).toFixed(1)} L${(Math.cos(a) * R * .44).toFixed(1)} ${(Math.sin(a) * R * .44).toFixed(1)}" stroke="#d8b36a" stroke-width="${i % 2 ? 1.2 : 2.4}" opacity=".6"/>`; }).join("");
  const quatre = [0, 90, 180, 270].map(a => `<circle transform="rotate(${a})" cx="0" cy="${-R * .15}" r="${R * .125}" fill="${GOLD}"/>`).join("") + `<path d="M0 ${-R * .26} L${R * .26} 0 L0 ${R * .26} L${-R * .26} 0Z" fill="${GOLD}"/>`;
  const tail = (sx) => `<g transform="scale(${sx} 1)"><path d="M${R * .1} ${R * .62} L${R * .7} ${R * 1.82} L${R * .46} ${R * 1.72} L${R * .36} ${R * 2.02} L${-R * .1} ${R * .92}Z" fill="url(#crimson)"/><path d="M${R * .1} ${R * .62} L${R * .7} ${R * 1.82} L${R * .46} ${R * 1.72} L${R * .36} ${R * 2.02} L${-R * .1} ${R * .92}Z" fill="none" stroke="#d8b36a" stroke-width="4" stroke-linejoin="round"/><path d="M${R * .2} ${R * .9} L${R * .5} ${R * 1.55}" stroke="#2c0509" stroke-width="3" opacity=".45"/><path d="M${R * .26} ${R * .9} L${R * .55} ${R * 1.52}" stroke="#fff" stroke-width="2" opacity=".25"/></g>`;
  return place(tail(1) + tail(-1))
    + metal(place(`<path d="M${rays.join("L")}Z" fill="${GOLD}"/><circle r="${R * .86}" fill="${GOLD}"/>${bead}<circle r="${R * .72}" fill="none" stroke="${GOLD}" stroke-width="7"/>${wreath}<circle r="${R * .5}" fill="${GOLD}"/><circle cx="0" cy="${-R * .98}" r="${R * .08}" fill="${GOLD}"/>`))
    + place(`<circle r="${R * .86}" fill="none" stroke="#5b3b0b" stroke-width="2.5" opacity=".5"/><circle r="${R * .74}" fill="none" stroke="#5b3b0b" stroke-width="2" opacity=".45"/><circle r="${R * .455}" fill="#0b2247"/>${sun}<circle r="${R * .455}" fill="none" stroke="#f0dba3" stroke-width="3"/>`)
    + metal(place(quatre))
    + place(gem(0, 0, R * .08, "ruby") + [0, 90, 180, 270].map(a => `<g transform="rotate(${a})">${gem(0, -R * .32, R * .03, "pearl")}</g>`).join(""));
}

function flag(x, y, color, dir = 1) {
  return `<g transform="translate(${x} ${y}) scale(${dir} 1)"><ellipse cx="0" cy="4" rx="22" ry="7" fill="url(#ground)"/><rect x="-3" y="-190" width="6" height="194" rx="3" fill="#ece8df"/><path d="M3 -188 L88 -164 L3 -136Z" fill="${color}"/><path d="M3 -188 L88 -164 L3 -136Z" fill="url(#silk)"/><circle cx="0" cy="-192" r="6" fill="#d8b36a"/></g>`;
}
function floodlight(x, y, dir) {
  const rows = [0, 1, 2].map(r => [0, 1, 2].map(c => `<circle cx="${-30 + c * 30}" cy="${-30 + r * 30}" r="10.5" fill="#fffbe6"/>`).join("")).join("");
  return `<g transform="translate(${x} ${y})"><path d="M${-50 * dir} 50 L${-560 * dir} 900 L${320 * dir} 900Z" fill="url(#beam)" opacity=".85"/><rect x="-6" y="50" width="12" height="190" fill="#9aa4b2"/><rect x="-52" y="-52" width="104" height="104" rx="12" fill="#222b38" stroke="#6d7787" stroke-width="3"/>${rows}</g>`;
}
function plate(x, y, n, s = 1) {
  const place = (inner) => T(x, y, s, 0, inner);
  return metal(place(`<path d="M-72 -96 H72 V78 Q72 116 0 140 Q-72 116 -72 78Z" fill="${GOLD}"/>`))
    + place(`<path d="M-58 -82 H58 V74 Q58 104 0 122 Q-58 104 -58 74Z" fill="#0a2447"/>`)
    + metal(place(`<text x="0" y="52" text-anchor="middle" font-family="Impact, 'Arial Black', Arial, sans-serif" font-weight="900" font-size="124" fill="${GOLD}">${n}</text>`));
}

/* ---------- molduras ---------- */
const sides = () => sideScroll(64, false) + sideScroll(W - 64, true);

// 1. Realeza: coroa gótica no topo
out("realeza", metal(corners(64) + sides() + line(`M${W / 2 - 440} 74 H${W / 2 - 330} M${W / 2 + 330} 74 H${W / 2 + 440}`, 3) + diamond(W / 2 - 460, 74, 9) + diamond(W / 2 + 460, 74, 9)
  + line(`M${W / 2 - 300} ${H - 74} H${W / 2 + 300}`, 3) + diamond(W / 2, H - 74, 14) + dot(W / 2 - 330, H - 74, 5) + dot(W / 2 + 330, H - 74, 5)) + crown(W / 2, 430, 1.0));

// 2. Cruz: cruz gótica ornamentada no topo
out("cruz", metal(corners(64) + sides() + line(`M${W / 2 - 440} 74 H${W / 2 - 250} M${W / 2 + 250} 74 H${W / 2 + 440}`, 3) + diamond(W / 2 - 460, 74, 9) + diamond(W / 2 + 460, 74, 9)
  + line(`M${W / 2 - 300} ${H - 74} H${W / 2 + 300}`, 3) + diamond(W / 2, H - 74, 14)) + cross(W / 2, H - 520, 1.0));

// 3. Seleção: verde, amarelo, azul, estrelas e bola
{
  const stars = [0, 1, 2, 3, 4].map(i => star(W / 2 + (i - 2) * 112, 130 - (2 - Math.abs(i - 2)) * 24, 48)).join("");
  const diam = (x, y) => `<g transform="translate(${x} ${y})"><path d="M0 -50 L76 0 L0 50 L-76 0Z" fill="#ffdf00"/><path d="M0 -50 L76 0 L0 50 L-76 0Z" fill="url(#silk)"/><circle r="24" fill="#002776"/><circle r="24" fill="none" stroke="#fff" stroke-width="3"/></g>`;
  out("selecao", `<rect x="26" y="26" width="${W - 52}" height="${H - 52}" rx="40" fill="none" stroke="#009c3b" stroke-width="16"/><rect x="46" y="46" width="${W - 92}" height="${H - 92}" rx="26" fill="none" stroke="#ffdf00" stroke-width="5"/>`
    + diam(90, 90) + diam(W - 90, 90) + diam(90, H - 90) + diam(W - 90, H - 90) + metal(stars) + ball(W / 2, H - 190, 135));
}

// 4. Tricolor: listras vermelha, branca e preta, estrelas e bola
{
  const bands = (x, cols) => cols.map((c, i) => `<rect x="${x + i * 14}" y="0" width="14" height="${H}" fill="${c}"/>`).join("");
  out("tricolor", bands(0, ["#e30613", "#ffffff", "#0b0b0b"]) + bands(W - 42, ["#0b0b0b", "#ffffff", "#e30613"])
    + `<rect x="42" y="0" width="3" height="${H}" fill="#d8b36a"/><rect x="${W - 45}" y="0" width="3" height="${H}" fill="#d8b36a"/>`
    + metal(corners(78, .8, 200) + [0, 1, 2].map(i => star(W / 2 + (i - 1) * 130, 130 + (i === 1 ? -22 : 0), i === 1 ? 58 : 44)).join(""))
    + ball(W / 2, H - 190, 135));
}

// 5. Troféu: taça entre ramos de louro e estrelas
out("trofeu", metal(corners(64, .9, 240) + [0, 1, 2, 3, 4].map(i => star(W / 2 + (i - 2) * 96, 110 + Math.abs(i - 2) * 18, i === 2 ? 42 : 32)).join("")
  + laurelPair(W / 2, H - 440, 290))
  + trophy(W / 2, H - 330, 1.35));

// 6. Selo: medalhão imponente com fitas
out("selo", metal(corners(64) + sides() + line(`M${W / 2 - 440} 74 H${W / 2 - 230} M${W / 2 + 230} 74 H${W / 2 + 440}`, 3)) + seal(W / 2, H - 500, 215));

// 7. Vitral: janela gótica em arco ogival com rosácea
{
  const ax = 110, aw = W - 220, top = 360, bottom = H - 360, cx = W / 2, spring = top + aw * .62; // altura onde o arco começa
  const R = aw * 0.98; // raio do arco ogival
  const arch = (i) => { const l = ax + i, r = ax + aw - i; return `M${l} ${bottom - i} V${spring} A${R - i} ${R - i} 0 0 1 ${cx} ${top + i} A${R - i} ${R - i} 0 0 1 ${r} ${spring} V${bottom - i}Z`; };
  const quat = (x, y, r) => `<g transform="translate(${x} ${y})">${[0, 90, 180, 270].map(a => `<circle transform="rotate(${a})" cx="0" cy="${-r * .52}" r="${r * .5}" fill="none" stroke="${GOLD}" stroke-width="5"/>`).join("")}<circle r="${r * .2}" fill="${GOLD}"/></g>`;
  const crock = (x, y, dir) => `<g transform="translate(${x} ${y}) scale(${dir} 1)">${line("M0 0 C6 -40 18 -70 40 -90", 5)}${line("M0 -50 C16 -54 28 -48 34 -34", 4)}${dot(40, -92, 6)}</g>`;
  out("vitral", `<path fill-rule="evenodd" fill="#071a33" fill-opacity=".95" d="M0 0H${W}V${H}H0Z ${arch(0)}"/>` + metal(`<path d="${arch(0)}" fill="none" stroke="${GOLD}" stroke-width="8"/><path d="${arch(20)}" fill="none" stroke="${GOLD}" stroke-width="3"/>`
    + quat(cx, 190, 120) + `<circle cx="${cx}" cy="190" r="132" fill="none" stroke="${GOLD}" stroke-width="5"/><circle cx="${cx}" cy="190" r="146" fill="none" stroke="${GOLD}" stroke-width="2.5"/>`
    + [-1, 1].map(d => quat(cx + d * 330, 250, 50) + diamond(cx + d * 250, 120, 12)).join("")
    + quat(cx, H - 190, 100) + `<circle cx="${cx}" cy="${H - 190}" r="112" fill="none" stroke="${GOLD}" stroke-width="4"/>`
    + [-1, 1].map(d => line(`M${cx + d * 150} ${H - 190} H${cx + d * 380}`, 3) + diamond(cx + d * 400, H - 190, 9)).join("")));
}

// 8. Brasão: contorno de escudo (sem figuras de clubes) com coroa e ramos de louro
{
  const sh = (i) => `M${-170 + i} ${-210 + i} H${170 - i} V${40} C${170 - i} ${160 - i * .4} ${96 - i * .5} ${232 - i * .6} 0 ${290 - i} C${-96 + i * .5} ${232 - i * .6} ${-170 + i} ${160 - i * .4} ${-170 + i} 40Z`;
  const cx = W / 2, cy = H - 470, sc = 1.35;
  const place = (inner) => T(cx, cy, sc, 0, inner);
  out("brasao", metal(place(`<path d="${sh(0)}" fill="none" stroke="${GOLD}" stroke-width="12" stroke-linejoin="round"/><path d="${sh(18)}" fill="none" stroke="${GOLD}" stroke-width="4"/><path d="${sh(34)}" fill="none" stroke="${GOLD}" stroke-width="2"/>`
    + [[-170, -210], [170, -210], [-170, 40], [170, 40]].map(([a, b]) => `<circle cx="${a}" cy="${b}" r="13" fill="${GOLD}"/>`).join("")
    + `<circle cx="0" cy="292" r="14" fill="${GOLD}"/>`)) + place([[-170, -210], [170, -210], [-170, 40], [170, 40]].map(([a, b]) => gem(a, b, 6, "ice")).join(""))
    + metal(laurelPair(cx, H - 520, 330))
    + crown(cx, H - 760, .52) + metal(corners(64, .9, 240) + line(`M${W / 2 - 300} 74 H${W / 2 + 300}`, 3) + diamond(W / 2, 74, 14)));
}
console.log("Molduras geradas:", readdirSync("public/frames").join(", "));

// ícone da moldura de câmera (a moldura em si é desenhada no navegador, com data e hora em tempo real)
writeFileSync("public/frames/thumb-camcorder.svg", `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><rect width="96" height="96" fill="#0b2442"/><g fill="none" stroke="#f5efdf" stroke-width="4" stroke-linecap="square"><path d="M14 30V14H30M66 14H82V30M82 66V82H66M30 82H14V66"/></g><circle cx="26" cy="26" r="4.5" fill="#e5483c"/><rect x="50" y="22" width="26" height="4" rx="2" fill="#f5efdf"/><rect x="58" y="30" width="18" height="4" rx="2" fill="#f5efdf" opacity=".7"/></svg>\n`);
