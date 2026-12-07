import { layouts, themes, getLayout } from "../collage/layouts.js";
import { collageToBlob, drawCollage, hitSlot, loadBitmap } from "../collage/compose.js";
import { publishCapture } from "../lib/drive.js";
import { escapeHtml, uuid } from "../lib/utils.js";
import { icons } from "../ui/icons.js";
import { toast } from "../ui/toast.js";

/*
  Seção "Colagens": escolhe um modelo, tira as fotos pela câmera do app (com ou sem filtros e efeitos)
  e publica a colagem pronta. Não existe caminho para fotos da galeria: cada quadro só aceita
  o que sai da câmera de dentro do app.
*/

export function mountCollageSection(root, { onPublished = () => {} } = {}) {
  root.innerHTML = `
    <div class="view-head">
      <div><h1 class="display">Colagens</h1><p>Escolha um modelo e tire as fotos aqui no app, com os filtros e efeitos da festa ou sem nada.</p></div>
    </div>
    <div class="collage-grid" data-grid></div>`;
  const grid = root.querySelector("[data-grid]");
  grid.innerHTML = layouts.map(layout => `
    <button class="collage-card" type="button" data-layout="${layout.id}" aria-label="${escapeHtml(layout.label)}, ${escapeHtml(layout.hint)}">
      <canvas width="${Math.round(layout.w / 5)}" height="${Math.round(layout.h / 5)}"></canvas>
      <span><strong>${escapeHtml(layout.label)}</strong><small>${escapeHtml(layout.hint)}</small></span>
    </button>`).join("");
  grid.querySelectorAll(".collage-card").forEach(card => {
    const layout = getLayout(card.dataset.layout);
    const canvas = card.querySelector("canvas");
    drawCollage(canvas.getContext("2d"), layout, "noite", [], { scale: canvas.width / layout.w, showEmpty: true });
    card.addEventListener("click", () => openCollageEditor(layout, { onPublished }));
  });
}

