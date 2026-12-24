import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { AU_KM, radiusAU } from './physics.js';
import { random } from './data.js';

// Sposta l'immagine verso l'alto di metà dello spazio coperto dai comandi.
export function shiftView(cam, inset = 0) {
  if (inset > 0) cam.setViewOffset(innerWidth, innerHeight, 0, inset / 2, innerWidth, innerHeight);
  else if (cam.view) cam.clearViewOffset();
}

// eclittica (z in alto) → three.js (y in alto)
export const toView = (x, y, z, v = new THREE.Vector3()) => v.set(x, z, -y);

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function surface(b) {
  const r = random([...b.name].reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7));
  return canvasTexture(512, 256, (g, w, h) => {
    g.fillStyle = b.color;
    g.fillRect(0, 0, w, h);
    const blob = (x, y, rx, ry, color) => {
      g.fillStyle = color;
      for (const dx of [-w, 0, w]) { g.beginPath(); g.ellipse(x + dx, y, rx, ry, 0, 0, 7); g.fill(); }
    };
    const gas = b.radiusKm > 20000;
    if (b.kind === 'star') {
      for (let i = 0; i < 900; i++) blob(r() * w, r() * h, 2 + r() * 7, 2 + r() * 7, r() < 0.5 ? 'rgba(255,255,255,.13)' : 'rgba(150,50,0,.12)');
    } else if (gas) {
      for (let y = 0; y < h; y += 6 + r() * 14) {
        g.fillStyle = r() < 0.5 ? `rgba(255,245,225,${r() * 0.35})` : `rgba(90,50,30,${r() * 0.35})`;
        g.fillRect(0, y, w, 4 + r() * 16);
      }
      if (b.name.startsWith('Giove')) blob(330, 165, 34, 17, 'rgba(180,70,40,.85)');
    } else if (b.name.startsWith('Terra') || b.name.includes('abitabile')) {
      for (let c = 0; c < 9; c++) {
        const cx = r() * w, cy = 50 + r() * 160;
        for (let i = 0; i < 40; i++) blob(cx + (r() - 0.5) * 90, cy + (r() - 0.5) * 60, 4 + r() * 18, 3 + r() * 12, r() < 0.7 ? '#3f7a3a' : '#a08a55');
      }
      g.fillStyle = '#eef4f8'; g.fillRect(0, 0, w, 16); g.fillRect(0, h - 20, w, 20);
      for (let i = 0; i < 160; i++) blob(r() * w, r() * h, 6 + r() * 30, 2 + r() * 6, 'rgba(255,255,255,.22)');
    } else {
      for (let i = 0; i < 260; i++) {
        const s = 1 + r() ** 3 * 22;
        blob(r() * w, r() * h, s, s, r() < 0.5 ? 'rgba(0,0,0,.18)' : 'rgba(255,255,255,.12)');
      }
      if (b.name === 'Marte') { g.fillStyle = '#f0ece6'; g.fillRect(0, 0, w, 12); }
    }
  });
}

const glow = canvasTexture(128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.25, 'rgba(255,255,255,.45)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
});

const sprite = (color, opacity = 1) => new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color, opacity, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));

function points(n, fn, size, attenuate = false) {
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const p = fn(i, c);
    pos.set(p, i * 3);
    col.set([c.r, c.g, c.b], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return new THREE.Points(geo, new THREE.PointsMaterial({ size, vertexColors: true, sizeAttenuation: attenuate, transparent: true, depthWrite: false }));
}

// Lente gravitazionale: distorce l'immagine attorno ai buchi neri.
const lensShader = {
  uniforms: { map: { value: null }, holes: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) }, aspect: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `
    uniform sampler2D map; uniform vec3 holes[4]; uniform float aspect; varying vec2 vUv;
    void main(){
      vec2 uv = vUv; float shadow = 1.0; float ring = 0.0;
      for (int i = 0; i < 4; i++) {
        float R = holes[i].z; if (R <= 0.0) continue;
        vec2 d = (vUv - holes[i].xy) * vec2(aspect, 1.0); float r = length(d);
        if (r > R * 12.0) continue;
        uv -= (d / max(r, 1e-5)) * (R * R * 2.6 / max(r, R * 0.6)) / vec2(aspect, 1.0);
        shadow *= smoothstep(R * 0.95, R * 1.05, r);
        ring += exp(-pow((r - R * 1.5) / (R * 0.18), 2.0));
      }
      vec3 c = texture2D(map, clamp(uv, 0.0, 1.0)).rgb * shadow + vec3(1.0, 0.65, 0.3) * ring * 0.7;
      gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
    }`,
};

