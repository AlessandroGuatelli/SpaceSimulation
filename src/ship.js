// Astronave nel Sistema Solare: spinta, previsione della rotta, missioni.
import { body, orbit, circularize, radiusAU, G, AU_KM } from './physics.js';

export const KMS = AU_KM / 86400; // UA/giorno → km/s

export function spawnShip(world, at) {
  const r = Math.max(radiusAU(at, world.collisionScale) * 4, 45000 / AU_KM);
  const s = body({ name: 'Astronave', kind: 'ship', radiusKm: 0.05, color: '#7dffb0', x: at.x + r, y: at.y, z: at.z });
  circularize(s, at);
  s.px = s.x; s.py = s.y; s.pz = s.z;
  s.used = 0;
  s.heading = [0, 1, 0];
  return world.add(s);
}

const norm = (v) => { const n = Math.hypot(...v) || 1; return v.map((x) => x / n); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export function directions(ship, ref) {
  const r = [ship.x - ref.x, ship.y - ref.y, ship.z - ref.z];
  const v = [ship.vx - ref.vx, ship.vy - ref.vy, ship.vz - ref.vz];
  const pro = norm(v), normal = norm(cross(r, v)), out = norm(r);
  return { pro, retro: pro.map((x) => -x), out, in: out.map((x) => -x), up: normal, down: normal.map((x) => -x) };
}

// Aggiunge `dvKms` di velocità nella direzione scelta (rispetto a `ref`).
export function burn(world, ship, ref, dir, dvKms) {
  const u = directions(ship, ref)[dir];
  ship.vx += (u[0] * dvKms) / KMS;
  ship.vy += (u[1] * dvKms) / KMS;
  ship.vz += (u[2] * dvKms) / KMS;
  ship.heading = u;
  ship.used += Math.abs(dvKms);
}

// Traiettoria prevista rispetto a `ref` (considera solo la sua gravità).
export function predict(ship, ref) {
  const mu = G * ref.mass, out = [];
  let p = [ship.x - ref.x, ship.y - ref.y, ship.z - ref.z];
  let v = [ship.vx - ref.vx, ship.vy - ref.vy, ship.vz - ref.vz];
  const o = orbit(ship, ref);
  const span = o.bound ? o.period : (20 * o.r) / o.v;
  let t = 0;
  const acc = (q) => { const r = Math.hypot(...q); return q.map((x) => (-mu * x) / r ** 3); };
  for (let i = 0; i < 6000 && t < span; i++) {
    const r = Math.hypot(...p);
    if (r < radiusAU(ref)) break;
    const dt = Math.min(0.03 * Math.sqrt(r ** 3 / mu), span / 200);
    const a = acc(p);
    v = v.map((x, k) => x + (a[k] * dt) / 2);
    p = p.map((x, k) => x + v[k] * dt);
    const b = acc(p);
    v = v.map((x, k) => x + (b[k] * dt) / 2);
    t += dt;
    out.push(p);
  }
  return out;
}

const near = (w, s, name) => {
  const b = w.bodies.find((o) => o.name.startsWith(name));
  return b && { b, o: orbit(s, b) };
};
// "catturata": in orbita chiusa, abbastanza vicina
const captured = (w, s, name, maxKm) => {
  const n = near(w, s, name);
  return !!n && n.o.bound && n.o.apo * AU_KM < maxKm;
};

export const MISSIONS = [
  { text: 'Alza l’apogeo oltre 100 000 km dalla Terra', done: (w, s) => { const n = near(w, s, 'Terra'); return n && n.o.bound && n.o.apo * AU_KM > 100000 && n.o.r * AU_KM < 500000; } },
  { text: 'Avvicinati a meno di 20 000 km dalla Luna', done: (w, s) => { const n = near(w, s, 'Luna'); return n && n.o.r * AU_KM < 20000; } },
  { text: 'Entra in orbita attorno alla Luna', done: (w, s) => captured(w, s, 'Luna', 40000) },
  { text: 'Lascia la Terra: allontanati di 2 milioni di km', done: (w, s) => { const n = near(w, s, 'Terra'); return n && n.o.r * AU_KM > 2e6; } },
  { text: 'Raggiungi Marte (meno di 500 000 km)', done: (w, s) => { const n = near(w, s, 'Marte'); return n && n.o.r * AU_KM < 500000; } },
  { text: 'Entra in orbita attorno a Marte', done: (w, s) => captured(w, s, 'Marte', 200000) },
  { text: 'Fai visita a Giove (meno di 5 milioni di km)', done: (w, s) => { const n = near(w, s, 'Giove'); return n && n.o.r * AU_KM < 5e6; } },
];
