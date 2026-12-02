import { fetchDriveMedia, getDriveAccessToken } from "../server/google-drive.js";
import { json, methodNotAllowed } from "../server/http.js";
import { getAdminSupabase } from "../server/supabase-admin.js";
import { MAX_PREVIEW_BYTES } from "../server/media-types.js";

// Safari só reproduz <video> se o servidor responder a "Range: bytes=...".
// A prévia tem no máximo 2 MB, então já está inteira em memória e basta fatiar.
function parseRange(header, total) {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(String(header || "").trim());
  if (!match) return null;
  let start = match[1] === "" ? NaN : Number(match[1]);
  let end = match[2] === "" ? NaN : Number(match[2]);
  if (Number.isNaN(start) && Number.isNaN(end)) return null;
  if (Number.isNaN(start)) {
    // sufixo: "bytes=-500" = últimos 500 bytes
    start = Math.max(0, total - end);
    end = total - 1;
  } else if (Number.isNaN(end) || end >= total) {
    end = total - 1;
  }
  if (start > end || start >= total) return { invalid: true };
  return { start, end };
}

export default async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") return methodNotAllowed(res, ["GET", "HEAD"]);
  try {
    const photoId = String(req.query?.photo || "");
    if (!photoId) return json(res, 400, { error: "Publicação não informada." });

    const supabase = getAdminSupabase();
    const { data: photo, error } = await supabase
      .from("photos")
      .select("preview_drive_id,preview_size_bytes,published,media_type")
      .eq("id", photoId)
      .eq("published", true)
      .maybeSingle();
    if (error) throw error;
    if (!photo) return json(res, 404, { error: "Publicação não encontrada." });
    if (Number(photo.preview_size_bytes || 0) > MAX_PREVIEW_BYTES) return json(res, 413, { error: "Prévia inválida." });

    const accessToken = await getDriveAccessToken();
    const driveResponse = await fetchDriveMedia(accessToken, photo.preview_drive_id);
    const buffer = Buffer.from(await driveResponse.arrayBuffer());
    if (buffer.length > MAX_PREVIEW_BYTES * 1.1) return json(res, 413, { error: "Prévia acima do limite seguro." });

    const fallbackType = photo.media_type === "boomerang" ? "video/mp4" : "image/jpeg";
    const contentType = driveResponse.headers.get("Content-Type") || fallbackType;
    res.setHeader("Content-Type", contentType);
    res.setHeader("Accept-Ranges", "bytes");

    const range = parseRange(req.headers.range, buffer.length);
    if (range?.invalid) {
      res.statusCode = 416;
      res.setHeader("Content-Range", `bytes */${buffer.length}`);
      return res.end();
    }

    if (range) {
      const slice = buffer.subarray(range.start, range.end + 1);
      res.statusCode = 206;
      res.setHeader("Content-Range", `bytes ${range.start}-${range.end}/${buffer.length}`);
      res.setHeader("Content-Length", String(slice.length));
      // Sem s-maxage: o CDN não deve guardar uma fatia como se fosse o arquivo inteiro.
      res.setHeader("Cache-Control", "public, max-age=300");
      return res.end(req.method === "HEAD" ? undefined : slice);
    }

    res.statusCode = 200;
    res.setHeader("Content-Length", String(buffer.length));
    res.setHeader("Cache-Control", "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400");
    res.setHeader("Vary", "Range");
    return res.end(req.method === "HEAD" ? undefined : buffer);
  } catch (error) {
    console.error(error);
    return json(res, 502, { error: error.message || "Não foi possível carregar a publicação." });
  }
}
