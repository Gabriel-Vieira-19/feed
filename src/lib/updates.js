/*
  Atualização automática da aplicação: de tempos em tempos (e quando a pessoa volta para o app) confere
  se saiu uma versão nova. Se saiu, recarrega sozinho, de preferência sem atrapalhar quem está na câmera.
*/

const scriptOf = html => (html.match(/\/assets\/[^"'\s]+\.js/) || [])[0] || "";

function currentScript() {
  const el = document.querySelector('script[type="module"][src*="/assets/"]');
  if (!el) return "";
  try { return new URL(el.src).pathname; } catch { return ""; }
}

export function watchForUpdates({ busy = () => false, every = 3 * 60_000 } = {}) {
  const mine = currentScript();
  if (!mine) return; // desenvolvimento local: sem versão para comparar
  let checking = false;

  async function check() {
    if (checking || document.hidden || busy()) return;
    checking = true;
    try {
      const response = await fetch(`/?v=${Date.now()}`, { cache: "no-store" });
      if (!response.ok) return;
      const latest = scriptOf(await response.text());
      if (latest && latest !== mine && !busy()) location.reload();
    } catch { /* sem internet: tenta depois */ } finally {
      checking = false;
    }
  }

  setInterval(check, every);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) check(); });
}
