import * as THREE from "three";
import { PIP_PAD, callBackground, callMetrics, callOverlay, circleSticker, cutoutSticker, cutoutTwin, featherFace, loadFirstImage, loadImage, pipFrame } from "./stickers.js";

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

// Máscara de fotos (efeito "tatuagem"): uma grade em favo de mel cobre o rosto todo, menos olhos e boca.
// Cada foto é presa ao ponto do rosto mais próximo (modelo de 478 pontos) no primeiro quadro em que o rosto aparece,
// então acompanha o giro, a inclinação e as expressões. Coordenadas locais: u para a direita, v para cima, em larguras de rosto.
const MASK_SPACING = 0.165;
const MASK_SIZE = 0.145;
const MAX_FACES = 2;

const FACE_OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
const LEFT_EYE = [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246];
const RIGHT_EYE = [362, 382, 381, 380, 374, 373, 390, 249, 263, 466, 388, 387, 386, 385, 384, 398];
const OUTER_LIPS = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185];

function maskGrid() {
  const points = [];
  const row = MASK_SPACING; // linhas bem alinhadas, uma embaixo da outra
  for (let r = -7; r <= 7; r += 1) {
    const v = r * row - 0.02;
    for (let c = -6; c <= 6; c += 1) {
      const u = c * MASK_SPACING;
      if ((u / 0.58) ** 2 + (v / 0.84) ** 2 > 1) continue;                       // dentro do oval do rosto
      if (Math.abs(Math.abs(u) - 0.27) < 0.14 && Math.abs(v - 0.1) < 0.05) continue; // olhos (aproximado; o fino é feito no rosto de verdade)
      if (Math.abs(u) < 0.27 && Math.abs(v + 0.3) < 0.1) continue;                // boca
      points.push([u, v]);
    }
  }
  return points;
}
const MASK_GRID = maskGrid();

