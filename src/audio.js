// Suoni e musica creati al volo con WebAudio: nessun file da scaricare.
export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = false;
    try { this.muted = localStorage.getItem('spazio-muto') === '1'; } catch { /* pazienza */ }
  }

  // Il browser permette l'audio solo dopo un tocco.
  start() {
    if (this.ctx) return void this.ctx.resume();
    const Ctx = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Ctx) return;
    const ctx = (this.ctx = new Ctx());
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.8;
    this.master.connect(ctx.destination);
    const noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate), d = noise.getChannelData(0);
    for (let i = 0, last = 0; i < d.length; i++) { last = last * 0.6 + (Math.random() * 2 - 1) * 0.4; d[i] = last * 1.8; }
    const bed = (type, freq, q = 0.7) => {
      const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
      src.buffer = noise;
      src.loop = true;
      filter.type = type;
      filter.frequency.value = freq;
      filter.Q.value = q;
      gain.gain.value = 0;
      src.connect(filter).connect(gain).connect(this.master);
      src.start(0, Math.random() * 2);
      return { gain, filter };
    };
    this.beds = { wind: bed('lowpass', 420), waves: bed('lowpass', 700), rain: bed('highpass', 2500), engine: bed('lowpass', 180, 3) };
    const lfo = (freq, depth, target) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = freq;
      g.gain.value = depth;
      o.connect(g).connect(target);
      o.start();
    };
    lfo(0.13, 160, this.beds.wind.filter.frequency);
    lfo(0.22, 420, this.beds.waves.filter.frequency);
    this.hum = ctx.createOscillator();
    this.hum.type = 'sawtooth';
    this.hum.frequency.value = 45;
    const humFilter = ctx.createBiquadFilter();
    humFilter.type = 'lowpass';
    humFilter.frequency.value = 240;
    this.humGain = ctx.createGain();
    this.humGain.gain.value = 0;
    this.hum.connect(humFilter).connect(this.humGain).connect(this.master);
    this.hum.start();
    // musica: un accordo lento che cambia
    this.pad = ctx.createGain();
    this.pad.gain.value = 0.05;
    this.pad.connect(this.master);
    this.voices = [0, 1, 2, 3].map((i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = i ? 'sine' : 'triangle';
      g.gain.value = i ? 0.28 : 0.4;
      o.detune.value = (i - 1.5) * 5;
      o.connect(g).connect(this.pad);
      o.start();
      lfo(0.05 + i * 0.021, 0.14, g.gain);
      return o;
    });
    const chords = [[110, 164.8, 220, 329.6], [87.3, 130.8, 220, 261.6], [130.8, 196, 246.9, 329.6], [98, 146.8, 196, 293.7]];
    let n = 0;
    const next = () => {
      const chord = chords[n++ % chords.length];
      this.voices.forEach((o, i) => o.frequency.setTargetAtTime(chord[i], ctx.currentTime, 2.5));
    };
    next();
    setInterval(next, 12000);
  }

  toggle() {
    this.muted = !this.muted;
    try { localStorage.setItem('spazio-muto', this.muted ? '1' : '0'); } catch { /* pazienza */ }
    this.master?.gain.setTargetAtTime(this.muted ? 0 : 0.8, this.ctx.currentTime, 0.05);
  }

  /** Volumi dell'ambiente, da 0 a 1. `engine` regola anche il tono del motore. */
  set({ wind = 0, waves = 0, rain = 0, engine = 0 } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const level = { wind: wind * 0.35, waves: waves * 0.45, rain: rain * 0.3, engine: engine * 0.6 };
    for (const [k, v] of Object.entries(level)) this.beds[k].gain.gain.setTargetAtTime(v, t, 0.3);
    this.beds.engine.filter.frequency.setTargetAtTime(120 + engine * 500, t, 0.2);
    this.humGain.gain.setTargetAtTime(engine * 0.14, t, 0.2);
    this.hum.frequency.setTargetAtTime(40 + engine * 70, t, 0.2);
  }

  tone(freq, to, length, volume = 0.15, type = 'sine', delay = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(to, t + length);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(volume, t + Math.min(0.03, length / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + length + 0.05);
  }

  discover() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, f, 0.3, 0.12, 'sine', i * 0.09)); }
  pickup() { this.tone(880, 1760, 0.18, 0.12, 'triangle'); }
  build() { this.tone(160, 80, 0.25, 0.2, 'square'); this.tone(320, 640, 0.3, 0.08, 'sine', 0.15); }
  jump() { this.tone(90, 1400, 2.2, 0.16, 'sawtooth'); }

  // Verso di un animale: più è grande, più è grave.
  call(medium, size, volume) {
    if (medium === 'aria') for (let i = 0; i < 3; i++) this.tone(2400 - size * 200, 3200, 0.12, volume * 0.6, 'sine', i * 0.16);
    else if (medium === 'mare') this.tone(300, 90, 0.9, volume, 'sine');
    else this.tone(520 / (0.5 + size), 180 / (0.5 + size), 0.5, volume, 'sawtooth');
  }
}
