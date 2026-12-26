import { View } from './render.js';
import { Galaxy } from './galaxy.js';
import { RocketGame } from './rocket-ui.js';
import { PlanetLab } from './planet-ui.js';
import { FlightSim } from './flight.js';
import { Surface } from './surface.js';
import { input, lookOn, hold, resetInput } from './input.js';
import { ART } from './visuals.js';
import { body, orbit, circularize, evolveStar, AU_KM, EARTH_MASS, G } from './physics.js';
import { SCENARIOS, CREATE, proceduralSystem, daysToDate } from './data.js';
import { randomParams } from './planetgen.js';
import { Progress, BUILDINGS } from './progress.js';
import { Sound } from './audio.js';
import { renderDiary } from './diary.js';
import { spawnShip, burn, predict, directions, MISSIONS, KMS } from './ship.js';

const $ = (s) => document.querySelector(s);
const view = new View($('#view'));
const galaxy = new Galaxy(view.renderer);
const progress = new Progress();
const sound = new Sound();
addEventListener('pointerdown', () => sound.start());
addEventListener('keydown', () => sound.start());
const rocket = new RocketGame(view.renderer, progress, sound);
const lab = new PlanetLab(view.renderer);
const surface = new Surface(view.renderer, progress, sound);
let flight = null; // creato al primo volo

let world, focus, ship, selectedStar;
let tab = 'home', from = 'planet', paused = false, direction = 1, placing = false, autoCirc = false;
let effective = 0, frame = 0, editBase = null;

// ---------- telefono: un pannello alla volta e comandi sotto i pollici ----------
const phone = matchMedia('(max-width: 720px), (pointer: coarse) and (max-height: 500px)');
function sheet(name = '') {
  document.body.dataset.sheet = name;
  $('#openLeft').classList.toggle('on', name === 'left');
  $('#openRight').classList.toggle('on', name === 'right');
  layout();
}
function layout() {
  const small = phone.matches;
  document.body.classList.toggle('phone', small);
  const move = (el, target) => { if (el.parentElement !== target) target.appendChild(el); };
  move($('#telemetry'), small && tab === 'rocket' ? $('#hud') : $('#telemetryHome'));
  move($('#flight'), small && tab === 'rocket' ? $('#dock') : $('#flightHome'));
  move($('#burns'), small && tab === 'space' && ship?.alive ? $('#dock') : $('#burnHome'));
  // quanto schermo è coperto dal basso, per tenere la scena centrata nel resto
  requestAnimationFrame(() => {
    const landscape = innerWidth > innerHeight;
    document.body.style.setProperty('--foot', `${$('#foot').offsetHeight}px`);
    let covered = 0;
    if (small && !landscape) {
      const open = document.body.dataset.sheet;
      const top = open ? $(`#${open}`).getBoundingClientRect().top : [...$('#foot').children].reduce((y, el) => (el.offsetHeight ? Math.min(y, el.getBoundingClientRect().top) : y), innerHeight);
      covered = Math.max(0, innerHeight - top);
    }
    view.inset = galaxy.inset = rocket.inset = lab.inset = covered;
  });
}
const done = new Set();
const PLACE = { Mercurio: { distance: 0.39 }, Venere: { distance: 0.72 }, Marte: { distance: 1.52, mass: 0.11 }, Luna: { mass: 0.012 }, Io: { distance: 5.2 }, Europa: { distance: 5.2 }, Ganimede: { distance: 5.2 }, Callisto: { distance: 5.2 }, Titano: { distance: 9.5 }, Plutone: { distance: 39 } };
// Acqua e atmosfera misurate per i mondi che conosciamo.
const KNOWN = {
  Mercurio: { water: 0, pressure: 0 }, Venere: { water: 0, pressure: 92 }, Terra: { water: 0.71, pressure: 1 },
  Marte: { water: 0.02, pressure: 0.006 }, Luna: { water: 0, pressure: 0 }, Plutone: { water: 0.6, pressure: 0 },
  Io: { water: 0, pressure: 0 }, Europa: { water: 1, pressure: 0 }, Ganimede: { water: 0.8, pressure: 0 },
  Callisto: { water: 0.6, pressure: 0 }, Titano: { water: 0.4, pressure: 1.45 },
};

