// Sul pianeta: minerali da raccogliere, strutture costruite e astronave parcheggiata.
import * as THREE from 'three';
import { sprite } from './visuals.js';
import { BUILDINGS } from './progress.js';
import { random } from './data.js';

const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.4, ...extra });

function mesh(group, geo, mat, x, y, z) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  group.add(m);
  return m;
}

function structure(type) {
  const g = new THREE.Group();
  const white = std(0xd9dee8), dark = std(0x2b3346), lit = std(0xffe2a0, { emissive: 0xffc860, emissiveIntensity: 1.2 });
  const glows = [];
  const glow = (color, x, y, z, s) => {
    const l = sprite(color, 0.9);
    l.position.set(x, y, z);
    l.scale.setScalar(s);
    g.add(l);
    glows.push(l);
  };
  if (type === 'rifugio') {
    mesh(g, new THREE.SphereGeometry(2.6, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), white, 0, 0, 0);
    mesh(g, new THREE.TorusGeometry(2.6, 0.18, 8, 48), dark, 0, 0.1, 0).rotation.x = Math.PI / 2;
    mesh(g, new THREE.BoxGeometry(1.2, 1.5, 1.2), dark, 0, 0.7, 2.3);
    for (const a of [-0.9, 0.9, 2.4, -2.4]) mesh(g, new THREE.SphereGeometry(0.32, 16, 8), lit, Math.sin(a) * 2.25, 1.2, Math.cos(a) * 2.25);
    glow(0xffc860, 0, 1.6, 3.1, 2.5);
  } else if (type === 'lampione') {
    mesh(g, new THREE.CylinderGeometry(0.07, 0.12, 3.6, 8), dark, 0, 1.8, 0);
    mesh(g, new THREE.SphereGeometry(0.28, 16, 8), lit, 0, 3.7, 0);
    glow(0xffd880, 0, 3.7, 0, 5);
    const light = new THREE.PointLight(0xffd090, 30, 30, 1.6);
    light.position.set(0, 3.5, 0);
    g.add(light);
  } else if (type === 'antenna') {
    mesh(g, new THREE.CylinderGeometry(0.1, 0.25, 6, 6), white, 0, 3, 0);
    const dish = mesh(g, new THREE.SphereGeometry(1.4, 24, 12, 0, Math.PI * 2, 0, 1), std(0xd9dee8, { side: THREE.DoubleSide }), 0, 7, 0);
    dish.rotation.x = 2.4;
    mesh(g, new THREE.SphereGeometry(0.12, 8, 8), std(0xff4040, { emissive: 0xff2020, emissiveIntensity: 2 }), 0, 7.4, 0);
    glow(0xff5050, 0, 7.4, 0, 1.6);
  } else {
    const glass = std(0x9fe8ff, { transparent: true, opacity: 0.3, side: THREE.DoubleSide, roughness: 0.05 });
    const roof = mesh(g, new THREE.CylinderGeometry(1.8, 1.8, 4.5, 24, 1, true, 0, Math.PI), glass, 0, 0.2, 0);
    roof.rotation.z = Math.PI / 2;
    mesh(g, new THREE.BoxGeometry(4.6, 0.4, 3.7), dark, 0, 0.2, 0);
    const r = random(12);
    for (let i = 0; i < 24; i++) mesh(g, new THREE.ConeGeometry(0.2, 0.5 + r() * 0.8, 6), std(0x3fae55, { metalness: 0 }), (r() - 0.5) * 4, 0.7, (r() - 0.5) * 2.4);
    glow(0x60ffb0, 0, 1.2, 0, 4);
  }
  return { group: g, glows };
}

export class Outpost {
  constructor(surface, progress, sound) {
    Object.assign(this, { surface, progress, sound });
    const { planet, scene, pos } = surface;
    this.key = planet.name;
    const r = random(planet.params.seed + 99);
    const geo = new THREE.OctahedronGeometry(0.45);
    const mat = std(0x6ff4ff, { emissive: 0x20c8ff, emissiveIntensity: 1.6 });
    this.crystals = [];
    for (let i = 0; this.crystals.length < 40 && i < 400; i++) {
      const near = i < 12;
      const x = near ? pos.x + (r() - 0.5) * 70 : (r() - 0.5) * 500, z = near ? pos.z + (r() - 0.5) * 70 : (r() - 0.5) * 500;
      const y = surface.height(x, z);
      if (y < surface.sea + 0.3) continue;
      const c = new THREE.Mesh(geo, mat);
      c.position.set(x, y + 0.6, z);
      c.scale.y = 1.7;
      const halo = sprite(0x40d0ff, 0.5);
      halo.scale.setScalar(2.4);
      c.add(halo);
      scene.add(c);
      this.crystals.push(c);
    }
    this.glows = [];
    this.count = 0;
    for (const b of progress?.data.bases[this.key] || []) this.spawn(b);
  }

  spawn({ type, x, z, yaw }) {
    const s = structure(type);
    s.group.position.set(x, this.surface.height(x, z), z);
    s.group.rotation.y = yaw;
    this.surface.scene.add(s.group);
    this.glows.push(...s.glows);
    this.count++;
  }

  /** Costruisce davanti al giocatore. Restituisce un messaggio. */
  build(type) {
    const { pos, yaw, sea } = this.surface;
    const x = pos.x - Math.sin(yaw) * 8, z = pos.z - Math.cos(yaw) * 8;
    if (this.surface.height(x, z) < sea + 0.3) return 'Qui c’è acqua: spostati sulla terraferma.';
    const spec = BUILDINGS[type];
    if (!this.progress.spend(spec.cost)) return `Servono ${spec.cost} minerali: raccogli i cristalli azzurri.`;
    const item = { type, x: +x.toFixed(1), z: +z.toFixed(1), yaw: +yaw.toFixed(2) };
    (this.progress.data.bases[this.key] ||= []).push(item);
    this.progress.save();
    this.spawn(item);
    this.sound?.build();
    return `${spec.name}: costruzione completata.`;
  }

  update(dt, time, day) {
    const p = this.surface.pos;
    for (let i = this.crystals.length - 1; i >= 0; i--) {
      const c = this.crystals[i];
      c.rotation.y += dt * 1.5;
      if (Math.hypot(c.position.x - p.x, c.position.z - p.z) < 2.4 && Math.abs(c.position.y - p.y) < 4) {
        this.surface.scene.remove(c);
        this.crystals.splice(i, 1);
        this.progress?.addMinerals(3);
        this.sound?.pickup();
        this.surface.counter();
      }
    }
    for (const g of this.glows) g.material.opacity = 0.2 + 0.75 * (1 - day);
  }
}
