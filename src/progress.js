// Progressi del giocatore: specie, mondi, minerali, potenziamenti, basi e missioni.
const KEY = 'spazio-progressi';

export const UPGRADES = {
  motore: { name: 'Motore a ioni', text: '+35% di velocità in volo', cost: [20, 45, 90] },
  scanner: { name: 'Scanner', text: 'riconosce le specie da più lontano', cost: [10, 25, 50] },
  zaino: { name: 'Zaino a razzo', text: 'voli più in alto', cost: [15, 30, 60] },
};

export const BUILDINGS = {
  rifugio: { name: 'Rifugio', cost: 10 },
  lampione: { name: 'Lampione', cost: 4 },
  antenna: { name: 'Antenna', cost: 6 },
  serra: { name: 'Serra', cost: 8 },
};

const count = (o) => Object.keys(o).length;
const built = (d) => Object.values(d.bases).reduce((n, list) => n + list.length, 0);
export const MISSIONS = [
  { id: 'atterra', text: 'Atterra su un mondo', reward: 10, goal: 1, have: (d) => d.worlds.length },
  { id: 'luna', text: 'Cammina sulla Luna', reward: 15, goal: 1, have: (d) => +d.worlds.includes('Luna') },
  { id: 'marte', text: 'Atterra su Marte', reward: 15, goal: 1, have: (d) => +d.worlds.includes('Marte') },
  { id: 'specie5', text: 'Scopri 5 specie', reward: 20, goal: 5, have: (d) => count(d.species) },
  { id: 'alieno', text: 'Scopri una specie aliena', reward: 20, goal: 1, have: (d) => +Object.values(d.species).some((s) => s.world !== 'Terra') },
  { id: 'base', text: 'Costruisci 3 strutture', reward: 20, goal: 3, have: built },
  { id: 'salto', text: 'Salta verso un’altra stella', reward: 25, goal: 1, have: (d) => +d.flags.salto || 0 },
  { id: 'buco', text: 'Avvicinati a un buco nero', reward: 30, goal: 1, have: (d) => +d.flags.buco || 0 },
  { id: 'mondi5', text: 'Visita 5 mondi diversi', reward: 40, goal: 5, have: (d) => d.worlds.length },
  { id: 'specie20', text: 'Scopri 20 specie', reward: 50, goal: 20, have: (d) => count(d.species) },
  { id: 'orbita', text: 'Porta un razzo in orbita', reward: 30, goal: 1, have: (d) => +d.flags.orbita || 0 },
];

const empty = () => ({ species: {}, worlds: [], minerals: 0, upgrades: {}, done: [], bases: {}, flags: {} });

export class Progress {
  constructor(store = globalThis.localStorage) {
    this.store = store;
    this.data = empty();
    try { Object.assign(this.data, JSON.parse(store?.getItem(KEY) || '{}')); } catch { /* si riparte da zero */ }
  }

  save() {
    try { this.store?.setItem(KEY, JSON.stringify(this.data)); } catch { /* memoria non disponibile */ }
  }

  visit(world) {
    if (!this.data.worlds.includes(world)) { this.data.worlds.push(world); this.save(); }
  }

  discover(world, info) {
    const key = `${world}/${info.name}`;
    if (this.data.species[key]) return false;
    this.data.species[key] = { world, ...info };
    this.save();
    return true;
  }

  flag(name) {
    if (!this.data.flags[name]) { this.data.flags[name] = true; this.save(); }
  }

  addMinerals(n) { this.data.minerals += n; this.save(); }

  spend(n) {
    if (this.data.minerals < n) return false;
    this.data.minerals -= n;
    this.save();
    return true;
  }

  level(id) { return this.data.upgrades[id] || 0; }

  buy(id) {
    const cost = UPGRADES[id].cost[this.level(id)];
    if (cost === undefined || !this.spend(cost)) return false;
    this.data.upgrades[id] = this.level(id) + 1;
    this.save();
    return true;
  }

  /** Segna le missioni appena completate, assegna i premi e le restituisce. */
  check() {
    const fresh = MISSIONS.filter((m) => !this.data.done.includes(m.id) && m.have(this.data) >= m.goal);
    for (const m of fresh) { this.data.done.push(m.id); this.data.minerals += m.reward; }
    if (fresh.length) this.save();
    return fresh;
  }
}
