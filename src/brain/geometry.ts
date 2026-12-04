import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { clamp, gauss, noise3, smax, smoothstep, spow } from "./noise";

/* ------------------------------------------------------------------ */
/*  Region ids (order is used for per-vertex weights)                  */
/* ------------------------------------------------------------------ */
export const REGION_COUNT = 6;
export const R_FRONTAL = 0;
export const R_PARIETAL = 1;
export const R_TEMPORAL = 2;
export const R_OCCIPITAL = 3;
export const R_CEREBELLUM = 4;
export const R_STEM = 5;

export interface PartGeometry {
  geometry: THREE.BufferGeometry;
  /** REGION_COUNT floats per vertex */
  weights: Float32Array;
  /** rgb floats per vertex (linear) */
  baseColors: Float32Array;
}

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */
function icoTemplate(detail: number) {
  let g: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute("normal");
  g.deleteAttribute("uv");
  g = mergeVertices(g, 1e-4);
  return g;
}

const templates = new Map<number, THREE.BufferGeometry>();
function getTemplate(detail: number) {
  let t = templates.get(detail);
  if (!t) {
    t = icoTemplate(detail);
    templates.set(detail, t);
  }
  return t.clone();
}

const col = (hex: string) => new THREE.Color(hex);
const mixInto = (out: THREE.Color, a: THREE.Color, b: THREE.Color, t: number) => {
  out.r = a.r + (b.r - a.r) * t;
  out.g = a.g + (b.g - a.g) * t;
  out.b = a.b + (b.b - a.b) * t;
};

/* ------------------------------------------------------------------ */
/*  Cerebral hemisphere                                                */
/* ------------------------------------------------------------------ */
const GAP = 0.005; // half width of the longitudinal fissure
const HA = 0.285; // lateral semi-axis
const HB = 0.31; // vertical semi-axis
const HC = 0.5; // antero-posterior semi-axis
const HM = 0.145; // medial cut distance
const HE = 0.86; // superellipsoid squareness

/** Position of the Sylvian (lateral) fissure at antero-posterior coordinate z */
const sylvianY = (z: number) => -0.075 + 0.165 * clamp((0.2 - z) / 0.46, 0, 1) ** 1.15;
/** Position of the central sulcus at lateral coordinate L */
const centralZ = (L: number, y: number) =>
  -0.035 + 0.16 * clamp((L - 0.03) / 0.38, 0, 1) + 0.022 * noise3(L * 9 + 3.1, y * 9, 1.7);

function hemisphereBase(dx: number, dy: number, dz: number, out: THREE.Vector3) {
  const cosEta = Math.sqrt(Math.max(0, 1 - dy * dy));
  const cw = cosEta > 1e-5 ? dx / cosEta : 0;
  const sw = cosEta > 1e-5 ? dz / cosEta : 0;
  const ce = Math.pow(cosEta, HE);
  let X = HA * ce * spow(cw, HE + 0.05);
  let Z = HC * ce * spow(sw, HE + 0.02);
  let Y = HB * spow(dy, HE);

  // flatter ventral surface
  Y *= 1 - 0.4 * smoothstep(0.02, -0.2, Y);

  const zn = Z / HC;
  // narrower frontal and occipital poles
  X *= 1 - 0.28 * smoothstep(-0.1, 1, zn) - 0.1 * smoothstep(0.3, 1, -zn);
  // lower frontal pole, slightly lower occipital
  if (Y > 0) Y *= 1 - 0.3 * smoothstep(0.1, 1, zn) - 0.14 * smoothstep(0.35, 1, -zn);

  // temporal lobe bulging downwards / forwards
  const xl = X / HA;
  const below = smoothstep(0.02, -0.12, Y);
  const tl = gauss(Z - 0.04, 0.2) * smoothstep(-0.15, 0.55, xl) * below;
  Y -= 0.14 * tl;
  X += 0.03 * tl;
  // temporal pole pushes forward
  Z += 0.035 * gauss(Z - 0.2, 0.1) * smoothstep(0.0, 0.5, xl) * below;

  Y += 0.045;

  // flat medial wall (soft clamp keeps the dorsal edge rounded)
  const L = smax(X, -HM, 0.035) + HM + GAP;
  out.set(L, Y, Z);
}

