// Schermata "Pianeti": globo 3D, scheda scientifica, flora e fauna.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { STARS, randomParams, generate, surfaceMap, skyColor, realWorld } from './planetgen.js';
import { makePlanet, starfield, sprite } from './visuals.js';
import { portrait } from './creatures.js';
import { shiftView } from './render.js';

const $ = (s) => document.querySelector(s);
const fmt = (n, d = 1) => n.toLocaleString('it-IT', { maximumFractionDigits: d });
const css = (c) => `rgb(${c.map(Math.round).join(',')})`;

export class PlanetLab {
  constructor(renderer) {
    this.renderer = renderer;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.1, 1e4);
    this.camera.position.set(0, 0.7, 4.2);
    this.controls = new OrbitControls(this.camera, renderer.domElement);
    this.controls.enabled = false;
    this.controls.enableDamping = true;
    this.controls.enablePan = false;
    this.controls.minDistance = 1.6;
    this.controls.maxDistance = 9;
    this.sunDir = new THREE.Vector3(-0.7, 0.35, 0.62).normalize();
    this.scene.add(starfield(3000), new THREE.AmbientLight(0x8899bb, 0.12));
    this.light = new THREE.DirectionalLight(0xffffff, 2.8);
    this.light.position.copy(this.sunDir);
    this.scene.add(this.light);
    for (const [k, v] of Object.entries(STARS)) $('#pStar').add(new Option(v.name, k));
    $('#pNew').onclick = () => this.load(randomParams(1 + Math.floor(Math.random() * 999999)));
    $('#pSeed').onchange = (e) => this.load(randomParams(Math.max(1, Math.floor(Number(e.target.value)) || 1)));
    $('#pLife').onclick = () => this.findLife();
    $('#pLand').onclick = () => this.onLand(this.planet);
    $('#pStar').onchange = (e) => this.change({ star: e.target.value, distance: +Math.sqrt(STARS[e.target.value].lum).toFixed(3) });
    // il cursore della distanza è relativo alla zona abitabile della stella
    $('#pDist').oninput = (e) => this.change({ distance: +(Math.sqrt(STARS[this.planet.params.star].lum) * 10 ** e.target.value).toFixed(3) });
    for (const [id, key, conv] of [['#pMass', 'mass', (v) => +(10 ** v).toFixed(2)], ['#pWater', 'water', Number], ['#pAir', 'pressure', (v) => +(v <= -1.5 ? 0 : 10 ** v).toFixed(2)]]) {
      $(id).oninput = (e) => this.change({ [key]: conv(e.target.value) });
    }
    this.load(randomParams(7));
  }

  findLife() {
    for (let i = 0; i < 500; i++) {
      const p = randomParams(1 + Math.floor(Math.random() * 999999));
      if (generate(p).life.level === 3) return this.load(p);
    }
  }

  change(patch) {
    clearTimeout(this.timer);
    this.pending = { ...(this.pending || this.planet.params), ...patch };
    this.timer = setTimeout(() => this.load(this.pending), 60);
  }

  load(params) {
    this.pending = null;
    this.planet = generate(params);
    const map = surfaceMap(this.planet, 1024, 512);
    const c = document.createElement('canvas');
    c.width = map.width; c.height = map.height;
    c.getContext('2d').putImageData(new ImageData(map.data, map.width, map.height), 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const ph = this.planet.physics;
    const air = ph.pressure > 0.03 ? [new THREE.Color(...skyColor(ph, params.star).map((v) => v / 255)), Math.min(1.3, 0.4 + ph.pressure)] : null;
    this.show({ name: this.planet.name, map: tex, air, radiusKm: 6371 * ph.radius, color: '#888' });
    this.sliders();
    this.info();
  }

  // Mondo vero del Sistema Solare, con le sue foto.
  loadReal(name, params) {
    this.planet = realWorld(name, [...name].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 999983, 7), params);
    this.show({ name, radiusKm: 6371, color: '#888' });
    this.sliders();
    this.info();
  }

  show(body) {
    if (this.globe) {
      this.scene.remove(this.globe.group);
      this.globe.group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
      this.oldMap?.dispose();
    }
    this.oldMap = body.map;
    this.globe = makePlanet(body, this.sunDir);
    this.scene.add(this.globe.group);
    this.light.color.set(STARS[this.planet.params.star].color).lerp(new THREE.Color(0xffffff), 0.6);
  }

  sliders() {
    const p = this.planet.params;
    $('#pSeed').value = p.seed;
    $('#pStar').value = p.star;
    $('#pDist').value = Math.log10(p.distance / Math.sqrt(STARS[p.star].lum));
    $('#pMass').value = Math.log10(p.mass);
    $('#pWater').value = p.water;
    $('#pAir').value = p.pressure ? Math.log10(p.pressure) : -1.5;
    $('#pValues').innerHTML = `Distanza ${fmt(p.distance, 3)} UA<br>Massa ${fmt(p.mass, 2)} Terre · Acqua ${Math.round(p.water * 100)}%<br>Pressione ${fmt(p.pressure, 2)} atm`;
  }

  info() {
    const { name, physics: ph, life: lv, flora, fauna } = this.planet;
    const rows = [
      ['Gravità', `${fmt(ph.gravity, 2)} g`], ['Raggio', `${fmt(ph.radius, 2)} Terre`], ['Temperatura media', `${Math.round(ph.temp)} °C`],
      ['Atmosfera', `${fmt(ph.pressure, 2)} atm`], ['Acqua', ph.surfaceWater], ['L’acqua bolle a', ph.boiling ? `${Math.round(ph.boiling)} °C` : '—'],
      ['Velocità di fuga', `${fmt(ph.escape)} km/s`], ['Giorno', ph.locked ? 'bloccato: un lato sempre al sole' : `${fmt(ph.day)} ore`],
      ['Anno', `${fmt(ph.year, 0)} giorni`], ['Inclinazione', `${Math.round(ph.tilt)}°`], ['Campo magnetico', ph.magnetic ? 'sì' : 'debole o assente'],
      ['Età', `${fmt(ph.age)} miliardi di anni`],
    ];
    const cards = (list, kind, text) => list.map((s) => `<div class="card"><img alt="" src="${portrait(s, kind === 'plant')}"><div><b>${s.name}</b><br><small>${text(s)}</small></div></div>`).join('');
    $('#pInfo').innerHTML = `<b style="font-size:16px">${name}</b><br>${ph.type}<table>${rows.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</table>
      <h3>Vita</h3><p>${lv.text}</p>
      ${flora.length ? `<h3>Flora</h3>${cards(flora, 'plant', (s) => `${s.form} · ${s.habitat} · ${fmt(s.height)} m<br>${s.traits.join('; ')}`)}` : ''}
      ${fauna.length ? `<h3>Fauna</h3>${cards(fauna, 'animal', (s) => `${s.role} · ${s.medium} · ${fmt(s.size, 2)} m${s.legs ? ` · ${s.legs} zampe` : ''}<br>${s.traits.join('; ')}`)}` : ''}
      <p><small>La fisica usa formule semplificate. Flora e fauna sono ipotesi inventate a partire da quelle condizioni.</small></p>`;
  }

  update(dt) {
    const cam = this.camera;
    cam.aspect = innerWidth / innerHeight;
    cam.fov = innerWidth < innerHeight ? 52 : 40;
    cam.updateProjectionMatrix();
    shiftView(cam, this.inset);
    this.controls.update();
    this.globe.spin.rotation.y += dt * 0.06;
    if (this.globe.clouds) this.globe.clouds.rotation.y += dt * 0.01;
    this.renderer.render(this.scene, cam);
  }
}
