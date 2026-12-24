// Galassie: una spirale esplorabile e una collisione tra due galassie.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { random, starInfo } from './data.js';
import { shiftView } from './render.js';

function cloud(n, size) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ size, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: false }));
  p.frustumCulled = false;
  return p;
}

export class Galaxy {
  constructor(renderer) {
    this.renderer = renderer;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.01, 5000);
    this.controls = new OrbitControls(this.camera, renderer.domElement);
    this.controls.enabled = false;
    this.controls.enableDamping = true;
    this.mode = 'spiral';
    this.buildSpiral();
    this.scene.add(this.spiral);
    this.marker = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 32), new THREE.MeshBasicMaterial({ color: 0x7dffb0, side: THREE.DoubleSide }));
    this.marker.visible = false;
    this.scene.add(this.marker);
    this.camera.position.set(0, 90, 110);
  }

  buildSpiral() {
    const r = random(1234), N = 60000;
    this.spiral = cloud(N, 1.3);
    this.stars = [];
    const pos = this.spiral.geometry.attributes.position, col = this.spiral.geometry.attributes.color, c = new THREE.Color();
    const gauss = () => r() + r() + r() - 1.5;
    for (let i = 0; i < N; i++) {
      const core = i < N * 0.2;
      const d = core ? Math.abs(gauss()) * 9 : 4 + r() ** 0.8 * 55;
      const ang = core ? r() * 6.283 : (i % 4) * (Math.PI / 2) + Math.log(d) * 2.6 + gauss() * 0.45;
      const x = d * Math.cos(ang) + gauss() * 2, z = d * Math.sin(ang) + gauss() * 2, y = gauss() * (core ? 5 * Math.exp(-d / 9) : 1.2);
      pos.setXYZ(i, x, y, z);
      // ogni 30ª stella si può visitare: il colore rispecchia il suo tipo
      if (i % 30 === 0) {
        const info = starInfo(i + 17);
        this.stars.push({ ...info, p: new THREE.Vector3(x, y, z) });
        c.set(info.color);
      } else c.setHSL(core ? 0.11 : r() < 0.06 ? 0.93 : 0.6, 0.6, 0.25 + r() * 0.3);
      col.setXYZ(i, c.r, c.g, c.b);
    }
  }

  startCollision() {
    const r = random(7), N = 14000;
    if (this.collision) this.scene.remove(this.collision);
    this.collision = cloud(N, 1.5);
    this.cores = [
      { p: [-45, 0, -12], v: [2.2, 0, 0.5], m: 1000 },
      { p: [45, 0, 12], v: [-2.2, 0, -0.5], m: 1000 },
    ];
    this.parts = new Float64Array(N * 6);
    const col = this.collision.geometry.attributes.color, c = new THREE.Color();
    for (let i = 0; i < N; i++) {
      const g = i < N / 2 ? 0 : 1, core = this.cores[g];
      const d = 3 + r() ** 1.2 * 20, a = r() * 6.283, v = Math.sqrt((core.m * d * d) / (d * d + 9) ** 1.5);
      const tilt = g ? 0.9 : 0.15, spin = g ? -1 : 1;
      const lx = d * Math.cos(a), lz = d * Math.sin(a), vx = -Math.sin(a) * v * spin, vz = Math.cos(a) * v * spin;
      this.parts.set([
        core.p[0] + lx, core.p[1] + lz * Math.sin(tilt), core.p[2] + lz * Math.cos(tilt),
        core.v[0] + vx, core.v[1] + vz * Math.sin(tilt), core.v[2] + vz * Math.cos(tilt),
      ], i * 6);
      c.setHSL(g ? 0.08 : 0.6, 0.8, 0.3 + r() * 0.3);
      col.setXYZ(i, c.r, c.g, c.b);
    }
    this.scene.add(this.collision);
    this.stepCollision(0);
  }

  // Problema ristretto: le stelle sentono i due nuclei, non si sentono tra loro.
  stepCollision(dt) {
    const [A, B] = this.cores, P = this.parts;
    const d = [B.p[0] - A.p[0], B.p[1] - A.p[1], B.p[2] - A.p[2]];
    const r2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 + 40, k = 1 / r2 ** 1.5;
    // attrito dinamico: i nuclei perdono energia e alla fine si fondono
    const drag = 1.2 * Math.exp(-r2 / 700);
    for (let j = 0; j < 3; j++) {
      const rel = B.v[j] - A.v[j];
      A.v[j] += (d[j] * k * B.m + rel * drag * 0.5) * dt;
      B.v[j] += (-d[j] * k * A.m - rel * drag * 0.5) * dt;
      A.p[j] += A.v[j] * dt;
      B.p[j] += B.v[j] * dt;
    }
    const pos = this.collision.geometry.attributes.position;
    for (let i = 0, o = 0; i < P.length / 6; i++, o += 6) {
      for (const core of this.cores) {
        const x = core.p[0] - P[o], y = core.p[1] - P[o + 1], z = core.p[2] - P[o + 2];
        const s = x * x + y * y + z * z + 9, f = (core.m * dt) / (s * Math.sqrt(s));
        P[o + 3] += x * f; P[o + 4] += y * f; P[o + 5] += z * f;
      }
      P[o] += P[o + 3] * dt; P[o + 1] += P[o + 4] * dt; P[o + 2] += P[o + 5] * dt;
      pos.setXYZ(i, P[o], P[o + 1], P[o + 2]);
    }
    pos.needsUpdate = true;
  }

  setMode(mode) {
    this.mode = mode;
    if (mode === 'collision') this.startCollision();
    this.spiral.visible = mode === 'spiral';
    if (this.collision) this.collision.visible = mode === 'collision';
    this.marker.visible = false;
    this.controls.target.set(0, 0, 0);
    this.camera.position.set(0, 90, 110);
  }

  pick(sx, sy) {
    if (this.mode !== 'spiral') return null;
    let best = null, bd = 16;
    const v = new THREE.Vector3();
    for (const s of this.stars) {
      v.copy(s.p).project(this.camera);
      if (v.z > 1) continue;
      const d = Math.hypot((v.x * 0.5 + 0.5) * innerWidth - sx, (-v.y * 0.5 + 0.5) * innerHeight - sy);
      if (d < bd) { bd = d; best = s; }
    }
    if (best) {
      this.marker.position.copy(best.p);
      this.marker.visible = true;
      this.controls.target.copy(best.p);
    }
    return best;
  }

  update(dt, speed) {
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
    shiftView(this.camera, this.inset);
    this.controls.update();
    if (this.mode === 'collision' && speed) {
      for (let i = 0; i < 3; i++) this.stepCollision((dt * speed) / 3);
    }
    if (this.mode === 'spiral') this.marker.lookAt(this.camera.position);
    this.marker.scale.setScalar(this.marker.position.distanceTo(this.camera.position) * 0.012);
    this.renderer.render(this.scene, this.camera);
  }
}
