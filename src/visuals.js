// Aspetto realistico dei corpi celesti, condiviso da tutte le scene 3D.
import * as THREE from 'three';
import earth from '../assets/earth.jpg';
import earthNight from '../assets/earth-night.jpg';
import earthClouds from '../assets/earth-clouds.jpg';
import earthWater from '../assets/earth-water.jpg';
import sunMap from '../assets/sun.jpg';
import mercury from '../assets/mercury.jpg';
import venus from '../assets/venus.jpg';
import moon from '../assets/moon.jpg';
import mars from '../assets/mars.jpg';
import jupiter from '../assets/jupiter.jpg';
import saturn from '../assets/saturn.jpg';
import uranus from '../assets/uranus.jpg';
import neptune from '../assets/neptune.jpg';
import pluto from '../assets/pluto.jpg';
import { random } from './data.js';

const MAPS = { Terra: earth, Sole: sunMap, Mercurio: mercury, Venere: venus, Luna: moon, Marte: mars, Giove: jupiter, Saturno: saturn, Urano: uranus, Nettuno: neptune, Plutone: pluto };
const AIR = { Terra: [0x4d9bff, 1.1], Venere: [0xffd28a, 1], Marte: [0xff9a66, 0.55], Giove: [0xe8c9a0, 0.5], Saturno: [0xf0dcaa, 0.45], Urano: [0x9fe8f0, 0.7], Nettuno: [0x5b83ff, 0.8] };

const loader = new THREE.TextureLoader();
const cache = new Map();
export function texture(url, color = true) {
  if (!cache.has(url)) {
    const t = loader.load(url);
    if (color) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    cache.set(url, t);
  }
  return cache.get(url);
}
export const mapFor = (name) => {
  const key = Object.keys(MAPS).find((k) => name === k || name.startsWith(`${k} (`));
  return key && MAPS[key] ? texture(MAPS[key]) : null;
};

export function canvasTexture(w, h, draw, color = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export const glowTexture = canvasTexture(256, 256, (g) => {
  const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.18, 'rgba(255,255,255,.55)');
  gr.addColorStop(0.45, 'rgba(255,255,255,.14)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 256, 256);
});
export const sprite = (color, opacity = 1) => new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, color, opacity, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));

// Alone atmosferico: visibile sul bordo e solo dal lato illuminato.
export function atmosphere(color, strength = 1, sunDir = new THREE.Vector3(1, 0, 0)) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color(color) }, strength: { value: strength }, sunDir: { value: sunDir } },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 vN; varying vec3 vV;
      void main(){
        vec4 w = modelMatrix * vec4(position, 1.0);
        vN = normalize(mat3(modelMatrix) * normal); vV = cameraPosition - w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `
      #include <logdepthbuf_pars_fragment>
      uniform vec3 color; uniform float strength; uniform vec3 sunDir; varying vec3 vN; varying vec3 vV;
      void main(){
        #include <logdepthbuf_fragment>
        float d = -dot(normalize(vN), normalize(vV));
        float rim = pow(smoothstep(0.0, 0.45, d), 2.2);
        float day = smoothstep(-0.25, 0.5, dot(normalize(vN), sunDir));
        gl_FragColor = vec4(color, rim * day * strength);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(1.09, 64, 48), mat);
}

// La Terra mostra le luci delle città sul lato in ombra.
function earthMaterial(sunDir) {
  const mat = new THREE.MeshStandardMaterial({
    map: texture(earth), roughnessMap: null, roughness: 0.75, metalness: 0.05,
    emissiveMap: texture(earthNight), emissive: new THREE.Color(0xffffff), emissiveIntensity: 1.4,
  });
  mat.onBeforeCompile = (s) => {
    s.uniforms.sunDir = { value: sunDir };
    s.uniforms.water = { value: texture(earthWater, false) };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorldN;')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvWorldN = normalize(mat3(modelMatrix) * objectNormal);');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorldN; uniform vec3 sunDir; uniform sampler2D water;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.28, texture2D(water, vMapUv).r);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float night = smoothstep(0.1, -0.2, dot(normalize(vWorldN), sunDir));
        totalEmissiveRadiance = max(totalEmissiveRadiance - vec3(0.035), 0.0) * night;`);
  };
  return mat;
}

function ringTexture(seed, tint) {
  return canvasTexture(1024, 4, (g, w, h) => {
    const r = random(seed);
    for (let x = 0; x < w; x++) {
      const u = x / w;
      let a = 0.35 + 0.5 * Math.sin(u * 40) * Math.sin(u * 97) + r() * 0.3;
      if (u > 0.62 && u < 0.69) a = 0.03; // divisione di Cassini
      a *= Math.min(1, u * 8) * Math.min(1, (1 - u) * 10);
      const k = 0.75 + r() * 0.35;
      g.fillStyle = `rgba(${tint.map((v) => Math.round(v * k)).join(',')},${Math.max(0, a)})`;
      g.fillRect(x, 0, 1, h);
    }
  });
}

