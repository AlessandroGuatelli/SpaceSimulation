// Disegno 3D del razzo: rampa vicino al suolo, pianeta curvo in quota.
import * as THREE from 'three';
import { starfield, sprite, atmosphere, texture, mapFor, ART } from './visuals.js';
import { random } from './data.js';

const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.35, ...extra });
const WIDTH = { s: 0.55, m: 0.7, l: 0.85, xl: 1.05, xxl: 1.3 };
const HEIGHT = { s: 1.6, m: 2.4, l: 3.2, xl: 4.4, xxl: 6 };

export class RocketScene {
  constructor(renderer) {
    this.renderer = renderer;
    this.sunDir = new THREE.Vector3(0.6, 0.5, 0.62).normalize();
    this.far = new THREE.Scene();
    this.near = new THREE.Scene();
    this.farCam = new THREE.PerspectiveCamera(55, 1, 0.1, 2e4);
    this.cam = new THREE.PerspectiveCamera(40, 1, 0.1, 2000);
    this.stars = starfield(8000);
    this.far.add(this.stars);
    const sun = new THREE.DirectionalLight(0xfff4e6, 2.6);
    sun.position.copy(this.sunDir);
    this.far.add(sun, new THREE.AmbientLight(0x8899bb, 0.12));
    const sun2 = sun.clone();
    this.near.add(sun2, new THREE.HemisphereLight(0xbcd4ff, 0x554433, 0.9));
    this.planet = new THREE.Mesh(new THREE.SphereGeometry(1000, 256, 160), new THREE.MeshStandardMaterial({ roughness: 1 }));
    this.halo = atmosphere(0x4d9bff, 1.2, this.sunDir);
    this.halo.scale.setScalar(1000 * 0.95);
    this.far.add(this.planet, this.halo);
    this.ground = this.makeGround();
    this.near.add(this.ground);
    this.rocket = new THREE.Group();
    this.near.add(this.rocket);
  }

