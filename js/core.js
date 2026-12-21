/* Jingle Jam Live — shared helpers: utils, sound, voice, networking, effects */
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = a => a[Math.random() * a.length | 0];
const rid = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ' ').replace(/\b(the|a|an)\b/g, ' ').replace(/\s+/g, ' ').trim();
const fmt = n => Math.round(n).toLocaleString('en-US');
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem(k); } catch {} }
};
const PARAMS = new URLSearchParams(location.search);
const LOCAL = PARAMS.has('local');
const KEEPQ = ['local', 'ps', 'mq'].filter(k => PARAMS.has(k)).map(k => '&' + k + '=' + encodeURIComponent(PARAMS.get(k))).join('');
const AVATARS = ['🎅', '🤶', '🦌', '⛄', '🎄', '🍪', '🔔', '🎁', '🐧', '🧝', '🌟', '🍕', '🧦', '🐻‍❄️', '🥧', '🦊', '🐸', '🦄', '👽', '🤖', '🐙', '🦖', '🎸', '🍩'];
const COLORS = ['#ff5a5f', '#ffb400', '#00c2a8', '#3a86ff', '#c77dff', '#ff7ac6', '#8ac926', '#ff924c', '#4cc9f0', '#f15bb5', '#fee440', '#9bf6ff'];
const TILE = [{ c: '#e63946', s: '★' }, { c: '#1b998b', s: '◆' }, { c: '#f4a300', s: '●' }, { c: '#3a6ff7', s: '▲' }, { c: '#9b5de5', s: '■' }, { c: '#f15bb5', s: '♥' }];

function lev(a, b) {
  a = norm(a); b = norm(b);
  if (a === b) return 0;
  const m = a.length, n = b.length; if (!m || !n) return m || n;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}
// does a typed guess match an answer (with aliases separated by |)
function matches(guess, answer) {
  const g = norm(guess); if (!g) return 0;
  for (const a of String(answer).split('|')) {
    const t = norm(a);
    if (g === t || g.replace(/ /g, '') === t.replace(/ /g, '')) return 2;
    const tol = t.length > 8 ? 2 : t.length > 4 ? 1 : 0;
    if (lev(g, t) <= tol) return 2;
    if (lev(g, t) <= tol + 1 || (g.length > 3 && t.includes(g))) return 1; // close
  }
  return 0;
}

