// Schermata "Pianeti": globo, paesaggio, scheda scientifica, flora e fauna.
import { STARS, randomParams, generate, surfaceMap, skyColor } from './planetgen.js';
import { random } from './data.js';

const $ = (s) => document.querySelector(s);
const fmt = (n, d = 1) => n.toLocaleString('it-IT', { maximumFractionDigits: d });
const css = (c) => `rgb(${c.map(Math.round).join(',')})`;

// ---------- disegni di piante e animali (origine = base, unità = altezza) ----------
function drawPlant(g, s, h, t = 0) {
  const r = random(s.shape), sway = Math.sin(t + s.shape) * 0.02 * h;
  g.lineCap = 'round';
  const dot = (x, y, rx, ry, color, a = 0) => { g.fillStyle = color; g.beginPath(); g.ellipse(x, y, rx, ry, a, 0, 7); g.fill(); };
  const line = (x0, y0, x1, y1, w, color) => { g.strokeStyle = color; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2 + sway, (y0 + y1) / 2, x1, y1); g.stroke(); };
  const trunk = '#6b4a35';
  if (s.form === 'albero') {
    line(0, 0, sway, -h * 0.65, h * (s.height < 12 ? 0.1 : 0.05), trunk);
    for (let i = 0; i < 4; i++) {
      const x = (r() - 0.5) * h * 0.5 + sway, y = -h * (0.6 + r() * 0.3);
      line(sway, -h * 0.5, x, y, h * 0.02, trunk);
      dot(x, y, h * (0.12 + r() * 0.12), h * (0.08 + r() * 0.1), s.color);
    }
  } else if (s.form === 'fungo') {
    line(0, 0, sway, -h * 0.7, h * 0.12, '#cbb9a4');
    dot(sway, -h * 0.72, h * 0.42, h * 0.18, s.color);
    for (let i = 0; i < 6; i++) dot(sway + (r() - 0.5) * h * 0.55, -h * (0.7 + r() * 0.12), h * 0.03, h * 0.02, '#f2e8d0');
  } else if (s.form === 'succulenta') {
    for (const [x, k] of [[0, 1], [-0.22, 0.55], [0.24, 0.65]]) {
      line(x * h, 0, x * h, -h * k, h * 0.16, s.color);
      dot(x * h, -h * k - h * 0.05, h * 0.04, h * 0.04, '#e8d060');
    }
  } else if (s.form === 'cuscino') {
    for (let i = 0; i < 14; i++) dot((r() - 0.5) * h * 2, -r() * h * 0.45, h * 0.3, h * 0.28, s.color);
    for (let i = 0; i < 8; i++) dot((r() - 0.5) * h * 2, -h * (0.3 + r() * 0.4), h * 0.07, h * 0.07, '#f0d8e8');
  } else { // erba e alghe
    const n = s.form === 'alga' ? 5 : 11;
    for (let i = 0; i < n; i++) {
      const x = (i / n - 0.5) * h * 0.8, top = -h * (0.5 + r() * 0.5), bend = (r() - 0.5) * h * 0.4 + sway * 4;
      line(x, 0, x + bend, top, h * (s.form === 'alga' ? 0.07 : 0.03), s.color);
      if (s.form === 'alga') dot(x + bend, top, h * 0.06, h * 0.1, s.color);
    }
  }
}

