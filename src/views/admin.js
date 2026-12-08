import { config, splitEventTitle } from "../config.js";
import { escapeHtml, formatBytes } from "../lib/utils.js";
import { confirmDialog } from "../ui/dialog.js";

const KEY_STORAGE = "feed_admin_key";

function photoRow(photo) {
  const kind = photo.media_type === "boomerang" ? "boomerang" : "foto";
  const thumb = !photo.published
    ? "oculta"
    : photo.media_type === "boomerang"
      ? `<video src="/api/media?photo=${encodeURIComponent(photo.id)}" muted playsinline preload="metadata"></video>`
      : `<img src="/api/media?photo=${encodeURIComponent(photo.id)}" alt="" loading="lazy" />`;
  return `
    <article class="admin-item" data-photo="${photo.id}">
      <div class="thumb">${thumb}</div>
      <div class="meta">
        <strong>${escapeHtml(photo.display_name)}</strong>
        <small>${escapeHtml(new Date(photo.created_at).toLocaleString("pt-BR"))}</small>
        <small>${kind}, ${formatBytes(Number(photo.size_bytes || 0))}, ${Number(photo.likes_count || 0)} curtidas, ${photo.published ? "visível no feed" : "oculta do feed"}</small>
        <div class="admin-row">
          <button class="btn btn-ghost btn-small" type="button" data-action="${photo.published ? "hide" : "show"}" data-id="${photo.id}">${photo.published ? "Ocultar" : "Mostrar de novo"}</button>
          <button class="btn btn-danger btn-small" type="button" data-action="delete" data-id="${photo.id}">Excluir</button>
        </div>
      </div>
    </article>`;
}

