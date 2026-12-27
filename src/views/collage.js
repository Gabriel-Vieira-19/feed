import { layouts, themes, getLayout } from "../collage/layouts.js";
import { collageToBlob, drawCollage, hitSlot, loadBitmap } from "../collage/compose.js";
import { DEFAULT_FRAME, autoFrame, cropSize } from "../collage/faceFrame.js";
import { publishCapture } from "../lib/drive.js";
import { beginEarly } from "../camera/earlyStream.js";
import { requestMotionPermission } from "../camera/orientation.js";
import { listDrafts, saveDraft } from "../lib/drafts.js";
import { fetchFeed } from "../lib/supabase.js";
import { escapeHtml, uuid } from "../lib/utils.js";
import { icons } from "../ui/icons.js";
import { toast } from "../ui/toast.js";
import { confirmDialog } from "../ui/dialog.js";

/*
  Seção "Colagens" (só na vertical): a pessoa escolhe o modelo, vê a forma da colagem, toca no quadro
  onde quer a foto e escolhe a origem: câmera do app ou fotos que ela já tem em "Meus cliques"
  (publicadas e rascunhos). Nada vem da galeria do aparelho.
*/

export function mountCollageSection(root, ctx) {
  root.innerHTML = `
    <div class="view-head">
      <div><h1 class="display">Colagens</h1><p>Escolha um modelo, toque no quadro que quiser e tire a foto aqui no app ou use uma das suas fotos de Meus cliques.</p></div>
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
    card.addEventListener("click", () => openCollageEditor(layout, ctx));
  });
}

export function openCollageEditor(layout, { getUserId = () => null, onPublished = () => {}, onSaved = () => {} } = {}) {
  const photos = new Array(layout.slots.length).fill(null); // ImageBitmap | <img>
  const frames = new Array(layout.slots.length).fill(null); // enquadramento de cada foto: { zoom, cx, cy }
  let adjusting = -1;
  let themeId = "noite";
  let selected = 0;
  let busy = false;
  let cameraOpen = false;

  const root = document.createElement("div");
  root.className = "collage-editor";
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-modal", "true");
  root.setAttribute("aria-label", `Colagem ${layout.label}`);
  root.innerHTML = `
    <div class="collage-top">
      <button class="round-btn" type="button" data-act="close" aria-label="Fechar">${icons.close}</button>
      <strong class="collage-title">${escapeHtml(layout.label)}</strong>
      <span style="width:2.9rem"></span>
    </div>
    <div class="collage-stage" data-stage><canvas data-board></canvas></div>
    <div class="collage-bottom">
      <div class="rail" role="group" aria-label="Cor da colagem">${themes.map(t => `<button class="chip" type="button" data-theme="${t.id}" aria-pressed="${t.id === themeId}"><span class="chip-thumb" style="background:${t.bg}"></span><span>${t.label}</span></button>`).join("")}</div>
      <div class="adjust-bar" data-adjust hidden>
        <p>Arraste a foto para posicionar o rosto. Use dois dedos ou a barra para aproximar.</p>
        <input class="adjust-zoom" type="range" min="1" max="3" step="0.01" value="1" aria-label="Aproximar a foto" data-zoom />
        <div class="two-cols">
          <button class="btn btn-ghost" type="button" data-center>Centralizar no rosto</button>
          <button class="btn btn-primary" type="button" data-done>Pronto</button>
        </div>
      </div>
      <div class="upload-info" data-info hidden><strong data-label>Preparando</strong><div class="progress"><div data-bar></div></div></div>
      <div class="review-actions">
        <button class="btn btn-primary btn-block" type="button" data-act="publish" disabled>Publicar colagem</button>
        <div class="two-cols">
          <button class="btn btn-ghost" type="button" data-act="save" disabled>Salvar sem publicar</button>
          <button class="btn btn-ghost" type="button" data-act="reset">Recomeçar</button>
        </div>
      </div>
    </div>`;
  document.body.appendChild(root);
  document.documentElement.style.overflow = "hidden";

  const stage = root.querySelector("[data-stage]");
  const board = root.querySelector("[data-board]");
  const publishButton = root.querySelector('[data-act="publish"]');
  const saveButton = root.querySelector('[data-act="save"]');
  const ctx = board.getContext("2d");

  const filled = () => photos.filter(Boolean).length;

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
    ctx.clearRect(0, 0, board.width, board.height);
    drawCollage(ctx, layout, themeId, photos, { scale: board.width / layout.w, showEmpty: true, activeIndex: selected, frames, adjustIndex: adjusting });
    const total = layout.slots.length;
    const done = filled();
    publishButton.disabled = busy || done !== total;
    saveButton.disabled = busy || done !== total;
  }

  /* ---------- origem da foto de cada quadro ---------- */
  function sheet(html) {
    const el = document.createElement("div");
    el.className = "sheet-backdrop";
    el.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${html}</div>`;
    root.appendChild(el);
    const closeSheet = () => el.remove();
    el.addEventListener("click", event => { if (event.target === el) closeSheet(); });
    return { el, body: el.firstElementChild, close: closeSheet };
  }

  function chooseSource(index) {
    if (busy || cameraOpen) return;
    selected = index;
    redraw();
    const { body, close } = sheet(`
      <h2>Quadro ${index + 1}</h2>
      <button class="sheet-option" type="button" data-src="camera"><span>${icons.camera}</span><b>Tirar foto agora</b><small>Com filtros e efeitos da festa, ou sem nada</small></button>
      <button class="sheet-option" type="button" data-src="library"><span>${icons.user}</span><b>Minhas fotos</b><small>Rascunhos e publicações de Meus cliques</small></button>
      ${photos[index] ? `<button class="sheet-option" type="button" data-src="adjust"><span>${icons.user}</span><b>Ajustar o enquadramento</b><small>Mover e aproximar o rosto neste quadro</small></button>` : ""}
      ${photos[index] ? `<button class="sheet-option" type="button" data-src="clear"><span>${icons.close}</span><b>Esvaziar este quadro</b></button>` : ""}`);
    body.addEventListener("click", event => {
      const option = event.target.closest("[data-src]");
      if (!option) return;
      close();
      if (option.dataset.src === "camera") takePhoto(index);
      else if (option.dataset.src === "library") openLibrary(index);
      else if (option.dataset.src === "adjust") startAdjust(index);
      else { photos[index] = null; frames[index] = null; redraw(); }
    });
  }

  async function takePhoto(index) {
    if (busy || cameraOpen) return;
    cameraOpen = true;
    beginEarly();
    requestMotionPermission();
    try {
      const { openCamera } = await import("./camera.js");
      await openCamera({
        pick: {
          title: `Quadro ${index + 1}`,
          onPick: async ({ blob }) => {
            cameraOpen = false;
            await place(index, blob);
          },
        },
      });
    } catch (error) {
      toast(error.message || "Não foi possível abrir a câmera.", "error");
    } finally {
      const watcher = setInterval(() => {
        if (!document.querySelector(".studio")) { cameraOpen = false; clearInterval(watcher); }
      }, 250);
    }
  }

  async function place(index, blob) {
    try {
      const bitmap = await loadBitmap(blob);
      photos[index] = bitmap;
      frames[index] = { ...DEFAULT_FRAME };
      // vai para o próximo quadro vazio, para o usuário não precisar procurar
      const next = photos.findIndex(item => !item);
      if (next !== -1) selected = next;
      redraw();
      // centraliza no rosto assim que o rastreador responder (a colagem já aparece com o recorte padrão)
      autoFrame(bitmap, layout.slots[index]).then(frame => {
        if (photos[index] === bitmap) { frames[index] = frame; redraw(); syncAdjust(); }
      });
    } catch {
      toast("Não foi possível usar essa foto. Tente de novo.", "error");
    }
  }

  async function openLibrary(index) {
    const { body, close } = sheet(`<h2>Minhas fotos</h2><p class="sheet-note" data-note>Carregando…</p><div class="lib-grid" data-lib></div>`);
    const lib = body.querySelector("[data-lib]");
    const note = body.querySelector("[data-note]");
    const urls = [];
    const items = [];
    const drafts = (await listDrafts()).filter(item => item.kind === "foto");
    for (const draft of drafts) items.push({ label: "Rascunho", thumb: URL.createObjectURL(draft.blob), blob: draft.blob });
    urls.push(...items.map(item => item.thumb));
    try {
      const userId = getUserId();
      if (userId) {
        const { photos: mine } = await fetchFeed({ userId, sort: "newest", limit: 48 });
        for (const photo of mine) if (photo.media_type !== "boomerang") items.push({ label: "Publicada", thumb: photo.preview_url, url: photo.preview_url });
      }
    } catch { /* segue só com os rascunhos */ }
    if (!body.isConnected) { urls.forEach(url => URL.revokeObjectURL(url)); return; }
    note.textContent = items.length ? "Toque na foto que quer usar neste quadro." : "Você ainda não tem fotos. Tire uma agora e ela fica guardada aqui.";
    lib.innerHTML = items.map((item, i) => `<button class="lib-item" type="button" data-i="${i}"><img src="${item.thumb}" alt="" loading="lazy" /><span>${item.label}</span></button>`).join("");
    lib.addEventListener("click", async event => {
      const button = event.target.closest("[data-i]");
      if (!button) return;
      const item = items[Number(button.dataset.i)];
      button.disabled = true;
      try {
        const blob = item.blob || await (await fetch(item.url)).blob();
        close();
        urls.forEach(url => URL.revokeObjectURL(url));
        await place(index, blob);
      } catch {
        button.disabled = false;
        toast("Não foi possível carregar essa foto.", "error");
      }
    });
    const observer = new MutationObserver(() => {
      if (!body.isConnected) { urls.forEach(url => URL.revokeObjectURL(url)); observer.disconnect(); }
    });
    observer.observe(root, { childList: true, subtree: true });
  }

  /* ---------- ajuste manual do enquadramento ---------- */
  const adjustBar = root.querySelector("[data-adjust]");
  const zoomInput = root.querySelector("[data-zoom]");
  const actionsBox = root.querySelector(".review-actions");

  function syncAdjust() {
    if (adjusting !== -1 && frames[adjusting]) zoomInput.value = String(frames[adjusting].zoom);
  }

  function startAdjust(index) {
    if (!photos[index]) return;
    adjusting = index;
    selected = index;
    adjustBar.hidden = false;
    actionsBox.hidden = true;
    board.style.touchAction = "none";
    syncAdjust();
    redraw();
  }

  function stopAdjust() {
    adjusting = -1;
    adjustBar.hidden = true;
    actionsBox.hidden = false;
    board.style.touchAction = "";
    redraw();
  }

  function moveFrame(dxCss, dyCss) {
    const frame = frames[adjusting];
    const image = photos[adjusting];
    if (!frame || !image) return;
    const slot = layout.slots[adjusting];
    const k = layout.w / board.getBoundingClientRect().width; // pixels da colagem por pixel da tela
    const { iw, ih, scale } = cropSize(image, slot, frame.zoom);
    frame.cx = Math.min(1, Math.max(0, frame.cx - (dxCss * k) / scale / iw));
    frame.cy = Math.min(1, Math.max(0, frame.cy - (dyCss * k) / scale / ih));
    redraw();
  }

  function setZoom(value) {
    const frame = frames[adjusting];
    if (!frame) return;
    frame.zoom = Math.min(3, Math.max(1, value));
    zoomInput.value = String(frame.zoom);
    redraw();
  }

  const pointers = new Map();
  let pinchStart = null;
  board.addEventListener("pointerdown", event => {
    if (adjusting === -1) return;
    const rect = board.getBoundingClientRect();
    const hit = hitSlot(layout, event.clientX - rect.left, event.clientY - rect.top, rect.width);
    if (hit !== adjusting && pointers.size === 0) return;
    board.setPointerCapture?.(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinchStart = { dist: Math.hypot(a.x - b.x, a.y - b.y), zoom: frames[adjusting].zoom };
    }
    event.preventDefault();
  });
  board.addEventListener("pointermove", event => {
    if (adjusting === -1 || !pointers.has(event.pointerId)) return;
    const last = pointers.get(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 2 && pinchStart) {
      const [a, b] = [...pointers.values()];
      setZoom(pinchStart.zoom * (Math.hypot(a.x - b.x, a.y - b.y) / pinchStart.dist));
    } else if (pointers.size === 1) {
      moveFrame(event.clientX - last.x, event.clientY - last.y);
    }
    event.preventDefault();
  });
  const endPointer = event => { pointers.delete(event.pointerId); if (pointers.size < 2) pinchStart = null; };
  board.addEventListener("pointerup", endPointer);
  board.addEventListener("pointercancel", endPointer);
  board.addEventListener("wheel", event => {
    if (adjusting === -1) return;
    event.preventDefault();
    setZoom(frames[adjusting].zoom * (event.deltaY < 0 ? 1.06 : 0.94));
  }, { passive: false });
  zoomInput.addEventListener("input", () => setZoom(Number(zoomInput.value)));
  root.querySelector("[data-done]").addEventListener("click", stopAdjust);
  root.querySelector("[data-center]").addEventListener("click", async event => {
    const button = event.currentTarget;
    const index = adjusting;
    if (index === -1) return;
    button.disabled = true;
    const frame = await autoFrame(photos[index], layout.slots[index]);
    button.disabled = false;
    if (adjusting !== index) return;
    frames[index] = frame;
    syncAdjust();
    redraw();
    if (frame.zoom === 1 && frame.cy === DEFAULT_FRAME.cy && frame.cx === DEFAULT_FRAME.cx) toast("Não encontrei um rosto nessa foto. Arraste para ajustar.", "info");
  });

  board.addEventListener("click", event => {
    if (adjusting !== -1) return;
    const rect = board.getBoundingClientRect();
    const index = hitSlot(layout, event.clientX - rect.left, event.clientY - rect.top, rect.width);
    if (index !== -1) chooseSource(index);
  });

  root.querySelectorAll("[data-theme]").forEach(button => button.addEventListener("click", () => {
    themeId = button.dataset.theme;
    root.querySelectorAll("[data-theme]").forEach(item => item.setAttribute("aria-pressed", String(item === button)));
    redraw();
  }));

  root.querySelector('[data-act="reset"]').addEventListener("click", () => {
    if (busy) return;
    photos.fill(null);
    frames.fill(null);
    stopAdjust();
    selected = 0;
    redraw();
  });

  async function close(force = false) {
    if (busy) return;
    if (!force && filled() > 0 && !(await confirmDialog({ title: "Descartar a colagem?", message: "As fotos tiradas continuam guardadas em Meus cliques.", confirmLabel: "Descartar", cancelLabel: "Continuar editando", danger: true }))) return;
    window.removeEventListener("resize", fit);
    window.visualViewport?.removeEventListener("resize", fit);
    root.remove();
    document.documentElement.style.overflow = "";
  }
  root.querySelector('[data-act="close"]').addEventListener("click", () => close());

  saveButton.addEventListener("click", async () => {
    if (busy || filled() !== layout.slots.length) return;
    busy = true;
    redraw();
    try {
      const { blob, width, height } = await collageToBlob(layout, themeId, photos, frames);
      const draft = await saveDraft(blob, { kind: "colagem", width, height });
      if (!draft) throw new Error("Não foi possível guardar neste aparelho.");
      toast("Colagem guardada em Meus cliques.");
      busy = false;
      close(true);
      onSaved(draft);
    } catch (error) {
      busy = false;
      redraw();
      toast(error.message || "Não foi possível guardar a colagem.", "error");
    }
  });

  publishButton.addEventListener("click", async () => {
    if (busy || filled() !== layout.slots.length) return;
    if (!navigator.onLine) return toast("Você está sem internet. Tente de novo quando voltar.", "error");
    busy = true;
    publishButton.disabled = true;
    saveButton.disabled = true;
    publishButton.textContent = "Publicando";
    const info = root.querySelector("[data-info]");
    const label = root.querySelector("[data-label]");
    const bar = root.querySelector("[data-bar]");
    info.hidden = false;
    try {
      const { blob, width, height } = await collageToBlob(layout, themeId, photos, frames);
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
      redraw();
      toast(error.message || "Não foi possível publicar a colagem.", "error", 6000);
    }
  });

  window.addEventListener("resize", fit);
  window.visualViewport?.addEventListener("resize", fit);
  requestAnimationFrame(fit);
  return { close };
}