export function buildHemisphere(side: 1 | -1, detail = 96): PartGeometry {
  const geo = getTemplate(detail);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const n = pos.count;
  const v = new THREE.Vector3();

  // 1. base silhouette
  for (let i = 0; i < n; i++) {
    hemisphereBase(pos.getX(i), pos.getY(i), pos.getZ(i), v);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  const nrm = geo.attributes.normal as THREE.BufferAttribute;

  const weights = new Float32Array(n * REGION_COUNT);
  const baseColors = new Float32Array(n * 3);
  const cLight = col("#8b2338");
  const cLight2 = col("#b12a43");
  const cDark = col("#2b0a15");
  const cTmp = col("#000000");
  const cTmp2 = col("#000000");

  const F = 10.5;
  const so = side * 0.5;

  // 2. carve gyri / sulci along the normal
  for (let i = 0; i < n; i++) {
    const L = pos.getX(i);
    const Y = pos.getY(i);
    const Z = pos.getZ(i);

    // domain warp -> winding, labyrinth-like pattern
    const wf = 2.5;
    const wx = noise3(L * wf + 11.3, Y * wf + so, Z * wf);
    const wy = noise3(L * wf, Y * wf + 5.1, Z * wf + 2.2 - so);
    const wz = noise3(L * wf + so, Y * wf + 9.7, Z * wf + 3.3);
    const WA = 1.15;
    const qx = L * F + wx * WA;
    const qy = Y * F + wy * WA;
    const qz = Z * F + wz * WA;
    const a1 = Math.abs(noise3(qx, qy, qz) + 0.3 * noise3(qx * 2.1 + 3.3, qy * 2.1 + 7.7, qz * 2.1 + 1.1));
    const h1 = smoothstep(0.0, 0.13, a1);
    const pillow = smoothstep(0.05, 0.45, a1); // 0 in sulcus, 1 on gyral crown

    const F2 = 2.6;
    const a2 = Math.abs(noise3(qx * F2 + 4.7, qy * F2 + 1.3, qz * F2 + 8.9));
    const h2 = smoothstep(0.0, 0.13, a2);

    // medial wall stays smooth
    const wm = smoothstep(GAP + 0.03, GAP + 0.085, L);

    // major sulci
    const ys = sylvianY(Z);
    const latWin = smoothstep(0.15, 0.27, L) * smoothstep(-0.34, -0.22, Z) * smoothstep(0.31, 0.19, Z);
    const gs = gauss(Y - ys, 0.02) * latWin;
    const gsBand = gauss(Y - ys, 0.05) * latWin; // broader dimple around it

    const zc = centralZ(L, Y);
    const cWin = smoothstep(0.035, 0.08, L) * smoothstep(0.02, 0.1, Y);
    const gc = gauss(Z - zc, 0.0125) * cWin;
    const gpre = gauss(Z - (zc + 0.105), 0.011) * cWin * 0.55 * smoothstep(0.0, 1, 0.5 + noise3(L * 12, Y * 12, 4));
    const gpost = gauss(Z - (zc - 0.105), 0.011) * cWin * 0.55 * smoothstep(0.0, 1, 0.5 + noise3(L * 12, Y * 12, 9));
    // parieto-occipital sulcus
    const gpo =
      gauss(Z + 0.26 + 0.1 * clamp(L / 0.4, 0, 1) * 0.0, 0.012) *
      smoothstep(0.05, 0.14, Y) *
      smoothstep(0.03, 0.09, L) *
      smoothstep(0.3, 0.2, L);

    let disp = 0;
    disp -= 0.03 * (1 - h1) * wm;
    disp -= 0.0075 * (1 - h2) * (0.2 + 0.8 * h1) * wm;
    disp += 0.011 * pillow * wm; // plump, rounded crowns
    disp -= 0.075 * gs + 0.022 * gsBand;
    disp -= 0.036 * gc + 0.02 * (gpre + gpost);
    disp -= 0.022 * gpo * wm;
    // gentle broad undulation
    disp += 0.004 * noise3(L * 4 + 2, Y * 4, Z * 4 + so) * wm;

    const nx = nrm.getX(i);
    const ny = nrm.getY(i);
    const nz = nrm.getZ(i);
    pos.setXYZ(i, L + nx * disp, Y + ny * disp, Z + nz * disp);

    // lobe weights
    const above = smoothstep(ys - 0.03, ys + 0.045, Y);
    const wTemp = (1 - above) * smoothstep(0.3, 0.2, Z) * smoothstep(-0.38, -0.26, Z);
    const rest = 1 - wTemp;
    const wOcc = rest * smoothstep(-0.17, -0.3, Z);
    const rest2 = rest - wOcc;
    const wFront = rest2 * smoothstep(zc - 0.02, zc + 0.05, Z);
    const wPar = rest2 - wFront;
    const o = i * REGION_COUNT;
    weights[o + R_FRONTAL] = wFront;
    weights[o + R_PARIETAL] = wPar;
    weights[o + R_TEMPORAL] = wTemp;
    weights[o + R_OCCIPITAL] = wOcc;

    // colour: lighter on crowns, darker in grooves (baked occlusion)
    const crown = Math.pow(h1, 0.75) * (0.72 + 0.28 * h2);
    const tone = 0.5 + 0.5 * noise3(L * 5 + 7, Y * 5, Z * 5);
    mixInto(cTmp, cLight, cLight2, tone);
    const deep = clamp(crown - 0.02 * gs * 0 - 0.5 * gs - 0.4 * gc, 0, 1);
    mixInto(cTmp2, cDark, cTmp, Math.pow(deep, 0.9));
    // medial wall slightly paler
    const med = 1 - wm;
    cTmp2.r += (cLight2.r - cTmp2.r) * med * 0.5;
    cTmp2.g += (cLight2.g - cTmp2.g) * med * 0.5;
    cTmp2.b += (cLight2.b - cTmp2.b) * med * 0.5;
    baseColors[i * 3] = cTmp2.r;
    baseColors[i * 3 + 1] = cTmp2.g;
    baseColors[i * 3 + 2] = cTmp2.b;
  }

  geo.computeVertexNormals();
  geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(baseColors), 3));
  return { geometry: geo, weights, baseColors };
}

