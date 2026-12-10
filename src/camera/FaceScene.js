import * as THREE from "three";
import { PIP_PAD, callBackground, callMetrics, callOverlay, circleSticker, cutoutSticker, cutoutTwin, featherFace, loadFirstImage, pipFrame } from "./stickers.js";

/*
  Efeitos feitos com o rosto do aniversariante.
  A cena é 2D (câmera ortográfica; x vai de 0 a "aspect" e y de 0 a 1, com 1 no topo) e acompanha
  os 478 pontos do MediaPipe Face Landmarker. Cada efeito é um `kind` declarado em filtrosConfig.js:
    tattoo    adesivos do rosto colados no rosto de quem está na câmera
    cheeks    dois adesivos grandes nas bochechas
    confetti  rostos caindo pela tela (não precisa de rosto na câmera)
    orbit     rostos girando em volta da cabeça
    twin      o rosto dele "vestido" sobre o seu
    call      janelinha de vídeo-chamada no canto, com a imagem dele
*/

// pontos do rosto (índices do modelo de 478 pontos) onde os adesivos da "tatuagem" ficam.
// Cobrem a testa até a linha do cabelo, as têmporas, as bochechas, o maxilar e o queixo.
// [ponto, tamanho relativo à largura do rosto, giro em graus]
const TATTOO_POINTS = [
  [10, 0.17, -8], [109, 0.14, 18], [338, 0.14, -18], [67, 0.12, 24], [297, 0.12, -24],
  [151, 0.15, 10], [9, 0.1, 0],
  [127, 0.13, -14], [356, 0.13, 14], [162, 0.11, 20], [389, 0.11, -20],
  [117, 0.16, 12], [346, 0.16, -12], [50, 0.14, -6], [280, 0.14, 6],
  [187, 0.11, 22], [411, 0.11, -22], [213, 0.12, 8], [433, 0.12, -8],
  [168, 0.09, 0], [4, 0.1, 6], [1, 0.08, 0],
  [61, 0.1, 14], [291, 0.1, -14],
  [136, 0.14, 16], [365, 0.14, -16], [58, 0.12, -10], [288, 0.12, 10],
  [152, 0.15, 4], [148, 0.1, -18], [377, 0.1, 18], [172, 0.1, 12], [397, 0.1, -12],
];

export class FaceScene {
  constructor({ config }) {
    this.config = config;
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(0, 9 / 16, 1, 0, -10, 10);
    this.aspect = 9 / 16;
    this.group = new THREE.Group();
    this.scene.add(this.group);
    this.backScene = new THREE.Scene(); // fundo da chamada de vídeo
    this.backGroup = new THREE.Group();
    this.backScene.add(this.backGroup);
    this.pip = null; // janelinha da câmera na chamada: { x, y, w, h } em frações da imagem, origem embaixo à esquerda

    this.effect = null;
    this.sprites = [];
    this.textures = [];
    this.images = new Map(); // imagens já carregadas, por endereço
    this.token = 0;
    this.time = 0;

    this.face = null; // { cx, cy, width, height, roll } em unidades da cena
    this.hasFace = false;
    this.lostFrames = 0;
    this.mirror = true;
  }

  get callMode() { return this.effect?.kind === "call"; }
  get hasEffect() { return Boolean(this.effect); }
  get needsFace() { return this.effect ? this.effect.needsFace !== false : false; }
  get isVisible() { return Boolean(this.effect) && (!this.needsFace || this.hasFace); }

  setAspect(aspect) {
    this.aspect = aspect;
    this.camera.right = aspect;
    this.camera.updateProjectionMatrix();
    this.#layoutStatic();
  }

