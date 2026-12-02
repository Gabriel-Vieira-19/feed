import { filtrosConfig, getEnabledEffects } from "./filtrosConfig.js";
import { CameraSession } from "./CameraSession.js";
import { StageRenderer } from "./StageRenderer.js";
import { FaceTracker } from "./FaceTracker.js";
import { boomerangSupported, recordBoomerang } from "./boomerang.js";

/*
  Orquestra a câmera da festa: abre o vídeo, desenha tudo no canvas, aplica filtro/efeito/moldura
  e captura foto ou boomerang. A tela (views/camera.js) só conversa com esta classe.
*/

function mergeColor(presetParams, sliders) {
  const ranges = filtrosConfig.sliderRanges;
  const base = presetParams || {};
  return {
    ...base,
    temperature: (base.temperature ?? 0) + sliders.temperature * ranges.temperature,
    contrast: (base.contrast ?? 1) * (1 + sliders.contrast * ranges.contrast),
    brightness: (base.brightness ?? 0) + sliders.brightness * ranges.brightness,
  };
}

export class CameraStudio {
  constructor({ canvas, video, debug = false, onResize = () => {} }) {
    this.canvas = canvas;
    this.video = video;
    this.onResize = onResize;
    this.session = new CameraSession(video);
    this.stage = new StageRenderer(canvas, { faceConfig: filtrosConfig.face, debug });
    this.tracker = null;
    this.trackerLoading = null;
    this.running = false;
    this.raf = 0;
    this.lastVideoTime = -1;

    this.presetId = "original";
    this.sliders = { temperature: 0, contrast: 0, brightness: 0 };
    this.effectId = "none";
    this.frameId = "none";
    this.#applyColor();
  }

  get facing() { return this.session.facing; }
  get size() { return { width: this.stage.width, height: this.stage.height }; }
  get supportsBoomerang() { return boomerangSupported(filtrosConfig.boomerang); }

  async start(facing = this.session.facing) {
    cancelAnimationFrame(this.raf);
    const dims = await this.session.start(facing);
    this.#fitCanvas(dims.width, dims.height);
    this.stage.attachVideo(this.video);
    this.stage.setMirror(this.session.mirrored);
    this.stage.face.hide();
    this.running = true;
    this.lastVideoTime = -1;
    this.raf = requestAnimationFrame(this.#tick);
  }

  async flip() {
    await this.start(this.session.facing === "user" ? "environment" : "user");
  }

  resume() {
    return this.session.resume();
  }

  /** Para de desenhar (poupa bateria na tela de revisão) mantendo a câmera aberta. */
  pause() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  unpause() {
    if (this.running || !this.session.stream) return;
    this.running = true;
    this.session.resume();
    this.raf = requestAnimationFrame(this.#tick);
  }

  get isOpen() {
    return Boolean(this.session.stream);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.session.stop();
  }

  dispose() {
    this.stop();
    this.tracker?.dispose();
    this.stage.dispose();
  }

  #fitCanvas(videoWidth, videoHeight) {
    const lowEnd = (navigator.hardwareConcurrency || 4) <= 4;
    const maxLong = lowEnd ? filtrosConfig.render.maxLongSideLow : filtrosConfig.render.maxLongSide;
    const scale = Math.min(1, maxLong / Math.max(videoWidth, videoHeight));
    const width = Math.round(videoWidth * scale);
    const height = Math.round(videoHeight * scale);
    this.stage.setSize(width, height);
    this.onResize({ width, height });
  }

  #tick = now => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.#tick);
    const video = this.video;
    if (video.readyState < 2) return;

    if (video.videoWidth && (video.videoWidth !== this.lastW || video.videoHeight !== this.lastH)) {
      this.lastW = video.videoWidth;
      this.lastH = video.videoHeight;
      this.#fitCanvas(this.lastW, this.lastH);
    }

    if (this.stage.face.hasEffect && this.tracker?.ready && video.currentTime !== this.lastVideoTime) {
      this.lastVideoTime = video.currentTime;
      this.stage.face.updatePose(this.tracker.detect(video), this.session.mirrored);
    }
    this.stage.render(now);
  };

  renderNow() {
    this.stage.render(performance.now());
  }

  /* ---------- filtros ---------- */

  #applyColor() {
    const preset = filtrosConfig.colorPresets.find(item => item.id === this.presetId) || filtrosConfig.colorPresets[0];
    this.stage.setColor(mergeColor(preset.params, this.sliders));
  }

  setPreset(id) {
    this.presetId = id;
    this.#applyColor();
  }

  setSlider(name, value) {
    if (!(name in this.sliders)) return;
    this.sliders[name] = Math.max(-1, Math.min(1, Number(value) || 0));
    this.#applyColor();
  }

  resetSliders() {
    this.sliders = { temperature: 0, contrast: 0, brightness: 0 };
    this.#applyColor();
  }

  /* ---------- moldura e efeito ---------- */

  async setFrame(id) {
    const frame = filtrosConfig.frames.find(item => item.id === id) || filtrosConfig.frames[0];
    const ok = await this.stage.setFrame(frame.src);
    this.frameId = ok ? frame.id : "none";
    return ok;
  }

  async #ensureTracker() {
    if (this.tracker?.ready) return true;
    if (!this.trackerLoading) {
      this.tracker = new FaceTracker(filtrosConfig.face);
      this.trackerLoading = this.tracker.init().catch(error => {
        console.warn("MediaPipe indisponível:", error);
        this.tracker = null;
        return null;
      }).finally(() => { this.trackerLoading = null; });
    }
    await this.trackerLoading;
    return Boolean(this.tracker?.ready);
  }

  /** Devolve { ok, reason }. reason: "tracker" (rastreamento não carregou) ou "image" (arquivo do efeito não existe). */
  async setEffect(id) {
    const effect = getEnabledEffects().find(item => item.id === id) || filtrosConfig.effects[0];
    if (!effect.layers.length) {
      this.effectId = "none";
      await this.stage.face.setEffect(effect);
      this.stage.face.hide();
      return { ok: true };
    }
    const trackerOk = await this.#ensureTracker();
    if (!trackerOk) {
      this.effectId = "none";
      await this.stage.face.setEffect(null);
      return { ok: false, reason: "tracker" };
    }
    const imagesOk = await this.stage.face.setEffect(effect);
    this.effectId = imagesOk ? effect.id : "none";
    if (!imagesOk) {
      await this.stage.face.setEffect(null);
      return { ok: false, reason: "image" };
    }
    return { ok: true };
  }

  /* ---------- captura ---------- */

  async capturePhoto() {
    this.stage.render(performance.now());
    const blob = await this.stage.toBlob("image/jpeg", filtrosConfig.render.jpegQuality);
    return { blob, width: this.stage.width, height: this.stage.height };
  }

  async recordBoomerang(onProgress) {
    return recordBoomerang({
      source: this.canvas,
      renderNow: () => this.renderNow(),
      settings: filtrosConfig.boomerang,
      onProgress,
    });
  }
}
