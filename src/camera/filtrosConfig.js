/*
  ÚNICO ARQUIVO PARA EDITAR ao mexer em filtros, molduras e efeitos.

  ---------- ROSTO DO ANIVERSARIANTE ----------
  Todos os efeitos usam a imagem do aniversariante. Troque pela sua: salve um PNG do rosto recortado
  (fundo transparente fica melhor) como  public/effects/aniversariante.png.  Até lá, o app usa
  public/effects/aniversariante.svg (um rosto genérico). A lista `face.birthdayFace` define a ordem.

  ---------- COMO CRIAR UM EFEITO ----------
  Cada item de `effects` tem um `kind`:
    tattoo   adesivos do rosto dele espalhados no rosto de quem está na câmera
    cheeks   dois adesivos grandes nas bochechas
    confetti rostos caindo pela tela (needsFace: false)
    orbit    rostos girando em volta da cabeça
    twin     o rosto dele sobreposto ao seu (opacity em options)
    call     chamada de vídeo: o aniversariante na tela toda e a sua câmera na janelinha (needsFace: false; options.label = nome, options.time = tempo)
  Opções (`options`): opacity, scale (tattoo), count (confetti/orbit), label e bar (call).
  Novos tipos: adicione um bloco em src/camera/FaceScene.js (setEffect + tick).
  `thumb` é o ícone da lista.

  ---------- COMO ADICIONAR UMA MOLDURA ----------
  Coloque um PNG/SVG 1080x1920 (retrato) com o centro transparente em public/frames/
  e adicione um item em `frames`. A moldura é ajustada para cobrir a foto sem distorcer.
  Os SVGs atuais são gerados por  node scripts/gerar-molduras.mjs  (ou edite à mão).
*/

