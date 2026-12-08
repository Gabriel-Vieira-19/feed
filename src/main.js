import "./styles.css";
import { assertPublicConfig, config, splitEventTitle } from "./config.js";
import { ensureAnonymousSession, getOwnProfile, getSupabase, saveProfile, subscribeToPhotoChanges } from "./lib/supabase.js";
import { loadPendingCapture, requestPersistentStorage } from "./lib/pending-upload.js";
import { escapeHtml, normalizeName } from "./lib/utils.js";
import { icons } from "./ui/icons.js";
import { toast } from "./ui/toast.js";
import { listenForPush, notify, refreshPush } from "./lib/notify.js";
import { openProfile } from "./views/profile.js";
import { openHelp } from "./views/help.js";
import { runFirstTime, startTour } from "./ui/tour.js";
import { offerInstallLater } from "./ui/install.js";
import { watchForUpdates } from "./lib/updates.js";
import { renderOnboarding } from "./views/onboarding.js";
import { Stream } from "./views/stream.js";

const NAME_KEY = "feed_display_name";
const app = document.getElementById("app");

document.title = `${config.appName} · ${config.eventTitle}`;

function renderConfigError(missing) {
  app.innerHTML = `
    <main class="welcome">
      <div>
        <h1 class="display">Falta configurar o app</h1>
        <p>Defina estas variáveis de ambiente na Vercel e publique de novo: ${missing.map(escapeHtml).join(", ")}.</p>
      </div>
    </main>`;
}

function readStoredName() {
  try { return localStorage.getItem(NAME_KEY) || ""; } catch { return ""; }
}

function storeName(name) {
  try { localStorage.setItem(NAME_KEY, name); } catch { /* sem armazenamento local */ }
}

