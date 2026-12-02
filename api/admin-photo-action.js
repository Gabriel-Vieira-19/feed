import { deleteDriveFile, getDriveAccessToken, listAllAppFiles } from "../server/google-drive.js";
import { handleError, json, methodNotAllowed, readJson, requireAdmin } from "../server/http.js";
import { getAdminSupabase } from "../server/supabase-admin.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return methodNotAllowed(res, ["POST"]);
  try {
    requireAdmin(req);
    const body = await readJson(req);
    const photoId = String(body.photoId || "");
    const action = String(body.action || "");
    if (action === "import") return json(res, 200, await importFromDrive(Boolean(body.dryRun)));
    if (!photoId || !["hide", "show", "delete"].includes(action)) {
      const error = new Error("Ação administrativa inválida."); error.statusCode = 400; throw error;
    }

    const supabase = getAdminSupabase();
    const { data: photo, error } = await supabase
      .from("photos")
      .select("id,original_drive_id,preview_drive_id,published")
      .eq("id", photoId)
      .maybeSingle();
    if (error) throw error;
    if (!photo) {
      const notFound = new Error("Foto não encontrada."); notFound.statusCode = 404; throw notFound;
    }

    if (action === "hide" || action === "show") {
      const { error: updateError } = await supabase
        .from("photos")
        .update({ published: action === "show" })
        .eq("id", photoId);
      if (updateError) throw updateError;
      return json(res, 200, { ok: true, action });
    }

    const { error: deleteError } = await supabase.from("photos").delete().eq("id", photoId);
    if (deleteError) throw deleteError;

    // Apaga primeiro o registro do feed. Se o Drive falhar, os arquivos órfãos
    // serão recolhidos pela limpeza automática, sem deixar um card quebrado.
    const accessToken = await getDriveAccessToken();
    await Promise.allSettled([
      deleteDriveFile(accessToken, photo.original_drive_id),
      deleteDriveFile(accessToken, photo.preview_drive_id),
    ]);
    return json(res, 200, { ok: true, action: "delete" });
  } catch (error) {
    return handleError(res, error);
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Recupera publicações antigas: lê os arquivos do app no Drive (originais e prévias ligados pelo
 * upload_group) e cria as linhas que faltam em `photos`. Não apaga nem altera nada no Drive.
 */
async function importFromDrive(dryRun) {
  const supabase = getAdminSupabase();
  const accessToken = await getDriveAccessToken();
  const files = await listAllAppFiles(accessToken);

  const groups = new Map();
  let withoutGroup = 0;
  for (const file of files) {
    const props = file.appProperties || {};
    const group = String(props.upload_group || "");
    if (!UUID.test(group) || !["original", "preview"].includes(props.kind)) { withoutGroup += 1; continue; }
    const entry = groups.get(group) || { group, ownerId: "" };
    entry[props.kind] = file;
    if (UUID.test(String(props.owner_id || ""))) entry.ownerId = props.owner_id;
    groups.set(group, entry);
  }

  const { data: existing, error: existingError } = await supabase.from("photos").select("upload_group_id,original_drive_id,preview_drive_id");
  if (existingError) throw existingError;
  const knownGroups = new Set(existing.map(row => row.upload_group_id));
  const knownDrive = new Set(existing.flatMap(row => [row.original_drive_id, row.preview_drive_id]));

  const users = new Set();
  for (let page = 1; page < 20; page += 1) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    data.users.forEach(user => users.add(user.id));
    if (data.users.length < 1000) break;
  }
  const { data: profiles } = await supabase.from("profiles").select("id,display_name");
  const names = new Map((profiles || []).map(row => [row.id, row.display_name]));
  const fallbackUser = [...users][0] || null;

  const rows = [];
  const skipped = [];
  for (const entry of groups.values()) {
    if (knownGroups.has(entry.group) || knownDrive.has(entry.original?.id) || knownDrive.has(entry.preview?.id)) continue;
    const { original, preview } = entry;
    if (!original || !preview) { skipped.push({ group: entry.group, reason: "falta original ou prévia" }); continue; }
    const previewSize = Number(preview.size || 0);
    const originalSize = Number(original.size || 0);
    if (!originalSize || !previewSize || previewSize > 2097152) { skipped.push({ group: entry.group, reason: "tamanho inválido" }); continue; }
    const userId = users.has(entry.ownerId) ? entry.ownerId : fallbackUser;
    if (!userId) { skipped.push({ group: entry.group, reason: "sem usuário para vincular" }); continue; }
    rows.push({
      user_id: userId,
      display_name: names.get(userId) || "Convidado",
      upload_group_id: entry.group,
      original_drive_id: original.id,
      preview_drive_id: preview.id,
      original_name: original.name || null,
      mime_type: original.mimeType || "image/jpeg",
      size_bytes: originalSize,
      preview_size_bytes: previewSize,
      published: true,
      created_at: original.createdTime,
    });
  }

  let imported = 0;
  if (!dryRun && rows.length) {
    for (let i = 0; i < rows.length; i += 100) {
      const { error } = await supabase.from("photos").insert(rows.slice(i, i + 100));
      if (error) throw error;
      imported += Math.min(100, rows.length - i);
    }
  }
  return { ok: true, dryRun, driveFiles: files.length, withoutGroup, found: rows.length, imported, skipped: skipped.length, skippedDetails: skipped.slice(0, 10) };
}
