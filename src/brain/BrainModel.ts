import * as THREE from "three";
import {
  REGION_COUNT,
  buildCerebellum,
  buildDetails,
  buildHemisphere,
  buildStem,
  CEREBELLUM_CENTER,
  type PartGeometry,
} from "./geometry";

const TINTS = ["#ff5268", "#b52d49", "#e43c58", "#70182d", "#d82d4a", "#92243c"].map((h) => new THREE.Color(h));

interface Part {
  mesh: THREE.Mesh;
  data: PartGeometry;
  colors: THREE.BufferAttribute;
  basePos: THREE.Vector3;
  explodeDir: THREE.Vector3;
}

export class BrainModel {
  readonly group = new THREE.Group();
  readonly material: THREE.MeshPhysicalMaterial;
  readonly meshes: THREE.Mesh[] = [];
  private parts: Part[] = [];
  private acts = new Float32Array(REGION_COUNT);
  private target = new Float32Array(REGION_COUNT);
  private dirty = true;
  private explode = 0;
  explodeTarget = 0;

  constructor() {
    this.material = new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.48,
      metalness: 0,
      clearcoat: 0.38,
      clearcoatRoughness: 0.36,
      sheen: 0.24,
      sheenRoughness: 0.45,
      sheenColor: new THREE.Color("#8f2038"),
      envMapIntensity: 0.68,
    });

    const hemiR = buildHemisphere(1);
    const hemiL = buildHemisphere(-1);
    const cereb = buildCerebellum();
    const stem = buildStem();
    const details = buildDetails();

    this.addPart(hemiR, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.3, 0.05, 0.02), 1);
    this.addPart(hemiL, new THREE.Vector3(0, 0, 0), new THREE.Vector3(-0.3, 0.05, 0.02), -1);
    this.addPart(cereb, CEREBELLUM_CENTER, new THREE.Vector3(0, -0.1, -0.34), 1);
    this.addPart(stem, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.32, -0.08), 1);
    this.addPart(details, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.14, 0.2), 1);

    // centre the model on its bounding box so it pivots around the middle
    const box = new THREE.Box3().setFromObject(this.group);
    const c = box.getCenter(new THREE.Vector3());
    this.group.children.forEach((m) => m.position.sub(c));
    this.parts.forEach((p) => p.basePos.sub(c));
  }

  private addPart(data: PartGeometry, pos: THREE.Vector3, explodeDir: THREE.Vector3, mirror: 1 | -1) {
    const mesh = new THREE.Mesh(data.geometry, this.material);
    mesh.scale.x = mirror;
    mesh.position.copy(pos);
    this.group.add(mesh);
    this.meshes.push(mesh);
    this.parts.push({
      mesh,
      data,
      colors: data.geometry.getAttribute("color") as THREE.BufferAttribute,
      basePos: pos.clone(),
      explodeDir,
    });
  }

  /** Region index (0..5) at a raycast hit, or null */
  regionAt(mesh: THREE.Object3D, vertex: number): number | null {
    const part = this.parts.find((p) => p.mesh === mesh);
    if (!part) return null;
    let best = -1;
    let bw = 0.2;
    for (let k = 0; k < REGION_COUNT; k++) {
      const w = part.data.weights[vertex * REGION_COUNT + k];
      if (w > bw) {
        bw = w;
        best = k;
      }
    }
    return best >= 0 ? best : null;
  }

  setRegion(region: number | null) {
    this.target.fill(0);
    if (region !== null && region >= 0) this.target[region] = 1;
  }

  setWireframe(on: boolean) {
    this.material.wireframe = on;
  }

  update(dt: number) {
    // region highlight easing
    const k = 1 - Math.exp(-dt * 9);
    for (let i = 0; i < REGION_COUNT; i++) {
      const d = this.target[i] - this.acts[i];
      if (Math.abs(d) > 0.001) {
        this.acts[i] += d * k;
        this.dirty = true;
      } else if (this.acts[i] !== this.target[i]) {
        this.acts[i] = this.target[i];
        this.dirty = true;
      }
    }
    if (this.dirty) {
      this.dirty = false;
      this.applyColors();
    }

    // explode easing
    const ed = this.explodeTarget - this.explode;
    if (Math.abs(ed) > 0.0005) {
      this.explode += ed * (1 - Math.exp(-dt * 5));
      const e = this.explode;
      for (const p of this.parts) {
        p.mesh.position.copy(p.basePos).addScaledVector(p.explodeDir, e);
      }
    }
  }

  private applyColors() {
    const acts = this.acts;
    let F = 0;
    for (let k = 0; k < REGION_COUNT; k++) F += acts[k];
    F = Math.min(1, F);
    for (const part of this.parts) {
      const w = part.data.weights;
      const base = part.data.baseColors;
      const arr = part.colors.array as Float32Array;
      const n = base.length / 3;
      for (let i = 0; i < n; i++) {
        const o = i * REGION_COUNT;
        let cover = 0;
        let tr = 0;
        let tg = 0;
        let tb = 0;
        if (F > 0) {
          for (let k = 0; k < REGION_COUNT; k++) {
            const a = acts[k] * w[o + k];
            if (a > 0) {
              cover += a;
              tr += a * TINTS[k].r;
              tg += a * TINTS[k].g;
              tb += a * TINTS[k].b;
            }
          }
        }
        let r = base[i * 3];
        let g = base[i * 3 + 1];
        let b = base[i * 3 + 2];
        if (F > 0) {
          cover = Math.min(1, cover);
          const dim = 1 - 0.55 * F * (1 - cover);
          const inv = cover > 1e-4 ? 1 / (cover > 1 ? cover : cover) : 0;
          const ar = cover > 1e-4 ? tr * inv : r;
          const ag = cover > 1e-4 ? tg * inv : g;
          const ab = cover > 1e-4 ? tb * inv : b;
          const hr = r * 1.1 + (ar - r * 1.1) * 0.55;
          const hg = g * 1.1 + (ag - g * 1.1) * 0.55;
          const hb = b * 1.1 + (ab - b * 1.1) * 0.55;
          r = r * dim + (hr - r * dim) * cover;
          g = g * dim + (hg - g * dim) * cover;
          b = b * dim + (hb - b * dim) * cover;
        }
        arr[i * 3] = r;
        arr[i * 3 + 1] = g;
        arr[i * 3 + 2] = b;
      }
      part.colors.needsUpdate = true;
    }
  }
}

let cached: BrainModel | null = null;
export function getBrainModel() {
  if (!cached) {
    const t0 = performance.now();
    cached = new BrainModel();
    console.log(`brain built in ${Math.round(performance.now() - t0)}ms`);
  }
  return cached;
}
