/*
  Acesso à câmera (getUserMedia) com o que o iOS Safari exige:
  playsInline + muted + autoplay no <video>, e o vídeo precisa estar no DOM.
*/

import { acquireStream, openStream, takeEarly } from "./earlyStream.js";

export class CameraUnavailableError extends Error {
  constructor(message, reason) {
    super(message);
    this.reason = reason; // "unsupported" | "denied" | "busy" | "other"
  }
}

function describeError(error) {
  const name = error?.name || "";
  if (name === "NotAllowedError" || name === "SecurityError") {
    return new CameraUnavailableError("O acesso à câmera foi negado. Permita a câmera nas configurações do navegador e tente de novo.", "denied");
  }
  if (name === "NotFoundError" || name === "OverconstrainedError") {
    return new CameraUnavailableError("Nenhuma câmera foi encontrada neste aparelho.", "other");
  }
  if (name === "NotReadableError" || name === "AbortError") {
    return new CameraUnavailableError("A câmera está sendo usada por outro app. Feche-o e tente de novo.", "busy");
  }
  return new CameraUnavailableError(error?.message || "Não foi possível abrir a câmera.", "other");
}

export class CameraSession {
  constructor(video) {
    this.video = video;
    this.stream = null;
    this.facing = "user";

    video.muted = true;
    video.defaultMuted = true;
    video.autoplay = true;
    video.playsInline = true;
    video.setAttribute("playsinline", "");
    video.setAttribute("webkit-playsinline", "");
    video.setAttribute("muted", "");
  }

  static get supported() {
    return Boolean(navigator.mediaDevices?.getUserMedia) && window.isSecureContext !== false;
  }

  get videoTrack() {
    return this.stream?.getVideoTracks?.()[0] || null;
  }

  /** Lanterna da câmera traseira (Android/Chrome). O Safari do iPhone não libera, então devolve false. */
  get torchSupported() {
    try { return Boolean(this.videoTrack?.getCapabilities?.().torch); } catch { return false; }
  }

  /**
   * Exposição do próprio aparelho (onde ele deixa, como no Android): sobe só quando está escuro e volta ao normal com a luz.
   */
  async brightenSensor(on) {
    const track = this.videoTrack;
    if (!track?.getCapabilities) return;
    try {
      const caps = track.getCapabilities();
      const advanced = {};
      if (caps.exposureMode?.includes?.("continuous")) advanced.exposureMode = "continuous";
      if (caps.whiteBalanceMode?.includes?.("continuous")) advanced.whiteBalanceMode = "continuous";
      if (caps.exposureCompensation) {
        const { min, max } = caps.exposureCompensation;
        advanced.exposureCompensation = on ? Math.min(max, Math.max(min, max * 0.5)) : Math.min(max, Math.max(min, 0));
      }
      if (Object.keys(advanced).length) await track.applyConstraints({ advanced: [advanced] });
    } catch { /* o aparelho não deixa: a luz automática do app cobre */ }
  }

  async setTorch(on) {
    const track = this.videoTrack;
    if (!track) return false;
    try {
      await track.applyConstraints({ advanced: [{ torch: Boolean(on) }] });
      return true;
    } catch {
      return false;
    }
  }

  /** Espelhar só a câmera frontal. A traseira nunca é espelhada. */
  get mirrored() {
    return this.facing === "user";
  }

  async #attach(stream) {
    this.stream = stream;
    this.video.srcObject = stream;
    await new Promise((resolve, reject) => {
      if (this.video.readyState >= 1 && this.video.videoWidth) { resolve(); return; }
      const timer = setTimeout(() => reject(new CameraUnavailableError("A câmera demorou para responder.", "other")), 8000);
      this.video.addEventListener("loadedmetadata", () => { clearTimeout(timer); resolve(); }, { once: true });
    });
    try {
      // Em alguns aparelhos play() nunca termina se a câmera abriu em modo estranho: não esperamos para sempre.
      await Promise.race([this.video.play(), new Promise(resolve => setTimeout(resolve, 3000))]);
    } catch (error) {
      throw describeError(error);
    }
    // Alguns aparelhos informam as dimensões só depois do primeiro quadro.
    if (!this.video.videoWidth) await new Promise(resolve => setTimeout(resolve, 150));
  }

  async start(facing = "user") {
    if (!CameraSession.supported) {
      throw new CameraUnavailableError("Este navegador não permite abrir a câmera nesta página.", "unsupported");
    }
    this.stop();
    this.facing = facing;
    const wantsPortrait = window.innerHeight >= window.innerWidth;

    try {
      let stream;
      try {
        // Se o toque já pediu a câmera (earlyStream), só esperamos por ela; senão pedimos agora.
        const early = takeEarly(facing);
        stream = early ? await early : await acquireStream(facing, wantsPortrait);
      } catch (error) {
        if (error?.reason === "denied" || error?.name === "NotAllowedError") throw error;
        stream = await openStream(facing, wantsPortrait, true);
      }
      await this.#attach(stream);
      // Em alguns aparelhos o stream vem deitado mesmo com o celular em pé: tenta o formato inverso uma vez.
      const isPortraitStream = this.video.videoHeight >= this.video.videoWidth;
      if (wantsPortrait && !isPortraitStream) {
        this.stop();
        await this.#attach(await openStream(facing, false));
        if (this.video.videoHeight < this.video.videoWidth) {
          // continua deitado: segue com o que o aparelho entrega, sem esticar
        }
      }
    } catch (error) {
      this.stop();
      throw error instanceof CameraUnavailableError ? error : describeError(error);
    }
    this.brightenSensor(false); // modo contínuo; a exposição extra só entra quando escurecer
    return { width: this.video.videoWidth, height: this.video.videoHeight };
  }

  async resume() {
    if (!this.stream) return;
    try {
      await this.video.play();
    } catch {
      // será retomado no próximo toque
    }
  }

  stop() {
    if (this.stream) {
      for (const track of this.stream.getTracks()) track.stop();
    }
    this.stream = null;
    this.video.srcObject = null;
  }
}
