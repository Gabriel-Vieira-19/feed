import { filtrosConfig, getEnabledEffects } from "../camera/filtrosConfig.js";
import { publishCapture } from "../lib/drive.js";
import { clearPendingCapture, savePendingCapture } from "../lib/pending-upload.js";
import { escapeHtml, uuid } from "../lib/utils.js";
import { icons } from "../ui/icons.js";
import { toast } from "../ui/toast.js";

/*
  Tela da câmera. O código pesado (Three.js, MediaPipe, WebGL) só é baixado quando ela abre.

  openCamera({ restore, onPublished }) -> fecha sozinha ao publicar ou ao tocar em fechar.
  restore: { file, meta } de uma captura que ficou pela metade (queda de internet, recarga da página).
*/

const svgAttrs = 'fill="none" stroke="currentColor" stroke-width="1.9"';

function chip({ id, label, group, thumb, swatch, pressed }) {
  const inner = swatch
    ? `<span class="chip-thumb" style="background:${swatch}"></span>`
    : `<span class="chip-thumb">${thumb ? `<img src="${thumb}" alt="" loading="lazy" />` : icons.none.replace("<svg", `<svg width="28" height="28" ${svgAttrs}`)}</span>`;
  return `<button class="chip" type="button" data-${group}="${id}" aria-pressed="${pressed}">${inner}<span>${escapeHtml(label)}</span></button>`;
}

