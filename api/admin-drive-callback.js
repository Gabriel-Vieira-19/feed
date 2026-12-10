import { connectDriveWithCode, getAppUrl, verifyOAuthState } from "../server/google-drive.js";

/*
  Volta do Google depois de autorizar o Drive.
  Em vez de redirecionar para o app (/?admin=drive), que alguns celulares abrem no app instalado da tela inicial,
  esta função mostra o resultado numa página simples e deixa a pessoa voltar para a administração no navegador.
*/

const escapeHtml = value => String(value).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));

function page(res, { ok, message }) {
  const adminUrl = `${getAppUrl()}/?admin=drive${ok ? "&connected=1" : ""}`;
  res.statusCode = ok ? 200 : 400;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(`<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>${ok ? "Drive conectado" : "Não foi possível conectar"}</title>
<style>
  body{margin:0;min-height:100dvh;display:grid;place-items:center;padding:1.5rem;background:#071a33;color:#f5efdf;font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
  main{max-width:26rem;text-align:center}
  .mark{width:4rem;height:4rem;margin:0 auto 1rem;border-radius:50%;display:grid;place-items:center;font-size:2rem;background:${ok ? "#d8b36a" : "#ff8aa1"};color:#071a33}
  h1{margin:.25rem 0 .5rem;font-size:1.5rem}
  p{margin:.5rem 0;color:#aeb9c7}
  a.btn{display:inline-block;margin-top:1.25rem;padding:.85rem 1.4rem;border-radius:999px;background:#d8b36a;color:#071a33;font-weight:700;text-decoration:none}
  small{display:block;margin-top:1rem;color:#aeb9c7}
</style></head><body><main>
  <div class="mark" aria-hidden="true">${ok ? "&#10003;" : "!"}</div>
  <h1>${ok ? "Drive conectado" : "Não foi possível conectar"}</h1>
  <p>${escapeHtml(message)}</p>
  <a class="btn" href="${escapeHtml(adminUrl)}">Voltar para a administração</a>
  <small>Se este aviso abriu dentro do app da tela inicial, feche-o e abra a administração direto no Safari ou no Chrome.</small>
</main></body></html>`);
}

export default async function handler(req, res) {
  const code = String(req.query?.code || "");
  const state = String(req.query?.state || "");
  const oauthError = String(req.query?.error || "");

  try {
    if (oauthError) throw new Error(`O Google cancelou a autorização: ${oauthError}.`);
    verifyOAuthState(state);
    if (!code) throw new Error("Código de autorização ausente.");
    await connectDriveWithCode(code);
    page(res, { ok: true, message: "A conta do Google Drive ficou conectada. Já pode voltar para a administração." });
  } catch (error) {
    console.error(error);
    page(res, { ok: false, message: error.message || "Falha ao conectar Google Drive." });
  }
}
