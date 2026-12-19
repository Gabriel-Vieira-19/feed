import { filtrosConfig, getEnabledEffects } from "./filtrosConfig.js";
import { CameraSession } from "./CameraSession.js";
import { StageRenderer } from "./StageRenderer.js";
import { FaceTracker } from "./FaceTracker.js";
import { boomerangSupported, recordBoomerang } from "./boomerang.js";
import { OrientationWatcher, rotateCanvas } from "./orientation.js";

/*
  Orquestra a câmera da festa: abre o vídeo, desenha tudo no canvas, aplica filtro/efeito
  e captura foto ou boomerang. A tela (views/camera.js) só conversa com esta classe.
*/

export class CameraStudio {
  constructor({ canvas, video, onResize = () => {} }) {
    this.canvas = canvas;
    this.video = video;
    this.onResize = onResize;
    this.session = new CameraSession(video);
    this.stage = new StageRenderer(canvas, { faceConfig: filtrosConfig.face });
    this.orientation = new OrientationWatcher();
    this.tracker = null;
    this.trackerLoading = null;
    this.running = false;
    this.raf = 0;
    this.lastVideoTime = -1;

    this.presetId = "original";
    this.sliders = { temperature: 0, contrast: 0, brightness: 0 };
    this.effectId = "none";
    this.#applyColor();
  }

  get facing() { return this.session.facing; }
  get size() { return { width: this.stage.width, height: this.stage.height }; }
  get torchSupported() { return this.session.torchSupported; }
  setTorch(on) { return this.session.setTorch(on); }
  get supportsBoomerang() { return boomerangSupported(filtrosConfig.boomerang); }

  async start(facing = this.session.facing) {
    cancelAnimationFrame(this.raf);
    const dims = await this.session.start(facing);
    this.#fitCanvas(dims.width, dims.height);
    this.stage.attachVideo(this.video);
    this.stage.setMirror(this.session.mirrored);
    this.stage.face.hide();
    // câmera nova: a luz recomeça do normal
    this.exposure = 1; this.gamma = 1; this.sensorBoost = false;
    this.stage.setLight(1, 1);
    this.stage.setDenoise(0);
    this.running = true;
    this.lastVideoTime = -1;
    this.raf = requestAnimationFrame(this.#tick);
  }

  /** Com a câmera já aberta, adianta o que os efeitos vão precisar (rastreamento de rosto e imagens). */
  warmup() {
    const run = () => {
      this.stage.face.preload(getEnabledEffects());
      this.#ensureTracker();
    };
    if ("requestIdleCallback" in window) window.requestIdleCallback(run, { timeout: 1200 });
    else setTimeout(run, 400);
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
    this.orientation.dispose();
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

    if (this.stage.face.needsFace && this.tracker?.ready && video.currentTime !== this.lastVideoTime) {
      this.lastVideoTime = video.currentTime;
      this.stage.face.updateFaces(this.tracker.detectAll(video), this.session.mirrored);
    }
    this.#autoLight(now);
    this.stage.render(now);
  };

  /**
   * Luz automática: a cada instante mede o brilho médio do vídeo (numa miniatura) e, se estiver escuro,
   * sobe o ganho e abre as sombras. O valor muda aos poucos para a imagem não "pulsar".
   * Em festa de luz apagada isso é a diferença entre ver o rosto ou não.
   */
  #autoLight(now) {
    const every = this.lightBoost ? 90 : 260;
    if (now - (this.lightAt || 0) < every) return;
    this.lightAt = now;
    if (!this.meter) {
      this.meter = document.createElement("canvas");
      this.meter.width = 24; this.meter.height = 24;
      this.meterCtx = this.meter.getContext("2d", { willReadFrequently: true });
      this.exposure = 1; this.gamma = 1;
    }
    let mean;
    let brightShare = 0;
    try {
      this.meterCtx.drawImage(this.video, 0, 0, 24, 24);
      const data = this.meterCtx.getImageData(0, 0, 24, 24).data;
      let sum = 0;
      let bright = 0;
      for (let i = 0; i < data.length; i += 4) {
        const luma = (data[i] * 0.2126 + data[i + 1] * 0.7152 + data[i + 2] * 0.0722) / 255;
        sum += luma;
        if (luma > 0.7) bright += 1;
      }
      mean = sum / (data.length / 4);
      brightShare = bright / (data.length / 4);
    } catch { return; }
    let dark = Math.min(1, Math.max(0, (0.42 - mean) / 0.34)); // 0 = claro, 1 = bem escuro
    // Cena com luz forte em parte do quadro (rosto sob uma lâmpada, tela acesa): não clareia.
    dark *= 1 - Math.min(1, Math.max(0, (brightShare - 0.04) / 0.16));
    const targetExposure = 1 + dark * 1.5;      // até ~2,5x (o resto vem da curva e do filtro de ruído)
    const targetGamma = 1 + dark * 0.5;
    // Para clarear anda devagar; para voltar ao normal anda rápido (saiu do escuro, a imagem não pode ficar lavada).
    const k = this.lightBoost ? 0.6 : (targetExposure < this.exposure ? 0.55 : 0.22);
    this.exposure += (targetExposure - this.exposure) * k;
    this.gamma += (targetGamma - this.gamma) * k;
    if (Math.abs(this.exposure - 1) < 0.02) { this.exposure = 1; this.gamma = 1; }
    this.stage.setLight(this.exposure, this.gamma);
    this.stage.setDenoise(Math.min(1, (this.exposure - 1) / 1.2));
    // exposição do aparelho (Android): liga bem no escuro e desliga com folga quando clareia
    if (!this.sensorBoost && dark > 0.6) { this.sensorBoost = true; this.session.brightenSensor(true); }
    else if (this.sensorBoost && dark < 0.15) { this.sensorBoost = false; this.session.brightenSensor(false); }
  }

