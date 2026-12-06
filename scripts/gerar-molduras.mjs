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
  <stop offset="0" stop-color="#fff3c9"/><stop offset=".28" stop-color="#e3bd6c"/><stop offset=".55" stop-color="#a97a2c"/><stop offset=".8" stop-color="#e9cf93"/><stop offset="1" stop-color="#8f6420"/>
</linearGradient>
<filter id="metal" x="0" y="0" width="${W}" height="${H}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
  <feGaussianBlur in="SourceAlpha" stdDeviation="2.4" result="b"/>
  <feSpecularLighting in="b" surfaceScale="5" specularConstant="1.25" specularExponent="26" lighting-color="#fff4cc" result="s"><feDistantLight azimuth="225" elevation="48"/></feSpecularLighting>
  <feComposite in="s" in2="SourceAlpha" operator="in" result="si"/>
  <feComposite in="SourceGraphic" in2="si" operator="arithmetic" k1="0" k2="1" k3=".95" k4="0" result="lit"/>
  <feDropShadow in="lit" dx="3" dy="6" stdDeviation="4.5" flood-color="#000" flood-opacity=".55"/>
</filter>
<radialGradient id="ruby" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#ff9a9a"/><stop offset=".45" stop-color="#d4202e"/><stop offset="1" stop-color="#5c0610"/></radialGradient>
<radialGradient id="sapphire" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#a8c8ff"/><stop offset=".45" stop-color="#1f56c4"/><stop offset="1" stop-color="#071f55"/></radialGradient>
<radialGradient id="emerald" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#9af0c0"/><stop offset=".45" stop-color="#139a5a"/><stop offset="1" stop-color="#03391f"/></radialGradient>
<radialGradient id="pearl" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff"/><stop offset=".6" stop-color="#e9e2d2"/><stop offset="1" stop-color="#9d968a"/></radialGradient>
<radialGradient id="ballShade" cx=".34" cy=".3" r=".85"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".5"/></radialGradient>
<radialGradient id="ground" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#000" stop-opacity=".55"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
<linearGradient id="beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff8dc" stop-opacity=".55"/><stop offset="1" stop-color="#fff8dc" stop-opacity="0"/></linearGradient>
<linearGradient id="silk" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".25"/><stop offset=".5" stop-color="#fff" stop-opacity=".18"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></linearGradient>`;

const metal = (inner) => `<g filter="url(#metal)">${inner}</g>`;
const T = (x, y, s = 1, r = 0, inner = "") => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})">${inner}</g>`;
const line = (d, w = 4) => `<path d="${d}" fill="none" stroke="${GOLD}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const fill = (d) => `<path d="${d}" fill="${GOLD}"/>`;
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
function crown(x, y, s = 1) {
  const body = "M14 150 L0 36 L72 96 L112 14 L150 88 L188 14 L228 96 L300 36 L286 150Z";
  const band = "M10 148 H290 V196 Q150 214 10 196Z";
  const arch = line("M24 40 Q150 -60 276 40", 8);
  const orbs = [[0, 30], [112, 8], [188, 8], [300, 30], [150, -46]].map(([a, b]) => `<circle cx="${a}" cy="${b}" r="15" fill="${GOLD}"/>`).join("");
  const place = (inner) => T(x - 150 * s, y - 100 * s, s, 0, inner);
  return metal(place(`${fill(band)}${fill(body)}${arch}${orbs}${star(150, -74, 20)}`))
    + place(`<path d="M24 160 H276" stroke="#5b3b0b" stroke-width="2" opacity=".5"/>${gem(150, 172, 17, "ruby")}${gem(84, 170, 13, "sapphire")}${gem(216, 170, 13, "emerald")}${gem(34, 168, 9, "pearl")}${gem(266, 168, 9, "pearl")}${gem(150, 112, 11, "ruby")}${gem(112, 56, 7, "pearl")}${gem(188, 56, 7, "pearl")}`);
}
function cross(x, y, s = 1) {
  const arm = "M-34 -34 L-34 -130 Q0 -152 34 -130 L34 -34 L130 -34 Q152 0 130 34 L34 34 L34 130 Q0 152 -34 130 L-34 34 L-130 34 Q-152 0 -130 -34Z";
  const place = (inner) => T(x, y, s, 0, inner);
  return metal(place(`${fill(arm)}${[[0, -156], [0, 156], [-156, 0], [156, 0]].map(([a, b]) => `<circle cx="${a}" cy="${b}" r="13" fill="${GOLD}"/>`).join("")}`))
    + place(`<path d="M0 -118 V118 M-118 0 H118" stroke="#6b4710" stroke-width="3" opacity=".45"/>${gem(0, 0, 26, "ruby")}${[[0, -92], [0, 92], [-92, 0], [92, 0]].map(([a, b]) => gem(a, b, 10, "pearl")).join("")}${[[0, -152], [0, 152], [-152, 0], [152, 0]].map(([a, b]) => gem(a, b, 6, "sapphire")).join("")}`);
}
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
// ramo de louro: folhas ao longo de um arco
function laurel(cx, cy, R, from, to, flip = 1) {
  let leaves = "";
  const n = 11;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), a = (from + (to - from) * t) * Math.PI / 180;
    const px = cx + Math.cos(a) * R * flip, py = cy + Math.sin(a) * R;
    const ang = (Math.atan2(Math.sin(a), Math.cos(a) * flip) * 180) / Math.PI;
    for (const side of [-1, 1]) leaves += `<path transform="translate(${px.toFixed(1)} ${py.toFixed(1)}) rotate(${(ang + 90 + side * 42).toFixed(1)}) scale(${(1.05 - t * .35).toFixed(2)})" d="M0 0 C12 -20 34 -22 48 -9 C30 1 12 10 0 0Z" fill="${GOLD}"/>`;
  }
  const a0 = from * Math.PI / 180, a1 = to * Math.PI / 180;
  const stem = `<path d="M${cx + Math.cos(a0) * R * flip} ${cy + Math.sin(a0) * R} A${R} ${R} 0 0 ${flip > 0 ? 1 : 0} ${cx + Math.cos(a1) * R * flip} ${cy + Math.sin(a1) * R}" fill="none" stroke="${GOLD}" stroke-width="5" stroke-linecap="round"/>`;
  return stem + leaves;
}
function seal(x, y, R = 150) {
  const place = (inner) => T(x, y, 1, 0, inner);
  let scallops = "", leaves = "";
  for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2; scallops += `<circle cx="${(Math.cos(a) * R).toFixed(1)}" cy="${(Math.sin(a) * R).toFixed(1)}" r="${(R * .12).toFixed(1)}" fill="${GOLD}"/>`; }
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2, rr = R * .7; leaves += `<path transform="translate(${(Math.cos(a) * rr).toFixed(1)} ${(Math.sin(a) * rr).toFixed(1)}) rotate(${((a * 180) / Math.PI + 180).toFixed(1)}) scale(${(R / 150).toFixed(2)})" d="M0 0 C8 -14 24 -16 34 -6 C22 2 8 8 0 0Z" fill="${GOLD}"/>`; }
  const tails = `<path d="M-70 ${R * .55} L-126 ${R * 1.75} L-82 ${R * 1.6} L-58 ${R * 1.92} L-8 ${R * .8}Z" fill="#d4202e"/><path d="M70 ${R * .55} L126 ${R * 1.75} L82 ${R * 1.6} L58 ${R * 1.92} L8 ${R * .8}Z" fill="#f5f2ea"/><path d="M-70 ${R * .55} L-126 ${R * 1.75} L-82 ${R * 1.6} L-58 ${R * 1.92} L-8 ${R * .8}Z M70 ${R * .55} L126 ${R * 1.75} L82 ${R * 1.6} L58 ${R * 1.92} L8 ${R * .8}Z" fill="url(#silk)"/>`;
  return place(tails)
    + metal(place(`<circle r="${R}" fill="${GOLD}"/>${scallops}<circle r="${R * .86}" fill="none" stroke="#5b3b0b" stroke-width="3" opacity=".4"/><circle r="${R * .78}" fill="none" stroke="${GOLD}" stroke-width="10"/>${leaves}<circle r="${R * .54}" fill="${GOLD}"/>`))
    + place(`<circle r="${R * .47}" fill="#0a2447"/><circle r="${R * .47}" fill="none" stroke="#f0dba3" stroke-width="3"/>`)
    + metal(place(star(0, 2, R * .36, R * .15)))
    + place(gem(0, 2, R * .07, "ruby"));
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

// 1. Realeza: coroa grande no topo, filigranas
out("realeza", metal(corners(64) + sides() + line(`M${W / 2 - 400} 74 H${W / 2 - 200} M${W / 2 + 200} 74 H${W / 2 + 400}`, 3) + diamond(W / 2 - 420, 74, 9) + diamond(W / 2 + 420, 74, 9)
  + line(`M${W / 2 - 300} ${H - 74} H${W / 2 + 300}`, 3) + diamond(W / 2, H - 74, 14) + dot(W / 2 - 330, H - 74, 5) + dot(W / 2 + 330, H - 74, 5)) + crown(W / 2, 240, 1.3));

// 2. Cruz: cruz ornamentada no topo
out("cruz", metal(corners(64) + sides() + line(`M${W / 2 - 440} 74 H${W / 2 - 230} M${W / 2 + 230} 74 H${W / 2 + 440}`, 3) + diamond(W / 2 - 460, 74, 9) + diamond(W / 2 + 460, 74, 9)
  + line(`M${W / 2 - 300} ${H - 74} H${W / 2 + 300}`, 3) + diamond(W / 2, H - 74, 14)) + cross(W / 2, 215, .85));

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
  + laurel(W / 2, H - 160, 330, 200, 300, 1) + laurel(W / 2, H - 160, 330, 200, 300, -1))
  + trophy(W / 2, H - 330, 1.35));

// 6. Selo: medalhão elaborado com fitas
out("selo", metal(corners(64) + sides() + line(`M${W / 2 - 440} 74 H${W / 2 - 230} M${W / 2 + 230} 74 H${W / 2 + 440}`, 3)) + seal(W / 2, H - 470, 230));

// 7. Campo: linhas, bandeirinhas e bola
{
  const L = (d) => `<path d="${d}" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".92"/>`;
  const pw = 560, ph = 230, gw = 250, gh = 90, m = 70;
  const net = (x, y, w, h) => { let n = ""; for (let i = 1; i < 12; i++) n += `<path d="M${x + (w / 12) * i} ${y} V${y + h}" stroke="#fff" stroke-width="2" opacity=".55"/>`; for (let j = 1; j < 4; j++) n += `<path d="M${x} ${y + (h / 4) * j} H${x + w}" stroke="#fff" stroke-width="2" opacity=".55"/>`; return n; };
  out("campo", L(`M${m} ${m} H${W - m} V${H - m} H${m}Z`) + L(`M${W / 2 - pw / 2} ${m} V${m + ph} H${W / 2 + pw / 2} V${m}`) + L(`M${W / 2 - 110} ${m + ph} A110 110 0 0 0 ${W / 2 + 110} ${m + ph}`)
    + L(`M${W / 2 - gw / 2} ${m} V${m + gh} H${W / 2 + gw / 2} V${m}`) + net(W / 2 - gw / 2, m, gw, gh)
    + L(`M${W / 2 - pw / 2} ${H - m} V${H - m - ph} H${W / 2 + pw / 2} V${H - m}`) + L(`M${W / 2 - 110} ${H - m - ph} A110 110 0 0 1 ${W / 2 + 110} ${H - m - ph}`)
    + L(`M${W / 2 - gw / 2} ${H - m} V${H - m - gh} H${W / 2 + gw / 2} V${H - m}`) + net(W / 2 - gw / 2, H - m - gh, gw, gh)
    + L(`M${m} ${H / 2 - 190} A190 190 0 0 1 ${m} ${H / 2 + 190}`) + L(`M${W - m} ${H / 2 - 190} A190 190 0 0 0 ${W - m} ${H / 2 + 190}`)
    + flag(m, m + 190, "#ffdf00", 1) + flag(W - m, m + 190, "#009c3b", -1) + flag(m, H - m, "#009c3b", 1) + flag(W - m, H - m, "#ffdf00", -1)
    + ball(W - 250, H - 250, 80));
}

// 8. Estádio: refletores, feixes de luz e placas com as camisas 10 e 19
out("estadio", floodlight(120, 150, 1) + floodlight(W - 120, 150, -1)
  + metal([0, 1, 2].map(i => star(W / 2 + (i - 1) * 110, 110 + (i === 1 ? -18 : 0), i === 1 ? 46 : 34)).join(""))
  + plate(200, H - 250, 10, 1.5) + plate(W - 200, H - 250, 19, 1.5) + ball(W / 2, H - 200, 135));
console.log("Molduras geradas:", readdirSync("public/frames").join(", "));

// ícone da moldura de câmera (a moldura em si é desenhada no navegador, com data e hora em tempo real)
writeFileSync("public/frames/thumb-camcorder.svg", `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><rect width="96" height="96" fill="#0b2442"/><g fill="none" stroke="#f5efdf" stroke-width="4" stroke-linecap="square"><path d="M14 30V14H30M66 14H82V30M82 66V82H66M30 82H14V66"/></g><circle cx="26" cy="26" r="4.5" fill="#e5483c"/><rect x="50" y="22" width="26" height="4" rx="2" fill="#f5efdf"/><rect x="58" y="30" width="18" height="4" rx="2" fill="#f5efdf" opacity=".7"/></svg>\n`);
