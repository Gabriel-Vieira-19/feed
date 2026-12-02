import { filtrosConfig } from "../camera/filtrosConfig.js";

/*
  Painel de calibração dos efeitos (abra o app com ?calibrar=1).
  Escolha um efeito, mexa nos controles olhando o rosto na câmera e toque em "Copiar JSON".
  Cole o resultado no item correspondente de `effects` em src/camera/filtrosConfig.js.
*/
const FIELDS = [
  ["x", "Direita / esquerda (cm)", -12, 12, 0.1],
  ["y", "Cima / baixo (cm)", -25, 25, 0.1],
  ["z", "Frente / trás (cm)", -12, 14, 0.1],
  ["w", "Largura (cm)", 2, 40, 0.1],
  ["h", "Altura (cm)", 2, 40, 0.1],
  ["rot", "Inclinação (graus)", -45, 45, 1],
];

export function mountCalibration(host, studio) {
  const box = document.createElement("div");
  box.style.cssText = "position:absolute;left:.5rem;right:.5rem;top:.5rem;z-index:20;max-height:46%;overflow:auto;padding:.6rem .75rem;border-radius:12px;background:rgba(7,26,51,.92);border:1px solid rgba(216,179,106,.5);font-size:.78rem";
  host.appendChild(box);
  let state = null;
  let effectId = null;

  function build() {
    const id = studio.effectId;
    effectId = id;
    const effect = filtrosConfig.effects.find(item => item.id === id);
    const layer = effect?.layers?.[0];
    if (!layer) {
      state = null;
      box.innerHTML = "<strong>Calibração</strong><div>Escolha um efeito de rosto na lista para ajustar.</div>";
      return;
    }
    const [x, y, z] = layer.position;
    const [w, h] = layer.size;
    state = { x, y, z, w, h, rot: (layer.rotation || [])[2] || 0, base: layer };
    box.innerHTML = `<strong>Calibrando: ${effect.label}</strong>` + FIELDS.map(([k, label, min, max, step]) => `
      <label style="display:grid;grid-template-columns:9rem 1fr 3rem;gap:.4rem;align-items:center;margin:.15rem 0">
        <span>${label}</span><input type="range" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${state[k]}"><output>${state[k]}</output>
      </label>`).join("") + `<button type="button" class="btn btn-primary btn-small" data-copy style="margin-top:.4rem">Copiar JSON</button>`;
    box.querySelectorAll("input[data-k]").forEach(input => input.addEventListener("input", () => {
      state[input.dataset.k] = Number(input.value);
      input.nextElementSibling.textContent = input.value;
      studio.stage.face.tweakLayer(0, spec());
    }));
    box.querySelector("[data-copy]").addEventListener("click", async () => {
      const text = JSON.stringify({ src: state.base.src, ...spec(), behindHead: state.base.behindHead }, null, 0);
      try { await navigator.clipboard.writeText(text); } catch { window.prompt("Copie:", text); }
      box.querySelector("[data-copy]").textContent = "Copiado!";
    });
  }
  const spec = () => ({ position: [state.x, state.y, state.z], size: [state.w, state.h], rotation: [0, 0, state.rot] });

  build();
  const timer = setInterval(() => { if (studio.effectId !== effectId) build(); }, 400);
  return () => { clearInterval(timer); box.remove(); };
}
