import { config } from "../config.js";
import { fetchFeed, setLike } from "../lib/supabase.js";
import { downloadOriginal } from "../lib/drive.js";
import { downloadBlob, escapeHtml, formatRelativeTime, clamp } from "../lib/utils.js";
import { icons } from "../ui/icons.js";
import { toast } from "../ui/toast.js";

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

function aspectOf(photo) {
  const ratio = photo.width && photo.height ? photo.width / photo.height : 4 / 5;
  return clamp(ratio, 0.56, 1.25).toFixed(4);
}

/**
 * Lista de publicações (feed geral ou "Meus cliques").
 * mode "all": todas as pessoas. mode "mine": só do usuário, com botão de baixar o original.
 */
export class Stream {
  constructor({ root, mode, getUserId }) {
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
      <div class="stream" data-list></div>
      <div class="stream" data-more hidden><button class="btn btn-ghost btn-block" type="button" data-load-more>Ver mais</button></div>`;

    this.list = root.querySelector("[data-list]");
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
    root.querySelector("[data-load-more]").addEventListener("click", () => this.load(false));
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

  async load(reset = false, silent = false) {
    if (this.loading) return;
    this.loading = true;
    if (reset) {
      this.offset = 0;
      this.done = false;
      if (!silent) this.#renderSkeleton();
    }
    try {
      const userId = this.mode === "mine" ? this.getUserId() : null;
      const { photos, liked } = await fetchFeed({ offset: this.offset, userId, sort: this.sort, limit: config.feedPageSize });
      if (reset) {
        this.photos = photos;
        this.liked = liked;
      } else {
        this.photos = [...this.photos, ...photos];
        liked.forEach(id => this.liked.add(id));
      }
      this.offset += photos.length;
      this.done = photos.length < config.feedPageSize;
      this.loaded = true;
      this.#render();
    } catch (error) {
      console.error(error);
      if (!silent) toast(error.message || "Não foi possível carregar o feed.", "error");
      if (reset && !this.photos.length) this.#renderError();
    } finally {
      this.loading = false;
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

  #prepareVideo(video) {
    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;
    video.addEventListener("error", () => {
      const holder = video.closest(".print-media");
      if (holder) holder.innerHTML = `<div class="empty" style="padding:2rem 1rem">Este aparelho não consegue tocar este boomerang.</div>`;
    }, { once: true });
    this.observer?.observe(video);
  }

  #item(photo) {
    const liked = this.liked.has(photo.id);
    const isBoomerang = photo.media_type === "boomerang";
    const media = isBoomerang
      ? `<video src="${photo.preview_url}" muted loop playsinline preload="metadata" aria-label="Boomerang de ${escapeHtml(photo.display_name)}"></video><span class="print-badge" title="Boomerang">${icons.loop.replace("<svg", '<svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"')}</span>`
      : `<img src="${photo.preview_url}" alt="Foto de ${escapeHtml(photo.display_name)}" loading="lazy" decoding="async" />`;
    const initial = escapeHtml(String(photo.display_name || "?").trim().charAt(0).toUpperCase());
    const ratio = this.layout === "grid" ? "4 / 5" : aspectOf(photo);
    const download = this.mode === "mine"
      ? `<button class="icon-btn" type="button" data-download="${photo.id}" aria-label="Baixar o original">${icons.download.replace("<svg", '<svg fill="none" stroke="currentColor" stroke-width="1.9"')}</button>`
      : "";
    return `
      <article class="print" data-id="${photo.id}">
        <div class="print-media" style="aspect-ratio:${ratio}">${media}</div>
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
      const file = new File([blob], filename, { type: blob.type });
      // No celular, a folha de compartilhar permite "Salvar imagem/vídeo" direto na galeria.
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file] });
          return;
        } catch (error) {
          if (error?.name === "AbortError") return;
        }
      }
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
    this.observer?.disconnect();
  }
}
