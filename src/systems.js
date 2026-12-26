// Sistemi stellari raggiungibili con l'iperspazio.
import { generate, randomParams, STARS } from './planetgen.js';

const NAMES = ['Aurelia', 'Vesper', 'Nimbus', 'Kairos', 'Boreas', 'Selene Nova'];
const TYPES = ['G', 'K', 'F', 'M', 'G', 'A'];

export const BLACK_HOLE = 'Buco nero Abisso';
export const SYSTEM_NAMES = [...NAMES, BLACK_HOLE];

/** Sistema inventato ma sempre uguale: il secondo o terzo pianeta è nella zona abitabile. */
export function starSystem(name) {
  const i = NAMES.indexOf(name), star = TYPES[i], habitable = Math.sqrt(STARS[star].lum);
  const count = 4 + (i % 3);
  const planets = [];
  for (let k = 0; k < count; k++) {
    const seed = 1000 * (i + 1) + 37 * (k + 1);
    const base = randomParams(seed);
    const distance = +(habitable * [0.45, 0.95, 1.2, 2.3, 3.8, 6][k]).toFixed(3);
    const garden = k === 1 || (k === 2 && i % 2 === 0);
    const params = { ...base, star, distance, ...(garden ? { mass: 0.8 + (k + i) % 3 * 0.25, water: 0.45 + (i % 3) * 0.15, pressure: 0.9 + (i % 2) * 0.5 } : {}) };
    const planet = generate(params);
    planet.name = `${name} ${'bcdefg'[k]}`;
    // i giardini sono abbastanza vecchi da avere piante e animali
    if (garden && planet.life.level < 3) Object.assign(planet, generate({ ...params, seed: seed + 1 }), { name: planet.name });
    for (let t = 2; garden && planet.life.level < 3 && t < 60; t++) Object.assign(planet, generate({ ...params, seed: seed + t }), { name: planet.name });
    planets.push({ planet, au: distance, gas: k >= 3 && (k + i) % 2 === 0 });
  }
  return { name, star, planets };
}