const fmt = (n, d = 2) => n.toLocaleString('it-IT', { maximumFractionDigits: d });
const dist = (au) => (!Number.isFinite(au) ? '∞' : au < 0.05 ? `${fmt(au * AU_KM, 0)} km` : `${fmt(au, 3)} UA`);
const rate = () => direction * 10 ** Number($('#speed').value); // giorni simulati al secondo

function toast(text) {
  const t = $('#toast');
  t.textContent = text;
  t.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('show'), 3500);
}

function setFocus(b, zoom = false) {
  if (!b) return;
  focus = b;
  editBase = null;
  $('#mass').value = 0;
  $('#speedMul').value = 1;
  if (zoom) {
    const d = { star: 0.3, blackhole: 0.5, planet: 0.0002, moon: 0.0001, ship: 0.0015, comet: 0.3, probe: 0.5 }[b.kind] || 0.05;
    view.camera.position.setLength(Math.max(d, (b.radiusKm / AU_KM) * 8));
  }
  refreshFocusList();
}

let listSig = '';
function refreshFocusList() {
  const list = world.bodies.filter((b) => !b.debris);
  const sig = list.map((b) => b.id + b.name).join() + focus?.id;
  if (sig === listSig || document.activeElement === $('#focus')) return;
  listSig = sig;
  $('#focus').replaceChildren(...list.map((b) => new Option(b.name, b.id, false, b === focus)));
}

function load(w, { distance = 4, belt = false, speed = 0.7 } = {}) {
  world = w;
  ship = null;
  autoCirc = false;
  listSig = '';
  view.reset();
  if (belt) view.addBelt();
  view.camera.position.set(0, distance * 0.75, distance * 0.66);
  $('#shipPanel').hidden = true;
  layout();
  $('#speed').value = speed;
  $('#collisions').checked = w.collisions;
  direction = 1;
  setFocus(w.focus || w.bodies.reduce((a, b) => (b.mass > a.mass ? b : a)));
  view.record(world);
}

function selectedDate() {
  const v = $('#date').value;
  return v ? new Date(`${v}T12:00:00Z`) : new Date();
}

function loadScenario() {
  const id = $('#scenario').value;
  const opts = {
    solare: { belt: true, distance: 4.5 }, giove: { belt: true, distance: 14, speed: 1.3 }, binaria: { distance: 6 },
    buconero: { distance: 3, speed: -2 }, caos: { distance: 4, speed: 1 }, roche: { distance: 0.008, speed: -1.6 }, vuoto: { distance: 4 },
  }[id];
  load(SCENARIOS[id].make(selectedDate()), opts);
  sheet();
}

const TITLES = { fly: 'Volo', surface: 'Esplorazione', planet: 'Pianeti', space: 'Il cielo', rocket: 'Razzi', galaxy: 'Galassie' };
const HINTS = { fly: 'Trascina per virare · tieni premuto “Motori”', surface: 'Levetta per camminare · trascina per guardarti attorno' };

function setTab(name) {
  tab = name;
  const playing = name === 'fly' || name === 'surface';
  document.querySelectorAll('[data-for]').forEach((e) => { e.hidden = e.dataset.for !== name; });
  document.querySelectorAll('[data-play]').forEach((e) => { if (e.dataset.play !== name) e.style.display = 'none'; else e.style.display = ''; });
  $('#home').hidden = name !== 'home';
  $('#tabs').hidden = name === 'home';
  $('#title').textContent = TITLES[name] || '';
  $('#play').hidden = !playing;
  $('#flightLabels').hidden = name !== 'fly';
  $('#targets').hidden = $('#jumps').hidden = $('#builds').hidden = true;
  $('#diary').hidden = true;
  $('#fade').style.opacity = 0;
  sound.set();
  if (flight) flight.approach = flight.warp = null;
  $('#left').hidden = $('#right').hidden = !['space', 'galaxy', 'rocket', 'planet'].includes(name);
  $('#foot').style.display = playing || name === 'home' ? 'none' : '';
  view.labels.hidden = name !== 'space';
  view.controls.enabled = name === 'space';
  galaxy.controls.enabled = name === 'galaxy';
  lab.controls.enabled = name === 'planet';
  $('#right').classList.toggle('wide', name === 'planet');
  $('#bottom').hidden = name !== 'space' && name !== 'galaxy';
  $('#speed').hidden = false;
  $('#reverse').hidden = name !== 'space';
  rocket.active = name === 'rocket';
  $('#bottom').dataset.tab = name;
  resetInput();
  if (HINTS[name]) {
    $('#playHint').textContent = HINTS[name];
    $('#playHint').style.opacity = 1;
    clearTimeout(setTab.timer);
    setTab.timer = setTimeout(() => { $('#playHint').style.opacity = 0; }, 6000);
  }
  if (name === 'fly') {
    flight ||= new FlightSim(view.renderer, progress, sound);
    flight.resize(innerWidth, innerHeight);
  }
  if (name === 'surface') surface.resize(innerWidth, innerHeight);
  sheet();
}

