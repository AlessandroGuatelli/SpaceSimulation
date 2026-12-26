// Modelli 3D di piante e animali, costruiti a partire dalla loro descrizione.
// Unità: l'altezza (piante) o la lunghezza (animali) è circa 1.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { random } from './data.js';

// Colora una geometria, la posiziona e la prepara per l'unione.
function part(geo, color, { p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], jitter = 0, rnd } = {}) {
  let g = geo;
  g.deleteAttribute('uv');
  if (jitter) { g.deleteAttribute('normal'); g = mergeVertices(g); } // ombreggiatura morbida
  let pos = g.attributes.position;
  if (jitter) {
    for (let i = 0; i < pos.count; i++) {
      // stessa spinta per i vertici coincidenti, così la forma non si apre
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const k = 1 + Math.sin(x * 12.9 + y * 78.2 + z * 37.7) * jitter;
      pos.setXYZ(i, x * k, y * k, z * k);
    }
    g.computeVertexNormals();
  }
  if (g.index) { g = g.toNonIndexed(); pos = g.attributes.position; }
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...s)));
  const c = new THREE.Color(color), col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const k = 1 + (rnd ? (rnd() - 0.5) * 0.18 : 0);
    col.set([c.r * k, c.g * k, c.b * k], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

// Tronco o ramo tra due punti.
function limb(a, b, r0, r1, color, rnd) {
  const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A);
  const g = new THREE.CylinderGeometry(r1, r0, d.length(), 7, 1);
  g.translate(0, d.length() / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  return part(g, color, { p: a, rnd });
}

const leafBall = (r) => new THREE.IcosahedronGeometry(r, 1);

// Tante piccole foglie attorno a un centro: chiome più naturali.
function foliage(parts, [x, y, z], radius, n, color, rnd) {
  for (let i = 0; i < n; i++) {
    const u = rnd() * 2 - 1, t = rnd() * 6.283, s = Math.sqrt(1 - u * u), d = radius * (0.75 + rnd() * 0.45);
    const tone = new THREE.Color(color).multiplyScalar(0.8 + rnd() * 0.55);
    parts.push(part(new THREE.CircleGeometry(radius * (0.18 + rnd() * 0.14), 5), tone, { p: [x + s * Math.cos(t) * d, y + u * d * 0.75, z + s * Math.sin(t) * d], r: [rnd() * 3 - 1.5, rnd() * 6, rnd() * 3], s: [1, 0.6, 1] }));
  }
}
const leaf = () => new THREE.ConeGeometry(0.5, 1, 4);

/** Geometria unica (con colori) di una pianta alta circa 1. */
export function plantGeometry(s) {
  const rnd = random(s.shape + 1), parts = [], c = s.color, bark = '#5a3f2c';
  if (s.form === 'albero' || s.form === 'conifera') {
    if (s.form === 'conifera') {
      parts.push(limb([0, 0, 0], [0, 0.35, 0], 0.05, 0.035, bark, rnd));
      for (let i = 0; i < 5; i++) parts.push(part(new THREE.ConeGeometry(0.26 - i * 0.04, 0.28, 9), c, { p: [0, 0.3 + i * 0.15, 0], jitter: 0.12, rnd }));
    } else {
      parts.push(limb([0, 0, 0], [0.02, 0.55, 0], 0.055, 0.03, bark, rnd));
      for (let i = 0; i < 6; i++) {
        const a = i * 2.4 + rnd(), y = 0.4 + rnd() * 0.3, d = 0.12 + rnd() * 0.18;
        const end = [Math.cos(a) * d, y + 0.18, Math.sin(a) * d];
        parts.push(limb([0, y, 0], end, 0.022, 0.008, bark, rnd));
        const crown = 0.13 + rnd() * 0.07;
        parts.push(part(leafBall(crown * 0.6), new THREE.Color(c).multiplyScalar(0.75), { p: end, s: [1, 0.75, 1], jitter: 0.3, rnd }));
        foliage(parts, end, crown, 46, c, rnd);
      }
      parts.push(part(leafBall(0.11), new THREE.Color(c).multiplyScalar(0.75), { p: [0, 0.82, 0], jitter: 0.3, rnd }));
      foliage(parts, [0, 0.82, 0], 0.18, 70, c, rnd);
    }
  } else if (s.form === 'fungo') {
    parts.push(limb([0, 0, 0], [0.03, 0.68, 0], 0.09, 0.06, '#d9ccb4', rnd));
    parts.push(part(new THREE.SphereGeometry(0.42, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), c, { p: [0.03, 0.66, 0], s: [1, 0.65, 1], rnd }));
    parts.push(part(new THREE.CircleGeometry(0.42, 18), '#e8dcc4', { p: [0.03, 0.66, 0], r: [Math.PI / 2, 0, 0], rnd }));
    for (let i = 0; i < 9; i++) {
      const a = rnd() * 6.28, d = rnd() * 0.3;
      parts.push(part(new THREE.SphereGeometry(0.025 + rnd() * 0.02, 6, 4), '#f6efdc', { p: [0.03 + Math.cos(a) * d, 0.66 + Math.sqrt(0.176 - d * d) * 0.65, Math.sin(a) * d], s: [1, 0.4, 1] }));
    }
  } else if (s.form === 'succulenta') {
    for (const [x, z, h] of [[0, 0, 0.9], [-0.22, 0.05, 0.5], [0.24, -0.04, 0.62]]) {
      parts.push(part(new THREE.CapsuleGeometry(0.09, h - 0.18, 4, 10), c, { p: [x, h / 2, z], jitter: 0.04, rnd }));
      parts.push(part(new THREE.SphereGeometry(0.035, 6, 5), '#ffd860', { p: [x, h + 0.02, z] }));
    }
  } else if (s.form === 'cuscino') {
    for (let i = 0; i < 16; i++) parts.push(part(leafBall(0.2 + rnd() * 0.15), c, { p: [(rnd() - 0.5) * 1.2, 0.12 + rnd() * 0.15, (rnd() - 0.5) * 1.2], s: [1, 0.7, 1], jitter: 0.18, rnd }));
    for (let i = 0; i < 18; i++) parts.push(part(new THREE.SphereGeometry(0.035, 5, 4), '#f2d4ea', { p: [(rnd() - 0.5) * 1.2, 0.38 + rnd() * 0.08, (rnd() - 0.5) * 1.2] }));
  } else { // erba e alghe
    const algae = s.form === 'alga', n = algae ? 7 : 26;
    for (let i = 0; i < n; i++) {
      const x = (rnd() - 0.5) * 0.7, z = (rnd() - 0.5) * 0.7, h = 0.4 + rnd() * 0.6, bx = (rnd() - 0.5) * 0.35, bz = (rnd() - 0.5) * 0.35;
      parts.push(limb([x, 0, z], [x + bx * 0.3, h * 0.6, z + bz * 0.3], algae ? 0.02 : 0.016, 0.012, c, rnd));
      parts.push(limb([x + bx * 0.3, h * 0.6, z + bz * 0.3], [x + bx, h, z + bz], 0.012, 0.001, c, rnd));
      if (algae) for (let k = 1; k < 4; k++) parts.push(part(leaf(), c, { p: [x + bx * k / 4, (h * k) / 4, z + bz * k / 4], r: [1.2, k * 2, 0], s: [0.09, 0.18, 0.02], rnd }));
    }
  }
  const merged = mergeGeometries(parts);
  parts.forEach((g) => g.dispose());
  return merged;
}

export const plantMaterial = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });

