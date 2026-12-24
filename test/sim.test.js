import test from 'node:test';
import assert from 'node:assert/strict';
import { World, body, orbit, circularize, evolveStar, AU_KM, G } from '../src/physics.js';
import { solarSystem, sun, moonPosition, dateToDays, proceduralSystem, SCENARIOS } from '../src/data.js';
import { Flight, deltaV, DEFAULT_DESIGN, LANDER_DESIGN } from '../src/rocket.js';
import { spawnShip, burn, predict } from '../src/ship.js';

const find = (w, n) => w.bodies.find((b) => b.name === n);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

test('la Terra torna al punto di partenza dopo un anno', () => {
  const w = solarSystem(new Date('2005-11-15T12:00:00Z'));
  const E = find(w, 'Terra'), S = find(w, 'Sole');
  const p = [E.x - S.x, E.y - S.y];
  let left = 365.256;
  while (left > 1e-9) left -= w.advance(left, 100000);
  assert.ok(Math.hypot(E.x - S.x - p[0], E.y - S.y - p[1]) < 0.02);
});

test('le lune restano in orbita per un anno', () => {
  const w = solarSystem(new Date('2026-01-01'));
  let left = 365;
  while (left > 1e-9) left -= w.advance(left, 100000);
  for (const [moon, planet, max] of [['Luna', 'Terra', 0.003], ['Io', 'Giove', 0.0032], ['Titano', 'Saturno', 0.0095]]) {
    assert.ok(dist(find(w, moon), find(w, planet)) < max, moon);
  }
});

test('in una data passata la distanza Terra-Sole è corretta', () => {
  const w = solarSystem(new Date('2005-11-15T12:00:00Z'));
  assert.ok(Math.abs(dist(find(w, 'Terra'), find(w, 'Sole')) - 0.989) < 0.003);
  const r = Math.hypot(...moonPosition(dateToDays(new Date('2005-11-15'))).pos) * AU_KM;
  assert.ok(r > 356000 && r < 407000);
});

test('andare indietro nel tempo riporta allo stato iniziale', () => {
  const w = solarSystem(new Date('2026-01-01'));
  w.collisions = false;
  const M = find(w, 'Marte'), x = M.x;
  for (let i = 0; i < 500; i++) w.step(0.01);
  for (let i = 0; i < 500; i++) w.step(-0.01);
  assert.ok(Math.abs(M.x - x) < 1e-9);
});

test('le collisioni conservano massa e quantità di moto', () => {
  const w = new World();
  const a = w.add(body({ mass: 2e-6, radiusKm: 6000, x: 0 }));
  w.add(body({ mass: 1e-6, radiusKm: 5000, x: 0.001, vx: -0.001 }));
  w.advance(3);
  assert.equal(w.bodies.length, 1);
  assert.ok(Math.abs(a.mass - 3e-6) < 1e-15);
  assert.ok(Math.abs(a.vx * a.mass - -0.001 * 1e-6) < 1e-15);
});

test('una luna dentro il limite di Roche si frantuma', () => {
  const w = SCENARIOS.roche.make();
  w.advance(1, 5000);
  assert.ok(w.events.some((e) => e.type === 'roche'));
});

test('evoluzione stellare', () => {
  for (const [mass, kind] of [[1, 'whitedwarf'], [10, 'neutron'], [30, 'blackhole']]) {
    const w = new World(), s = w.add(sun());
    s.mass = mass;
    evolveStar(w, s); evolveStar(w, s);
    assert.equal(s.kind, kind);
  }
});

test('tutti gli scenari avanzano senza numeri non validi', () => {
  for (const s of Object.values(SCENARIOS)) {
    const w = s.make(new Date());
    for (let i = 0; i < 20; i++) w.advance(1, 300);
    for (const b of w.bodies) assert.ok(Number.isFinite(b.x + b.vx), s.name);
  }
  assert.ok(proceduralSystem(1234).bodies.length > 1);
});

test('astronave: orbita, spinta e previsione', () => {
  const w = solarSystem(new Date('2026-01-01'));
  const E = find(w, 'Terra'), s = spawnShip(w, E);
  assert.ok(orbit(s, E).e < 0.01);
  const apo = orbit(s, E).apo;
  burn(w, s, E, 'pro', 0.5);
  assert.ok(orbit(s, E).apo > apo);
  assert.ok(predict(s, E).length > 50);
});

test('il razzo predefinito raggiunge l’orbita col pilota automatico', () => {
  assert.ok(deltaV(DEFAULT_DESIGN).total > 9400 && deltaV(DEFAULT_DESIGN).twr > 1.1);
  const f = new Flight(DEFAULT_DESIGN);
  for (let i = 0; i < 30000 && !f.dead; i++) { if (f.autopilot()) break; f.step(0.05); }
  const o = f.orbit();
  assert.equal(f.dead, '');
  assert.ok(o.peri > 100e3, `perigeo ${o.peri}, apogeo ${o.apo}, quota ${f.alt}`);
});

test('rientro: con il paracadute la capsula atterra', () => {
  const f = new Flight({ stages: [{ engine: 'leggero', tank: 's' }], payload: 3000 });
  f.y = f.w.R + 120e3; f.vx = 7300; f.vy = -150; f.landed = false;
  for (let i = 0; i < 100000 && !f.dead && !f.landed; i++) {
    if (f.alt < 8000 && f.speeds().total < 400) f.chute = true;
    f.step(0.05);
  }
  assert.equal(f.dead, '');
  assert.ok(f.landed);
});

test('allunaggio possibile', () => {
  const f = new Flight(LANDER_DESIGN, 'luna', 'landing');
  for (let i = 0; i < 20000 && !f.dead && !f.landed; i++) {
    const sp = f.speeds();
    const acc = 2.2e6 / f.mass;
    f.pitch = Math.max(-1.2, Math.min(1.2, -sp.side * 0.05));
    const want = -Math.max(3, f.alt / 30);
    f.throttle = Math.max(0, Math.min(1, (1.62 + (want - sp.up)) / (acc * Math.cos(f.pitch))));
    f.step(0.05);
  }
  assert.equal(f.dead, '');
  assert.ok(f.landed);
});
