import { config, splitEventTitle } from "../config.js";
import { escapeHtml, normalizeName } from "../lib/utils.js";

/** Tela de entrada: só pede um nome. Resolve com o nome quando o formulário é aceito. */
export function renderOnboarding(root, { prefill = "", onSubmit }) {
  const { name, number } = splitEventTitle();
  root.innerHTML = `
    <main class="welcome">
      <div>
        ${number ? `<div class="numeral" aria-hidden="true">${escapeHtml(number)}</div>` : ""}
        <div class="welcome-brand"><span class="brand-mark" aria-hidden="true"></span><span>${escapeHtml(config.appName)}</span></div>
        <h1 class="display" style="margin-top:.9rem">${escapeHtml(name || config.eventTitle)}${number ? `<span class="sr-only"> ${escapeHtml(number)}</span>` : ""}</h1>
        <p>${escapeHtml(config.eventSubtitle)}. Tire fotos, boomerangs e monte colagens. Publique no feed e curta o que a galera registrar.</p>
      </div>
      <form id="welcome-form" novalidate>
        <div class="field">
          <label for="display-name">Como podemos chamar você?</label>
          <input id="display-name" class="input" maxlength="${config.maxDisplayNameLength}" autocomplete="given-name" autocapitalize="words" placeholder="Seu nome" value="${escapeHtml(prefill)}" />
          <div id="name-error" class="error-text" role="alert"></div>
        </div>
        <div class="consent" role="group" aria-label="Antes de entrar">
          <strong>Antes de entrar, saiba que:</strong>
          <ul>
            <li>As fotos, boomerangs e colagens que você <b>publicar</b> ficam visíveis para as outras pessoas da festa, com o seu nome.</li>
            <li>O <b>dono da festa tem acesso a todas as publicações</b>, incluindo os originais.</li>
            <li>Rascunhos ficam só no seu aparelho até você publicar.</li>
          </ul>
          <label class="check"><input id="consent" type="checkbox" /><span>Entendi e quero entrar</span></label>
        </div>
        <button class="btn btn-primary btn-block" type="submit" style="margin-top:.5rem">Entrar na festa</button>
      </form>
    </main>`;

  const form = root.querySelector("#welcome-form");
  const input = root.querySelector("#display-name");
  const errorBox = root.querySelector("#name-error");

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const value = normalizeName(input.value);
    if (value.length < 2) {
      errorBox.textContent = "Escreva seu nome com pelo menos 2 letras.";
      input.focus();
      return;
    }
    if (!root.querySelector("#consent").checked) {
      errorBox.textContent = "Marque que entendeu como suas fotos serão vistas para entrar.";
      return;
    }
    const button = form.querySelector("button");
    button.disabled = true;
    button.textContent = "Entrando";
    errorBox.textContent = "";
    try {
      await onSubmit(value);
    } catch (error) {
      errorBox.textContent = error.message || "Não foi possível entrar agora. Tente de novo.";
      button.disabled = false;
      button.textContent = "Entrar na festa";
    }
  });
}