  /** Durante o flash da tela o ajuste responde mais rápido. */
  setLightBoost(on) {
    this.lightBoost = Boolean(on);
  }

  renderNow() {
    this.stage.render(performance.now());
  }

  /* ---------- filtros ---------- */

  #applyColor() {
    const preset = filtrosConfig.colorPresets.find(item => item.id === this.presetId) || filtrosConfig.colorPresets[0];
    this.stage.setColor(preset.params);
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

  /* ---------- efeito ---------- */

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
    if (!effect.kind) {
      this.effectId = "none";
      await this.stage.face.setEffect(effect);
      this.stage.face.hide();
      return { ok: true };
    }
    // Efeitos que não seguem o rosto (confete, chamada) nem carregam o MediaPipe.
    const trackerOk = effect.needsFace === false ? true : await this.#ensureTracker();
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

  /**
   * Quanto girar a imagem ao registrar (vale para as duas câmeras: o canvas, espelhado ou não, é o que aparece na tela).
   * O vídeo "em pé" (altura >= largura) está no sentido natural do aparelho, e só o sensor sabe de que lado ele está.
   * O vídeo deitado já foi ajeitado pelo próprio aparelho/navegador (muda de dimensão junto com o celular): não giramos de novo.
   * Isso independe de a página ter girado ou não.
   */
  get captureRotation() {
    if (this.video.videoWidth > this.video.videoHeight) return 0;
    return this.orientation.rotation;
  }

  /** Foto na orientação certa: em pé, deitada para qualquer lado ou de cabeça para baixo, ela sai de pé para quem vê. */
  async capturePhoto() {
    this.stage.render(performance.now());
    const rotation = this.captureRotation;
    if (!rotation) {
      const blob = await this.stage.toBlob("image/jpeg", filtrosConfig.render.jpegQuality);
      return { blob, width: this.stage.width, height: this.stage.height };
    }
    const turned = rotateCanvas(this.canvas, rotation); // na mesma tarefa do render, antes de o navegador limpar o buffer
    const blob = await new Promise((resolve, reject) => {
      turned.toBlob(result => (result ? resolve(result) : reject(new Error("Não foi possível gerar a imagem."))), "image/jpeg", filtrosConfig.render.jpegQuality);
    });
    return { blob, width: turned.width, height: turned.height };
  }

  async recordBoomerang(onProgress) {
    const rotation = this.captureRotation; // o lado vale do começo ao fim da gravação
    let source = this.canvas;
    let renderNow = () => this.renderNow();
    if (rotation) {
      const turned = document.createElement("canvas");
      source = turned;
      renderNow = () => { this.renderNow(); rotateCanvas(this.canvas, rotation, turned); };
      rotateCanvas(this.canvas, rotation, turned);
    }
    return recordBoomerang({ source, renderNow, settings: filtrosConfig.boomerang, onProgress });
  }
}
