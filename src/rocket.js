// Lancio, orbita, rientro e allunaggio in 2D. Unità SI.
export const WORLDS = {
  terra: { name: 'Terra', R: 6371e3, mu: 3.986e14, rho0: 1.225, H: 8500, atm: 100e3, color: '#2f6fc4' },
  luna: { name: 'Luna', R: 1737e3, mu: 4.905e12, rho0: 0, H: 1, atm: 0, color: '#9a9a9a' },
};

// massa a vuoto (kg), propellente (kg), spinta (N), impulso specifico (s)
export const ENGINES = {
  leggero: { name: 'Leggero', thrust: 2.2e6, isp: 330, mass: 1500 },
  medio: { name: 'Medio', thrust: 7.6e6, isp: 311, mass: 6000 },
  pesante: { name: 'Pesante', thrust: 34e6, isp: 300, mass: 40000 },
  vuoto: { name: 'Da vuoto', thrust: 1.0e6, isp: 380, mass: 1000 },
};
export const TANKS = { s: { name: '10 t', fuel: 1e4 }, m: { name: '50 t', fuel: 5e4 }, l: { name: '150 t', fuel: 15e4 }, xl: { name: '400 t', fuel: 4e5 }, xxl: { name: '2000 t', fuel: 2e6 } };

export const DEFAULT_DESIGN = { stages: [{ engine: 'pesante', tank: 'xxl' }, { engine: 'vuoto', tank: 'l' }], payload: 5000 };
export const LANDER_DESIGN = { stages: [{ engine: 'leggero', tank: 's' }], payload: 4000 };

const dry = (s) => ENGINES[s.engine].mass + TANKS[s.tank].fuel * 0.05;

export function deltaV(design) {
  let above = design.payload, total = 0;
  for (let i = design.stages.length - 1; i >= 0; i--) {
    const s = design.stages[i], m0 = above + dry(s) + TANKS[s.tank].fuel;
    total += ENGINES[s.engine].isp * 9.81 * Math.log(m0 / (above + dry(s)));
    above = m0;
  }
  const first = design.stages[0];
  return { total, mass: above, twr: ENGINES[first.engine].thrust / (above * 9.81) };
}

export class Flight {
  constructor(design, where = 'terra', mode = 'launch') {
    this.w = WORLDS[where];
    this.stages = design.stages.map((s) => ({ ...s, fuel: TANKS[s.tank].fuel }));
    this.payload = design.payload;
    this.x = 0; this.y = this.w.R; this.vx = 0; this.vy = 0;
    this.pitch = 0; // inclinazione rispetto alla verticale, positiva verso est
    this.throttle = 0; this.chute = false; this.landed = true; this.dead = '';
    this.t = 0; this.heat = 0; this.maxAlt = 0; this.orbited = false;
    if (mode === 'landing') { // discesa verso il suolo lunare
      this.y = this.w.R + 3000; this.vx = 60; this.vy = -40; this.landed = false;
    }
  }

  get alt() { return Math.hypot(this.x, this.y) - this.w.R; }
  get mass() { return this.payload + this.stages.reduce((m, s) => m + dry(s) + s.fuel, 0); }
  get fuel() { return this.stages.length ? this.stages[0].fuel / TANKS[this.stages[0].tank].fuel : 0; }

  stage() { if (this.stages.length > 1) this.stages.shift(); }

  speeds() {
    const r = Math.hypot(this.x, this.y), ux = this.x / r, uy = this.y / r;
    return { up: this.vx * ux + this.vy * uy, side: this.vx * uy - this.vy * ux, total: Math.hypot(this.vx, this.vy) };
  }

  orbit() {
    const r = Math.hypot(this.x, this.y), v2 = this.vx ** 2 + this.vy ** 2, mu = this.w.mu;
    const a = 1 / (2 / r - v2 / mu), h = this.x * this.vy - this.y * this.vx;
    const e = Math.sqrt(Math.max(0, 1 - (h * h) / (mu * a)));
    return { apo: a > 0 ? a * (1 + e) - this.w.R : Infinity, peri: a * (1 - e) - this.w.R };
  }

