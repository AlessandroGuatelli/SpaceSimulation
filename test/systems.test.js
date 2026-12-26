import test from 'node:test';
import assert from 'node:assert';
import { starSystem, SYSTEM_NAMES, BLACK_HOLE } from '../src/systems.js';

test('ogni sistema ha almeno un pianeta solido con la vita', () => {
  for (const name of SYSTEM_NAMES.filter((n) => n !== BLACK_HOLE)) {
    const s = starSystem(name);
    assert.ok(s.planets.some((p) => !p.gas && p.planet.fauna.length), name);
  }
});
