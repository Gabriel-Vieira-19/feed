/*
  Rastreamento do rosto com MediaPipe Face Landmarker.
  Carregado sob demanda (import dinâmico): quem nunca usa efeitos de rosto não baixa nada disso.
*/

const isIosDevice = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

export class FaceTracker {
  constructor(faceConfig) {
    this.config = faceConfig;
    this.landmarker = null;
    this.lastTimestamp = 0;
    this.errorCount = 0;
    this.delegate = null;
    this.switching = false;
  }

  get ready() {
    return Boolean(this.landmarker) && !this.switching && this.errorCount < 30;
  }

  async init() {
    if (this.landmarker) return;
    const { FaceLandmarker, FilesetResolver } = await import("@mediapipe/tasks-vision");
    this.api = { FaceLandmarker, FilesetResolver };

    const pairs = this.config.wasmUrls.map((wasm, index) => [wasm, this.config.modelUrls[index] || this.config.modelUrls[0]]);
    // No iPhone a GPU do MediaPipe falha em muitos aparelhos (cria, mas não devolve rosto ou dá erro no primeiro quadro):
    // lá a CPU vem primeiro. Nos outros aparelhos a GPU vem primeiro.
    const delegates = isIosDevice() ? ["CPU", "GPU"] : ["GPU", "CPU"];
    let lastError = null;

    for (const [wasmUrl, modelUrl] of pairs) {
      for (const delegate of delegates) {
        try {
          await this.#create(wasmUrl, modelUrl, delegate);
          this.source = { wasmUrl, modelUrl };
          this.delegate = delegate;
          return;
        } catch (error) {
          lastError = error;
        }
      }
    }
    throw lastError || new Error("Não foi possível iniciar o rastreamento de rosto.");
  }

  async #create(wasmUrl, modelUrl, delegate) {
    const { FaceLandmarker, FilesetResolver } = this.api;
    const fileset = await FilesetResolver.forVisionTasks(wasmUrl);
    this.landmarker = await FaceLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: modelUrl, delegate },
      runningMode: "VIDEO",
      numFaces: 2,
      minFaceDetectionConfidence: 0.35,
      minFacePresenceConfidence: 0.35,
      minTrackingConfidence: 0.35,
      outputFacialTransformationMatrixes: false,
      outputFaceBlendshapes: false,
    });
  }

  /** A GPU deu erro no meio do uso: refaz o rastreador na CPU, sem a pessoa precisar fazer nada. */
  async #fallbackToCpu() {
    if (this.switching || this.delegate === "CPU" || !this.source) return;
    this.switching = true;
    const old = this.landmarker;
    this.landmarker = null;
    try { old?.close(); } catch { /* nada a fazer */ }
    try {
      await this.#create(this.source.wasmUrl, this.source.modelUrl, "CPU");
      this.delegate = "CPU";
      this.errorCount = 0;
      this.lastTimestamp = 0;
    } catch (error) {
      this.errorCount = 99;
      console.warn("Rastreamento de rosto sem CPU:", error);
    } finally {
      this.switching = false;
    }
  }

  /** Devolve { landmarks, matrix } (478 pontos normalizados e a matriz 4x4 da cabeça), ou null se não há rosto neste quadro. */
  detect(video) {
    if (!this.ready || video.readyState < 2) return null;
    const timestamp = Math.max(performance.now(), this.lastTimestamp + 1);
    this.lastTimestamp = timestamp;
    try {
      const result = this.landmarker.detectForVideo(video, timestamp);
      const landmarks = result?.faceLandmarks?.[0];
      if (!landmarks) return null;
      return { landmarks, matrix: result.facialTransformationMatrixes?.[0]?.data ?? null };
    } catch (error) {
      this.errorCount += 1;
      if (this.errorCount === 1) console.warn("Falha no rastreamento de rosto:", error);
      if (this.delegate === "GPU") this.#fallbackToCpu();
      return null;
    }
  }

  /** Todos os rostos do quadro (até dois): lista de listas de 478 pontos. Vazia se não há rosto. */
  detectAll(video) {
    if (!this.ready || video.readyState < 2) return [];
    const timestamp = Math.max(performance.now(), this.lastTimestamp + 1);
    this.lastTimestamp = timestamp;
    try {
      return this.landmarker.detectForVideo(video, timestamp)?.faceLandmarks ?? [];
    } catch (error) {
      this.errorCount += 1;
      if (this.errorCount === 1) console.warn("Falha no rastreamento de rosto:", error);
      if (this.delegate === "GPU") this.#fallbackToCpu();
      return [];
    }
  }

  dispose() {
    try {
      this.landmarker?.close();
    } catch {
      // nada a fazer
    }
    this.landmarker = null;
  }
}