  #clear() {
    for (const sprite of this.sprites) {
      sprite.mesh.parent?.remove(sprite.mesh);
      sprite.mesh.geometry.dispose();
      sprite.mesh.material.dispose();
    }
    this.sprites = [];
    for (const texture of this.textures) texture.dispose();
    this.textures = [];
    this.effect = null;
    this.pip = null;
    this.callImage = null;
    this.callAspect = 0;
  }

  #sprite(texture, { opacity = 1, order = 1, back = false } = {}) {
    const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, opacity, depthTest: false, depthWrite: false, toneMapped: false });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
    mesh.renderOrder = order;
    mesh.visible = false;
    (back ? this.backGroup : this.group).add(mesh);
    const sprite = { mesh, px: 0, py: 0, snap: true, data: {} };
    this.sprites.push(sprite);
    return sprite;
  }

  /** Devolve true se a imagem do aniversariante carregou. */
  async setEffect(effect) {
    const token = ++this.token;
    if (!effect || !effect.kind) {
      this.#clear();
      return true;
    }
    let image;
    try {
      // Cada efeito pode ter a sua própria foto (effect.image); sem ela vale a imagem padrão do aniversariante.
      const sources = [effect.image, ...this.config.birthdayFace].filter(Boolean);
      const key = sources.join("|");
      image = this.images.get(key);
      if (!image) { image = await loadFirstImage(sources); this.images.set(key, image); }
    } catch (error) {
      console.warn("Imagem do aniversariante indisponível:", error);
      return false;
    }
    if (token !== this.token) return true;

    this.#clear();
    this.effect = effect;
    this.hasFace = false;
    this.lostFrames = 0;
    const o = effect.options || {};

    if (effect.kind === "tattoo" || effect.kind === "cheeks") {
      const texture = o.cutout ? cutoutSticker(image, { radius: o.radius }) : circleSticker(image, { soft: true });
      this.textures.push(texture);
      const list = effect.kind === "cheeks" ? [[50, 0.3, -10], [280, 0.3, 10]] : TATTOO_POINTS;
      list.forEach(([point, size, angle], i) => {
        const sprite = this.#sprite(texture, { opacity: o.opacity ?? 0.92, order: 2 + i });
        sprite.data = { point, size: size * (o.scale ?? 1), angle: THREE.MathUtils.degToRad(angle) };
      });
    } else if (effect.kind === "confetti") {
      const textures = o.cutout
        ? [cutoutSticker(image, { shadow: true }), cutoutSticker(image, { shadow: true })]
        : [circleSticker(image, { border: "#f5efdf" }), circleSticker(image, { border: "#d8b36a" })];
      this.textures.push(...textures);
      const count = o.count ?? 16;
      for (let i = 0; i < count; i += 1) {
        const r = (n) => { const x = Math.sin((i + 1) * 91.7 * (n + 1)) * 43758.5453; return x - Math.floor(x); };
        const sprite = this.#sprite(textures[i % 2], { order: 2 + i });
        sprite.data = { x: r(1), phase: r(2), speed: 0.1 + r(3) * 0.12, size: 0.07 + r(4) * 0.09, sway: 0.02 + r(5) * 0.05, spin: (r(6) - 0.5) * 2.4, wob: r(7) * 6 };
      }
    } else if (effect.kind === "orbit") {
      const texture = circleSticker(image, { border: "#d8b36a" });
      this.textures.push(texture);
      const count = o.count ?? 7;
      for (let i = 0; i < count; i += 1) {
        const sprite = this.#sprite(texture, { order: 2 + i });
        sprite.data = { angle: (i / count) * Math.PI * 2 };
      }
    } else if (effect.kind === "twin") {
      const texture = o.cutout ? cutoutTwin(image) : featherFace(image);
      this.textures.push(texture);
      this.#sprite(texture, { opacity: o.opacity ?? 0.72, order: 2 });
    } else if (effect.kind === "call") {
      // Tudo é refeito em #layoutStatic para o tamanho exato do quadro: fundo, menu da chamada e janelinha.
      this.callImage = image;
      this.callAspect = 0;
      this.#sprite(null, { order: 0, back: true }).data = { role: "bg" };
      this.#sprite(null, { order: 2 }).data = { role: "overlay" };
      this.#sprite(null, { order: 3 }).data = { role: "pip" };
    }
    this.#layoutStatic();
    return true;
  }

  #layoutStatic() {
    if (this.effect?.kind !== "call") return;
    const A = this.aspect;
    const { pipW, pipH, pipX, pipY } = callMetrics(A);
    this.pip = { x: pipX / A, y: pipY, w: pipW / A, h: pipH };

    // Refaz as texturas só quando o formato do quadro muda (normalmente uma vez).
    if (this.callAspect !== A) {
      this.callAspect = A;
      const fresh = {
        bg: callBackground(this.callImage, A),
        overlay: callOverlay(A),
        pip: pipFrame(A, 0.09),
      };
      for (const sprite of this.sprites) {
        const texture = fresh[sprite.data.role];
        if (!texture) continue;
        const old = sprite.mesh.material.map;
        sprite.mesh.material.map = texture;
        sprite.mesh.material.needsUpdate = true;
        if (old) { this.textures = this.textures.filter(item => item !== old); old.dispose(); }
        this.textures.push(texture);
      }
    }

    for (const sprite of this.sprites) {
      const { mesh, data } = sprite;
      mesh.visible = true;
      if (data.role === "bg" || data.role === "overlay") { mesh.scale.set(A * 1.01, 1.01, 1); mesh.position.set(A / 2, 0.5, 0); }
      else if (data.role === "pip") { const grow = 1 + 2 * PIP_PAD; mesh.scale.set(pipW * grow, pipH * grow, 1); mesh.position.set(pipX + pipW / 2, pipY + pipH / 2, 0); }
    }
  }

  /** landmarks: lista de {x,y,z} normalizados do MediaPipe, ou null. mirror: a prévia está espelhada. */
  updateFace(landmarks, mirror) {
    this.mirror = mirror;
    if (!landmarks) {
      this.lostFrames += 1;
      if (this.lostFrames > this.config.lostFramesBeforeHide) {
        this.hasFace = false;
        this.face = null;
        for (const s of this.sprites) { s.snap = true; if (this.needsFace) s.mesh.visible = false; }
      }
      return;
    }
    this.lostFrames = 0;
    this.landmarks = landmarks;
    const pt = index => {
      const p = landmarks[index];
      return new THREE.Vector2((mirror ? 1 - p.x : p.x) * this.aspect, 1 - p.y);
    };
    const left = pt(234); const right = pt(454);
    const top = pt(10); const chin = pt(152);
    const eyeA = pt(33); const eyeB = pt(263);
    const width = left.distanceTo(right);
    const height = top.distanceTo(chin);
    // Com a prévia espelhada o olho "B" fica à esquerda na tela: ordena pela posição para o giro nunca virar 180°.
    const [eyeL, eyeR] = eyeA.x <= eyeB.x ? [eyeA, eyeB] : [eyeB, eyeA];
    const roll = Math.atan2(eyeR.y - eyeL.y, eyeR.x - eyeL.x);
    const next = { cx: (top.x + chin.x) / 2, cy: (top.y + chin.y) / 2, width, height, roll, pt };
    this.face = next;
    this.hasFace = true;
  }

  #follow(sprite, x, y, k) {
    if (sprite.snap) { sprite.px = x; sprite.py = y; sprite.snap = false; }
    else { sprite.px += (x - sprite.px) * k; sprite.py += (y - sprite.py) * k; }
    sprite.mesh.position.set(sprite.px, sprite.py, 0);
  }

  tick(time) {
    this.time = time;
    const effect = this.effect;
    if (!effect) return;
    const k = 1 - (this.config.smoothing ?? 0.45);

    if (effect.kind === "confetti") {
      for (const s of this.sprites) {
        const d = s.data;
        const t = (time * d.speed + d.phase) % 1;
        const y = 1 + d.size - t * (1 + d.size * 2);
        const x = (d.x + Math.sin(time * 1.3 + d.wob) * d.sway) * this.aspect;
        s.mesh.visible = true;
        s.mesh.position.set(x, y, 0);
        const size = d.size * this.aspect * 1.6;
        s.mesh.scale.set(size, size, 1);
        s.mesh.rotation.z = time * d.spin + d.wob;
      }
      return;
    }
    if (effect.kind === "call") return;

    const f = this.face;
    if (!f || !this.hasFace) return;

    if (effect.kind === "tattoo" || effect.kind === "cheeks") {
      for (const s of this.sprites) {
        const p = f.pt(s.data.point);
        const size = f.width * s.data.size;
        s.mesh.visible = true;
        this.#follow(s, p.x, p.y, k);
        s.mesh.scale.set(size, size, 1);
        s.mesh.rotation.z = f.roll + s.data.angle;
      }
    } else if (effect.kind === "orbit") {
      // Roda na vertical, como uma roda-gigante em volta da cabeça (no plano da tela): sobe de um lado e desce do outro.
      const n = this.sprites.length;
      this.sprites.forEach((s, i) => {
        const a = time * 1.1 + (i / n) * Math.PI * 2;
        const rx = f.width * 0.82;
        const ry = f.height * 0.78;
        const lx = Math.cos(a) * rx;
        const ly = Math.sin(a) * ry + f.height * 0.05;
        const cosR = Math.cos(f.roll); const sinR = Math.sin(f.roll);
        const x = f.cx + lx * cosR - ly * sinR;
        const y = f.cy + lx * sinR + ly * cosR;
        const size = f.width * 0.26;
        s.mesh.visible = true;
        this.#follow(s, x, y, k);
        s.mesh.scale.set(size, size, 1);
        s.mesh.rotation.z = f.roll + Math.sin(a) * 0.2;
        s.mesh.renderOrder = 2 + i;
      });
    } else if (effect.kind === "twin") {
      const s = this.sprites[0];
      const nose = f.pt(1);
      const size = f.width * 1.5;
      s.mesh.visible = true;
      this.#follow(s, (nose.x + f.cx) / 2, (nose.y + f.cy) / 2 + f.height * 0.02, k);
      s.mesh.scale.set(size, size * 1.18, 1);
      s.mesh.rotation.z = f.roll;
    }
  }

  hide() {
    this.hasFace = false;
    this.face = null;
    this.lostFrames = 0;
    for (const s of this.sprites) { s.snap = true; if (this.needsFace) s.mesh.visible = false; }
  }

  dispose() {
    this.#clear();
  }
}
