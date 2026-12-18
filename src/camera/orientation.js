/*
  Como o aparelho está segurado (em pé, deitado para um lado, deitado para o outro ou de cabeça para baixo).
  A tela do app fica travada em pé, então o vídeo sempre chega "em pé" no aparelho; quem diz o lado certo é o
  acelerômetro (deviceorientation). Na hora de registrar, a imagem é girada para o lado certo de ver.

  rotation = quantos graus girar a imagem, no sentido anti-horário, para o mundo ficar com o "em cima" para cima:
  0 (em pé), 90 (aparelho deitado com o topo para a esquerda), 180 (de cabeça para baixo), 270 (topo para a direita).
*/

let permission = null;

/** No iPhone o acesso ao sensor precisa ser pedido num toque. Chame direto do clique que abre a câmera. */
export function requestMotionPermission() {
  if (permission) return permission;
  const Ctor = window.DeviceOrientationEvent;
  if (typeof Ctor?.requestPermission === "function") {
    permission = Ctor.requestPermission().then(state => state === "granted", () => false);
  } else {
    permission = Promise.resolve(Boolean(Ctor));
  }
  return permission;
}

/** Ângulo em que o próprio navegador já girou a página (0 = página em pé, sem girar). */
function pageAngle() {
  if (typeof screen !== "undefined" && typeof screen.orientation?.angle === "number") return screen.orientation.angle % 360;
  if (typeof window.orientation === "number") return (360 - window.orientation) % 360;
  return 0;
}

/** Converte beta/gamma (graus) no giro necessário. Devolve null quando o aparelho está deitado na mesa. */
export function rotationFromTilt(beta, gamma) {
  const b = (beta * Math.PI) / 180;
  const g = (gamma * Math.PI) / 180;
  // "para cima" do mundo, nas coordenadas do aparelho (x = direita da tela, y = topo da tela, z = para fora da tela)
  const ux = -Math.sin(g) * Math.cos(b);
  const uy = Math.sin(b);
  const uz = Math.cos(g) * Math.cos(b);
  if (Math.abs(uz) > 0.8) return null; // quase deitado de barriga para cima/baixo: o lado não é confiável
  return (Math.atan2(ux, uy) * 180) / Math.PI; // -180..180
}

export class OrientationWatcher {
  constructor() {
    this.rotation = 0;
    this.#listen();
  }

  #handler = event => {
    if (event.beta == null || event.gamma == null) return;
    // Se o navegador já girou a página junto com o aparelho, o vídeo vem certo: não há o que corrigir.
    if (pageAngle() !== 0) { this.rotation = 0; return; }
    const angle = rotationFromTilt(event.beta, event.gamma);
    if (angle == null) return;
    // Só troca de lado depois de passar bem da metade do caminho (evita ficar pulando perto dos 45°).
    const distance = Math.abs(((angle - this.rotation + 540) % 360) - 180);
    if (distance > 55) this.rotation = ((Math.round(angle / 90) * 90) % 360 + 360) % 360;
  };

  #listen() {
    window.addEventListener("deviceorientation", this.#handler, true);
  }

  dispose() {
    window.removeEventListener("deviceorientation", this.#handler, true);
  }
}

/** Copia o canvas girado `ccwDegrees` (múltiplo de 90) no sentido anti-horário. */
export function rotateCanvas(source, ccwDegrees, target = null) {
  const swap = ccwDegrees % 180 !== 0;
  const out = target || document.createElement("canvas");
  const width = swap ? source.height : source.width;
  const height = swap ? source.width : source.height;
  if (out.width !== width || out.height !== height) { out.width = width; out.height = height; }
  const ctx = out.getContext("2d");
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.translate(width / 2, height / 2);
  ctx.rotate((-ccwDegrees * Math.PI) / 180);
  ctx.drawImage(source, -source.width / 2, -source.height / 2);
  return out;
}