/** Animale lungo circa 1, muso verso +z, piedi a y=0. `animate(t, speed)` lo muove. */
export function makeAnimal(a) {
  const rnd = random(a.shape + 3);
  const base = new THREE.Color(a.color);
  const belly = base.clone().lerp(new THREE.Color('#f4ead8'), 0.45), dark = base.clone().multiplyScalar(0.5);
  const fur = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 });
  const group = new THREE.Group(), body = new THREE.Group();
  group.add(body);
  // manto: strisce o macchie, diverse per ogni specie
  const coat = a.shape % 3;
  const paint = (geo) => {
    if (!coat) return geo;
    const pos = geo.attributes.position, col = geo.attributes.color;
    for (let i = 0; i < pos.count; i++) {
      if (Math.abs(col.getX(i) - base.r) + Math.abs(col.getY(i) - base.g) + Math.abs(col.getZ(i) - base.b) > 0.15) continue;
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const mark = coat === 1 ? Math.sin(z * 42 + y * 8) > 0.55 : Math.sin(x * 38) * Math.sin(y * 33) * Math.sin(z * 29) > 0.22;
      if (mark) col.setXYZ(i, col.getX(i) * 0.5, col.getY(i) * 0.5, col.getZ(i) * 0.5);
    }
    return geo;
  };
  const mesh = (parts, parent = body, mat = fur) => {
    const m = new THREE.Mesh(paint(mergeGeometries(parts)), mat);
    parts.forEach((g) => g.dispose());
    m.castShadow = true;
    parent.add(m);
    return m;
  };
  const ball = () => new THREE.SphereGeometry(1, 32, 24);
  const oval = (color, p, s, r) => part(ball(), color, { p, s, r, rnd });
  const eyes = (x, y, z, k) => [-1, 1].flatMap((side) => [
    oval('#fdfdf8', [side * x, y, z], [k, k, k]),
    oval('#101010', [side * (x + k * 0.45), y, z + k * 0.55], [k * 0.6, k * 0.6, k * 0.6]),
    oval('#ffffff', [side * (x + k * 0.7), y + k * 0.3, z + k * 0.95], [k * 0.14, k * 0.14, k * 0.14]),
  ]);
  const movers = [];
  let animate;

  if (a.medium === 'mare') {
    const fat = 0.13 + rnd() * 0.08;
    mesh([oval(base, [0, 0, 0], [fat * 0.8, fat, 0.4]), oval(belly, [0, -fat * 0.3, 0.02], [fat * 0.7, fat * 0.75, 0.36]),
      part(new THREE.ConeGeometry(1, 1, 4), dark, { p: [0, fat + 0.06, -0.02], r: [-0.5, 0, 0], s: [0.012, 0.16, 0.09] }), ...eyes(fat * 0.66, fat * 0.2, 0.27, 0.028)]);
    const tail = new THREE.Group();
    tail.position.z = -0.34;
    body.add(tail);
    mesh([part(new THREE.ConeGeometry(1, 1, 10), base, { p: [0, 0, -0.1], r: [-Math.PI / 2, 0, 0], s: [fat * 0.5, 0.24, fat * 0.55], rnd }),
      part(new THREE.ConeGeometry(1, 1, 4), dark, { p: [0, 0, -0.24], r: [Math.PI / 2, 0, 0], s: [0.014, 0.16, 0.17] })], tail);
    for (const side of [-1, 1]) mesh([part(new THREE.ConeGeometry(1, 1, 4), dark, { p: [side * (fat + 0.05), -fat * 0.45, 0.08], r: [0, 0, side * -2], s: [0.012, 0.18, 0.08] })]);
    animate = (t) => { tail.rotation.y = Math.sin(t * 5) * 0.45; body.rotation.y = Math.sin(t * 5 + 1.5) * 0.06; };
  } else if (a.medium === 'aria') {
    mesh([oval(base, [0, 0, 0], [0.11, 0.11, 0.24]), oval(belly, [0, -0.03, 0.02], [0.095, 0.09, 0.2]), oval(base, [0, 0.07, 0.24], [0.085, 0.085, 0.09]),
      part(new THREE.ConeGeometry(1, 1, 8), '#e8a33a', { p: [0, 0.055, 0.36], r: [Math.PI / 2, 0, 0], s: [0.035, 0.11, 0.035] }),
      part(new THREE.ConeGeometry(1, 1, 4), dark, { p: [0, 0.02, -0.3], r: [-Math.PI / 2, 0, 0], s: [0.1, 0.22, 0.012] }), ...eyes(0.062, 0.09, 0.28, 0.022)]);
    for (const side of [-1, 1]) {
      const wing = new THREE.Group();
      wing.position.set(side * 0.07, 0.04, 0);
      body.add(wing);
      mesh([oval(base, [side * 0.24, 0, 0], [0.26, 0.012, 0.11]), oval(dark, [side * 0.45, 0, -0.03], [0.17, 0.008, 0.07])], wing);
      movers.push([wing, side]);
    }
    animate = (t) => { for (const [w, side] of movers) w.rotation.z = side * Math.sin(t * 9) * 0.7; body.position.y = Math.sin(t * 9 + 2) * 0.03; };
  } else if (a.role === 'decompositore') {
    const segs = [];
    for (let i = 0; i < 7; i++) {
      const g = new THREE.Group();
      g.position.set(0, 0.11, 0.36 - i * 0.12);
      body.add(g);
      const s = 0.1 - i * 0.007;
      mesh([oval(i % 2 ? dark : base, [0, 0, 0], [s, s * 0.85, s]), ...(i === 0 ? eyes(0.05, 0.04, 0.07, 0.022) : []),
        ...[-1, 1].map((side) => limb([side * s * 0.7, -0.02, 0], [side * s * 1.4, -0.11, 0], 0.012, 0.006, dark))], g);
      segs.push(g);
    }
    animate = (t) => segs.forEach((g, i) => { g.position.x = Math.sin(t * 4 - i * 0.8) * 0.035; });
  } else {
    const n = a.legs / 2, legH = a.legs === 2 ? 0.42 : a.legs > 4 ? 0.2 : 0.32, fat = 0.14 + rnd() * 0.07;
    const hunter = a.role === 'predatore', y = legH + fat * 0.6;
    const head = [0, y + (hunter ? 0.1 : 0.22), 0.45];
    mesh([
      oval(base, [0, y, 0], [fat, fat * 0.95, 0.33]), oval(belly, [0, y - fat * 0.3, 0.02], [fat * 0.85, fat * 0.7, 0.28]),
      limb([0, y, 0.22], head, 0.09, 0.06, `#${base.getHexString()}`),
      oval(base, head, [0.1, 0.095, 0.11]), oval(belly, [0, head[1] - 0.03, head[2] + 0.1], [0.06, 0.05, 0.08]), oval('#181412', [0, head[1] - 0.015, head[2] + 0.175], [0.022, 0.018, 0.016]),
      ...eyes(0.066, head[1] + 0.03, head[2] + 0.055, 0.023),
      ...[-1, 1].flatMap((side) => [
        part(new THREE.ConeGeometry(1, 1, 8), dark, { p: [side * 0.07, head[1] + 0.12, head[2] - 0.03], r: [-0.2, 0, -side * 0.45], s: [0.035, 0.13, 0.018] }),
        ...(hunter ? [part(new THREE.ConeGeometry(1, 1, 5), '#f5f1e4', { p: [side * 0.028, head[1] - 0.075, head[2] + 0.14], r: [Math.PI, 0, 0], s: [0.011, 0.045, 0.011] })]
          : [limb([side * 0.03, head[1] + 0.08, head[2]], [side * 0.09, head[1] + 0.25, head[2] - 0.09], 0.016, 0.004, '#d8cbb0')]),
      ]),
    ]);
    const tail = new THREE.Group();
    tail.position.set(0, y + 0.03, -0.3);
    body.add(tail);
    mesh([limb([0, 0, 0], [0, hunter ? 0.04 : -0.08, -0.3], 0.045, 0.01, `#${base.getHexString()}`), ...(hunter ? [] : [oval(belly, [0, -0.09, -0.3], [0.035, 0.05, 0.05])])], tail);
    for (let i = 0; i < n; i++) {
      const z = n === 1 ? 0 : 0.21 - (0.43 * i) / (n - 1);
      for (const side of [-1, 1]) {
        const hip = new THREE.Group();
        hip.position.set(side * fat * 0.72, y - fat * 0.25, z);
        body.add(hip);
        const h = hip.position.y;
        mesh([limb([0, 0, 0], [side * 0.02, -h * 0.55, -0.04], 0.052, 0.028, `#${base.getHexString()}`),
          limb([side * 0.02, -h * 0.55, -0.04], [side * 0.02, -h + 0.02, 0.01], 0.028, 0.018, `#${dark.getHexString()}`),
          oval(dark, [side * 0.02, -h + 0.02, 0.035], [0.035, 0.022, 0.055])], hip);
        movers.push([hip, i * Math.PI + (side > 0 ? Math.PI : 0)]);
      }
    }
    animate = (t, speed) => {
      const k = Math.min(1, speed * 3);
      for (const [hip, phase] of movers) hip.rotation.x = Math.sin(t * 7 + phase) * 0.45 * k;
      tail.rotation.y = Math.sin(t * 3) * 0.3;
    };
  }
  return { group, animate };
}

// Per le miniature nelle schede: un piccolo studio fotografico.
let studio = null;
export function portrait(item, isPlant) {
  if (!studio) {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setSize(192, 144);
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x4a3a2a, 2));
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(2, 3, 2);
    scene.add(sun);
    studio = { renderer, scene, camera: new THREE.PerspectiveCamera(30, 4 / 3, 0.1, 20) };
  }
  const { renderer, scene, camera } = studio;
  const obj = isPlant ? new THREE.Mesh(plantGeometry(item), plantMaterial()) : makeAnimal(item).group;
  obj.rotation.y = isPlant ? 0.4 : 1.0;
  scene.add(obj);
  const box = new THREE.Box3().setFromObject(obj), c = box.getCenter(new THREE.Vector3());
  const r = box.getSize(new THREE.Vector3()).length() / 2;
  camera.position.set(c.x, c.y + r * 0.5, c.z + r * 3.1);
  camera.lookAt(c);
  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL();
  scene.remove(obj);
  obj.traverse((o) => o.geometry?.dispose());
  return url;
}
