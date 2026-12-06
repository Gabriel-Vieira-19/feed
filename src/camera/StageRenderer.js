import * as THREE from "three";
import { FaceScene } from "./FaceScene.js";

/*
  Um único canvas WebGL desenha tudo, em três camadas:
    1. vídeo da câmera passando pelo shader de cor (filtros, temperatura, contraste, brilho)
    2. cena Three.js com os efeitos do rosto do aniversariante (adesivos presos aos pontos do rosto)
    3. moldura da festa
  Como é tudo o mesmo canvas, o que aparece na prévia é exatamente o que vira foto ou boomerang,
  igual no iPhone e no Android (não depende de ctx.filter, que falha no Safari).
*/

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  uniform sampler2D map;
  uniform float uMirror;
  uniform float uBrightness;
  uniform float uContrast;
  uniform float uSaturation;
  uniform float uTemperature;
  uniform float uFade;
  uniform float uVignette;
  uniform float uGrain;
  uniform float uTintAmount;
  uniform float uSeed;
  uniform vec3 uTint;
  uniform float uRound;
  uniform float uRectAspect;
  uniform float uInvert;
  uniform float uSplitAmount;
  uniform vec3 uSplitShadow;
  uniform vec3 uSplitHigh;
  uniform float uDuoAmount;
  uniform vec3 uDuoA;
  uniform vec3 uDuoB;
  uniform vec2 uResolution;
  varying vec2 vUv;

  void main() {
    if (uRound > 0.0) {
      // cantos arredondados da janelinha da câmera (modo chamada de vídeo)
      vec2 halfSize = vec2(uRectAspect, 1.0) * 0.5;
      vec2 q = abs((vUv - 0.5) * vec2(uRectAspect, 1.0)) - (halfSize - uRound);
      float dist = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uRound;
      if (dist > 0.0) discard;
    }
    vec2 uv = vUv;
    uv.x = mix(uv.x, 1.0 - uv.x, uMirror);
    vec3 c = texture2D(map, uv).rgb;

    // temperatura: quente empurra vermelho/verde, frio empurra azul
    c.r += uTemperature * 0.10;
    c.g += uTemperature * 0.025;
    c.b -= uTemperature * 0.10;

    // cor de ambiente do filtro
    c = mix(c, c * uTint, uTintAmount);

    c += uBrightness;
    c = (c - 0.5) * uContrast + 0.5;

    float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = mix(vec3(luma), c, uSaturation);

    // split-tone (sombras e luzes com cores diferentes) e duotone (mapa de luminosidade em duas cores)
    float l2 = dot(c, vec3(0.2126, 0.7152, 0.0722));
    vec3 tone = mix(uSplitShadow, uSplitHigh, smoothstep(0.15, 0.85, l2));
    c = mix(c, c * tone * 2.0, uSplitAmount);
    c = mix(c, mix(uDuoA, uDuoB, clamp(l2, 0.0, 1.0)), uDuoAmount);

    c = max(c, vec3(uFade));

    float d = distance(vUv, vec2(0.5));
    c *= 1.0 - uVignette * smoothstep(0.32, 0.85, d);

    float n = fract(sin(dot(vUv * uResolution + uSeed, vec2(12.9898, 78.233))) * 43758.5453);
    c += (n - 0.5) * uGrain;

    c = clamp(c, 0.0, 1.0);
    c = mix(c, 1.0 - c, uInvert);
    gl_FragColor = vec4(c, 1.0);
  }
