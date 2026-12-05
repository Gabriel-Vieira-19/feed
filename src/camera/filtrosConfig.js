/*
  CONFIGURAÇÃO DA CÂMERA DA FESTA
  ================================
  Tudo que aparece na câmera (filtros, molduras e efeitos de rosto) vem deste arquivo.
  Para adicionar algo novo, copie um item existente, mude o `id`, e coloque a imagem em /public.
  Não precisa mexer em nenhum outro código.

  ---------- COMO ADICIONAR UM EFEITO DE ROSTO (meme, óculos, chapéu...) ----------
  1. Coloque um PNG com fundo transparente (ou SVG) em  public/effects/  (ex.: public/effects/oculos-3d.png)
  2. Adicione um item em `effects` com uma ou mais `layers`:

     {
       id: "oculos-3d",                 // único, sem espaços
       label: "Óculos 3D",              // nome que aparece abaixo do ícone
       thumb: "/effects/oculos-3d.png", // ícone na lista (pode ser a própria imagem)
       layers: [
         {
           src: "/effects/oculos-3d.png",
           position: [0, 2.2, 5.5],     // [x, y, z] em centímetros a partir do centro da cabeça
                                        //   x: direita(+)/esquerda(-)   y: cima(+)/baixo(-)   z: pra frente(+)
           size: [14.5, 5],             // [largura, altura] em cm (um rosto tem ~15 cm de largura)
           rotation: [0, 0, 0],         // [x, y, z] em graus (opcional)
           behindHead: true,            // true = some atrás da cabeça quando a pessoa vira de lado
         },
       ],
     }

  3. Se a imagem ficar fora do lugar, abra o app com  ?debug=1  na URL: aparece uma malha verde
     mostrando a "cabeça" invisível que oculta os acessórios. Ajuste position/size até encaixar.

  ---------- EFEITOS 3D ----------
  Em vez de `src`, use  model: "party-hat" | "glasses" | "crown"  (feitos em Three.js, com luz e profundidade)
  ou  model: "/models/arquivo.glb"  para um modelo glTF seu. `size[0]` é a largura em cm.

  ---------- ROSTO DO ANIVERSARIANTE ----------
  Salve o rosto recortado (PNG transparente) como  public/effects/aniversariante.png
  e troque `enabled: false` por `enabled: true` no efeito "aniversariante" abaixo.
  Para uma máscara que cobre o rosto do convidado, use behindHead: false.

  ---------- COMO ADICIONAR UMA MOLDURA ----------
  Coloque um PNG/SVG 1080x1920 (retrato) com o centro transparente em public/frames/
  e adicione um item em `frames`. A moldura é ajustada para cobrir a foto sem distorcer.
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
    // Valor usado pelo MediaPipe para montar a matriz de pose da cabeça.
    verticalFovDegrees: 63,
    // O MediaPipe é carregado só quando a pessoa escolhe um efeito de rosto.
    // O app tenta as URLs em ordem. As primeiras são copiadas para o site no build.
    wasmUrls: ["/mediapipe/wasm", "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/wasm"],
    modelUrls: [
      "/mediapipe/face_landmarker.task",
      "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
    ],
    // Elipsoide invisível que representa a cabeça (cm, centro do crânio). Serve só para ocultar acessórios.
    occluder: { center: [0, 0.5, -5], radii: [7.4, 10, 9.5] },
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
  colorPresets: [
    {
      id: "original",
      label: "Original",
      swatch: "linear-gradient(135deg, #c9ceee, #7c84c4)",
      params: {},
    },
    {
      id: "vintage",
      label: "Vintage festa",
      swatch: "linear-gradient(135deg, #e8cfa0, #a3744f)",
      params: { temperature: 0.3, contrast: 0.92, saturation: 0.75, fade: 0.07, vignette: 0.5, grain: 0.07, tint: [1.0, 0.92, 0.8], tintAmount: 0.35 },
    },
    {
      id: "golden",
      label: "Golden",
      swatch: "linear-gradient(135deg, #ffd27a, #ff8a3d)",
      params: { temperature: 0.55, brightness: 0.03, contrast: 1.06, saturation: 1.15, vignette: 0.2, tint: [1.05, 0.97, 0.82], tintAmount: 0.3 },
    },
    {
      id: "neon",
      label: "Neon",
      swatch: "linear-gradient(135deg, #5ee6ff, #a64dff)",
      params: { temperature: -0.45, contrast: 1.15, saturation: 1.35, vignette: 0.3, tint: [0.88, 0.94, 1.18], tintAmount: 0.4 },
    },
    {
      id: "pb",
      label: "P&B clássico",
      swatch: "linear-gradient(135deg, #f2f2f2, #222)",
      params: { saturation: 0, contrast: 1.18, grain: 0.05, vignette: 0.3 },
    },
  ],

  // Quanto cada slider (-1..1) mexe no resultado final.
  sliderRanges: {
    temperature: 0.5, // soma na temperatura do filtro
    contrast: 0.45, // multiplica: 1 + valor * 0.45
    brightness: 0.25, // soma no brilho
  },

  frames: [
    { id: "none", label: "Sem moldura", src: null },
    { id: "festa-18", label: "Festa 18", src: "/frames/festa-18.svg" },
    { id: "revelada", label: "Revelada", src: "/frames/revelada.svg" },
    { id: "confete", label: "Confete", src: "/frames/confete.svg" },
  ],

  effects: [
    { id: "none", label: "Sem efeito", thumb: null, layers: [] },
    {
      id: "chapeu",
      label: "Chapéu de festa",
      thumb: "/effects/chapeu.svg",
      layers: [{ model: "party-hat", position: [0.5, 15, 1.5], size: [11, 11], rotation: [-6, 0, -9] }],
    },
    {
      id: "oculos",
      label: "Óculos 18",
      thumb: "/effects/oculos.svg",
      layers: [{ model: "glasses", position: [0, 2.9, 4.6], size: [14, 14], rotation: [0, 0, 0], behindHead: true }],
    },
    {
      id: "coroa",
      label: "Coroa",
      thumb: "/effects/coroa.svg",
      layers: [{ model: "crown", position: [0, 10.5, 1.5], size: [14, 14], rotation: [-6, 0, 0] }],
    },
    {
      id: "plaquinha",
      label: "Plaquinha",
      thumb: "/effects/plaquinha.svg",
      layers: [{ src: "/effects/plaquinha.svg", position: [0, -17, 3], size: [24, 12], rotation: [0, 0, 0], behindHead: false }],
    },
    {
      id: "aniversariante",
      label: "Aniversariante",
      thumb: "/effects/aniversariante.png",
      enabled: false, // troque para true depois de colocar public/effects/aniversariante.png
      layers: [{ src: "/effects/aniversariante.png", position: [0, 0, 6.5], size: [16, 20], rotation: [0, 0, 0], behindHead: false }],
    },
  ],
};

export function getEnabledEffects() {
  return filtrosConfig.effects.filter(effect => effect.enabled !== false);
}
