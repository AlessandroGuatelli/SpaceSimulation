import { World, body, circularize, G, AU_KM, EARTH_MASS, JUPITER_MASS, SUN_RADIUS_KM } from './physics.js';

const RAD = Math.PI / 180;
export const J2000 = Date.UTC(2000, 0, 1, 12);
export const dateToDays = (d) => (d.getTime() - J2000) / 864e5;
export const daysToDate = (t) => new Date(J2000 + t * 864e5);

// Elementi orbitali medi JPL (J2000) e variazione per secolo:
// a, e, i, longitudine media, long. del perielio, long. del nodo
const PLANETS = [
  ['Mercurio', 1.660e-7, 2440, '#a9a29a', [0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593], [3.7e-7, 1.906e-5, -0.00594749, 149472.67411175, 0.16047689, -0.12534081]],
  ['Venere', 2.448e-6, 6052, '#e0b56a', [0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255], [3.9e-6, -4.107e-5, -0.0007889, 58517.81538729, 0.00268329, -0.27769418]],
  ['Terra', EARTH_MASS, 6371, '#3d7bd9', [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0], [5.62e-6, -4.392e-5, -0.01294668, 35999.37244981, 0.32327364, 0]],
  ['Marte', 3.227e-7, 3390, '#c4603c', [1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891], [1.847e-5, 7.882e-5, -0.00813131, 19140.30268499, 0.44441088, -0.29257343]],
  ['Giove', JUPITER_MASS, 69911, '#d4a878', [5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909], [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106]],
  ['Saturno', 2.858e-4, 58232, '#e3cd96', [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448], [-0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794]],
  ['Urano', 4.366e-5, 25362, '#94d6e0', [19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.9542763, 74.01692503], [-0.00196176, -4.397e-5, -0.00242939, 428.48202785, 0.40805281, 0.04240589]],
  ['Nettuno', 5.151e-5, 24622, '#4a6ee0', [30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574], [0.00026291, 5.105e-5, 0.00035372, 218.45945325, -0.32241464, -0.00508664]],
  ['Plutone', 6.55e-9, 1188, '#cbb9a4', [39.48211675, 0.2488273, 17.14001206, 238.92903833, 224.06891629, 110.30393684], [-0.00031596, 5.17e-5, 4.818e-5, 145.20780515, -0.04062942, -0.01183482]],
];

