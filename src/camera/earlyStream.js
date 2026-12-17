/*
  Pedido da câmera feito o quanto antes. O toque no botão já pede o vídeo ao aparelho enquanto
  o resto da tela (Three.js, controles) ainda está montando: os dois trabalhos andam juntos.
*/

export function openStream(facing, portrait, simple = false) {
  if (simple) return navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: facing } } });
  // 1280x720: abre bem mais rápido que 1080p e já é nítido para o feed.
  const long = 1280;
  const short = 720;
  return navigator.mediaDevices.getUserMedia({
    audio: false,
    video: {
      facingMode: { ideal: facing },
      width: { ideal: portrait ? short : long },
      height: { ideal: portrait ? long : short },
      frameRate: { ideal: 30, max: 30 },
    },
  });
}

/** Pedido com limite de tempo e plano B simples (alguns aparelhos travam com pedido exigente). */
export async function acquireStream(facing = "user", portrait = window.innerHeight >= window.innerWidth) {
  try {
    return await Promise.race([
      openStream(facing, portrait),
      new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 4000)),
    ]);
  } catch (error) {
    if (error?.name === "NotAllowedError" || error?.name === "SecurityError") throw error;
    return openStream(facing, portrait, true);
  }
}

let early = null;

/** Chamado no toque que abre a câmera. */
export function beginEarly(facing = "user") {
  if (early || !navigator.mediaDevices?.getUserMedia || window.isSecureContext === false) return;
  const entry = { facing, promise: acquireStream(facing) };
  early = entry;
  entry.promise.catch(() => {});
  // Se ninguém usar o vídeo em 12 s (tela não abriu), solta a câmera.
  setTimeout(() => {
    if (early !== entry) return;
    early = null;
    entry.promise.then(stream => stream.getTracks().forEach(track => track.stop()), () => {});
  }, 12000);
}

/** Entrega o pedido adiantado (uma vez só), se houver e for da câmera certa. */
export function takeEarly(facing) {
  const entry = early;
  early = null;
  if (!entry) return null;
  if (entry.facing === facing) return entry.promise;
  entry.promise.then(stream => stream.getTracks().forEach(track => track.stop()), () => {});
  return null;
}