function drawAnimal(g, a, size, t = 0) {
  const r = random(a.shape), c = a.color, L = size;
  const dot = (x, y, rx, ry, color, ang = 0) => { g.fillStyle = color; g.beginPath(); g.ellipse(x, y, Math.abs(rx), Math.abs(ry), ang, 0, 7); g.fill(); };
  const limb = (pts, w) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
  const eye = (x, y, k = 0.045) => { dot(x, y, L * k, L * k, '#fff'); dot(x + L * k * 0.3, y, L * k * 0.55, L * k * 0.55, '#111'); };
  if (a.medium === 'mare') {
    const wag = Math.sin(t * 4 + a.shape) * L * 0.1, fat = 0.14 + r() * 0.1;
    g.fillStyle = c;
    g.beginPath(); g.moveTo(-L * 0.35, 0); g.lineTo(-L * 0.62, -L * 0.18 + wag); g.lineTo(-L * 0.62, L * 0.18 + wag); g.fill();
    dot(0, 0, L * 0.45, L * fat, c);
    g.beginPath(); g.moveTo(-L * 0.1, -L * fat * 0.8); g.lineTo(-L * 0.02, -L * (fat + 0.16)); g.lineTo(L * 0.14, -L * fat * 0.8); g.fill();
    eye(L * 0.28, -L * 0.04);
    if (a.role === 'filtratore') for (let i = 0; i < 5; i++) limb([[L * 0.4, L * 0.03], [L * 0.55, L * (-0.08 + i * 0.05)]], L * 0.012);
    else limb([[L * 0.3, L * 0.07], [L * 0.45, L * 0.03]], L * 0.02);
  } else if (a.medium === 'aria') {
    const flap = Math.sin(t * 9 + a.shape);
    for (const side of [-1, 1]) dot(side * L * 0.28, -L * 0.1 * flap, L * 0.3, L * 0.09, 'rgba(230,235,255,.75)', -side * 0.5 * flap);
    dot(0, 0, L * 0.22, L * 0.13, c);
    dot(L * 0.22, -L * 0.04, L * 0.1, L * 0.1, c);
    eye(L * 0.25, -L * 0.06, 0.035);
  } else if (a.role === 'decompositore') {
    for (let i = 0; i < 6; i++) dot(L * (i * 0.16 - 0.4), -L * (0.12 + 0.05 * Math.sin(t * 3 + i)), L * 0.11, L * 0.11, c);
    eye(L * 0.43, -L * 0.17);
    limb([[L * 0.45, -L * 0.2], [L * 0.55, -L * 0.36]], L * 0.015);
  } else {
    const legs = a.legs / 2, body = -L * (a.legs === 2 ? 0.45 : 0.34);
    for (let i = 0; i < legs; i++) {
      const x = legs === 1 ? 0 : L * (-0.28 + (0.52 * i) / (legs - 1)), step = Math.sin(t * 5 + i * 2) * L * 0.06;
      for (const d of [-0.04, 0.04]) limb([[x + L * d, body], [x + L * (d + 0.07) + step * Math.sign(d), body / 2], [x + L * d + step * Math.sign(d), 0]], L * 0.045);
    }
    dot(0, body, L * 0.4, L * (0.14 + r() * 0.09), c);
    const hx = L * 0.46, hy = body - L * (a.role === 'erbivoro' ? 0.2 : 0.06);
    limb([[L * 0.28, body], [hx, hy]], L * 0.09);
    dot(hx, hy, L * 0.13, L * 0.1, c);
    eye(hx + L * 0.04, hy - L * 0.03);
    limb([[-L * 0.35, body], [-L * 0.6, body - L * (r() * 0.3)]], L * 0.035);
    if (a.role === 'predatore') for (let i = 0; i < 3; i++) limb([[hx + L * (0.05 + i * 0.03), hy + L * 0.05], [hx + L * (0.06 + i * 0.03), hy + L * 0.1]], L * 0.012);
    else for (const d of [-0.04, 0.05]) limb([[hx + L * d, hy - L * 0.08], [hx + L * (d * 2), hy - L * 0.2]], L * 0.025);
  }
}

