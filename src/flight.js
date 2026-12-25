// Pilotaggio: un Sistema Solare in scala compressa, da attraversare in prima persona.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { makePlanet, starfield, sprite, mapFor, glowTexture } from './visuals.js';
import { solarSystem, random } from './data.js';
import { AU_KM } from './physics.js';
import { input, axis, takeLook } from './input.js';

const $ = (s) => document.querySelector(s);
const UP = new THREE.Vector3(0, 1, 0);

// Distanze e dimensioni compresse: realistiche da vedere, percorribili in pochi secondi.
const orbitRadius = (au) => 900 * au ** 0.55;
const size = (km) => 6 * (km / 6371) ** 0.45;

export const LANDABLE = ['Mercurio', 'Venere', 'Terra', 'Luna', 'Marte', 'Plutone', 'Io', 'Europa', 'Ganimede', 'Callisto', 'Titano'];

function makeShip() {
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

export class FlightSim {
  constructor(renderer) {
    this.renderer = renderer;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(65, 1, 0.1, 4e5);
    this.stars = starfield(1.5e5);
    this.scene.add(this.stars);
    this.scene.add(new THREE.AmbientLight(0x8899bb, 0.09));
    this.scene.add(new THREE.PointLight(0xfff2e0, 3.2, 0, 0));
    this.bodies = [];
    this.build();
    const { ship, flames } = makeShip();
    this.ship = ship;
    this.flames = flames;
    this.scene.add(ship);
    const lamp = new THREE.DirectionalLight(0x99bbff, 0.35);
    lamp.position.set(0.4, 1, 0.6);
    lamp.layers.enable(0);
    this.scene.add(lamp);
    this.dust();
    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.35, 0.9);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.speed = 0;
    this.throttle = 0.4;
    this.auto = null;
    this.reset();
    this.buildTargets();
  }

  build() {
    const world = solarSystem(new Date());
    const sunBody = world.bodies.find((b) => b.name === 'Sole');
    const sunGroup = new THREE.Group();
    const surface = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), new THREE.MeshBasicMaterial({ map: mapFor('Sole'), color: new THREE.Color(1.5, 1.25, 1) }));
    sunGroup.add(surface);
    const corona = sprite(0xffa040, 0.9);
    corona.scale.setScalar(5.5);
    sunGroup.add(corona);
    sunGroup.scale.setScalar(70);
    this.scene.add(sunGroup);
    this.bodies.push({ name: 'Sole', radius: 70, pos: sunGroup.position, spin: surface });

    const earthPos = new THREE.Vector3();
    for (const name of ['Mercurio', 'Venere', 'Terra', 'Luna', 'Marte', 'Giove', 'Io', 'Europa', 'Ganimede', 'Callisto', 'Saturno', 'Titano', 'Urano', 'Nettuno', 'Plutone']) {
      const b = world.bodies.find((o) => o.name === name);
      const parentName = name === 'Luna' ? 'Terra' : ['Io', 'Europa', 'Ganimede', 'Callisto'].includes(name) ? 'Giove' : name === 'Titano' ? 'Saturno' : null;
      const radius = size(b.radiusKm);
      const pos = new THREE.Vector3();
      if (parentName) {
        const parent = this.bodies.find((o) => o.name === parentName);
        const p = world.bodies.find((o) => o.name === parentName);
        const angle = Math.atan2(b.y - p.y, b.x - p.x);
        const d = parent.radius * 2.6 + 20 + Math.hypot(b.x - p.x, b.y - p.y) * AU_KM / 45000;
        pos.copy(parent.pos).add(new THREE.Vector3(Math.cos(angle) * d, 0, -Math.sin(angle) * d));
      } else {
        const x = b.x - sunBody.x, y = b.y - sunBody.y, z = b.z - sunBody.z;
        pos.set(x, z, -y).setLength(orbitRadius(Math.hypot(x, y, z)));
      }
      const sunDir = pos.clone().negate().normalize();
      const planet = makePlanet({ name, radiusKm: b.radiusKm, color: b.color, rings: b.rings }, sunDir);
      planet.group.position.copy(pos);
      planet.group.scale.setScalar(radius);
      this.scene.add(planet.group);
      this.bodies.push({ name, radius, pos, spin: planet.spin, clouds: planet.clouds, moon: !!parentName });
      if (name === 'Terra') earthPos.copy(pos);
      if (!parentName) {
        const r = Math.hypot(pos.x, pos.z), pts = [];
        for (let i = 0; i <= 256; i++) pts.push(new THREE.Vector3(Math.cos((i / 256) * 6.2832) * r, 0, Math.sin((i / 256) * 6.2832) * r));
        this.scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x33508a, transparent: true, opacity: 0.22 })));
      }
    }
    // fascia degli asteroidi tra Marte e Giove
    const r = random(9), n = 1400;
    const rock = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0x8a7d70, flatShading: true, roughness: 1 }), n);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    for (let i = 0; i < n; i++) {
      const d = orbitRadius(2.2 + r()), a = r() * 6.2832, s = 0.5 + r() ** 4 * 6;
      q.setFromEuler(e.set(r() * 6, r() * 6, r() * 6));
      m.compose(new THREE.Vector3(Math.cos(a) * d, (r() - 0.5) * 60, Math.sin(a) * d), q, new THREE.Vector3(s, s * (0.6 + r() * 0.5), s));
      rock.setMatrixAt(i, m);
    }
    rock.frustumCulled = false;
    this.scene.add(rock);
  }

  // Polvere vicino alla nave: dà il senso della velocità.
  dust() {
    const n = 500, pos = new Float32Array(n * 3), r = random(4);
    for (let i = 0; i < n * 3; i++) pos[i] = (r() - 0.5) * 120;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.particles = new THREE.Points(g, new THREE.PointsMaterial({ map: glowTexture, size: 0.45, transparent: true, depthWrite: false, opacity: 0.6, color: 0xaaccff }));
    this.particles.frustumCulled = false;
    this.scene.add(this.particles);
  }

  buildTargets() {
    $('#targets').replaceChildren(...this.bodies.map((b) => {
      const el = document.createElement('button');
      el.textContent = b.name;
      el.onclick = () => { this.auto = b; $('#targets').hidden = true; };
      return el;
    }));
  }

  reset(name = 'Terra') {
    const b = this.bodies.find((o) => o.name === name) || this.bodies[1];
    const out = b.pos.clone().normalize();
    // parte sul lato illuminato, con il pianeta davanti
    this.ship.position.copy(b.pos).addScaledVector(out, -b.radius * 4.2).add(new THREE.Vector3(0, b.radius * 0.9, 0));
    this.ship.position.addScaledVector(new THREE.Vector3().crossVectors(out, UP), b.radius * 2.2);
    this.ship.lookAt(this.ship.position.clone().multiplyScalar(2).sub(b.pos));
    this.speed = 0;
    this.throttle = 0;
    this.auto = null;
    this.camera.position.copy(this.ship.position).add(new THREE.Vector3(0, 1.4, 5.5).applyQuaternion(this.ship.quaternion));
    this.camera.quaternion.copy(this.ship.quaternion);
  }

  resize(w, h) {
    this.camera.aspect = w / h;
    this.camera.fov = w < h ? 80 : 65;
    this.camera.updateProjectionMatrix();
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(w, h);
  }

  nearest() {
    let best = null, d = Infinity;
    for (const b of this.bodies) {
      const x = this.ship.position.distanceTo(b.pos) - b.radius;
      if (x < d) { d = x; best = b; }
    }
    return [best, d];
  }

  update(dt) {
    const ship = this.ship;
    const [lx, ly] = takeLook();
    let yaw = -input.x - axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']);
    let pitch = -input.y + axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']) * -1;
    const thrust = axis(['ControlLeft', 'KeyF', 'brake'], ['ShiftLeft', 'KeyR', 'gas']);
    const boost = input.keys.Space || input.keys.boost;
    if (thrust) this.throttle = THREE.MathUtils.clamp(this.throttle + thrust * dt * 0.7, 0, 1);
    if (yaw || pitch || lx || ly || thrust) this.auto = null;
    const [near, alt] = this.nearest();

    if (this.auto) {
      const to = this.auto.pos.clone().sub(ship.position);
      const left = to.length() - this.auto.radius * 2.6;
      const want = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(ship.position, this.auto.pos, UP));
      ship.quaternion.rotateTowards(want, dt * 1.6);
      this.throttle = ship.quaternion.angleTo(want) < 0.3 ? THREE.MathUtils.clamp(left / 150, 0.2, 1) : 0.05;
      if (left < this.auto.radius * 0.3) { this.auto = null; this.throttle = 0; }
    } else {
      ship.rotateY(yaw * dt * 1.4 - lx * 0.004);
      ship.rotateX(pitch * dt * 1.2 - ly * 0.004);
      // rimette in piano la nave dopo le virate
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(ship.quaternion);
      ship.rotateZ(-right.y * dt * 1.2);
    }

    // veloce nello spazio aperto, delicata vicino ai corpi
    const limit = THREE.MathUtils.clamp(alt * 0.9, 6, 700) * (boost ? 3 : 1);
    const target = this.throttle * limit;
    this.speed += (target - this.speed) * Math.min(1, dt * 2.5);
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(ship.quaternion);
    ship.position.addScaledVector(fwd, this.speed * dt);
    for (const b of this.bodies) {
      const d = ship.position.distanceTo(b.pos), min = b.radius * 1.12 + 1;
      if (d < min) ship.position.sub(b.pos).setLength(min).add(b.pos);
      b.spin.rotation.y += dt * (b.name === 'Sole' ? 0.01 : 0.02);
      if (b.clouds) b.clouds.rotation.y += dt * 0.004;
    }

    const glow = 0.14 + this.throttle * 0.55 + (boost ? 0.6 : 0);
    for (const f of this.flames) f.scale.setScalar(glow * (0.9 + Math.random() * 0.2));

    const narrow = innerWidth < innerHeight;
    const offset = new THREE.Vector3(0, narrow ? 1.7 : 1.25, narrow ? 6.4 : 5).applyQuaternion(ship.quaternion).add(ship.position);
    this.camera.position.lerp(offset, 1 - Math.exp(-dt * 14));
    if (this.camera.position.distanceTo(offset) > 3) this.camera.position.copy(offset).addScaledVector(fwd, -Math.min(3, this.speed * 0.01));
    this.camera.quaternion.slerp(ship.quaternion, 1 - Math.exp(-dt * 6));
    this.stars.position.copy(this.camera.position);

    const p = this.particles.geometry.attributes.position, c = ship.position;
    for (let i = 0; i < p.count; i++) {
      const wrap = (v, o) => ((((v - o + 60) % 120) + 120) % 120) - 60 + o;
      p.setXYZ(i, wrap(p.getX(i), c.x), wrap(p.getY(i), c.y), wrap(p.getZ(i), c.z));
    }
    p.needsUpdate = true;
    this.particles.material.opacity = Math.min(0.8, this.speed / 40);

    this.hud(near, alt);
    this.composer.render();
  }

  hud(near, alt) {
    const land = $('#landBtn');
    const can = LANDABLE.includes(near.name) && alt < Math.max(30, near.radius * 3.5);
    land.hidden = !can;
    land.textContent = `Atterra su ${near.name}`;
    this.landTarget = can ? near.name : null;
    $('#flightInfo').innerHTML = this.auto
      ? `Autopilota → <b>${this.auto.name}</b>`
      : `<b>${near.name}</b> · distanza ${Math.max(0, Math.round(alt))}<br>velocità ${Math.round(this.speed)} · motori ${Math.round(this.throttle * 100)}%`;
    // nomi dei mondi sullo schermo
    const host = $('#flightLabels');
    this.labels ||= this.bodies.map((b) => host.appendChild(Object.assign(document.createElement('div'), { className: 'label', textContent: b.name })));
    const v = new THREE.Vector3();
    this.camera.updateMatrixWorld();
    this.bodies.forEach((b, i) => {
      v.copy(b.pos).project(this.camera);
      const show = v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && (!b.moon || this.camera.position.distanceTo(b.pos) < 500);
      this.labels[i].style.display = show ? '' : 'none';
      if (show) this.labels[i].style.transform = `translate(${(v.x * 0.5 + 0.5) * innerWidth + 6}px, ${(-v.y * 0.5 + 0.5) * innerHeight - 6}px)`;
    });
  }
}