/* ------------------------------------------------------------------ */
/*  Cerebellum                                                         */
/* ------------------------------------------------------------------ */
export const CEREBELLUM_CENTER = new THREE.Vector3(0, -0.185, -0.275);

export function buildCerebellum(detail = 64): PartGeometry {
  const geo = getTemplate(detail);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const n = pos.count;
  const AX = 0.3;
  const BY = 0.125;
  const CZ = 0.165;
  const E = 0.82;

  for (let i = 0; i < n; i++) {
    const dx = pos.getX(i);
    const dy = pos.getY(i);
    const dz = pos.getZ(i);
    const cosEta = Math.sqrt(Math.max(0, 1 - dy * dy));
    const cw = cosEta > 1e-5 ? dx / cosEta : 0;
    const sw = cosEta > 1e-5 ? dz / cosEta : 0;
    const ce = Math.pow(cosEta, E);
    let X = AX * ce * spow(cw, E);
    let Z = CZ * ce * spow(sw, E);
    let Y = BY * spow(dy, E);
    if (Y > 0) Y *= 0.78;
    // lateral lobes slightly lower & fuller
    Y -= 0.02 * smoothstep(0.4, 1, Math.abs(X) / AX);
    // anterior notch for brainstem, posterior cerebellar notch
    const zn = Z / CZ;
    Z -= 0.075 * gauss(X, 0.075) * smoothstep(0.0, 0.9, zn);
    Z += 0.05 * gauss(X, 0.03) * smoothstep(0.0, 1, -zn);
    pos.setXYZ(i, X, Y, Z);
  }
  geo.computeVertexNormals();
  const nrm = geo.attributes.normal as THREE.BufferAttribute;

  const baseColors = new Float32Array(n * 3);
  const weights = new Float32Array(n * REGION_COUNT);
  const cLight = col("#7d2032");
  const cDark = col("#300b16");
  const tmp = col("#000");

  for (let i = 0; i < n; i++) {
    const X = pos.getX(i);
    const Y = pos.getY(i);
    const Z = pos.getZ(i);
    // folia: concentric, gently curved horizontal laminae
    const bend = Y + 0.55 * X * X + 0.1 * Z;
    const phase = bend * 300 + 3.2 * noise3(X * 6, Y * 6 + 1, Z * 6);
    const s = 0.5 + 0.5 * Math.sin(phase);
    const groove = Math.pow(1 - s, 1.6);
    const amp = 0.55 + 0.45 * (0.5 + 0.5 * noise3(X * 9 + 3, Y * 9, Z * 9));
    // a few deeper primary fissures
    const prim = Math.abs(Math.sin(bend * 38 + 1.7 * noise3(X * 3, Y * 3, Z * 3 + 5)));
    const deepFissure = 1 - smoothstep(0, 0.07, prim);
    const vermis = gauss(X, 0.016) * smoothstep(-0.1, 0.2, -Z + 0.05);
    const disp = -0.0034 * groove * amp - 0.008 * deepFissure - 0.016 * vermis + 0.007 * noise3(X * 11, Y * 11, Z * 11 + 4);
    pos.setXYZ(i, X + nrm.getX(i) * disp, Y + nrm.getY(i) * disp, Z + nrm.getZ(i) * disp);

    mixInto(tmp, cDark, cLight, clamp(0.25 + 0.75 * s - 0.55 * deepFissure, 0, 1));
    baseColors[i * 3] = tmp.r;
    baseColors[i * 3 + 1] = tmp.g;
    baseColors[i * 3 + 2] = tmp.b;
    weights[i * REGION_COUNT + R_CEREBELLUM] = 1;
  }
  geo.computeVertexNormals();
  geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(baseColors), 3));
  return { geometry: geo, weights, baseColors };
}

