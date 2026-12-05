import * as THREE from "three";
import { loadModel } from "./models3d.js";

/*
  Cena Three.js dos efeitos de rosto.
  - `head` recebe a matriz 4x4 de pose da cabeça calculada pelo MediaPipe.
  - dentro dele há uma malha invisível (colorWrite: false, depthWrite: true) em forma de cabeça:
    ela não aparece, mas "tapa" o que estiver atrás dela, então acessórios somem
    quando a pessoa vira de lado.
  - as camadas de cada efeito (PNG/SVG) ficam em `layersGroup`, posicionadas em centímetros
    a partir do centro da cabeça (veja filtrosConfig.js).
*/

export class FaceScene {
  constructor({ config, debug = false }) {
    this.config = config;
    this.scene = new THREE.Scene();
    // O MediaPipe monta a pose assumindo este campo de visão vertical.
    this.camera = new THREE.PerspectiveCamera(config.verticalFovDegrees, 9 / 16, 1, 10000);

    this.head = new THREE.Group();
    this.head.matrixAutoUpdate = false;
    this.head.visible = false;
    this.scene.add(this.head);

    const { center, radii } = config.occluder;
    const occluderMaterial = debug
      ? new THREE.MeshBasicMaterial({ color: 0x00ff66, wireframe: true, depthWrite: true })
      : new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: true });
    this.occluder = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), occluderMaterial);
    this.occluder.position.set(center[0], center[1], center[2]);
    this.occluder.scale.set(radii[0], radii[1], radii[2]);
    this.occluder.renderOrder = -1;
    this.head.add(this.occluder);

    // Luzes para os efeitos 3D (as camadas planas usam MeshBasicMaterial e ignoram as luzes).
    this.scene.add(new THREE.HemisphereLight(0xfff4dc, 0x1a2a44, 1.5));
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(-20, 40, 60);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0xd8b36a, 1.1);
    rim.position.set(30, 10, -30);
    this.scene.add(rim);

    this.layersGroup = new THREE.Group();
    this.head.add(this.layersGroup);

    this.loader = new THREE.TextureLoader();
    this.textures = new Map();
    this.layerCount = 0;
    this.loadToken = 0;

    this.matrix = new THREE.Matrix4();
    this.position = new THREE.Vector3();
    this.quaternion = new THREE.Quaternion();
    this.scale = new THREE.Vector3(1, 1, 1);
    this.targetPosition = new THREE.Vector3();
    this.targetQuaternion = new THREE.Quaternion();
    this.targetScale = new THREE.Vector3(1, 1, 1);
    this.hasPose = false;
    this.lostFrames = 0;
  }

  get isVisible() {
    return this.layerCount > 0 && this.head.visible;
  }

  get hasEffect() {
    return this.layerCount > 0;
  }

  setAspect(aspect) {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  async #loadTexture(src) {
    let texture = this.textures.get(src);
    if (!texture) {
      texture = await this.loader.loadAsync(src);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 4;
      this.textures.set(src, texture);
    }
    return texture;
  }

  #clearLayers() {
    for (const child of [...this.layersGroup.children]) {
      this.layersGroup.remove(child);
      child.traverse?.(node => { if (!child.userData.is3d) { node.geometry?.dispose(); node.material?.dispose(); } });
    }
    this.layerCount = 0;
  }

  /** Devolve true se todas as camadas carregaram; false se alguma imagem faltou. */
  async setEffect(effect) {
    const token = ++this.loadToken;
    const layers = effect?.layers || [];
    if (!layers.length) {
      this.#clearLayers();
      return true;
    }

    const loaded = [];
    let allOk = true;
    for (const layer of layers) {
      try {
        if (layer.model) loaded.push({ layer, model: await loadModel(layer.model) });
        else loaded.push({ layer, texture: await this.#loadTexture(layer.src) });
      } catch (error) {
        allOk = false;
        console.warn("Imagem do efeito indisponível:", layer.src, error);
      }
    }
    if (token !== this.loadToken) return allOk; // o usuário já escolheu outro efeito

    this.#clearLayers();
    for (const { layer, texture, model } of loaded) {
      const [w, h] = layer.size;
      if (model) {
        const [mx, my, mz] = layer.position;
        model.position.set(mx, my, mz);
        model.scale.setScalar(w);
        const [rx = 0, ry = 0, rz = 0] = layer.rotation || [];
        model.rotation.set(THREE.MathUtils.degToRad(rx), THREE.MathUtils.degToRad(ry), THREE.MathUtils.degToRad(rz));
        model.userData.is3d = true;
        model.userData.layer = layer;
        model.renderOrder = 10;
        this.layersGroup.add(model);
        continue;
      }
      const material = new THREE.MeshBasicMaterial({
        map: texture,
        transparent: true,
        depthWrite: false,
        depthTest: layer.behindHead !== false,
        side: THREE.DoubleSide,
        toneMapped: false,
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
      const [x, y, z] = layer.position;
      mesh.position.set(x, y, z);
      const [rx = 0, ry = 0, rz = 0] = layer.rotation || [];
      mesh.rotation.set(THREE.MathUtils.degToRad(rx), THREE.MathUtils.degToRad(ry), THREE.MathUtils.degToRad(rz));
      mesh.renderOrder = 10;
      mesh.userData.layer = layer;
      this.layersGroup.add(mesh);
    }
    this.layerCount = loaded.length;
    return allOk;
  }

  /**
   * data: 16 números (matriz 4x4 em coluna) do MediaPipe, ou null se não achou rosto.
   * mirror: a imagem é exibida espelhada (câmera frontal). Espelhamos a pose (S·M·S, com
   * S = escala -1 em x) e deixamos os acessórios sem espelhar, para que textos não saiam invertidos.
   */
  updatePose(data, mirror) {
    if (!data) {
      this.lostFrames += 1;
      if (this.lostFrames > this.config.lostFramesBeforeHide) {
        this.head.visible = false;
        this.hasPose = false;
      }
      return;
    }
    this.lostFrames = 0;

    this.matrix.fromArray(data);
    if (mirror) {
      const e = this.matrix.elements;
      e[1] *= -1; e[2] *= -1; e[3] *= -1;
      e[4] *= -1; e[8] *= -1; e[12] *= -1;
    }
    this.matrix.decompose(this.targetPosition, this.targetQuaternion, this.targetScale);

    if (!this.hasPose) {
      this.position.copy(this.targetPosition);
      this.quaternion.copy(this.targetQuaternion);
      this.scale.copy(this.targetScale);
      this.hasPose = true;
    } else {
      const k = 1 - this.config.smoothing;
      this.position.lerp(this.targetPosition, k);
      this.quaternion.slerp(this.targetQuaternion, k);
      this.scale.lerp(this.targetScale, k);
    }

    this.head.matrix.compose(this.position, this.quaternion, this.scale);
    this.head.matrixWorldNeedsUpdate = true;
    this.head.visible = true;
  }

  /** Ajuste ao vivo (modo ?calibrar=1). spec: { position, size, rotation } de uma camada. */
  tweakLayer(index, spec) {
    const mesh = this.layersGroup.children[index];
    if (!mesh) return;
    const [x, y, z] = spec.position;
    mesh.position.set(x, y, z);
    const [rx = 0, ry = 0, rz = 0] = spec.rotation || [];
    mesh.rotation.set(THREE.MathUtils.degToRad(rx), THREE.MathUtils.degToRad(ry), THREE.MathUtils.degToRad(rz));
    const [w, h] = spec.size;
    if (mesh.userData.is3d) { mesh.scale.setScalar(w); return; }
    mesh.geometry.dispose();
    mesh.geometry = new THREE.PlaneGeometry(w, h);
  }

  hide() {
    this.head.visible = false;
    this.hasPose = false;
    this.lostFrames = 0;
  }

  dispose() {
    this.#clearLayers();
    for (const texture of this.textures.values()) texture.dispose();
    this.textures.clear();
    this.occluder.geometry.dispose();
    this.occluder.material.dispose();
  }
}
