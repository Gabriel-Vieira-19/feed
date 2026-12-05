import * as THREE from "three";

/*
  Efeitos 3D construídos com geometrias do Three.js (sem baixar modelos).
  Cada construtor devolve um THREE.Group com 1 unidade de LARGURA, centrado na origem;
  o `size[0]` do efeito (em cm) vira a escala. Para usar um modelo glTF seu, coloque o .glb em
  public/models/ e use  model: "/models/arquivo.glb"  na camada (carregado sob demanda).
*/

const GOLD = new THREE.MeshStandardMaterial({ color: 0xd8b36a, metalness: 0.75, roughness: 0.28 });
const NAVY = new THREE.MeshStandardMaterial({ color: 0x0b2f5c, metalness: 0.25, roughness: 0.45 });
const CREAM = new THREE.MeshStandardMaterial({ color: 0xf5efdf, metalness: 0.05, roughness: 0.6 });
const LENS = new THREE.MeshStandardMaterial({ color: 0xd8b36a, metalness: 0.2, roughness: 0.1, transparent: true, opacity: 0.35, depthWrite: false });

function mesh(geometry, material, position = [0, 0, 0]) {
  const item = new THREE.Mesh(geometry, material);
  item.position.set(...position);
  return item;
}

function partyHat() {
  const group = new THREE.Group();
  const height = 1.35;
  const radius = 0.5;
  group.add(mesh(new THREE.ConeGeometry(radius, height, 40, 1, true), NAVY, [0, height / 2, 0]));
  // listras douradas
  for (const t of [0.22, 0.5, 0.78]) {
    const r = radius * (1 - t);
    group.add(Object.assign(mesh(new THREE.TorusGeometry(r, 0.022, 10, 48), GOLD, [0, t * height, 0]), { rotation: new THREE.Euler(Math.PI / 2, 0, 0) }));
  }
  group.add(Object.assign(mesh(new THREE.TorusGeometry(radius, 0.04, 12, 48), GOLD, [0, 0.01, 0]), { rotation: new THREE.Euler(Math.PI / 2, 0, 0) }));
  group.add(mesh(new THREE.SphereGeometry(0.085, 20, 16), CREAM, [0, height + 0.02, 0]));
  // base no zero: reposiciona para o centro da altura
  group.position.y = 0;
  const wrapper = new THREE.Group();
  group.position.y = -height / 2;
  wrapper.add(group);
  return wrapper;
}

function glasses() {
  const group = new THREE.Group();
  for (const side of [-1, 1]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.034, 14, 40), GOLD);
    rim.position.set(side * 0.26, 0, 0);
    group.add(rim);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.2, 32), LENS);
    lens.position.set(side * 0.26, 0, 0.002);
    group.add(lens);
    const arm = mesh(new THREE.BoxGeometry(0.03, 0.03, 0.9), GOLD, [side * 0.495, 0.02, -0.45]);
    group.add(arm);
  }
  group.add(mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.13, 10), GOLD, [0, 0.03, 0]).rotateZ(Math.PI / 2));
  return group;
}

function crown() {
  const group = new THREE.Group();
  const ring = mesh(new THREE.CylinderGeometry(0.5, 0.46, 0.22, 40, 1, true), GOLD, [0, -0.1, 0]);
  ring.material = GOLD.clone();
  ring.material.side = THREE.DoubleSide;
  group.add(ring);
  const spikes = 7;
  for (let i = 0; i < spikes; i += 1) {
    const angle = (i / spikes) * Math.PI * 2;
    const tall = i % 2 === 0;
    const spike = mesh(new THREE.ConeGeometry(0.075, tall ? 0.32 : 0.22, 12), GOLD, [Math.sin(angle) * 0.47, tall ? 0.17 : 0.12, Math.cos(angle) * 0.47]);
    group.add(spike);
    group.add(mesh(new THREE.SphereGeometry(0.04, 12, 10), tall ? CREAM : NAVY, [Math.sin(angle) * 0.47, tall ? 0.35 : 0.25, Math.cos(angle) * 0.47]));
  }
  group.add(Object.assign(mesh(new THREE.TorusGeometry(0.48, 0.02, 8, 48), CREAM, [0, -0.2, 0]), { rotation: new THREE.Euler(Math.PI / 2, 0, 0) }));
  return group;
}

export const builders = { "party-hat": partyHat, glasses, crown };

let gltfLoader = null;
export async function loadModel(name) {
  if (builders[name]) return builders[name]();
  if (/\.(glb|gltf)$/i.test(name)) {
    if (!gltfLoader) {
      const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
      gltfLoader = new GLTFLoader();
    }
    const gltf = await gltfLoader.loadAsync(name);
    const model = gltf.scene;
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    model.position.sub(center);
    const wrapper = new THREE.Group();
    wrapper.add(model);
    wrapper.scale.setScalar(1 / (size.x || 1));
    const outer = new THREE.Group();
    outer.add(wrapper);
    return outer;
  }
  throw new Error(`Modelo 3D desconhecido: ${name}`);
}
