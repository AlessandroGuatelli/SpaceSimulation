// Gravità a N corpi. Unità: unità astronomiche (UA), masse solari, giorni.
export const G = 0.000295912208;
export const AU_KM = 1.495978707e8;
export const SUN_RADIUS_KM = 695700;
export const EARTH_MASS = 3.003e-6;
export const JUPITER_MASS = 9.546e-4;

let nextId = 1;
export function body(o) {
  return {
    id: nextId++, name: 'Corpo', kind: 'planet', mass: 0, radiusKm: 1000, color: '#aaaaaa',
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, ax: 0, ay: 0, az: 0, alive: true, age: 0, ...o,
  };
}

export const radiusAU = (b, scale = 1) => (b.radiusKm / AU_KM) * scale;

export class World {
  constructor() {
    this.bodies = [];
    this.time = 0; // giorni dal 1/1/2000 12:00
    this.collisionScale = 1;
    this.collisions = true;
    this.roche = true;
    this.events = [];
    this._dirty = true;
  }

  add(b) { this.bodies.push(b); this._dirty = true; return b; }
  remove(b) {
    b.alive = false;
    this.bodies = this.bodies.filter((o) => o !== b);
    this._dirty = true;
  }

  accelerations() {
    const bs = this.bodies;
    for (const b of bs) b.ax = b.ay = b.az = 0;
    for (let i = 0; i < bs.length; i++) {
      const a = bs[i];
      for (let j = i + 1; j < bs.length; j++) {
        const b = bs[j];
        if (!a.mass && !b.mass) continue;
        const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
        // piccolo smorzamento: evita forze infinite
        const r2 = dx * dx + dy * dy + dz * dz + 1e-12;
        const k = G / (r2 * Math.sqrt(r2));
        a.ax += dx * k * b.mass; a.ay += dy * k * b.mass; a.az += dz * k * b.mass;
        b.ax -= dx * k * a.mass; b.ay -= dy * k * a.mass; b.az -= dz * k * a.mass;
      }
    }
    this._dirty = false;
  }

  // Passo massimo sicuro: una frazione del più breve tempo orbitale presente.
  stableStep() {
    const bs = this.bodies;
    let min = 2;
    for (let i = 0; i < bs.length; i++) {
      for (let j = i + 1; j < bs.length; j++) {
        const a = bs[i], b = bs[j];
        const mu = G * (a.mass + b.mass);
        if (!mu) continue;
        const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
        const r = Math.max(Math.hypot(dx, dy, dz), radiusAU(a) + radiusAU(b));
        const t = 0.03 * Math.sqrt((r * r * r) / mu);
        if (t < min) min = t;
      }
    }
    return Math.max(min, 2e-5);
  }

  // Velocity Verlet (simplettico e reversibile nel tempo).
  step(dt) {
    if (this._dirty) this.accelerations();
    const h = dt / 2;
    for (const b of this.bodies) {
      b.vx += b.ax * h; b.vy += b.ay * h; b.vz += b.az * h;
      b.px = b.x; b.py = b.y; b.pz = b.z;
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    }
    this.accelerations();
    for (const b of this.bodies) { b.vx += b.ax * h; b.vy += b.ay * h; b.vz += b.az * h; }
    this.time += dt;
    if (this.collisions) this.handleCollisions();
  }

  // Avanza di `days`; restituisce i giorni davvero simulati (limite di passi).
  advance(days, maxSteps = 1500) {
    if (!days) return 0;
    let done = 0, steps = 0, h = this.stableStep();
    const sign = Math.sign(days), total = Math.abs(days);
    while (done < total && steps < maxSteps) {
      if (steps % 25 === 0) h = this.stableStep();
      const dt = Math.min(h, total - done);
      this.step(sign * dt);
      done += dt;
      steps++;
    }
    if (this.roche && steps) this.handleRoche();
    return sign * done;
  }

  handleCollisions() {
    const bs = this.bodies;
    for (let i = 0; i < bs.length; i++) {
      for (let j = i + 1; j < bs.length; j++) {
        const a = bs[i], b = bs[j];
        if (!a.alive || !b.alive) continue;
        const lim = radiusAU(a, this.collisionScale) + radiusAU(b, this.collisionScale);
        // distanza minima lungo l'intero passo, per non "attraversare" i corpi
        const x0 = b.px - a.px, y0 = b.py - a.py, z0 = b.pz - a.pz;
        const ex = b.x - a.x - x0, ey = b.y - a.y - y0, ez = b.z - a.z - z0;
        const e2 = ex * ex + ey * ey + ez * ez;
        const s = e2 ? Math.min(1, Math.max(0, -(x0 * ex + y0 * ey + z0 * ez) / e2)) : 0;
        const d = Math.hypot(x0 + ex * s, y0 + ey * s, z0 + ez * s);
        if (d < lim) this.collide(a, b);
      }
    }
    if (bs.some((b) => !b.alive)) { this.bodies = bs.filter((b) => b.alive); this._dirty = true; }
  }

