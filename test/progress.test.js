import test from 'node:test';
import assert from 'node:assert';
import { Progress } from '../src/progress.js';

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

test('le missioni danno il premio una volta sola e i progressi restano salvati', () => {
  const store = memory(), p = new Progress(store);
  p.visit('Marte');
  assert.deepEqual(p.check().map((m) => m.id), ['atterra', 'marte']);
  assert.equal(p.data.minerals, 25);
  assert.equal(p.check().length, 0);
  assert.equal(new Progress(store).data.minerals, 25);
});

test('i potenziamenti si comprano solo con abbastanza minerali', () => {
  const p = new Progress(memory());
  assert.equal(p.buy('scanner'), false);
  p.addMinerals(100);
  assert.equal(p.buy('scanner'), true);
  assert.equal(p.level('scanner'), 1);
  assert.equal(p.data.minerals, 90);
});

test('una specie si scopre una sola volta per mondo', () => {
  const p = new Progress(memory());
  assert.equal(p.discover('Terra', { name: 'Lupo' }), true);
  assert.equal(p.discover('Terra', { name: 'Lupo' }), false);
});
