import { isIos, isStandalone } from "../lib/push.js";
import { icons } from "./icons.js";

/*
  Card "adicione à tela inicial". Android: botão que abre o atalho do navegador.
  iPhone/iPad: o sistema não permite atalho automático, então mostra o passo a passo.
*/

const DISMISS_KEY = "feed_install_dismissed_v1";
const INSTALLED_KEY = "feed_install_done_v1";
const QUIET_MS = 3 * 24 * 3600 * 1000; // depois de "agora não", espera 3 dias

let deferred = null;
// O navegador dispara este evento cedo: guardamos para usar quando o card aparecer.
window.addEventListener("beforeinstallprompt", event => { event.preventDefault(); deferred = event; });
window.addEventListener("appinstalled", () => { deferred = null; write(INSTALLED_KEY, "1"); document.querySelector(".install-card")?.remove(); });

const read = key => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key, value) => { try { localStorage.setItem(key, value); } catch { /* sem armazenamento */ } };

const isAndroid = () => /android/i.test(navigator.userAgent);
const isMobile = () => isIos() || isAndroid();

function shouldShow() {
  if (!isMobile() || isStandalone() || read(INSTALLED_KEY)) return false;
  const last = Number(read(DISMISS_KEY) || 0);
  return !last || Date.now() - last > QUIET_MS;
}

const shareIcon = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V4"/><path d="m8 8 4-4 4 4"/><path d="M6 11H5a1 1 0 0 0-1 1v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7a1 1 0 0 0-1-1h-1"/></svg>`;
const plusIcon = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/></svg>`;
const dotsIcon = `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="12" cy="19" r="1.8"/></svg>`;

function iosSteps() {
  const notSafari = /crios|fxios|edgios|opios/i.test(navigator.userAgent);
  return `
    <ol class="install-steps">
      <li><span class="install-ico">${shareIcon}</span><span>Toque no botão <b>Compartilhar</b> ${notSafari ? "do navegador" : "na barra do Safari"}.</span></li>
      <li><span class="install-ico">${plusIcon}</span><span>Role a lista e toque em <b>Adicionar à Tela de Início</b>.</span></li>
      <li><span class="install-ico">${icons.check || "✓"}</span><span>Toque em <b>Adicionar</b>, no canto de cima. Pronto: abra pelo ícone novo.</span></li>
    </ol>
    ${notSafari ? `<p class="install-note">Se não achar essa opção, abra este endereço no Safari e repita.</p>` : ""}`;
}

function androidManualSteps() {
  return `
    <ol class="install-steps">
      <li><span class="install-ico">${dotsIcon}</span><span>Toque nos <b>três pontinhos</b> do navegador.</span></li>
      <li><span class="install-ico">${plusIcon}</span><span>Escolha <b>Adicionar à tela inicial</b> (ou <b>Instalar app</b>).</span></li>
    </ol>`;
}

export function showInstallCard() {
  if (!shouldShow() || document.querySelector(".install-card")) return;

  const ios = isIos();
  const card = document.createElement("div");
  card.className = "float-card install-card";
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-label", "Adicionar à tela inicial");
  const render = () => {
    const canPrompt = !ios && !!deferred;
    card.innerHTML = `
      <div class="float-icon">${plusIcon}</div>
      <h2>Adicione à tela inicial</h2>
      <p>Adicionando o app à tela inicial você tem uma <b>experiência melhor</b>: abre em tela cheia, mais rápido, e ainda recebe os avisos de novas publicações e curtidas.</p>
      ${ios ? iosSteps() : canPrompt ? "" : androidManualSteps()}
      <div class="tour-actions">
        <button class="btn btn-ghost btn-small" type="button" data-later>${ios ? "Entendi" : "Agora não"}</button>
        ${canPrompt ? `<button class="btn btn-primary btn-small" type="button" data-add>Adicionar à tela inicial</button>` : ""}
      </div>`;
    card.querySelector("[data-later]").addEventListener("click", () => { write(DISMISS_KEY, String(Date.now())); card.remove(); });
    card.querySelector("[data-add]")?.addEventListener("click", async event => {
      event.currentTarget.disabled = true;
      try {
        deferred.prompt();
        const { outcome } = await deferred.userChoice;
        deferred = null;
        if (outcome === "accepted") write(INSTALLED_KEY, "1"); else write(DISMISS_KEY, String(Date.now()));
        card.remove();
      } catch {
        deferred = null; render(); // se o atalho automático falhar, mostra o passo a passo
      }
    });
  };
  render();
  document.body.appendChild(card);
}

/** Espera o cartão da câmera e o tutorial terminarem (para não empilhar) e então mostra o convite. */
export function offerInstallLater() {
  if (!shouldShow()) return;
  let tries = 0;
  const timer = setInterval(() => {
    tries += 1;
    if (!document.querySelector(".float-card:not(.install-card)") && !document.querySelector(".studio")) {
      clearInterval(timer);
      setTimeout(showInstallCard, 500);
    } else if (tries > 400) clearInterval(timer);
  }, 1200);
}