function pointInPolygon(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const [xi, yi] = poly[i]; const [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export class FaceScene {
  constructor({ config }) {
    this.config = config;
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(0, 9 / 16, 1, 0, -10, 10);
    this.aspect = 9 / 16;
    this.expectedRoll = 0;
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

    // Até dois rostos ao mesmo tempo; cada um tem a sua cópia dos adesivos do efeito.
    this.slots = Array.from({ length: MAX_FACES }, () => ({ face: null, has: false, lost: 0, bound: false }));
    this.mirror = true;
  }

  get hasFace() { return this.slots.some(slot => slot.has); }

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

  #resetSlots() {
    for (const slot of this.slots) { slot.face = null; slot.has = false; slot.lost = 0; slot.bound = false; }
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
    this.#resetSlots();
    this.callImage = null;
    this.callAspect = 0;
    this.callCache = null;
  }

  #sprite(texture, { opacity = 1, order = 1, back = false } = {}) {
    const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, opacity, depthTest: false, depthWrite: false, toneMapped: false });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
    mesh.renderOrder = order;
    mesh.visible = false;
    (back ? this.backGroup : this.group).add(mesh);
    const sprite = { mesh, px: 0, py: 0, snap: true, data: {}, slot: 0 };
    this.sprites.push(sprite);
    return sprite;
  }

  /** Baixa e decodifica antes as imagens de todos os efeitos, para trocar de efeito sem espera. */
  preload(effects) {
    for (const effect of effects) {
      for (const src of effect.images || [effect.image]) {
        if (src) this.#cachedImage(src).catch(() => {});
      }
    }
  }

  async #cachedImage(src) {
    let image = this.images.get(src);
    if (!image) { image = await loadImage(src); this.images.set(src, image); }
    return image;
  }

  /** Devolve true se a imagem do aniversariante carregou. */
  async setEffect(effect) {
    const token = ++this.token;
    if (!effect || !effect.kind) {
      this.#clear();
      return true;
    }
    let image;
    let gallery = null; // várias fotos (Órbita): cada rosto da roda usa uma
    try {
      if (effect.images?.length) {
        gallery = await Promise.all(effect.images.map(src => this.#cachedImage(src)));
      }
      // Cada efeito pode ter a sua própria foto (effect.image); sem ela vale a imagem padrão do aniversariante.
      if (!gallery) {
        // Cada efeito pode ter a sua própria foto (effect.image); sem ela vale a imagem padrão do aniversariante.
        if (effect.image) image = await this.#cachedImage(effect.image).catch(() => null);
        if (!image) { image = await loadFirstImage(this.config.birthdayFace); }
      }
    } catch (error) {
      console.warn("Imagem do aniversariante indisponível:", error);
      return false;
    }
    if (token !== this.token) return true;

    this.#clear();
    this.effect = effect;
    this.#resetSlots();
    const o = effect.options || {};

    if (effect.kind === "tattoo") {
      const texture = o.cutout ? cutoutSticker(image) : circleSticker(image, { soft: true });
      this.textures.push(texture);
      for (let slot = 0; slot < MAX_FACES; slot += 1) {
        MASK_GRID.forEach(([u, v], i) => {
          const r = n => { const x = Math.sin((i + 1) * 12.9898 * (n + 1) + slot * 7.1) * 43758.5453; return x - Math.floor(x); };
          const sprite = this.#sprite(texture, { opacity: o.opacity ?? 0.6, order: 2 + i });
          sprite.slot = slot;
          sprite.data = { u, v, size: MASK_SIZE * (o.scale ?? 1), angle: 0, anchor: null };
        });
      }
    } else if (effect.kind === "cheeks") {
      const texture = o.cutout ? cutoutSticker(image, { radius: o.radius }) : circleSticker(image, { soft: true });
      this.textures.push(texture);
      for (let slot = 0; slot < MAX_FACES; slot += 1) {
        [[50, 0.3, -10], [280, 0.3, 10]].forEach(([point, size, angle], i) => {
          const sprite = this.#sprite(texture, { opacity: o.opacity ?? 0.92, order: 2 + i });
          sprite.slot = slot;
          sprite.data = { point, size: size * (o.scale ?? 1), angle: THREE.MathUtils.degToRad(angle) };
        });
      }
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
      const textures = gallery
        ? gallery.map(img => cutoutSticker(img, { shadow: true }))
        : [circleSticker(image, { border: "#d8b36a" })];
      this.textures.push(...textures);
      const count = o.count ?? (gallery ? gallery.length : 7);
      for (let slot = 0; slot < MAX_FACES; slot += 1) {
        for (let i = 0; i < count; i += 1) {
          // O segundo rosto começa em outra foto, para os dois não girarem iguais.
          const sprite = this.#sprite(textures[(i + slot * 3) % textures.length], { order: 2 + i + slot * 20 });
          sprite.slot = slot;
          sprite.data = { angle: (i / count) * Math.PI * 2 };
        }
      }
    } else if (effect.kind === "twin") {
      const texture = o.cutout ? cutoutTwin(image) : featherFace(image);
      this.textures.push(texture);
      for (let slot = 0; slot < MAX_FACES; slot += 1) this.#sprite(texture, { opacity: o.opacity ?? 0.72, order: 2 + slot }).slot = slot;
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

    // Refaz as texturas só quando o formato do quadro muda. Cada formato fica guardado (em pé e deitado), para a foto deitada não demorar.
    if (this.callAspect !== A) {
      this.callAspect = A;
      this.callCache ||= new Map();
      const key = A.toFixed(4);
      let fresh = this.callCache.get(key);
      if (!fresh) {
        fresh = { bg: callBackground(this.callImage, A), overlay: callOverlay(A), pip: pipFrame(A, 0.09) };
        this.callCache.set(key, fresh);
        this.textures.push(fresh.bg, fresh.overlay, fresh.pip);
      }
      for (const sprite of this.sprites) {
        const texture = fresh[sprite.data.role];
        if (!texture) continue;
        sprite.mesh.material.map = texture;
        sprite.mesh.material.needsUpdate = true;
      }
    }

    for (const sprite of this.sprites) {
      const { mesh, data } = sprite;
      mesh.visible = true;
      if (data.role === "bg" || data.role === "overlay") { mesh.scale.set(A * 1.01, 1.01, 1); mesh.position.set(A / 2, 0.5, 0); }
      else if (data.role === "pip") { const grow = 1 + 2 * PIP_PAD; mesh.scale.set(pipW * grow, pipH * grow, 1); mesh.position.set(pipX + pipW / 2, pipY + pipH / 2, 0); }
    }
  }

  /** Mede um rosto (lista de {x,y,z} do MediaPipe) em unidades da cena. */
  /** Quanto o celular está girado (múltiplo de 90°, anti-horário) para a imagem ficar em pé: o rosto aparece girado no sentido oposto. */
  setUpright(ccwDegrees) {
    this.expectedRoll = (-ccwDegrees * Math.PI) / 180;
  }

  #measure(landmarks, mirror) {
    const pt = index => {
      const p = landmarks[index];
      return new THREE.Vector2((mirror ? 1 - p.x : p.x) * this.aspect, 1 - p.y);
    };
    const left = pt(234); const right = pt(454);
    const top = pt(10); const chin = pt(152);
    const eyeA = pt(33); const eyeB = pt(263);
    const width = left.distanceTo(right);
    const height = top.distanceTo(chin);
    // O giro do rosto é o do eixo entre os olhos, escolhendo o sentido (olho A->B ou B->A) mais perto do "em pé" esperado.
    // Assim nunca vira 180° nem pula, mesmo com o celular deitado (rosto de lado) ou de cabeça para baixo.
    let roll = Math.atan2(eyeB.y - eyeA.y, eyeB.x - eyeA.x);
    const diff = Math.atan2(Math.sin(roll - this.expectedRoll), Math.cos(roll - this.expectedRoll));
    if (Math.abs(diff) > Math.PI / 2) roll += Math.PI;
    roll = Math.atan2(Math.sin(roll), Math.cos(roll));
    const face = { cx: (top.x + chin.x) / 2, cy: (top.y + chin.y) / 2, width, height, roll, pt };
    face.cos = Math.cos(roll); face.sin = Math.sin(roll);
    return face;
  }

  /** landmarks: um rosto ({x,y,z}[]) ou null. Mantido por compatibilidade; o normal é updateFaces. */
  updateFace(landmarks, mirror) {
    this.updateFaces(landmarks ? [landmarks] : [], mirror);
  }

  /** faces: lista com até dois rostos (cada um com 478 pontos). mirror: a prévia está espelhada. */
  updateFaces(faces, mirror) {
    this.mirror = mirror;
    const detected = (faces || []).slice(0, MAX_FACES).map(landmarks => {
      const face = this.#measure(landmarks, mirror);
      face.landmarks = landmarks;
      return face;
    });

    // Cada rosto continua no mesmo "lugar" (slot) de um quadro para o outro: casa pelo mais próximo.
    const taken = new Set();
    const assigned = new Map();
    this.slots.forEach((slot, index) => {
      if (!slot.has || !slot.face) return;
      let best = -1; let bestDist = 0.3;
      detected.forEach((face, d) => {
        if (taken.has(d)) return;
        const dist = Math.hypot(face.cx - slot.face.cx, face.cy - slot.face.cy);
        if (dist < bestDist) { bestDist = dist; best = d; }
      });
      if (best >= 0) { taken.add(best); assigned.set(index, detected[best]); }
    });
    detected.forEach((face, d) => {
      if (taken.has(d)) return;
      const free = this.slots.findIndex((slot, index) => !assigned.has(index) && !slot.has);
      if (free < 0) return;
      taken.add(d);
      assigned.set(free, face);
      this.slots[free].bound = false; // rosto novo: refaz a máscara de fotos nele
      for (const sprite of this.sprites) if (sprite.slot === free) sprite.snap = true;
    });

    this.slots.forEach((slot, index) => {
      const face = assigned.get(index);
      if (face) { slot.face = face; slot.has = true; slot.lost = 0; return; }
      if (!slot.has) return;
      slot.lost += 1;
      if (slot.lost > this.config.lostFramesBeforeHide) {
        slot.has = false; slot.face = null; slot.bound = false;
        for (const sprite of this.sprites) if (sprite.slot === index) { sprite.snap = true; if (this.needsFace) sprite.mesh.visible = false; }
      }
    });
  }

  #follow(sprite, x, y, k) {
    if (sprite.snap) { sprite.px = x; sprite.py = y; sprite.snap = false; }
    else { sprite.px += (x - sprite.px) * k; sprite.py += (y - sprite.py) * k; }
    sprite.mesh.position.set(sprite.px, sprite.py, 0);
  }

  /** Ponto da cena -> coordenadas do rosto (u direita, v cima, em larguras de rosto). */
  #toLocal(f, p) {
    const dx = p.x - f.cx; const dy = p.y - f.cy;
    return [(dx * f.cos + dy * f.sin) / f.width, (-dx * f.sin + dy * f.cos) / f.width];
  }

  #fromLocal(f, u, v) {
    const x = u * f.width; const y = v * f.width;
    return [f.cx + x * f.cos - y * f.sin, f.cy + x * f.sin + y * f.cos];
  }

  /** Prende cada foto da máscara ao ponto do rosto mais próximo e esconde as que caem em olho, boca ou fora do rosto. */
  #bindMask(slotIndex) {
    const slot = this.slots[slotIndex]; const f = slot.face;
    const lm = f.landmarks;
    const local = [];
    for (let i = 0; i < 468; i += 1) local.push(this.#toLocal(f, f.pt(i)));
    const mean = list => { let u = 0; let v = 0; for (const i of list) { u += local[i][0]; v += local[i][1]; } return [u / list.length, v / list.length]; };
    const eyes = [mean(LEFT_EYE), mean(RIGHT_EYE)];
    const mouth = mean(OUTER_LIPS);
    // O contorno é ampliado (mais ainda na testa, acima do ponto do topo) para a máscara cobrir testa e têmporas.
    const oval = FACE_OVAL.map(i => [local[i][0] * 1.1, local[i][1] * (local[i][1] > 0 ? 1.22 : 1.08)]);
    for (const sprite of this.sprites) {
      if (sprite.slot !== slotIndex || sprite.data.u === undefined) continue;
      const { u, v } = sprite.data;
      const nearEye = eyes.some(([eu, ev]) => ((u - eu) / 0.14) ** 2 + ((v - ev) / 0.055) ** 2 < 1);
      const inMouth = ((u - mouth[0]) / 0.3) ** 2 + ((v - mouth[1]) / 0.12) ** 2 < 1;
      if (nearEye || inMouth || !pointInPolygon(u, v, oval)) { sprite.data.anchor = null; continue; }
      let best = 0; let bestDist = Infinity;
      for (let i = 0; i < 468; i += 1) {
        const d = (local[i][0] - u) ** 2 + (local[i][1] - v) ** 2;
        if (d < bestDist) { bestDist = d; best = i; }
      }
      sprite.data.anchor = { i: best, du: u - local[best][0], dv: v - local[best][1] };
    }
    slot.bound = Boolean(lm);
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

    this.slots.forEach((slot, slotIndex) => {
      const f = slot.face;
      const mine = this.sprites.filter(sprite => sprite.slot === slotIndex);
      if (!f || !slot.has) { for (const s of mine) s.mesh.visible = false; return; }

      if (effect.kind === "tattoo") {
        if (!slot.bound) this.#bindMask(slotIndex);
        for (const s of mine) {
          const a = s.data.anchor;
          if (!a) { s.mesh.visible = false; continue; }
          const [lu, lv] = this.#toLocal(f, f.pt(a.i));
          const [x, y] = this.#fromLocal(f, lu + a.du, lv + a.dv);
          const size = f.width * s.data.size;
          s.mesh.visible = true;
          this.#follow(s, x, y, k);
          s.mesh.scale.set(size, size, 1);
          s.mesh.rotation.z = f.roll + s.data.angle;
        }
      } else if (effect.kind === "cheeks") {
        for (const s of mine) {
          const p = f.pt(s.data.point);
          const size = f.width * s.data.size;
          s.mesh.visible = true;
          this.#follow(s, p.x, p.y, k);
          s.mesh.scale.set(size, size, 1);
          s.mesh.rotation.z = f.roll + s.data.angle;
        }
      } else if (effect.kind === "orbit") {
        // Roda na vertical, como uma roda-gigante em volta da cabeça (no plano da tela): sobe de um lado e desce do outro.
        const n = mine.length;
        mine.forEach((s, i) => {
          const a = time * 1.1 + (i / n) * Math.PI * 2;
          const rx = f.width * 0.82;
          const ry = f.height * 0.78;
          const lx = Math.cos(a) * rx;
          const ly = Math.sin(a) * ry + f.height * 0.05;
          const x = f.cx + lx * f.cos - ly * f.sin;
          const y = f.cy + lx * f.sin + ly * f.cos;
          const size = f.width * 0.3;
          s.mesh.visible = true;
          this.#follow(s, x, y, k);
          s.mesh.scale.set(size, size, 1);
          s.mesh.rotation.z = f.roll + Math.sin(a) * 0.2;
          s.mesh.renderOrder = 2 + i + slotIndex * 20;
        });
      } else if (effect.kind === "twin") {
        const s = mine[0];
        if (!s) return;
        const nose = f.pt(1);
        const size = f.width * 1.5;
        s.mesh.visible = true;
        this.#follow(s, (nose.x + f.cx) / 2, (nose.y + f.cy) / 2 + f.height * 0.02, k);
        s.mesh.scale.set(size, size * 1.18, 1);
        s.mesh.rotation.z = f.roll;
      }
    });
  }

  hide() {
    this.#resetSlots();
    for (const s of this.sprites) { s.snap = true; if (this.needsFace) s.mesh.visible = false; }
  }

  dispose() {
    this.#clear();
  }
}