/* ---------------- Sound (all synthesized, no files) ---------------- */
const AU = {
  ctx: null, master: null, mus: null, sfxOn: true, musicOn: true, loopT: null, loopName: '',
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    this.ctx = new C();
    this.master = this.ctx.createGain(); this.master.gain.value = .8; this.master.connect(this.ctx.destination);
    this.mus = this.ctx.createGain(); this.mus.gain.value = .32; this.mus.connect(this.master);
    this.noiseBuf = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  },
  hz(n) { const m = /^([A-G])(#?)(\d)$/.exec(n); const i = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]] + (m[2] ? 1 : 0); return 440 * 2 ** ((12 * (+m[3] + 1) + i - 69) / 12); },
  osc(f, t, d, { type = 'sine', g = .25, dest, to, a = .005 } = {}) {
    const c = this.ctx, o = c.createOscillator(), v = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
    v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + a); v.gain.exponentialRampToValueAtTime(.0001, t + d);
    o.connect(v); v.connect(dest || this.master); o.start(t); o.stop(t + d + .05);
  },
  bell(f, t, d = 1.1, g = .2, dest) { this.osc(f, t, d, { g, dest }); this.osc(f * 2, t, d * .6, { g: g * .35, dest }); this.osc(f * 3.01, t, d * .3, { g: g * .12, dest, type: 'triangle' }); },
  noise(t, d, { g = .2, f = 6000, type = 'highpass', dest, q = 1, to } = {}) {
    const c = this.ctx, s = c.createBufferSource(), fl = c.createBiquadFilter(), v = c.createGain();
    s.buffer = this.noiseBuf; fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q; if (to) fl.frequency.exponentialRampToValueAtTime(to, t + d);
    v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(.0001, t + d);
    s.connect(fl); fl.connect(v); v.connect(dest || this.master); s.start(t); s.stop(t + d + .05);
  },
  // A short tune that is always the same for the same guest, so the room learns who just locked in.
  jingle(seed) {
    if (!this.ctx || !this.sfxOn) return;
    let h = 7; for (const c of String(seed)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const scale = ['C5', 'D5', 'E5', 'G5', 'A5', 'C6', 'D6', 'E6'], types = ['triangle', 'square', 'sawtooth', 'sine'];
    const t = this.ctx.currentTime + .01, type = types[h % 4], n = 3 + (h >>> 3) % 3;
    for (let i = 0; i < n; i++) { const note = scale[(h >>> (5 + i * 3)) % scale.length]; this.osc(this.hz(note), t + i * .1, .12, { type, g: type === 'sine' ? .22 : .09 }); }
  },
  // Countdown tick that gets louder as k goes from 0 to 1.
  tick(k) { if (!this.ctx || !this.sfxOn) return; const t = this.ctx.currentTime + .01; k = Math.max(0, Math.min(1, k)); this.osc(k > .8 ? 1700 : 1250, t, .07, { type: 'square', g: .02 + .32 * k * k }); },
  sfx(name) {
    if (!this.ctx || !this.sfxOn) return;
    const t = this.ctx.currentTime + .01, B = (n, dt = 0, d, g) => this.bell(this.hz(n), t + dt, d, g);
    switch (name) {
      case 'pop': this.osc(380, t, .14, { type: 'triangle', to: 1100, g: .25 }); break;
      case 'lock': B('E6', 0, .4, .15); B('B6', .06, .5, .12); break;
      case 'tick': this.osc(1400, t, .04, { type: 'square', g: .06 }); break;
      case 'tock': this.osc(900, t, .04, { type: 'square', g: .05 }); break;
      case 'ding': ['C6', 'E6', 'G6', 'C7'].forEach((n, i) => B(n, i * .07, 1.2, .16)); break;
      case 'good': B('G5', 0, .5, .2); B('D6', .08, .8, .2); break;
      case 'bad': this.osc(220, t, .35, { type: 'sawtooth', g: .08, to: 140 }); break;
      case 'buzz': this.osc(110, t, .55, { type: 'sawtooth', g: .14 }); this.osc(116, t, .55, { type: 'square', g: .07 }); break;
      case 'whoosh': this.noise(t, .5, { g: .25, f: 400, to: 5000, type: 'bandpass', q: 2 }); break;
      case 'stamp': this.osc(160, t, .25, { type: 'sine', g: .5, to: 50 }); this.noise(t, .12, { g: .3, f: 1500, type: 'lowpass' }); break;
      case 'drumroll': for (let i = 0; i < 26; i++) this.noise(t + i * .055, .07, { g: .05 + i * .006, f: 900, type: 'bandpass', q: .7 }); this.noise(t + 1.5, 1.4, { g: .35, f: 5000 }); this.osc(80, t + 1.5, .5, { g: .5, to: 40 }); break;
      case 'fanfare': [['C5', 0, .25], ['E5', .14, .25], ['G5', .28, .25], ['C6', .42, 1.4]].forEach(([n, dt, d]) => { this.osc(this.hz(n), t + dt, d, { type: 'sawtooth', g: .09 }); this.osc(this.hz(n) * 1.005, t + dt, d, { type: 'square', g: .04 }); this.bell(this.hz(n) * 2, t + dt, d, .07); }); break;
      case 'cheer': for (let i = 0; i < 6; i++) this.noise(t + i * .04, .6, { g: .05, f: 1800 + i * 300, type: 'bandpass', q: .5 }); break;
      case 'boom': this.noise(t, 2.2, { g: .9, f: 600, to: 60, type: 'lowpass' }); this.osc(60, t, 1.6, { g: .8, to: 25 }); this.noise(t, .3, { g: .6, f: 3000 }); break;
      case 'clap': this.noise(t, .08, { g: .25, f: 1200, type: 'bandpass', q: .8 }); break;
      case 'reveal': B('G5', 0, .3, .14); B('C6', .1, .3, .14); B('E6', .2, .9, .16); break;
    }
  },
  // music loops: lookahead scheduler over half-beat grid
  loop(name) {
    if (!this.ctx || name === this.loopName) return;
    this.stopLoop(); this.loopName = name; if (!name || !this.musicOn) return;
    if (name === 'jingle' && this.songs) return this.radio();
    const L = this.loops[name]; if (!L) return;
    const spb = 60 / L.bpm / 2; let t = this.ctx.currentTime + .15, i = 0;
    this.loopT = setInterval(() => {
      if (!this.ctx) return;
      while (t < this.ctx.currentTime + .35) { L.step(this, i % L.len, t, spb); t += spb; i++; }
    }, 60);
  },
  // home music: a rotation of carols, a different one each time, never the same song twice in a row
  radio() {
    const S = this.songs; let t = this.ctx.currentTime + .15, i = 0;
    const pick = () => { this.radioQ = (this.radioQ && this.radioQ.length) ? this.radioQ : shuffle(S.map((_, k) => k).filter(k => k !== this.radioI)); this.radioI = this.radioQ.shift(); return S[this.radioI]; };
    let song = pick();
    this.loopT = setInterval(() => {
      if (!this.ctx) return;
      while (t < this.ctx.currentTime + .35) {
        const spb = 60 / song.bpm / 2;
        if (i < song.len) song.step(this, i, t, spb);
        t += spb; i++;
        if (i >= song.len + 6) { song = pick(); i = 0; }
      }
    }, 60);
  },
  stopLoop() { clearInterval(this.loopT); this.loopT = null; this.loopName = ''; },
  setMusic(on) { this.musicOn = on; try { localStorage.setItem('jj-music', on ? 'on' : 'off'); } catch {} const n = this.loopName; this.stopLoop(); if (on && n) this.loop(n); this.wanted = n || this.wanted; },
  duck(on) { if (this.mus) this.mus.gain.setTargetAtTime(on ? .09 : .32, this.ctx.currentTime, .15); }
};
// Jingle Bells chorus (public domain), half-beat grid
(() => {
  const mel = 'E5 2,E5 2,E5 4,E5 2,E5 2,E5 4,E5 2,G5 2,C5 3,D5 1,E5 8,F5 2,F5 2,F5 3,F5 1,F5 2,E5 2,E5 2,E5 1,E5 1,E5 2,D5 2,D5 2,E5 2,D5 4,G5 4,E5 2,E5 2,E5 4,E5 2,E5 2,E5 4,E5 2,G5 2,C5 3,D5 1,E5 8,F5 2,F5 2,F5 3,F5 1,F5 2,E5 2,E5 2,E5 1,E5 1,G5 2,G5 2,F5 2,D5 2,C5 8'
    .split(',').map(x => x.split(' '));
  const grid = []; let p = 0; for (const [n, d] of mel) { grid[p] = n; p += +d; }
  const bass = ['C3', 'C3', 'C3', 'C3', 'F3', 'F3', 'C3', 'G3', 'C3', 'C3', 'C3', 'C3', 'F3', 'F3', 'G3', 'C3'];
  AU.loops = {
    jingle: { bpm: 132, len: p, step(a, i, t, spb) {
      if (grid[i]) a.bell(a.hz(grid[i]) * 2, t, .7, .09, a.mus);
      if (i % 2 === 0) a.noise(t, .06, { g: i % 4 === 0 ? .07 : .035, f: 7000, dest: a.mus });
      if (i % 4 === 0) { const b = bass[(i / 8 | 0) % 16]; a.osc(a.hz(b), t, spb * 3, { type: 'triangle', g: .22, dest: a.mus }); }
    } },
    think: { bpm: 104, len: 32, step(a, i, t, spb) {
      a.osc(i % 2 ? 900 : 1300, t, .03, { type: 'square', g: .025, dest: a.mus });
      if (i % 8 === 0) { const b = ['A2', 'A2', 'F2', 'G2'][(i / 8) | 0]; a.osc(a.hz(b), t, spb * 7, { type: 'sawtooth', g: .05, dest: a.mus }); a.osc(a.hz(b) * 2, t, spb * 7, { type: 'triangle', g: .08, dest: a.mus }); }
      if (i % 16 === 12) a.bell(a.hz(['E5', 'C5'][(i / 16) | 0]), t, .9, .05, a.mus);
      if (i % 4 === 2) a.noise(t, .05, { g: .02, f: 8000, dest: a.mus });
    } },
    draw: { bpm: 118, len: 32, step(a, i, t, spb) {
      const sc = ['C4', 'E4', 'G4', 'A4', 'G4', 'E4', 'D4', 'E4'];
      if (i % 4 === 0) a.osc(a.hz(sc[(i / 4) % 8]) * 2, t, spb * 2, { type: 'triangle', g: .05, dest: a.mus });
      if (i % 8 === 0) a.osc(a.hz(['C3', 'A2', 'F2', 'G2'][(i / 8) | 0]), t, spb * 6, { type: 'triangle', g: .2, dest: a.mus });
      if (i % 2 === 1) a.noise(t, .04, { g: .025, f: 9000, dest: a.mus });
    } }
  };
})();

// More public-domain carols for the home-screen rotation (note, length in half-beats)
(() => {
  const SONGS = {
    deck: [138, 'G4 3,F4 1,E4 2,D4 2,C4 2,D4 2,E4 2,C4 2,D4 1,E4 1,F4 1,D4 1,E4 3,D4 1,C4 2,B3 2,C4 4,G4 3,F4 1,E4 2,D4 2,C4 2,D4 2,E4 2,C4 2,D4 1,E4 1,F4 1,D4 1,E4 3,D4 1,C4 2,B3 2,C4 4,D4 3,E4 1,F4 2,D4 2,E4 3,F4 1,G4 2,D4 2,E4 1,F#4 1,G4 2,A4 1,B4 1,C5 2,B4 2,A4 2,G4 4,G4 3,F4 1,E4 2,D4 2,C4 2,D4 2,E4 2,C4 2,A4 1,A4 1,A4 1,A4 1,G4 3,F4 1,E4 2,D4 2,C4 4'],
    wish: [150, 'G4 2,C5 2,C5 1,D5 1,C5 1,B4 1,A4 2,A4 2,A4 2,D5 2,D5 1,E5 1,D5 1,C5 1,B4 2,G4 2,G4 2,E5 2,E5 1,F5 1,E5 1,D5 1,C5 2,A4 2,G4 1,G4 1,A4 2,D5 2,B4 2,C5 4,G4 2,C5 2,C5 2,C5 2,B4 4,B4 2,C5 2,B4 2,A4 2,G4 4,D5 2,E5 2,D5 2,C5 2,G5 2,G4 2,G4 1,G4 1,A4 2,D5 2,B4 2,C5 6'],
    joy: [120, 'C5 4,B4 3,A4 1,G4 6,F4 2,E4 4,D4 4,C4 6,G4 2,A4 6,A4 2,B4 6,B4 2,C5 6,C5 2,C5 2,B4 2,A4 2,G4 2,G4 3,F4 1,E4 2,C5 2,C5 2,B4 2,A4 2,G4 2,G4 3,F4 1,E4 2,E4 2,E4 2,E4 2,E4 2,E4 1,F4 1,G4 6,F4 1,E4 1,D4 2,D4 2,D4 2,D4 1,E4 1,F4 6,E4 1,D4 1,C4 2,C5 4,A4 2,G4 3,F4 1,E4 2,F4 2,E4 4,D4 4,C4 8'],
    silent: [96, 'G4 3,A4 1,G4 2,E4 6,G4 3,A4 1,G4 2,E4 6,D5 4,D5 2,B4 6,C5 4,C5 2,G4 6,A4 4,A4 2,C5 3,B4 1,A4 2,G4 3,A4 1,G4 2,E4 6,A4 4,A4 2,C5 3,B4 1,A4 2,G4 3,A4 1,G4 2,E4 6,D5 4,D5 2,F5 3,D5 1,B4 2,C5 6,E5 6,C5 3,G4 1,E4 2,G4 3,F4 1,D4 2,C4 12'],
    gentlemen: [132, 'A4 2,A4 2,E5 2,E5 2,D5 2,C5 2,B4 2,A4 2,G4 2,A4 2,B4 2,C5 2,D5 2,E5 6,A4 2,A4 2,E5 2,E5 2,D5 2,C5 2,B4 2,A4 2,G4 2,A4 2,B4 2,C5 2,D5 2,E5 6,E5 2,F5 2,D5 2,E5 2,F5 2,G5 2,A5 2,E5 2,D5 2,C5 2,A4 2,B4 2,C5 2,D5 4,E5 2,D5 2,C5 2,B4 2,A4 2,G4 2,A4 4,C5 2,B4 2,A4 4']
  };
  const hz = n => { const m = /^([A-G])(#?)(\d)$/.exec(n); const k = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 }[m[1]] + (m[2] ? 1 : 0) + (m[3] - 4) * 12; return 440 * Math.pow(2, k / 12); };
  const song = (bpm, src, minor) => {
    const grid = []; let p = 0; for (const [n, d] of src.split(',').map(x => x.split(' '))) { grid[p] = n; p += +d; }
    let last = 'C4';
    return { bpm, len: p, step(a, i, t, spb) {
      if (grid[i]) { last = grid[i]; a.bell(hz(grid[i]) * 2, t, .7, .09, a.mus); }
      if (i % 2 === 0) a.noise(t, .05, { g: i % 4 === 0 ? .06 : .03, f: 7000, dest: a.mus });
      if (i % 8 === 0) a.osc(hz(last) / 4, t, spb * 6, { type: 'triangle', g: .2, dest: a.mus });
    } };
  };
  AU.songs = [AU.loops.jingle].concat(Object.values(SONGS).map(([b, m]) => song(b, m)));
  try { if (localStorage.getItem('jj-music') === 'off') AU.musicOn = false; } catch {}
})();

/* ---------------- Announcer voice (browser speech) ---------------- */
// How the voices say tricky words. Add more here if the laptop says something wrong.
const SAY_AS = [[/griffinwhore/gi, 'Griffin whore'], [/slither-inch/gi, 'Slither inch'], [/slide-it-in/gi, 'Slide it in'], [/huffle-puff-puff-pass/gi, 'Huffle puff, puff pass'], [/\bGPL\b/g, 'G P L'], [/\bJJ\b/g, 'Jingle Jam']];
const spoken = t => SAY_AS.reduce((x, [r, w]) => x.replace(r, w), String(t || '')).replace(/-/g, ' ');
const VOICE = {
  on: true, v: null,
  init() {
    if (!('speechSynthesis' in window)) return;
    const choose = () => {
      const vs = speechSynthesis.getVoices().filter(v => /^en[-_]/i.test(v.lang));
      const pref = [/Natural/i, /Google US English/i, /Google UK English Male/i, /Daniel/i, /Samantha/i, /Alex/i, /Aria|Guy|Jenny/i];
      for (const r of pref) { const f = vs.find(v => r.test(v.name)); if (f) { this.v = f; return; } }
      this.v = vs[0] || null;
    };
    choose(); speechSynthesis.onvoiceschanged = choose;
  },
  // The Sorting Hat: slow, low and old. Prefers a deep British male voice if the laptop has one.
  hat(text) {
    if (!this.on || !('speechSynthesis' in window) || !text) return;
    try {
      speechSynthesis.cancel();
      const vs = speechSynthesis.getVoices().filter(v => /^en[-_]/i.test(v.lang));
      const v = [/UK English Male/i, /Daniel/i, /George|Ryan|Thomas|Arthur/i, /Male/i].map(r => vs.find(x => r.test(x.name))).find(Boolean) || this.v;
      const u = new SpeechSynthesisUtterance(spoken(text));
      if (v) u.voice = v; u.rate = 0.78; u.pitch = 0.35;
      u.onstart = () => AU.duck(true); u.onend = u.onerror = () => AU.duck(false);
      speechSynthesis.speak(u);
    } catch {}
  },
  say(text) {
    if (!this.on || !('speechSynthesis' in window) || !text) return;
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(spoken(text));
      if (this.v) u.voice = this.v; u.rate = 1.04; u.pitch = 1.02;
      u.onstart = () => AU.duck(true); u.onend = u.onerror = () => AU.duck(false);
      speechSynthesis.speak(u);
    } catch {}
  }
};

/* ---------------- Networking ----------------
   Two transports run side by side so one failing never stops the game:
   1. PeerJS (WebRTC, direct phone-to-laptop) via the free PeerJS cloud.
   2. A relay over secure WebSockets through a free public MQTT broker.
   Phones send over whichever is up; the TV answers on the path the phone last used.
   ?local=1 swaps both for BroadcastChannel (same-browser testing).
   Test overrides: ?ps=host:port (own PeerJS server), ?mq=ws://host:port (own broker). */
const strHash = str => { let h = 5381; for (let i = 0; i < str.length; i++) h = (h * 33 ^ str.charCodeAt(i)) >>> 0; return h.toString(36); };
const PREFIX = 'jinglejamlive-v2-';
const TOPIC = 'jinglejamlive/v2/';
// Several free public brokers at once: host and phones connect to ALL of them, so they always share at least one.
// shiftr.io's public instance listens on port 443, which works on networks that block unusual ports.
const MQ_URLS = PARAMS.get('mq') ? PARAMS.get('mq').split(',') : [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://public.cloud.shiftr.io',
  'wss://test.mosquitto.org:8081/mqtt',
];
// Free STUN/TURN so direct links work behind more routers. The relay still covers networks where they fail (mobile data).
const ICE = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  { urls: ['turn:openrelay.metered.ca:80', 'turn:openrelay.metered.ca:443', 'turns:openrelay.metered.ca:443?transport=tcp'], username: 'openrelayproject', credential: 'openrelayproject' },
];
function peerOpts() {
  const ps = PARAMS.get('ps'); if (!ps) return { debug: 0, config: { iceServers: ICE } };
  const [host, port] = ps.split(':'); return { debug: 0, host, port: +port || 9000, path: '/', secure: false };
}
// Messages travel on every path at once, so each carries {k: sender session, s: sequence}; receivers drop repeats.
function deduper() {
  const seen = new Map();
  return (k, s) => {
    if (s == null) return true;
    let q = seen.get(k); if (!q) { q = { set: new Set(), list: [] }; seen.set(k, q); }
    if (q.set.has(s)) return false;
    q.set.add(s); q.list.push(s); if (q.list.length > 400) q.set.delete(q.list.shift());
    return true;
  };
}
// Relay: one MQTT client per broker, each reconnecting on its own forever.
function relay(sub, onData, onState) {
  const clients = MQ_URLS.map(url => ({ url, c: null, up: false, tries: 0, timer: 0 }));
  const count = () => clients.filter(x => x.up).length;
  let last = -1; const report = () => { const n = count(); if (n !== last) { last = n; onState(n); } };
  const start = x => {
    clearTimeout(x.timer);
    if (typeof mqtt === 'undefined') { report(); return; }
    if (x.c) { const o = x.c; x.c = null; try { o.end(true); } catch {} }
    let c;
    try {
      const opts = { clientId: 'jj' + rid(12), clean: true, keepalive: 15, reconnectPeriod: 0, connectTimeout: 8000, protocolVersion: 4 };
      if (x.url.includes('shiftr.io')) { opts.username = 'public'; opts.password = 'public'; }
      c = mqtt.connect(x.url, opts);
    } catch { x.timer = setTimeout(() => start(x), 3000); return; }
    x.c = c;
    c.on('connect', () => c.subscribe(sub, { qos: 0 }, err => { if (!err && x.c === c) { x.up = true; x.tries = 0; report(); } }));
    c.on('message', (t, buf) => { try { onData(JSON.parse(buf.toString())); } catch {} });
    const fail = () => {
      if (x.c !== c) return; x.c = null; x.up = false; report();
      try { c.end(true); } catch {}
      x.timer = setTimeout(() => start(x), Math.min(15000, 1500 * ++x.tries));
    };
    c.on('close', fail); c.on('error', fail); c.on('offline', fail);
  };
  clients.forEach(start);
  return {
    pub(topic, obj) {
      const msg = JSON.stringify(obj); let n = 0;
      for (const x of clients) if (x.up && x.c) { try { x.c.publish(topic, msg, { qos: 0 }); n++; } catch {} }
      return n > 0;
    },
    count,
    // Phone came back from the lock screen: restart any broker that dropped instead of waiting for its backoff.
    // force: the phone was asleep, so sockets that look connected may be dead. Redial every broker at once.
    wake(force) { for (const x of clients) if (force || !x.up || !x.c || !x.c.connected) { x.tries = 0; start(x); } },
  };
}
function hostNet(code, { onMsg, onStatus }) {
  if (LOCAL) {
    const ch = new BroadcastChannel('jj-' + code);
    ch.onmessage = e => { const m = e.data; if (m.to === 'host') onMsg(m.from, m.data); };
    setTimeout(() => onStatus('ready', { peer: true, relay: 1 }), 30);
    return { send(cid, d) { ch.postMessage({ to: cid, data: d }); } };
  }
  const conns = new Map(), fresh = deduper(), hk = rid(8), seq = {};
  let peer, retry = 0, peerUp = false, relayN = 0, lastS = '';
  const report = () => {
    const s = peerUp || relayN ? 'ready' : (navigator.onLine === false ? 'offline' : 'reconnecting');
    const k = s + peerUp + relayN; if (k === lastS) return; lastS = k; onStatus(s, { peer: peerUp, relay: relayN });
  };
  const got = (cid, m) => { if (!m || typeof m !== 'object') return; if (m.k && !fresh(m.k, m.s)) return; onMsg(cid, m.k ? m.d : m); };
  const R = relay(TOPIC + code + '/h', m => { if (m && m.from) got(m.from, m.k ? m : m.d); }, n => { relayN = n; report(); });
  const start = () => {
    if (typeof Peer === 'undefined') { report(); return; }
    try { peer = new Peer(PREFIX + code, peerOpts()); } catch { setTimeout(start, 5000); return; }
    peer.on('open', () => { retry = 0; peerUp = true; report(); });
    peer.on('connection', c => {
      const cid = (c.metadata && c.metadata.cid) || c.peer;
      c.on('open', () => conns.set(cid, c));
      c.on('data', d => { conns.set(cid, c); got(cid, d); });
      c.on('close', () => { if (conns.get(cid) === c) conns.delete(cid); });
      c.on('error', () => {});
    });
    peer.on('disconnected', () => { peerUp = false; report(); setTimeout(() => { try { if (!peer.destroyed) peer.reconnect(); } catch {} }, 2000); });
    peer.on('error', e => {
      if (e.type === 'unavailable-id') { peerUp = false; report(); try { peer.destroy(); } catch {} setTimeout(start, 4000); }
      else if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type)) {
        peerUp = false; report();
        setTimeout(() => { try { if (peer.destroyed) start(); else if (peer.disconnected) peer.reconnect(); } catch {} }, Math.min(15000, 2000 * ++retry));
      }
    });
  };
  start();
  setTimeout(report, 9000); // say something even if nothing has answered yet
  addEventListener('online', () => R.wake());
  return {
    // Send on the direct link AND every relay; the phone keeps the first copy.
    send(cid, d) {
      const env = { k: hk, s: seq[cid] = (seq[cid] || 0) + 1, d };
      const c = conns.get(cid);
      if (c && c.open) try { c.send(env); } catch {}
      R.pub(TOPIC + code + '/p/' + cid, env);
    },
  };
}
function playerNet(code, { onMsg, onStatus }) {
  let lastHeard = 0;
  const heard = d => { const first = !lastHeard || Date.now() - lastHeard > 15000; lastHeard = Date.now(); if (first) onStatus('open', info()); onMsg(d); };
  let info = () => ({});
  if (LOCAL) {
    const cid = rid(8), ch = new BroadcastChannel('jj-' + code);
    ch.onmessage = e => { if (e.data.to === cid) heard(e.data.data); };
    setTimeout(() => onStatus('ready'), 30);
    return { send(d) { ch.postMessage({ to: 'host', from: cid, data: d }); return true; }, isOpen: () => true, hostSeen: () => !!lastHeard };
  }
  const cid = rid(10), fresh = deduper();
  let peer, conn, timer, relayN = 0, seq = 0, peerHeard = 0;
  info = () => ({ peer: !!(conn && conn.open && Date.now() - peerHeard < 12000), relay: relayN });
  const got = (m, viaPeer) => {
    if (!m || typeof m !== 'object') return;
    if (m.k) { if (viaPeer) peerHeard = Date.now(); if (!fresh(m.k, m.s)) return; heard(m.d); } else heard(m);
  };
  const status = () => onStatus(lastHeard ? 'open' : (relayN || (conn && conn.open) ? 'ready' : 'lost'), info());
  const R = relay(TOPIC + code + '/p/' + cid, m => got(m, false), n => { const was = relayN; relayN = n; if (n && !was) onStatus(lastHeard ? 'open' : 'ready', info()); else if (!n && !(conn && conn.open)) onStatus('lost', info()); else onStatus(lastHeard ? 'open' : 'ready', info()); });
  const retry = (ms = 2000) => { clearTimeout(timer); timer = setTimeout(connect, ms); };
  function connect() {
    if (!peer || peer.destroyed) { boot(); return; }
    if (peer.disconnected) { try { peer.reconnect(); } catch {} retry(3000); return; }
    if (!peer.open) { retry(1500); return; }
    try { if (conn) conn.close(); } catch {}
    const c = conn = peer.connect(PREFIX + code, { reliable: true, metadata: { cid } });
    c.on('open', () => { if (conn === c) { peerHeard = Date.now(); status(); } });
    c.on('data', d => { if (conn === c) got(d, true); });
    c.on('close', () => { if (conn === c) { conn = null; retry(); } });
    c.on('error', () => {});
    setTimeout(() => { if (conn === c && !c.open) retry(0); }, 10000);
  }
  function boot() {
    if (typeof Peer === 'undefined') return;
    try { if (peer) peer.destroy(); } catch {}
    try { peer = new Peer(peerOpts()); } catch { return; }
    peer.on('open', () => connect());
    peer.on('disconnected', () => setTimeout(() => { try { if (!peer.destroyed) peer.reconnect(); } catch {} }, 1500));
    peer.on('error', e => {
      if (e.type === 'peer-unavailable') retry(4000);
      else if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type)) retry(3000);
    });
  }
  boot();
  setInterval(() => {
    // A direct link can look open after the phone sleeps but carry nothing: drop it and dial again.
    if (conn && conn.open && Date.now() - peerHeard > 16000) { try { conn.close(); } catch {} conn = null; connect(); }
    if (lastHeard && Date.now() - lastHeard > 14000) { lastHeard = 0; onStatus(relayN || (conn && conn.open) ? 'nohost' : 'lost', info()); R.wake(); }
  }, 3000);
  let hiddenAt = 0;
  const revive = () => {
    if (document.hidden) { hiddenAt = hiddenAt || Date.now(); return; }
    const slept = hiddenAt && Date.now() - hiddenAt > 3000; hiddenAt = 0;
    R.wake(slept);
    if (slept && conn) { try { conn.close(); } catch {} conn = null; }
    if (!conn || !conn.open) connect();
  };
  document.addEventListener('visibilitychange', revive); addEventListener('pagehide', () => { hiddenAt = hiddenAt || Date.now(); });
  addEventListener('pageshow', revive); addEventListener('online', revive); addEventListener('focus', revive);
  const send = (d, lite) => {
    const env = { k: cid, s: ++seq, d };
    const direct = conn && conn.open && Date.now() - peerHeard < 8000;
    let ok = false;
    if (conn && conn.open) { try { conn.send(env); ok = true; } catch {} }
    // Rapid-fire motion packets skip the relay while the direct link is healthy.
    if (!(lite && direct)) ok = R.pub(TOPIC + code + '/h', { from: cid, k: cid, s: env.s, d }) || ok;
    return ok;
  };
  return { send, info, wake: revive, isOpen: () => !!(conn && conn.open) || relayN > 0, hostSeen: () => !!lastHeard && Date.now() - lastHeard < 15000 };
}