export class PlanetLab {
  constructor() {
    this.canvas = $('#planetCanvas');
    this.g = this.canvas.getContext('2d');
    this.mode = 'globe';
    this.spin = 0; this.tiltView = 0.35; this.t = 0;
    this.globe = document.createElement('canvas');
    let drag = null;
    this.canvas.addEventListener('pointerdown', (e) => { drag = [e.clientX, e.clientY]; });
    addEventListener('pointerup', () => { drag = null; });
    this.canvas.addEventListener('pointermove', (e) => {
      if (!drag) return;
      this.spin -= (e.clientX - drag[0]) * 0.008;
      this.tiltView = Math.max(-1.3, Math.min(1.3, this.tiltView + (e.clientY - drag[1]) * 0.006));
      drag = [e.clientX, e.clientY];
    });
    for (const [k, v] of Object.entries(STARS)) $('#pStar').add(new Option(v.name, k));
    $('#pNew').onclick = () => this.load(randomParams(1 + Math.floor(Math.random() * 999999)));
    $('#pSeed').onchange = (e) => this.load(randomParams(Math.max(1, Math.floor(Number(e.target.value)) || 1)));
    $('#pLife').onclick = () => this.findLife();
    $('#pGlobe').onclick = () => this.setMode('globe');
    $('#pLand').onclick = () => this.setMode('land');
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
    const map = surfaceMap(this.planet);
    this.map = map;
    this.sliders();
    this.info();
  }

  setMode(mode) {
    this.mode = mode;
    $('#pGlobe').classList.toggle('on', mode === 'globe');
    $('#pLand').classList.toggle('on', mode === 'land');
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
    const cards = (list, kind, text) => list.map((s, i) => `<div class="card"><canvas data-${kind}="${i}" width="120" height="90"></canvas><div><b>${s.name}</b><br><small>${text(s)}</small></div></div>`).join('');
    $('#pInfo').innerHTML = `<b style="font-size:16px">${name}</b><br>${ph.type}<table>${rows.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</table>
      <h3>Vita</h3><p>${lv.text}</p>
      ${flora.length ? `<h3>Flora</h3>${cards(flora, 'plant', (s) => `${s.form} · ${s.habitat} · ${fmt(s.height)} m<br>${s.traits.join('; ')}`)}` : ''}
      ${fauna.length ? `<h3>Fauna</h3>${cards(fauna, 'animal', (s) => `${s.role} · ${s.medium} · ${fmt(s.size, 2)} m${s.legs ? ` · ${s.legs} zampe` : ''}<br>${s.traits.join('; ')}`)}` : ''}
      <p><small>La fisica usa formule semplificate. Flora e fauna sono ipotesi inventate a partire da quelle condizioni.</small></p>`;
    for (const c of $('#pInfo').querySelectorAll('canvas')) {
      const g = c.getContext('2d');
      if (c.dataset.plant !== undefined) {
        const s = flora[c.dataset.plant];
        g.translate(60, 84);
        drawPlant(g, s, s.form === 'cuscino' ? 34 : 70);
      } else {
        const a = fauna[c.dataset.animal];
        g.translate(58, a.medium === 'terra' ? 78 : 48);
        drawAnimal(g, a, 80);
      }
    }
  }