function land(planet, origin) {
  from = origin;
  surface.load(planet);
  progress.visit(planet.name);
  setTab('surface');
}
for (const card of document.querySelectorAll('[data-art]')) {
  const orb = Object.assign(document.createElement('i'), { className: 'orb' });
  orb.style.backgroundImage = `url(${ART[card.dataset.art]})`;
  card.prepend(orb);
}
lab.onLand = (planet) => {
  if (planet.physics.pressure > 50 && !planet.body) return toast('Atmosfera troppo densa per atterrare.');
  land(planet, 'planet');
};
$('#landBtn').onclick = () => {
  const name = flight.landTarget;
  if (!name) return;
  const invented = flight.bodies.find((b) => b.name === name)?.planet;
  flight.land(() => {
    if (invented) return land(invented, 'fly');
    lab.loadReal(name, { distance: 1, mass: 1, water: 0, pressure: 0, ...KNOWN[name], ...PLACE[name] });
    land(lab.planet, 'fly');
  });
};
$('#backBtn').onclick = () => surface.takeoff(() => setTab(from));
const openOnly = (id) => { for (const other of ['targets', 'jumps']) $(`#${other}`).hidden = other !== id || !$(`#${other}`).hidden; };
$('#goBtn').onclick = () => openOnly('targets');
$('#jumpBtn').onclick = () => openOnly('jumps');
$('#timeBtn').onclick = () => surface.weather.skip();
$('#buildBtn').onclick = () => { $('#builds').hidden = !$('#builds').hidden; };
$('#builds').replaceChildren(...Object.entries(BUILDINGS).map(([id, b]) => {
  const el = document.createElement('button');
  el.textContent = `${b.name} · ${b.cost} minerali`;
  el.onclick = () => {
    toast(surface.outpost.build(id));
    surface.counter();
    $('#builds').hidden = true;
  };
  return el;
}));
const openDiary = () => {
  renderDiary(progress, () => sound.pickup());
  $('#diary').hidden = false;
};
$('#diaryBtn').onclick = () => ($('#diary').hidden ? openDiary() : ($('#diary').hidden = true));
$('#homeDiary').onclick = openDiary;
$('#diaryClose').onclick = () => { $('#diary').hidden = true; };
const showMute = () => document.querySelectorAll('.muteBtn').forEach((b) => { b.style.opacity = sound.muted ? 0.45 : 1; });
document.querySelectorAll('.muteBtn').forEach((b) => { b.onclick = () => { sound.start(); sound.toggle(); showMute(); toast(sound.muted ? 'Suono spento' : 'Suono acceso'); }; });
showMute();
// installabile sul telefono (solo dal sito, non dal file)
if (location.protocol === 'https:' || location.hostname === 'localhost') {
  document.head.append(Object.assign(document.createElement('link'), { rel: 'manifest', href: 'manifest.webmanifest' }),
    Object.assign(document.createElement('link'), { rel: 'apple-touch-icon', href: 'icon-192.png' }));
  navigator.serviceWorker?.register('sw.js').catch(() => {});
}
$('#runBtn').onclick = () => { input.keys.run = !input.keys.run; $('#runBtn').classList.toggle('on', input.keys.run); };
document.querySelectorAll('[data-hold]').forEach((el) => hold(el, el.dataset.hold));
lookOn(view.renderer.domElement);
addEventListener('resize', () => { flight?.resize(innerWidth, innerHeight); surface.resize(innerWidth, innerHeight); });