  collide(a, b) {
    let [big, small] = a.mass >= b.mass ? [a, b] : [b, a];
    if (small.kind === 'ship') {
      small.alive = false;
      this.events.push({ type: 'crash', ship: small, into: big });
      return;
    }
    if (big.kind === 'ship') [big, small] = [small, big];
    const rel = Math.hypot(a.vx - b.vx, a.vy - b.vy, a.vz - b.vz);
    const escape = Math.sqrt((2 * G * (a.mass + b.mass)) / (radiusAU(a, this.collisionScale) + radiusAU(b, this.collisionScale)));
    const m = big.mass + small.mass;
    const mix = (k) => (big[k] * big.mass + small[k] * small.mass) / m;
    const violent = rel > 1.5 * escape && big.kind !== 'blackhole' && big.kind !== 'star' && !small.debris;
    const merged = { x: mix('x'), y: mix('y'), z: mix('z'), vx: mix('vx'), vy: mix('vy'), vz: mix('vz') };
    const fragMass = violent ? small.mass * 0.6 : 0;
    Object.assign(big, merged);
    if (big.kind === 'blackhole') {
      big.mass = m;
      big.radiusKm = 2.953 * m;
    } else {
      const v = big.radiusKm ** 3 + small.radiusKm ** 3;
      big.mass = m - fragMass;
      big.radiusKm = Math.cbrt(v);
    }
    small.alive = false;
    this.events.push({ type: violent ? 'shatter' : 'merge', x: big.x, y: big.y, z: big.z, big, small });
    if (fragMass) this.fragments(big, fragMass, small, 8, rel * 0.35);
  }

  fragments(center, mass, like, n, speed) {
    if (this.bodies.length > 140) return;
    const r0 = radiusAU(center, this.collisionScale) * 2.5;
    for (let i = 0; i < n; i++) {
      const u = Math.random() * 2 - 1, t = Math.random() * Math.PI * 2, s = Math.sqrt(1 - u * u);
      const dx = s * Math.cos(t), dy = s * Math.sin(t), dz = u * 0.3;
      const v = speed * (0.6 + Math.random() * 0.8) + Math.sqrt((G * center.mass) / r0);
      this.add(body({
        name: 'Frammento', kind: 'asteroid', debris: true, color: like.color,
        mass: mass / n, radiusKm: (like.radiusKm / Math.cbrt(n)) * 0.6,
        x: center.x + dx * r0, y: center.y + dy * r0, z: center.z + dz * r0,
        px: center.x + dx * r0, py: center.y + dy * r0, pz: center.z + dz * r0,
        vx: center.vx - dy * v, vy: center.vy + dx * v, vz: center.vz + dz * v * 0.2,
      }));
    }
  }

  // Limite di Roche: una luna troppo vicina viene fatta a pezzi dalle maree.
  handleRoche() {
    for (const big of this.bodies.slice()) {
      if (big.kind === 'ship' || big.kind === 'blackhole') continue;
      for (const s of this.bodies.slice()) {
        if (s === big || !s.alive || s.debris || (s.kind !== 'moon' && s.kind !== 'planet')) continue;
        if (s.mass <= 0 || big.mass < s.mass * 20 || big.kind === 'star') continue;
        const d = Math.hypot(s.x - big.x, s.y - big.y, s.z - big.z);
        const lim = 2.44 * radiusAU(big, this.collisionScale) * Math.cbrt(big.mass / radiusAU(big) ** 3 / (s.mass / radiusAU(s) ** 3));
        if (d < lim && d > radiusAU(big, this.collisionScale)) {
          this.remove(s);
          this.events.push({ type: 'roche', x: s.x, y: s.y, z: s.z, big, small: s });
          const dx = s.x - big.x, dy = s.y - big.y;
          const n = 24;
          for (let i = 0; i < n && this.bodies.length < 160; i++) {
            const ang = (i - n / 2) * 0.02, c = Math.cos(ang), si = Math.sin(ang), k = 1 + (Math.random() - 0.5) * 0.08;
            const p = { x: big.x + (dx * c - dy * si) * k, y: big.y + (dx * si + dy * c) * k, z: s.z };
            const rvx = s.vx - big.vx, rvy = s.vy - big.vy;
            this.add(body({
              name: 'Detrito', kind: 'asteroid', debris: true, color: s.color, mass: s.mass / n,
              radiusKm: s.radiusKm / 6, ...p, px: p.x, py: p.y, pz: p.z,
              vx: big.vx + rvx * c - rvy * si, vy: big.vy + rvx * si + rvy * c, vz: s.vz,
            }));
          }
        }
      }
    }
  }

