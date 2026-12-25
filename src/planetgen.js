// Generatore di pianeti. La fisica usa formule semplificate ma reali;
// flora e fauna sono speculazione che segue dalle condizioni fisiche.
import { random } from './data.js';

export const STARS = {
  M: { name: 'Nana rossa (M)', mass: 0.3, lum: 0.012, color: '#ff8a5c' },
  K: { name: 'Arancione (K)', mass: 0.7, lum: 0.25, color: '#ffc07a' },
  G: { name: 'Gialla come il Sole (G)', mass: 1, lum: 1, color: '#ffd35a' },
  F: { name: 'Bianco-gialla (F)', mass: 1.25, lum: 2.3, color: '#fff3c4' },
  A: { name: 'Bianca (A)', mass: 1.8, lum: 12, color: '#e8efff' },
};

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// Parametri casuali ma sensati: quasi sempre vicino alla zona abitabile.
export function randomParams(seed) {
  const r = random(seed);
  const star = 'MKKGGGGFFA'[Math.floor(r() * 10)];
  return {
    seed, star,
    distance: +(Math.sqrt(STARS[star].lum) * (0.75 + r() * 0.85)).toFixed(3),
    mass: +(0.15 + r() ** 1.6 * 3.5).toFixed(2),
    water: +clamp(r() * 1.15 - 0.05, 0, 1).toFixed(2),
    pressure: +(r() < 0.1 ? 0 : 10 ** (r() * 1.6 - 0.8)).toFixed(2),
  };
}

export function physics(p) {
  const star = STARS[p.star], r = random(p.seed * 3 + 1);
  const radius = p.mass ** 0.28; // in raggi terrestri
  const gravity = p.mass / radius ** 2; // in g
  const escape = 11.19 * Math.sqrt(p.mass / radius);
  const flux = star.lum / p.distance ** 2;
  // un pianeta piccolo e caldo non riesce a trattenere l'atmosfera
  const retention = clamp((escape / 11.19) ** 2 * 3 / Math.sqrt(flux), 0, 1);
  const pressure = p.pressure * (retention < 0.3 ? retention : 1);
  const albedo = 0.12 + 0.18 * Math.min(1, pressure) + 0.05 * p.water;
  const equilibrium = 278.3 * flux ** 0.25 * (1 - albedo) ** 0.25;
  const greenhouse = pressure > 0 ? 33 * pressure ** 0.55 * (1 + 0.15 * p.water) : 0;
  const temp = equilibrium + greenhouse - 273.15; // media in °C
  const year = 365.25 * Math.sqrt(p.distance ** 3 / star.mass);
  const locked = p.distance < 0.5 * Math.sqrt(star.mass) && year < 130;
  const day = locked ? year * 24 : 9 + r() * 40;
  const tilt = locked ? r() * 3 : r() * 40;
  const magnetic = !locked && p.mass > 0.4 && day < 40;
  const boiling = pressure > 0.006 ? 1 / (1 / 373.15 - Math.log(pressure) / 4890) - 273.15 : 0;
  let surfaceWater = 'assente';
  if (p.water > 0.02) {
    if (temp < -12) surfaceWater = 'ghiacciata';
    else if (pressure <= 0.006 || temp > boiling) surfaceWater = 'evaporata';
    else surfaceWater = 'liquida';
  }
  const water = surfaceWater === 'assente' || surfaceWater === 'evaporata' ? 0 : p.water;
  const density = pressure * (288 / Math.max(60, temp + 273.15)); // aria rispetto alla Terra
  const age = 1 + r() * 8; // miliardi di anni

  let type = 'Pianeta roccioso';
  if (temp > 400) type = 'Mondo di lava';
  else if (pressure === 0) type = 'Roccia senza atmosfera';
  else if (pressure > 3 && temp > 120) type = 'Serra infernale';
  else if (water > 0.92) type = surfaceWater === 'ghiacciata' ? 'Palla di neve' : 'Mondo oceanico';
  else if (surfaceWater === 'ghiacciata') type = 'Mondo ghiacciato';
  else if (surfaceWater === 'liquida') type = water > 0.3 ? 'Mondo simile alla Terra' : 'Mondo desertico abitabile';
  else if (temp > 45 || water < 0.02) type = 'Deserto';

  return { radius, gravity, escape, flux, pressure, temp, year, day, tilt, locked, magnetic, boiling, surfaceWater, water, density, age, type, star };
}

