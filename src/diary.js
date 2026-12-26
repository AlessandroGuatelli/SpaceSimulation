// Il diario: missioni, potenziamenti, specie scoperte e mondi visitati.
import { MISSIONS, UPGRADES } from './progress.js';

const $ = (s) => document.querySelector(s);

export function renderDiary(progress, onBuy) {
  const d = progress.data;
  const missions = MISSIONS.map((m) => {
    const done = d.done.includes(m.id);
    return `<li class="${done ? 'ok' : ''}">${m.text} <small>${done ? '' : `${Math.min(m.goal, m.have(d))}/${m.goal} · premio ${m.reward}`}</small></li>`;
  }).join('');
  const upgrades = Object.entries(UPGRADES).map(([id, u]) => {
    const level = progress.level(id), cost = u.cost[level];
    return `<div class="upgrade"><div><b>${u.name}</b> ${'●'.repeat(level)}${'○'.repeat(u.cost.length - level)}<br><small>${u.text}</small></div>
      <button data-buy="${id}" ${cost === undefined || d.minerals < cost ? 'disabled' : ''}>${cost === undefined ? 'Al massimo' : `${cost} minerali`}</button></div>`;
  }).join('');
  const species = Object.entries(d.species).map(([, s]) => `<figure><img alt="" src="${s.img}"><figcaption><b>${s.name}</b><br>${s.world}<br><small>${s.text}</small></figcaption></figure>`).join('');
  $('#diaryBody').innerHTML = `
    <p>Minerali: <b>${d.minerals}</b></p>
    <h3>Missioni</h3><ul class="goals">${missions}</ul>
    <h3>Potenziamenti</h3>${upgrades}
    <h3>Specie scoperte (${Object.keys(d.species).length})</h3>
    <div class="species">${species || '<small>Scendi su un pianeta con la vita e avvicinati a piante e animali.</small>'}</div>
    <h3>Mondi visitati (${d.worlds.length})</h3><p>${d.worlds.join(', ') || '<small>Ancora nessuno.</small>'}</p>`;
  for (const b of $('#diaryBody').querySelectorAll('[data-buy]')) {
    b.onclick = () => { if (progress.buy(b.dataset.buy)) { onBuy?.(); renderDiary(progress, onBuy); } };
  }
}
