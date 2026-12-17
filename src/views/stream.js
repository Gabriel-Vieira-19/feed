import { config } from "../config.js";
import { fetchFeed, setLike } from "../lib/supabase.js";
import { downloadOriginal, publishCapture } from "../lib/drive.js";
import { deleteDraft, listDrafts } from "../lib/drafts.js";
import { downloadBlob, escapeHtml, formatRelativeTime, uuid } from "../lib/utils.js";
import { icons } from "../ui/icons.js";
import { toast } from "../ui/toast.js";
import { confirmDialog } from "../ui/dialog.js";

const SORTS = {
  newest: "Mais recentes",
  oldest: "Mais antigas",
  most_liked: "Mais curtidas",
  least_liked: "Menos curtidas",
  user_az: "Pessoas de A a Z",
  user_za: "Pessoas de Z a A",
};

const LAYOUT_ICONS = {
  cards: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="3" width="14" height="18" rx="4"/></svg>',
  grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/></svg>',
};

function readLayout() {
  try { return localStorage.getItem("feed_layout") === "grid" ? "grid" : "cards"; } catch { return "cards"; }
}
function writeLayout(value) {
  try { localStorage.setItem("feed_layout", value); } catch { /* sem armazenamento */ }
}

/**
 * Lista de publicações (feed geral ou "Meus cliques").
 * mode "all": todas as pessoas. mode "mine": só do usuário, com botão de baixar o original.
 */
export class Stream {
  constructor({ root, mode, getUserId, onPublished = () => {} }) {
    this.onPublished = onPublished;
    this.draftUrls = [];
    this.root = root;
    this.mode = mode;
    this.getUserId = getUserId;
    this.sort = "newest";
    this.layout = readLayout();
    this.photos = [];
    this.liked = new Set();
    this.offset = 0;
    this.done = false;
    this.loading = false;
    this.loaded = false;
    this.observer = null;

    const title = mode === "mine" ? "Meus cliques" : "Feed da festa";
    const lead = mode === "mine"
      ? "Suas publicações. Só você pode baixar os originais."
      : "Tudo o que está acontecendo, em tempo real.";
    root.innerHTML = `
      <div class="view-head">
        <div><h1 class="display">${title}</h1><p>${lead}</p></div>
        <div class="head-tools">
        <div class="layout-switch" role="group" aria-label="Modo de exibição">
          <button type="button" data-layout="cards" aria-label="Cartões grandes" aria-pressed="${this.layout === "cards"}">${LAYOUT_ICONS.cards}</button>
          <button type="button" data-layout="grid" aria-label="Grade" aria-pressed="${this.layout === "grid"}">${LAYOUT_ICONS.grid}</button>
        </div>
        <label class="sort">Ordenar
          <select data-sort>${Object.entries(SORTS).map(([value, label]) => `<option value="${value}">${label}</option>`).join("")}</select>
        </label>
        </div>
      </div>
      ${mode === "mine" ? '<div class="drafts" data-drafts hidden></div>' : ""}
      <div class="stream" data-list></div>
      <div class="stream" data-more hidden><button class="btn btn-ghost btn-block" type="button" data-load-more>Ver mais</button></div>`;

    this.list = root.querySelector("[data-list]");
    this.draftsBox = root.querySelector("[data-drafts]");
    this.draftsBox?.addEventListener("click", event => this.#onDraftClick(event));
    this.list.classList.toggle("is-grid", this.layout === "grid");
    root.querySelectorAll("[data-layout]").forEach(button => button.addEventListener("click", () => {
      this.layout = button.dataset.layout;
      writeLayout(this.layout);
      root.querySelectorAll("[data-layout]").forEach(item => item.setAttribute("aria-pressed", String(item === button)));
      this.list.classList.toggle("is-grid", this.layout === "grid");
      this.#render();
    }));
    this.moreBox = root.querySelector("[data-more]");
    root.querySelector("[data-sort]").addEventListener("change", event => {
      this.sort = event.target.value;
      this.load(true);
    });
    this.moreButton = root.querySelector("[data-load-more]");
    this.moreButton.addEventListener("click", () => { this.stalled = false; this.load(false); });

    // Rolagem infinita, como no Instagram: ao chegar perto do fim, as publicações mais antigas entram sozinhas.
    // O botão "Ver mais" só serve de reserva (sem suporte do navegador ou depois de uma falha de internet).
    if ("IntersectionObserver" in window) {
      this.moreBox.classList.add("is-auto");
      this.sentinel = new IntersectionObserver(entries => {
        if (entries.some(entry => entry.isIntersecting)) this.#autoMore();
      }, { rootMargin: "1400px 0px" });
      this.sentinel.observe(this.moreBox);
    }
    this.list.addEventListener("click", event => this.#onClick(event));

    // Boomerangs só tocam quando aparecem na tela.
    if ("IntersectionObserver" in window) {
      this.observer = new IntersectionObserver(entries => {
        for (const entry of entries) {
          const video = entry.target;
          if (entry.isIntersecting) video.play?.().catch(() => {});
          else video.pause?.();
        }
      }, { threshold: 0.4 });
    }
  }

  #autoMore() {
    if (this.done || this.loading || this.stalled || !this.loaded || this.moreBox.hidden) return;
    this.load(false);
  }

  /** Depois de cada carga, reavalia: se o fim da lista ainda estiver perto da tela, já pede a próxima página. */
  #recheckMore() {
    if (!this.sentinel) return;
    this.sentinel.unobserve(this.moreBox);
    this.sentinel.observe(this.moreBox);
  }