// ---------- pannello di sinistra ----------
for (const [id, s] of Object.entries(SCENARIOS)) $('#scenario').add(new Option(s.name, id));
for (const [id, s] of Object.entries(CREATE)) $('#kind').add(new Option(s.name, id));
$('#date').value = new Date().toISOString().slice(0, 10);
$('#scenario').onchange = loadScenario;
$('#date').onchange = loadScenario;
$('#today').onclick = () => { $('#date').value = new Date().toISOString().slice(0, 10); $('#scenario').value = 'solare'; loadScenario(); };
$('#birthday').onclick = () => {
  // la data resta solo nel browser di chi usa il simulatore
  let day = null;
  try { day = localStorage.getItem('compleanno'); } catch { /* memoria non disponibile */ }
  const input = prompt('La tua data di nascita (giorno/mese/anno)', day ? day.split('-').reverse().join('/') : '');
  const m = input?.trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (!m) return input ? toast('Scrivi la data così: 31/12/1999') : undefined;
  day = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  if (Number.isNaN(Date.parse(day))) return toast('Data non valida.');
  try { localStorage.setItem('compleanno', day); } catch { /* pazienza */ }
  $('#date').value = day;
  $('#scenario').value = 'solare';
  loadScenario();
  if (!paused) $('#pause').onclick();
  toast(`Il cielo del giorno in cui è iniziato tutto: ${input}`);
};
$('#focus').onchange = (e) => { setFocus(world.bodies.find((b) => b.id === Number(e.target.value)), true); e.target.blur(); if (phone.matches) sheet(); };
$('#create').onclick = () => {
  placing = !placing;
  $('#create').classList.toggle('on', placing);
  view.controls.enabled = !placing;
  if (placing && phone.matches) { sheet(); toast('Tocca il punto dove metterlo, o trascina per lanciarlo'); }
};
$('#boost').oninput = (e) => { view.sizeBoost = Number(e.target.value); };
$('#trails').onchange = (e) => { view.showTrails = e.target.checked; };
$('#names').onchange = (e) => { view.showLabels = e.target.checked; };
$('#collisions').onchange = (e) => { world.collisions = e.target.checked; };
for (const side of ['Left', 'Right']) {
  $(`#open${side}`).onclick = () => sheet(document.body.dataset.sheet === side.toLowerCase() ? '' : side.toLowerCase());
}
phone.addEventListener('change', layout);
addEventListener('resize', layout);
$('#helpBtn').onclick = () => { $('#help').hidden = !$('#help').hidden; };
$('#helpClose').onclick = () => { $('#help').hidden = true; };
document.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => setTab(b.dataset.tab); });

// ---------- tempo ----------
$('#pause').onclick = () => { paused = !paused; $('#pause').textContent = paused ? '▶' : '⏸'; };
$('#reverse').onclick = () => { direction *= -1; $('#reverse').classList.toggle('on', direction < 0); };
$('#speed').oninput = () => { if (paused) $('#pause').onclick(); };

// ---------- corpo selezionato ----------
const base = () => (editBase ??= { mass: focus.mass, v: velocityRel() });
function velocityRel() {
  const r = world.dominant(focus);
  return { ref: r, v: [focus.vx - (r?.vx ?? 0), focus.vy - (r?.vy ?? 0), focus.vz - (r?.vz ?? 0)] };
}
$('#mass').oninput = (e) => { focus.mass = base().mass * 10 ** Number(e.target.value); world._dirty = true; };
$('#speedMul').oninput = (e) => {
  const { ref, v } = base().v, k = Number(e.target.value);
  [focus.vx, focus.vy, focus.vz] = v.map((x, i) => x * k + (ref ? [ref.vx, ref.vy, ref.vz][i] : 0));
};
$('#evolve').onclick = () => {
  const r = evolveStar(world, focus);
  if (!r) return toast('Solo le stelle possono invecchiare.');
  toast({ giant: 'La stella diventa una gigante rossa', supernova: 'Supernova!', nebula: 'Nebulosa planetaria: resta una nana bianca' }[r]);
  listSig = '';
};
$('#circ').onclick = () => {
  const r = world.dominant(focus);
  if (r) circularize(focus, r);
  else toast('Non c’è un corpo più grande attorno a cui orbitare.');
};
$('#del').onclick = () => {
  if (world.bodies.length < 2) return toast('È l’ultimo corpo.');
  world.remove(focus);
  if (focus === ship) { ship = null; $('#shipPanel').hidden = true; layout(); }
  setFocus(world.bodies[0]);
};

