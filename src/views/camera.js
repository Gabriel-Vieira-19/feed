import { filtrosConfig, getEnabledEffects } from "../camera/filtrosConfig.js";
import { publishCapture } from "../lib/drive.js";
import { saveDraft } from "../lib/drafts.js";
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

/*
  Modo "pick" (usado pelas colagens): só foto, sem boomerang, sem publicar e sem galeria.
  Ao confirmar, chama onPick({ blob, width, height }) e fecha. Só entra imagem tirada aqui dentro.
*/
export async function openCamera({ restore = null, onPublished = () => {}, onSaved = () => {}, pick = null } = {}) {
  const effects = getEnabledEffects();

  const root = document.createElement("div");
  root.className = "studio";
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-modal", "true");
  root.setAttribute("aria-label", "Câmera da festa");
  root.innerHTML = `
    <div class="stage-wrap" data-wrap>
      <div class="stage" data-stage style="width:0;height:0">
        <video class="is-source" playsinline muted autoplay></video>
        <canvas></canvas>
        <div class="rec-bar" data-recbar></div>
        <div class="stage-note" data-note hidden></div>
      </div>
    </div>
    <div class="studio-top">
      <button class="round-btn glass" type="button" data-act="close" aria-label="Fechar câmera">${icons.close}</button>
      <div class="studio-actions">
        <button class="round-btn glass" type="button" data-act="flash" aria-label="Flash" aria-pressed="false" hidden>${icons.bolt}</button>
        <button class="round-btn glass" type="button" data-act="flip" aria-label="Virar câmera">${icons.flip}</button>
      </div>
    </div>
    <div class="studio-rail" data-rail></div>
    <div class="studio-bottom" data-bottom></div>
    <div class="screen-flash" data-screenflash aria-hidden="true"></div>`;
  document.body.appendChild(root);
  document.documentElement.style.overflow = "hidden";

  const wrap = root.querySelector("[data-wrap]");
  const stageEl = root.querySelector("[data-stage]");
  const video = root.querySelector("video");
  const canvas = root.querySelector("canvas");
  const note = root.querySelector("[data-note]");
  const recBar = root.querySelector("[data-recbar]");
  const bottom = root.querySelector("[data-bottom]");
  const rail = root.querySelector("[data-rail]");
  const flipButton = root.querySelector('[data-act="flip"]');
  const flashButton = root.querySelector('[data-act="flash"]');
  const screenFlash = root.querySelector("[data-screenflash]");

  let studio = null;
  let closed = false;
  let mode = "photo"; // "photo" | "boomerang"
  let panel = null; // "filters" | "effects" | null (câmera limpa, como no Instagram)
  let busy = false;
  let capture = null; // { blob, mediaType, uploadGroupId, durationMs, width, height }
  let reviewUrl = null;
  let videoSize = { width: 9, height: 16 };

  /* ---------- flash ---------- */
  // Câmera de trás: a lanterna acende só na hora do clique (onde o aparelho deixa).
  // Câmera da frente: a tela acende em branco na foto, e vira um "anel de luz" enquanto grava o boomerang.
  const FLASH_KEY = "feed_flash_on";
  const FLASH_HINT_KEY = "feed_flash_hint";
  const store = {
    get: key => { try { return localStorage.getItem(key); } catch { return null; } },
    set: (key, value) => { try { localStorage.setItem(key, value); } catch { /* sem armazenamento */ } },
  };
  let flashOn = store.get(FLASH_KEY) === "1";
  let topVisible = true;
  const flashAvailable = () => Boolean(studio) && (studio.facing === "user" || studio.torchSupported);
  const refreshFlashButton = () => {
    flashButton.hidden = !topVisible || !flashAvailable();
    flashButton.setAttribute("aria-pressed", String(flashOn));
    flashButton.setAttribute("aria-label", flashOn ? "Flash ligado" : "Flash desligado");
  };
  const setTopButtons = visible => {
    topVisible = visible;
    flipButton.hidden = !visible;
    refreshFlashButton();
  };
  /**
   * Acende a luz para o clique e devolve a função que apaga. Sem flash ligado (ou sem como acender) não faz nada.
   * kind: "photo" (tela toda em branco por instantes) ou "video" (anel de luz com a prévia visível).
   */
  async function lightUp(kind) {
    if (!flashOn || !flashAvailable()) return { off: async () => {}, screen: false };
    if (studio.facing === "user") {
      // A força do flash acompanha o escuro: com a tela no máximo, num ambiente já meio claro, ele pesa menos e não estoura o rosto.
      const power = Math.min(1, 0.45 + 0.55 * studio.darkness);
      screenFlash.style.setProperty("--flash", String(power));
      root.style.setProperty("--ring-bg", `rgb(${Math.round(10 + 245 * power)}, ${Math.round(24 + 229 * power)}, ${Math.round(46 + 200 * power)})`);
      if (kind === "photo") screenFlash.classList.add("is-on");
      else root.classList.add("is-ringlight");
      studio.setLightBoost(true); // a luz automática responde rápido enquanto a tela ilumina o rosto
      // Espera um pouco mais: a luz da tela precisa chegar ao rosto e a câmera, ajustar a exposição.
      await new Promise(resolve => setTimeout(resolve, kind === "photo" ? 650 : 450));
      return {
        screen: kind === "photo",
        off: async () => { studio?.setLightBoost(false); screenFlash.classList.remove("is-on"); root.classList.remove("is-ringlight"); },
      };
    }
    const ok = await studio.setTorch(true);
    if (ok) await new Promise(resolve => setTimeout(resolve, 380));
    return { screen: false, off: async () => { if (ok) await studio.setTorch(false); } };
  }

  const showNote = text => {
    note.textContent = text;
    note.hidden = !text;
  };

  /* ---------- tamanho do palco: encaixa a imagem sem cortar e sem esticar ---------- */
  function layoutStage() {
    const box = wrap.getBoundingClientRect();
    const availW = Math.max(0, box.width);
    const availH = Math.max(0, box.height);
    if (!availW || !availH) return;
    const scale = Math.min(availW / videoSize.width, availH / videoSize.height);
    stageEl.style.width = `${Math.floor(videoSize.width * scale)}px`;
    stageEl.style.height = `${Math.floor(videoSize.height * scale)}px`;
  }
  // A câmera fica ENTRE o topo e os controles: nada de botão ou painel por cima da imagem e dos efeitos.
  // Sempre que o topo ou o painel de baixo mudam de altura (abas, listas, revisão), o palco se recalcula.
  const topEl = root.querySelector(".studio-top");
  const syncInsets = () => {
    root.style.setProperty("--top-h", `${topEl.offsetHeight}px`);
    root.style.setProperty("--bottom-h", `${bottom.offsetHeight}px`);
    layoutStage();
  };
  const onResize = () => syncInsets();
  let resizeObserver = null;
  if ("ResizeObserver" in window) {
    resizeObserver = new ResizeObserver(syncInsets);
    resizeObserver.observe(wrap);
    resizeObserver.observe(topEl);
    resizeObserver.observe(bottom);
  }
  window.visualViewport?.addEventListener("resize", onResize);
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
    window.visualViewport?.removeEventListener("resize", onResize);
    resizeObserver?.disconnect();
    window.removeEventListener("orientationchange", onResize);
    document.removeEventListener("visibilitychange", onVisibility);
    document.removeEventListener("keydown", onKey);
    if (reviewUrl) URL.revokeObjectURL(reviewUrl);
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
    rail.hidden = false;
    rail.innerHTML = `
      <button class="rail-btn" type="button" data-panel="filters" aria-pressed="${panel === "filters"}"><span class="glass">${icons.palette}</span><small>Filtros</small></button>
      <button class="rail-btn" type="button" data-panel="effects" aria-pressed="${panel === "effects"}"><span class="glass">${icons.sparkle}</span><small>Efeitos</small></button>`;
    bottom.innerHTML = `
      <div data-panel-body></div>
      <div class="capture-row">
        ${pick || mode !== "photo" ? "<span></span>" : `<label class="rail-btn native-cam" title="Câmera do celular: flash de verdade e foto em alta qualidade, sem filtros e efeitos"><span class="glass">${icons.camera}</span><small>Nativa</small><input type="file" accept="image/*" capture="environment" hidden data-native /></label>`}
        <button class="shutter" type="button" data-act="shoot" aria-label="${mode === "photo" ? "Tirar foto" : "Gravar boomerang"}"><span>${escapeHtml(shutterLabel())}</span></button>
        <span></span>
      </div>
      <div class="mode-switch" role="group" aria-label="Tipo de registro">
        <button type="button" data-mode="photo" aria-pressed="${mode === "photo"}">${pick ? escapeHtml(pick.title || "Foto") : "Foto"}</button>
        ${pick ? "" : `<button type="button" data-mode="boomerang" aria-pressed="${mode === "boomerang"}" ${studio?.supportsBoomerang === false ? "disabled title=\"Este navegador não grava boomerang\"" : ""}>Boomerang</button>`}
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
    const keepScroll = body.querySelector(".rail")?.scrollLeft || 0;
    queueMicrotask(() => { const rail = body.querySelector(".rail"); if (rail && keepScroll) rail.scrollLeft = keepScroll; });
    if (!panel) {
      body.innerHTML = "";
    } else if (panel === "filters") {
      body.innerHTML = `<div class="rail">${presets().map(p => chip({ id: p.id, label: p.label, group: "preset", swatch: p.swatch, pressed: (studio?.presetId || "original") === p.id })).join("")}</div>`;
    } else if (panel === "effects") {
      body.innerHTML = `<div class="rail">${effects.map(e => chip({ id: e.id, label: e.label, group: "effect", thumb: e.thumb, pressed: (studio?.effectId || "none") === e.id })).join("")}</div>`;
    }
  }
  const presets = () => filtrosConfig.colorPresets;

  // Câmera nativa do celular: usa o flash de verdade e a qualidade total do aparelho (sem filtros nem efeitos).
  async function onNativePhoto(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || busy) return;
    if (!file.type.startsWith("image/")) return toast("Escolha uma imagem.", "error");
    let width = null;
    let height = null;
    try {
      const bitmap = await createImageBitmap(file); // já considera a rotação gravada pelo celular
      width = bitmap.width; height = bitmap.height; bitmap.close?.();
    } catch { /* sem medidas: o feed usa o formato padrão */ }
    capture = { blob: file, mediaType: "photo", uploadGroupId: uuid(), width, height };
    savePendingCapture(file, { mediaType: "photo", uploadGroupId: capture.uploadGroupId, width, height }).catch(() => {});
    showReview();
  }
  bottom.addEventListener("change", event => { if (event.target.matches?.("[data-native]")) onNativePhoto(event); });

  const onControls = async event => {
    if (busy) return;
    const target = event.target.closest("button");
    if (!target) return;

    if (target.dataset.panel) {
      panel = panel === target.dataset.panel ? null : target.dataset.panel;
      rail.querySelectorAll("[data-panel]").forEach(el => el.setAttribute("aria-pressed", String(el.dataset.panel === panel)));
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
    } else if (target.dataset.effect) {
      await chooseEffect(target);
    } else if (target.dataset.act === "shoot") {
      await shoot();
    }
  };
  bottom.addEventListener("click", onControls);
  rail.addEventListener("click", onControls);

  async function chooseEffect(target) {
    const id = target.dataset.effect;
    if (!studio) return;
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
    renderPanelBody();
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
    if (!studio?.isOpen || busy) return;
    busy = true;
    const shutter = bottom.querySelector('[data-act="shoot"]');
    shutter.disabled = true;
    let light = { off: async () => {}, screen: false };
    try {
      if (mode === "photo") {
        light = await lightUp("photo");
        studio.freezeLight(true); // a luz fica como a pessoa viu, sem mudar no meio do registro
        if (!light.screen) flash();
        const shot = await studio.capturePhoto();
        studio.freezeLight(false);
        await light.off(); // apaga logo depois do clique
        capture = { blob: shot.blob, mediaType: "photo", uploadGroupId: uuid(), width: shot.width, height: shot.height };
      } else {
        showNote("Mexa! Gravando…");
        recBar.style.width = "0";
        light = await lightUp("video");
        studio.freezeLight(true);
        // A barra enche junto com a gravação (a parte que será repetida). Depois, só monta o vai-e-volta.
        const result = await studio.recordBoomerang(progress => {
          if (progress.phase === "capture") recBar.style.width = `${Math.round(progress.value * 100)}%`;
          else {
            light.off(); // acabou de gravar: apaga a luz
            light = { off: async () => {}, screen: false };
            showNote("Montando o boomerang…"); recBar.classList.add("is-busy");
          }
        });
        studio.freezeLight(false);
        await light.off();
        recBar.classList.remove("is-busy");
        capture = { blob: result.blob, mediaType: "boomerang", uploadGroupId: uuid(), durationMs: result.durationMs, width: result.width, height: result.height };
      }
      // Cópia de segurança em segundo plano: nunca pode travar a tela de revisão (o IndexedDB do iOS às vezes não responde).
      if (!pick) try {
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
      studio?.freezeLight(false);
      await light.off();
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
    setTopButtons(false);
    rail.hidden = true;

    bottom.innerHTML = `
      <div class="upload-info" data-info hidden>
        <strong data-label>Preparando</strong>
        <div class="progress"><div data-bar></div></div>
        <p data-hint>Não feche esta tela. Se a internet cair, a próxima tentativa continua de onde parou.</p>
      </div>
      <div class="review-actions">
        <button class="btn btn-primary btn-block" type="button" data-act="publish">${pick ? "Usar esta foto" : "Publicar na festa"}</button>
        ${pick ? "" : `<button class="btn btn-ghost btn-block" type="button" data-act="draft">Salvar em Meus cliques (sem publicar)</button>`}
        <button class="btn btn-ghost btn-block" type="button" data-act="retake">${capture.mediaType === "boomerang" ? "Gravar outro" : "Tirar outra"}</button>
      </div>`;
    bottom.querySelector('[data-act="draft"]')?.addEventListener("click", saveForLater);
    bottom.querySelector('[data-act="publish"]').addEventListener("click", publish);
    bottom.querySelector('[data-act="retake"]').addEventListener("click", retake);
  }

  async function retake() {
    if (busy) return;
    capture = null;
    if (!pick) await clearPendingCapture();
    if (reviewUrl) URL.revokeObjectURL(reviewUrl);
    reviewUrl = null;
    stageEl.querySelectorAll("[data-review]").forEach(el => el.remove());
    setTopButtons(true);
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

  async function saveForLater() {
    if (busy || !capture) return;
    const draft = await saveDraft(capture.blob, { kind: capture.mediaType === "boomerang" ? "boomerang" : "foto", width: capture.width, height: capture.height, durationMs: capture.durationMs });
    if (!draft) return toast("Não foi possível guardar neste aparelho. Publique agora ou tire outra.", "error", 5000);
    await clearPendingCapture();
    toast(capture.mediaType === "boomerang" ? "Boomerang guardado em Meus cliques. Publique quando quiser." : "Guardada em Meus cliques. Publique quando quiser.");
    close();
    onSaved(draft);
  }

  async function publish() {
    if (busy || !capture) return;
    if (pick) {
      const result = { blob: capture.blob, width: capture.width, height: capture.height };
      // Toda foto tirada na colagem também fica guardada em Meus cliques para usar de novo.
      saveDraft(capture.blob, { kind: "foto", width: capture.width, height: capture.height }).catch(() => {});
      close();
      pick.onPick(result);
      return;
    }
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
    // Os controles já aparecem; o disparo só libera quando o vídeo chegar.
    renderControls();
    bottom.querySelector('[data-act="shoot"]').disabled = true;
    try {
      const { CameraStudio } = await import("../camera/CameraStudio.js");
      if (closed) return;
      if (!studio) {
        studio = new CameraStudio({
          canvas,
          video,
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
      refreshFlashButton();
      studio.warmup();
    } catch (error) {
      console.error(error);
      showNote("");
      renderCameraFallback(error);
    }
  }

  flashButton.addEventListener("click", () => {
    if (busy) return;
    flashOn = !flashOn;
    store.set(FLASH_KEY, flashOn ? "1" : "0");
    refreshFlashButton();
    if (flashOn && !store.get(FLASH_HINT_KEY)) {
      store.set(FLASH_HINT_KEY, "1");
      showNote(studio?.facing === "user"
        ? "Flash ligado: a tela acende na hora da foto."
        : "Flash ligado: a lanterna acende na hora da foto.");
      setTimeout(() => !busy && showNote(""), 2600);
    }
  });

  flipButton.addEventListener("click", async () => {
    if (!studio || busy) return;
    busy = true;
    try {
      await studio.flip();
    } catch (error) {
      toast(error.message || "Não foi possível virar a câmera.", "error");
    } finally {
      busy = false;
      refreshFlashButton(); // a lanterna só existe na câmera de trás de alguns aparelhos
    }
  });

  /* Se a câmera não abrir (permissão negada, navegador sem suporte), ainda dá para publicar
     uma foto tirada com o app de câmera do celular, só que sem filtros e efeitos. */
  function renderCameraFallback(error) {
    setTopButtons(false);
    rail.hidden = true;
    if (pick) {
      bottom.innerHTML = `
        <div class="upload-info"><strong>${escapeHtml(error?.message || "A câmera não abriu.")}</strong>
        <p>Nas colagens só valem fotos tiradas pela câmera do app. Libere a câmera no navegador e tente de novo.</p></div>
        <div class="review-actions"><button class="btn btn-primary btn-block" type="button" data-act="retry">Tentar abrir a câmera de novo</button></div>`;
      bottom.querySelector('[data-act="retry"]').addEventListener("click", () => startCamera());
      return;
    }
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
      setTopButtons(false);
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