export function openCollageEditor(layout, { onPublished = () => {} } = {}) {
  const photos = new Array(layout.slots.length).fill(null); // ImageBitmap | <img>
  let themeId = "noite";
  let busy = false;
  let cameraOpen = false;

  const root = document.createElement("div");
  root.className = "collage-editor";
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-modal", "true");
  root.setAttribute("aria-label", `Colagem ${layout.label}`);
  root.innerHTML = `
    <div class="studio-top">
      <button class="round-btn" type="button" data-act="close" aria-label="Fechar">${icons.close}</button>
      <strong class="collage-title">${escapeHtml(layout.label)}</strong>
      <span style="width:2.9rem"></span>
    </div>
    <div class="collage-stage" data-stage><canvas data-board></canvas></div>
    <div class="collage-bottom">
      <p class="collage-hint" data-hint></p>
      <div class="rail" role="group" aria-label="Cor da colagem">${themes.map(t => `<button class="chip" type="button" data-theme="${t.id}" aria-pressed="${t.id === themeId}"><span class="chip-thumb" style="background:${t.bg};box-shadow:inset 0 0 0 3px ${t.edge}"></span><span>${t.label}</span></button>`).join("")}</div>
      <div class="upload-info" data-info hidden><strong data-label>Preparando</strong><div class="progress"><div data-bar></div></div></div>
      <div class="review-actions">
        <button class="btn btn-primary btn-block" type="button" data-act="publish" disabled>Publicar colagem</button>
        <button class="btn btn-ghost btn-block" type="button" data-act="reset">Recomeçar</button>
      </div>
    </div>`;
  document.body.appendChild(root);
  document.documentElement.style.overflow = "hidden";

  const stage = root.querySelector("[data-stage]");
  const board = root.querySelector("[data-board]");
  const hint = root.querySelector("[data-hint]");
  const publishButton = root.querySelector('[data-act="publish"]');
  const ctx = board.getContext("2d");

  const filled = () => photos.filter(Boolean).length;
  const nextEmpty = () => photos.findIndex(item => !item);

  function fit() {
    const box = stage.getBoundingClientRect();
    const scale = Math.min(box.width / layout.w, box.height / layout.h);
    const cssW = Math.max(1, Math.floor(layout.w * scale));
    const cssH = Math.max(1, Math.floor(layout.h * scale));
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    board.style.width = `${cssW}px`;
    board.style.height = `${cssH}px`;
    board.width = Math.round(cssW * ratio);
    board.height = Math.round(cssH * ratio);
    redraw();
  }

  function redraw() {
    const scale = board.width / layout.w;
    ctx.clearRect(0, 0, board.width, board.height);
    drawCollage(ctx, layout, themeId, photos, { scale, showEmpty: true, activeIndex: nextEmpty() });
    const total = layout.slots.length;
    const done = filled();
    hint.textContent = done === total
      ? "Pronta! Toque em uma foto para refazer ou publique."
      : `Toque em um quadro para tirar a foto (${done} de ${total}).`;
    publishButton.disabled = busy || done !== total;
  }

  async function takePhoto(index) {
    if (busy || cameraOpen) return;
    cameraOpen = true;
    try {
      const { openCamera } = await import("./camera.js");
      await openCamera({
        pick: {
          title: `Foto ${index + 1}/${layout.slots.length}`,
          onPick: async ({ blob }) => {
            cameraOpen = false;
            try {
              photos[index] = await loadBitmap(blob);
              redraw();
              // segue para o próximo quadro vazio, sem o usuário precisar tocar de novo
              const next = nextEmpty();
              if (next !== -1) setTimeout(() => takePhoto(next), 250);
            } catch {
              toast("Não foi possível usar essa foto. Tente de novo.", "error");
            }
          },
        },
      });
    } catch (error) {
      toast(error.message || "Não foi possível abrir a câmera.", "error");
    } finally {
      const watcher = setInterval(() => {
        if (!document.querySelector(".studio")) {
          cameraOpen = false;
          clearInterval(watcher);
        }
      }, 250);
    }
  }

  board.addEventListener("click", event => {
    const rect = board.getBoundingClientRect();
    const index = hitSlot(layout, event.clientX - rect.left, event.clientY - rect.top, rect.width);
    if (index !== -1) takePhoto(index);
  });

  root.querySelectorAll("[data-theme]").forEach(button => button.addEventListener("click", () => {
    themeId = button.dataset.theme;
    root.querySelectorAll("[data-theme]").forEach(item => item.setAttribute("aria-pressed", String(item === button)));
    redraw();
  }));

  root.querySelector('[data-act="reset"]').addEventListener("click", () => {
    if (busy) return;
    photos.fill(null);
    redraw();
  });

  function close(force = false) {
    if (busy) return;
    if (!force && filled() > 0 && !window.confirm("Descartar esta colagem?")) return;
    window.removeEventListener("resize", fit);
    window.visualViewport?.removeEventListener("resize", fit);
    root.remove();
    document.documentElement.style.overflow = "";
  }
  root.querySelector('[data-act="close"]').addEventListener("click", () => close());

  publishButton.addEventListener("click", async () => {
    if (busy || filled() !== layout.slots.length) return;
    if (!navigator.onLine) return toast("Você está sem internet. Tente de novo quando voltar.", "error");
    busy = true;
    publishButton.disabled = true;
    publishButton.textContent = "Publicando";
    const info = root.querySelector("[data-info]");
    const label = root.querySelector("[data-label]");
    const bar = root.querySelector("[data-bar]");
    info.hidden = false;
    try {
      const { blob, width, height } = await collageToBlob(layout, themeId, photos);
      const photo = await publishCapture({ blob, mediaType: "photo", uploadGroupId: uuid(), width, height }, progress => {
        label.textContent = progress.label;
        bar.style.width = `${Math.max(2, Math.round(progress.value * 100))}%`;
      });
      toast("Colagem publicada");
      busy = false;
      close(true);
      onPublished(photo);
    } catch (error) {
      console.error(error);
      busy = false;
      info.hidden = true;
      publishButton.textContent = "Tentar publicar de novo";
      publishButton.disabled = false;
      toast(error.message || "Não foi possível publicar a colagem.", "error", 6000);
    }
  });

  window.addEventListener("resize", fit);
  window.visualViewport?.addEventListener("resize", fit);
  requestAnimationFrame(() => {
    fit();
    // já abre a câmera no primeiro quadro: menos um toque
    takePhoto(0);
  });
  return { close };
}
