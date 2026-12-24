// Schermata "Razzi": costruzione, volo e disegno in 2D.
import { Flight, ENGINES, TANKS, deltaV, DEFAULT_DESIGN, LANDER_DESIGN } from './rocket.js';

const $ = (s) => document.querySelector(s);
const km = (m) => (!Number.isFinite(m) ? '∞' : Math.abs(m) < 2000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(m < 1e5 ? 1 : 0)} km`);
const options = (table, sel) => Object.entries(table).map(([k, v]) => `<option value="${k}"${k === sel ? ' selected' : ''}>${v.name}</option>`).join('');

export class RocketGame {
  constructor() {
    this.canvas = $('#rocketCanvas');
    this.g = this.canvas.getContext('2d');
    this.keys = {};
    this.warp = 1;
    this.auto = false;
    this.done = new Set();
    this.design = structuredClone(DEFAULT_DESIGN);
    this.buildPanel();
    this.load('launch');
    addEventListener('keydown', (e) => {
      this.keys[e.code] = true;
      if (this.active && e.code === 'Space') { e.preventDefault(); this.flight.stage(); }
      if (this.active && e.code === 'KeyP') this.flight.chute = !this.flight.chute;
    });
    addEventListener('keyup', (e) => { this.keys[e.code] = false; });
    for (const [id, code] of [['#rLeft', 'ArrowLeft'], ['#rRight', 'ArrowRight']]) {
      $(id).onpointerdown = () => { this.keys[code] = true; this.auto = false; };
      $(id).onpointerup = $(id).onpointerleave = () => { this.keys[code] = false; };
    }
    $('#rThrottle').oninput = (e) => { this.flight.throttle = e.target.value / 100; this.auto = false; };
    $('#rStage').onclick = () => this.flight.stage();
    $('#rChute').onclick = () => { this.flight.chute = !this.flight.chute; };
    $('#rAuto').onclick = () => { this.auto = !this.auto; };
    $('#rWarp').onclick = () => { this.warp = this.warp >= 50 ? 1 : this.warp === 1 ? 5 : this.warp === 5 ? 15 : 50; };
    $('#rReset').onclick = () => this.load(this.mode);
  }

  buildPanel() {
    const render = () => {
      const d = this.design, info = deltaV(d);
      $('#builder').innerHTML = `
        <label>Missione<select id="bMode">
          <option value="launch">Decollo dalla Terra</option>
          <option value="reentry">Rientro dall’orbita</option>
          <option value="landing">Allunaggio</option></select></label>
        ${d.stages.map((s, i) => `<div class="row"><b>Stadio ${i + 1}</b>
          <select data-i="${i}" data-k="engine">${options(ENGINES, s.engine)}</select>
          <select data-i="${i}" data-k="tank">${options(TANKS, s.tank)}</select></div>`).join('')}
        <div class="row"><button id="bAdd">+ stadio</button><button id="bDel">− stadio</button></div>
        <label>Carico utile (t)<input id="bPay" type="number" min="1" max="200" value="${d.payload / 1000}"></label>
        <p>Massa ${(info.mass / 1000).toFixed(0)} t · Δv ${Math.round(info.total)} m/s<br>
        Spinta/peso al decollo ${info.twr.toFixed(2)}${info.twr < 1.05 ? ' ⚠️ non si alza' : ''}<br>
        <small>Per l’orbita servono circa 9400 m/s.</small></p>`;
      $('#bMode').value = this.mode || 'launch';
      $('#bMode').onchange = (e) => { this.load(e.target.value); render(); };
      $('#builder').querySelectorAll('[data-i]').forEach((el) => {
        el.onchange = () => { d.stages[el.dataset.i][el.dataset.k] = el.value; this.load(this.mode); render(); };
      });
      $('#bAdd').onclick = () => { if (d.stages.length < 4) d.stages.push({ engine: 'vuoto', tank: 's' }); this.load(this.mode); render(); };
      $('#bDel').onclick = () => { if (d.stages.length > 1) d.stages.pop(); this.load(this.mode); render(); };
      $('#bPay').onchange = (e) => { d.payload = Math.max(1, Number(e.target.value) || 1) * 1000; this.load(this.mode); render(); };
    };
    this.renderPanel = render;
  }

  load(mode) {
    if (mode !== this.mode) {
      if (mode === 'landing') this.design = structuredClone(LANDER_DESIGN);
      else if (mode === 'reentry') this.design = { stages: [{ engine: 'leggero', tank: 's' }], payload: 3000 };
      else this.design = structuredClone(DEFAULT_DESIGN);
    }
    this.mode = mode;
    const f = new Flight(this.design, mode === 'landing' ? 'luna' : 'terra', mode);
    if (mode === 'reentry') Object.assign(f, { y: f.w.R + 120e3, vx: 7300, vy: -150, landed: false });
    this.flight = f;
    this.auto = false;
    this.warp = 1;
    this.trail = [];
    this.renderPanel();
    $('#rThrottle').value = 0;
  }

  objectives() {
    const f = this.flight;
    const list = [
      ['spazio', 'Supera i 100 km di quota', this.mode === 'launch' && f.maxAlt > 100e3],
      ['orbita', 'Entra in orbita attorno alla Terra', this.mode === 'launch' && f.orbited],
      ['rientro', 'Rientra dall’orbita e atterra col paracadute', this.mode === 'reentry' && f.landed && !f.dead],
      ['luna', 'Atterra dolcemente sulla Luna', this.mode === 'landing' && f.landed && !f.dead],
    ];
    for (const [id, , ok] of list) if (ok) this.done.add(id);
    return list.map(([id, t]) => `<li class="${this.done.has(id) ? 'ok' : ''}">${t}</li>`).join('');
  }

  update(dt) {
    const f = this.flight;
    if (this.keys.ArrowLeft) { f.pitch -= 0.9 * dt; this.auto = false; }
    if (this.keys.ArrowRight) { f.pitch += 0.9 * dt; this.auto = false; }
    if (this.keys.ArrowUp) { f.throttle = Math.min(1, f.throttle + dt); this.auto = false; }
    if (this.keys.ArrowDown) { f.throttle = Math.max(0, f.throttle - dt); this.auto = false; }
    let t = dt * this.warp;
    while (t > 0) {
      const h = Math.min(0.05, t);
      if (this.auto) {
        if (this.mode === 'launch') { if (f.autopilot()) this.auto = false; }
        else if (this.mode === 'landing') this.autoLand();
        else this.autoReturn();
      }
      f.step(h);
      t -= h;
    }
    const last = this.trail.at(-1);
    if (!last || Math.hypot(f.x - last[0], f.y - last[1]) > 3000) {
      this.trail.push([f.x, f.y]);
      if (this.trail.length > 1500) this.trail.shift();
    }
    if (document.activeElement !== $('#rThrottle')) $('#rThrottle').value = f.throttle * 100;
    const o = f.orbit(), sp = f.speeds();
    $('#telemetry').innerHTML = `
      <b>${f.dead || (f.landed ? 'A terra' : 'In volo')}</b><br>
      Quota ${km(f.alt)}<br>Velocità ${Math.round(sp.total)} m/s<br>
      Verticale ${Math.round(sp.up)} · Orizzontale ${Math.round(sp.side)}<br>
      Apogeo ${km(o.apo)} · Perigeo ${km(o.peri)}<br>
      Carburante stadio ${Math.round(f.fuel * 100)}% · Stadi ${f.stages.length}<br>
      Calore ${Math.round(f.heat)}% · Paracadute ${f.chute ? 'aperto' : 'chiuso'}<br>
      Tempo ${Math.floor(f.t / 60)}:${String(Math.floor(f.t % 60)).padStart(2, '0')}`;
    $('#goals').innerHTML = this.objectives();
    $('#rWarp').textContent = `Tempo ×${this.warp}`;
    $('#rAuto').classList.toggle('on', this.auto);
    this.draw();
  }

  autoLand() {
    const f = this.flight, sp = f.speeds();
    const acc = ENGINES[f.stages[0].engine].thrust / f.mass;
    f.pitch = Math.max(-1.2, Math.min(1.2, -sp.side * 0.05));
    const want = -Math.max(3, f.alt / 30);
    f.throttle = f.landed ? 0 : Math.max(0, Math.min(1, (f.w.mu / f.w.R ** 2 + want - sp.up) / (acc * Math.cos(f.pitch))));
  }

  autoReturn() {
    const f = this.flight;
    f.throttle = 0;
    if (f.alt < 8000 && f.speeds().total < 400 && !f.landed) f.chute = true;
  }

  draw() {
    const c = this.canvas, g = this.g, f = this.flight;
    const dpr = Math.min(devicePixelRatio, 2);
    const W = innerWidth, full = innerHeight, H = full - (this.inset || 0);
    c.width = W * dpr; c.height = full * dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const R = f.w.R, alt = Math.max(0, f.alt);
    const sky = f.w.atm ? Math.max(0, 1 - alt / 70e3) : 0;
    g.fillStyle = `rgb(${5 + 100 * sky},${7 + 165 * sky},${15 + 220 * sky})`;
    g.fillRect(0, 0, W, full);
    g.fillStyle = `rgba(255,255,255,${0.7 * (1 - sky)})`;
    for (let i = 0; i < 160; i++) g.fillRect((i * 997) % W, (i * 613) % H, 1.5, 1.5);
    // il "su" locale è sempre in alto; lo zoom si allarga salendo
    const span = Math.max(300, alt * 3.2);
    const scale = (H * 0.8) / span, ang = Math.atan2(f.x, f.y);
    const cos = Math.cos(ang), sin = Math.sin(ang), r = R + f.alt;
    const tr = (x, y) => [W / 2 + (x * cos - y * sin) * scale, H * 0.62 - (x * sin + y * cos - r) * scale];
    // pianeta: un arco abbastanza fitto da restare liscio anche da vicino
    const half = Math.min(Math.PI, (2 * Math.max(W, full)) / (scale * R));
    const ring = (radius, color) => {
      g.beginPath();
      for (let i = 0; i <= 200; i++) {
        const a = ang - half + (2 * half * i) / 200;
        const [x, y] = tr(radius * Math.sin(a), radius * Math.cos(a));
        g.lineTo(x, y);
      }
      if (half < Math.PI) {
        g.lineTo(W * 2, full * 3);
        g.lineTo(-W, full * 3);
      }
      g.closePath();
      g.fillStyle = color;
      g.fill();
    };
    if (f.w.atm) ring(R + f.w.atm, 'rgba(90,170,255,.13)');
    ring(R, f.w.color);
    if (f.w.atm && alt < 30e3) {
      g.fillStyle = '#c8c8c8';
      const [px, py] = tr(0, R);
      g.fillRect(px - 20, py, 40, 6);
    }
    g.strokeStyle = '#7dffb0';
    g.beginPath();
    for (const [x, y] of this.trail) g.lineTo(...tr(x, y));
    g.stroke();
    // razzo
    g.save();
    g.translate(W / 2, H * 0.62);
    g.rotate(f.pitch);
    const n = f.stages.length, len = 22 + 16 * n;
    if (f.throttle > 0 && f.stages[0].fuel > 0 && !f.dead) {
      g.fillStyle = '#ffb030';
      g.beginPath(); g.moveTo(-5, 0); g.lineTo(0, 16 + Math.random() * 30 * f.throttle); g.lineTo(5, 0); g.fill();
    }
    g.fillStyle = f.dead ? '#663322' : '#eeeeee';
    g.fillRect(-6, -len + 12, 12, len - 12);
    g.fillStyle = '#d8483a';
    g.beginPath(); g.moveTo(-6, -len + 12); g.lineTo(0, -len); g.lineTo(6, -len + 12); g.fill();
    g.fillStyle = '#222';
    for (let i = 1; i < n; i++) g.fillRect(-6, -16 * i, 12, 2);
    if (f.heat > 5) { g.fillStyle = `rgba(255,120,20,${f.heat / 130})`; g.beginPath(); g.arc(0, -len / 2, len * 0.7, 0, 7); g.fill(); }
    g.restore();
    if (f.chute) {
      g.fillStyle = '#ff8844';
      g.beginPath(); g.arc(W / 2, H * 0.62 - len - 34, 30, Math.PI, 0); g.fill();
      g.strokeStyle = '#fff';
      for (const dx of [-30, 30]) { g.beginPath(); g.moveTo(W / 2 + dx, H * 0.62 - len - 34); g.lineTo(W / 2, H * 0.62 - len); g.stroke(); }
    }
  }
}
