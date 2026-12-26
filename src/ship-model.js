// Il modello 3D dell'astronave.
import * as THREE from 'three';
import { sprite } from './visuals.js';

export function makeShip() {
  const ship = new THREE.Group();
  const hull = new THREE.MeshStandardMaterial({ color: 0xaab4c4, metalness: 0.65, roughness: 0.48 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2b3140, metalness: 0.8, roughness: 0.4 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x0b1830, metalness: 1, roughness: 0.08, emissive: 0x123a66, emissiveIntensity: 0.5 });
  const add = (geo, mat, x, y, z, sx = 1, sy = 1, sz = 1) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    ship.add(m);
    return m;
  };
  // il muso punta verso -z
  const profile = [[0, -1.6], [0.16, -1.25], [0.34, -0.5], [0.4, 0.3], [0.34, 0.95], [0.22, 1.1], [0, 1.1]].map(([r, y]) => new THREE.Vector2(r, y));
  add(new THREE.LatheGeometry(profile, 32), hull, 0, 0, 0).rotation.x = Math.PI / 2;
  add(new THREE.SphereGeometry(0.24, 32, 16), glass, 0, 0.24, -0.55, 0.9, 0.62, 2);
  const wing = new THREE.Shape([[0, -0.45], [1.45, 0.45], [1.45, 0.75], [0, 0.75]].map(([x, y]) => new THREE.Vector2(x, y)));
  const wingGeo = new THREE.ExtrudeGeometry(wing, { depth: 0.05, bevelThickness: 0.02, bevelSize: 0.02 });
  for (const side of [-1, 1]) {
    const w = add(wingGeo, hull, side * 0.25, -0.05, 0.1, side, 1, 1);
    w.rotation.x = Math.PI / 2;
    add(new THREE.CylinderGeometry(0.15, 0.18, 0.9, 24), dark, side * 0.55, -0.02, 0.75).rotation.x = Math.PI / 2;
    add(new THREE.BoxGeometry(0.04, 0.42, 0.5), dark, side * 1.62, 0.12, 0.7).rotation.z = -side * 0.25;
    add(new THREE.SphereGeometry(0.035, 8, 8), new THREE.MeshBasicMaterial({ color: side < 0 ? 0xff3030 : 0x30ff60 }), side * 1.68, 0.34, 0.85);
  }
  const flames = [-0.55, 0.55].map((x) => {
    const f = sprite(0x66b8ff);
    f.position.set(x, -0.02, 1.27);
    ship.add(f);
    return f;
  });
  return { ship, flames };
}