// Posizione e velocità (UA, UA/giorno) da elementi orbitali.
export function fromElements([a, e, i, L, wbar, node], mu) {
  const M = ((((L - wbar) % 360) + 540) % 360 - 180) * RAD;
  let E = M;
  for (let k = 0; k < 12; k++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  const n = Math.sqrt(mu / a ** 3), b = a * Math.sqrt(1 - e * e);
  const Ed = n / (1 - e * Math.cos(E));
  const p = [a * (Math.cos(E) - e), b * Math.sin(E)];
  const v = [-a * Math.sin(E) * Ed, b * Math.cos(E) * Ed];
  const w = (wbar - node) * RAD, O = node * RAD, I = i * RAD;
  const cw = Math.cos(w), sw = Math.sin(w), cO = Math.cos(O), sO = Math.sin(O), cI = Math.cos(I), sI = Math.sin(I);
  const rot = ([x, y]) => [
    (cw * cO - sw * sO * cI) * x + (-sw * cO - cw * sO * cI) * y,
    (cw * sO + sw * cO * cI) * x + (-sw * sO + cw * cO * cI) * y,
    sw * sI * x + cw * sI * y,
  ];
  return { pos: rot(p), vel: rot(v) };
}

// Luna: serie ridotta, dà fase e posizione corrette entro un paio di gradi.
export function moonPosition(d) {
  const at = (t) => {
    const L = (218.316 + 13.176396 * t) * RAD, M = (134.963 + 13.064993 * t) * RAD, F = (93.272 + 13.22935 * t) * RAD;
    const lon = L + 6.289 * RAD * Math.sin(M), lat = 5.128 * RAD * Math.sin(F);
    const r = (385001 - 20905 * Math.cos(M)) / AU_KM;
    return [r * Math.cos(lat) * Math.cos(lon), r * Math.cos(lat) * Math.sin(lon), r * Math.sin(lat)];
  };
  const p = at(d), q = at(d + 0.01), o = at(d - 0.01);
  return { pos: p, vel: q.map((x, i) => (x - o[i]) / 0.02) };
}

const vec = (pos, vel) => ({ x: pos[0], y: pos[1], z: pos[2], vx: vel[0], vy: vel[1], vz: vel[2] });

function moon(world, parent, name, mass, radiusKm, aKm, color, phase) {
  const a = aKm / AU_KM, v = Math.sqrt((G * (parent.mass + mass)) / a);
  const c = Math.cos(phase), s = Math.sin(phase);
  return world.add(body({
    name, kind: 'moon', mass, radiusKm, color,
    x: parent.x + a * c, y: parent.y + a * s, z: parent.z,
    vx: parent.vx - v * s, vy: parent.vy + v * c, vz: parent.vz,
  }));
}

export function sun() {
  return body({ name: 'Sole', kind: 'star', mass: 1, radiusKm: SUN_RADIUS_KM, color: '#ffd35a' });
}

export function solarSystem(date = new Date()) {
  const w = new World();
  w.time = dateToDays(date);
  const T = w.time / 36525;
  const S = w.add(sun());
  const byName = {};
  for (const [name, mass, radiusKm, color, base, rate] of PLANETS) {
    const el = base.map((v, i) => v + rate[i] * T);
    const { pos, vel } = fromElements(el, G * (1 + mass));
    byName[name] = body({ name, kind: 'planet', mass, radiusKm, color, ...vec(pos, vel), rings: name === 'Saturno' || name === 'Urano' });
    w.add(byName[name]);
  }
  // Gli elementi della "Terra" sono del baricentro Terra-Luna: li separiamo.
  const earth = byName.Terra, m = moonPosition(w.time), lunaMass = 3.694e-8, f = lunaMass / (EARTH_MASS + lunaMass);
  earth.x -= m.pos[0] * f; earth.y -= m.pos[1] * f; earth.z -= m.pos[2] * f;
  earth.vx -= m.vel[0] * f; earth.vy -= m.vel[1] * f; earth.vz -= m.vel[2] * f;
  w.add(body({
    name: 'Luna', kind: 'moon', mass: lunaMass, radiusKm: 1737, color: '#c9c9c9',
    ...vec(m.pos.map((p, i) => p + [earth.x, earth.y, earth.z][i]), m.vel.map((p, i) => p + [earth.vx, earth.vy, earth.vz][i])),
  }));
  const J = byName.Giove;
  moon(w, J, 'Io', 4.49e-8, 1822, 421700, '#e8d060', 0.3);
  moon(w, J, 'Europa', 2.41e-8, 1561, 671000, '#d9cbb0', 2.1);
  moon(w, J, 'Ganimede', 7.45e-8, 2634, 1070400, '#a89a88', 3.9);
  moon(w, J, 'Callisto', 5.41e-8, 2410, 1882700, '#776a60', 5.2);
  moon(w, byName.Saturno, 'Titano', 6.76e-8, 2575, 1221870, '#d9a24e', 1.4);

  // Comete (senza massa: sentono la gravità ma non la esercitano)
  for (const [name, a, e, i, wbar, node, tp] of [
    ['Cometa di Halley', 17.83, 0.967, 162.3, 170.0, 58.4, Date.UTC(1986, 1, 9)],
    ['Cometa di Encke', 2.215, 0.848, 11.8, 161.1, 334.6, Date.UTC(2023, 9, 22)],
  ]) {
    const n = Math.sqrt(G / a ** 3) / RAD;
    const M = n * (w.time - dateToDays(new Date(tp)));
    const { pos, vel } = fromElements([a, e, i, M + wbar, wbar, node], G);
    w.add(body({ name, kind: 'comet', radiusKm: 5, color: '#bfe8ff', ...vec(pos, vel) }));
  }

  // Sonde: traiettoria approssimata, mostrate dal 1990 in poi.
  const ref = dateToDays(new Date(Date.UTC(2026, 0, 1)));
  if (w.time > dateToDays(new Date(Date.UTC(1990, 0, 1)))) {
    for (const [name, r, lon, lat, speed] of [['Voyager 1', 169, 256, 35, 0.00978], ['Voyager 2', 141, 290, -38, 0.00886]]) {
      const u = [Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD)];
      const d = r + speed * (w.time - ref);
      w.add(body({ name, kind: 'probe', radiusKm: 0.01, color: '#7dffb0', ...vec(u.map((c) => c * d), u.map((c) => c * speed)) }));
    }
  }
  // ISS: orbita bassa attorno alla Terra, solo disegnata (troppo veloce per simularla col resto)
  w.iss = { parent: earth, radius: (6371 + 420) / AU_KM, periodDays: 92.9 / 1440, incl: 51.6 * RAD };
  return w;
}

