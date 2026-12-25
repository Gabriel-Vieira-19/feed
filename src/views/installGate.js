import { config, splitEventTitle } from "../config.js";
import { escapeHtml } from "../lib/utils.js";
import { icons } from "../ui/icons.js";

/*
  iPhone: o app da tela inicial tem armazenamento próprio, separado do Safari. Quem entra no Safari e
  depois instala precisaria entrar de novo. Por isso, no Safari, o primeiro passo é adicionar à tela
  inicial; o nome só é pedido dentro do app instalado.
*/

const shareIcon = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V4"/><path d="m8 8 4-4 4 4"/><path d="M6 11H5a1 1 0 0 0-1 1v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7a1 1 0 0 0-1-1h-1"/></svg>`;
const plusIcon = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/></svg>`;

export function renderInstallGate(root, { onContinue }) {
  const { name, number } = splitEventTitle();
  const notSafari = /crios|fxios|edgios|opios/i.test(navigator.userAgent);
  root.innerHTML = `
    <main class="welcome">
      <div>
        ${number ? `<div class="numeral" aria-hidden="true">${escapeHtml(number)}</div>` : ""}
        <div class="welcome-brand"><span class="brand-mark" aria-hidden="true"></span><span>${escapeHtml(config.appName)}</span></div>
        <h1 class="display" style="margin-top:.9rem">Primeiro, adicione à tela inicial</h1>
        <p>No iPhone, o app só guarda seu nome e suas fotos se você entrar <b>pelo ícone</b>. Faça isso agora, antes de entrar na festa:</p>
      </div>
      <div>
        <ol class="install-steps">
          <li><span class="install-ico">${shareIcon}</span><span>Toque em <b>Compartilhar</b> ${notSafari ? "no navegador" : "na barra do Safari"}.</span></li>
          <li><span class="install-ico">${plusIcon}</span><span>Escolha <b>Adicionar à Tela de Início</b> e toque em <b>Adicionar</b>.</span></li>
          <li><span class="install-ico">${icons.check || "✓"}</span><span>Feche o navegador e <b>abra o ${escapeHtml(config.appName)} pelo ícone novo</b>. Lá você escreve seu nome.</span></li>
        </ol>
        ${notSafari ? `<p class="install-note">Se não achar essa opção, abra este endereço no Safari e repita.</p>` : ""}
      </div>
      <div>
        <button class="btn btn-ghost btn-block" type="button" data-continue>Continuar no navegador mesmo assim</button>
        <p class="install-note" style="margin-top:.6rem">Se continuar aqui e adicionar o app depois, ele vai pedir seu nome de novo.</p>
      </div>
    </main>`;
  root.querySelector("[data-continue]").addEventListener("click", onContinue);
}