  makeGround() {
    const g = new THREE.Group();
    const floor = new THREE.Mesh(new THREE.CircleGeometry(600, 64), std(0x4f7a3a, { roughness: 1, metalness: 0 }));
    floor.rotation.x = -Math.PI / 2;
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.8, 0.5, 32), std(0x8a8f98));
    pad.position.y = -0.25;
    g.add(floor, pad);
    const tower = new THREE.Group();
    for (let i = 0; i < 12; i++) {
      const level = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 1.1), std(0xc0392b));
      level.position.y = i;
      tower.add(level);
    }
    for (const [x, z] of [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 12, 6), std(0xc0392b));
      post.position.set(x, 5.5, z);
      tower.add(post);
    }
    tower.position.set(-3.2, 0, -0.6);
    this.tower = tower;
    g.add(tower);
    const r = random(5);
    for (let i = 0; i < 160; i++) {
      const tree = new THREE.Mesh(new THREE.ConeGeometry(0.6 + r(), 2 + r() * 3, 7), std(0x2c5a30, { metalness: 0, roughness: 1 }));
      const a = r() * 6.28, d = 14 + r() * 90;
      tree.position.set(Math.cos(a) * d, 1, Math.sin(a) * d - 10);
      g.add(tree);
    }
    this.floor = floor;
    this.trees = g.children.slice(3);
    return g;
  }

  // Ricostruisce il razzo quando cambiano gli stadi.
  build(stages) {
    const sig = stages.map((s) => s.tank).join();
    if (sig === this.sig) return;
    this.sig = sig;
    this.rocket.traverse((o) => { o.geometry?.dispose(); });
    this.rocket.clear();
    const add = (geo, mat, y) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.y = y;
      this.rocket.add(m);
      return m;
    };
    const white = std(0xe9edf3), black = std(0x20242e), red = std(0xd8483a);
    let y = 0.5;
    stages.forEach((s, i) => {
      const w = WIDTH[s.tank], h = HEIGHT[s.tank];
      add(new THREE.CylinderGeometry(w * 0.35, w * 0.6, 0.5, 24, 1, true), std(0x555a66, { side: THREE.DoubleSide, metalness: 0.8 }), y - 0.25);
      add(new THREE.CylinderGeometry(w, w, h, 32), white, y + h / 2);
      add(new THREE.CylinderGeometry(w * 1.01, w * 1.01, 0.22, 32), black, y + h - 0.12);
      if (i === 0) {
        for (let k = 0; k < 4; k++) {
          const fin = add(new THREE.BoxGeometry(0.08, 1.3, 0.8), red, y + 0.6);
          const a = (k * Math.PI) / 2 + 0.78;
          fin.position.set(Math.sin(a) * (w + 0.3), y + 0.6, Math.cos(a) * (w + 0.3));
          fin.rotation.y = a;
        }
      }
      y += h + 0.5;
    });
    const top = WIDTH[stages.at(-1).tank];
    add(new THREE.ConeGeometry(top, top * 2.4, 32), red, y - 0.5 + top * 1.2);
    this.length = y - 0.5 + top * 2.4;
    this.flame = new THREE.Group();
    const cone = new THREE.Mesh(new THREE.ConeGeometry(WIDTH[stages[0].tank] * 0.55, 4, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xffb050, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
    cone.rotation.x = Math.PI;
    cone.position.y = -2;
    const glow = sprite(0xff9030);
    glow.scale.setScalar(5);
    this.flame.add(cone, glow);
    this.rocket.add(this.flame);
    this.chute = new THREE.Group();
    const dome = new THREE.Mesh(new THREE.SphereGeometry(3.2, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2.4), std(0xff8844, { side: THREE.DoubleSide }));
    dome.position.y = this.length + 3;
    const lines = [];
    for (let k = 0; k < 8; k++) lines.push(new THREE.Vector3(0, this.length, 0), new THREE.Vector3(Math.sin(k * 0.785) * 3.08, this.length + 3.8, Math.cos(k * 0.785) * 3.08));
    this.chute.add(dome, new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(lines), new THREE.LineBasicMaterial({ color: 0xffffff })));
    this.rocket.add(this.chute);
    this.heat = sprite(0xff6a10, 0);
    this.heat.position.y = this.length / 2;
    this.rocket.add(this.heat);
  }

  draw(f, inset = 0) {
    const moon = !f.w.atm, alt = Math.max(0, f.alt);
    this.build(f.stages);
    if (this.world !== moon) {
      this.world = moon;
      this.planet.material.map = moon ? mapFor('Luna') : texture(ART.earth);
      this.planet.material.needsUpdate = true;
      this.halo.visible = !moon;
      this.floor.material.color.set(moon ? 0x8d8d90 : 0x4f7a3a);
      for (const t of this.trees) t.visible = !moon;
      this.tower.visible = !moon;
    }
    const sky = moon ? 0 : Math.max(0, 1 - alt / 60e3);
    const w = innerWidth, h = innerHeight;
    for (const c of [this.cam, this.farCam]) {
      c.aspect = w / h;
      c.fov = c === this.cam ? (w < h ? 58 : 40) : (w < h ? 75 : 55);
      c.setViewOffset(w, h, 0, inset / 2, w, h);
      c.updateProjectionMatrix();
    }
    const dist = 26 + this.length;
    this.cam.position.set(0, this.length * 0.55 + 2, dist);
    this.cam.lookAt(0, this.length * 0.5, 0);
    this.farCam.rotation.set(-0.12, 0, 0);
    const R = f.w.R;
    this.planet.position.set(0, -1000 * (1 + Math.max(alt, 4000) / R), 0);
    this.halo.position.copy(this.planet.position);
    this.planet.rotation.set(0.6, -1.9, Math.atan2(f.x, f.y));
    // vicino al suolo si vede la rampa; salendo si allontana
    this.ground.visible = alt < 2500;
    this.ground.position.y = -alt * 0.12;
    this.planet.visible = this.halo.visible = alt > 1500 || moon;
    if (moon) this.halo.visible = false;
    this.rocket.rotation.z = -f.pitch;
    const firing = f.throttle > 0 && f.stages[0].fuel > 0 && !f.dead;
    this.flame.visible = firing;
    this.flame.scale.set(1, firing ? f.throttle * (0.85 + Math.random() * 0.3) : 0, 1);
    this.chute.visible = f.chute;
    this.heat.material.opacity = Math.min(1, f.heat / 60);
    this.heat.scale.setScalar(this.length * 1.6);
    const gl = this.renderer;
    this.far.background = new THREE.Color(0x02040b).lerp(new THREE.Color(0x6fb1f5), sky);
    this.stars.visible = sky < 0.5;
    this.stars.position.copy(this.farCam.position);
    gl.render(this.far, this.farCam);
    gl.autoClear = false;
    gl.clearDepth();
    gl.render(this.near, this.cam);
    gl.autoClear = true;
  }
}