  step(dt) {
    if (this.dead) return;
    const w = this.w, r = Math.hypot(this.x, this.y), ux = this.x / r, uy = this.y / r, alt = r - w.R;
    let ax = (-w.mu * ux) / (r * r), ay = (-w.mu * uy) / (r * r);
    const s = this.stages[0], e = ENGINES[s.engine];
    if (this.throttle > 0 && s.fuel > 0) {
      const thrust = e.thrust * this.throttle, m = this.mass;
      const c = Math.cos(this.pitch), sn = Math.sin(this.pitch);
      // est = (uy, -ux)
      ax += (thrust * (ux * c + uy * sn)) / m;
      ay += (thrust * (uy * c - ux * sn)) / m;
      s.fuel = Math.max(0, s.fuel - (thrust / (e.isp * 9.81)) * dt);
    }
    let heating = 0;
    if (alt < w.atm) {
      const rho = w.rho0 * Math.exp(-Math.max(0, alt) / w.H), v = Math.hypot(this.vx, this.vy);
      const cdA = this.chute ? 2500 : 12;
      const drag = Math.min((0.5 * rho * v * v * cdA) / this.mass, v / dt);
      if (v > 0) { ax -= (drag * this.vx) / v; ay -= (drag * this.vy) / v; }
      heating = rho * v ** 3 * 0.12e-8;
      if (this.chute && v > 500) this.chute = false; // strappato
    }
    this.heat = Math.max(0, this.heat + (heating - 0.6 * (this.heat > 0 ? 1 : 0)) * dt);
    this.vx += ax * dt; this.vy += ay * dt;
    this.x += this.vx * dt; this.y += this.vy * dt;
    this.t += dt;
    const h = this.alt;
    this.maxAlt = Math.max(this.maxAlt, h);
    if (this.heat > 100) this.dead = 'La capsula si è bruciata al rientro.';
    if (h <= 0) {
      const sp = this.speeds();
      if (!this.landed && (-sp.up > 12 || Math.abs(sp.side) > 10)) this.dead = `Schianto a ${Math.round(sp.total)} m/s.`;
      const k = w.R / Math.hypot(this.x, this.y);
      this.x *= k; this.y *= k;
      this.vx = 0; this.vy = 0;
      this.landed = true;
    } else if (h > 1) this.landed = false;
    if (h > Math.max(w.atm, 15e3) && this.orbit().peri > Math.max(w.atm, 15e3)) this.orbited = true;
  }

  // Pilota automatico: sale, si inclina, raggiunge l'orbita circolare.
  autopilot() {
    const w = this.w, target = w.atm ? 180e3 : 30e3, alt = this.alt, o = this.orbit(), sp = this.speeds();
    if (this.stages[0].fuel <= 0 && this.stages.length > 1) this.stage();
    if (o.peri > target * 0.85) { this.throttle = 0; return true; }
    const g = w.mu / (w.R + alt) ** 2 - sp.side ** 2 / (w.R + alt);
    const acc = ENGINES[this.stages[0].engine].thrust / this.mass;
    if (alt < (w.atm ? 60e3 : 8e3) && o.apo < target) {
      this.pitch = Math.min(1.35, (Math.max(0, alt - 300) / (w.atm ? 60e3 : 8e3)) ** 0.5 * 1.35);
      this.throttle = 1;
    } else {
      // tiene la quota con la componente verticale e accelera in orizzontale
      const want = (target - alt) / 200 - sp.up;
      const up = Math.max(-0.6, Math.min(0.9, (g + want * 0.08) / acc));
      this.pitch = Math.acos(up);
      this.throttle = 1;
    }
    return false;
  }
}