// Porta il corpo selezionato nel generatore di pianeti, con i suoi dati veri.
$('#explore').onclick = () => {
  const star = world.bodies.find((b) => b.kind === 'star');
  if (!star) return toast('Senza una stella non c’è luce da studiare.');
  const known = KNOWN[focus.name] || {};
  const seed = [...focus.name].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 999983, 7);
  const type = star.mass < 0.55 ? 'M' : star.mass < 0.85 ? 'K' : star.mass < 1.15 ? 'G' : star.mass < 1.5 ? 'F' : 'A';
  const distance = Math.hypot(focus.x - star.x, focus.y - star.y, focus.z - star.z);
  const mass = focus.mass / EARTH_MASS;
  if (mass > 12) return toast('È un gigante gassoso: non ha una superficie da esplorare.');
  if (KNOWN[focus.name]) lab.loadReal(focus.name, { distance: +distance.toFixed(3), mass: +Math.max(0.01, mass).toFixed(3), ...known });
  else lab.load({ ...randomParams(seed), star: type, distance: +distance.toFixed(3), mass: +Math.max(0.01, mass).toFixed(3) });
  setTab('planet');
};

// ---------- astronave ----------
$('#launch').onclick = () => {
  if (ship?.alive) return setFocus(ship, true);
  const home = world.bodies.find((b) => b.name === 'Terra') || world.bodies.find((b) => b.kind === 'planet') || focus;
  ship = spawnShip(world, home);
  $('#shipPanel').hidden = false;
  $('#speed').value = -1.3;
  setFocus(ship, true);
  view.camera.position.setLength(0.0012);
  sheet();
  toast(`Astronave in orbita attorno a: ${home.name}`);
};
function thrust(dir) {
  if (!ship?.alive) return;
  autoCirc = false;
  burn(world, ship, world.dominant(ship), dir, Number($('#dv').value));
}
document.querySelectorAll('[data-burn]').forEach((b) => { b.onclick = () => thrust(b.dataset.burn); });
$('#autoCirc').onclick = () => {
  if (!ship?.alive) return;
  const ref = world.dominant(ship);
  const before = [ship.vx, ship.vy, ship.vz];
  circularize(ship, ref);
  const dv = Math.hypot(ship.vx - before[0], ship.vy - before[1], ship.vz - before[2]) * KMS;
  ship.used += dv;
  toast(`Orbita circolare attorno a ${ref.name} (Δv ${fmt(dv)} km/s)`);
};
addEventListener('keydown', (e) => {
  if (tab !== 'space' || e.repeat || ['INPUT', 'SELECT'].includes(document.activeElement?.tagName)) return;
  const dir = { KeyW: 'pro', KeyS: 'retro', KeyD: 'out', KeyA: 'in', KeyE: 'up', KeyQ: 'down' }[e.code];
  if (dir) thrust(dir);
});

// ---------- puntatore: selezione e creazione ----------
let down = null;
const canvas = view.renderer.domElement;
canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
canvas.addEventListener('pointerup', (e) => {
  if (!down) return;
  const start = down, moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
  down = null;
  if (tab === 'galaxy') {
    if (moved < 6) showStar(galaxy.pick(e.clientX, e.clientY));
    return;
  }
  if (placing) return place(start, { x: e.clientX, y: e.clientY }, moved);
  if (moved < 6) {
    const b = view.pick(world, e.clientX, e.clientY);
    if (b) setFocus(b);
  }
});