export function life(p, ph) {
  if (ph.surfaceWater === 'liquida' && ph.temp > -10 && ph.temp < 65) {
    if (ph.age < 1.8) return { level: 1, text: 'Solo microbi: il pianeta è ancora giovane.' };
    if (ph.age < 3) return { level: 2, text: 'Microbi e primi organismi vegetali.' };
    return { level: 3, text: 'Ecosistema complesso, con piante e animali.' };
  }
  if (ph.surfaceWater === 'ghiacciata' && p.water > 0.3 && p.mass > 0.3) return { level: 1, text: 'Forse microbi in un oceano sotto il ghiaccio.' };
  return { level: 0, text: 'Nessuna forma di vita prevista.' };
}

const SYL = ['ka', 'lu', 'ven', 'or', 'mi', 'tha', 'zen', 'qui', 'ro', 'sa', 'nel', 'dru', 'pha', 'io', 'gal', 'ne', 'xi', 'bo'];
function word(r, n = 2 + Math.floor(r() * 2)) {
  let s = '';
  for (let i = 0; i < n; i++) s += SYL[Math.floor(r() * SYL.length)];
  return s[0].toUpperCase() + s.slice(1);
}

// Il colore delle foglie dipende dalla luce della stella.
const PIGMENTS = {
  M: ['#4a1f2e', '#2b1b3a', '#5c2b1d'], K: ['#7a8a2a', '#9a6b22', '#4f7a2f'], G: ['#2f8a3a', '#4aa63f', '#1f6e4a'],
  F: ['#c4662a', '#d09a2a', '#2f8a8a'], A: ['#2f6fb0', '#6a4ab0', '#b03a3a'],
};
const PIGMENT_WHY = {
  M: 'scure, per catturare tutta la poca luce rossa', K: 'verde-oliva, adatte alla luce arancione', G: 'verdi, come sulla Terra',
  F: 'arancioni, per respingere l’eccesso di luce blu', A: 'bluastre o violacee, per schermarsi dai raggi intensi',
};

export function flora(p, ph, lv) {
  if (lv.level < 2) return [];
  const r = random(p.seed * 11 + 5), out = [];
  const habitats = [];
  if (ph.water > 0.02) habitats.push('mare', 'riva');
  if (ph.water < 0.95 && lv.level === 3) habitats.push('pianura', ph.temp > 25 ? 'giungla' : 'foresta', ph.temp < 8 ? 'tundra' : 'deserto');
  if (!habitats.length) habitats.push('mare');
  for (const habitat of habitats.slice(0, 5)) {
    const dry = habitat === 'deserto', cold = habitat === 'tundra', sea = habitat === 'mare';
    let form = sea ? 'alga' : dry ? 'succulenta' : cold ? 'cuscino' : habitat === 'pianura' ? 'erba' : 'albero';
    if (form === 'albero' && ph.density > 1.8 && r() < 0.5) form = 'fungo';
    const base = { alga: 6, succulenta: 1.5, cuscino: 0.2, erba: 0.8, albero: 20, fungo: 9 }[form];
    const height = +(base * (0.6 + r() * 0.8) / ph.gravity ** 0.8).toFixed(1);
    const color = PIGMENTS[p.star][Math.floor(r() * 3)];
    const traits = [`foglie ${PIGMENT_WHY[p.star]}`];
    if (ph.gravity < 0.7) traits.push('fusti altissimi e sottili grazie alla gravità debole');
    if (ph.gravity > 1.4) traits.push('tronchi tozzi e robusti contro la gravità forte');
    if (dry) traits.push('accumula acqua nei tessuti');
    if (cold) traits.push('cresce bassa e compatta per trattenere calore');
    if (ph.density > 1.8) traits.push('foglie resistenti ai venti dell’aria densa');
    if (ph.locked) traits.push('rivolta sempre verso la stella, che non tramonta mai');
    out.push({ name: `${word(r)} ${word(r, 2).toLowerCase()}`, form, habitat, height, color, traits, shape: Math.floor(r() * 1e6) });
  }
  return out;
}