`;

const NEUTRAL = {
  brightness: 0,
  contrast: 1,
  saturation: 1,
  temperature: 0,
  fade: 0,
  vignette: 0,
  grain: 0,
  tint: [1, 1, 1],
  tintAmount: 0,
  invert: 0,
  split: 0,
  splitShadow: [0.5, 0.5, 0.5],
  splitHigh: [0.5, 0.5, 0.5],
  duo: 0,
  duoA: [0, 0, 0],
  duoB: [1, 1, 1],
};

export class StageRenderer {
  constructor(canvas, { faceConfig } = {}) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(1);
    this.renderer.setClearColor(0x000000, 1);
    this.renderer.autoClear = false;

    this.quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    // camada 1: vídeo
    this.videoScene = new THREE.Scene();
    this.videoMaterial = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        map: { value: null },
        uMirror: { value: 0 },
        uBrightness: { value: 0 },
        uContrast: { value: 1 },
        uSaturation: { value: 1 },
        uTemperature: { value: 0 },
        uFade: { value: 0 },
        uVignette: { value: 0 },
        uGrain: { value: 0 },
        uTintAmount: { value: 0 },
        uSeed: { value: 0 },
        uTint: { value: new THREE.Vector3(1, 1, 1) },
        uRound: { value: 0 },
        uRectAspect: { value: 9 / 16 },
        uInvert: { value: 0 },
        uSplitAmount: { value: 0 },
        uSplitShadow: { value: new THREE.Vector3(0.5, 0.5, 0.5) },
        uSplitHigh: { value: new THREE.Vector3(0.5, 0.5, 0.5) },
        uDuoAmount: { value: 0 },
        uDuoA: { value: new THREE.Vector3(0, 0, 0) },
        uDuoB: { value: new THREE.Vector3(1, 1, 1) },
        uResolution: { value: new THREE.Vector2(1080, 1920) },
      },
    });
    this.videoScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.videoMaterial));

    // camada 2: rosto
    this.face = new FaceScene({ config: faceConfig });

    // camada 3: moldura
    this.frameScene = new THREE.Scene();
    this.frameMaterial = new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
    this.frameMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.frameMaterial);
    this.frameMesh.visible = false;
    this.frameScene.add(this.frameMesh);
    this.frameAspect = 9 / 16;
    this.textureLoader = new THREE.TextureLoader();
    this.frameTextures = new Map();

    this.videoTexture = null;
    this.width = 1080;
    this.height = 1920;
  }

  attachVideo(video) {
    this.videoTexture?.dispose();
    const texture = new THREE.VideoTexture(video);
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;
    // Valores do vídeo passam crus pelo shader (já são sRGB), sem conversão extra.
    texture.colorSpace = THREE.NoColorSpace;
    this.videoTexture = texture;
    this.videoMaterial.uniforms.map.value = texture;
  }

  setSize(width, height) {
    this.width = Math.max(2, Math.round(width));
    this.height = Math.max(2, Math.round(height));
    this.renderer.setSize(this.width, this.height, false);
    this.videoMaterial.uniforms.uResolution.value.set(this.width, this.height);
    this.face.setAspect(this.width / this.height);
    this.#fitFrame();
  }

  setMirror(mirror) {
    this.videoMaterial.uniforms.uMirror.value = mirror ? 1 : 0;
  }

  setColor(params = {}) {
    const p = { ...NEUTRAL, ...params };
    const u = this.videoMaterial.uniforms;
    u.uBrightness.value = p.brightness;
    u.uContrast.value = p.contrast;
    u.uSaturation.value = p.saturation;
    u.uTemperature.value = p.temperature;
    u.uFade.value = p.fade;
    u.uVignette.value = p.vignette;
    u.uGrain.value = p.grain;
    u.uTintAmount.value = p.tintAmount;
    u.uTint.value.set(p.tint[0], p.tint[1], p.tint[2]);
    u.uInvert.value = p.invert;
    u.uSplitAmount.value = p.split;
    u.uSplitShadow.value.set(...p.splitShadow);
    u.uSplitHigh.value.set(...p.splitHigh);
    u.uDuoAmount.value = p.duo;
    u.uDuoA.value.set(...p.duoA);
    u.uDuoB.value.set(...p.duoB);
  }

  async setFrame(src) {
    if (!src) {
      this.frameMesh.visible = false;
      return true;
    }
    try {
      let texture = this.frameTextures.get(src);
      if (!texture) {
        texture = await this.textureLoader.loadAsync(src);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.minFilter = THREE.LinearFilter;
        texture.generateMipmaps = false;
        this.frameTextures.set(src, texture);
      }
      this.frameMaterial.map = texture;
      this.frameMaterial.needsUpdate = true;
      const image = texture.image;
      const w = image?.naturalWidth || image?.width || 1080;
      const h = image?.naturalHeight || image?.height || 1920;
      this.frameAspect = w / h;
      this.frameMesh.visible = true;
      this.#fitFrame();
      return true;
    } catch (error) {
      console.warn("Moldura indisponível:", src, error);
      this.frameMesh.visible = false;
      return false;
    }
  }

  // A moldura cobre a imagem inteira sem distorcer (corta um pouco das bordas se a proporção for diferente).
  #fitFrame() {
    const canvasAspect = this.width / this.height;
    if (canvasAspect > this.frameAspect) this.frameMesh.scale.set(1, canvasAspect / this.frameAspect, 1);
    else this.frameMesh.scale.set(this.frameAspect / canvasAspect, 1, 1);
  }

  render(time = 0) {
    const r = this.renderer;
    this.videoMaterial.uniforms.uSeed.value = (time % 1000) * 0.001;
    this.face.tick(time / 1000);
    r.clear(true, true, true);
    const pip = this.face.callMode ? this.face.pip : null;
    if (pip) {
      // Chamada de vídeo: o aniversariante ocupa a tela e a câmera de quem grava vira a janelinha.
      r.render(this.face.backScene, this.face.camera);
      r.setViewport(pip.x * this.width, pip.y * this.height, pip.w * this.width, pip.h * this.height);
      const u = this.videoMaterial.uniforms;
      u.uRound.value = 0.09;
      u.uRectAspect.value = this.width / this.height;
      r.render(this.videoScene, this.quadCamera);
      u.uRound.value = 0;
      r.setViewport(0, 0, this.width, this.height);
    } else {
      r.render(this.videoScene, this.quadCamera);
    }
    if (this.face.isVisible) {
      r.clearDepth();
      r.render(this.face.scene, this.face.camera);
    }
    if (this.frameMesh.visible) {
      r.clearDepth();
      r.render(this.frameScene, this.quadCamera);
    }
  }

  toBlob(type = "image/jpeg", quality = 0.92) {
    return new Promise((resolve, reject) => {
      this.canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error("Não foi possível gerar a imagem."))), type, quality);
    });
  }

  dispose() {
    this.videoTexture?.dispose();
    for (const texture of this.frameTextures.values()) texture.dispose();
    this.frameTextures.clear();
    this.face.dispose();
    this.videoMaterial.dispose();
    this.frameMaterial.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss?.();
  }
}