/* ---------------- Effects: snow + confetti ---------------- */
const FX = {
  snow(density = 90) {
    const cv = $('#snow'), cx = cv.getContext('2d'); let W, H, flakes = [];
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const size = () => { W = cv.width = innerWidth * devicePixelRatio; H = cv.height = innerHeight * devicePixelRatio; };
    size(); addEventListener('resize', size);
    for (let i = 0; i < density; i++) flakes.push({ x: Math.random(), y: Math.random(), r: Math.random() * 2.2 + .6, s: Math.random() * .4 + .2, w: Math.random() * 6 });
    const tick = () => {
      cx.clearRect(0, 0, W, H); cx.fillStyle = 'rgba(255,255,255,.75)';
      for (const f of flakes) {
        f.y += f.s / 600; f.w += .01; if (f.y > 1.02) { f.y = -.02; f.x = Math.random(); }
        cx.beginPath(); cx.arc((f.x + Math.sin(f.w) * .004) * W, f.y * H, f.r * devicePixelRatio, 0, 7); cx.fill();
      }
      requestAnimationFrame(tick);
    };
    tick();
  },
  parts: [], running: false,
  confetti(n = 160, from) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const cv = $('#confetti'); cv.width = innerWidth * devicePixelRatio; cv.height = innerHeight * devicePixelRatio;
    const W = cv.width, H = cv.height, cols = ['#ffc94a', '#e63946', '#2ec4b6', '#ffffff', '#3a86ff', '#ff7ac6', '#8ac926'];
    for (let i = 0; i < n; i++) {
      const ox = from ? from[0] * W : Math.random() * W, oy = from ? from[1] * H : -20;
      this.parts.push({ x: ox, y: oy, vx: (Math.random() - .5) * (from ? 26 : 6), vy: from ? -Math.random() * 26 - 6 : Math.random() * 4 + 2, r: Math.random() * 6 + 4, a: Math.random() * 6, va: (Math.random() - .5) * .3, c: pick(cols), life: 1 });
    }
    if (this.running) return; this.running = true;
    const cx = cv.getContext('2d');
    const tick = () => {
      cx.clearRect(0, 0, W, H);
      this.parts = this.parts.filter(p => p.y < H + 40 && p.life > 0);
      for (const p of this.parts) {
        p.vy += .35; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.a += p.va;
        cx.save(); cx.translate(p.x, p.y); cx.rotate(p.a); cx.fillStyle = p.c; cx.fillRect(-p.r, -p.r / 2, p.r * 2 * devicePixelRatio, p.r * devicePixelRatio); cx.restore();
      }
      if (this.parts.length) requestAnimationFrame(tick); else { this.running = false; cx.clearRect(0, 0, W, H); }
    };
    tick();
  }
};
function qrSvg(text) {
  try { const q = qrcode(0, 'M'); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 6, margin: 2, scalable: true }); } catch { return ''; }
}
function joinUrl(code) {
  const u = location.origin + location.pathname.replace(/index\.html$/, '');
  return u + '?room=' + code + KEEPQ;
}
function countUp(el, from, to, ms = 1200) {
  if (!el) return; const t0 = performance.now();
  const f = now => { const k = Math.min(1, (now - t0) / ms), e = 1 - (1 - k) ** 3; el.textContent = fmt(from + (to - from) * e); if (k < 1) requestAnimationFrame(f); };
  requestAnimationFrame(f);
}