  async load(reset = false, silent = false) {
    if (reset && this.mode === "mine") this.loadDrafts();
    if (this.loading) {
      // Já tem uma busca em andamento: guarda o pedido e refaz quando ela terminar (não perde a atualização).
      this.queued = { reset: reset || this.queued?.reset || false, silent: (silent && (this.queued?.silent ?? true)) };
      return;
    }
    this.loading = true;
    if (!reset && this.moreButton) { this.moreButton.classList.add("is-loading"); this.moreButton.textContent = "Carregando…"; }
    const wasDone = this.done;
    if (reset) {
      this.offset = 0;
      this.done = false;
      if (!silent) this.#renderSkeleton();
    }
    try {
      const userId = this.mode === "mine" ? this.getUserId() : null;
      const { photos, liked } = await fetchFeed({ offset: this.offset, userId, sort: this.sort, limit: config.feedPageSize });
      if (reset) {
        // Atualização silenciosa sem novidade: não redesenha (sem piscar nem reiniciar vídeos) e mantém as páginas já abertas.
        if (silent && this.loaded && this.#signature(photos) === this.#signature(this.photos.slice(0, photos.length))) {
          this.offset = this.photos.length;
          this.done = wasDone;
          return;
        }
        this.photos = photos;
        this.liked = liked;
      } else {
        // Só acrescenta as novas (não redesenha as que já estão na tela: sem piscar nem reiniciar vídeos).
        const known = new Set(this.photos.map(photo => photo.id));
        const fresh = photos.filter(photo => !known.has(photo.id));
        const before = this.photos.length;
        this.photos = [...this.photos, ...fresh];
        liked.forEach(id => this.liked.add(id));
        this.offset += photos.length;
        this.done = photos.length < config.feedPageSize;
        this.loaded = true;
        this.stalled = false;
        if (before && fresh.length) this.#append(fresh); else this.#render();
        return;
      }
      this.offset += photos.length;
      this.done = photos.length < config.feedPageSize;
      this.loaded = true;
      this.stalled = false;
      this.#render();
    } catch (error) {
      console.error(error);
      if (!reset) this.stalled = true; // evita ficar tentando em laço sem internet; o botão "Ver mais" tenta de novo
      if (!silent) toast(error.message || "Não foi possível carregar o feed.", "error");
      if (reset && !this.photos.length) this.#renderError();
    } finally {
      this.loading = false;
      if (this.moreButton) { this.moreButton.classList.remove("is-loading"); this.moreButton.textContent = "Ver mais"; }
      this.#recheckMore();
      if (this.queued) {
        const next = this.queued;
        this.queued = null;
        this.load(next.reset, next.silent);
      }
    }
  }

