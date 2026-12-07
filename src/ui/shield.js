/*
  Proteção de privacidade contra capturas casuais (só no navegador, melhor esforço).
  Navegadores não recebem um evento confiável de "screenshot". Por isso o conteúdo é borrado
  quando a página perde foco ou visibilidade (o que costuma acontecer com ferramentas de recorte),
  e ao pressionar PrintScreen / imprimir. O sistema do celular ainda pode capturar a tela sem avisar.
*/

const SHIELD_ID = "capture-protection-shield";
let hideTimer = 0;
let started = false;

function shield() {
  return document.getElementById(SHIELD_ID);
}

function show() {
  document.dispatchEvent(new Event("capture-guard"));
  window.clearTimeout(hideTimer);
  shield()?.classList.add("is-visible");
}

function hide(delay = 180) {
  window.clearTimeout(hideTimer);
  hideTimer = window.setTimeout(() => shield()?.classList.remove("is-visible"), delay);
}

function flash(duration = 1500) {
  show();
  hide(duration);
}

export function initScreenshotProtection() {
  if (started) return;
  started = true;

  const element = document.createElement("div");
  element.id = SHIELD_ID;
  element.className = "capture-protection-shield";
  element.setAttribute("aria-hidden", "true");
  document.body.appendChild(element);

  // Só reage ao foco da JANELA. Em fase de captura, blur/focus de qualquer botão ou input
  // também chegavam aqui e a película cobria a tela, engolindo o primeiro toque.
  window.addEventListener("blur", event => { if (event.target === window) show(); });
  window.addEventListener("focus", event => { if (event.target === window) hide(220); });
  window.addEventListener("pagehide", show);
  window.addEventListener("pageshow", () => hide(120));
  window.addEventListener("beforeprint", show);
  window.addEventListener("afterprint", () => hide(220));

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) show();
    else hide(220);
  }, true);

  const onKey = event => {
    if (event.key === "PrintScreen") flash(1600);
  };
  document.addEventListener("keydown", onKey, true);
  document.addEventListener("keyup", onKey, true);
  // Atalhos de captura do desktop: Cmd+Shift+3/4/5 (Mac), Win+Shift+S (Windows), Ctrl+Shift+S.
  document.addEventListener("keydown", event => {
    const shot = ["Digit3", "Digit4", "Digit5", "KeyS"].includes(event.code);
    if (shot && event.shiftKey && (event.metaKey || event.ctrlKey)) flash(2200);
  }, true);
  document.addEventListener("keydown", event => {
    if ((event.ctrlKey || event.metaKey) && String(event.key).toLowerCase() === "p") {
      event.preventDefault();
      flash(1600);
    }
  }, true);

  document.addEventListener("contextmenu", event => {
    if (event.target.closest?.("img, video, canvas, .print, .collage-editor")) event.preventDefault();
  });
  document.addEventListener("dragstart", event => {
    if (event.target.closest?.("img, video, canvas")) event.preventDefault();
  });

  if (document.hidden) show();
}
