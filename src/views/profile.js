import { config } from "../config.js";
import { fetchMyStats, saveProfile } from "../lib/supabase.js";
import { getPrefs, isPushActive, setPref, systemPermission } from "../lib/notify.js";
import { isIos, isStandalone, pushSupported } from "../lib/push.js";
import { escapeHtml, normalizeName } from "../lib/utils.js";
import { icons } from "../ui/icons.js";
import { toast } from "../ui/toast.js";
import { manualUpdate } from "../ui/update.js";
import { BUILD_ID, onUpdateAvailable } from "../lib/updates.js";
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
        ${switchRow("n-likes", "Curtidas", "Aviso no celular quando alguém curtir uma publicação sua. No app, uma bolinha aparece em Meus cliques.", prefs.likes)}
        ${switchRow("n-posts", "Novas publicações", "Aviso no celular quando alguém publicar no feed.", prefs.posts)}
        <p class="panel-note" data-notify-note></p>
      </section>

      <section class="panel">
        <h2>Aplicativo</h2>
        <p class="panel-note" data-version-note></p>
        <button class="btn btn-ghost" type="button" data-update>Atualizar o app agora</button>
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

  const versionNote = root.querySelector("[data-version-note]");
  const stopWatching = onUpdateAvailable(isNew => {
    versionNote.textContent = isNew
      ? `Tem uma versão nova do app. Toque em Atualizar para pegar (você está na ${BUILD_ID}).`
      : `Versão ${BUILD_ID}. Se alguma novidade não apareceu, toque em Atualizar.`;
  });
  root.querySelector("[data-update]").addEventListener("click", event => manualUpdate(event.currentTarget));

  const close = () => {
    stopWatching();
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
  function updateNote(result = null) {
    const anyOn = getPrefs().likes || getPrefs().posts;
    if (isIos() && !isStandalone()) note.textContent = "No iPhone, os avisos só funcionam depois de adicionar o app à tela inicial: toque em Compartilhar no Safari e depois em Adicionar à Tela de Início. Abra o app por lá e ligue os avisos de novo.";
    else if (!pushSupported()) note.textContent = "Este navegador não recebe avisos no celular. Em Meus cliques, uma bolinha ainda mostra quando chegam curtidas novas.";
    else if (systemPermission() === "denied") note.textContent = "As notificações estão bloqueadas neste navegador. Libere nas configurações do site (cadeado ao lado do endereço) e ligue de novo.";
    else if (result && !result.active && result.reason === "server") note.textContent = "Não foi possível ativar os avisos agora. Tente de novo em instantes.";
    else if (anyOn && isPushActive()) note.textContent = "Ativado. Os avisos aparecem no celular, fora do app, como qualquer notificação. Você recebe um aviso de curtida por pessoa em cada publicação.";
    else note.textContent = "Ative para receber avisos no celular, mesmo com o app fechado.";
  }
  updateNote();
  const toggle = kind => async event => {
    event.target.disabled = true;
    const { result } = await setPref(kind, event.target.checked, profile.id);
    event.target.disabled = false;
    updateNote(result);
  };
  root.querySelector("#n-likes").addEventListener("change", toggle("likes"));
  root.querySelector("#n-posts").addEventListener("change", toggle("posts"));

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
