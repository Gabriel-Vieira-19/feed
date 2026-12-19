import { escapeHtml } from "../lib/utils.js";
import { icons } from "./icons.js";
import { toast } from "./toast.js";

/*
  Primeira vez no app: 1) cartão flutuante pedindo a câmera, 2) tutorial em etapas (dá para pular).
  Os dois só aparecem uma vez por aparelho; o tutorial pode ser reaberto pela Ajuda.
*/

const TOUR_KEY = "feed_tour_done_v1";
const CAMERA_KEY = "feed_camera_card_v1";

const read = key => { try { return localStorage.getItem(key); } catch { return null; } };
const write = key => { try { localStorage.setItem(key, "1"); } catch { /* sem armazenamento */ } };

const steps = [
  { title: "Bem-vindo à festa!", text: "Em poucos passos você aprende a tirar fotos, montar colagens e curtir o que a galera posta.", target: null },
  { title: "Feed", text: "Aqui aparece tudo o que as pessoas publicaram. Toque no coração para curtir.", target: '[data-tab="feed"]' },
  { title: "Câmera", text: "Toque neste botão dourado para tirar fotos e gravar boomerangs, com filtros e efeitos. Com pouca luz, ligue o flash (raio) ou use o botão Nativa, que abre a câmera do celular. Pode tirar com o celular deitado também.", target: "[data-open-camera]" },
  { title: "Colagens", text: "Monte uma colagem com várias fotos. Você tira na hora ou usa fotos que já tirou aqui no app.", target: '[data-tab="collage"]' },
  { title: "Meus cliques", text: "Suas publicações e seus rascunhos ficam aqui. Dá para guardar uma foto sem publicar e postar depois.", target: '[data-tab="mine"]' },
  { title: "Perfil", text: "Troque seu nome, veja suas curtidas e escolha quais avisos quer receber.", target: "[data-tab-profile]" },
  { title: "Dúvidas?", text: "Toque no botão de interrogação no topo a qualquer hora para ver o passo a passo completo.", target: "[data-help]" },
];

let tourEl = null;
let lit = null;

function highlight(selector) {
  lit?.classList.remove("tour-highlight");
  lit = selector ? document.querySelector(selector) : null;
  lit?.classList.add("tour-highlight");
}

export function startTour() {
  if (tourEl) return;
  let index = 0;
  tourEl = document.createElement("div");
  tourEl.className = "float-card tour-card";
  tourEl.setAttribute("role", "dialog");
  tourEl.setAttribute("aria-label", "Tutorial");
  document.body.appendChild(tourEl);

  const end = () => {
    write(TOUR_KEY);
    highlight(null);
    tourEl?.remove();
    tourEl = null;
  };

  function render() {
    const step = steps[index];
    const last = index === steps.length - 1;
    highlight(step.target);
    tourEl.innerHTML = `
      <div class="tour-dots" aria-hidden="true">${steps.map((_, i) => `<i class="${i === index ? "on" : ""}"></i>`).join("")}</div>
      <h2>${escapeHtml(step.title)}</h2>
      <p>${escapeHtml(step.text)}</p>
      <div class="tour-actions">
        ${last ? "" : `<button class="btn btn-ghost btn-small" type="button" data-skip>Pular</button>`}
        ${index > 0 ? `<button class="btn btn-ghost btn-small" type="button" data-back>Voltar</button>` : ""}
        <button class="btn btn-primary btn-small" type="button" data-next>${last ? "Começar" : "Próximo"}</button>
      </div>`;
    tourEl.querySelector("[data-skip]")?.addEventListener("click", end);
    tourEl.querySelector("[data-back]")?.addEventListener("click", () => { index -= 1; render(); });
    tourEl.querySelector("[data-next]").addEventListener("click", () => { if (last) end(); else { index += 1; render(); } });
  }
  render();
}

/** Cartão flutuante que pede a câmera. Resolve quando a pessoa escolhe (permitir ou agora não). */
function askCamera() {
  return new Promise(async resolve => {
    let state = "prompt";
    try { state = (await navigator.permissions?.query({ name: "camera" }))?.state || "prompt"; } catch { /* Safari não informa */ }
    if (state === "granted" || !navigator.mediaDevices?.getUserMedia) return resolve();

    write(CAMERA_KEY);
    const card = document.createElement("div");
    card.className = "float-card camera-card";
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-label", "Permissão da câmera");
    const blocked = state === "denied";
    card.innerHTML = `
      <div class="float-icon">${icons.camera}</div>
      <h2>${blocked ? "A câmera está bloqueada" : "Liberar a câmera"}</h2>
      <p>${blocked
        ? "Para tirar fotos, libere a câmera: toque no cadeado ao lado do endereço do site, escolha Câmera e marque Permitir. Depois recarregue a página."
        : "Para tirar fotos, gravar boomerangs e montar colagens, o app precisa usar a câmera. Ela só fica ligada enquanto você está na câmera do app, e nada é publicado sem você querer."}</p>
      <div class="tour-actions">
        <button class="btn btn-ghost btn-small" type="button" data-later>${blocked ? "Entendi" : "Agora não"}</button>
        ${blocked ? "" : `<button class="btn btn-primary btn-small" type="button" data-allow>Permitir câmera</button>`}
      </div>`;
    document.body.appendChild(card);
    const done = () => { card.remove(); resolve(); };
    card.querySelector("[data-later]").addEventListener("click", done);
    card.querySelector("[data-allow]")?.addEventListener("click", async event => {
      event.currentTarget.disabled = true;
      event.currentTarget.textContent = "Aguardando";
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        stream.getTracks().forEach(track => track.stop());
        toast("Câmera liberada");
      } catch (error) {
        toast(error?.name === "NotAllowedError" ? "A câmera não foi liberada. Você pode liberar depois nas configurações do navegador." : "Não foi possível abrir a câmera agora.", "error", 5000);
      }
      done();
    });
  });
}

/** Chama uma vez ao entrar no feed: câmera primeiro, depois o tutorial. */
export async function runFirstTime() {
  if (!read(CAMERA_KEY)) await askCamera();
  if (!read(TOUR_KEY)) startTour();
}