export async function openCamera({ restore = null, onPublished = () => {} } = {}) {
  const query = new URLSearchParams(location.search);
  const calibrating = query.has("calibrar");
  const debug = query.has("debug") || calibrating;
  const effects = getEnabledEffects();

  const root = document.createElement("div");
  root.className = "studio";
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-modal", "true");
  root.setAttribute("aria-label", "Câmera da festa");
  root.innerHTML = `
    <div class="studio-top">
      <button class="round-btn" type="button" data-act="close" aria-label="Fechar câmera">${icons.close}</button>
      <button class="round-btn" type="button" data-act="flip" aria-label="Virar câmera">${icons.flip}</button>
    </div>
    <div class="stage-wrap" data-wrap>
      <div class="stage" data-stage style="width:0;height:0">
        <video class="is-source" playsinline muted autoplay></video>
        <canvas></canvas>
        <div class="rec-bar" data-recbar></div>
        <div class="stage-note" data-note hidden></div>
      </div>
    </div>
    <div class="studio-bottom" data-bottom></div>`;
  document.body.appendChild(root);
  document.documentElement.style.overflow = "hidden";

  const wrap = root.querySelector("[data-wrap]");
  const stageEl = root.querySelector("[data-stage]");
  const video = root.querySelector("video");
  const canvas = root.querySelector("canvas");
  const note = root.querySelector("[data-note]");
  const recBar = root.querySelector("[data-recbar]");
  const bottom = root.querySelector("[data-bottom]");
  const flipButton = root.querySelector('[data-act="flip"]');

  let studio = null;
  let stopCalibration = null;
  let closed = false;
  let mode = "photo"; // "photo" | "boomerang"
  let panel = "filters";
  let busy = false;
  let capture = null; // { blob, mediaType, uploadGroupId, durationMs, width, height }
  let reviewUrl = null;
  let videoSize = { width: 9, height: 16 };

  const showNote = text => {
    note.textContent = text;
    note.hidden = !text;
  };

  /* ---------- tamanho do palco: encaixa a imagem sem cortar e sem esticar ---------- */
  function layoutStage() {
    const box = wrap.getBoundingClientRect();
    const availW = Math.max(0, box.width - 16);
    const availH = Math.max(0, box.height);
    if (!availW || !availH) return;
    const scale = Math.min(availW / videoSize.width, availH / videoSize.height);
    stageEl.style.width = `${Math.floor(videoSize.width * scale)}px`;
    stageEl.style.height = `${Math.floor(videoSize.height * scale)}px`;
  }
  const onResize = () => layoutStage();
  window.addEventListener("resize", onResize);
  window.addEventListener("orientationchange", onResize);

  const onVisibility = () => {
    if (!document.hidden && studio?.isOpen) studio.resume();
  };
  document.addEventListener("visibilitychange", onVisibility);

  /* ---------- fechar ---------- */
  function close() {
    if (closed) return;
    closed = true;
    window.removeEventListener("resize", onResize);
    window.removeEventListener("orientationchange", onResize);
    document.removeEventListener("visibilitychange", onVisibility);
    document.removeEventListener("keydown", onKey);
    if (reviewUrl) URL.revokeObjectURL(reviewUrl);
    stopCalibration?.();
    studio?.dispose();
    root.remove();
    document.documentElement.style.overflow = "";
  }
  const onKey = event => {
    if (event.key === "Escape" && !busy) close();
  };
  document.addEventListener("keydown", onKey);
  root.querySelector('[data-act="close"]').addEventListener("click", () => {
    if (!busy) close();
  });

  /* ---------- painel inferior: controles ---------- */
  function renderControls() {
    const presets = filtrosConfig.colorPresets;
    bottom.innerHTML = `
      <div class="panel-tabs" role="tablist" aria-label="Ajustes">
        <button class="panel-tab" role="tab" type="button" data-panel="filters" aria-selected="${panel === "filters"}">Filtros</button>
        <button class="panel-tab" role="tab" type="button" data-panel="effects" aria-selected="${panel === "effects"}">Efeitos</button>
        <button class="panel-tab" role="tab" type="button" data-panel="frames" aria-selected="${panel === "frames"}">Molduras</button>
      </div>
      <div data-panel-body></div>
      <div class="capture-row">
        <div class="mode-switch" role="group" aria-label="Tipo de registro">
          <button type="button" data-mode="photo" aria-pressed="${mode === "photo"}">Foto</button>
          <button type="button" data-mode="boomerang" aria-pressed="${mode === "boomerang"}" ${studio?.supportsBoomerang === false ? "disabled title=\"Este navegador não grava boomerang\"" : ""}>Boomerang</button>
        </div>
        <button class="shutter" type="button" data-act="shoot" aria-label="${mode === "photo" ? "Tirar foto" : "Gravar boomerang"}"><span>${escapeHtml(shutterLabel())}</span></button>
        <span></span>
      </div>`;
    renderPanelBody();
  }

  function shutterLabel() {
    const match = /(\d{1,3})\s*$/.exec(document.title);
    return match ? match[1] : "";
  }

  function renderPanelBody() {
    const body = bottom.querySelector("[data-panel-body]");
    if (!body) return;
    if (panel === "filters") {
      const s = studio?.sliders || { temperature: 0, contrast: 0, brightness: 0 };
      body.innerHTML = `
        <div class="rail">${presets().map(p => chip({ id: p.id, label: p.label, group: "preset", swatch: p.swatch, pressed: (studio?.presetId || "original") === p.id })).join("")}</div>
        <div class="sliders">
          ${[["temperature", "Temperatura"], ["contrast", "Contraste"], ["brightness", "Brilho"]].map(([key, label]) => `
            <div class="slider-row"><label for="adj-${key}">${label}</label>
              <input id="adj-${key}" type="range" min="-1" max="1" step="0.05" value="${s[key]}" data-slider="${key}" /></div>`).join("")}
        </div>`;
    } else if (panel === "effects") {
      body.innerHTML = `<div class="rail">${effects.map(e => chip({ id: e.id, label: e.label, group: "effect", thumb: e.thumb, pressed: (studio?.effectId || "none") === e.id })).join("")}</div>`;
    } else {
      body.innerHTML = `<div class="rail">${filtrosConfig.frames.map(f => chip({ id: f.id, label: f.label, group: "frame", thumb: f.src, pressed: (studio?.frameId || "none") === f.id })).join("")}</div>`;
    }
  }
  const presets = () => filtrosConfig.colorPresets;

  bottom.addEventListener("click", async event => {
    if (busy) return;
    const target = event.target.closest("button");
    if (!target) return;

    if (target.dataset.panel) {
      panel = target.dataset.panel;
      bottom.querySelectorAll("[data-panel]").forEach(el => el.setAttribute("aria-selected", String(el.dataset.panel === panel)));
      renderPanelBody();
    } else if (target.dataset.mode) {
      mode = target.dataset.mode;
      bottom.querySelectorAll("[data-mode]").forEach(el => el.setAttribute("aria-pressed", String(el.dataset.mode === mode)));
      bottom.querySelector('[data-act="shoot"]').setAttribute("aria-label", mode === "photo" ? "Tirar foto" : "Gravar boomerang");
      showNote(mode === "boomerang" ? "Toque e se mexa por um segundo." : "");
      if (mode === "boomerang") setTimeout(() => !busy && showNote(""), 2600);
    } else if (target.dataset.preset) {
      studio?.setPreset(target.dataset.preset);
      target.parentElement.querySelectorAll("[data-preset]").forEach(el => el.setAttribute("aria-pressed", String(el === target)));
    } else if (target.dataset.frame) {
      const ok = await studio?.setFrame(target.dataset.frame);
      if (ok === false) toast("Não foi possível carregar essa moldura.", "error");
      target.parentElement.querySelectorAll("[data-frame]").forEach(el => el.setAttribute("aria-pressed", String(el.dataset.frame === (studio?.frameId || "none"))));
    } else if (target.dataset.effect) {
      await chooseEffect(target);
    } else if (target.dataset.act === "shoot") {
      await shoot();
    }
  });

  bottom.addEventListener("input", event => {
    const slider = event.target.closest("[data-slider]");
    if (slider) studio?.setSlider(slider.dataset.slider, slider.value);
  });

  async function chooseEffect(target) {
    const id = target.dataset.effect;
    const rail = target.parentElement;
    if (id !== "none") showNote("Preparando o efeito…");
    busy = true;
    const result = await studio.setEffect(id);
    busy = false;
    showNote("");
    if (!result.ok) {
      toast(result.reason === "tracker"
        ? "Não foi possível ligar o rastreamento de rosto neste aparelho."
        : "A imagem desse efeito não foi encontrada.", "error", 4500);
    }
    rail.querySelectorAll("[data-effect]").forEach(el => el.setAttribute("aria-pressed", String(el.dataset.effect === studio.effectId)));
  }

  /* ---------- captura ---------- */
  function flash() {
    const el = document.createElement("div");
    el.style.cssText = "position:absolute;inset:0;background:#fff;opacity:.9;pointer-events:none;transition:opacity .35s ease";
    stageEl.appendChild(el);
    requestAnimationFrame(() => { el.style.opacity = "0"; });
    setTimeout(() => el.remove(), 450);
  }

  async function shoot() {
    if (!studio || busy) return;
    busy = true;
    const shutter = bottom.querySelector('[data-act="shoot"]');
    shutter.disabled = true;
    try {
      if (mode === "photo") {
        flash();
        const shot = await studio.capturePhoto();
        capture = { blob: shot.blob, mediaType: "photo", uploadGroupId: uuid(), width: shot.width, height: shot.height };
      } else {
        showNote("Mexa!");
        recBar.style.width = "0";
        const result = await studio.recordBoomerang(progress => {
          const total = progress.phase === "capture" ? progress.value * 0.5 : 0.5 + progress.value * 0.5;
          recBar.style.width = `${Math.round(total * 100)}%`;
        });
        capture = { blob: result.blob, mediaType: "boomerang", uploadGroupId: uuid(), durationMs: result.durationMs, width: result.width, height: result.height };
      }
      // Cópia de segurança em segundo plano: nunca pode travar a tela de revisão (o IndexedDB do iOS às vezes não responde).
      try {
        savePendingCapture(
          new File([capture.blob], capture.mediaType === "photo" ? "foto.jpg" : "boomerang", { type: capture.blob.type }),
          { mediaType: capture.mediaType, uploadGroupId: capture.uploadGroupId, durationMs: capture.durationMs, width: capture.width, height: capture.height },
        ).catch(() => {});
      } catch { /* sem cópia local */ }
      showNote("");
      recBar.style.width = "0";
      busy = false;
      showReview();
    } catch (error) {
      console.error(error);
      showNote("");
      recBar.style.width = "0";
      toast(error.message || "Não foi possível registrar. Tente de novo.", "error", 5000);
      busy = false;
      shutter.disabled = false;
    }
  }

  /* ---------- revisão e publicação ---------- */
  function showReview() {
    studio?.pause();
    if (reviewUrl) URL.revokeObjectURL(reviewUrl);
    reviewUrl = URL.createObjectURL(capture.blob);

    if (capture.width && capture.height) {
      videoSize = { width: capture.width, height: capture.height };
      layoutStage();
    }
    stageEl.querySelectorAll("[data-review]").forEach(el => el.remove());
    canvas.style.visibility = "hidden";
    const media = capture.mediaType === "boomerang"
      ? `<video data-review src="${reviewUrl}" autoplay muted loop playsinline></video>`
      : `<img data-review src="${reviewUrl}" alt="Prévia do que você registrou" />`;
    stageEl.insertAdjacentHTML("beforeend", media);
    const reviewVideo = stageEl.querySelector("video[data-review]");
    if (reviewVideo) {
      reviewVideo.muted = true;
      reviewVideo.play?.().catch(() => {});
    }
    flipButton.hidden = true;

    bottom.innerHTML = `
      <div class="upload-info" data-info hidden>
        <strong data-label>Preparando</strong>
        <div class="progress"><div data-bar></div></div>
        <p data-hint>Não feche esta tela. Se a internet cair, a próxima tentativa continua de onde parou.</p>
      </div>
      <div class="review-actions">
        <button class="btn btn-primary btn-block" type="button" data-act="publish">Publicar na festa</button>
        <button class="btn btn-ghost btn-block" type="button" data-act="retake">${capture.mediaType === "boomerang" ? "Gravar outro" : "Tirar outra"}</button>
      </div>`;
    bottom.querySelector('[data-act="publish"]').addEventListener("click", publish);
    bottom.querySelector('[data-act="retake"]').addEventListener("click", retake);
  }

  async function retake() {
    if (busy) return;
    capture = null;
    await clearPendingCapture();
    if (reviewUrl) URL.revokeObjectURL(reviewUrl);
    reviewUrl = null;
    stageEl.querySelectorAll("[data-review]").forEach(el => el.remove());
    flipButton.hidden = false;
    canvas.style.visibility = "";
    if (!studio?.isOpen) {
      await startCamera();
      return;
    }
    videoSize = studio.size;
    layoutStage();
    studio.unpause();
    renderControls();
  }

  async function publish() {
    if (busy || !capture) return;
    if (!navigator.onLine) {
      toast("Você está sem internet. Tente de novo quando voltar.", "error");
      return;
    }
    busy = true;
    const publishButton = bottom.querySelector('[data-act="publish"]');
    const retakeButton = bottom.querySelector('[data-act="retake"]');
    const info = bottom.querySelector("[data-info]");
    const label = bottom.querySelector("[data-label]");
    const bar = bottom.querySelector("[data-bar]");
    const hint = bottom.querySelector("[data-hint]");
    publishButton.disabled = true;
    retakeButton.disabled = true;
    publishButton.textContent = "Publicando";
    info.hidden = false;

    try {
      const photo = await publishCapture(capture, progress => {
        label.textContent = progress.label;
        bar.style.width = `${Math.max(2, Math.round(progress.value * 100))}%`;
      });
      await clearPendingCapture();
      toast(capture.mediaType === "boomerang" ? "Boomerang publicado" : "Foto publicada");
      busy = false;
      close();
      onPublished(photo);
    } catch (error) {
      console.error(error);
      busy = false;
      label.textContent = "Não foi possível terminar";
      hint.textContent = navigator.onLine
        ? "Toque em Publicar de novo. O que já foi enviado será reaproveitado."
        : "Seu registro ficou salvo neste aparelho. Quando a internet voltar, toque em Publicar.";
      bar.style.width = "2%";
      publishButton.disabled = false;
      retakeButton.disabled = false;
      publishButton.textContent = "Tentar publicar de novo";
      toast(error.message || "Não foi possível publicar.", "error", 6000);
    }
  }

  /* ---------- câmera ---------- */
  async function startCamera() {
    showNote("Abrindo a câmera…");
    bottom.innerHTML = "";
    try {
      const { CameraStudio } = await import("../camera/CameraStudio.js");
      if (closed) return;
      if (!studio) {
        studio = new CameraStudio({
          canvas,
          video,
          debug,
          onResize: size => {
            videoSize = size;
            layoutStage();
          },
        });
      }
      await studio.start(studio.facing);
      if (closed) { studio.dispose(); return; }
      showNote("");
      layoutStage();
      renderControls();
      if (calibrating && !stopCalibration) {
        const { mountCalibration } = await import("./calibrar.js");
        stopCalibration = mountCalibration(root, studio);
      }
    } catch (error) {
      console.error(error);
      showNote("");
      renderCameraFallback(error);
    }
  }

  flipButton.addEventListener("click", async () => {
    if (!studio || busy) return;
    busy = true;
    try {
      await studio.flip();
    } catch (error) {
      toast(error.message || "Não foi possível virar a câmera.", "error");
    } finally {
      busy = false;
    }
  });

  /* Se a câmera não abrir (permissão negada, navegador sem suporte), ainda dá para publicar
     uma foto tirada com o app de câmera do celular, só que sem filtros e efeitos. */
  function renderCameraFallback(error) {
    flipButton.hidden = true;
    bottom.innerHTML = `
      <div class="upload-info">
        <strong>${escapeHtml(error?.message || "A câmera não abriu.")}</strong>
        <p>Você ainda pode tirar a foto com a câmera do celular, sem filtros e efeitos.</p>
      </div>
      <div class="review-actions">
        <label class="btn btn-primary btn-block" style="cursor:pointer">Usar a câmera do celular
          <input type="file" accept="image/*" capture="environment" hidden data-fallback />
        </label>
        <button class="btn btn-ghost btn-block" type="button" data-act="retry">Tentar abrir a câmera de novo</button>
      </div>`;
    bottom.querySelector('[data-act="retry"]').addEventListener("click", () => startCamera());
    bottom.querySelector("[data-fallback]").addEventListener("change", async event => {
      const file = event.target.files?.[0];
      if (!file) return;
      if (!file.type.startsWith("image/")) return toast("Escolha uma imagem.", "error");
      capture = { blob: file, mediaType: "photo", uploadGroupId: uuid() };
      savePendingCapture(file, { mediaType: "photo", uploadGroupId: capture.uploadGroupId }).catch(() => {});
      flipButton.hidden = true;
      showReview();
    });
  }

  /* ---------- início ---------- */
  if (restore?.file) {
    const { file, meta } = restore;
    capture = {
      blob: file,
      mediaType: meta.mediaType || (file.type.startsWith("video/") ? "boomerang" : "photo"),
      uploadGroupId: meta.uploadGroupId || uuid(),
      durationMs: meta.durationMs || null,
      width: meta.width || null,
      height: meta.height || null,
    };
    layoutStage();
    showReview();
    toast("Encontramos um registro que não foi publicado. Toque em Publicar para terminar.", "info", 5000);
  } else {
    layoutStage();
    await startCamera();
  }

  return { close };
}
