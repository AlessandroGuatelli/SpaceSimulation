import test from 'node:test';
import assert from 'node:assert/strict';
import { generate, randomParams, surfaceMap, physics } from '../src/planetgen.js';

const earth = { seed: 5, star: 'G', distance: 1, mass: 1, water: 0.71, pressure: 1 };

test('con i dati della Terra esce un clima terrestre', () => {
  const ph = physics(earth);
  assert.ok(Math.abs(ph.gravity - 1) < 0.01 && ph.temp > 5 && ph.temp < 25, `${ph.temp}`);
  assert.equal(ph.surfaceWater, 'liquida');
});

test('mondi inospitali restano senza vita', () => {
  for (const patch of [{ pressure: 0 }, { distance: 0.2 }, { water: 0 }]) {
    const p = generate({ ...earth, ...patch });
    assert.equal(p.fauna.length, 0, JSON.stringify(patch));
    assert.equal(p.flora.length, 0, JSON.stringify(patch));
  }
});

test('lo stesso codice genera lo stesso pianeta, senza valori non validi', () => {
  for (let seed = 1; seed < 400; seed++) {
    const a = generate(randomParams(seed));
    assert.deepEqual(a, generate(randomParams(seed)));
    for (const k of ['gravity', 'temp', 'year', 'day', 'pressure']) assert.ok(Number.isFinite(a.physics[k]), `${seed} ${k}`);
    for (const s of a.fauna) assert.ok(s.size > 0);
  }
  assert.equal(surfaceMap(generate(earth), 64, 32).data.length, 64 * 32 * 4);
});

test('esistono mondi con ecosistemi complessi', () => {
  const alive = Array.from({ length: 300 }, (_, i) => generate(randomParams(i + 1))).filter((p) => p.life.level === 3);
  assert.ok(alive.length > 10, `${alive.length}`);
  assert.ok(alive.every((p) => p.flora.length && p.fauna.length));
});
