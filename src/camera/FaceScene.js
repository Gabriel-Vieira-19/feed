import * as THREE from "three";
import { callBar, callWindow, circleSticker, featherFace, loadFirstImage } from "./stickers.js";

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

// pontos do rosto (índices do modelo de 478 pontos) onde os adesivos da "tatuagem" ficam
const TATTOO_POINTS = [
  // [ponto, tamanho relativo à largura do rosto, giro em graus]
  [151, 0.2, -12], [105, 0.13, 20], [334, 0.15, -25],
  [50, 0.19, 8], [280, 0.17, -14], [205, 0.12, 30], [425, 0.14, -30],
  [116, 0.13, -8], [345, 0.12, 18], [1, 0.1, 0],
  [18, 0.11, 10], [152, 0.16, -6], [172, 0.12, 24], [397, 0.13, -20], [93, 0.1, 14], [323, 0.1, -10],
];

export class FaceScene {
  constructor({ config }) {
    this.config = config;
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(0, 9 / 16, 1, 0, -10, 10);
    this.aspect = 9 / 16;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.effect = null;
    this.sprites = [];
    this.textures = [];
    this.faceImage = null;
    this.token = 0;
    this.time = 0;

    this.face = null; // { cx, cy, width, height, roll } em unidades da cena
    this.hasFace = false;
    this.lostFrames = 0;
    this.mirror = true;
  }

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
      this.group.remove(sprite.mesh);
      sprite.mesh.geometry.dispose();
      sprite.mesh.material.dispose();
    }
    this.sprites = [];
    for (const texture of this.textures) texture.dispose();
    this.textures = [];
    this.effect = null;
  }

  #sprite(texture, { opacity = 1, order = 1 } = {}) {
    const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, opacity, depthTest: false, depthWrite: false, toneMapped: false });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
    mesh.renderOrder = order;
    mesh.visible = false;
    this.group.add(mesh);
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
      image = this.faceImage || await loadFirstImage(this.config.birthdayFace);
      this.faceImage = image;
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
      const texture = circleSticker(image, { soft: true });
      this.textures.push(texture);
      const list = effect.kind === "cheeks" ? [[50, 0.3, -10], [280, 0.3, 10]] : TATTOO_POINTS;
      list.forEach(([point, size, angle], i) => {
        const sprite = this.#sprite(texture, { opacity: o.opacity ?? 0.92, order: 2 + i });
        sprite.data = { point, size: size * (o.scale ?? 1), angle: THREE.MathUtils.degToRad(angle) };
      });
    } else if (effect.kind === "confetti") {
      const textures = [
        circleSticker(image, { border: "#f5efdf" }),
        circleSticker(image, { border: "#d8b36a" }),
      ];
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
      const texture = featherFace(image);
      this.textures.push(texture);
      this.#sprite(texture, { opacity: o.opacity ?? 0.72, order: 2 });
    } else if (effect.kind === "call") {
      const windowTexture = callWindow(image, o.label || "");
      const barTexture = callBar();
      this.textures.push(windowTexture, barTexture);
      this.#sprite(windowTexture, { order: 3 }).data = { role: "window" };
      if (o.bar !== false) this.#sprite(barTexture, { order: 2 }).data = { role: "bar" };
    }
    this.#layoutStatic();
    return true;
  }

  #layoutStatic() {
    if (this.effect?.kind !== "call") return;
    for (const sprite of this.sprites) {
      const { mesh, data } = sprite;
      mesh.visible = true;
      if (data.role === "window") {
        const w = this.aspect * 0.3;
        mesh.scale.set(w, w * (512 / 384), 1);
        mesh.position.set(this.aspect - w / 2 - 0.02 * this.aspect, 1 - (w * (512 / 384)) / 2 - 0.045, 0);
      } else {
        const w = this.aspect * 0.94;
        mesh.scale.set(w, w * (230 / 1024), 1);
        mesh.position.set(this.aspect / 2, (w * (230 / 1024)) / 2 + 0.02, 0);
      }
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
    const roll = Math.atan2(eyeB.y - eyeA.y, eyeB.x - eyeA.x);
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
      const n = this.sprites.length;
      this.sprites.forEach((s, i) => {
        const a = time * 0.9 + (i / n) * Math.PI * 2;
        const depth = (Math.sin(a) + 1) / 2; // 1 = na frente
        const rx = f.width * 0.95;
        const ry = f.height * 0.62;
        const cosR = Math.cos(f.roll); const sinR = Math.sin(f.roll);
        const lx = Math.cos(a) * rx; const ly = Math.sin(a) * ry * 0.35 + f.height * 0.18;
        const x = f.cx + lx * cosR - ly * sinR;
        const y = f.cy + lx * sinR + ly * cosR;
        const size = f.width * (0.2 + depth * 0.14);
        s.mesh.visible = true;
        this.#follow(s, x, y, k);
        s.mesh.scale.set(size, size, 1);
        s.mesh.rotation.z = f.roll + Math.cos(a) * 0.25;
        s.mesh.renderOrder = 2 + Math.round(depth * 10);
        s.mesh.material.opacity = 0.75 + depth * 0.25;
      });
    } else if (effect.kind === "twin") {
      const s = this.sprites[0];
      const nose = f.pt(1);
      const size = f.width * 1.3;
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
