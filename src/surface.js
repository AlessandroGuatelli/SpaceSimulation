// Esplorazione a piedi in 3D: terreno, acqua, cielo, piante e animali.
import * as THREE from 'three';
import { makeAnimal, plantGeometry, plantMaterial } from './creatures.js';
import { STARS, skyColor } from './planetgen.js';
import { starfield, sprite } from './visuals.js';
import { portrait } from './creatures.js';
import { makeShip } from './ship-model.js';
import { Weather } from './weather.js';
import { Outpost } from './outpost.js';
import { random } from './data.js';
import { input, axis, takeLook } from './input.js';

const $ = (s) => document.querySelector(s);
const SIZE = 600, HALF = SIZE / 2, EDGE = 270;

function noise2(seed) {
  const h = (x, y) => {
    let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ seed;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const f = (t) => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t;
  return (x, y) => {
    const X = Math.floor(x), Y = Math.floor(y), u = f(x - X), v = f(y - Y);
    return mix(mix(h(X, Y), h(X + 1, Y), u), mix(h(X, Y + 1), h(X + 1, Y + 1), u), v);
  };
}

export class Surface {
  constructor(renderer, progress, sound) {
    this.renderer = renderer;
    this.progress = progress;
    this.sound = sound;
    this.camera = new THREE.PerspectiveCamera(70, 1, 0.1, 6000);
    this.pos = new THREE.Vector3();
  }

  resize(w, h) {
    this.camera.aspect = w / h;
    this.camera.fov = w < h ? 85 : 70;
    this.camera.updateProjectionMatrix();
  }

  height(x, z) {
    const n = this.noise, m = this.noise2;
    let h = 0, a = 1, f = 1 / 130;
    for (let i = 0; i < 5; i++) { h += a * (n(x * f, z * f) - 0.5); a *= 0.48; f *= 2.15; }
    const ridge = Math.max(0, m(x / 190 + 7, z / 190) - 0.52);
    let y = h * this.relief + ridge * ridge * this.relief * 5;
    for (const [cx, cz, r] of this.craters) {
      const d = Math.hypot(x - cx, z - cz) / r;
      if (d < 1.4) y += r * 0.22 * (d < 1 ? d * d - 0.8 : Math.exp(-((d - 1) ** 2) * 30) * 0.2);
    }
    return y;
  }

  load(planet) {
    this.dispose();
    const { physics: ph, params: p, flora, fauna } = planet;
    const known = planet.body;
    this.planet = planet;
    this.gravity = 9.81 * ph.gravity;
    const seed = p.seed + 11, r = random(seed);
    this.noise = noise2(seed);
    this.noise2 = noise2(seed * 7 + 1);
    this.relief = Math.min(60, 26 / Math.sqrt(ph.gravity));
    const barren = ph.pressure < 0.02;
    this.craters = barren ? Array.from({ length: 45 }, () => [(r() - 0.5) * SIZE, (r() - 0.5) * SIZE, 5 + r() ** 3 * 55]) : [];

    // livello del mare: copre la quota di superficie coperta d'acqua
    const liquid = ph.surfaceWater === 'liquida' || ph.surfaceWater === 'ghiacciata';
    const samples = [];
    for (let i = 0; i < 2500; i++) samples.push(this.height((r() - 0.5) * SIZE, (r() - 0.5) * SIZE));
    samples.sort((a, b) => a - b);
    this.sea = liquid && ph.water > 0.02 ? samples[Math.floor(Math.min(0.72, ph.water * 0.8) * (samples.length - 1))] : -1e9;
    this.frozen = ph.surfaceWater === 'ghiacciata';

    const scene = (this.scene = new THREE.Scene());
    const sky = new THREE.Color(...skyColor(ph, p.star).map((v) => v / 255));
    sky.convertSRGBToLinear();
    if (known === 'Marte') sky.set('#c99a74');
    if (known === 'Titano' || known === 'Venere') sky.set('#b98a45');
    this.sky = sky;

    // suolo colorato per quota, pendenza e vegetazione
    const palette = {
      Marte: ['#8a3f22', '#b5623a', '#c9845a'], Luna: ['#5c5c5e', '#8b8b8c', '#b3b2b0'], Mercurio: ['#5a534e', '#867b72', '#a89d92'],
      Venere: ['#4e3320', '#7d5432', '#9c7446'], Io: ['#8a7a20', '#c9b23a', '#d98a30'], Europa: ['#b9c7d4', '#e4eef5', '#9a8a7a'],
      Plutone: ['#8b7a6c', '#c9bcae', '#e8e2da'], Titano: ['#5a3f1e', '#8a622c', '#a57c40'], Ganimede: ['#6a6258', '#9a9288', '#c8c4bc'], Callisto: ['#3f3a35', '#655c52', '#9c948a'],
    };
    const [low, mid, high] = (palette[known] || (ph.temp > 400 ? ['#2a1a18', '#4a2a22', '#ff6a1a'] : ph.temp < -12 ? ['#aebccb', '#dfe8f0', '#ffffff'] : ph.water < 0.12 ? ['#a5673c', '#c2905a', '#d8b98a'] : ['#6b5a3e', '#7c6f52', '#8d877c'])).map((c) => new THREE.Color(c));
    const plant = flora.filter((s) => s.habitat !== 'mare').at(-1);
    const green = plant ? new THREE.Color(plant.color).multiplyScalar(0.8) : null;
    const seg = 300;
    const geo = new THREE.PlaneGeometry(SIZE, SIZE, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) pos.setY(i, this.height(pos.getX(i), pos.getZ(i)));
    geo.computeVertexNormals();
    const normal = geo.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), slope = 1 - normal.getY(i);
      const t = THREE.MathUtils.clamp((y + this.relief * 0.3) / (this.relief * 0.8), 0, 1);
      c.copy(low).lerp(mid, Math.min(1, t * 1.8));
      if (t > 0.55) c.lerp(high, (t - 0.55) * 2.2);
      if (green && ph.temp > -5) {
        const humid = this.noise2(x / 45, z / 45);
        c.lerp(green, THREE.MathUtils.clamp((humid - 0.28) * 3, 0, 0.92) * (1 - Math.min(1, slope * 5)) * (t < 0.7 ? 1 : 0.2));
      }
      if (slope > 0.18) c.lerp(low, Math.min(1, (slope - 0.18) * 3));
      if (this.sea > -1e8 && y < this.sea + 1.2) c.lerp(new THREE.Color(this.frozen ? '#dce8f2' : '#c4ac7c'), THREE.MathUtils.clamp((this.sea + 1.2 - y) / 1.2, 0, 1));
      if (ph.temp < 4 && y > this.relief * 0.25 && !barren) c.lerp(new THREE.Color('#f2f5fa'), 0.85);
      const grain = 0.86 + this.noise(x * 0.9, z * 0.9) * 0.28;
      col.set([c.r * grain, c.g * grain, c.b * grain], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const detail = this.detailTexture(seed);
    const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, map: detail, bumpMap: detail, bumpScale: 1.4, roughness: 0.96 }));
    ground.receiveShadow = true;
    scene.add(ground);

    // cielo e nebbia
    const star = new THREE.Color(STARS[p.star].color);
    this.sunDir = new THREE.Vector3(0.5, ph.locked ? 0.12 : 0.5, -0.7).normalize();
    const dome = new THREE.Mesh(new THREE.SphereGeometry(2500, 32, 24), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, transparent: true,
      uniforms: { sky: { value: sky }, sunColor: { value: star }, sunDir: { value: this.sunDir }, light: { value: 1 }, dusk: { value: 0 }, duskColor: { value: new THREE.Color() }, air: { value: Math.min(1, ph.pressure * 2 + (known === 'Marte' ? 0.8 : 0)) }, time: { value: 0 }, clouds: { value: ph.water > 0.05 ? Math.min(1, ph.pressure) : 0 } },
      vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `
        uniform vec3 sky, sunColor, sunDir; uniform float air, time, clouds, light, dusk; uniform vec3 duskColor; varying vec3 vD;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
        void main(){
          vec3 d = normalize(vD); float up = max(d.y, 0.0);
          vec3 c = mix(sky * 1.5 + vec3(0.04) * light, sky * 0.42, pow(up, 0.55));
          c = mix(c, duskColor, dusk * pow(1.0 - up, 4.0) * (0.45 + 0.55 * max(dot(d, sunDir), 0.0)));
          float s = max(dot(d, sunDir), 0.0);
          c += sunColor * (pow(s, 8.0) * 0.22 + pow(s, 200.0) * 0.6) * smoothstep(-0.1, 0.05, sunDir.y);
          if (clouds > 0.0 && d.y > 0.02) {
            vec2 q = d.xz / (d.y + 0.12) * 1.6 + time * 0.008;
            float k = 0.0, a = 0.55; for (int i = 0; i < 5; i++) { k += a * n(q); q *= 2.13; a *= 0.5; }
            vec3 cloud = mix((vec3(0.92) + sunColor * 0.12) * light, duskColor, dusk * 0.6);
            c = mix(c, cloud, clamp(smoothstep(0.55, 0.85, k / max(clouds, 1.0)) * clouds + max(clouds - 1.0, 0.0) * 1.5, 0.0, 1.0) * smoothstep(0.02, 0.2, d.y));
          }
          gl_FragColor = vec4(c, air * mix(0.55, 1.0, light));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.dome = dome;
    scene.background = new THREE.Color(0x02030a);
    this.stars = starfield(2800);
    scene.add(this.stars);
    dome.renderOrder = 1;
    scene.add(dome);
    if (!barren || known === 'Marte') scene.fog = new THREE.FogExp2(sky.clone().multiplyScalar(1.25), ph.pressure > 3 ? 0.012 : 0.0028 * Math.min(1.5, 0.5 + ph.pressure));

    const disc = sprite(star);
    disc.material.fog = false;
    disc.scale.setScalar(Math.max(60, Math.min(700, (220 * STARS[p.star].mass ** 0.8) / p.distance)));
    disc.position.copy(this.sunDir).multiplyScalar(2000);
    disc.renderOrder = 2;
    this.disc = disc;
    scene.add(disc);

    const hemi = new THREE.HemisphereLight(barren ? 0x444a55 : sky.clone().lerp(new THREE.Color(0xffffff), 0.5), low.clone().multiplyScalar(0.6), barren ? 0.35 : 1.1);
    scene.add(hemi);
    const sun = (this.sun = new THREE.DirectionalLight(star.clone().lerp(new THREE.Color(0xffffff), 0.5), ph.pressure > 3 ? 0.9 : 2.6));
    sun.castShadow = true;
    const touch = matchMedia('(pointer: coarse)').matches;
    sun.shadow.mapSize.set(touch ? 1024 : 2048, touch ? 1024 : 2048);
    Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 400 });
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.4;
    scene.add(sun, sun.target);

    this.water = null;
    if (this.sea > -1e8) {
      const w = new THREE.PlaneGeometry(SIZE * 4, SIZE * 4);
      w.rotateX(-Math.PI / 2);
      const waves = this.waveTexture(seed);
      this.water = new THREE.Mesh(w, new THREE.MeshStandardMaterial(this.frozen
        ? { color: 0xdcecf8, roughness: 0.35, metalness: 0.1 }
        : { color: new THREE.Color('#0e4a66').lerp(sky, 0.25), roughness: 0.12, metalness: 0.35, transparent: true, opacity: 0.84, normalMap: waves, normalScale: new THREE.Vector2(0.45, 0.45) }));
      this.water.position.y = this.sea;
      this.water.receiveShadow = true;
      scene.add(this.water);
    }

    // rocce
    const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: mid, roughness: 1, flatShading: true }), 420);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
    for (let i = 0; i < rocks.count; i++) {
      const x = (r() - 0.5) * 2 * EDGE, z = (r() - 0.5) * 2 * EDGE, s = 0.15 + r() ** 5 * 3.5;
      M.compose(new THREE.Vector3(x, this.height(x, z), z), Q.setFromEuler(E.set(r() * 6, r() * 6, r() * 6)), new THREE.Vector3(s, s * 0.65, s * (0.7 + r() * 0.6)));
      rocks.setMatrixAt(i, M);
    }
    rocks.castShadow = rocks.receiveShadow = true;
    scene.add(rocks);

    this.spawnPoint(r);
    this.species = [];
    this.animals = [];
    this.plants(flora, r);
    if (flora.some((f) => f.habitat !== 'mare')) this.meadow(flora, r);
    this.spawnAnimals(fauna, r);
    this.weather = new Weather({ scene, planet, sky, dome, hemi, sun, disc, sunDir: this.sunDir });
    this.outpost = new Outpost(this, this.progress, this.sound);
    this.park();
    this.found = new Set();
    this.total = flora.length + fauna.length;
    this.speed = 0;
    this.vy = 0;
    this.time = 0;
    this.callTimer = 3;
    this.cardTime = 0;
    this.anim = { t: 0, length: 6, dir: 1 };
    $('#found').hidden = true;
    this.counter();
  }

  detailTexture(seed) {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d'), r = random(seed + 2);
    g.fillStyle = '#d8d8d8';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 5000; i++) {
      const v = Math.floor(150 + r() * 105), s = 1 + r() ** 3 * 5;
      g.fillStyle = `rgb(${v},${v},${v})`;
      const x = r() * 256, y = r() * 256;
      for (const dx of [-256, 0, 256]) for (const dy of [-256, 0, 256]) { g.beginPath(); g.ellipse(x + dx, y + dy, s, s * 0.7, r(), 0, 7); g.fill(); }
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(110, 110);
    t.anisotropy = 8;
    return t;
  }

  waveTexture(seed) {
    const N = 256, c = document.createElement('canvas');
    c.width = c.height = N;
    const g = c.getContext('2d'), img = g.createImageData(N, N), r = random(seed + 4);
    const waves = Array.from({ length: 9 }, () => [Math.round((r() - 0.5) * 14) || 3, Math.round((r() - 0.5) * 14) || 2, r() * 6.28]);
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        let dx = 0, dy = 0;
        for (const [a, b, ph] of waves) {
          const k = Math.cos(((a * x + b * y) / N) * 6.2832 + ph) / Math.hypot(a, b);
          dx += a * k; dy += b * k;
        }
        img.data.set([128 + dx * 26, 128 + dy * 26, 255, 255], (y * N + x) * 4);
      }
    }
    g.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(160, 160);
    return t;
  }

  // Si atterra su un terreno asciutto, possibilmente in vista dell'acqua.
  spawnPoint(r) {
    let best = [0, 0], score = -Infinity;
    for (let i = 0; i < 400; i++) {
      const x = (r() - 0.5) * 260, z = (r() - 0.5) * 260, h = this.height(x, z);
      const s = this.sea > -1e8 ? (h > this.sea + 1.5 ? -Math.abs(h - this.sea - 4) : -1e6 + h) : -Math.abs(h) - Math.hypot(x, z) * 0.02;
      if (s > score) { score = s; best = [x, z]; }
    }
    this.pos.set(best[0], 0, best[1]);
    this.pos.y = Math.max(this.height(...best), this.sea) + 1.7;
    // guarda verso la direzione più bassa (di solito l'acqua)
    let low = Infinity;
    for (let a = 0; a < 6.28; a += 0.4) {
      const h = this.height(best[0] - Math.sin(a) * 45, best[1] - Math.cos(a) * 45);
      if (h < low) { low = h; this.yaw = a; }
    }
    this.look = -0.06;
    // qui resta parcheggiata l'astronave
    const x = this.pos.x - Math.sin(this.yaw + 0.3) * 14, z = this.pos.z - Math.cos(this.yaw + 0.3) * 14;
    this.pad = new THREE.Vector3(x, Math.max(this.height(x, z), this.sea) + 1.5, z);
  }

  plants(flora, r) {
    const touch = matchMedia('(pointer: coarse)').matches;
    for (const s of flora) {
      const sea = s.habitat === 'mare';
      if (sea && (this.sea < -1e8 || this.frozen)) continue;
      const big = s.form === 'albero' || s.form === 'conifera' || s.form === 'fungo';
      const n = Math.round((big ? 180 : s.form === 'erba' ? 1500 : 450) * (touch ? 0.55 : 1));
      const height = big ? THREE.MathUtils.clamp(s.height * 0.55, 3, 18) : THREE.MathUtils.clamp(s.height, 0.4, 2.2);
      const mesh = new THREE.InstancedMesh(plantGeometry(s), plantMaterial(), n);
      const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), spots = [];
      let placed = 0;
      for (let tries = 0; tries < n * 12 && placed < n; tries++) {
        // una parte delle piante cresce vicino al punto di atterraggio
        const near = tries % 3 === 0;
        const x = near ? this.pos.x + (r() - 0.5) * 120 : (r() - 0.5) * 2 * EDGE;
        const z = near ? this.pos.z + (r() - 0.5) * 120 : (r() - 0.5) * 2 * EDGE;
        const y = this.height(x, z);
        const wet = y < this.sea + 0.3;
        if (sea ? !(y < this.sea - 0.8 && y > this.sea - 9) : wet) continue;
        if (s.habitat === 'riva' && this.sea > -1e8 && y > this.sea + 5) continue;
        if (big && (this.noise2(x / 45, z / 45) < 0.4 || Math.hypot(x - this.pos.x, z - this.pos.z) < 11)) continue;
        // spiazzo libero per l'astronave e tra lei e il giocatore
        if (Math.hypot(x - this.pad.x, z - this.pad.z) < (big ? 13 : 5)) continue;
        const k = height * (0.65 + r() * 0.7);
        M.compose(new THREE.Vector3(x, y - 0.05, z), Q.setFromEuler(E.set((r() - 0.5) * 0.08, r() * 6.28, (r() - 0.5) * 0.08)), new THREE.Vector3(k, k, k));
        mesh.setMatrixAt(placed++, M);
        spots.push([x, z]);
      }
      mesh.count = placed;
      mesh.castShadow = big || s.form === 'succulenta';
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.species.push({ data: s, spots, reach: big ? 9 : 4, plant: true });
    }
  }

  // erba e fiori attorno al punto di atterraggio
  meadow(flora, r) {
    const color = new THREE.Color((flora.find((f) => f.habitat !== 'mare') || flora[0]).color);
    const blades = [];
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * 0.12, z = ((i * 7) % 5 - 2) * 0.1, h = 0.6 + (i % 3) * 0.2;
      blades.push(x - 0.04, 0, z, x + 0.04, 0, z, x + (i - 2) * 0.1, h, z + 0.08);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(blades, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(blades.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    const touch = matchMedia('(pointer: coarse)').matches;
    const scatter = (mesh, size, paint) => {
      const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
      let n = 0;
      for (let i = 0; i < mesh.count * 4 && n < mesh.count; i++) {
        const d = Math.sqrt(r()) * 70, a = r() * 6.28, x = this.pos.x + Math.cos(a) * d, z = this.pos.z + Math.sin(a) * d, y = this.height(x, z);
        if (y < this.sea + 0.5 || this.noise2(x / 45, z / 45) < 0.35) continue;
        const k = size * (0.6 + r() * 0.8);
        M.compose(new THREE.Vector3(x, y + (paint ? k * 3 : 0), z), Q.setFromAxisAngle(up, r() * 6.28), new THREE.Vector3(k, k, k));
        mesh.setMatrixAt(n, M);
        mesh.setColorAt(n, paint ? c.setHSL(r(), 0.75, 0.65) : c.copy(color).multiplyScalar(0.7 + r() * 0.6));
        n++;
      }
      mesh.count = n;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
    };
    scatter(new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 1 }), touch ? 2500 : 6000), 0.45);
    scatter(new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: 0.6 }), touch ? 200 : 500), 0.07, true);
  }

  park() {
    const { ship, flames } = makeShip();
    ship.scale.setScalar(2.2);
    ship.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    this.ship = ship;
    this.flames = flames;
    ship.position.copy(this.pad);
    ship.rotation.y = this.yaw + 1.9;
    this.scene.add(ship);
  }

  takeoff(done) {
    if (this.anim) return;
    this.anim = { t: 0, length: 3, dir: -1, done };
    this.sound?.jump();
  }

  // Discesa e partenza viste da fuori.
  animate(dt) {
    const a = this.anim;
    a.t = Math.min(a.length, a.t + dt);
    const k = a.dir > 0 ? 1 - a.t / a.length : a.t / a.length;
    this.ship.position.copy(this.pad);
    this.ship.position.y += 260 * k * k;
    for (const f of this.flames) f.scale.setScalar(k > 0.001 ? 0.9 + Math.random() * 0.3 : 0.001);
    const back = 16 + 14 * k, yaw = this.yaw + 0.35 * (1 - k);
    this.camera.position.set(this.pad.x + Math.sin(yaw) * back, this.ship.position.y + 3 + 22 * k, this.pad.z + Math.cos(yaw) * back);
    this.camera.position.y = Math.max(this.camera.position.y, this.height(this.camera.position.x, this.camera.position.z) + 2);
    this.camera.lookAt(this.ship.position);
    const fade = $('#fade');
    fade.style.background = `#${this.sky.clone().lerp(new THREE.Color(a.dir > 0 ? 0xffa050 : 0x000008), 0.5).getHexString()}`;
    fade.style.opacity = a.dir > 0 ? Math.max(0, 1 - a.t / 1.5) : Math.max(0, (a.t - 1.8) / 1.2);
    if (a.t >= a.length) {
      this.anim = null;
      for (const f of this.flames) f.scale.setScalar(0.001);
      fade.style.opacity = 0;
      a.done?.();
    }
  }

  ambience(dt) {
    const ph = this.planet.physics, air = Math.min(1, ph.pressure);
    const shore = this.sea > -1e8 && !this.frozen ? THREE.MathUtils.clamp(1 - (this.pos.y - this.sea - 1.7) / 14, 0, 1) : 0;
    this.sound?.set({ wind: air * (0.35 + this.weather.rain * 0.5), waves: shore * air, rain: this.weather.snow ? 0 : this.weather.rain, engine: this.anim ? 0.9 : 0 });
    if ((this.callTimer -= dt) > 0) return;
    this.callTimer = 1.5 + Math.random() * 5;
    const near = this.species.filter((s) => !s.plant).flatMap((s) => s.members.map((m) => [s.data, m.model.group.position.distanceTo(this.pos)])).filter(([, d]) => d < 45);
    if (!near.length) return;
    const [data, d] = near[Math.floor(Math.random() * near.length)];
    this.sound?.call(data.medium, Math.min(3, data.size), 0.12 * (1 - d / 45) * air);
  }

  spawnAnimals(fauna, r) {
    for (const a of fauna) {
      if (a.medium === 'mare' && (this.sea < -1e8 || this.frozen)) continue;
      const len = a.medium === 'terra' ? THREE.MathUtils.clamp(a.size, a.role === 'decompositore' ? 0.5 : 1.1, 4.5) : a.medium === 'aria' ? THREE.MathUtils.clamp(a.size * 3, 0.9, 3) : THREE.MathUtils.clamp(a.size, 1, 5);
      const species = { data: a, members: [], reach: a.medium === 'terra' ? 9 : 18 };
      const count = a.role === 'predatore' ? 3 : a.medium === 'aria' ? 10 : 8;
      for (let i = 0; i < count; i++) {
        const model = makeAnimal(a);
        model.group.scale.setScalar(len * (0.8 + r() * 0.4));
        let home = null;
        for (let t = 0; t < 80 && !home; t++) {
          const spread = i < 3 ? 60 : 2 * EDGE;
          const x = (i < 3 ? this.pos.x : 0) + (r() - 0.5) * spread, z = (i < 3 ? this.pos.z : 0) + (r() - 0.5) * spread;
          const h = this.height(x, z);
          if (a.medium === 'mare' ? h < this.sea - 2 : a.medium === 'aria' || h > this.sea + 0.5) home = new THREE.Vector3(x, h, z);
        }
        if (!home) continue;
        model.group.position.copy(home);
        this.scene.add(model.group);
        species.members.push({ model, dir: r() * 6.28, speed: (a.medium === 'aria' ? 6 : a.medium === 'mare' ? 2.5 : 1.3) * (0.6 + r() * 0.8), pause: r() * 4, phase: r() * 10, alt: 6 + r() * 14 });
      }
      this.species.push(species);
    }
  }

  moveAnimals(dt) {
    for (const sp of this.species) {
      if (sp.plant) continue;
      const a = sp.data;
      for (const m of sp.members) {
        const g = m.model.group, p = g.position;
        m.pause -= dt;
        if (m.pause < -5) m.pause = Math.random() * 4;
        const resting = a.medium === 'terra' && m.pause > 0;
        if (Math.random() < dt * 0.3) m.dir += (Math.random() - 0.5) * 1.8;
        let v = resting ? 0 : m.speed;
        if (v) {
          const nx = p.x + Math.sin(m.dir) * v * dt, nz = p.z + Math.cos(m.dir) * v * dt, h = this.height(nx, nz);
          const blocked = Math.abs(nx) > EDGE || Math.abs(nz) > EDGE || (a.medium === 'terra' && h < this.sea + 0.4) || (a.medium === 'mare' && h > this.sea - 1.2);
          if (blocked) { m.dir += Math.PI * (0.6 + Math.random() * 0.8); v = 0; }
          else { p.x = nx; p.z = nz; }
        }
        const floor = this.height(p.x, p.z);
        if (a.medium === 'terra') p.y = floor;
        else if (a.medium === 'aria') p.y = Math.max(floor, this.sea) + m.alt + Math.sin(this.time * 0.6 + m.phase) * 2;
        else p.y = Math.max(floor + 0.6, this.sea - 0.5 + Math.sin(this.time * 0.9 + m.phase) * 0.45);
        g.rotation.y = m.dir;
        m.model.animate(this.time + m.phase, v);
      }
    }
  }

  // Avvicinarsi a una specie la registra nel diario.
  scan() {
    for (const s of this.species) {
      if (this.found.has(s.data.name)) continue;
      const reach = s.reach * (1 + 0.6 * (this.progress?.level('scanner') || 0));
      const near = s.plant
        ? s.spots.some(([x, z]) => Math.hypot(x - this.pos.x, z - this.pos.z) < reach * 0.6)
        : s.members.some((m) => m.model.group.position.distanceTo(this.pos) < reach);
      if (!near) continue;
      this.found.add(s.data.name);
      const d = s.data, world = this.planet.name;
      const known = this.progress?.data.species[`${world}/${d.name}`];
      if (this.progress && !known) {
        this.progress.discover(world, { name: d.name, text: s.plant ? `${d.form} · ${d.habitat}` : `${d.role} · ${d.medium}`, img: portrait(d, !!s.plant) });
        this.progress.addMinerals(2);
        this.sound?.discover();
      }
      $('#found').hidden = false;
      $('#found').innerHTML = `<small>${known ? 'Già nel tuo diario' : 'Nuova specie scoperta'}</small><br><b>${d.name}</b><br>${s.plant ? `${d.form} · ${d.habitat}` : `${d.role} · ${d.medium}`}<br><small>${d.traits.slice(0, 2).join('; ')}</small>`;
      this.cardTime = 6;
      this.counter();
      break;
    }
  }

  counter() {
    const { name, physics: ph } = this.planet;
    $('#surfaceInfo').innerHTML = `<b>${name}</b> · ${Math.round(ph.temp)} °C · ${ph.gravity.toFixed(2)} g${this.total ? `<br>Specie scoperte ${this.found.size} / ${this.total}` : '<br>Nessuna forma di vita'}<br>Minerali ${this.progress?.data.minerals ?? 0}`;
  }

  update(dt) {
    this.time += dt;
    const day = this.weather.update(dt, this.time, this.camera.position);
    this.outpost.update(dt, this.time, day);
    this.moveAnimals(dt);
    this.ambience(dt);
    if (this.anim) {
      takeLook();
      this.animate(dt);
    } else this.walk(dt);
    this.dome.position.copy(this.camera.position);
    this.stars.position.copy(this.camera.position);
    this.stars.visible = this.weather.light < 0.6 || this.planet.physics.pressure < 0.6;
    this.disc.position.copy(this.sunDir).multiplyScalar(2000).add(this.camera.position);
    this.sun.target.position.copy(this.pos);
    this.sun.position.copy(this.pos).addScaledVector(this.sunDir, 160);
    if (this.water?.material.normalMap) this.water.material.normalMap.offset.set(this.time * 0.02, this.time * 0.013);
    this.renderer.render(this.scene, this.camera);
  }

  walk(dt) {
    const [lx, ly] = takeLook();
    this.yaw -= lx * 0.0045;
    this.look = THREE.MathUtils.clamp(this.look - ly * 0.004, -1.3, 1.3);
    const fwd = THREE.MathUtils.clamp(axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']) - input.y, -1, 1);
    const side = THREE.MathUtils.clamp(axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']) + input.x, -1, 1);
    const run = input.keys.ShiftLeft || input.keys.run ? 2.6 : 1;
    const floor = Math.max(this.height(this.pos.x, this.pos.z), this.frozen ? this.sea : this.sea - 0.9);
    const wading = !this.frozen && floor < this.sea;
    const v = 6 * run * (wading ? 0.45 : 1) * dt;
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    this.pos.x = THREE.MathUtils.clamp(this.pos.x + (-sin * fwd + cos * side) * v, -EDGE, EDGE);
    this.pos.z = THREE.MathUtils.clamp(this.pos.z + (-cos * fwd - sin * side) * v, -EDGE, EDGE);
    const ground = Math.max(this.height(this.pos.x, this.pos.z), this.frozen ? this.sea : this.sea - 0.9) + 1.7;
    const onGround = this.pos.y <= ground + 0.05;
    // il salto dipende dalla gravità del pianeta; tenendo premuto in alto si usa lo zaino a razzo
    const pack = this.progress?.level('zaino') || 0;
    if (input.keys.Space || input.keys.jump) {
      if (onGround) this.vy = 5.5;
      else this.vy = Math.min(9 + 4 * pack, this.vy + (this.gravity + 6 + 3 * pack) * dt);
    }
    this.vy -= this.gravity * dt;
    this.pos.y += this.vy * dt;
    if (this.pos.y <= ground) { this.pos.y = ground; this.vy = 0; }
    this.pos.y = Math.min(this.pos.y, ground + 45 + 40 * pack);

    const moving = Math.hypot(fwd, side) > 0.1 && onGround;
    this.camera.position.copy(this.pos);
    if (moving) this.camera.position.y += Math.sin(this.time * 9 * run ** 0.5) * 0.06;
    this.camera.rotation.set(this.look, this.yaw, 0, 'YXZ');
    this.scan();
    if ((this.cardTime -= dt) < 0) $('#found').hidden = true;
  }

  dispose() {
    this.scene?.traverse((o) => {
      o.geometry?.dispose();
      if (o.material && !o.isSprite) { o.material.map?.dispose(); o.material.normalMap?.dispose(); o.material.dispose(); }
    });
    this.scene = null;
  }
}