/* ---------- aplicativo principal ---------- */
function startApp(profile) {
  const { name, number } = splitEventTitle();
  const state = { profile, tab: "feed", mine: null };

  app.innerHTML = `
    <div class="shell">
      <header class="topbar">
        <div class="brand"><span class="brand-mark" aria-hidden="true"></span><div class="brand-text"><strong>${escapeHtml(config.appName)}</strong><span>${escapeHtml(config.eventTitle)}</span></div></div>
        <div class="top-actions"><button class="round-btn mini" type="button" data-help aria-label="Ajuda e dúvidas">${icons.help}</button>
        <button class="profile-pill" type="button" data-profile aria-label="Abrir meu perfil">${icons.user.replace("<svg", '<svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"')}<span data-profile-name>${escapeHtml(profile.display_name)}</span></button></div>
      </header>
      <div data-banner></div>
      <section data-view="feed" aria-label="Feed da festa"></section>
      <section data-view="collage" aria-label="Colagens" hidden></section>
      <section data-view="mine" aria-label="Meus cliques" hidden></section>
      <nav class="tabbar" aria-label="Navegação">
        <button class="tab" type="button" data-tab="feed" aria-current="page">${icons.feed}<span>Feed</span></button>
        <button class="tab" type="button" data-tab="collage">${icons.collage}<span>Colagens</span></button>
        <button class="shutter-open" type="button" data-open-camera aria-label="Abrir a câmera">${escapeHtml(number || "")}${number ? "" : icons.heart}</button>
        <button class="tab" type="button" data-tab="mine">${icons.heart}<span>Meus cliques</span></button>
        <button class="tab" type="button" data-tab-profile>${icons.user}<span>Perfil</span></button>
      </nav>
    </div>`;

  const views = {
    feed: app.querySelector('[data-view="feed"]'),
    collage: app.querySelector('[data-view="collage"]'),
    mine: app.querySelector('[data-view="mine"]'),
  };
  const banner = app.querySelector("[data-banner]");
  const getUserId = () => state.profile.id;

  const feed = new Stream({ root: views.feed, mode: "all", getUserId });
  feed.load(true);

  function showTab(tab) {
    state.tab = tab;
    for (const key of Object.keys(views)) views[key].hidden = key !== tab;
    app.querySelectorAll("[data-tab]").forEach(button => {
      if (button.dataset.tab === tab) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });
    if (tab === "collage" && !state.collageMounted) {
      state.collageMounted = true;
      import("./views/collage.js").then(({ mountCollageSection }) => mountCollageSection(views.collage, { getUserId, onPublished: afterPublish, onSaved: afterSaved }));
    }
    if (tab === "mine") {
      if (!state.mine) {
        state.mine = new Stream({ root: views.mine, mode: "mine", getUserId, onPublished: () => afterPublish() });
        state.mine.load(true);
      } else {
        state.mine.load(true, true);
      }
    }
    window.scrollTo({ top: 0 });
  }

  app.querySelectorAll("[data-tab]").forEach(button => button.addEventListener("click", () => showTab(button.dataset.tab)));

  function afterSaved() {
    showTab("mine");
  }

  function afterPublish() {
    showTab("feed");
    feed.load(true);
    state.mine?.load(true, true);
    banner.innerHTML = "";
  }

  /* ---------- câmera ---------- */
  let cameraOpen = false;
  async function launchCamera(restore = null) {
    if (cameraOpen) return;
    cameraOpen = true;
    try {
      const { openCamera } = await import("./views/camera.js");
      await openCamera({
        restore,
        onPublished: afterPublish,
        onSaved: afterSaved,
      });
    } catch (error) {
      console.error(error);
      toast(error.message || "Não foi possível abrir a câmera.", "error");
    } finally {
      // A tela da câmera remove a si mesma do DOM; liberamos para a próxima abertura.
      const watcher = setInterval(() => {
        if (!document.querySelector(".studio")) {
          cameraOpen = false;
          clearInterval(watcher);
        }
      }, 300);
    }
  }
  app.querySelector("[data-open-camera]").addEventListener("click", () => launchCamera());

  /* ---------- nome ---------- */
  app.querySelector("[data-help]").addEventListener("click", () => openHelp({ onTour: startTour }));
  const openMyProfile = () => openProfile({
    profile: state.profile,
    onNameChanged: clean => {
      storeName(clean);
      app.querySelector("[data-profile-name]").textContent = clean;
    },
  });
  app.querySelector("[data-profile]").addEventListener("click", openMyProfile);
  app.querySelector("[data-tab-profile]").addEventListener("click", openMyProfile);

  /* ---------- tempo real ---------- */
  let reloadTimer = 0;
  const cameraIsOpen = () => document.querySelector(".studio") !== null;
  const refreshNow = () => {
    if (document.hidden || cameraIsOpen()) return;
    feed.load(true, true);
    state.mine?.load(true, true);
  };
  const reloadSoon = () => {
    window.clearTimeout(reloadTimer);
    reloadTimer = window.setTimeout(refreshNow, 700);
  };

  subscribeToPhotoChanges(payload => {
    const row = payload.new;
    if (payload.eventType === "INSERT") {
      if (row?.user_id === state.profile.id || row?.published === false) return;
      notify("posts", "Nova publicação", `${row?.display_name || "Alguém"} publicou no feed`, `post-${row?.id}`);
      reloadSoon(); // aparece sozinho no feed, sem pedir toque
    } else if (payload.eventType === "DELETE" || row?.published === false) {
      reloadSoon();
    } else if (payload.eventType === "UPDATE" && row?.id) {
      const known = feed.photos.find(item => item.id === row.id) || state.mine?.photos.find(item => item.id === row.id);
      const before = known ? Number(known.likes_count || 0) : null;
      const now = Number(row.likes_count || 0);
      if (row.user_id === state.profile.id && before !== null && now > before) {
        notify("likes", "Nova curtida", now === 1 ? "Sua publicação recebeu 1 curtida" : `Sua publicação já tem ${now} curtidas`, `like-${row.id}`);
      }
      feed.syncLikes(row.id, Number(row.likes_count || 0));
      state.mine?.syncLikes(row.id, Number(row.likes_count || 0));
    }
  });

  /* ---------- registro que ficou pela metade ---------- */
  loadPendingCapture().then(pending => {
    if (!pending) return;
    banner.innerHTML = `<button class="banner" style="border:0;color:inherit;width:100%" type="button" data-resume>Você tem um registro que não foi publicado. Toque para continuar.</button>`;
    banner.querySelector("[data-resume]").addEventListener("click", () => {
      banner.innerHTML = "";
      launchCamera(pending);
    });
  });

  // O service worker também é o que deixa o navegador oferecer "adicionar à tela inicial".
  navigator.serviceWorker?.register("/sw.js").catch(() => {});
  listenForPush();
  refreshPush(profile.id);

  // Primeira visita: pede a câmera e mostra o tutorial.
  setTimeout(() => { runFirstTime(); offerInstallLater(); }, 900);

  // Baixa a câmera (Three.js etc.) em segundo plano para ela abrir rápido quando a pessoa tocar.
  const prefetch = () => import("./camera/CameraStudio.js").catch(() => {});
  if ("requestIdleCallback" in window) window.requestIdleCallback(prefetch, { timeout: 4000 });
  else setTimeout(prefetch, 2500);

  // Atualização automática: ao voltar para o app, a cada 20 s (caso o tempo real falhe) e quando a rede volta.
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refreshNow(); });
  window.addEventListener("online", refreshNow);
  window.setInterval(refreshNow, 20_000);
  // Versão nova do app: recarrega sozinho quando a pessoa não está usando a câmera.
  watchForUpdates({ busy: cameraIsOpen });
}

/* ---------- inicialização ---------- */
async function bootstrap() {
  if (new URLSearchParams(location.search).get("admin") === "drive") {
    const { mountAdmin } = await import("./views/admin.js");
    mountAdmin(app);
    return;
  }

  const missing = assertPublicConfig();
  if (missing.length) return renderConfigError(missing);

  requestPersistentStorage();

  let profile = null;
  const { data } = await getSupabase().auth.getSession();
  if (data.session) profile = await getOwnProfile().catch(() => null);

  if (profile) return startApp(profile);

  renderOnboarding(app, {
    prefill: readStoredName(),
    onSubmit: async displayName => {
      const session = await ensureAnonymousSession(displayName);
      storeName(normalizeName(displayName));
      startApp({ id: session.user.id, display_name: normalizeName(displayName) });
    },
  });
  return undefined;
}

bootstrap().catch(error => {
  console.error(error);
  renderConfigError([error.message || "erro ao iniciar"]);
});
