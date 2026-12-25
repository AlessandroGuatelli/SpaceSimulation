// Comandi per volo ed esplorazione: tastiera, mouse, levetta e pulsanti a schermo.
const $ = (s) => document.querySelector(s);

export const input = { x: 0, y: 0, lookX: 0, lookY: 0, keys: {} };

addEventListener('keydown', (e) => {
  if (['INPUT', 'SELECT'].includes(document.activeElement?.tagName)) return;
  input.keys[e.code] = true;
  if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
});
addEventListener('keyup', (e) => { input.keys[e.code] = false; });
addEventListener('blur', () => { input.keys = {}; });

// Levetta virtuale
const stick = $('#stick'), knob = stick.firstElementChild;
let stickId = null;
function moveStick(e) {
  const r = stick.getBoundingClientRect();
  let x = (e.clientX - r.left - r.width / 2) / (r.width / 2), y = (e.clientY - r.top - r.height / 2) / (r.height / 2);
  const n = Math.hypot(x, y);
  if (n > 1) { x /= n; y /= n; }
  input.x = x; input.y = y;
  knob.style.transform = `translate(${x * 40}px, ${y * 40}px)`;
}
stick.addEventListener('pointerdown', (e) => { stickId = e.pointerId; stick.setPointerCapture(e.pointerId); moveStick(e); });
stick.addEventListener('pointermove', (e) => { if (e.pointerId === stickId) moveStick(e); });
const release = () => { stickId = null; input.x = input.y = 0; knob.style.transform = ''; };
stick.addEventListener('pointerup', release);
stick.addEventListener('pointercancel', release);

// Trascinando la scena ci si guarda attorno (o si vira)
export function lookOn(canvas) {
  let last = null;
  canvas.addEventListener('pointerdown', (e) => { last = { id: e.pointerId, x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    if (!last || e.pointerId !== last.id) return;
    input.lookX += e.clientX - last.x;
    input.lookY += e.clientY - last.y;
    last.x = e.clientX; last.y = e.clientY;
  });
  const end = () => { last = null; };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
}

/** Pulsante da tenere premuto. */
export function hold(el, name) {
  el.addEventListener('pointerdown', (e) => { input.keys[name] = true; el.setPointerCapture(e.pointerId); });
  const up = () => { input.keys[name] = false; };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
}

export const axis = (neg, pos) => (pos.some((k) => input.keys[k]) ? 1 : 0) - (neg.some((k) => input.keys[k]) ? 1 : 0);
export function takeLook() {
  const out = [input.lookX, input.lookY];
  input.lookX = input.lookY = 0;
  return out;
}
export function resetInput() { input.keys = {}; takeLook(); release(); }