export function random(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const STAR_TYPES = [
  // tipo, massa min, massa max, colore, frequenza
  ['M', 0.1, 0.45, '#ff8a5c', 0.6],
  ['K', 0.45, 0.8, '#ffc07a', 0.16],
  ['G', 0.8, 1.05, '#ffd35a', 0.1],
  ['F', 1.05, 1.4, '#fff3c4', 0.06],
  ['A', 1.4, 2.1, '#f2f5ff', 0.04],
  ['B', 2.1, 16, '#b9ccff', 0.03],
  ['O', 16, 50, '#93b0ff', 0.01],
];

export function starInfo(seed) {
  const r = random(seed);
  let x = r(), t = STAR_TYPES[0];
  for (const s of STAR_TYPES) { t = s; if ((x -= s[4]) <= 0) break; }
  const mass = t[1] + r() * (t[2] - t[1]);
  const L = 'KLMNPRSTVX', V = 'aeiou';
  const pick = (s) => s[Math.floor(r() * s.length)];
  const name = `${pick(L)}${pick(V)}${pick(L).toLowerCase()}${pick(V)}-${100 + (seed % 900)}`;
  return { seed, name, type: t[0], mass, color: t[3], planets: Math.floor(r() * 8) + 1 };
}

export function proceduralSystem(seed) {
  const info = starInfo(seed), r = random(seed * 7 + 3), w = new World();
  const S = w.add(body({ name: info.name, kind: 'star', mass: info.mass, radiusKm: SUN_RADIUS_KM * info.mass ** 0.8, color: info.color }));
  let a = 0.15 + r() * 0.3;
  const hot = Math.sqrt(info.mass ** 3.5); // distanza della zona abitabile
  for (let i = 0; i < info.planets; i++) {
    const giant = a > hot * 1.8 && r() < 0.6;
    const mass = giant ? JUPITER_MASS * (0.1 + r() * 2) : EARTH_MASS * (0.1 + r() * 4);
    const habitable = !giant && a > hot * 0.85 && a < hot * 1.6;
    const color = habitable ? '#3fa7c9' : giant ? ['#d4a878', '#94d6e0', '#e3cd96', '#7a8ee0'][Math.floor(r() * 4)] : ['#a9a29a', '#c4603c', '#e0b56a', '#8d7b6a'][Math.floor(r() * 4)];
    const p = body({
      name: `${info.name} ${'bcdefghij'[i]}${habitable ? ' (abitabile?)' : ''}`, kind: 'planet', mass, color,
      radiusKm: giant ? 69911 * (0.4 + r() * 0.7) : 6371 * (mass / EARTH_MASS) ** 0.28,
      rings: giant && r() < 0.35,
    });
    const th = r() * Math.PI * 2;
    Object.assign(p, { x: a * Math.cos(th), y: a * Math.sin(th), z: (r() - 0.5) * 0.04 * a });
    circularize(p, S);
    w.add(p);
    a *= 1.5 + r() * 0.5;
  }
  return w;
}

function ring(w, center, n, rMin, rMax, seed, o) {
  const r = random(seed);
  for (let i = 0; i < n; i++) {
    const a = rMin + r() * (rMax - rMin), th = r() * Math.PI * 2;
    const b = body({ ...o, x: center.x + a * Math.cos(th), y: center.y + a * Math.sin(th), z: (r() - 0.5) * 0.01 * a });
    circularize(b, center);
    w.add(b);
  }
}

export const SCENARIOS = {
  solare: { name: 'Sistema Solare', make: (date) => solarSystem(date) },
  giove: {
    name: 'E se Giove fosse una stella?',
    make: (date) => {
      const w = solarSystem(date);
      const J = w.bodies.find((b) => b.name === 'Giove');
      Object.assign(J, { kind: 'star', mass: 0.3, radiusKm: 210000, color: '#ff8a5c', name: 'Giove (nana rossa)' });
      return w;
    },
  },
  binaria: {
    name: 'Due soli',
    make: () => {
      const w = new World();
      const v = Math.sqrt((G * 1) / (4 * 0.2));
      const A = w.add(body({ name: 'Alfa', kind: 'star', mass: 1, radiusKm: SUN_RADIUS_KM, color: '#ffd35a', x: -0.2, vy: -v }));
      w.add(body({ name: 'Beta', kind: 'star', mass: 1, radiusKm: SUN_RADIUS_KM, color: '#ff8a5c', x: 0.2, vy: v }));
      const c = body({ mass: 2, x: 0, y: 0 });
      [1.4, 2.1, 3].forEach((a, i) => {
        const p = body({ name: `Tatooine ${i + 1}`, mass: EARTH_MASS * (i + 1), radiusKm: 6000, color: ['#c9a06a', '#3d7bd9', '#d4a878'][i], x: a * Math.cos(i * 2), y: a * Math.sin(i * 2) });
        circularize(p, c);
        w.add(p);
      });
      w.focus = A;
      return w;
    },
  },
  buconero: {
    name: 'Buco nero',
    make: () => {
      const w = new World();
      const H = w.add(body({ name: 'Buco nero', kind: 'blackhole', mass: 1e6, radiusKm: 2.953e6, color: '#000000' }));
      ring(w, H, 90, 0.15, 0.6, 5, { name: 'Gas', kind: 'asteroid', radiusKm: 20000, color: '#ffae5c', debris: true });
      ring(w, H, 3, 1.2, 3, 9, { name: 'Stella catturata', kind: 'star', mass: 1, radiusKm: SUN_RADIUS_KM, color: '#b9ccff' });
      return w;
    },
  },
  caos: {
    name: 'Nascita dei pianeti (collisioni)',
    make: () => {
      const w = new World();
      const S = w.add(sun());
      const r = random(11);
      for (let i = 0; i < 70; i++) {
        const a = 0.6 + r() * 1.4, th = r() * Math.PI * 2;
        const b = body({ name: `Protopianeta ${i + 1}`, mass: EARTH_MASS * (1 + r() * 8), radiusKm: 4000 + r() * 4000, color: ['#a9a29a', '#c4603c', '#e0b56a', '#3d7bd9'][i % 4], x: a * Math.cos(th), y: a * Math.sin(th), z: (r() - 0.5) * 0.02 });
        circularize(b, S);
        b.vx *= 0.92 + r() * 0.16;
        b.vy *= 0.92 + r() * 0.16;
        w.add(b);
      }
      w.collisionScale = 250;
      w.roche = false;
      return w;
    },
  },
  roche: {
    name: 'Una luna distrutta dalle maree',
    make: () => {
      const w = new World();
      const S = w.add(body({ name: 'Gigante gassoso', mass: JUPITER_MASS, radiusKm: 69911, color: '#d4a878' }));
      const a = 200000 / AU_KM;
      const m = body({ name: 'Luna condannata', kind: 'moon', mass: 2e-8, radiusKm: 1600, color: '#c9c9c9', x: a });
      circularize(m, S);
      m.vy *= 0.85;
      w.add(m);
      return w;
    },
  },
  vuoto: { name: 'Spazio vuoto', make: () => { const w = new World(); w.add(sun()); return w; } },
};

export const CREATE = {
  terra: { name: 'Pianeta roccioso', kind: 'planet', mass: EARTH_MASS, radiusKm: 6371, color: '#3d7bd9' },
  gigante: { name: 'Gigante gassoso', kind: 'planet', mass: JUPITER_MASS, radiusKm: 69911, color: '#d4a878', rings: true },
  luna: { name: 'Luna', kind: 'moon', mass: 3.7e-8, radiusKm: 1737, color: '#c9c9c9' },
  asteroide: { name: 'Asteroide', kind: 'asteroid', mass: 1e-12, radiusKm: 200, color: '#8d7b6a' },
  cometa: { name: 'Cometa', kind: 'comet', mass: 0, radiusKm: 5, color: '#bfe8ff' },
  stella: { name: 'Stella', kind: 'star', mass: 1, radiusKm: SUN_RADIUS_KM, color: '#ffd35a' },
  supergigante: { name: 'Stella massiccia', kind: 'star', mass: 25, radiusKm: SUN_RADIUS_KM * 10, color: '#93b0ff' },
  neutroni: { name: 'Stella di neutroni', kind: 'neutron', mass: 1.4, radiusKm: 11, color: '#bcd4ff' },
  buconero: { name: 'Buco nero', kind: 'blackhole', mass: 10, radiusKm: 29.5, color: '#000000' },
};
