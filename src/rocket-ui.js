// Schermata "Razzi": costruzione e volo.
import { Flight, ENGINES, TANKS, deltaV, DEFAULT_DESIGN, LANDER_DESIGN } from './rocket.js';
import { RocketScene } from './rocket3d.js';

const $ = (s) => document.querySelector(s);
const km = (m) => (!Number.isFinite(m) ? '∞' : Math.abs(m) < 2000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(m < 1e5 ? 1 : 0)} km`);
const options = (table, sel) => Object.entries(table).map(([k, v]) => `<option value="${k}"${k === sel ? ' selected' : ''}>${v.name}</option>`).join('');

export class RocketGame {
  constructor(renderer, progress, sound) {
    this.scene = new RocketScene(renderer);
    this.progress = progress;
    this.sound = sound;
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
    this.sound?.set({ engine: f.throttle > 0 && f.fuel > 0 && !f.dead ? 0.4 + f.throttle * 0.6 : 0, wind: f.w.atm ? Math.min(1, f.speeds().total / 700) * Math.max(0, 1 - f.alt / 50e3) : 0 });
    if (this.done.has('orbita')) this.progress?.flag('orbita');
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
    this.scene.draw(this.flight, this.inset || 0);
  }
}