export class View {
  constructor(el) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, logarithmicDepthBuffer: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    el.appendChild(this.renderer.domElement);
    this.labels = document.createElement('div');
    this.labels.id = 'labels';
    el.appendChild(this.labels);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(50, 1, 1e-8, 1e7);
    this.camera.position.set(0, 4, 5);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.enablePan = false;
    this.controls.minDistance = 1e-6;
    this.controls.maxDistance = 2000;
    this.controls.zoomSpeed = 1.6;
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.18));
    this.meshes = new Map();
    this.effects = [];
    this.origin = new THREE.Vector3();
    this.sizeBoost = 1;
    this.showTrails = true;
    this.showLabels = true;
    this.background();

    this.target = new THREE.WebGLRenderTarget(1, 1, { samples: 4, type: THREE.HalfFloatType });
    this.lensScene = new THREE.Scene();
    this.lensCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.lens = new THREE.ShaderMaterial({ ...lensShader, depthTest: false });
    this.lensScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.lens));

    this.prediction = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x7dffb0 }));
    this.prediction.frustumCulled = false;
    this.scene.add(this.prediction);
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  background() {
    const r = random(42), R = 1e5;
    const dir = (flat) => {
      const u = (r() * 2 - 1) * flat, t = r() * Math.PI * 2, s = Math.sqrt(1 - u * u);
      return [R * s * Math.cos(t), R * u, R * s * Math.sin(t)];
    };
    this.sky = new THREE.Group();
    this.sky.add(points(5000, (i, c) => { c.setHSL(r() < 0.5 ? 0.6 : 0.1, 0.4, 0.3 + r() * 0.6); return dir(1); }, 1.4));
    const band = points(7000, (i, c) => { c.setHSL(0.62, 0.3, 0.15 + r() * 0.3); return dir(0.16 * r()); }, 1.2);
    band.rotation.set(1.05, 0, 0.4);
    this.sky.add(band);
    for (const [color, x, y, z] of [[0x6a2a8a, -1, 0.3, -0.6], [0x1f4f8f, 0.8, -0.4, 0.7], [0x8a2a3a, 0.3, 0.6, -1]]) {
      for (let i = 0; i < 14; i++) {
        const s = sprite(color, 0.06);
        s.position.set(x + (r() - 0.5) * 0.4, y + (r() - 0.5) * 0.25, z + (r() - 0.5) * 0.4).setLength(R * 0.9);
        s.scale.setScalar(R * (0.12 + r() * 0.25));
        this.sky.add(s);
      }
    }
    this.sky.renderOrder = -1;
    this.scene.add(this.sky);
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const pr = this.renderer.getPixelRatio();
    this.target.setSize(w * pr, h * pr);
  }

  reset() {
    for (const m of this.meshes.values()) this.dispose(m);
    this.meshes.clear();
    for (const e of this.effects) this.scene.remove(e.obj);
    this.effects = [];
    this.prediction.visible = false;
    if (this.belt) { this.scene.remove(this.belt); this.belt = null; }
    if (this.iss) { this.iss.el.remove(); this.scene.remove(this.iss.obj); this.iss = null; }
  }

  addBelt() {
    const r = random(3);
    this.belt = points(3500, (i, c) => {
      const kuiper = i > 2300;
      const a = kuiper ? 32 + r() * 16 : 2.15 + r() * 1.15, t = r() * Math.PI * 2;
      c.setHSL(kuiper ? 0.58 : 0.08, 0.2, 0.25 + r() * 0.25);
      return [a * Math.cos(t), (r() - 0.5) * a * 0.08, a * Math.sin(t)];
    }, 1.2);
    this.scene.add(this.belt);
  }

  dispose(m) {
    this.scene.remove(m.group, m.trail);
    m.label.remove();
    m.trail.geometry.dispose();
  }

  create(b) {
    const group = new THREE.Group();
    const bodyGroup = new THREE.Group();
    group.add(bodyGroup);
    const geo = new THREE.SphereGeometry(1, 48, 32);
    let mesh = null, halo = null;
    if (b.kind === 'probe' || b.kind === 'ship') {
      mesh = new THREE.Mesh(new THREE.ConeGeometry(0.6, 2, 8), new THREE.MeshBasicMaterial({ color: b.color }));
    } else if (b.kind === 'blackhole') {
      mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0 }));
      const disk = new THREE.Mesh(new THREE.RingGeometry(2.2, 6, 64), new THREE.MeshBasicMaterial({ color: 0xff9040, side: THREE.DoubleSide, transparent: true, opacity: 0.45 }));
      disk.rotation.x = -Math.PI / 2.2;
      bodyGroup.add(disk);
    } else if (b.kind === 'asteroid') {
      mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: b.color, flatShading: true, emissive: b.color, emissiveIntensity: 0.25 }));
    } else if (b.kind === 'star' || b.kind === 'neutron' || b.kind === 'whitedwarf') {
      mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: surface(b) }));
      halo = sprite(b.color);
      halo.scale.setScalar(6);
      bodyGroup.add(halo);
      const light = new THREE.PointLight(b.color, 2.4, 0, 0);
      group.add(light);
      if (b.kind === 'neutron') {
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.5, 30, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0x9fc4ff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
        beam.rotation.z = 0.5;
        bodyGroup.add(beam);
      }
    } else {
      mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: surface(b), roughness: 1 }));
      if (b.name === 'Terra') {
        bodyGroup.add(new THREE.Mesh(new THREE.SphereGeometry(1.04, 48, 32), new THREE.MeshBasicMaterial({ color: 0x4aa0ff, transparent: true, opacity: 0.18, side: THREE.BackSide, blending: THREE.AdditiveBlending, depthWrite: false })));
      }
      if (b.kind === 'comet') {
        halo = sprite(b.color, 0.8);
        halo.scale.setScalar(5);
        bodyGroup.add(halo);
      }
    }
    bodyGroup.add(mesh);
    if (b.rings) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.35, 2.3, 96), new THREE.MeshBasicMaterial({ color: b.color, side: THREE.DoubleSide, transparent: true, opacity: b.radiusKm > 40000 ? 0.55 : 0.2 }));
      ring.rotation.x = -Math.PI / 2 + 0.42;
      bodyGroup.add(ring);
    }
    let tail = null;
    if (b.kind === 'comet') {
      tail = new THREE.Group();
      for (let i = 1; i <= 14; i++) {
        const s = sprite(0x9fd0ff, 0.5 * (1 - i / 16));
        s.position.y = i * 2.2;
        s.scale.setScalar(2 + i * 0.6);
        tail.add(s);
      }
      group.add(tail);
    }
    const trail = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: b.kind === 'blackhole' ? 0x885533 : b.color, transparent: true, opacity: 0.55 }));
    trail.frustumCulled = false;
    trail.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(600 * 3), 3));
    trail.geometry.setDrawRange(0, 0);
    const label = document.createElement('div');
    label.className = 'label';
    this.labels.appendChild(label);
    this.scene.add(group, trail);
    return { group, bodyGroup, mesh, halo, tail, trail, label, history: [], sig: `${b.kind}|${b.color}|${b.rings}` };
  }

  // Scie relative al corpo dominante, così le lune disegnano cerchi puliti.
  record(world) {
    for (const b of world.bodies) {
      const m = this.meshes.get(b.id);
      if (!m || b.debris) continue;
      const ref = world.dominant(b);
      if (ref !== m.ref) { m.ref = ref; m.history = []; }
      const p = [b.x - (ref?.x ?? 0), b.y - (ref?.y ?? 0), b.z - (ref?.z ?? 0)];
      const last = m.history.at(-1);
      if (!last || Math.hypot(p[0] - last[0], p[1] - last[1], p[2] - last[2]) > Math.hypot(...p) * 0.02) {
        m.history.push(p);
        if (m.history.length > 600) m.history.shift();
      }
    }
  }

  burst(x, y, z, color, size, count, life) {
    const r = Math.random;
    const vel = [];
    const obj = points(count, (i, c) => {
      const u = r() * 2 - 1, t = r() * 6.283, s = Math.sqrt(1 - u * u), k = 0.3 + r();
      vel.push(s * Math.cos(t) * k, u * k, s * Math.sin(t) * k);
      c.set(color).offsetHSL((r() - 0.5) * 0.08, 0, (r() - 0.5) * 0.3);
      return [0, 0, 0];
    }, 2.5);
    obj.material.blending = THREE.AdditiveBlending;
    obj.frustumCulled = false;
    const flash = sprite(color);
    obj.add(flash);
    this.scene.add(obj);
    this.effects.push({ obj, flash, vel, size, life, t: 0, at: [x, y, z] });
  }

  // Dimensione disegnata: quella vera, ma mai più piccola di qualche pixel.
  displayRadius(b, dist) {
    const min = { star: 0.012, blackhole: 0.008, neutron: 0.007, whitedwarf: 0.007, planet: 0.0055, moon: 0.003, asteroid: 0.0018, comet: 0.0018, probe: 0.004, ship: 0.008 }[b.kind] || 0.003;
    const big = b.kind === 'planet' ? 1 + Math.min(1, b.radiusKm / 70000) : 1;
    return Math.max(radiusAU(b), dist * min * big * this.sizeBoost * (b.debris ? 0.6 : 1));
  }

  update(world, focus, dt) {
    if (focus) toView(focus.x, focus.y, focus.z, this.origin);
    const O = this.origin, cam = this.camera;
    this.controls.update();
    shiftView(cam, this.inset);
    const seen = new Set();
    const star = world.bodies.find((b) => b.kind === 'star');
    const v = new THREE.Vector3();
    const holes = [];
    const tanHalf = Math.tan((cam.fov * Math.PI) / 360);
    const placed = [];
    const ordered = [...world.bodies].sort((a, b) => (b === focus) - (a === focus) || b.mass - a.mass);
    for (const b of ordered) {
      seen.add(b.id);
      let m = this.meshes.get(b.id);
      if (m && m.sig !== `${b.kind}|${b.color}|${b.rings}`) { this.dispose(m); m = null; }
      if (!m) { m = this.create(b); this.meshes.set(b.id, m); }
      toView(b.x, b.y, b.z, m.group.position).sub(O);
      const dist = m.group.position.distanceTo(cam.position);
      const r = this.displayRadius(b, dist);
      m.bodyGroup.scale.setScalar(r);
      if (b.kind === 'neutron') m.bodyGroup.rotation.y += dt * 6;
      else m.mesh.rotation.y += dt * 0.15;
      if (b.kind === 'ship' && b.heading) m.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), toView(...b.heading, v).normalize());
      if (m.tail && star) {
        toView(b.x - star.x, b.y - star.y, b.z - star.z, v);
        const d = v.length();
        m.tail.visible = d < 6;
        m.tail.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize());
        m.tail.scale.setScalar(r * Math.min(1.5, 2 / (d + 0.4)));
      }
      // scia
      const ref = m.ref, attr = m.trail.geometry.attributes.position;
      m.trail.visible = this.showTrails && !b.debris && b.kind !== 'ship' && (!ref || ref.alive);
      if (m.trail.visible) {
        const h = m.history;
        for (let i = 0; i < h.length; i++) attr.setXYZ(i, h[i][0], h[i][2], -h[i][1]);
        if (h.length) attr.setXYZ(h.length - 1, b.x - (ref?.x ?? 0), b.z - (ref?.z ?? 0), -(b.y - (ref?.y ?? 0)));
        attr.needsUpdate = true;
        m.trail.geometry.setDrawRange(0, h.length);
        toView(ref?.x ?? 0, ref?.y ?? 0, ref?.z ?? 0, m.trail.position).sub(O);
      }
      // etichetta, nascosta se si sovrappone a una più importante
      v.copy(m.group.position).project(cam);
      const sx = (v.x * 0.5 + 0.5) * innerWidth, sy = (-v.y * 0.5 + 0.5) * innerHeight;
      const show = this.showLabels && !b.debris && v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && !placed.some(([x, y]) => Math.abs(x - sx) < 46 && Math.abs(y - sy) < 14);
      m.label.style.display = show ? '' : 'none';
      if (show) {
        placed.push([sx, sy]);
        m.label.textContent = b.name;
        m.label.style.transform = `translate(${sx + 8}px, ${sy - 8}px)`;
        m.label.classList.toggle('focus', b === focus);
      }
      if (b.kind === 'blackhole' && holes.length < 4 && v.z < 1) holes.push([v.x * 0.5 + 0.5, v.y * 0.5 + 0.5, Math.min(0.4, r / (dist * tanHalf * 2))]);
    }
    for (const [id, m] of this.meshes) if (!seen.has(id)) { this.dispose(m); this.meshes.delete(id); }

    if (this.belt) toView(star?.x ?? 0, star?.y ?? 0, star?.z ?? 0, this.belt.position).sub(O);
    this.updateISS(world, O);

    for (const e of this.effects) {
      e.t += dt;
      const k = e.t / e.life, p = e.obj.geometry.attributes.position;
      const size = e.size * cam.position.length();
      for (let i = 0; i < p.count; i++) p.setXYZ(i, e.vel[i * 3] * k * size, e.vel[i * 3 + 1] * k * size, e.vel[i * 3 + 2] * k * size);
      p.needsUpdate = true;
      e.obj.material.opacity = Math.max(0, 1 - k);
      e.flash.material.opacity = Math.max(0, 1 - k * 2);
      e.flash.scale.setScalar(size * (0.3 + k));
      toView(...e.at, e.obj.position).sub(O);
      if (k >= 1) this.scene.remove(e.obj);
    }
    this.effects = this.effects.filter((e) => e.t < e.life);

    this.sky.position.copy(cam.position);
    if (holes.length) {
      this.lens.uniforms.holes.value.forEach((u, i) => u.set(...(holes[i] || [0, 0, 0])));
      this.lens.uniforms.aspect.value = cam.aspect;
      this.renderer.setRenderTarget(this.target);
      this.renderer.render(this.scene, cam);
      this.renderer.setRenderTarget(null);
      this.lens.uniforms.map.value = this.target.texture;
      this.renderer.render(this.lensScene, this.lensCam);
    } else {
      this.renderer.render(this.scene, cam);
    }
  }

  updateISS(world, O) {
    const d = world.iss;
    if (!d || !d.parent.alive) { if (this.iss) { this.iss.obj.visible = false; this.iss.el.style.display = 'none'; } return; }
    if (!this.iss) {
      const obj = sprite(0xffffff);
      const el = document.createElement('div');
      el.className = 'label';
      el.textContent = 'ISS';
      this.labels.appendChild(el);
      this.scene.add(obj);
      this.iss = { obj, el };
    }
    const a = ((world.time / d.periodDays) % 1) * Math.PI * 2;
    const x = Math.cos(a) * d.radius, y = Math.sin(a) * d.radius * Math.cos(d.incl), z = Math.sin(a) * d.radius * Math.sin(d.incl);
    const p = this.iss.obj.position;
    toView(d.parent.x + x, d.parent.y + y, d.parent.z + z, p).sub(O);
    const dist = p.distanceTo(this.camera.position);
    const near = dist < 3000 / AU_KM * 40;
    this.iss.obj.visible = near;
    this.iss.obj.scale.setScalar(dist * 0.015);
    const v = p.clone().project(this.camera);
    this.iss.el.style.display = near && this.showLabels && v.z < 1 ? '' : 'none';
    this.iss.el.style.transform = `translate(${(v.x * 0.5 + 0.5) * innerWidth + 8}px, ${(-v.y * 0.5 + 0.5) * innerHeight - 8}px)`;
  }

  // Corpo più vicino a un punto dello schermo.
  pick(world, sx, sy) {
    let best = null, bd = 24;
    const v = new THREE.Vector3();
    for (const b of world.bodies) {
      const m = this.meshes.get(b.id);
      if (!m) continue;
      v.copy(m.group.position).project(this.camera);
      if (v.z > 1) continue;
      const d = Math.hypot((v.x * 0.5 + 0.5) * innerWidth - sx, (-v.y * 0.5 + 0.5) * innerHeight - sy);
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }

  // Punto del piano orbitale sotto il puntatore (coordinate della simulazione).
  pointOnPlane(sx, sy, focusZ) {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((sx / innerWidth) * 2 - 1, -(sy / innerHeight) * 2 + 1), this.camera);
    const hit = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), this.origin.y - focusZ), new THREE.Vector3());
    if (!hit) return null;
    hit.add(this.origin);
    return { x: hit.x, y: -hit.z, z: focusZ };
  }

  predict(path) {
    this.prediction.visible = path.length > 1;
    // la lunghezza cambia a ogni previsione: serve una geometria nuova
    this.prediction.geometry.dispose();
    this.prediction.geometry = new THREE.BufferGeometry().setFromPoints(path.map(([x, y, z]) => toView(x, y, z)));
  }

  placePrediction(ref) {
    if (!this.prediction.visible || !ref) return;
    toView(ref.x, ref.y, ref.z, this.prediction.position).sub(this.origin);
  }
}
