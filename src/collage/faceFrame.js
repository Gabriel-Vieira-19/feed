import { filtrosConfig } from "../camera/filtrosConfig.js";

/*
  Enquadramento das fotos da colagem. Cada quadro mostra um recorte da foto (cobrindo o quadro inteiro).
  Aqui o recorte é calculado em volta dos rostos: o rosto fica no centro e com um tamanho bom, em vez de
  cortar sempre pelo meio da foto. Se o rastreador de rosto não estiver disponível, usa um centro um pouco
  acima do meio (onde costuma ficar o rosto em fotos de pessoas).
*/

export const DEFAULT_FRAME = Object.freeze({ zoom: 1, cx: 0.5, cy: 0.42 });

let landmarkerPromise = null;

const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

function loadLandmarker() {
  if (landmarkerPromise) return landmarkerPromise;
  landmarkerPromise = (async () => {
    const { FaceLandmarker, FilesetResolver } = await import("@mediapipe/tasks-vision");
    const { wasmUrls, modelUrls } = filtrosConfig.face;
    const delegates = isIos() ? ["CPU", "GPU"] : ["GPU", "CPU"];
    let lastError = null;
    for (let i = 0; i < wasmUrls.length; i += 1) {
      for (const delegate of delegates) {
        try {
          const fileset = await FilesetResolver.forVisionTasks(wasmUrls[i]);
          return await FaceLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetPath: modelUrls[i] || modelUrls[0], delegate },
            runningMode: "IMAGE",
            numFaces: 3,
            minFaceDetectionConfidence: 0.4,
            minFacePresenceConfidence: 0.4,
          });
        } catch (error) { lastError = error; }
      }
    }
    throw lastError || new Error("sem rastreador");
  })().catch(error => { landmarkerPromise = null; throw error; });
  return landmarkerPromise;
}

/** Caixa (0..1) que envolve os rostos da foto, ou null se não achou nenhum. */
export async function findFaces(image) {
  try {
    const landmarker = await loadLandmarker();
    // reduz a foto: o detector só precisa de ~512 px e fotos grandes custam caro
    const iw = image.width || image.naturalWidth;
    const ih = image.height || image.naturalHeight;
    const k = Math.min(1, 512 / Math.max(iw, ih));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(2, Math.round(iw * k));
    canvas.height = Math.max(2, Math.round(ih * k));
    canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
    const faces = landmarker.detect(canvas)?.faceLandmarks || [];
    if (!faces.length) return null;
    let x0 = 1, y0 = 1, x1 = 0, y1 = 0;
    for (const face of faces) {
      for (const p of face) {
        if (p.x < x0) x0 = p.x;
        if (p.x > x1) x1 = p.x;
        if (p.y < y0) y0 = p.y;
        if (p.y > y1) y1 = p.y;
      }
    }
    return { x0, y0, x1, y1, count: faces.length };
  } catch (error) {
    console.warn("Rosto na colagem indisponível:", error);
    return null;
  }
}

/** Limites do recorte para a imagem e o quadro dados: { sw, sh } do recorte em pixels da imagem. */
export function cropSize(image, slot, zoom) {
  const iw = image.width || image.naturalWidth;
  const ih = image.height || image.naturalHeight;
  const base = Math.max(slot.w / iw, slot.h / ih);
  const scale = base * zoom;
  return { iw, ih, scale, sw: slot.w / scale, sh: slot.h / scale };
}

/** Calcula o enquadramento (zoom e centro) que deixa o rosto no meio e com bom tamanho dentro do quadro. */
export async function autoFrame(image, slot) {
  const box = await findFaces(image);
  if (!box) return { ...DEFAULT_FRAME };
  const { iw, ih, sw: sw1, sh: sh1 } = cropSize(image, slot, 1);
  const faceW = (box.x1 - box.x0) * iw;
  const faceH = (box.y1 - box.y0) * ih;
  // o rosto (ou o grupo) deve ocupar cerca de metade do quadro, para sobrar cabelo e ombros
  const zoom = Math.min(2.6, Math.max(1, Math.min((sw1 * 0.55) / faceW, (sh1 * 0.5) / faceH)));
  return { zoom, cx: (box.x0 + box.x1) / 2, cy: (box.y0 + box.y1) / 2 };
}
