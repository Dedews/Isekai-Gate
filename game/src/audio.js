// audio.js — every sound is synthesised with WebAudio; there are no audio files.
// A tiny sequencer plays a warm pentatonic village loop by day and a low pulse by night.

const SCALE = [0, 3, 5, 7, 10, 12, 15, 17]; // minor pentatonic, warm and folk-ish
const BASE = 196; // G3

export class Audio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.muted = false;
    this.volume = 0.7;
    this.musicTimer = 0;
    this.step = 0;
    this.mode = 'day';
  }

  ensure() {
    if (this.ctx) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.volume;
    this.master.connect(this.ctx.destination);
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = 0.22;
    this.musicGain.connect(this.master);
    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = 0.55;
    this.sfxGain.connect(this.master);
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : this.volume;
  }

  tone(freq, dur, type = 'sine', gain = 0.3, slide = 0, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(this.sfxGain);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  noise(dur, gain = 0.2, cutoff = 1200, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(filter); filter.connect(g); g.connect(this.sfxGain);
    src.start(t0);
  }

  play(name) {
    this.ensure();
    if (!this.ctx) return;
    switch (name) {
      case 'swing': this.noise(0.12, 0.16, 2200); break;
      case 'hit': this.tone(180, 0.1, 'square', 0.16, -90); this.noise(0.09, 0.12, 900); break;
      case 'crit': this.tone(560, 0.16, 'square', 0.2, -200); this.noise(0.14, 0.12, 2400); break;
      case 'chop': this.noise(0.18, 0.24, 700); this.tone(120, 0.1, 'triangle', 0.1, -40); break;
      case 'mine': this.noise(0.1, 0.22, 3200); this.tone(900, 0.06, 'square', 0.08, -300); break;
      case 'pickup': this.tone(660, 0.09, 'triangle', 0.16, 120); break;
      case 'craft': this.tone(440, 0.1, 'triangle', 0.18); this.tone(660, 0.12, 'triangle', 0.16, 0, 0.09); break;
      case 'coin': this.tone(880, 0.07, 'square', 0.1); this.tone(1320, 0.09, 'square', 0.08, 0, 0.06); break;
      case 'hurt': this.tone(140, 0.2, 'sawtooth', 0.18, -60); this.noise(0.12, 0.12, 600); break;
      case 'die': this.tone(220, 0.5, 'sawtooth', 0.16, -170); break;
      case 'level': [0, 4, 7, 12].forEach((s, i) => this.tone(392 * Math.pow(2, s / 12), 0.28, 'triangle', 0.14, 0, i * 0.09)); break;
      case 'gate': this.tone(110, 0.9, 'sine', 0.2, 60); this.tone(165, 1.1, 'sine', 0.1, -40); break;
      case 'portal': this.tone(330, 1.0, 'sine', 0.2, 200); this.tone(495, 0.8, 'sine', 0.12, 100, 0.1); break;
      case 'open': this.tone(300, 0.12, 'triangle', 0.16, 120); break;
      case 'deny': this.tone(160, 0.18, 'square', 0.14, -30); break;
      case 'trap': this.noise(0.16, 0.2, 1400); this.tone(90, 0.2, 'square', 0.12, -30); break;
      case 'boss': this.tone(70, 1.4, 'sawtooth', 0.22, -10); this.tone(105, 1.2, 'sine', 0.12, 10); break;
      default: break;
    }
  }

  // Called every frame from the game loop; advances a slow ambient score.
  update(dt, mode, inDungeon) {
    if (!this.ctx) return;
    if (inDungeon) this.mode = 'dungeon';
    else this.mode = mode; // 'day' | 'night'
    this.musicTimer -= dt;
    if (this.musicTimer > 0) return;
    const stepLen = this.mode === 'night' ? 0.62 : (this.mode === 'dungeon' ? 0.5 : 0.42);
    this.musicTimer = stepLen;
    this.step++;
    const emphasis = this.step % 4 === 0;
    if (this.mode === 'night') {
      const notes = [0, 3, 0, 5];
      const n = notes[this.step % 4];
      this.pad(BASE / 2 * Math.pow(2, n / 12), stepLen * 1.6, 0.14);
      if (emphasis) this.tone(BASE * Math.pow(2, (n + 12) / 12), 0.5, 'triangle', 0.05);
    } else if (this.mode === 'dungeon') {
      const notes = [0, 7, 3, 10];
      const n = notes[this.step % 4];
      this.pad(BASE * 0.75 * Math.pow(2, n / 12), stepLen * 1.5, 0.11);
      if (this.step % 2 === 0) this.tone(BASE * 2 * Math.pow(2, n / 12), 0.22, 'triangle', 0.045);
    } else {
      const n = SCALE[(this.step * 3) % SCALE.length];
      const octave = this.step % 8 < 4 ? 1 : 2;
      this.pad(BASE * Math.pow(2, n / 12), stepLen * 1.5, 0.09);
      if (this.step % 2 === 0) this.tone(BASE * octave * Math.pow(2, n / 12), 0.3, 'triangle', 0.05);
      if (emphasis) this.tone(BASE * Math.pow(2, (n + 7) / 12), 0.5, 'sine', 0.035);
    }
  }

  pad(freq, dur, gain) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    osc.type = 'triangle';
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.15);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(filter); filter.connect(g); g.connect(this.musicGain);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }
}
