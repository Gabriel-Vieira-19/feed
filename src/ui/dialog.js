import { escapeHtml } from "../lib/utils.js";

/* Janelas no estilo do app, no lugar de confirm()/prompt() do navegador. */

export function openModal(html, { label = "Janela" } = {}) {
  const backdrop = document.createElement("div");
  backdrop.className = "modal-backdrop";
  backdrop.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-label="${escapeHtml(label)}">${html}</div>`;
  document.body.appendChild(backdrop);
  const previous = document.activeElement;
  const close = () => {
    backdrop.remove();
    document.removeEventListener("keydown", onKey, true);
    previous?.focus?.();
  };
  const onKey = event => { if (event.key === "Escape") { event.stopPropagation(); backdrop.dispatchEvent(new Event("dismiss")); } };
  document.addEventListener("keydown", onKey, true);
  backdrop.addEventListener("click", event => { if (event.target === backdrop) backdrop.dispatchEvent(new Event("dismiss")); });
  return { backdrop, modal: backdrop.firstElementChild, close };
}

/** Resolve true ao confirmar, false ao cancelar ou fechar. */
export function confirmDialog({ title, message = "", confirmLabel = "Confirmar", cancelLabel = "Cancelar", danger = false }) {
  return new Promise(resolve => {
    const { backdrop, modal, close } = openModal(`
      <h2>${escapeHtml(title)}</h2>
      ${message ? `<p>${escapeHtml(message)}</p>` : ""}
      <div class="modal-actions">
        <button class="btn btn-ghost" type="button" data-no>${escapeHtml(cancelLabel)}</button>
        <button class="btn ${danger ? "btn-alert" : "btn-primary"}" type="button" data-yes>${escapeHtml(confirmLabel)}</button>
      </div>`, { label: title });
    const done = value => { close(); resolve(value); };
    modal.querySelector("[data-yes]").addEventListener("click", () => done(true));
    modal.querySelector("[data-no]").addEventListener("click", () => done(false));
    backdrop.addEventListener("dismiss", () => done(false));
    modal.querySelector("[data-yes]").focus();
  });
}
