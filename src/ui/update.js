import { applyUpdate } from "../lib/updates.js";
import { toast } from "./toast.js";

let running = false;

/**
 * Botão "Atualizar": busca a versão mais nova do app e recarrega. Se não der (sem internet), avisa e não mexe em nada.
 * button (opcional) gira enquanto trabalha.
 */
export async function manualUpdate(button = null) {
  if (running) return;
  running = true;
  button?.classList.add("is-spinning");
  button?.setAttribute("aria-busy", "true");
  toast("Atualizando o app…", "info", 2500);
  const started = await applyUpdate(); // quando dá certo, a página recarrega
  if (!started) {
    running = false;
    button?.classList.remove("is-spinning");
    button?.removeAttribute("aria-busy");
    toast(navigator.onLine ? "Não foi possível atualizar agora. Tente de novo em instantes." : "Sem internet para atualizar. Conecte-se e tente de novo.", "error", 4500);
  }
}