/* ------------------------------------------------------------------ */
/*  Brain stem (midbrain – pons – medulla)                             */
/* ------------------------------------------------------------------ */
export function buildStem(): PartGeometry {
  let geo: THREE.BufferGeometry = new THREE.CylinderGeometry(1, 1, 1, 56, 170, false);
  geo.deleteAttribute("normal");
  geo.deleteAttribute("uv");
  geo = mergeVertices(geo, 1e-5);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const n = pos.count;
  const baseColors = new Float32Array(n * 3);
  const weights = new Float32Array(n * REGION_COUNT);
  const cLight = col("#8f2840");
  const cDark = col("#46101f");
  const tmp = col("#000");

  for (let i = 0; i < n; i++) {
    const x = pos.getX(i);
    const yy = pos.getY(i);
    const z = pos.getZ(i);
    const t = 0.5 - yy; // 0 top -> 1 bottom
    const pons = gauss(t - 0.3, 0.1);
    const midbrain = gauss(t - 0.04, 0.09);
    const r = 0.052 + 0.018 * midbrain - 0.012 * smoothstep(0.55, 1, t) + 0.022 * pons;

    let rz = r * (1 + 0.55 * pons * (z > 0 ? 1 : 0.15));
    const rx = r * (1 + 0.35 * pons);
    // cerebral peduncles splay slightly on top
    const cx = 0;
    const cy = -0.025 - 0.4 * t;
    const cz = 0.005 - 0.13 * t * t - 0.03 * t;

    let px = cx + x * rx;
    let pz = cz + z * rz;

    // ventral median groove & pyramids
    const front = z > 0 ? 1 : 0;
    pz -= 0.006 * gauss(x * r, 0.01) * front * smoothstep(0.2, 0.45, t);
    // transverse pontine fibres
    pz += 0.0028 * Math.sin(t * 230 + 4 * noise3(x * 3, t * 8, z * 3)) * pons * front;
    px += 0.0;
    rz = 0;

    pos.setXYZ(i, px, cy, pz);
    mixInto(tmp, cDark, cLight, 0.55 + 0.45 * Math.sin(t * 230) * pons * front + 0.1 * noise3(x * 4, t * 10, z * 4));
    baseColors[i * 3] = tmp.r;
    baseColors[i * 3 + 1] = tmp.g;
    baseColors[i * 3 + 2] = tmp.b;
    weights[i * REGION_COUNT + R_STEM] = 1;
  }
  geo.computeVertexNormals();
  geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(baseColors), 3));
  return { geometry: geo, weights, baseColors };
}

