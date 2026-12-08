import { config } from "../config.js";
import { fetchMyStats, saveProfile } from "../lib/supabase.js";
import { getPrefs, setPref, systemPermission, systemSupported } from "../lib/notify.js";
import { escapeHtml, normalizeName } from "../lib/utils.js";
import { icons } from "../ui/icons.js";
import { toast } from "../ui/toast.js";
import { openHelp } from "./help.js";
import { startTour } from "../ui/tour.js";

/* Configurações do perfil: nome, números de curtidas e avisos. */

function switchRow(id, title, text, checked) {
  return `<label class="switch-row" for="${id}"><span><b>${title}</b><small>${text}</small></span><input id="${id}" class="switch" type="checkbox" role="switch" ${checked ? "checked" : ""} /></label>`;
}

export function openProfile({ profile, onNameChanged = () => {} }) {
  const prefs = getPrefs();
  const root = document.createElement("div");
  root.className = "profile-screen";
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-modal", "true");
  root.setAttribute("aria-label", "Configurações do perfil");
  root.innerHTML = `
    <header class="profile-head">
      <button class="round-btn" type="button" data-close aria-label="Fechar">${icons.close}</button>
      <strong>Perfil</strong>
      <span style="width:2.9rem"></span>
    </header>
    <div class="profile-body">
      <div class="avatar-big" data-avatar>${escapeHtml(String(profile.display_name).trim().charAt(0).toUpperCase())}</div>
      <div class="stat-row">
        <div class="stat-pill"><b data-stat-posts>–</b><span>publicações</span></div>
        <div class="stat-pill"><b data-stat-likes>–</b><span>curtidas recebidas</span></div>
      </div>

      <form class="panel" data-form novalidate>
        <h2>Seu nome</h2>
        <p class="panel-note">Aparece nas publicações que você fizer daqui para frente.</p>
        <input class="input" data-name maxlength="${config.maxDisplayNameLength}" autocomplete="given-name" autocapitalize="words" value="${escapeHtml(profile.display_name)}" aria-label="Seu nome" />
        <div class="error-text" data-error role="alert"></div>
        <button class="btn btn-primary" type="submit">Salvar nome</button>
      </form>

      <section class="panel">
        <h2>Notificações</h2>
        ${switchRow("n-likes", "Curtidas", "Aviso quando alguém curtir uma publicação sua, com o total de curtidas.", prefs.likes)}
        ${switchRow("n-posts", "Novas publicações", "Aviso quando alguém publicar no feed.", prefs.posts)}
        <p class="panel-note" data-notify-note></p>
      </section>

      <section class="panel">
        <h2>Ajuda</h2>
        <button class="btn btn-ghost" type="button" data-help-open>Dúvidas e passo a passo</button>
        <button class="btn btn-ghost" type="button" data-tour-open>Ver o tutorial de novo</button>
      </section>

      <section class="panel">
        <h2>Privacidade</h2>
        <p class="panel-note">Suas publicações aparecem para as outras pessoas da festa, e o dono da festa tem acesso a todas elas, inclusive aos originais. Rascunhos ficam só neste aparelho.</p>
      </section>
    </div>`;
  document.body.appendChild(root);
  document.documentElement.style.overflow = "hidden";

  const close = () => {
    root.remove();
    document.documentElement.style.overflow = "";
    document.removeEventListener("keydown", onKey);
  };
  const onKey = event => { if (event.key === "Escape" && !document.querySelector(".modal-backdrop")) close(); };
  document.addEventListener("keydown", onKey);
  root.querySelector("[data-close]").addEventListener("click", close);
  root.querySelector("[data-help-open]").addEventListener("click", () => openHelp({ onTour: () => { close(); startTour(); } }));
  root.querySelector("[data-tour-open]").addEventListener("click", () => { close(); startTour(); });

  fetchMyStats(profile.id).then(stats => {
    root.querySelector("[data-stat-posts]").textContent = stats.posts;
    root.querySelector("[data-stat-likes]").textContent = stats.likes;
  }).catch(() => {
    root.querySelector("[data-stat-posts]").textContent = "0";
    root.querySelector("[data-stat-likes]").textContent = "0";
  });

  const note = root.querySelector("[data-notify-note]");
  function updateNote() {
    const anyOn = getPrefs().likes || getPrefs().posts;
    if (!systemSupported()) note.textContent = "Este navegador só mostra os avisos dentro do app, enquanto ele está aberto.";
    else if (systemPermission() === "denied") note.textContent = "As notificações do sistema estão bloqueadas neste navegador. Os avisos aparecem dentro do app, enquanto ele está aberto.";
    else note.textContent = anyOn
      ? "Os avisos chegam com o app aberto ou em segundo plano. Com o app fechado, não chega nada."
      : "Ative para ser avisado enquanto o app estiver aberto ou em segundo plano.";
  }
  updateNote();
  root.querySelector("#n-likes").addEventListener("change", async event => { await setPref("likes", event.target.checked); updateNote(); });
  root.querySelector("#n-posts").addEventListener("change", async event => { await setPref("posts", event.target.checked); updateNote(); });

  root.querySelector("[data-form]").addEventListener("submit", async event => {
    event.preventDefault();
    const input = root.querySelector("[data-name]");
    const error = root.querySelector("[data-error]");
    const clean = normalizeName(input.value);
    if (clean.length < 2) { error.textContent = "Use pelo menos 2 letras."; input.focus(); return; }
    error.textContent = "";
    const button = event.submitter || root.querySelector("[data-form] button");
    button.disabled = true;
    try {
      await saveProfile(profile.id, clean);
      profile.display_name = clean;
      root.querySelector("[data-avatar]").textContent = clean.charAt(0).toUpperCase();
      onNameChanged(clean);
      toast("Nome atualizado.");
    } catch {
      error.textContent = "Não foi possível trocar o nome agora.";
    } finally {
      button.disabled = false;
    }
  });
  return { close };
}