  #signature(list) {
    return list.map(item => `${item.id}:${item.likes_count || 0}`).join("|");
  }

  /** Rascunhos (só em Meus cliques): fotos e colagens guardadas neste aparelho, sem publicar. */
  async loadDrafts() {
    if (!this.draftsBox) return;
    this.draftUrls.forEach(url => URL.revokeObjectURL(url));
    this.draftUrls = [];
    this.drafts = await listDrafts();
    if (!this.drafts.length) {
      this.draftsBox.hidden = true;
      this.draftsBox.innerHTML = "";
      return;
    }
    this.draftsBox.hidden = false;
    this.draftsBox.innerHTML = `<h2>Rascunhos neste aparelho</h2>${this.drafts.map(draft => {
      const url = URL.createObjectURL(draft.blob);
      this.draftUrls.push(url);
      return `<div class="draft-row" data-draft="${draft.id}">
        ${draft.kind === "boomerang" ? `<video src="${url}" muted loop playsinline autoplay preload="metadata"></video>` : `<img src="${url}" alt="Rascunho" />`}
        <div class="meta"><div><strong>${draft.kind === "colagem" ? "Colagem" : draft.kind === "boomerang" ? "Boomerang" : "Foto"}</strong><br /><small>Só você vê. ${formatRelativeTime(new Date(draft.createdAt).toISOString())}</small></div>
          <div class="admin-row">
            <button class="btn btn-primary btn-small" type="button" data-draft-act="publish">Publicar</button>
            <button class="btn btn-ghost btn-small" type="button" data-draft-act="download">Baixar</button>
            <button class="btn btn-danger btn-small" type="button" data-draft-act="delete">Excluir</button>
          </div></div></div>`;
    }).join("")}`;
  }

  async #onDraftClick(event) {
    const button = event.target.closest("[data-draft-act]");
    if (!button || button.disabled) return;
    const row = button.closest("[data-draft]");
    const draft = this.drafts?.find(item => item.id === row.dataset.draft);
    if (!draft) return;
    const act = button.dataset.draftAct;
    if (act === "delete") {
      if (!(await confirmDialog({ title: "Excluir rascunho", message: "Ele some deste aparelho e não dá para recuperar.", confirmLabel: "Excluir", danger: true }))) return;
      await deleteDraft(draft.id);
      return this.loadDrafts();
    }
    if (act === "download") {
      const ext = /mp4/.test(draft.blob.type) ? "mp4" : /webm/.test(draft.blob.type) ? "webm" : "jpg";
      return downloadBlob(draft.blob, `${draft.kind}-${draft.id.slice(0, 6)}.${ext}`);
    }
    if (!navigator.onLine) return toast("Você está sem internet. Tente de novo quando voltar.", "error");
    row.querySelectorAll("button").forEach(item => { item.disabled = true; });
    button.textContent = "0%";
    try {
      const photo = await publishCapture({ blob: draft.blob, mediaType: draft.kind === "boomerang" ? "boomerang" : "photo", uploadGroupId: uuid(), width: draft.width, height: draft.height, durationMs: draft.durationMs }, progress => {
        button.textContent = `${Math.round(progress.value * 100)}%`;
      });
      await deleteDraft(draft.id);
      toast("Publicado");
      this.onPublished(photo);
    } catch (error) {
      toast(error.message || "Não foi possível publicar agora.", "error", 5000);
      row.querySelectorAll("button").forEach(item => { item.disabled = false; });
      button.textContent = "Publicar";
    }
  }

  #renderSkeleton() {
    this.list.innerHTML = `<div class="skeleton"></div><div class="skeleton"></div>`;
    this.moreBox.hidden = true;
  }

  #renderError() {
    this.list.innerHTML = `<div class="empty"><h2>Não deu para carregar</h2><p>Confira sua internet e puxe de novo tocando em Ver mais ou trocando a ordenação.</p></div>`;
    this.moreBox.hidden = false;
  }

  #render() {
    this.observer?.disconnect();
    if (!this.photos.length) {
      this.list.innerHTML = this.mode === "mine"
        ? `<div class="empty"><h2>Você ainda não publicou nada</h2><p>Toque no botão central e registre o primeiro momento da festa.</p></div>`
        : `<div class="empty"><h2>O feed está vazio</h2><p>Seja a primeira pessoa a publicar. Toque no botão central.</p></div>`;
      this.moreBox.hidden = true;
      return;
    }
    this.list.innerHTML = this.photos.map(photo => this.#item(photo)).join("");
    this.list.querySelectorAll("video").forEach(video => this.#prepareVideo(video));
    this.moreBox.hidden = this.done;
  }

  #append(fresh) {
    const start = this.list.children.length;
    this.list.insertAdjacentHTML("beforeend", fresh.map(photo => this.#item(photo)).join(""));
    [...this.list.children].slice(start).forEach(item => item.querySelectorAll("video").forEach(video => this.#prepareVideo(video)));
    this.moreBox.hidden = this.done;
  }

  #prepareVideo(video) {
    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;
    // Boomerang: o preenchimento borrado vem de um quadro minúsculo do próprio vídeo (sem tocar o vídeo duas vezes).
    const paintFill = () => {
      const fill = video.closest(".print-media")?.querySelector(".print-fill");
      if (!fill || fill.dataset.done || !video.videoWidth) return;
      try {
        const c = document.createElement("canvas");
        c.width = 48; c.height = Math.max(1, Math.round(48 * video.videoHeight / video.videoWidth));
        c.getContext("2d").drawImage(video, 0, 0, c.width, c.height);
        fill.style.backgroundImage = `url(${c.toDataURL("image/jpeg", 0.7)})`;
        fill.dataset.done = "1";
      } catch { /* sem preenchimento: fica o fundo escuro */ }
    };
    video.addEventListener("loadeddata", paintFill, { once: true });
    video.addEventListener("playing", paintFill, { once: true });
    video.addEventListener("error", () => {
      const holder = video.closest(".print-media");
      if (holder) holder.innerHTML = `<div class="empty" style="padding:2rem 1rem">Este aparelho não consegue tocar este boomerang.</div>`;
    }, { once: true });
    this.observer?.observe(video);
  }

  #item(photo) {
    const liked = this.liked.has(photo.id);
    const isBoomerang = photo.media_type === "boomerang";
    // O card acompanha o formato da foto: em pé fica 4:5; deitada, o card "achata" (até 4:3) e o que sobra em cima e embaixo é preenchido com a própria foto borrada.
    const ratio = photo.width > 0 && photo.height > 0 ? photo.width / photo.height : 0.8;
    const cardRatio = Math.min(4 / 3, Math.max(0.8, ratio)).toFixed(4);
    const fill = isBoomerang
      ? `<div class="print-fill" aria-hidden="true"></div>`
      : `<img class="print-fill" src="${photo.preview_url}" alt="" aria-hidden="true" loading="lazy" decoding="async" />`;
    const media = fill + (isBoomerang
      ? `<video src="${photo.preview_url}" muted loop playsinline preload="metadata" aria-label="Boomerang de ${escapeHtml(photo.display_name)}"></video><span class="print-badge" title="Boomerang">${icons.loop.replace("<svg", '<svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"')}</span>`
      : `<img src="${photo.preview_url}" alt="Foto de ${escapeHtml(photo.display_name)}" loading="lazy" decoding="async" />`);
    const initial = escapeHtml(String(photo.display_name || "?").trim().charAt(0).toUpperCase());
    const download = this.mode === "mine"
      ? `<button class="icon-btn" type="button" data-download="${photo.id}" aria-label="Baixar o original">${icons.download.replace("<svg", '<svg fill="none" stroke="currentColor" stroke-width="1.9"')}</button>`
      : "";
    return `
      <article class="print" data-id="${photo.id}">
        <div class="print-media" style="aspect-ratio:${cardRatio}">${media}</div>
        <div class="print-caption">
          <div class="author"><span class="author-dot">${initial}</span><span class="author-text"><strong>${escapeHtml(photo.display_name)}</strong><small>${formatRelativeTime(photo.created_at)}</small></span></div>
        </div>
        <div class="print-actions">
            ${download}
            <button class="icon-btn like ${liked ? "is-liked" : ""}" type="button" data-like="${photo.id}" aria-pressed="${liked}" aria-label="${liked ? "Descurtir" : "Curtir"}">
              ${icons.heart}<span data-count>${photo.likes_count || 0}</span>
            </button>
        </div>
      </article>`;
  }

  #onClick(event) {
    const likeButton = event.target.closest("[data-like]");
    if (likeButton) return this.#toggleLike(likeButton);
    const downloadButton = event.target.closest("[data-download]");
    if (downloadButton) return this.#download(downloadButton);
    return undefined;
  }

  async #toggleLike(button) {
    const id = button.dataset.like;
    const photo = this.photos.find(item => item.id === id);
    if (!photo || button.dataset.busy) return;
    const willLike = !this.liked.has(id);

    button.dataset.busy = "1";
    this.#applyLike(button, photo, willLike);
    try {
      await setLike(id, willLike);
    } catch (error) {
      this.#applyLike(button, photo, !willLike);
      toast("Não foi possível curtir agora.", "error");
    } finally {
      delete button.dataset.busy;
    }
  }

  #applyLike(button, photo, liked) {
    if (liked) this.liked.add(photo.id);
    else this.liked.delete(photo.id);
    photo.likes_count = Math.max(0, (photo.likes_count || 0) + (liked ? 1 : -1));
    button.classList.toggle("is-liked", liked);
    button.setAttribute("aria-pressed", String(liked));
    button.setAttribute("aria-label", liked ? "Descurtir" : "Curtir");
    button.querySelector("[data-count]").textContent = photo.likes_count;
    if (liked) {
      button.classList.remove("pop");
      void button.offsetWidth;
      button.classList.add("pop");
    }
  }

  async #download(button) {
    const photo = this.photos.find(item => item.id === button.dataset.download);
    if (!photo || button.disabled) return;
    button.disabled = true;
    const label = button.innerHTML;
    button.textContent = "0%";
    try {
      const { blob, filename } = await downloadOriginal(photo, ratio => {
        button.textContent = `${Math.round(ratio * 100)}%`;
      });
      downloadBlob(blob, filename);
    } catch (error) {
      toast(error.message || "Não foi possível baixar o original.", "error", 5000);
    } finally {
      button.disabled = false;
      button.innerHTML = label;
    }
  }

  /** Atualiza o contador de curtidas de uma publicação já exibida (vindo do tempo real). */
  syncLikes(photoId, count) {
    const photo = this.photos.find(item => item.id === photoId);
    if (!photo || photo.likes_count === count) return;
    photo.likes_count = count;
    const counter = this.list.querySelector(`[data-id="${photoId}"] [data-count]`);
    if (counter) counter.textContent = count;
  }

  destroy() {
    this.draftUrls.forEach(url => URL.revokeObjectURL(url));
    this.observer?.disconnect();
  }
}
