// Tipos de mídia aceitos pelo feed. Ponto único para expandir no futuro
// (ex.: áudio das músicas das publicações).

export const MEDIA_PHOTO = "photo";
export const MEDIA_BOOMERANG = "boomerang";
export const MEDIA_TYPES = [MEDIA_PHOTO, MEDIA_BOOMERANG];

export const VIDEO_MIME_TYPES = ["video/mp4", "video/webm"];

export const MAX_ORIGINAL_BYTES = 30 * 1024 * 1024;
export const MAX_PREVIEW_BYTES = 2 * 1024 * 1024;
export const MAX_BOOMERANG_MS = 15_000;

export function normalizeMime(value) {
  // "video/webm;codecs=vp9" -> "video/webm"
  return String(value || "").split(";")[0].trim().toLowerCase();
}

export function parseMediaType(value) {
  const mediaType = String(value || MEDIA_PHOTO);
  if (!MEDIA_TYPES.includes(mediaType)) {
    const error = new Error("Tipo de mídia inválido.");
    error.statusCode = 400;
    throw error;
  }
  return mediaType;
}

export function validateUploadMime({ kind, mediaType, mimeType }) {
  const mime = normalizeMime(mimeType);
  if (mediaType === MEDIA_BOOMERANG) {
    // No boomerang, original e prévia são vídeos curtos.
    return VIDEO_MIME_TYPES.includes(mime);
  }
  if (kind === "preview") return mime === "image/jpeg";
  return mime.startsWith("image/") || mime === "application/octet-stream";
}