/* ------------------------------------------------------------------ */
/*  Small ventral details: optic chiasm, olfactory tracts, pituitary   */
/* ------------------------------------------------------------------ */
export function buildDetails(): PartGeometry {
  const geos: THREE.BufferGeometry[] = [];
  const tube = (pts: [number, number, number][], r: number, seg = 40) => {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    const g = new THREE.TubeGeometry(curve, seg, r, 16, false);
    g.deleteAttribute("uv");
    geos.push(g);
  };
  // optic nerves crossing at chiasm, tracts running backwards
  tube([[0.075, -0.158, 0.285], [0.035, -0.172, 0.235], [0.0, -0.175, 0.2], [-0.035, -0.172, 0.17], [-0.12, -0.17, 0.1]], 0.0085);
  tube([[-0.075, -0.158, 0.285], [-0.035, -0.172, 0.235], [0.0, -0.175, 0.2], [0.035, -0.172, 0.17], [0.12, -0.17, 0.1]], 0.0085);
  // olfactory tracts
  tube([[0.06, -0.1, 0.36], [0.058, -0.108, 0.4], [0.056, -0.115, 0.44]], 0.0075, 16);
  tube([[-0.06, -0.1, 0.36], [-0.058, -0.108, 0.4], [-0.056, -0.115, 0.44]], 0.0075, 16);
  // pituitary stalk
  tube([[0, -0.176, 0.19], [0, -0.215, 0.185], [0, -0.235, 0.18]], 0.006, 10);
  // mammillary bodies
  for (const s of [-1, 1]) {
    const sp = new THREE.SphereGeometry(0.012, 20, 14);
    sp.translate(s * 0.014, -0.165, 0.09);
    sp.deleteAttribute("uv");
    geos.push(sp);
  }
  const merged = mergeGeometries2(geos);
  const n = merged.attributes.position.count;
  const baseColors = new Float32Array(n * 3);
  const c = col("#b5334b");
  for (let i = 0; i < n; i++) {
    baseColors[i * 3] = c.r;
    baseColors[i * 3 + 1] = c.g;
    baseColors[i * 3 + 2] = c.b;
  }
  merged.setAttribute("color", new THREE.BufferAttribute(new Float32Array(baseColors), 3));
  const weights = new Float32Array(n * REGION_COUNT);
  for (let i = 0; i < n; i++) weights[i * REGION_COUNT + R_FRONTAL] = 0.0;
  return { geometry: merged, weights, baseColors };
}

function mergeGeometries2(list: THREE.BufferGeometry[]) {
  let total = 0;
  let idx = 0;
  for (const g of list) {
    total += g.attributes.position.count;
    idx += g.index ? g.index.count : g.attributes.position.count;
  }
  const p = new Float32Array(total * 3);
  const nn = new Float32Array(total * 3);
  const ind = new Uint32Array(idx);
  let vo = 0;
  let io = 0;
  for (const g of list) {
    const gp = g.attributes.position.array as Float32Array;
    const gn = g.attributes.normal.array as Float32Array;
    p.set(gp, vo * 3);
    nn.set(gn, vo * 3);
    const gi = g.index!.array;
    for (let k = 0; k < gi.length; k++) ind[io + k] = gi[k] + vo;
    vo += g.attributes.position.count;
    io += gi.length;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(p, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(nn, 3));
  out.setIndex(new THREE.BufferAttribute(ind, 1));
  return out;
}
