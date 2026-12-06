// Gera as imagens do app: rosto genérico do aniversariante e ícones dos efeitos. (Molduras: scripts/gerar-molduras.mjs)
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

console.log("Imagens geradas.");