  // Corpo che domina la gravità in un punto (per orbite e telemetria).
  dominant(of) {
    let best = null, score = 0;
    for (const b of this.bodies) {
      if (b === of || !b.mass || b.mass <= of.mass) continue;
      const d = Math.hypot(b.x - of.x, b.y - of.y, b.z - of.z);
      // sfera di Hill approssimata: il corpo più piccolo vince se siamo dentro
      let s = b.mass / (d * d);
      if (b.kind !== 'star' && b.kind !== 'blackhole') {
        const star = this.bodies.find((o) => o.kind === 'star' || o.kind === 'blackhole');
        if (star && star !== b) {
          const hill = Math.hypot(b.x - star.x, b.y - star.y, b.z - star.z) * Math.cbrt(b.mass / (3 * star.mass));
          if (d < hill) s *= 1e9;
        }
      }
      if (s > score) { score = s; best = b; }
    }
    return best;
  }
}

// Elementi dell'orbita di `b` attorno a `c`.
export function orbit(b, c) {
  const mu = G * (b.mass + c.mass);
  const r = [b.x - c.x, b.y - c.y, b.z - c.z];
  const v = [b.vx - c.vx, b.vy - c.vy, b.vz - c.vz];
  const R = Math.hypot(...r), V2 = v[0] ** 2 + v[1] ** 2 + v[2] ** 2;
  const rv = r[0] * v[0] + r[1] * v[1] + r[2] * v[2];
  const a = 1 / (2 / R - V2 / mu);
  const e = Math.hypot(...r.map((x, i) => ((V2 - mu / R) * x - rv * v[i]) / mu));
  const bound = a > 0 && e < 1;
  return {
    r: R, v: Math.sqrt(V2), a, e, bound,
    peri: a * (1 - e), apo: bound ? a * (1 + e) : Infinity,
    period: bound ? 2 * Math.PI * Math.sqrt(a ** 3 / mu) : Infinity,
  };
}

// Mette `b` in orbita circolare attorno a `c`, nel piano dell'eclittica.
export function circularize(b, c) {
  const dx = b.x - c.x, dy = b.y - c.y, r = Math.hypot(dx, dy) || 1e-9;
  const v = Math.sqrt((G * (b.mass + c.mass)) / Math.hypot(dx, dy, b.z - c.z));
  b.vx = c.vx - (dy / r) * v;
  b.vy = c.vy + (dx / r) * v;
  b.vz = c.vz;
}

export const STAGES = ['main', 'giant', 'remnant'];

// Vita di una stella: sequenza principale → gigante rossa → supernova / nana bianca.
export function evolveStar(world, s) {
  if (s.kind !== 'star') return null;
  const stage = s.stage || 'main';
  if (stage === 'main') {
    s.stage = 'giant';
    s.baseRadius = s.radiusKm;
    s.radiusKm *= s.mass > 8 ? 500 : 180;
    s.color = '#ff5a2a';
    s.name = s.name.replace(/ \(.*\)$/, '') + ' (gigante rossa)';
    return 'giant';
  }
  const m = s.mass;
  const base = s.name.replace(/ \(.*\)$/, '');
  s.stage = 'remnant';
  world._dirty = true;
  if (m > 20) {
    Object.assign(s, { kind: 'blackhole', mass: m * 0.4, radiusKm: 2.953 * m * 0.4, color: '#000000', name: base + ' (buco nero)' });
  } else if (m > 8) {
    Object.assign(s, { kind: 'neutron', mass: 1.4, radiusKm: 11, color: '#bcd4ff', name: base + ' (pulsar)' });
  } else {
    Object.assign(s, { kind: 'whitedwarf', mass: m * 0.54, radiusKm: 6000, color: '#eef4ff', name: base + ' (nana bianca)' });
  }
  world.events.push({ type: m > 8 ? 'supernova' : 'nebula', x: s.x, y: s.y, z: s.z, big: s });
  return m > 8 ? 'supernova' : 'nebula';
}