  drawGlobe(W, H) {
    const g = this.g, ph = this.planet.physics;
    const size = Math.round(Math.min(W, H) * (W < 720 ? 0.75 : 0.62) * Math.min(1.25, 0.6 + ph.radius * 0.4));
    const n = Math.min(size, 420), map = this.map;
    this.globe.width = this.globe.height = n;
    const gg = this.globe.getContext('2d'), img = gg.createImageData(n, n), out = img.data;
    const ct = Math.cos(this.tiltView), st = Math.sin(this.tiltView);
    for (let j = 0; j < n; j++) {
      const y = 1 - (2 * (j + 0.5)) / n;
      for (let i = 0; i < n; i++) {
        const x = (2 * (i + 0.5)) / n - 1, d = x * x + y * y;
        if (d > 1) continue;
        const z = Math.sqrt(1 - d);
        const wy = y * ct + z * st, wz = -y * st + z * ct;
        const lat = Math.asin(Math.max(-1, Math.min(1, wy)));
        let lon = Math.atan2(x, wz) + this.spin;
        lon = ((lon / (2 * Math.PI)) % 1 + 1) % 1;
        const k = (Math.min(map.height - 1, Math.floor((0.5 - lat / Math.PI) * map.height)) * map.width + Math.floor(lon * map.width)) * 4;
        const light = Math.max(0.06, -0.55 * x + 0.35 * y + 0.76 * z);
        const o = (j * n + i) * 4;
        out[o] = map.data[k] * light; out[o + 1] = map.data[k + 1] * light; out[o + 2] = map.data[k + 2] * light;
        out[o + 3] = 255 * Math.min(1, (1 - d) * n * 0.5);
      }
    }
    gg.putImageData(img, 0, 0);
    const cx = W / 2, cy = H / 2;
    if (ph.pressure > 0.03) {
      const sky = skyColor(ph, this.planet.params.star);
      const halo = g.createRadialGradient(cx, cy, size * 0.47, cx, cy, size * (0.52 + Math.min(0.1, ph.pressure * 0.03)));
      halo.addColorStop(0, `rgba(${sky.join(',')},.75)`);
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = halo;
      g.fillRect(0, 0, W, H);
    }
    g.drawImage(this.globe, cx - size / 2, cy - size / 2, size, size);
  }

