const env = import.meta.env;

export const config = Object.freeze({
  supabaseUrl: String(env.VITE_SUPABASE_URL || "").trim().replace(/\/$/, ""),
  supabasePublishableKey: String(env.VITE_SUPABASE_PUBLISHABLE_KEY || "").trim(),
  appName: String(env.VITE_APP_NAME || "Noite Dourada").trim(),
  eventTitle: String(env.VITE_EVENT_TITLE || "PEDRO 18").trim(),
  eventSubtitle: String(env.VITE_EVENT_SUBTITLE || "Momentos da festa").trim(),
  feedPageSize: 12,
  // Publicações de outras pessoas só aparecem enquanto o dedo segura (VITE_PROTECT_POSTS=0 desliga).
  protectOthersPosts: String(env.VITE_PROTECT_POSTS ?? "1") !== "0",
  maxPhotoBytes: 30 * 1024 * 1024,
  maxDisplayNameLength: 40,
  refreshIntervalMs: 30_000,
  previewMaxBytes: 2 * 1024 * 1024,
  uploadChunkBytes: 3 * 1024 * 1024,
  downloadChunkBytes: 3 * 1024 * 1024,
});

export function assertPublicConfig() {
  const missing = [];
  if (!config.supabaseUrl) missing.push("VITE_SUPABASE_URL");
  if (!config.supabasePublishableKey) missing.push("VITE_SUPABASE_PUBLISHABLE_KEY");
  return missing;
}

/** "PEDRO 18" -> { name: "PEDRO", number: "18" }. Sem número, number fica vazio. */
export function splitEventTitle(title = config.eventTitle) {
  const match = /^(.*?)(\d{1,3})\s*$/.exec(title.trim());
  if (!match) return { name: title.trim(), number: "" };
  return { name: match[1].trim(), number: match[2] };
}