export function fauna(p, ph, lv) {
  if (lv.level < 3) return [];
  const r = random(p.seed * 17 + 9), out = [];
  const land = ph.water < 0.95, sea = ph.water > 0.02;
  const canFly = land && ph.density / ph.gravity > 0.45;
  const roles = [];
  if (sea) roles.push(['mare', 'filtratore'], ['mare', 'predatore']);
  if (land) roles.push(['terra', 'erbivoro'], ['terra', 'predatore'], ['terra', 'decompositore']);
  if (canFly) roles.push(['aria', r() < 0.5 ? 'impollinatore' : 'predatore']);
  for (const [medium, role] of roles) {
    let size = { filtratore: 3, predatore: 2, erbivoro: 2.2, decompositore: 0.15, impollinatore: 0.1 }[role] * (0.4 + r() * 1.4);
    if (medium !== 'mare') size /= ph.gravity ** 0.9;
    else size *= 1.6;
    if (medium === 'aria') size *= Math.min(2.5, ph.density / ph.gravity);
    size = +size.toFixed(size < 1 ? 2 : 1);
    const legs = medium === 'terra' && role !== 'decompositore' ? (ph.gravity > 1.3 ? (r() < 0.5 ? 6 : 8) : ph.gravity < 0.7 ? 2 : 4) : 0;
    const cover = medium === 'mare' ? (ph.temp < 8 ? 'spesso strato di grasso' : 'pelle liscia')
      : ph.temp < 0 ? 'pelliccia fitta' : ph.water < 0.3 ? 'corazza che trattiene l’acqua' : ph.temp > 30 ? 'pelle nuda e sottile' : r() < 0.5 ? 'squame' : 'piume o peluria';
    const eyes = p.star === 'M' ? 'occhi grandi, sensibili all’infrarosso' : p.star === 'A' || p.star === 'F' ? 'occhi piccoli e schermati dalla luce intensa' : 'occhi adatti alla luce visibile';
    const traits = [cover, eyes];
    if (legs > 4) traits.push('molte zampe per distribuire il peso');
    if (legs === 2) traits.push('avanza a grandi balzi');
    if (medium === 'aria') traits.push(ph.density > 1.5 ? 'galleggia nell’aria densa con ali corte' : 'ali molto ampie');
    if (!ph.magnetic && medium === 'terra') traits.push('si ripara di giorno dalle radiazioni');
    if (ph.locked) traits.push('vive nella fascia del crepuscolo perenne');
    const hue = Math.floor(r() * 360);
    out.push({ name: word(r), medium, role, size, legs, traits, color: `hsl(${ph.temp < 0 ? 200 : hue},${ph.temp < 0 ? 15 : 45}%,${ph.temp < 0 ? 82 : 52}%)`, shape: Math.floor(r() * 1e6) });
  }
  return out;
}

export function generate(p) {
  const ph = physics(p), lv = life(p, ph);
  const r = random(p.seed * 29 + 2);
  return { params: p, name: `${word(r)}-${p.seed % 100}`, physics: ph, life: lv, flora: flora(p, ph, lv), fauna: fauna(p, ph, lv) };
}