function place(from, to, moved) {
  const center = focus, p = view.pointOnPlane(from.x, from.y, center.z);
  if (!p) return toast('Guarda il piano un po’ dall’alto.');
  const spec = CREATE[$('#kind').value];
  const b = body({ ...spec, name: `${spec.name} ${world.bodies.length}`, ...p });
  const d = Math.hypot(b.x - center.x, b.y - center.y);
  // attorno al corpo più pesante fra quello seguito e quello dominante
  const ref = b.mass > center.mass ? null : center;
  if (ref && moved < 6) circularize(b, ref);
  else {
    Object.assign(b, { vx: center.vx, vy: center.vy, vz: center.vz });
    const q = moved >= 6 && view.pointOnPlane(to.x, to.y, center.z);
    if (q) {
      // trascinamento lungo quanto la distanza dal centro = velocità di orbita
      const k = Math.sqrt((G * (center.mass + b.mass)) / d) / d;
      b.vx += (q.x - p.x) * k;
      b.vy += (q.y - p.y) * k;
    }
  }
  b.px = b.x; b.py = b.y; b.pz = b.z;
  world.add(b);
  view.record(world);
  toast(`${spec.name} creato`);
  $('#create').onclick();
}

// ---------- galassie ----------
function gMode(mode) {
  galaxy.setMode(mode);
  $('#gSpiral').classList.toggle('on', mode === 'spiral');
  $('#gCollision').classList.toggle('on', mode === 'collision');
  $('#gHelp').textContent = mode === 'spiral'
    ? 'Ruota e ingrandisci. Tocca una stella per scoprire il suo sistema planetario.'
    : 'Due galassie a spirale si scontrano: guarda le code di stelle che si formano. Usa la barra in basso per la velocità.';
  $('#starInfo').textContent = mode === 'spiral' ? 'Tocca una stella.' : 'Milkomeda in formazione…';
}
$('#gSpiral').onclick = () => gMode('spiral');
$('#gCollision').onclick = () => gMode('collision');
gMode('spiral');

function showStar(s) {
  if (!s) return;
  selectedStar = s;
  if (phone.matches) sheet('right');
  $('#starInfo').innerHTML = `<b>${s.name}</b><br>Stella di tipo ${s.type}<br>Massa ${fmt(s.mass)} Soli<br>Pianeti: ${s.planets}<div class="row"><button id="visit">Visita il sistema</button></div>`;
  $('#visit').onclick = () => {
    const w = proceduralSystem(selectedStar.seed);
    const far = Math.max(...w.bodies.map((b) => Math.hypot(b.x, b.y)));
    setTab('space');
    $('#scenario').value = '';
    load(w, { distance: far * 1.6 });
    toast(`Benvenuto nel sistema ${selectedStar.name}`);
  };
}

// ---------- pannello di destra ----------
const TYPES = { star: 'Stella', planet: 'Pianeta', moon: 'Luna', asteroid: 'Asteroide', comet: 'Cometa', probe: 'Sonda', ship: 'Astronave', blackhole: 'Buco nero', neutron: 'Stella di neutroni', whitedwarf: 'Nana bianca' };

function panel() {
  const b = focus, ref = world.dominant(b);
  let html = `<b>${b.name}</b><br>${TYPES[b.kind]}`;
  if (b.kind !== 'ship' && b.kind !== 'probe') {
    html += `<br>Massa ${b.mass > 0.01 ? `${fmt(b.mass)} Soli` : `${fmt(b.mass / EARTH_MASS, 4)} Terre`}<br>Raggio ${fmt(b.radiusKm, 0)} km`;
  }
  if (ref) {
    const o = orbit(b, ref);
    const period = o.period < 2 ? `${fmt(o.period * 24, 1)} ore` : o.period < 800 ? `${fmt(o.period, 1)} giorni` : `${fmt(o.period / 365.25, 1)} anni`;
    html += `<br>Distanza da ${ref.name}: ${dist(o.r)}<br>Velocità ${fmt(o.v * KMS)} km/s<br>${o.bound ? `Orbita di ${period}` : 'Traiettoria di fuga'}`;
  }
  $('#info').innerHTML = html;
  $('#edit').hidden = b.kind === 'ship';
  $('#evolve').hidden = b.kind !== 'star';
  $('#explore').hidden = b.kind !== 'planet' && b.kind !== 'moon';

  if (ship?.alive) {
    const r = world.dominant(ship), o = orbit(ship, r);
    $('#shipInfo').innerHTML = `Attorno a ${r.name}<br>Quota ${dist(o.r - r.radiusKm / AU_KM)}<br>Velocità ${fmt(o.v * KMS)} km/s<br>Punto basso ${dist(o.peri - r.radiusKm / AU_KM)}<br>Punto alto ${o.bound ? dist(o.apo - r.radiusKm / AU_KM) : 'fuga'}<br>Δv usato ${fmt(ship.used)} km/s`;
    MISSIONS.forEach((m, i) => {
      if (!done.has(i) && m.done(world, ship)) { done.add(i); toast(`Missione completata: ${m.text}`); }
    });
    view.predict(predict(ship, r));
    view.prediction.userData.ref = r;
  } else view.predict([]);
  $('#missions').innerHTML = MISSIONS.map((m, i) => `<li class="${done.has(i) ? 'ok' : ''}">${m.text}</li>`).join('');
  refreshFocusList();
}

