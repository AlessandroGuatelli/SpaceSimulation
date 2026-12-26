// Pilotaggio: un Sistema Solare in scala compressa, da attraversare in prima persona.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { makePlanet, starfield, sprite, mapFor, glowTexture, canvasTexture, proceduralSurface } from './visuals.js';
import { makeShip } from './ship-model.js';
import { lensShader } from './render.js';
import { starSystem, SYSTEM_NAMES, BLACK_HOLE } from './systems.js';
import { STARS, surfaceMap, skyColor } from './planetgen.js';
import { solarSystem, random } from './data.js';
import { AU_KM } from './physics.js';
import { input, axis, takeLook } from './input.js';

const $ = (s) => document.querySelector(s);
const UP = new THREE.Vector3(0, 1, 0);

// Distanze e dimensioni compresse: realistiche da vedere, percorribili in pochi secondi.
const orbitRadius = (au) => 900 * au ** 0.55;
const size = (km) => 6 * (km / 6371) ** 0.45;

export const LANDABLE = ['Mercurio', 'Venere', 'Terra', 'Luna', 'Marte', 'Plutone', 'Io', 'Europa', 'Ganimede', 'Callisto', 'Titano'];

export class FlightSim {
  constructor(renderer, progress, sound) {
    this.renderer = renderer;
    this.progress = progress;
    this.sound = sound;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(65, 1, 0.1, 4e5);
    this.stars = starfield(1.5e5);
    this.scene.add(this.stars);
    this.scene.add(new THREE.AmbientLight(0x8899bb, 0.09));
    this.sunLight = new THREE.PointLight(0xfff2e0, 3.2, 0, 0);
    this.scene.add(this.sunLight);
    this.bodies = [];
    this.system = 'Sistema Solare';
    this.space = new THREE.Group(); // tutto ciò che cambia da un sistema all'altro
    this.scene.add(this.space);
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
    this.lens = new ShaderPass(lensShader);
    this.lens.enabled = false;
    this.composer.addPass(this.lens);
    this.composer.addPass(new OutputPass());
    this.speed = 0;
    this.throttle = 0.4;
    this.auto = null;
    this.warp = null;
    this.approach = null;
    this.farTime = 0;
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
    this.space.add(sunGroup);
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
      this.space.add(planet.group);
      this.bodies.push({ name, radius, pos, spin: planet.spin, clouds: planet.clouds, moon: !!parentName });
      if (name === 'Terra') earthPos.copy(pos);
      if (!parentName) {
        const r = Math.hypot(pos.x, pos.z), pts = [];
        for (let i = 0; i <= 256; i++) pts.push(new THREE.Vector3(Math.cos((i / 256) * 6.2832) * r, 0, Math.sin((i / 256) * 6.2832) * r));
        this.space.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x33508a, transparent: true, opacity: 0.22 })));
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
    this.space.add(rock);
  }

  orbitLine(r) {
    const pts = [];
    for (let i = 0; i <= 256; i++) pts.push(new THREE.Vector3(Math.cos((i / 256) * 6.2832) * r, 0, Math.sin((i / 256) * 6.2832) * r));
    this.space.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x33508a, transparent: true, opacity: 0.22 })));
  }

  buildSystem(name) {
    const sys = starSystem(name), color = new THREE.Color(STARS[sys.star].color), radius = 40 + STARS[sys.star].mass * 30;
    const star = new THREE.Group();
    const surface = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), new THREE.MeshBasicMaterial({ map: proceduralSurface({ name, color: STARS[sys.star].color, kind: 'star', radiusKm: 1 }), color: new THREE.Color(1.4, 1.4, 1.4) }));
    const corona = sprite(color, 0.9);
    corona.scale.setScalar(5.5);
    star.add(surface, corona);
    star.scale.setScalar(radius);
    this.space.add(star);
    this.sunLight.color.copy(color).lerp(new THREE.Color(0xffffff), 0.55);
    this.bodies.push({ name: `Stella ${name}`, radius, pos: star.position, spin: surface });
    sys.planets.forEach(({ planet, au, gas }, i) => {
      const angle = i * 2.4 + name.length, d = radius + 500 + i * 520;
      const pos = new THREE.Vector3(Math.cos(angle) * d, 0, Math.sin(angle) * d);
      const ph = planet.physics, r = gas ? 17 + (i % 3) * 4 : 6 * ph.radius ** 0.9;
      let body;
      if (gas) body = { name: planet.name, color: ['#c9a27a', '#7fa8d8', '#b9c98a', '#d88a6a'][(i + name.length) % 4], radiusKm: 60000, rings: i % 2 === 0, air: [0xbfd4ff, 0.6] };
      else {
        const map = surfaceMap(planet, 512, 256);
        const tex = canvasTexture(map.width, map.height, (g) => g.putImageData(new ImageData(map.data, map.width, map.height), 0, 0));
        const air = ph.pressure > 0.03 ? [new THREE.Color(...skyColor(ph, sys.star).map((v) => v / 255)), Math.min(1.3, 0.4 + ph.pressure)] : null;
        body = { name: planet.name, map: tex, air, radiusKm: 6371 * ph.radius, color: '#888' };
      }
      const made = makePlanet(body, pos.clone().negate().normalize());
      made.group.position.copy(pos);
      made.group.scale.setScalar(r);
      this.space.add(made.group);
      this.bodies.push({ name: planet.name, radius: r, pos, spin: made.spin, planet: gas || ph.pressure > 50 ? null : planet, au });
      this.orbitLine(d);
    });
  }

  buildBlackHole() {
    const hole = new THREE.Group();
    hole.add(new THREE.Mesh(new THREE.SphereGeometry(1, 64, 48), new THREE.MeshBasicMaterial({ color: 0 })));
    const tex = canvasTexture(512, 512, (g) => {
      const r = random(77);
      for (let i = 0; i < 900; i++) {
        const u = r(), rad = 90 + u * 165, a = r() * 6.28;
        g.strokeStyle = `rgba(255,${Math.round(230 - u * 170)},${Math.round(190 - u * 180)},${0.05 + (1 - u) * 0.35})`;
        g.lineWidth = 1 + r() * 4;
        g.beginPath();
        g.arc(256, 256, rad, a, a + 0.4 + r() * 2);
        g.stroke();
      }
    });
    const disk = new THREE.Mesh(new THREE.PlaneGeometry(11, 11), new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(2.2, 1.8, 1.5), transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    disk.rotation.x = -Math.PI / 2;
    hole.add(disk);
    hole.scale.setScalar(80);
    this.space.add(hole);
    this.sunLight.color.set(0xffb070);
    this.bodies.push({ name: BLACK_HOLE, radius: 80, pos: hole.position, spin: disk, hole: true });
  }

  jump(name) {
    if (name === this.system || this.warp) return;
    $('#jumps').hidden = true;
    this.warp = { t: 0, name, done: false };
    this.auto = null;
    this.sound?.jump();
  }

  arrive(name) {
    this.space.traverse((o) => {
      o.geometry?.dispose();
      if (o.material && !o.isSprite) { o.material.map?.dispose(); o.material.dispose(); }
    });
    this.space.clear();
    this.bodies = [];
    this.system = name;
    this.farTime = 0;
    this.sunLight.color.set(0xfff2e0);
    if (name === 'Sistema Solare') this.build();
    else if (name === BLACK_HOLE) this.buildBlackHole();
    else this.buildSystem(name);
    if (name !== 'Sistema Solare') this.progress?.flag('salto');
    this.lens.enabled = name === BLACK_HOLE;
    $('#flightLabels').replaceChildren();
    this.labels = null;
    this.buildTargets();
    this.reset(name === 'Sistema Solare' ? 'Terra' : this.bodies[Math.min(2, this.bodies.length - 1)].name);
  }

  // Avvicinamento prima di toccare il suolo.
  land(done) {
    const body = this.bodies.find((b) => b.name === this.landTarget);
    if (!body || this.approach) return;
    this.approach = { t: 0, body, done };
    this.auto = null;
    this.sound?.jump();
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
    $('#jumps').replaceChildren(...['Sistema Solare', ...SYSTEM_NAMES].map((name) => {
      const el = document.createElement('button');
      el.textContent = name;
      el.classList.toggle('on', name === this.system);
      el.onclick = () => this.jump(name);
      return el;
    }));
  }

  reset(name = 'Terra') {
    const b = this.bodies.find((o) => o.name === name) || this.bodies[1];
    const out = b.pos.clone().normalize();
    if (!out.lengthSq()) out.set(0, 0, -1); // il corpo al centro del sistema
    // parte sul lato illuminato, con il pianeta davanti
    this.ship.position.copy(b.pos).addScaledVector(out, -b.radius * (b.hole ? 7 : 4.2)).add(new THREE.Vector3(0, b.radius * 0.9, 0));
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
    const engine = 1 + 0.35 * (this.progress?.level('motore') || 0);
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
    const limit = THREE.MathUtils.clamp(alt * 0.9, 6, 700) * (boost ? 3 : 1) * engine;
    const target = this.throttle * limit;
    this.speed += (target - this.speed) * Math.min(1, dt * 2.5);
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(ship.quaternion);
    ship.position.addScaledVector(fwd, this.speed * dt);
    for (const b of this.bodies) {
      const d = ship.position.distanceTo(b.pos), min = b.radius * (b.hole ? 1.7 : 1.12) + 1;
      if (d < min) ship.position.sub(b.pos).setLength(min).add(b.pos);
      if (b.hole) b.spin.rotation.z += dt * 0.25;
      else b.spin.rotation.y += dt * (b.name === 'Sole' ? 0.01 : 0.02);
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

    this.effects(dt);
    this.hud(near, alt, dt);
    this.sound?.set({ engine: 0.1 + this.throttle * 0.6 + (boost ? 0.3 : 0) });
    this.composer.render();
  }

  // salto iperspaziale, avvicinamento e lente del buco nero
  effects(dt) {
    const fade = $('#fade');
    const w = this.warp;
    const base = innerWidth < innerHeight ? 80 : 65;
    if (w) {
      w.t += dt;
      const k = w.t < 1.5 ? w.t / 1.5 : Math.max(0, 1 - (w.t - 1.5) / 1.2);
      this.camera.fov = base + 75 * k * k;
      this.camera.updateProjectionMatrix();
      // scatto in avanti solo prima di arrivare, per non finire addosso alla destinazione
      if (!w.done) this.ship.position.addScaledVector(new THREE.Vector3(0, 0, -1).applyQuaternion(this.ship.quaternion), 900 * k * k * dt);
      this.particles.material.opacity = k;
      this.particles.material.size = 0.45 + 2.5 * k;
      fade.style.background = '#cfe4ff';
      fade.style.opacity = Math.max(0, 1 - Math.abs(w.t - 1.5) / 0.45);
      if (w.t >= 1.5 && !w.done) { w.done = true; this.arrive(w.name); }
      if (w.t >= 2.8) {
        this.warp = null;
        this.particles.material.size = 0.45;
        this.camera.fov = base;
        this.camera.updateProjectionMatrix();
        fade.style.opacity = 0;
      }
    }
    const a = this.approach;
    if (a) {
      a.t += dt;
      const to = a.body.pos.clone().sub(this.ship.position);
      this.ship.quaternion.rotateTowards(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(this.ship.position, a.body.pos, UP)), dt * 3);
      this.ship.position.addScaledVector(to.normalize(), Math.max(0, this.ship.position.distanceTo(a.body.pos) - a.body.radius * 1.15) * Math.min(1, dt * 1.6));
      for (const f of this.flames) f.scale.setScalar(1.4);
      fade.style.background = a.body.name === 'Marte' ? '#c98a60' : a.body.name === 'Terra' ? '#8fc0ff' : '#d8a070';
      fade.style.opacity = Math.max(0, (a.t - 0.8) / 1.2);
      if (a.t >= 2) { this.approach = null; this.speed = 0; this.throttle = 0; a.done(); }
    }
    if (this.lens.enabled) {
      const hole = this.bodies[0], cam = this.camera, v = hole.pos.clone().project(cam);
      const d = cam.position.distanceTo(hole.pos);
      const size = hole.radius / (d * Math.tan((cam.fov * Math.PI) / 360)) / 2;
      this.lens.uniforms.holes.value[0].set((v.x + 1) / 2, (v.y + 1) / 2, v.z < 1 ? Math.min(0.4, size * 1.05) : 0);
      this.lens.uniforms.aspect.value = cam.aspect;
    }
  }

  // Vicino all'orizzonte il tempo rallenta rispetto a chi sta lontano.
  blackHoleInfo(hole, dt) {
    const r = this.ship.position.distanceTo(hole.pos);
    const factor = 1 / Math.sqrt(Math.max(0.02, 1 - hole.radius / r));
    this.farTime += dt * (factor - 1);
    if (factor > 1.25) this.progress?.flag('buco');
    return `<b>${hole.name}</b> · distanza ${Math.round(r - hole.radius)}<br>1 ora qui = <b>${factor.toFixed(2)} ore</b> lontano da qui<br>Hai “guadagnato” ${this.farTime.toFixed(1)} s sul resto dell’universo`;
  }

  hud(near, alt, dt) {
    const land = $('#landBtn');
    const solid = this.system === 'Sistema Solare' ? LANDABLE.includes(near.name) : !!near.planet;
    const can = solid && alt < Math.max(30, near.radius * 3.5) && !this.warp && !this.approach;
    land.hidden = !can;
    land.textContent = `Atterra su ${near.name}`;
    this.landTarget = can ? near.name : null;
    $('#flightInfo').innerHTML = this.auto
      ? `Autopilota → <b>${this.auto.name}</b>`
      : near.hole ? this.blackHoleInfo(near, dt)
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