// ---------- superficie: rumore 3D sulla sfera ----------
function noise3(seed) {
  const h = (x, y, z) => {
    let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683) ^ seed;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const f = (t) => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t;
  return (x, y, z) => {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = f(x - X), v = f(y - Y), w = f(z - Z);
    const layer = (k) => mix(mix(h(X, Y, k), h(X + 1, Y, k), u), mix(h(X, Y + 1, k), h(X + 1, Y + 1, k), u), v);
    return mix(layer(Z), layer(Z + 1), w);
  };
}

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const blend = (a, b, t) => a.map((v, i) => v + (b[i] - v) * clamp(t, 0, 1));

// Mappa equirettangolare RGBA del pianeta.
export function surfaceMap(planet, W = 512, H = 256) {
  const { params: p, physics: ph, life: lv } = planet;
  const n = noise3(p.seed), m = noise3(p.seed + 99);
  const fbm = (f, x, y, z, s) => { let v = 0, a = 0.5; for (let o = 0; o < 5; o++) { v += a * f(x * s, y * s, z * s); a /= 2; s *= 2.1; } return v; };
  const height = new Float32Array(W * H), dirs = [];
  for (let j = 0; j < H; j++) {
    const lat = (0.5 - (j + 0.5) / H) * Math.PI;
    for (let i = 0; i < W; i++) {
      const lon = (i / W) * 2 * Math.PI;
      const d = [Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)];
      height[j * W + i] = fbm(n, d[0] + 5, d[1] + 5, d[2] + 5, 1.8);
      dirs.push(d);
    }
  }
  // il livello del mare è quello che copre la frazione d'acqua richiesta
  const sorted = Float32Array.from(height).sort();
  const sea = ph.water > 0 ? sorted[Math.min(sorted.length - 1, Math.floor(ph.water * sorted.length))] : -1;
  const plant = planet.flora.length ? rgb(planet.flora.at(-1).color) : null;
  const data = new Uint8ClampedArray(W * H * 4);
  const bare = ph.temp > 400 ? [50, 32, 30] : ph.pressure === 0 ? [128, 122, 116] : p.seed % 2 ? [176, 122, 78] : [150, 136, 110];
  for (let k = 0; k < W * H; k++) {
    const [x, y, z] = dirs[k], e = height[k];
    // clima: più freddo ai poli (o sul lato notturno se rotazione bloccata)
    const local = ph.temp + (ph.locked ? 45 * x - 5 : 14 - 40 * y * y) - Math.max(0, e - Math.max(sea, 0.5)) * 90;
    const humid = fbm(m, x + 9, y + 9, z + 9, 2.4);
    let c;
    if (e < sea) {
      c = blend([40, 130, 170], [8, 35, 85], (sea - e) * 7);
      if (local < -4) c = [215, 232, 242];
    } else {
      c = blend(bare.map((v) => v * 0.75), bare.map((v) => v * 1.25), (e - 0.3) * 2);
      if (plant && lv.level >= 2 && local > -5 && local < 50) c = blend(c, plant, (humid - 0.36) * 5 * Math.min(1, ph.water * 2 + 0.2));
      if (local < -8 && p.water > 0.02 && ph.pressure > 0) c = blend(c, [235, 240, 248], (-8 - local) / 8);
      if (ph.temp > 400 && humid > 0.52) c = blend(c, [255, 120, 20], (humid - 0.52) * 10);
      if (ph.pressure === 0 && humid > 0.55) c = c.map((v) => v * 0.7); // crateri e mari di basalto
    }
    if (ph.pressure > 0.05 && ph.temp < 400) {
      const cloud = (fbm(m, x + 2, y * 2.5 + 2, z + 2, 3) - 0.56) * 4 * Math.min(1.6, ph.pressure * (ph.water + 0.2));
      c = blend(c, [255, 255, 255], cloud);
    }
    if (ph.pressure > 3 && ph.temp > 120) c = blend(c, [222, 186, 110], 0.85 + (humid - 0.5));
    data.set([c[0], c[1], c[2], 255], k * 4);
  }
  return { data, width: W, height: H };
}