function handleEvents() {
  for (const e of world.events.splice(0)) {
    if (e.type === 'supernova') view.burst(e.x, e.y, e.z, '#9fc4ff', 0.9, 2500, 7);
    else if (e.type === 'nebula') view.burst(e.x, e.y, e.z, '#ff66aa', 0.45, 1800, 9);
    else if (e.type === 'crash') { toast(`L’astronave si è schiantata su ${e.into.name}`); $('#shipPanel').hidden = true; }
    else {
      view.burst(e.x, e.y, e.z, '#ffaa44', e.type === 'merge' ? 0.04 : 0.12, e.type === 'merge' ? 60 : 300, 1.5);
      if (e.type === 'roche') toast(`${e.small.name} è stata fatta a pezzi dalle maree di ${e.big.name}`);
      else if (!e.small.debris && !e.big.debris) toast(`${e.small.name} si è schiantato su ${e.big.name}`);
    }
    listSig = '';
  }
}

// ---------- ciclo principale ----------
let last = performance.now();
function tick(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  frame++;
  if (frame % 40 === 0) {
    const fresh = progress.check();
    if (fresh.length) {
      toast(`Missione completata: ${fresh.map((m) => m.text).join(', ')} (+${fresh.reduce((n, m) => n + m.reward, 0)} minerali)`);
      sound.discover();
    }
  }
  if (tab === 'fly') flight.update(dt);
  else if (tab === 'surface') surface.update(dt);
  else if (tab === 'space' || tab === 'home') {
    const want = paused ? 0 : rate() * dt;
    const got = world.advance(want);
    effective = want ? got / dt : 0;
    handleEvents();
    if (!focus.alive) setFocus(world.bodies.reduce((a, b) => (b.mass > a.mass ? b : a)));
    if (ship && !ship.alive) { ship = null; layout(); }
    if (ship) ship.heading ||= directions(ship, world.dominant(ship)).pro;
    if (got) view.record(world);
    if (frame % 12 === 1) panel();
    view.placePrediction(ship?.alive ? view.prediction.userData.ref : null);
    view.update(world, focus, dt);
    const d = daysToDate(world.time);
    const speed = Math.abs(effective);
    const label = speed >= 365 ? `${fmt(speed / 365.25, 1)} anni/s` : speed >= 1 ? `${fmt(speed, 1)} giorni/s` : speed >= 1 / 24 ? `${fmt(speed * 24, 1)} ore/s` : `${fmt(speed * 86400, 0)} s/s`;
    const capped = want && Math.abs(got) < Math.abs(want) * 0.98;
    const date = Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
    $('#clock').textContent = `${date} · ${paused ? 'in pausa' : `${direction < 0 ? '−' : ''}${label}${capped ? ' (max)' : ''}`}`;
  } else if (tab === 'galaxy') {
    galaxy.update(dt, paused ? 0 : Math.min(8, 10 ** (Number($('#speed').value) * 0.5)));
    $('#clock').textContent = galaxy.mode === 'collision' ? (paused ? 'in pausa' : 'collisione in corso') : 'galassia';
  } else if (tab === 'planet') lab.update(dt);
  else rocket.update(dt);
  requestAnimationFrame(tick);
}

load(SCENARIOS.solare.make(new Date()), { belt: true, distance: phone.matches ? 6.5 : 4.5 });
window.sim = { get world() { return world; }, view, galaxy, rocket, lab, surface, progress, sound, get flight() { return flight; } };
setTab('home');
requestAnimationFrame(tick);