export const filtrosConfig = {
  render: {
    // Lado maior (em pixels) da imagem gerada. Celulares mais fracos usam o valor "low".
    maxLongSide: 1920,
    maxLongSideLow: 1280,
    jpegQuality: 0.92,
  },

  boomerang: {
    fps: 20,
    frames: 22, // ~1,1 s capturados; o vídeo final vai e volta (~2,1 s)
    maxLongSide: 960, // tamanho do vídeo (leve, para caber na prévia de 2 MB)
    videoBitsPerSecond: 1_800_000,
    // Safari grava MP4. O Chrome recente também grava MP4; WebM é só o último recurso.
    mimeTypes: [
      "video/mp4;codecs=avc1.42E01E",
      "video/mp4;codecs=avc1",
      "video/mp4",
      "video/webm;codecs=vp9",
      "video/webm;codecs=vp8",
      "video/webm",
    ],
  },

  face: {
    // Imagens do rosto do aniversariante, em ordem de preferência.
    birthdayFace: ["/effects/aniversariante.png", "/effects/aniversariante.svg"],
    // O MediaPipe é carregado só quando a pessoa escolhe um efeito de rosto.
    // O app tenta as URLs em ordem. As primeiras são copiadas para o site no build.
    wasmUrls: ["/mediapipe/wasm", "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/wasm"],
    modelUrls: [
      "/mediapipe/face_landmarker.task",
      "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
    ],
    // Quantos quadros sem rosto até esconder os efeitos.
    lostFramesBeforeHide: 6,
    // 0 = sem suavização, perto de 1 = muito suave (e com atraso).
    smoothing: 0.45,
  },

  // Filtros de cor: todos aplicados em shader WebGL, iguais no iPhone e no Android,
  // na prévia ao vivo e na foto final.
  // brightness: soma (-0.5..0.5)   contrast/saturation: multiplicadores (1 = normal)
  // temperature: -1 (frio) .. 1 (quente)   tint: cor multiplicada   tintAmount: 0..1
  // fade: levanta os pretos (0..0.2)   vignette/grain: 0..1
  // invert: 1 = negativo   split: 0..1 com splitShadow/splitHigh (0.5 = neutro)
  // duo: 0..1 mapeia a luminosidade entre duoA (sombras) e duoB (luzes)
  // Os filtros são fixos: a pessoa só escolhe, não ajusta, para a tela ficar limpa.
  colorPresets: [
    { id: "original", label: "Original", swatch: "linear-gradient(135deg, #cfd6e4, #6f7f9c)", params: {} },
    { id: "vintage", label: "Vintage", swatch: "linear-gradient(135deg, #e8cfa0, #a3744f)",
      params: { temperature: 0.3, contrast: 0.92, saturation: 0.75, fade: 0.07, vignette: 0.5, grain: 0.07, tint: [1.0, 0.92, 0.8], tintAmount: 0.35 } },
    { id: "golden", label: "Dourado", swatch: "linear-gradient(135deg, #ffd27a, #c98a2b)",
      params: { temperature: 0.55, brightness: 0.03, contrast: 1.06, saturation: 1.15, vignette: 0.2, tint: [1.05, 0.97, 0.82], tintAmount: 0.3 } },
    { id: "negativo", label: "Negativo", swatch: "linear-gradient(135deg, #1b1b1b, #f0e6d0)", params: { invert: 1 } },
    { id: "cinema", label: "Cinema", swatch: "linear-gradient(135deg, #1f6f78, #e89a4c)",
      params: { contrast: 1.12, saturation: 1.05, split: 0.85, splitShadow: [0.34, 0.5, 0.56], splitHigh: [0.64, 0.5, 0.36], vignette: 0.35 } },
    { id: "azul-ouro", label: "Azul e ouro", swatch: "linear-gradient(135deg, #071a33, #e9cf93)",
      params: { contrast: 1.08, duo: 0.88, duoA: [0.02, 0.07, 0.17], duoB: [0.96, 0.82, 0.5] } },
    { id: "neon", label: "Neon", swatch: "linear-gradient(135deg, #5ee6ff, #a64dff)",
      params: { temperature: -0.45, contrast: 1.15, saturation: 1.35, vignette: 0.3, tint: [0.88, 0.94, 1.18], tintAmount: 0.4 } },
    { id: "rose", label: "Rosé", swatch: "linear-gradient(135deg, #f7cfd6, #b96b86)",
      params: { brightness: 0.03, contrast: 0.96, saturation: 0.95, fade: 0.05, split: 0.7, splitShadow: [0.5, 0.42, 0.52], splitHigh: [0.62, 0.5, 0.5] } },
    { id: "sepia", label: "Sépia", swatch: "linear-gradient(135deg, #3a2410, #e3c796)",
      params: { contrast: 1.05, vignette: 0.4, grain: 0.04, duo: 1, duoA: [0.12, 0.07, 0.03], duoB: [0.93, 0.8, 0.58] } },
    { id: "gelo", label: "Gelo", swatch: "linear-gradient(135deg, #dff1ff, #5c8fc4)",
      params: { temperature: -0.6, brightness: 0.04, saturation: 0.85, fade: 0.04, tint: [0.9, 0.97, 1.1], tintAmount: 0.35 } },
    { id: "lomo", label: "Lomo", swatch: "linear-gradient(135deg, #d9d85a, #3a1d5a)",
      params: { contrast: 1.28, saturation: 1.4, vignette: 0.75, grain: 0.05, temperature: 0.12 } },
    { id: "pb", label: "P&B", swatch: "linear-gradient(135deg, #f2f2f2, #222)", params: { saturation: 0, contrast: 1.18, grain: 0.05, vignette: 0.3 } },
    { id: "noir", label: "Noir", swatch: "linear-gradient(135deg, #fff, #000)", params: { saturation: 0, contrast: 1.5, brightness: -0.04, vignette: 0.6, grain: 0.08 } },
  ],

  frames: [
    { id: "none", label: "Sem moldura", src: null },
    { id: "realeza", label: "Realeza", src: "/frames/realeza.svg" },
    { id: "cruz", label: "Cruz", src: "/frames/cruz.svg" },
    { id: "selo", label: "Selo", src: "/frames/selo.svg" },
    { id: "trofeu", label: "Troféu", src: "/frames/trofeu.svg" },
    { id: "selecao", label: "Seleção", src: "/frames/selecao.svg" },
    { id: "tricolor", label: "Tricolor", src: "/frames/tricolor.svg" },
    { id: "campo", label: "Campo", src: "/frames/campo.svg" },
    { id: "estadio", label: "Estádio", src: "/frames/estadio.svg" },
    // desenhada no navegador, com data e hora em tempo real
    { id: "camcorder", label: "Filmadora", dynamic: "camcorder", thumb: "/frames/thumb-camcorder.svg", src: null },
  ],

  effects: [
    { id: "none", label: "Sem efeito", thumb: null },
    { id: "tatuagem", label: "Tatuagem", kind: "tattoo", thumb: "/effects/thumb-tatuagem.svg" },
    { id: "confete", label: "Confete", kind: "confetti", needsFace: false, thumb: "/effects/thumb-confete.svg" },
    { id: "orbita", label: "Órbita", kind: "orbit", thumb: "/effects/thumb-orbita.svg" },
    { id: "gemeo", label: "Gêmeo", kind: "twin", thumb: "/effects/thumb-gemeo.svg" },
    { id: "bochechas", label: "Bochechas", kind: "cheeks", thumb: "/effects/thumb-bochechas.svg" },
    { id: "chamada", label: "Chamada", kind: "call", needsFace: false, options: { label: "Pedro", time: "00:18" }, thumb: "/effects/thumb-chamada.svg" },
  ],
};

export function getEnabledEffects() {
  return filtrosConfig.effects.filter(effect => effect.enabled !== false);
}