export function skyColor(ph, star) {
  if (ph.pressure < 0.03) return [4, 6, 14];
  const tint = { M: [190, 110, 90], K: [160, 160, 180], G: [110, 170, 240], F: [120, 180, 255], A: [140, 150, 255] }[star];
  const thick = ph.pressure > 3 && ph.temp > 120 ? [205, 160, 90] : tint;
  return blend([4, 6, 14], thick, Math.min(1, 0.35 + ph.pressure * 0.6)).map(Math.round);
}

// Sulla Terra le specie sono quelle vere.
const EARTH_FLORA = [
  ['Quercia', 'albero', 'foresta', 20, '#3f7a32', 'albero a foglie larghe', 'vive per secoli'],
  ['Abete', 'conifera', 'pianura', 25, '#23523a', 'sempreverde con foglie ad ago', 'resiste al freddo'],
  ['Erba dei prati', 'erba', 'pianura', 0.6, '#5f9a3a', 'ricresce dopo il pascolo', 'trattiene il suolo'],
  ['Posidonia', 'alga', 'mare', 1.5, '#2f7a50', 'pianta marina del Mediterraneo', 'produce ossigeno'],
];
const EARTH_FAUNA = [
  ['Cervo', 'terra', 'erbivoro', 2, 4, '#9a6a3c', 'palchi che ricrescono ogni anno', 'vive in branco'],
  ['Lupo', 'terra', 'predatore', 1.5, 4, '#77767a', 'caccia in gruppo', 'comunica ululando'],
  ['Gabbiano', 'aria', 'predatore', 0.5, 0, '#e8eaee', 'plana sfruttando il vento', 'vive sulle coste'],
  ['Tonno', 'mare', 'predatore', 2, 0, '#3c6a92', 'nuotatore velocissimo', 'migra per migliaia di chilometri'],
];

/** Scheda di un mondo reale del Sistema Solare. */
export function realWorld(name, seed, params) {
  const base = generate({ seed, star: 'G', ...params });
  const planet = { ...base, name, body: name, flora: [], fauna: [], life: { level: 0, text: 'Nessuna forma di vita conosciuta.' } };
  const temps = { Mercurio: 167, Venere: 464, Terra: 15, Luna: -20, Marte: -63, Io: -143, Europa: -160, Ganimede: -163, Callisto: -139, Titano: -179, Plutone: -229 };
  const gravity = { Mercurio: 0.38, Venere: 0.9, Terra: 1, Luna: 0.17, Marte: 0.38, Io: 0.18, Europa: 0.13, Ganimede: 0.15, Callisto: 0.13, Titano: 0.14, Plutone: 0.06 };
  // giorno (ore), inclinazione, campo magnetico
  const spin = { Mercurio: [4222, 0, true], Venere: [2802, 177, false], Terra: [24, 23, true], Luna: [709, 7, false], Marte: [24.7, 25, false], Io: [42.5, 0, false], Europa: [85, 0, false], Ganimede: [172, 0, true], Callisto: [401, 0, false], Titano: [383, 0, false], Plutone: [153, 120, false] };
  const [day, tilt, magnetic] = spin[name];
  planet.physics = { ...base.physics, day, tilt, magnetic, locked: false, age: 4.5, temp: temps[name], gravity: gravity[name], type: name === 'Terra' ? 'Il nostro pianeta' : 'Mondo del Sistema Solare' };
  if (name === 'Terra') {
    planet.physics.surfaceWater = 'liquida';
    planet.physics.water = 0.71;
    planet.life = { level: 3, text: 'L’unico pianeta dove sappiamo che c’è vita.' };
    planet.flora = EARTH_FLORA.map(([n, form, habitat, height, color, ...traits], i) => ({ name: n, form, habitat, height, color, traits, shape: 100 + i }));
    planet.fauna = EARTH_FAUNA.map(([n, medium, role, size, legs, color, ...traits], i) => ({ name: n, medium, role, size, legs, color, traits, shape: 200 + i }));
  } else {
    planet.physics.surfaceWater = 'assente';
    planet.physics.water = 0;
  }
  return planet;
}