export function mountAdmin(root) {
  const params = new URLSearchParams(location.search);
  const justConnected = params.get("connected") === "1";
  const driveError = params.get("drive_error") || "";
  const { name, number } = splitEventTitle();

  root.innerHTML = `
    <main class="admin">
      <header>
        <h1 class="display">${escapeHtml(number || name)}<span class="muted" style="font-family:var(--font-body);font-weight:600;font-stretch:100%;font-size:1rem;margin-left:.75rem">Administração</span></h1>
      </header>

      <section class="admin-box" aria-labelledby="access-title">
        <h2 id="access-title">Acesso</h2>
        <div class="field">
          <label for="admin-key">Chave de administração</label>
          <input id="admin-key" class="input" type="password" autocomplete="off" placeholder="Cole a chave aqui" />
        </div>
        <div class="admin-row">
          <button id="load" class="btn btn-primary" type="button">Entrar no painel</button>
          <button id="connect" class="btn btn-ghost" type="button">Conectar ou reconectar o Google Drive</button>
        </div>
        <div id="status" class="status-line" role="status">${escapeHtml(driveError || (justConnected ? "Drive autorizado. Cole a chave e entre no painel." : "Cole a chave de administração para começar."))}</div>
      </section>

      <div id="panel" hidden style="display:grid;gap:1.5rem">
        <section class="admin-box">
          <h2>Resumo da festa</h2>
          <div id="stats" class="stats"></div>
        </section>

        <section class="admin-box">
          <h2>Manutenção</h2>
          <p class="muted" style="margin:0">No Google Cloud, deixe a tela de consentimento OAuth em produção. No modo de teste, a conexão com o Drive expira em poucos dias.</p>
          <div class="admin-row">
            <button id="cleanup" class="btn btn-ghost" type="button">Limpar uploads abandonados</button>
            <button id="lock" class="btn btn-ghost" type="button">Tornar originais antigos privados</button>
            <button id="import" class="btn btn-ghost" type="button">Recuperar publicações antigas do Drive</button>
          </div>
        </section>

        <section class="admin-box">
          <h2>QR Code da festa</h2>
          <div class="qr-wrap">
            <canvas id="qr" width="220" height="220"></canvas>
            <button id="qr-download" class="btn btn-ghost btn-small" type="button">Baixar QR Code</button>
          </div>
        </section>

        <section class="admin-box">
          <h2>Publicações recentes</h2>
          <div id="photos" class="admin-list"></div>
        </section>
      </div>
    </main>`;

  const keyInput = root.querySelector("#admin-key");
  const status = root.querySelector("#status");
  const panel = root.querySelector("#panel");
  const say = text => { status.textContent = text; };
  const savedKey = sessionStorage.getItem(KEY_STORAGE) || "";
  keyInput.value = savedKey;

  async function adminFetch(path, options = {}) {
    const key = keyInput.value.trim();
    if (!key) throw new Error("Cole a chave de administração primeiro.");
    const response = await fetch(path, {
      ...options,
      headers: { "Content-Type": "application/json", "X-Admin-Key": key, ...(options.headers || {}) },
    });
    const data = await response.json().catch(() => ({}));
    if (response.status === 401 || response.status === 403) throw new Error("Chave incorreta.");
    if (!response.ok) throw new Error(data.error || `Erro ${response.status}.`);
    sessionStorage.setItem(KEY_STORAGE, key);
    return data;
  }

  async function drawQr() {
    const canvas = root.querySelector("#qr");
    try {
      const module = await import("qrcode");
      const toCanvas = module.toCanvas || module.default?.toCanvas;
      await toCanvas(canvas, `${location.origin}/`, { width: 220, margin: 2, color: { dark: "#071a33", light: "#ffffff" } });
      root.querySelector("#qr-download").onclick = () => {
        const link = document.createElement("a");
        link.href = canvas.toDataURL("image/png");
        link.download = "qr-da-festa.png";
        link.click();
      };
    } catch {
      root.querySelector(".qr-wrap").innerHTML = `<div class="status-line">Não foi possível gerar o QR Code neste navegador.</div>`;
    }
  }

  async function load() {
    say("Carregando o painel");
    try {
      const [drive, data] = await Promise.all([adminFetch("/api/admin-drive-status"), adminFetch("/api/admin-dashboard")]);
      say(drive.connected
        ? `Google Drive conectado. Pasta: ${drive.folderName || config.eventTitle}.`
        : `Google Drive não conectado${drive.error ? `: ${drive.error}` : ". Toque em Conectar para autorizar."}`);
      panel.hidden = false;
      root.querySelector("#stats").innerHTML = [
        [data.stats.photos, "publicações"],
        [data.stats.users, "pessoas"],
        [data.stats.likes, "curtidas"],
        [data.stats.hidden, "ocultas"],
        [formatBytes(data.stats.storageBytes), "no Drive"],
      ].map(([value, label]) => `<div class="stat"><b>${escapeHtml(String(value))}</b><span>${label}</span></div>`).join("");
      root.querySelector("#photos").innerHTML = data.recentPhotos.length
        ? data.recentPhotos.map(photoRow).join("")
        : `<div class="status-line">Ainda não há publicações.</div>`;
      drawQr();
    } catch (error) {
      panel.hidden = true;
      say(error.message);
    }
  }

  root.querySelector("#load").onclick = load;

  root.querySelector("#connect").onclick = async () => {
    say("Preparando a autorização do Google");
    try {
      const data = await adminFetch("/api/admin-drive-auth", { method: "POST", body: "{}" });
      window.location.href = data.url;
    } catch (error) {
      say(error.message);
    }
  };

  root.querySelector("#cleanup").onclick = async () => {
    say("Limpando uploads abandonados");
    try {
      const data = await adminFetch("/api/cleanup-abandoned", { method: "POST", body: "{}" });
      say(`Limpeza concluída: ${data.deleted || 0} arquivo(s) removido(s).`);
      await load();
    } catch (error) {
      say(error.message);
    }
  };

  root.querySelector("#import").onclick = async () => {
    say("Procurando publicações antigas no Drive");
    try {
      const preview = await adminFetch("/api/admin-photo-action", { method: "POST", body: JSON.stringify({ action: "import", dryRun: true }) });
      if (!preview.found) {
        say(`Nada novo para recuperar. Arquivos do app no Drive: ${preview.driveFiles}. Sem identificação do app: ${preview.withoutGroup}. Ignorados: ${preview.skipped}.`);
        return;
      }
      if (!(await confirmDialog({ title: "Recuperar do Drive", message: `Encontrei ${preview.found} publicação(ões) para recuperar. Importar agora?`, confirmLabel: "Importar" }))) { say("Importação cancelada."); return; }
      const data = await adminFetch("/api/admin-photo-action", { method: "POST", body: JSON.stringify({ action: "import" }) });
      say(`${data.imported} publicação(ões) recuperada(s). Ignoradas: ${data.skipped}.`);
      await load();
    } catch (error) {
      say(error.message);
    }
  };

  root.querySelector("#lock").onclick = async () => {
    say("Revisando o compartilhamento dos originais");
    try {
      const data = await adminFetch("/api/admin-private-originals", { method: "POST", body: "{}" });
      say(`Privacidade revisada: ${data.updated || 0} original(is) ajustado(s).`);
    } catch (error) {
      say(error.message);
    }
  };

  root.querySelector("#photos").addEventListener("click", async event => {
    const button = event.target.closest("[data-action]");
    if (!button) return;
    const { action, id } = button.dataset;
    if (action === "delete" && !(await confirmDialog({ title: "Excluir publicação", message: "Ela sai do feed e do Google Drive. Não dá para desfazer.", confirmLabel: "Excluir", danger: true }))) return;
    button.disabled = true;
    try {
      await adminFetch("/api/admin-photo-action", { method: "POST", body: JSON.stringify({ action, photoId: id }) });
      await load();
    } catch (error) {
      say(error.message);
      button.disabled = false;
    }
  });

  if (savedKey && justConnected) load();
}