export function rings(name, tint = [225, 205, 170], faint = false) {
  const geo = new THREE.RingGeometry(1.25, 2.35, 160, 1);
  const p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (Math.hypot(p.getX(i), p.getY(i)) - 1.25) / 1.1, 0.5);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: ringTexture(name.length + 3, tint), side: THREE.DoubleSide, transparent: true, opacity: faint ? 0.25 : 0.92, depthWrite: false }));
  m.rotation.x = -Math.PI / 2 + 0.45;
  return m;
}

// Superficie inventata per i mondi senza foto.
export function proceduralSurface(b) {
  const r = random([...b.name].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) | 0, 7));
  return canvasTexture(1024, 512, (g, w, h) => {
    g.fillStyle = b.color;
    g.fillRect(0, 0, w, h);
    const blob = (x, y, rx, ry, color) => {
      g.fillStyle = color;
      for (const dx of [-w, 0, w]) { g.beginPath(); g.ellipse(x + dx, y, rx, ry, 0, 0, 7); g.fill(); }
    };
    if (b.radiusKm > 20000 && b.kind !== 'star') {
      for (let y = 0; y < h; y += 3 + r() * 16) {
        g.fillStyle = r() < 0.5 ? `rgba(255,245,225,${r() * 0.3})` : `rgba(80,45,30,${r() * 0.3})`;
        g.fillRect(0, y, w, 3 + r() * 24);
      }
      for (let i = 0; i < 500; i++) blob(r() * w, r() * h, 6 + r() * 40, 1 + r() * 3, `rgba(255,255,255,${r() * 0.12})`);
    } else {
      for (let i = 0; i < 2600; i++) {
        const s = 1 + r() ** 4 * 40;
        blob(r() * w, r() * h, s * 1.3, s, r() < 0.5 ? `rgba(0,0,0,${r() * 0.2})` : `rgba(255,255,255,${r() * 0.14})`);
      }
    }
  });
}

/** Un pianeta completo di raggio 1. `spin` va ruotato per l'animazione. */
export function makePlanet(b, sunDir = new THREE.Vector3(1, 0, 0)) {
  const group = new THREE.Group(), spin = new THREE.Group();
  group.add(spin);
  const geo = new THREE.SphereGeometry(1, 96, 64);
  const map = b.map || mapFor(b.name) || proceduralSurface(b);
  const isEarth = b.name === 'Terra';
  const mesh = new THREE.Mesh(geo, isEarth ? earthMaterial(sunDir) : new THREE.MeshStandardMaterial({ map, roughness: 0.95, metalness: 0 }));
  spin.add(mesh);
  let clouds = null;
  if (isEarth) {
    clouds = new THREE.Mesh(new THREE.SphereGeometry(1.012, 96, 64), new THREE.MeshStandardMaterial({ color: 0xffffff, alphaMap: texture(earthClouds, false), transparent: true, depthWrite: false, roughness: 1 }));
    spin.add(clouds);
  }
  const air = b.air || AIR[b.name];
  if (air) group.add(atmosphere(air[0], air[1], sunDir));
  if (b.rings) group.add(rings(b.name, b.radiusKm > 40000 ? [222, 200, 160] : [150, 190, 200], b.radiusKm < 40000));
  return { group, spin, mesh, clouds };
}

// Cielo stellato con la fascia della Via Lattea.
export function starfield(R = 1e5) {
  const r = random(42), group = new THREE.Group();
  const cloud = (n, size, flat, light) => {
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const u = (r() * 2 - 1) * (flat < 1 ? flat * r() : 1), t = r() * Math.PI * 2, s = Math.sqrt(1 - u * u);
      pos.set([R * s * Math.cos(t), R * u, R * s * Math.sin(t)], i * 3);
      c.setHSL(r() < 0.6 ? 0.6 : 0.09, 0.5, light * (0.3 + r() ** 3 * 1.4));
      col.set([c.r, c.g, c.b], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return new THREE.Points(g, new THREE.PointsMaterial({ size, vertexColors: true, sizeAttenuation: false, transparent: true, depthWrite: false, fog: false }));
  };
  group.add(cloud(6000, 1.5, 1, 0.55));
  const band = cloud(16000, 1.1, 0.2, 0.22);
  band.rotation.set(1.05, 0, 0.4);
  group.add(band);
  const haze = new THREE.Group();
  for (let i = 0; i < 46; i++) {
    const t = r() * Math.PI * 2, s = sprite([0x33406a, 0x4a3560, 0x5a4a40][i % 3], 0.07);
    s.position.set(Math.cos(t), (r() - 0.5) * 0.12, Math.sin(t)).setLength(R * 0.92);
    s.scale.setScalar(R * (0.18 + r() * 0.3));
    haze.add(s);
  }
  haze.rotation.copy(band.rotation);
  group.add(haze);
  group.traverse((o) => { o.frustumCulled = false; });
  return group;
}

// Immagini per le schede del menu.
export const ART = { earth, saturn, sun: sunMap };