  drawLand(W, H) {
    const g = this.g, { physics: ph, params: p, flora, fauna, life: lv } = this.planet;
    const horizon = H * 0.55, sky = skyColor(ph, p.star), t = this.t;
    const grad = g.createLinearGradient(0, 0, 0, horizon);
    grad.addColorStop(0, css(sky.map((v) => v * 0.45)));
    grad.addColorStop(1, css(sky.map((v) => Math.min(255, v * 1.15 + 15))));
    g.fillStyle = grad;
    g.fillRect(0, 0, W, horizon);
    // la stella appare tanto grande quanto è davvero dal pianeta
    const sun = Math.max(4, Math.min(90, (16 * STARS[p.star].mass ** 0.8) / p.distance));
    g.fillStyle = STARS[p.star].color;
    g.shadowColor = STARS[p.star].color; g.shadowBlur = sun * 1.5;
    g.beginPath(); g.arc(W * 0.72, H * (ph.locked ? 0.45 : 0.2), sun, 0, 7); g.fill();
    g.shadowBlur = 0;
    const r = random(p.seed + 5);
    const ground = ph.temp > 400 ? [60, 35, 30] : ph.surfaceWater === 'ghiacciata' ? [205, 220, 232] : ph.pressure === 0 ? [120, 115, 110] : p.seed % 2 ? [165, 112, 72] : [138, 125, 100];
    const soil = flora.length && ph.water > 0.2 ? ground.map((v, i) => (v + parseInt(flora.at(-1).color.slice(1 + i * 2, 3 + i * 2), 16)) / 2) : ground;
    // montagne: più alte dove la gravità è debole
    for (const [depth, shade] of [[1, 0.55], [0.55, 0.75]]) {
      g.fillStyle = css(ground.map((v, i) => v * shade + sky[i] * (1 - shade) * 0.7));
      g.beginPath(); g.moveTo(0, horizon);
      for (let x = 0; x <= W + 60; x += 60) g.lineTo(x, horizon - (r() * 110 + 10) * depth / Math.sqrt(ph.gravity));
      g.lineTo(W, horizon); g.fill();
    }
    g.fillStyle = css(soil.map((v) => v * 0.85));
    g.fillRect(0, horizon, W, innerHeight - horizon);
    const sea = ph.water > 0.02 && ph.surfaceWater === 'liquida';
    const shore = sea ? W * (1 - Math.min(0.9, Math.max(0.12, ph.water))) : W;
    if (sea) {
      g.fillStyle = css(sky.map((v, i) => v * 0.35 + [10, 60, 100][i] * 0.65));
      g.beginPath(); g.moveTo(shore + 40, horizon);
      g.quadraticCurveTo(shore - 60, H * 0.75, shore + 20, H); g.lineTo(W, H); g.lineTo(W, horizon); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.25)';
      for (let i = 0; i < 40; i++) {
        const y = horizon + 8 + r() * (H - horizon), x = shore + 30 + r() * (W - shore) + Math.sin(t + i) * 6;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + 20, y); g.stroke();
      }
    } else {
      for (let i = 0; i < 90; i++) {
        const y = horizon + r() * (H - horizon), s = 2 + ((y - horizon) / H) * 30 * r();
        g.fillStyle = css(ground.map((v) => v * (0.55 + r() * 0.3)));
        g.beginPath(); g.ellipse(r() * W, y, s * 1.6, s, 0, 0, 7); g.fill();
      }
    }
    const scale = (m) => Math.max(8, 26 * Math.sqrt(m) + 6); // le misure sono compresse per starci
    const things = [];
    const q = random(p.seed + 77);
    for (const s of flora) {
      const wet = s.habitat === 'mare';
      if (wet && !sea) continue;
      for (let i = 0; i < (s.form === 'albero' || s.form === 'fungo' ? 5 : 9); i++) {
        const y = horizon + 12 + q() ** 1.3 * (H - horizon - 20);
        const x = wet ? shore + 80 + q() * Math.max(1, W - shore - 100) : q() * Math.max(60, shore - 30);
        things.push({ y, draw: () => { g.translate(x, y); drawPlant(g, s, scale(s.height) * (0.4 + (y - horizon) / (H - horizon)), t); } });
      }
    }
    for (const [k, a] of fauna.entries()) {
      for (let i = 0; i < (a.role === 'predatore' ? 1 : 3); i++) {
        const wet = a.medium === 'mare';
        if (wet && !sea) continue;
        const lo = wet ? shore + 60 : 0, span = Math.max(80, wet ? W - shore - 80 : a.medium === 'aria' ? W : shore - 40);
        const speed = (a.medium === 'aria' ? 40 : 14) * (0.5 + q()), phase = q() * span * 2;
        // avanti e indietro nella propria zona
        const u = (phase + t * speed) % (span * 2), forward = u < span;
        const x = lo + (forward ? u : span * 2 - u);
        const y = a.medium === 'aria' ? H * (0.22 + q() * 0.25) + Math.sin(t * 2 + i + k) * 14 : horizon + 30 + q() * (H - horizon - 50);
        const size = scale(a.size) * 1.3;
        things.push({ y: a.medium === 'aria' ? 1e6 : y, draw: () => { g.translate(x, y); g.scale(forward ? 1 : -1, 1); drawAnimal(g, a, size, t); } });
      }
    }
    for (const o of things.sort((a, b) => a.y - b.y)) { g.save(); o.draw(); g.restore(); }
    if (lv.level < 3) {
      g.fillStyle = 'rgba(0,0,0,.45)';
      g.fillRect(W / 2 - 170, H * 0.36, 340, 28);
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '13px system-ui';
      g.fillText(lv.level ? 'La vita qui è solo microscopica o primitiva.' : 'Nessuna forma di vita visibile.', W / 2, H * 0.36 + 19);
    }
  }

  update(dt) {
    this.t += dt;
    this.spin += dt * 0.12;
    const c = this.canvas, dpr = Math.min(devicePixelRatio, 2);
    const W = innerWidth, full = innerHeight, H = full - (this.inset || 0);
    if (c.width !== W * dpr || c.height !== full * dpr) {
      c.width = W * dpr; c.height = full * dpr;
    }
    this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.g.fillStyle = '#03040a';
    this.g.fillRect(0, 0, W, full);
    if (this.mode === 'globe') this.drawGlobe(W, H);
    else this.drawLand(W, H);
  }
}
