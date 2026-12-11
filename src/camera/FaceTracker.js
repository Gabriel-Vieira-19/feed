/*
  Rastreamento do rosto com MediaPipe Face Landmarker.
  Carregado sob demanda (import dinâmico): quem nunca usa efeitos de rosto não baixa nada disso.
*/

export class FaceTracker {
  constructor(faceConfig) {
    this.config = faceConfig;
    this.landmarker = null;
    this.lastTimestamp = 0;
    this.errorCount = 0;
  }

  get ready() {
    return Boolean(this.landmarker) && this.errorCount < 30;
  }

  async init() {
    if (this.landmarker) return;
    const { FaceLandmarker, FilesetResolver } = await import("@mediapipe/tasks-vision");

    const pairs = this.config.wasmUrls.map((wasm, index) => [wasm, this.config.modelUrls[index] || this.config.modelUrls[0]]);
    let lastError = null;

    for (const [wasmUrl, modelUrl] of pairs) {
      // Tenta a GPU primeiro e cai para a CPU se o aparelho não suportar.
      for (const delegate of ["GPU", "CPU"]) {
        try {
          const fileset = await FilesetResolver.forVisionTasks(wasmUrl);
          this.landmarker = await FaceLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetPath: modelUrl, delegate },
            runningMode: "VIDEO",
            numFaces: 2,
            minFaceDetectionConfidence: 0.35,
            minFacePresenceConfidence: 0.35,
            minTrackingConfidence: 0.35,
            outputFacialTransformationMatrixes: true,
            outputFaceBlendshapes: false,
          });
          return;
        } catch (error) {
          lastError = error;
        }
      }
    }
    throw lastError || new Error("Não foi possível iniciar o rastreamento de rosto.");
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
