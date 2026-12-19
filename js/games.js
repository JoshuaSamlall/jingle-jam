/* Jingle Jam Live — games 1-5 (and shared helpers) */
'use strict';
const GAMES = {};
const GAME_ORDER = ['trivia', 'doodle', 'fib', 'quip', 'truths', 'closest', 'emoji', 'order', 'crowd', 'likely', 'karaoke'];
const ICON = (p) => `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;

/* ---------- shared: multiple-choice questions ---------- */
const MC = {
  open(E, { prompt, big, choices, correct, fact, time, label, cat }) {
    const order = shuffle(choices.map((_, i) => i));
    const opts = order.map(i => choices[i]);
    E.open({ scr: 'mc', prompt, big, opts, correct: order.indexOf(correct), fact, time, label, cat,
      ph: { scr: 'choice', prompt, big, opts } });
  },
  validate(E, s, pid, d) { const i = +d; return Number.isInteger(i) && i >= 0 && i < s.opts.length ? i : null; },
  close(E, s, { base = 400, speed = 600 } = {}) {
    const g = E.g; g.streak = g.streak || {};
    let fastest = null;
    for (const pid of s.who) {
      const a = s.ans[pid];
      if (a && a.v === s.correct) {
        g.streak[pid] = (g.streak[pid] || 0) + 1;
        const k = clamp(1 - a.t / s.total, 0, 1), bonus = g.streak[pid] >= 3 ? 200 : g.streak[pid] === 2 ? 100 : 0;
        E.award(pid, Math.round(base + speed * k) + bonus, s);
        E.res(pid, { ok: true, msg: g.streak[pid] >= 2 ? `${g.streak[pid]} in a row! Streak bonus` : pick(['Nailed it', 'Big brain energy', 'Correct!', 'Too easy']) }, s);
        if (!fastest || a.t < s.ans[fastest].t) fastest = pid;
      } else {
        g.streak[pid] = 0;
        E.res(pid, { ok: false, msg: a ? `It was “${s.opts[s.correct]}”` : 'Too slow!' }, s);
      }
    }
    const right = s.who.filter(p => s.ans[p] && s.ans[p].v === s.correct).length;
    if (!speed) fastest = null; // no-race games: don't crown the quickest phone
    E.show({ ...s, scr: 'mcReveal', fastest, end: true, res: s.res, ph: null });
    E.sfx('reveal');
    if (!speed) E.say(right ? `${right} of you got it.` : 'Nobody got that one!');
    else if (fastest) E.say(pick([`${E.name(fastest)} was fastest!`, `Quickest fingers: ${E.name(fastest)}.`, `${right} of you got it.`]));
    else E.say(pick(['Nobody got that one!', 'Ouch. Nobody!', 'Tough crowd.']));
  },
  tiles(s, reveal) {
    const counts = s.opts.map((_, i) => Object.values(s.ans || {}).filter(a => a.v === i).length);
    return `<div class="tiles n${s.opts.length}">${s.opts.map((o, i) => `<div class="tile ${reveal ? (i === s.correct ? 'right' : 'dim') : ''}" style="--tc:${TILE[i].c};--i:${i}"><span class="shape">${TILE[i].s}</span><span class="tt">${esc(o)}</span>${reveal ? `<span class="cnt">${counts[i]}</span>` : ''}</div>`).join('')}</div>`;
  },
  tv(E, s) {
    if (s.scr === 'mc') return `<div class="q">${s.cat ? `<div class="cat">${esc(s.cat)}</div>` : ''}<h2 class="qprompt ${s.prompt.length > 90 ? 'long' : ''}">${esc(s.prompt)}</h2>${s.big ? `<div class="qbig">${esc(s.big)}</div>` : ''}${MC.tiles(s)}</div>`;
    const right = s.who.filter(p => s.ans[p] && s.ans[p].v === s.correct);
    return `<div class="q reveal">${s.cat ? `<div class="cat">${esc(s.cat)}</div>` : ''}<h2 class="qprompt small">${esc(s.prompt)}</h2>${s.big ? `<div class="qbig sm">${esc(s.big)}</div>` : ''}${MC.tiles(s, true)}
      <div class="after">${s.fastest ? `<div class="fast">Fastest: ${E.chip(s.fastest, ` <em>${(s.ans[s.fastest].t / 1000).toFixed(1)} s</em>`)}</div>` : ''}
      <div class="gotit">${right.length ? right.map(p => `<span class="pts" style="--d:${Math.random().toFixed(2)}">${E.av(p, 'sm')}+${fmt(s.res[p].d)}</span>`).join('') : '<span class="muted">Nobody got it.</span>'}</div>
      ${s.fact ? `<p class="fact">${esc(s.fact)}</p>` : ''}</div></div>`;
  }
};
const voteBars = (E, opts, votes, cls = '') => {
  const max = Math.max(1, ...opts.map((_, i) => Object.values(votes).filter(v => v === i).length));
  return opts.map((o, i) => { const vs = Object.keys(votes).filter(p => votes[p] === i); return { o, i, vs, w: vs.length / max }; });
};

/* ================= 1. Trivia Blitz ================= */
GAMES.trivia = {
  title: 'Trivia Blitz', tag: 'Fast multiple choice. Speed scores.', color: '#ffc94a',
  icon: ICON('<path d="M22 40c-5-4-8-9-8-15a18 18 0 0 1 36 0c0 6-3 11-8 15v6H22z"/><path d="M24 54h16M32 14v4M20 25h4"/>'),
  how: ['A question pops up on the TV. The choices are on your phone.', 'Answer fast. Quicker correct answers earn more points.', 'Get three in a row for a streak bonus.'],
  options: [
    { k: 'cats', label: 'Categories', multi: true, def: ['christmas', 'movies', 'music', 'food', 'general'], choices: [['christmas', 'Christmas'], ['movies', 'Movies & TV'], ['music', 'Music'], ['food', 'Food & drink'], ['general', 'General knowledge'], ['science', 'Science & nature']] },
    { k: 'time', label: 'Answer time', def: 20, choices: [[15, '15 s'], [20, '20 s'], [30, '30 s']] }
  ],
  say: 'Trivia Blitz! Fastest fingers win. Here comes question one.',
  boardEvery: 5,
  start(E) { E.g.n = 0; this.advance(E); },
  advance(E) {
    const cats = E.opts.cats.filter(c => TRIVIA[c]);
    const pool = cats.flatMap(c => TRIVIA[c].map(q => [c, q]));
    const [cat, q] = E.bank('trivia', pool, 1)[0];
    E.g.n++;
    MC.open(E, { prompt: q.q, choices: q.a, correct: 0, fact: q.f, time: E.opts.time, label: `Question ${E.g.n}`, cat: TRIVIA_NAMES[cat] });
  },
  validate: MC.validate,
  close(E, s) { MC.close(E, s); },
  tv: MC.tv
};

/* ================= 2. Doodle Dash ================= */
const DPTS = [1000, 850, 720, 620, 540, 480, 430, 390, 360, 340, 320, 300];
GAMES.doodle = {
  title: 'Draw It', tag: 'Draw it on your phone. Everyone guesses.', color: '#4cc9f0',
  icon: ICON('<path d="M44 10l10 10-28 28H16V38z"/><path d="M38 16l10 10M12 56c8-4 14 2 22-2s10-6 18-2"/>'),
  how: ['One player picks a secret word (Guyanese and Christmas things) and draws it on their phone.', 'The drawing appears live on the TV. Everyone else types guesses on their phone.', 'Everyone who gets it scores 300, no matter who was first. The artist earns points for every correct guess.'],
  options: [
    { k: 'time', label: 'Drawing time', def: 80, choices: [[60, '60 s'], [80, '80 s'], [100, '100 s']] },
    { k: 'deck', label: 'Words', def: 'gy', choices: [['gy', 'Guyanese + Christmas'], ['mix', 'Mixed'], ['xmas', 'Christmas only'], ['hard', 'Hard mode']] }
  ],
  say: 'Draw It! Artists, warm up those fingers.',
  get boardEvery() { return Math.max(3, Math.min(8, E.players().length)); },
  start(E) { E.g.queue = []; E.g.round = 0; this.advance(E); },
  advance(E) {
    const g = E.g;
    let ps = E.players().map(p => p.pid);
    if (!ps.length) return E.show({ scr: 'dwait', label: 'Waiting for players' });
    g.queue = g.queue.filter(p => ps.includes(p));
    if (!g.queue.length) { g.queue = shuffle(ps); g.round++; }
    const drawer = g.queue.shift();
    const deck = E.opts.deck === 'gy' ? DOODLE.gy.concat(DOODLE.xmas) : E.opts.deck === 'xmas' ? DOODLE.xmas : E.opts.deck === 'hard' ? DOODLE.hard : DOODLE.xmas.concat(DOODLE.easy, DOODLE.easy);
    const words = E.bank('doodle-' + E.opts.deck, deck, 3);
    E.open({ scr: 'dpick', drawer, words, who: [drawer], time: 15, music: 'draw', label: `Round ${g.round} · ${E.name(drawer)} is up`, timer: false,
      waitMsg: `${E.name(drawer)} is choosing what to draw`, ph: { scr: 'choice', prompt: 'Pick something to draw. Only you can see these!', opts: words.map(w => w.split('|')[0]) } });
  },
  validate(E, s, pid, d) { if (s.scr === 'dpick') { const i = +d; return i >= 0 && i < 3 ? i : null; } return null; },
  accept(E, s, pid, d) {
    if (s.scr === 'dpick') { if (pid !== s.drawer || s.ans[pid]) return false; const i = +d; if (!(i >= 0 && i < 3)) return false; s.ans[pid] = { v: i, t: 0 }; return true; }
    if (s.scr !== 'draw' || pid === s.drawer || s.got.includes(pid)) return false;
    const text = String(d && d.text || '').trim().slice(0, 40); if (!text) return false;
    const m = matches(text, s.word);
    if (m === 2) {
      const n = s.got.length; s.got.push(pid); s.ans[pid] = { v: true, t: Date.now() - s.start };
      E.award(pid, 300, s); E.res(pid, { ok: true, msg: 'You got it!' }, s);
      E.award(s.drawer, 200, s);
      s.feed.push({ pid, ok: true }); E.sfx('good');
      if (n === 0) E.say(`${E.name(pid)} got it!`);
      if (n === 0 && s.deadline - Date.now() > 30000) { s.deadline = Date.now() + 30000; } // first correct guess: 30s left for the rest
      return true;
    }
    s.feed.push({ pid, text: m === 1 ? null : text, close: m === 1 }); if (s.feed.length > 40) s.feed.shift();
    E.live();
    return { err: m === 1 ? 'So close! Keep going' : 'Nope! Keep guessing' };
  },
  live(E, s, pid, d) {
    if (s.scr !== 'draw' || pid !== s.drawer || !d) return;
    if (d.k === 'p' && Array.isArray(d.pts)) {
      let st = s.strokes.find(x => x.id === d.id);
      if (!st) { if (s.strokes.length > 600) return; st = { id: String(d.id).slice(0, 12), c: /^#[0-9a-f]{6}$/i.test(d.c) ? d.c : '#111111', w: clamp(+d.w || 4, 1, 40), pts: [] }; s.strokes.push(st); }
      const from = st.pts.length;
      for (const p of d.pts.slice(0, 200)) if (Array.isArray(p) && isFinite(p[0]) && isFinite(p[1])) st.pts.push([clamp(+p[0], 0, 1), clamp(+p[1], 0, 1)]);
      DD.drawStroke(st, Math.max(0, from - 1));
    } else if (d.k === 'clear') { s.strokes = []; DD.redraw(s); }
    else if (d.k === 'undo') { s.strokes.pop(); DD.redraw(s); }
    else if (d.k === 'fill' && /^#[0-9a-f]{6}$/i.test(d.c)) { s.strokes.push({ id: 'f' + rid(4), fill: d.c, pts: [] }); DD.redraw(s); }
  },
  close(E, s) {
    if (s.scr === 'dpick') {
      const i = s.ans[s.drawer] ? s.ans[s.drawer].v : 0, word = s.words[i];
      const others = E.players().map(p => p.pid).filter(p => p !== s.drawer);
      const letters = word.split('|')[0];
      E.open({ scr: 'draw', drawer: s.drawer, word, shown: letters, strokes: [], feed: [], got: [], who: others, time: E.opts.time, music: 'draw', label: s.label,
        hintIdx: shuffle([...letters].map((c, i) => i).filter(i => /[a-z0-9]/i.test(letters[i]))),
        doneCheck: st => st.who.filter(p => E.p(p) && !E.p(p).gone).every(p => st.got.includes(p)),
        ph: { scr: 'guess', prompt: `What is ${E.name(s.drawer)} drawing?` } });
      E.say(`${E.name(s.drawer)} is drawing. Start guessing!`);
      return;
    }
    const nobody = !s.got.length;
    E.res(s.drawer, { ok: !nobody, msg: nobody ? 'Nobody got it. Tough word!' : `${s.got.length} people guessed your drawing` }, s);
    for (const p of s.who) if (!s.got.includes(p)) E.res(p, { ok: false, msg: `It was “${s.shown}”` }, s);
    E.show({ ...s, scr: 'dreveal', end: true, res: s.res, ph: null, nextLabel: 'Next artist' });
    E.sfx(nobody ? 'bad' : 'ding');
    E.say(nobody ? `Nobody got it! It was ${s.shown}.` : `It was ${s.shown}!`);
  },
  phone(E, s, pid) {
    if (s.scr === 'draw' && s.mode === 'input') {
      if (pid === s.drawer) return { scr: 'draw', word: s.shown };
      if (s.got.includes(pid)) return { scr: 'wait', title: 'You got it!', sub: 'Watch the others squirm', ok: true };
      return { scr: 'guess', prompt: `What is ${E.name(s.drawer)} drawing?`, n: s.shown.replace(/[a-z0-9]/gi, '_') };
    }
    return null;
  },
  hint(s) {
    const el = 1 - (s.deadline - Date.now()) / s.total;
    const n = el > .8 ? 2 : el > .55 ? 1 : 0;
    const show = new Set(s.hintIdx.slice(0, Math.min(n, Math.floor(s.hintIdx.length / 2))));
    return [...s.shown].map((c, i) => /[a-z0-9]/i.test(c) ? (show.has(i) ? c.toUpperCase() : '_') : c === ' ' ? '\u2003' : c).join(' ');
  },
  tv(E, s) {
    if (s.scr === 'dwait') return `<div class="center"><h2>Waiting for players to join…</h2></div>`;
    if (s.scr === 'dpick') return `<div class="center dpick">${E.av(s.drawer, 'xl bob')}<h2>${esc(E.name(s.drawer))} is choosing a word</h2><p class="muted">Get ready to guess on your phones</p></div>`;
    const reveal = s.scr === 'dreveal';
    return `<div class="doodle">
      <div class="paperwrap"><div class="artist">${E.av(s.drawer, 'sm')} ${esc(E.name(s.drawer))} is drawing</div><canvas id="paper" width="1200" height="900"></canvas>
      <div class="hint" id="hint">${reveal ? `It was <b>${esc(s.shown)}</b>` : esc(this.hint(s))}</div></div>
      <aside class="feed"><h3>Guesses</h3><div id="feed"></div><div class="gotrow" id="gotrow"></div></aside></div>`;
  },
  after(E, s) { if (s.strokes) DD.redraw(s); this.tvLive(E, s); },
  tvLive(E, s) {
    const f = $('#feed'); if (!f || !s.feed) return;
    f.innerHTML = s.feed.slice(-14).map(x => x.ok ? `<div class="fi ok">${E.av(x.pid, 'xs')} <b>${esc(E.name(x.pid))}</b> got it!</div>` : x.close ? `<div class="fi close">${E.av(x.pid, 'xs')} ${esc(E.name(x.pid))} is close…</div>` : `<div class="fi">${E.av(x.pid, 'xs')} ${esc(x.text)}</div>`).join('');
    const h = $('#hint'); if (h && s.scr === 'draw') h.textContent = this.hint(s);
    const gr = $('#gotrow'); if (gr) gr.innerHTML = s.got.map((p, i) => `<span class="got">${E.av(p, 'sm')}<em>+${DPTS[i] || 300}</em></span>`).join('');
  }
};
// TV-side doodle canvas painter
const DD = {
  ctx() { const c = $('#paper'); return c ? c.getContext('2d') : null; },
  redraw(s) {
    const cx = this.ctx(); if (!cx) return;
    cx.fillStyle = '#fffdf6'; cx.fillRect(0, 0, 1200, 900);
    for (const st of s.strokes) { if (st.fill) { cx.fillStyle = st.fill; cx.fillRect(0, 0, 1200, 900); } else this.drawStroke(st, 0); }
  },
  drawStroke(st, from) {
    const cx = this.ctx(); if (!cx || st.fill) return;
    cx.strokeStyle = st.c; cx.lineWidth = st.w * 2.4; cx.lineCap = 'round'; cx.lineJoin = 'round';
    const p = st.pts; if (!p.length) return;
    cx.beginPath(); cx.moveTo(p[from][0] * 1200, p[from][1] * 900);
    if (p.length === 1) cx.lineTo(p[0][0] * 1200 + .1, p[0][1] * 900);
    for (let i = from + 1; i < p.length; i++) cx.lineTo(p[i][0] * 1200, p[i][1] * 900);
    cx.stroke();
  }
};

/* ================= 3. Fib Finder ================= */
GAMES.fib = {
  title: 'Fib Finder', tag: 'Write a fake answer. Find the real one.', color: '#ff7ac6',
  icon: ICON('<path d="M10 28c6-10 38-10 44 0-6 10-38 10-44 0z"/><circle cx="24" cy="28" r="3"/><circle cx="40" cy="28" r="3"/><path d="M32 34c0 8 4 12 12 16"/>'),
  how: ['A weird but true fact appears with a blank.', 'Everyone writes a fake answer that sounds real.', 'Then find the truth among the fakes. Score for the truth, and for every friend you fool.'],
  options: [{ k: 'time', label: 'Writing time', def: 50, choices: [[35, '35 s'], [50, '50 s'], [75, '75 s']] }],
  say: 'Fib Finder! Lie convincingly, and sniff out the truth.',
  boardEvery: 3,
  start(E) { E.g.n = 0; this.advance(E); },
  advance(E) {
    const s = E.step;
    if (s && s.scr === 'freveal' && s.k < s.steps.length - 1) return this.revealStep(E, s, s.k + 1);
    const item = E.bank('fib', FIB, 1)[0]; E.g.n++;
    E.open({ scr: 'fwrite', item, time: E.opts.time, label: `Fact ${E.g.n}`,
      ph: { scr: 'text', prompt: item.q, max: 40, hint: 'Write a fake answer that sounds true' } });
  },
  validate(E, s, pid, d) {
    if (s.scr === 'fwrite') {
      const t = String(d && d.text || '').replace(/\s+/g, ' ').trim().slice(0, 40); if (!t) return null;
      if (matches(t, s.item.t) === 2) return { err: 'That’s too close to the real answer! Try a different fake.' };
      return t;
    }
    const i = +d; const o = s.opts[i]; if (!o || o.owners.includes(pid)) return null; return i;
  },
  close(E, s) {
    if (s.scr === 'fwrite') {
      const groups = {};
      for (const [pid, a] of Object.entries(s.ans)) { const k = norm(a.v); (groups[k] = groups[k] || { text: a.v, owners: [] }).owners.push(pid); }
      let opts = Object.values(groups).map(o => ({ ...o, truth: false }));
      const house = shuffle(s.item.h || []).filter(h => !groups[norm(h)]);
      while (opts.length < 3 && house.length) opts.push({ text: house.shift(), owners: [], truth: false, house: true });
      opts.push({ text: s.item.t.split('|')[0], owners: [], truth: true });
      opts = shuffle(opts);
      E.open({ scr: 'fvote', item: s.item, opts, time: 25, label: s.label, music: 'think' });
      E.say('Now, find the truth!');
      return;
    }
    const votes = Object.fromEntries(Object.entries(s.ans).map(([p, a]) => [p, a.v]));
    const ti = s.opts.findIndex(o => o.truth);
    for (const [pid, v] of Object.entries(votes)) {
      if (v === ti) { E.award(pid, 1000, s); E.res(pid, { ok: true, msg: 'You found the truth!' }, s); }
      else { const o = s.opts[v]; E.res(pid, { ok: false, msg: o.house ? 'You fell for a house fib' : `You fell for ${o.owners.map(E.name).join(' & ')}’s fib` }, s); }
    }
    s.opts.forEach((o, i) => {
      const n = Object.values(votes).filter(v => v === i).length;
      if (!o.truth && n) o.owners.forEach(pid => { E.award(pid, 500 * n, s); E.res(pid, { msg: `You fooled ${n} ${n === 1 ? 'person' : 'people'}!` }, s); });
    });
    const steps = s.opts.map((o, i) => i).filter(i => i !== ti && Object.values(votes).includes(i))
      .sort((a, b) => Object.values(votes).filter(v => v === a).length - Object.values(votes).filter(v => v === b).length);
    steps.push(ti);
    s.votes = votes; s.steps = steps;
    this.revealStep(E, s, 0);
  },
  revealStep(E, s, k) {
    const o = s.opts[s.steps[k]];
    E.show({ ...s, scr: 'freveal', k, end: k === s.steps.length - 1, res: s.res, ph: null, nextLabel: k === s.steps.length - 1 ? 'Next' : 'Reveal next' });
    E.sfx(o.truth ? 'drumroll' : 'whoosh');
    if (!o.truth) E.later(() => { E.sfx('stamp'); }, 1300);
    if (o.truth) E.later(() => E.say(`The truth is: ${o.text}`), 1600);
  },
  phone(E, s, pid) {
    if (s.scr === 'fvote' && s.mode === 'input') return { scr: 'vote', prompt: s.item.q, opts: s.opts.map((o, i) => ({ id: i, text: o.text })).filter(o => !s.opts[o.id].owners.includes(pid)), answered: s.ans[pid] ? s.ans[pid].v : null };
    return null;
  },
  blank: q => esc(q).replace('___', '<span class="blank">_____</span>'),
  tv(E, s) {
    if (s.scr === 'fwrite') return `<div class="fib"><h2 class="qprompt">${this.blank(s.item.q)}</h2><p class="muted big">Write a believable fake on your phone</p></div>`;
    if (s.scr === 'fvote') return `<div class="fib"><h2 class="qprompt small">${this.blank(s.item.q)}</h2><div class="fopts">${s.opts.map((o, i) => `<div class="fopt" style="--i:${i}">${esc(o.text)}</div>`).join('')}</div><p class="muted">Pick the truth on your phone</p></div>`;
    const o = s.opts[s.steps[s.k]], voters = Object.keys(s.votes).filter(p => s.votes[p] === s.steps[s.k]);
    return `<div class="fib"><h2 class="qprompt small">${this.blank(s.item.q)}</h2>
      <div class="fcard ${o.truth ? 'truth' : 'lie'}"><div class="ftext">${esc(o.text)}</div>
      <div class="fvoters">${voters.length ? voters.map(p => E.chip(p)).join('') : '<span class="muted">Nobody picked this</span>'}</div>
      <div class="stamp">${o.truth ? 'The truth' : 'Fib!'}</div>
      ${!o.truth ? `<div class="fauthor">${o.house ? 'A house fib' : `Written by ${o.owners.map(p => E.chip(p, ` <b>+${fmt(500 * voters.length)}</b>`)).join(' ')}`}</div>` : `<div class="fauthor">${voters.length ? voters.map(p => `<span class="pts">${E.av(p, 'sm')}+1,000</span>`).join('') : 'Nobody found it!'}</div>`}
      </div>${o.truth && s.item.f ? `<p class="fact">${esc(s.item.f)}</p>` : ''}</div>`;
  }
};

/* ================= 4. Quip Clash ================= */
GAMES.quip = {
  title: 'Quip Clash', tag: 'Funniest answer wins the head-to-head.', color: '#ff924c',
  icon: ICON('<path d="M8 14h28v18H20l-8 6v-6H8z"/><path d="M56 26H40v18h4v6l8-6h4z"/>'),
  how: ['Everyone answers the same silly prompt on their phone.', 'Answers face off head to head on the TV, with no names shown.', 'Everyone else votes for the funnier one. Win every vote for a clean sweep bonus.'],
  options: [
    { k: 'time', label: 'Writing time', def: 60, choices: [[45, '45 s'], [60, '60 s'], [90, '90 s']] },
    { k: 'deck', label: 'Prompts', def: 'mix', choices: [['mix', 'Mixed'], ['xmas', 'Holiday only'], ['spicy', 'Extra cheeky']] }
  ],
  say: 'Quip Clash! Be funny. Be fast. Be merciless.',
  boardEvery: 1,
  start(E) { E.g.n = 0; E.g.battles = []; this.advance(E); },
  advance(E) {
    const g = E.g;
    if (g.battles.length) return this.battle(E);
    const deck = E.opts.deck === 'xmas' ? QUIPS.xmas : E.opts.deck === 'spicy' ? QUIPS.spicy : QUIPS.xmas.concat(QUIPS.general, QUIPS.spicy);
    const prompt = E.bank('quip-' + E.opts.deck, deck, 1)[0]; g.n++; g.prompt = prompt;
    E.open({ scr: 'qwrite', prompt, time: E.opts.time, label: `Prompt ${g.n}`, ph: { scr: 'text', prompt, max: 60, hint: 'Make the room laugh' } });
  },
  validate(E, s, pid, d) {
    if (s.scr === 'qwrite') { const t = String(d && d.text || '').replace(/\s+/g, ' ').trim().slice(0, 60); return t || null; }
    const i = +d; const o = s.opts[i]; if (!o || o.pid === pid) return null; return i;
  },
  close(E, s) {
    const g = E.g;
    if (s.scr === 'qwrite') {
      const ans = shuffle(Object.entries(s.ans).map(([pid, a]) => ({ pid, text: a.v })));
      g.battles = []; g.total = 0;
      if (ans.length < 2) { E.show({ scr: 'qsolo', prompt: s.prompt, ans, end: true, label: s.label }); return; }
      while (ans.length) g.battles.push(ans.length === 3 ? ans.splice(0, 3) : ans.splice(0, 2));
      g.total = g.battles.length; g.bi = 0;
      return this.battle(E);
    }
    const votes = Object.fromEntries(Object.entries(s.ans).map(([p, a]) => [p, a.v]));
    const counts = s.opts.map((_, i) => Object.values(votes).filter(v => v === i).length);
    const top = Math.max(...counts), nv = Object.keys(votes).length;
    s.opts.forEach((o, i) => {
      E.award(o.pid, counts[i] * 150, s);
      const win = counts[i] === top && top > 0, sweep = counts[i] === nv && nv >= 2 && s.opts.length === 2;
      if (win) E.award(o.pid, 300, s);
      if (sweep) E.award(o.pid, 400, s);
      E.res(o.pid, { ok: win, msg: sweep ? 'CLEAN SWEEP!' : win ? `You won with ${counts[i]} votes` : `${counts[i]} vote${counts[i] === 1 ? '' : 's'}. Next time!` }, s);
    });
    for (const [p, v] of Object.entries(votes)) if (!s.res[p]) E.res(p, { ok: null, msg: `You voted for ${E.name(s.opts[v].pid)}’s answer` }, s);
    const sweep = s.opts.length === 2 && nv >= 2 && counts.includes(nv);
    E.show({ ...s, scr: 'qres', votes, counts, sweep, end: !g.battles.length, res: s.res, ph: null });
    E.sfx(sweep ? 'cheer' : 'reveal');
    if (sweep) { E.say('Clean sweep!'); E.later(() => FX.confetti(120, [.5, .5]), 300); }
  },
  battle(E) {
    const g = E.g, opts = g.battles.shift(); g.bi++;
    const authors = opts.map(o => o.pid);
    let who = E.players().map(p => p.pid).filter(p => !authors.includes(p));
    if (!who.length) who = E.players().map(p => p.pid);
    E.open({ scr: 'qvote', prompt: g.prompt, opts, who, time: 20, label: `Battle ${g.bi} of ${g.total}`, music: 'think',
      ph: { scr: 'vote', prompt: g.prompt, opts: opts.map((o, i) => ({ id: i, text: o.text })) } });
  },
  phone(E, s, pid) {
    if (s.scr === 'qvote' && s.mode === 'input') {
      if (!s.who.includes(pid)) return { scr: 'wait', title: 'Your answer is up!', sub: 'Everyone else is voting' };
      return { scr: 'vote', prompt: s.prompt, opts: s.opts.map((o, i) => ({ id: i, text: o.text })).filter(o => s.opts[o.id].pid !== pid), answered: s.ans[pid] ? s.ans[pid].v : null };
    }
    return null;
  },
  tv(E, s) {
    if (s.scr === 'qwrite') return `<div class="quip"><h2 class="qprompt">${esc(s.prompt)}</h2><p class="muted big">Answer on your phone. Funniest wins.</p></div>`;
    if (s.scr === 'qsolo') return `<div class="quip"><h2 class="qprompt small">${esc(s.prompt)}</h2>${s.ans.length ? `<div class="qcards"><div class="qcard">${esc(s.ans[0].text)}<div class="qauthor">${E.chip(s.ans[0].pid)}</div></div></div>` : ''}<p class="muted">Need at least two answers for a battle.</p></div>`;
    const reveal = s.scr === 'qres';
    return `<div class="quip"><h2 class="qprompt small">${esc(s.prompt)}</h2>
      <div class="qcards n${s.opts.length}">${s.opts.map((o, i) => {
        const win = reveal && s.counts[i] === Math.max(...s.counts) && s.counts[i] > 0;
        const voters = reveal ? Object.keys(s.votes).filter(p => s.votes[p] === i) : [];
        return `${i ? '<div class="vs">VS</div>' : ''}<div class="qcard ${reveal ? (win ? 'win' : 'lose') : ''}" style="--i:${i}"><div class="qtext">${esc(o.text)}</div>
          ${reveal ? `<div class="qvotes"><b>${s.counts[i]}</b> vote${s.counts[i] === 1 ? '' : 's'}</div><div class="qvoters">${voters.map(p => E.av(p, 'xs')).join('')}</div><div class="qauthor">${E.chip(o.pid, ` <b>+${fmt((s.res[o.pid] || {}).d || 0)}</b>`)}</div>` : ''}</div>`;
      }).join('')}</div>${reveal && s.sweep ? '<div class="banner">Clean sweep!</div>' : ''}</div>`;
  }
};

/* ================= 5. Two Truths and a Lie ================= */
GAMES.truths = {
  title: 'Two Truths, One Lie', tag: 'Spot everyone’s lie.', color: '#8ac926',
  icon: ICON('<rect x="8" y="12" width="20" height="26" rx="3"/><rect x="22" y="18" width="20" height="26" rx="3"/><rect x="36" y="24" width="20" height="26" rx="3"/><path d="M42 33l8 8M50 33l-8 8"/>'),
  how: ['Everyone secretly writes two true things about themselves and one believable lie.', 'One at a time, each player’s three statements go up on the TV.', 'Everyone else guesses the lie. You score for spotting it, and for every friend you fool.'],
  options: [{ k: 'time', label: 'Writing time', def: 150, choices: [[90, '90 s'], [150, '2.5 min'], [240, '4 min']] }],
  say: 'Two Truths and a Lie! Time to find out who the best liar is.',
  boardEvery: 4,
  start(E) { E.g.queue = []; E.g.round = 0; this.advance(E); },
  advance(E) {
    const g = E.g;
    g.queue = g.queue.filter(p => E.p(p) && !E.p(p).gone);
    if (g.queue.length) return this.present(E);
    g.round++;
    E.open({ scr: 'twrite', time: E.opts.time, label: `Round ${g.round}`, music: 'jingle',
      ph: { scr: 'texts', prompt: g.round > 1 ? 'New round! Two NEW truths and a lie about yourself' : 'Two truths and a lie about yourself', fields: ['A true fact about you', 'Another true fact', 'A believable lie'], max: 80, hint: 'Pro tip: make the truths sound fake and the lie sound boring' } });
  },
  validate(E, s, pid, d) {
    if (s.scr === 'twrite') { const t = (d && Array.isArray(d.texts) ? d.texts : []).map(x => String(x || '').replace(/\s+/g, ' ').trim().slice(0, 80)); return t.length === 3 && t.every(Boolean) ? t : { err: 'Fill in all three!' }; }
    const i = +d; return i >= 0 && i < 3 ? i : null;
  },
  close(E, s) {
    const g = E.g;
    if (s.scr === 'twrite') {
      g.sets = {}; for (const [pid, a] of Object.entries(s.ans)) g.sets[pid] = a.v;
      g.queue = shuffle(Object.keys(g.sets));
      if (!g.queue.length) return E.show({ scr: 'tnone', end: true, label: s.label });
      return this.present(E);
    }
    const votes = Object.fromEntries(Object.entries(s.ans).map(([p, a]) => [p, a.v]));
    let fooled = 0;
    for (const [p, v] of Object.entries(votes)) {
      if (v === s.lie) { E.award(p, 500 + Math.round(300 * clamp(1 - s.ans[p].t / s.total, 0, 1)), s); E.res(p, { ok: true, msg: `You caught ${E.name(s.author)}’s lie!` }, s); }
      else { fooled++; E.res(p, { ok: false, msg: `That one’s actually true!` }, s); }
    }
    E.award(s.author, fooled * 300, s); E.res(s.author, { ok: fooled > 0, msg: fooled ? `You fooled ${fooled}!` : 'Everyone saw through you!' }, s);
    E.show({ ...s, scr: 'treveal', votes, fooled, end: true, res: s.res, ph: null });
    E.sfx('drumroll');
    E.later(() => E.say(fooled === 0 ? `Busted! Everyone caught ${E.name(s.author)}.` : `The lie was: ${s.st[s.lie]}`), 1600);
  },
  present(E) {
    const g = E.g, author = g.queue.shift(), set = g.sets[author];
    const order = shuffle([0, 1, 2]), st = order.map(i => set[i]), lie = order.indexOf(2);
    const who = E.players().map(p => p.pid).filter(p => p !== author);
    E.open({ scr: 'tguess', author, st, lie, who, time: 30, label: `Round ${g.round} · ${E.name(author)}`, waitMsg: 'Everyone is judging your statements…',
      ph: { scr: 'choice', prompt: `Which one is ${E.name(author)}’s lie?`, opts: st } });
    E.say(`Which of these is ${E.name(author)} lying about?`);
  },
  tv(E, s) {
    if (s.scr === 'twrite') return `<div class="center"><h2 class="qprompt">Write two truths and a lie about yourself</h2><p class="muted big">Make the truths sound wild and the lie sound boring.</p></div>`;
    if (s.scr === 'tnone') return `<div class="center"><h2>Nobody wrote anything! Try another round.</h2></div>`;
    const reveal = s.scr === 'treveal';
    return `<div class="truths"><div class="tauthor">${E.av(s.author, 'xl')}<h2>${esc(E.name(s.author))}</h2></div>
      <div class="tlist">${s.st.map((t, i) => {
        const vs = reveal ? Object.keys(s.votes).filter(p => s.votes[p] === i) : [];
        return `<div class="tst ${reveal ? (i === s.lie ? 'lie' : 'true') : ''}" style="--tc:${TILE[i].c};--i:${i}"><span class="shape">${TILE[i].s}</span><span class="tt">${esc(t)}</span>${reveal ? `<span class="tag">${i === s.lie ? 'LIE' : 'TRUE'}</span><span class="tvo">${vs.map(p => E.av(p, 'xs')).join('')}</span>` : ''}</div>`;
      }).join('')}</div>${reveal ? `<p class="tsum">${s.fooled ? `${esc(E.name(s.author))} fooled ${s.fooled} ${s.fooled === 1 ? 'person' : 'people'} <b>+${fmt(s.fooled * 300)}</b>` : 'Nobody was fooled!'}</p>` : ''}</div>`;
  }
};
