/* Jingle Jam Live — the ten new games */
'use strict';
GAMES.karaoke.tag = 'Someone sings. You judge.';
GAMES.emoji.tag = 'Guyanese things, soca, Christmas.';
GAME_ORDER.splice(0, GAME_ORDER.length, 'hat', 'longgame', 'roomknows', 'mind', 'hotseat', 'defuse', 'photo', 'sleigh', 'poker', 'tune', 'taboo', 'emoji', 'doodle', 'missions', 'karaoke', 'awards');
const peopleOf = (E, list, pid) => list.filter(p => p !== pid).map(p => ({ pid: p, name: E.name(p), av: E.p(p).av, col: E.p(p).col }));
const SPEED = (a, s) => .5; // No speed bonuses: phone lag made them unfair (Joshua). Everyone who's right gets the same.

/* ================= Mind-Blown Trivia (with wagers) ================= */
GAMES.mind = {
  title: 'Mind-Blown Trivia', tag: '“Wait, really?” facts. Bet big.', color: '#ffc94a',
  icon: ICON('<circle cx="32" cy="30" r="16"/><path d="M20 18l-6-6M44 18l6-6M32 10V4M16 30H8M56 30h-8M26 52h12M28 46h8"/>'),
  how: ['A jaw-dropping fact or question appears. Pick your answer on your phone.', 'Then bet on it: Hunch (1×), Pretty sure (2×) or All in (3×).', 'Right answers win big. Wrong answers cost you what you bet.'],
  options: [
    { k: 'deck', label: 'Questions', def: 'gy', choices: [['gy', 'Guyana 🇬🇾'], ['mix', 'Everything'], ['xmas', 'Christmas only'], ['world', 'No Christmas']] },
    { k: 'time', label: 'Answer time', def: 25, choices: [[20, '20 s'], [25, '25 s'], [35, '35 s']] }
  ],
  say: 'Mind-Blown Trivia! These are all real. Bet wisely.',
  boardEvery: 5,
  start(E) { E.g.n = 0; this.advance(E); },
  advance(E) {
    const deck = MIND.filter(q => E.opts.deck === 'mix' || (E.opts.deck === 'gy' ? q.gy : (E.opts.deck === 'xmas') === q.q.startsWith('Christmas:')));
    const q = E.bank('mind-' + E.opts.deck, deck, 1)[0]; E.g.n++;
    const prompt = q.q.replace(/^Christmas: /, '');
    const order = q.a.length === 2 && q.a.includes('True') ? [0, 1].sort((x, y) => q.a[x] === 'True' ? -1 : 1) : shuffle(q.a.map((_, i) => i));
    const opts = order.map(i => q.a[i]);
    E.open({ scr: 'mind', prompt, opts, correct: order.indexOf(0), fact: q.f, time: E.opts.time, label: `Question ${E.g.n}`, xmas: q.q.startsWith('Christmas:'),
      ph: { scr: 'wager', prompt, opts } });
  },
  validate(E, s, pid, d) { const a = +(d && d.a), w = +(d && d.w); return Number.isInteger(a) && a >= 0 && a < s.opts.length && [1, 2, 3].includes(w) ? { a, w } : null; },
  close(E, s) {
    for (const pid of s.who) {
      const x = s.ans[pid];
      if (!x) { E.res(pid, { ok: false, msg: 'No answer, no bet' }, s); continue; }
      const { a, w } = x.v;
      if (w === 3) E.stat(pid, 'allin');
      if (a === s.correct) { E.award(pid, w * 250 + Math.round(150 * SPEED(x, s)), s); E.res(pid, { ok: true, msg: w === 3 ? 'ALL IN and right. Legend.' : w === 2 ? 'Pretty sure, and right' : 'Your hunch paid off' }, s); E.stat(pid, 'mindright'); }
      else { E.award(pid, -w * 120, s); E.res(pid, { ok: false, msg: `It was “${s.opts[s.correct]}”. You lost ${w * 120}` }, s); E.stat(pid, 'fooled'); if (w === 3) E.stat(pid, 'allinlost'); }
    }
    E.show({ ...s, scr: 'mindReveal', end: true, res: s.res, ph: null });
    E.sfx('reveal');
    const bold = s.who.filter(p => s.ans[p] && s.ans[p].v.w === 3);
    E.say(bold.length ? `${bold.length} of you went all in. Let's see.` : pick(['Here it is.', 'Brace yourselves.', 'Believe it or not…']));
  },
  tv(E, s) {
    const tiles = rev => `<div class="tiles n${s.opts.length}">${s.opts.map((o, i) => {
      const who = rev ? s.who.filter(p => s.ans[p] && s.ans[p].v.a === i) : [];
      return `<div class="tile ${rev ? (i === s.correct ? 'right' : 'dim') : ''}" style="--tc:${TILE[i].c};--i:${i}"><span class="shape">${TILE[i].s}</span><span class="tt">${esc(o)}</span>${rev ? `<span class="wg">${who.map(p => `<span class="wgp">${E.av(p, 'xs')}<b>${'×' + s.ans[p].v.w}</b></span>`).join('')}</span>` : ''}</div>`;
    }).join('')}</div>`;
    if (s.scr === 'mind') return `<div class="q">${s.xmas ? '<div class="cat">Christmas</div>' : '<div class="cat">Real or not?</div>'}<h2 class="qprompt ${s.prompt.length > 80 ? 'long' : ''}">${esc(s.prompt)}</h2>${tiles(false)}<p class="muted">Answer and place your bet on your phone</p></div>`;
    const deltas = s.who.filter(p => s.res[p] && s.res[p].d).sort((a, b) => s.res[b].d - s.res[a].d);
    return `<div class="q reveal"><h2 class="qprompt small">${esc(s.prompt)}</h2>${tiles(true)}
      <div class="gotit">${deltas.map(p => `<span class="pts ${s.res[p].d < 0 ? 'neg' : ''}" style="--d:${Math.random().toFixed(2)}">${E.av(p, 'sm')}${s.res[p].d > 0 ? '+' : ''}${fmt(s.res[p].d)}</span>`).join('') || '<span class="muted">Nobody answered.</span>'}</div>
      ${s.fact ? `<p class="fact big">🤯 ${esc(s.fact)}</p>` : ''}</div>`;
  }
};

/* ================= The Room Knows ================= */
GAMES.roomknows = {
  title: 'The Room Knows', tag: 'Trivia about all of you.', color: '#2ec4b6', min: 3,
  icon: ICON('<circle cx="22" cy="22" r="8"/><circle cx="42" cy="22" r="8"/><path d="M8 50c2-10 8-14 14-14s12 4 14 14M30 50c2-10 7-14 12-14s12 4 14 14"/>'),
  how: ['First, everyone secretly answers a few quick questions about themselves.', 'Then the TV quizzes you on each other: “Who here has visited the most countries?”', 'The real answers, and who said what, are revealed on the TV!'],
  options: [{ k: 'n', label: 'Survey', def: 8, choices: [[6, '6 questions'], [8, '8 questions'], [10, '10 questions']] }],
  say: 'The Room Knows! Tonight, you are the trivia.',
  boardEvery: 5,
  start(E) { E.g.n = 0; E.g.qs = []; this.survey(E); },
  survey(E) {
    const known = E.night.survey = E.night.survey || {};
    const asked = Object.keys(Object.values(known)[0] || {});
    const fresh = SURVEY.filter(q => !asked.includes(q.id));
    const nums = shuffle(fresh.filter(q => q.t === 'num')), yns = shuffle(fresh.filter(q => q.t === 'yn'));
    const half = Math.ceil(E.opts.n / 2);
    let qs = nums.slice(0, half).concat(yns.slice(0, E.opts.n - half));
    if (qs.length < 4) qs = shuffle(SURVEY).slice(0, E.opts.n); // everything asked already: ask again
    E.g.ids = qs.map(q => q.id);
    E.open({ scr: 'rsurvey', time: 30 + qs.length * 15, label: 'Secret survey', music: 'think',
      ph: { scr: 'survey', qs: qs.map(q => ({ id: q.id, t: q.t, q: q.q, unit: q.unit || '' })) } });
  },
  validate(E, s, pid, d) {
    if (s.scr === 'rsurvey') {
      const ans = d && d.ans; if (!ans || typeof ans !== 'object') return null;
      const out = {};
      for (const id of E.g.ids) { const q = SURVEY.find(x => x.id === id), v = ans[id]; if (q.t === 'yn') { if (v === 0 || v === 1) out[id] = v; } else { const n = +v; if (isFinite(n) && n >= 0) out[id] = Math.min(q.max, Math.round(n * 10) / 10); } }
      return Object.keys(out).length ? out : null;
    }
    if (s.scr === 'rwho') return s.cands.includes(String(d)) ? String(d) : null;
    if (s.scr === 'rnum') { const n = +(d && d.n); return isFinite(n) ? n : null; }
    return null;
  },
  close(E, s) {
    if (s.scr === 'rsurvey') {
      for (const [pid, a] of Object.entries(s.ans)) { const sv = E.night.survey[pid] = E.night.survey[pid] || {}; Object.assign(sv, a.v); E.res(pid, { ok: true, msg: 'Answers locked. Watch the TV…' }, s); }
      E.g.qs = this.build(E);
      E.show({ scr: 'rintro', n: Object.keys(s.ans).length, label: 'Survey complete' }); E.sfx('ding'); E.auto(8000);
      E.say('Survey complete. Now let\'s see how well you know each other.');
      return;
    }
    const q = s.q, data = s.data;
    if (s.scr === 'rwho') {
      for (const pid of s.who) {
        const a = s.ans[pid];
        if (a && q.right.includes(a.v)) { E.award(pid, 600, s); E.res(pid, { ok: true, msg: 'You know this room!' }, s); E.stat(pid, 'roomright'); }
        else E.res(pid, { ok: false, msg: a ? `It was ${q.right.map(E.name).join(' & ')}` : 'Too slow!' }, s);
      }
    } else {
      const guesses = s.who.filter(p => s.ans[p]).map(p => [p, Math.abs(s.ans[p].v - q.value)]).sort((a, b) => a[1] - b[1]);
      guesses.forEach(([p, off], i) => { const pts = off === 0 ? 800 : [500, 350, 250][i] || 100; E.award(p, pts, s); E.res(p, { ok: i < 3, msg: off === 0 ? 'Bang on!' : `Off by ${fmt(+off.toFixed(1))}` }, s); });
    }
    E.show({ ...s, scr: s.scr + 'Reveal', end: true, res: s.res, ph: null }); E.sfx('drumroll'); E.auto(11000);
  },
  build(E) {
    const sv = E.night.survey, ids = E.g.ids, out = [];
    const ps = Object.keys(sv).filter(p => E.p(p));
    for (const id of ids) {
      const q = SURVEY.find(x => x.id === id), data = ps.filter(p => sv[p][id] !== undefined).map(p => ({ p, v: sv[p][id] }));
      if (data.length < 2) continue;
      if (q.t === 'num') {
        const max = Math.max(...data.map(d => d.v)), min = Math.min(...data.map(d => d.v));
        if (max === min) continue;
        const r = Math.random();
        if (r < .45 && q.most) out.push({ k: 'who', id, prompt: `Who here ${q.most}?`, right: data.filter(d => d.v === max).map(d => d.p), data, unit: q.unit, hi: true });
        else if (r < .7 && q.least) out.push({ k: 'who', id, prompt: `Who here ${q.least}?`, right: data.filter(d => d.v === min).map(d => d.p), data, unit: q.unit, hi: false });
        else { const avg = data.reduce((a, d) => a + d.v, 0) / data.length; out.push({ k: 'num', id, prompt: `Guess the room’s answer: ${q.avg}`, value: Math.round(avg * 10) / 10, data, unit: q.unit }); }
      } else {
        const yes = data.filter(d => d.v === 1);
        if (yes.length && yes.length < data.length && Math.random() < .5) out.push({ k: 'who', id, prompt: `Name someone here who has ${q.has}.`, right: yes.map(d => d.p), data, yn: true });
        else out.push({ k: 'num', id, prompt: `How many people in this room have ${q.has}?`, value: yes.length, data, yn: true, unit: `of ${data.length}` });
      }
    }
    return shuffle(out);
  },
  advance(E) {
    const g = E.g;
    if (!g.qs.length) { if (g.n) return E.finish(); g.qs = this.build(E); if (!g.qs.length) return E.finish(); }
    const q = g.qs.shift(); g.n++;
    const cands = q.data.map(d => d.p);
    if (q.k === 'who') E.open({ scr: 'rwho', q, cands, time: 20, label: `Question ${g.n}`, ph: null });
    else E.open({ scr: 'rnum', q, time: 25, label: `Question ${g.n}`, ph: { scr: 'number', prompt: q.prompt, unit: q.unit } });
  },
  phone(E, s, pid) {
    if (s.scr === 'rwho' && s.mode === 'input' && s.who.includes(pid)) return { scr: 'pick', prompt: s.q.prompt, people: peopleOf(E, s.cands, null), answered: s.ans[pid] ? s.ans[pid].v : null };
    if (s.scr === 'rsurvey' && s.mode === 'input' && s.who.includes(pid)) return { ...s.ph, answered: s.ans[pid] ? 1 : null };
    return null;
  },
  tv(E, s) {
    if (s.scr === 'rsurvey') return `<div class="center x-survey"><div class="bigemoji">🤫</div><h2>Secret survey time</h2><p class="muted big">Answer honestly on your phone. Everything gets revealed later…</p></div>`;
    if (s.scr === 'rintro') return `<div class="center"><div class="bigemoji">📊</div><h2>${s.n} people filled in the survey</h2><p class="muted big">Now: how well do you know this room?</p></div>`;
    const q = s.q;
    if (s.scr === 'rwho') return `<div class="mlt"><h2 class="qprompt">${esc(q.prompt)}</h2><div class="cands">${s.cands.map((p, i) => `<div class="cand" style="--i:${i}">${E.av(p)}<span>${esc(E.name(p))}</span></div>`).join('')}</div><p class="muted">Pick on your phone</p></div>`;
    if (s.scr === 'rnum') return `<div class="q"><div class="cat">Guess the room</div><h2 class="qprompt">${esc(q.prompt)}</h2><p class="muted big">Type a number on your phone</p></div>`;
    // reveal: everyone's real answers
    const rows = q.data.slice().sort((a, b) => b.v - a.v);
    const max = Math.max(1, ...rows.map(r => r.v));
    const head = q.k === 'who' ? `<div class="rk-ans">${q.right.map(p => E.chip(p)).join(' ')}</div>` : `<div class="rk-ans"><b class="bignum">${fmt(q.value)}</b> <span>${esc(q.unit || '')}</span></div>`;
    const body = q.yn ? `<div class="ynwall"><div><h3>Yes 🙋</h3>${rows.filter(r => r.v === 1).map(r => E.chip(r.p)).join('') || '<span class="muted">Nobody</span>'}</div><div><h3>No 🙅</h3>${rows.filter(r => r.v === 0).map(r => E.chip(r.p)).join('') || '<span class="muted">Nobody</span>'}</div></div>`
      : `<div class="rbars">${rows.map((r, i) => `<div class="rbar" style="--i:${i};--w:${(r.v / max * 100).toFixed(1)}%;--c:${E.p(r.p).col}">${E.av(r.p, 'sm')}<span class="nm">${esc(E.name(r.p))}</span><span class="bar"><i></i></span><b>${fmt(r.v)}</b></div>`).join('')}</div>`;
    const winners = s.who.filter(p => s.res[p] && s.res[p].d > 0);
    return `<div class="x-rreveal"><h2 class="qprompt small">${esc(q.prompt)}</h2>${head}${body}<div class="gotit">${winners.map(p => `<span class="pts">${E.av(p, 'sm')}+${fmt(s.res[p].d)}</span>`).join('')}</div></div>`;
  }
};

/* ================= Hot Seat ================= */
GAMES.hotseat = {
  title: 'Hot Seat', tag: 'Can you read their mind?', color: '#ff6b35', min: 2,
  icon: ICON('<path d="M18 56V36h28v20M14 36h36M22 36V18a10 10 0 0 1 20 0v18"/><path d="M32 4c4 4 4 8 0 10-4-2-4-6 0-10z"/>'),
  how: ['Each round one player is in the Hot Seat and secretly answers a question about themselves.', 'Everyone else guesses what they picked.', 'Guess right to score. The Hot Seat scores for every friend who knows them.'],
  options: [{ k: 'time', label: 'Answer time', def: 20, choices: [[15, '15 s'], [20, '20 s'], [30, '30 s']] }],
  say: 'Hot Seat! Let\'s find out who really knows who.',
  get boardEvery() { return Math.max(3, Math.min(6, E.players().length)); },
  start(E) { E.g.queue = []; E.g.round = 0; this.advance(E); },
  advance(E) {
    const g = E.g, ps = E.players().map(p => p.pid);
    g.queue = g.queue.filter(p => ps.includes(p));
    if (!g.queue.length) { g.queue = shuffle(ps); g.round++; }
    const hot = g.queue.shift(), q = E.bank('hot', HOT, 1)[0];
    const prompt = q.q.replace('{n}', E.name(hot));
    E.open({ scr: 'hot', hot, prompt, opts: q.a, time: E.opts.time, label: `${E.name(hot)} is in the Hot Seat` });
  },
  validate(E, s, pid, d) { const i = +d; return Number.isInteger(i) && i >= 0 && i < s.opts.length ? i : null; },
  phone(E, s, pid) {
    if (s.scr !== 'hot' || s.mode !== 'input') return null;
    const answered = s.ans[pid] ? s.ans[pid].v : null;
    if (pid === s.hot) return { scr: 'choice', prompt: `You’re in the Hot Seat! Answer honestly: ${s.prompt.replace(E.name(pid), 'you')}`, opts: s.opts, answered };
    return { scr: 'choice', prompt: `What did ${E.name(s.hot)} pick? ${s.prompt}`, opts: s.opts, answered };
  },
  close(E, s) {
    const h = s.ans[s.hot];
    const right = h ? s.who.filter(p => p !== s.hot && s.ans[p] && s.ans[p].v === h.v.valueOf() && s.ans[p].v === h.v) : [];
    if (h) {
      for (const p of s.who) if (p !== s.hot) { if (right.includes(p)) { E.award(p, 400 + Math.round(150 * SPEED(s.ans[p], s)), s); E.res(p, { ok: true, msg: `You know ${E.name(s.hot)}!` }, s); E.stat(p, 'mindreader'); } else E.res(p, { ok: false, msg: s.ans[p] ? `${E.name(s.hot)} said “${s.opts[h.v]}”` : 'Too slow!' }, s); }
      E.award(s.hot, right.length * 150, s); E.res(s.hot, { ok: right.length > 0, msg: `${right.length} ${right.length === 1 ? 'person' : 'people'} knew you` }, s);
      E.stat(s.hot, 'known', right.length); E.stat(s.hot, 'hotseats');
    }
    E.show({ ...s, scr: 'hotReveal', answer: h ? h.v : null, right, end: true, res: s.res }); E.sfx('drumroll');
    E.later(() => E.say(h ? `${E.name(s.hot)} said ${s.opts[h.v]}. ${right.length ? right.length + ' of you knew it.' : 'Nobody saw that coming!'}` : `${E.name(s.hot)} froze!`), 1600);
  },
  tv(E, s) {
    const tiles = s.opts.map((o, i) => {
      const who = s.scr === 'hotReveal' ? s.who.filter(p => p !== s.hot && s.ans[p] && s.ans[p].v === i) : [];
      const cls = s.scr === 'hotReveal' ? (i === s.answer ? 'right' : 'dim') : '';
      return `<div class="tile ${cls}" style="--tc:${TILE[i].c};--i:${i}"><span class="shape">${TILE[i].s}</span><span class="tt">${esc(o)}</span>${who.length ? `<span class="wg">${who.map(p => E.av(p, 'xs')).join('')}</span>` : ''}</div>`;
    }).join('');
    return `<div class="x-hot"><div class="hotseat">${E.av(s.hot, 'xl')}<b>${esc(E.name(s.hot))}</b><span class="flame">🔥 Hot Seat</span></div>
      <div class="q"><h2 class="qprompt ${s.prompt.length > 60 ? 'long' : ''}">${esc(s.prompt)}</h2><div class="tiles n4">${tiles}</div>
      ${s.scr === 'hotReveal' ? (s.answer === null ? `<p class="fact">${esc(E.name(s.hot))} didn’t answer!</p>` : `<p class="fact big">${s.right.length ? `${s.right.length} ${s.right.length === 1 ? 'person' : 'people'} knew it` : 'Nobody saw that coming!'}</p>`) : `<p class="muted">${esc(E.name(s.hot))} answers secretly. Everyone else: guess!</p>`}</div></div>`;
  }
};

/* ================= Secret Missions ================= */
GAMES.missions = {
  title: 'Secret Missions', tag: 'The Showdown. Play near the end.', color: '#9b5de5',
  icon: ICON('<path d="M10 28c0-10 10-16 22-16s22 6 22 16"/><path d="M6 30h52"/><circle cx="22" cy="42" r="7"/><circle cx="42" cy="42" r="7"/><path d="M29 42h6"/>'),
  how: ['Everyone got a secret mission on their phone the moment they joined, like “get someone to say reindeer”.', 'They’ve been doing them sneakily all party. The 🕵️ button shows yours any time.', 'Now the Showdown: guess each person’s mission, and they confess if they pulled it off.'],
  options: [{ k: 'mode', label: 'Mode', def: 'auto', choices: [['auto', 'Showdown'], ['deal', 'Deal everyone new missions']] }],
  say: 'Secret Missions. Trust nobody.',
  boardEvery: 99,
  start(E) {
    const m = E.night.missions = E.night.missions || {};
    const dealt = Object.keys(m).length;
    E.g.mode = E.opts.mode === 'auto' ? (dealt ? 'show' : 'deal') : E.opts.mode;
    if (E.g.mode === 'show' && !dealt) E.g.mode = 'deal';
    if (E.g.mode === 'deal') return this.deal(E);
    E.g.queue = shuffle(Object.keys(m).filter(p => E.p(p) && !E.p(p).gone)); E.g.n = 0; this.advance(E);
  },
  deal(E) {
    const m = E.night.missions = {};
    const ps = E.players().map(p => p.pid), cards = E.bank('missions', MISSIONS, ps.length);
    ps.forEach((p, i) => m[p] = { text: cards[i] });
    E.open({ scr: 'mdeal', time: 40, label: 'Missions dealt', music: 'think', timer: true, ph: { scr: 'choice', prompt: 'Read your secret mission (top right 🕵️ button any time). Don’t let anyone see!', opts: ['Got it. Mission accepted.'] } });
  },
  validate(E, s, pid, d) { const i = +d; return Number.isInteger(i) && i >= 0 && i < (s.opts ? s.opts.length : 1) ? i : null; },
  advance(E) {
    if (E.g.mode === 'deal' || !E.g.queue.length) return E.finish();
    const agent = E.g.queue.shift(); E.g.n++;
    const real = E.night.missions[agent].text;
    const decoys = E.bank('mdecoy', MISSIONS.filter(t => t !== real), 3);
    const opts = shuffle([real, ...decoys]);
    E.open({ scr: 'mshow', agent, opts, correct: opts.indexOf(real), time: 25, label: `Showdown: ${E.name(agent)}` });
  },
  phone(E, s, pid) {
    if (s.scr === 'mshow' && s.mode === 'input') {
      const answered = s.ans[pid] ? s.ans[pid].v : null;
      if (pid === s.agent) return { scr: 'choice', prompt: `Be honest: did you complete your mission? “${E.night.missions[pid].text}”`, opts: ['Yes, I did it!', 'No, I failed'], two: true, answered };
      return { scr: 'choice', prompt: `Which was ${E.name(s.agent)}’s secret mission?`, opts: s.opts, answered };
    }
    return null;
  },
  close(E, s) {
    if (s.scr === 'mdeal') { s.who.forEach(p => E.res(p, { ok: true, msg: 'Mission accepted. Good luck, agent.' }, s)); E.show({ scr: 'mlive', res: s.res, label: 'Missions are live' }); E.say('Missions are live. Trust nobody.'); return; }
    const did = s.ans[s.agent] && s.ans[s.agent].v === 0;
    const spotted = s.who.filter(p => p !== s.agent && s.ans[p] && s.ans[p].v === s.correct);
    const others = s.who.filter(p => p !== s.agent);
    for (const p of others) { if (spotted.includes(p)) { E.award(p, 300, s); E.res(p, { ok: true, msg: 'You spotted it!' }, s); E.stat(p, 'spotter'); } else E.res(p, { ok: false, msg: `It was: ${s.opts[s.correct]}` }, s); }
    const fooled = others.length - spotted.length;
    if (did) { E.award(s.agent, 600 + fooled * 150, s); E.res(s.agent, { ok: true, msg: `Mission complete! ${fooled} never suspected` }, s); E.stat(s.agent, 'agent'); }
    else E.res(s.agent, { ok: false, msg: 'Mission failed' }, s);
    E.show({ ...s, scr: 'mreveal', did, spotted, end: true, res: s.res }); E.sfx('drumroll');
    E.later(() => { E.say(did ? `${E.name(s.agent)} completed the mission!` : `${E.name(s.agent)} failed the mission.`); E.sfx(did ? 'cheer' : 'bad'); }, 1700);
  },
  over(E) {
    if (E.g.mode === 'deal') return `<div class="center"><div class="bigemoji">🕵️</div><h2>Missions are live!</h2><p class="muted big">Complete yours sneakily during the other games. Open Secret Missions again later for the Showdown.</p></div>`;
    return null;
  },
  tv(E, s) {
    if (s.scr === 'mdeal' || s.scr === 'mlive') return `<div class="center"><div class="bigemoji spin">🕵️</div><h2>${s.scr === 'mdeal' ? 'Check your phones. Secretly.' : 'Missions are live!'}</h2><p class="muted big">${s.scr === 'mdeal' ? 'Everyone has a different mission. Don’t let anyone see your screen.' : 'Complete yours without getting caught. Showdown later tonight.'}</p></div>`;
    const tiles = s.opts.map((o, i) => `<div class="tile ${s.scr === 'mreveal' ? (i === s.correct ? 'right' : 'dim') : ''}" style="--tc:${TILE[i].c};--i:${i}"><span class="shape">${TILE[i].s}</span><span class="tt">${esc(o)}</span></div>`).join('');
    return `<div class="x-hot"><div class="hotseat">${E.av(s.agent, 'xl')}<b>${esc(E.name(s.agent))}</b><span class="flame">🕵️ Agent</span></div>
      <div class="q"><h2 class="qprompt">What was ${esc(E.name(s.agent))}’s secret mission?</h2><div class="tiles n4 long">${tiles}</div>
      ${s.scr === 'mreveal' ? `<div class="stamp ${s.did ? 'ok' : 'no'}">${s.did ? 'MISSION COMPLETE' : 'MISSION FAILED'}</div><p class="fact">${s.spotted.length} spotted it</p>` : `<p class="muted">${esc(E.name(s.agent))}: confess on your phone. Everyone else: guess.</p>`}</div></div>`;
  }
};

/* ================= Defuse (co-op) ================= */
function defuseClues(code, SYMS) {
  const L = code.length, all = [];
  const cands = []; (function gen(pre) { if (pre.length === L) { cands.push(pre); return; } for (const s of SYMS) gen(pre.concat(s)); })([]);
  const pos = ['1st', '2nd', '3rd', '4th', '5th'];
  for (let i = 0; i < L; i++) {
    for (const s of SYMS) if (s !== code[i]) all.push({ t: `The ${pos[i]} symbol is NOT ${s}`, f: c => c[i] !== s });
    const o = pick(SYMS.filter(s => s !== code[i])); const pair = shuffle([code[i], o]);
    all.push({ t: `The ${pos[i]} symbol is ${pair[0]} or ${pair[1]}`, f: c => c[i] === pair[0] || c[i] === pair[1] });
  }
  for (const s of SYMS) {
    const n = code.filter(x => x === s).length;
    if (!n) all.push({ t: `There is no ${s} anywhere in the code`, f: c => !c.includes(s) });
    else all.push({ t: `${s} appears ${n === 1 ? 'exactly once' : n + ' times'}`, f: c => c.filter(x => x === s).length === n });
  }
  for (let i = 0; i < L; i++) for (let j = i + 1; j < L; j++) if (code[i] !== code[j] && code.indexOf(code[i]) === i && code.indexOf(code[j]) === j && code.lastIndexOf(code[i]) === i && code.lastIndexOf(code[j]) === j) {
    const a = code[i], b = code[j]; all.push({ t: `${a} comes somewhere before ${b}`, f: c => c.includes(a) && c.includes(b) && c.indexOf(a) < c.lastIndexOf(b) && c.indexOf(a) === c.lastIndexOf(a) && c.indexOf(b) === c.lastIndexOf(b) });
  }
  const rep = new Set(code).size === L;
  all.push({ t: rep ? 'No symbol is used twice' : 'At least one symbol is used twice', f: c => (new Set(c).size === L) === rep });
  let left = cands, used = [], pool = shuffle(all);
  while (left.length > 1 && pool.length) {
    pool.sort((x, y) => left.filter(x.f).length - left.filter(y.f).length);
    const k = Math.floor(Math.random() * Math.min(4, pool.length)); // a strong clue, not always the strongest
    const c = pool.splice(k, 1)[0]; const nl = left.filter(c.f);
    if (nl.length < left.length) { left = nl; used.push(c); }
  }
  return { clues: used.map(c => c.t), extra: pool.map(c => c.t) };
}
// Each team gets its own bomb, its own code and its own clues, split only among that team's phones.
const DEF_SETS = [
  { n: 'Christmas', s: ['🎄', '⭐', '🔔', '🎁', '❄️', '🦌', '🕯️'] },
  { n: 'Guyana', s: ['🥥', '🌶️', '🐟', '🍍', '🛶', '🦜', '🐆'] },
  { n: 'Party', s: ['🍕', '🎤', '🍹', '🎉', '🎲', '🕺', '🍰'] },
  { n: 'Jungle', s: ['🐍', '🦥', '🌺', '🌊', '🐒', '🍌', '🦋'] },
];
const DEF_TWISTS = {
  standard: { n: 'Standard bomb', d: 'Green dots show symbols in the right spot.' },
  mirror: { n: '🔁 Mirror bomb', d: 'The clues are true, but you must enter the code BACKWARDS.' },
  blackout: { n: '🌑 Blackout bomb', d: 'No green dots. Wrong codes only show a strike. Be sure before you enter!' },
  fuse: { n: '⏱️ Short fuse', d: 'Shorter code, 30 seconds less. Move fast!' },
};
GAMES.defuse = {
  title: 'Defuse', tag: 'Team bombs. Split clues.', color: '#e63946', min: 2,
  icon: ICON('<circle cx="28" cy="38" r="18"/><path d="M40 24l8-8M46 10l4 4M52 8l2-2M54 14l3 1"/>'),
  how: ['Every team gets its own bomb with a secret code. Each phone on your team shows DIFFERENT clues.', 'Nobody can solve it alone. Huddle with YOUR team and share clues quietly, not with the other teams!', 'Anyone on the team can enter the code. Wrong codes cost a strike. Three strikes or time up: BOOM. Each bomb is a new type, so read the twist on the TV.'],
  options: [{ k: 'time', label: 'Fuse', def: 120, choices: [[90, '90 s'], [120, '2 min'], [180, '3 min']] }],
  say: 'Defuse! Every team has its own bomb. Keep your clues inside your team.',
  boardEvery: 3,
  start(E) {
    E.g.n = 0; E.g.sets = shuffle(DEF_SETS.slice());
    E.g.twists = ['standard'].concat(shuffle(['mirror', 'blackout', 'fuse'])).concat(shuffle(['mirror', 'blackout', 'fuse', 'standard']));
    this.advance(E);
  },
  teams(E) {
    const all = E.players().map(p => p.pid);
    if (all.length < 4) return [{ t: -1, m: all }];
    const map = {}; all.forEach((p, i) => { const tm = E.p(p).team; map[p] = tm !== undefined && tm !== null ? tm : i % 3; });
    return [0, 1, 2].map(t => ({ t, m: all.filter(p => map[p] === t) })).filter(x => x.m.length);
  },
  advance(E) {
    const g = E.g; g.n++;
    const tw = g.twists[(g.n - 1) % g.twists.length], set = g.sets[(g.n - 1) % g.sets.length];
    const L = tw === 'fuse' ? 4 : g.n >= 2 ? 5 : 4;
    const syms = set.s.slice(0, g.n >= 3 ? 7 : 6);
    const bombs = {};
    for (const { t, m } of this.teams(E)) {
      const code = Array.from({ length: L }, () => pick(syms));
      const { clues, extra } = defuseClues(code, syms);
      const ps = shuffle(m.slice()), intel = {};
      ps.forEach(p => intel[p] = []);
      clues.forEach((c, i) => intel[ps[i % ps.length]].push(c));
      let k = 0; ps.forEach(p => { if (!intel[p].length && extra[k]) intel[p].push(extra[k++]); });
      bombs[t] = { t, m, code, intel, strikes: 0, tries: [], win: null, out: false };
    }
    const time = E.opts.time + (L - 4) * 30 - (tw === 'fuse' ? 30 : 0);
    E.open({ scr: 'bomb', bombs, L, syms, tw, set: set.n, time, label: `Bomb ${g.n} · ${DEF_TWISTS[tw].n}`, music: 'think', nextLabel: 'Time’s up', timer: false, noTally: true,
      doneCheck: st => Object.values(st.bombs).every(b => b.win || b.out) });
    E.say(`Bomb ${g.n}. ${DEF_TWISTS[tw].n.replace(/^\W+/, '')}. ${DEF_TWISTS[tw].d}`);
  },
  bombOf(s, pid) { return Object.values(s.bombs).find(b => b.m.includes(pid)); },
  phone(E, s, pid) {
    if (s.scr !== 'bomb' || s.mode !== 'input') return null;
    const b = this.bombOf(s, pid);
    if (!b) return { scr: 'wait', title: 'You joined mid-bomb', sub: 'Help your team out loud. You’re in from the next bomb.' };
    if (b.win || b.out) return { scr: 'wait', ok: !!b.win, title: b.win ? 'Your bomb is DEFUSED! 🎉' : 'BOOM 💥', sub: 'Wait for the other teams…' };
    const tw = DEF_TWISTS[s.tw], T = teamInfo(E.st, b.t);
    return { scr: 'keypad', clues: b.intel[pid] && b.intel[pid].length ? b.intel[pid] : ['You have no clue! Listen to your team and punch in the code.'], syms: s.syms, L: s.L, n: b.tries.length, strikes: b.strikes, answered: null,
      twist: (T ? `${T.e} ${T.n} bomb · ` : '') + tw.n + ': ' + tw.d, last: s.tw === 'blackout' || !b.tries.length ? '' : b.tries[b.tries.length - 1].c.join('') + ' ' + '🟢'.repeat(b.tries[b.tries.length - 1].exact) };
  },
  accept(E, s, pid, d) {
    if (s.scr !== 'bomb' || s.mode !== 'input') return false;
    const b = this.bombOf(s, pid); if (!b || b.win || b.out) return false;
    let c = Array.isArray(d && d.code) ? d.code.map(String) : null;
    if (!c || c.length !== s.L || c.some(x => !s.syms.includes(x))) return false;
    const cmp = s.tw === 'mirror' ? c.slice().reverse() : c;
    const exact = cmp.filter((x, i) => x === b.code[i]).length;
    b.tries.push({ pid, c, exact });
    if (exact === s.L) { b.win = pid; b.at = Date.now(); E.sfx('ding'); E.confetti(80); E.say(`${this.tname(E, b)} defused their bomb!`); }
    else { b.strikes++; E.sfx('buzz'); E.stat(pid, 'wrongcode'); if (b.strikes >= 3) { b.out = true; E.sfx('boom'); E.say(`${this.tname(E, b)}… boom.`); } }
    if (b.win || b.out) s.ans['_' + b.t] = { v: 1, t: 0 }; // lets the round end as soon as every bomb is settled
    E.changed(); return true;
  },
  tname(E, b) { const T = teamInfo(E.st, b.t); return T ? T.n : 'The team'; },
  close(E, s) {
    for (const b of Object.values(s.bombs)) {
      if (b.win) {
        const k = clamp(1 - (b.at - s.start) / s.total, 0, 1);
        for (const p of b.m) { E.award(p, 400 + Math.round(600 * k) - b.strikes * 50, s); E.res(p, { ok: true, msg: 'Your bomb is defused! Team win' }, s); }
        E.award(b.win, 300, s); E.res(b.win, { msg: 'You entered the code! +300 hero bonus' }, s); E.stat(b.win, 'hero');
      } else b.m.forEach(p => E.res(p, { ok: false, msg: 'BOOM. Your team’s bomb went off.' }, s));
    }
    const wins = Object.values(s.bombs).filter(b => b.win).length;
    if (!wins) { E.sfx('boom'); E.say(pick(['Boom. Well, that happened.', 'Kaboom! Better luck next bomb.'])); } else E.confetti(160);
    E.show({ ...s, scr: 'bombEnd', end: true, res: s.res, ph: null, nextLabel: 'Next bomb' });
    E.auto(10000);
  },
  tv(E, s) {
    const tw = DEF_TWISTS[s.tw], end = s.scr === 'bombEnd';
    const panel = b => {
      const T = teamInfo(E.st, b.t) || { n: 'Everyone', c: '#e63946', e: '💣' };
      const slots = b.code.map(c => `<span class="slot">${end || b.win || b.out ? c : '?'}</span>`).join('');
      const tries = b.tries.slice(-3).reverse().map(t => `<div class="try">${E.av(t.pid, 'xs')}<span class="tc">${t.c.join('')}</span><span class="ex">${s.tw === 'blackout' ? (t.exact === s.L ? '✅' : '✕') : '🟢'.repeat(t.exact) + '⚫'.repeat(s.L - t.exact)}</span></div>`).join('');
      const state = b.win ? 'won' : b.out ? 'boom' : end ? 'boom' : '';
      return `<div class="dpanel ${state}" style="--tc:${T.c}"><h3>${T.e} ${esc(T.n)}</h3><div class="bombface sm"><div class="slots">${slots}</div>
        <div class="strikes">${[0, 1, 2].map(i => `<span class="${i < b.strikes ? 'on' : ''}">✕</span>`).join('')}</div>${b.win ? '<b class="dres ok">DEFUSED</b>' : b.out || end ? '<b class="dres">BOOM</b>' : ''}</div>
        <div class="tries sm">${tries || '<p class="muted">Share clues with your team only.</p>'}</div></div>`;
    };
    return `<div class="x-defuse"><div class="dtop"><span class="dtw">${esc(tw.n)}</span><span class="muted">${esc(tw.d)}</span>${end ? '' : '<b class="lcd" id="bombclock"></b>'}</div>
      <div class="dpanels n${Object.keys(s.bombs).length}">${Object.values(s.bombs).map(panel).join('')}</div></div>`;
  },
  tvKey: s => '|' + Object.values(s.bombs || {}).map(b => b.tries.length + (b.win ? 'w' : '') + (b.out ? 'o' : '')).join(','),
  after(E, s) { if (s.scr === 'bomb') { clearInterval(GAMES.defuse._t); GAMES.defuse._t = setInterval(() => { const el = document.getElementById('bombclock'); if (!el || E.step !== s) return clearInterval(GAMES.defuse._t); const l = Math.max(0, E.left()); el.textContent = `${Math.floor(l / 60000)}:${String(Math.floor(l / 1000) % 60).padStart(2, '0')}`; el.classList.toggle('hot', l < 15000); }, 250); } }
};

/* ================= Photo Op ================= */
const PHOTO_PROMPTS = ['Your best Grinch face', 'Recreate the Home Alone scream', 'The most festive thing within arm’s reach', 'Your “I just saw the bill” face',
  'A selfie with the person next to you, both doing your worst duck face', 'Make your pizza look as dramatic as possible', 'Your face when someone gives you socks… again',
  'Pose like a cheesy family Christmas card', 'The most chaotic thing on the table right now', 'Your “Santa just caught you” face', 'Recreate a famous movie poster with whatever’s nearby',
  'Your best “new year, new me” face', 'Hide in plain sight: make yourself hard to spot', 'Your most dramatic “I can’t believe it’s Christmas” pose',
  'Your best impression of the person on your left (show them!)', 'Your villain origin story face', 'Your face at 3 a.m. Christmas morning, age 7', 'A photo that would confuse your future self'];
GAMES.photo = {
  title: 'Photo Op', tag: 'Camera challenges on the TV.', color: '#00bbf9', min: 2,
  icon: ICON('<rect x="8" y="18" width="48" height="34" rx="6"/><circle cx="32" cy="35" r="10"/><path d="M22 18l4-6h12l4 6"/>'),
  how: ['A prompt appears, like “your best Grinch face”.', 'Snap a photo on your phone. Every photo goes up on the TV, nameless.', 'Vote for your favourite. Points for every vote your photo gets.'],
  options: [{ k: 'time', label: 'Snap time', def: 60, choices: [[45, '45 s'], [60, '60 s'], [90, '90 s']] }],
  say: 'Photo Op! Get your cameras ready.',
  boardEvery: 3,
  start(E) { E.g.n = 0; E.g.imgs = {}; this.advance(E); },
  advance(E) {
    const g = E.g; g.n++; g.imgs = {};
    const prompt = E.bank('photo', PHOTO_PROMPTS, 1)[0];
    E.open({ scr: 'snap', prompt, time: E.opts.time, label: `Round ${g.n}`, music: 'think', ph: { scr: 'camera', prompt } });
  },
  accept(E, s, pid, d) {
    if (s.scr === 'snap') {
      if (!s.who.includes(pid) || s.ans[pid]) return false;
      const img = String(d && d.img || '');
      if (!/^data:image\/(jpeg|png|webp);base64,/.test(img) || img.length > 700000) return { err: 'That photo didn’t work. Try again.' };
      E.g.imgs[pid] = img; s.ans[pid] = { v: true, t: Date.now() - s.start }; return true;
    }
    if (s.scr === 'pvote') {
      if (s.ans[pid]) return false; const v = s.order[(+d) - 1];
      if (!v || v === pid) return false;
      s.ans[pid] = { v, t: Date.now() - s.start }; return true;
    }
    return false;
  },
  close(E, s) {
    if (s.scr === 'snap') {
      const order = shuffle(Object.keys(E.g.imgs));
      s.who.forEach(p => { if (!E.g.imgs[p]) E.res(p, { ok: false, msg: 'No photo this round' }, s); });
      if (order.length < 2) { E.show({ scr: 'pnone', prompt: s.prompt, label: 'Not enough photos', end: true }); return; }
      E.open({ scr: 'pvote', prompt: s.prompt, order, time: 30, label: 'Vote!', who: E.players().map(p => p.pid), music: 'think' });
      return;
    }
    const tally = {}; Object.values(s.ans).forEach(a => tally[a.v] = (tally[a.v] || 0) + 1);
    const top = Math.max(0, ...Object.values(tally)), winners = s.order.filter(p => tally[p] === top && top > 0);
    for (const p of s.order) { const n = tally[p] || 0; E.award(p, n * 250 + (winners.includes(p) ? 300 : 0), s); E.res(p, { ok: n > 0, msg: `${n} vote${n === 1 ? '' : 's'} for your photo${winners.includes(p) ? '. WINNER!' : ''}` }, s); E.stat(p, 'photovotes', n); }
    for (const [p, a] of Object.entries(s.ans)) if (winners.includes(a.v) && !winners.includes(p)) { E.award(p, 100, s); }
    E.show({ ...s, scr: 'preveal', tally, winners, end: true, res: s.res }); E.sfx('drumroll');
    E.later(() => { if (winners.length) { E.say(`And the winner is… ${winners.map(E.name).join(' and ')}!`); E.sfx('cheer'); E.confetti(160); } }, 1800);
  },
  phone(E, s, pid) {
    if (s.scr === 'snap' && s.mode === 'input') return { scr: 'camera', prompt: s.prompt, answered: s.ans[pid] ? 1 : null };
    if (s.scr === 'pvote' && s.mode === 'input') return { scr: 'vote', prompt: `Vote for the best photo (look at the TV numbers): “${s.prompt}”`, opts: s.order.map((p, i) => ({ id: i + 1, text: `Photo ${i + 1}`, pid: p })).filter(o => o.pid !== pid).map(o => ({ id: o.id, text: o.text })), answered: s.ans[pid] ? s.order.indexOf(s.ans[pid].v) + 1 : null };
    return null;
  },
  validate(E, s, pid, d) { return null; },
  tv(E, s) {
    if (s.scr === 'snap') {
      const n = Object.keys(E.g.imgs).length;
      return `<div class="center x-snap"><div class="bigemoji">📸</div><h2 class="qprompt">${esc(s.prompt)}</h2><p class="muted big">Snap it on your phone. <b id="snapn">${n}</b> photos in…</p></div>`;
    }
    if (s.scr === 'pnone') return `<div class="center"><h2>Not enough photos this round</h2><p class="muted big">At least two people need to snap one.</p></div>`;
    const imgs = E.g.imgs;
    const cells = s.order.map((p, i) => `<figure class="ph ${s.scr === 'preveal' && s.winners.includes(p) ? 'win' : ''}" style="--i:${i}"><img src="${imgs[p]}" alt=""><figcaption><b>${i + 1}</b>${s.scr === 'preveal' ? ` ${esc(E.name(p))} · ${s.tally[p] || 0} ♥` : ''}</figcaption></figure>`).join('');
    const n = s.order.length, cols = n <= 2 ? n : n <= 4 ? 2 : n <= 6 ? 3 : 4, rows = Math.ceil(n / cols);
    return `<div class="x-photos" style="--cols:${cols};--rows:${rows}"><h2 class="qprompt small">${esc(s.prompt)}</h2><div class="pgrid">${cells}</div></div>`;
  },
  tvLive(E, s) { const el = document.getElementById('snapn'); if (el) el.textContent = Object.keys(E.g.imgs).length; }
};

/* ================= Sleigh Race (shake your phone) ================= */
const RACE_D = 5000;
GAMES.sleigh = {
  title: 'Sleigh Race', tag: 'Shake your phone to race.', color: '#06d6a0',
  icon: ICON('<path d="M8 40h40c6 0 8-4 8-8M12 40l-4 8h44"/><path d="M14 40V26h18l6 14"/><path d="M44 18l4 4 4-4"/>'),
  how: ['Everyone’s sleigh lines up on the TV.', 'When it says GO, shake your phone like crazy. Hold it tight!', 'First across the finish line wins. No motion sensor? Tap the button super fast.'],
  options: [{ k: 'len', label: 'Track', def: 1, choices: [[0.7, 'Sprint'], [1, 'Classic'], [1.5, 'Marathon']] }],
  say: 'Sleigh Race! Grip your phones. Tight!',
  boardEvery: 3,
  start(E) { E.g.n = 0; this.advance(E); },
  advance(E) {
    E.g.n++;
    const s = { scr: 'race', time: 45, label: `Race ${E.g.n}`, music: false, timer: false, pos: {}, fin: [], goAt: Date.now() + 4500, dist: RACE_D * E.opts.len, nextLabel: 'Stop race' };
    E.open(s); E.sfx('whoosh');
    [3, 2, 1].forEach((n, i) => E.later(() => { E.sfx('tick'); E.say(String(n)); }, 1200 + i * 1100));
    E.later(() => { E.sfx('fanfare'); E.say('Go!'); E.changed(); }, 4500);
  },
  phone(E, s, pid) {
    if (s.scr === 'race' && s.mode === 'input') return { scr: 'motion', mode: 'shake', n: Date.now() >= s.goAt ? 1 : 0, title: s.fin.includes(pid) ? `Finished #${s.fin.indexOf(pid) + 1}!` : '', answered: null };
    return null;
  },
  accept() { return false; },
  live(E, s, pid, d) {
    if (s.scr !== 'race' || !s.who.includes(pid) || s.fin.includes(pid)) return;
    if (Date.now() < s.goAt) return;
    const n = clamp(+(d && d.n) || 0, 0, 40);
    s.pos[pid] = (s.pos[pid] || 0) + n;
    if (s.pos[pid] >= s.dist) { s.fin.push(pid); s.ans[pid] = { v: s.fin.length, t: Date.now() - s.goAt }; E.sfx(s.fin.length === 1 ? 'ding' : 'good'); if (s.fin.length === 1) E.say(`${E.name(pid)} wins!`); E.changed(); if (s.fin.length === s.who.length || s.fin.length >= 3 && Date.now() - s.goAt > 25000) E.later(() => E.st.step === s && s.mode === 'input' && (s.deadline = Date.now()), 1500); }
    E.live();
  },
  close(E, s) {
    const rest = s.who.filter(p => !s.fin.includes(p)).sort((a, b) => (s.pos[b] || 0) - (s.pos[a] || 0));
    const order = s.fin.concat(rest), pts = [1000, 800, 650, 520, 420, 340, 280, 230, 190, 160, 140, 120];
    order.forEach((p, i) => { const got = s.fin.includes(p) ? pts[i] || 100 : Math.round((pts[i] || 100) * .5 * ((s.pos[p] || 0) / s.dist)); E.award(p, got, s); E.res(p, { ok: i < 3, msg: s.fin.includes(p) ? `You finished #${i + 1}` : `Didn’t finish. ${Math.round((s.pos[p] || 0) / s.dist * 100)}% of the way` }, s); });
    if (order[0]) E.stat(order[0], 'racewin');
    E.show({ ...s, scr: 'raceEnd', order, end: true, res: s.res, nextLabel: null }); E.confetti(140);
  },
  tv(E, s) {
    const lanes = s.who.map((p, i) => { const k = Math.min(1, (s.pos[p] || 0) / s.dist); const f = s.fin.indexOf(p); return `<div class="lane" data-p="${esc(p)}" style="--c:${E.p(p).col}"><span class="lname">${esc(E.name(p))}</span><div class="track"><div class="sled" style="--k:${k}">${f >= 0 ? `<em>#${f + 1}</em>` : ''}<span>🛷</span>${E.av(p, 'sm')}</div></div></div>`; }).join('');
    const pre = s.scr === 'race' && Date.now() < s.goAt;
    return `<div class="x-race ${pre ? 'pre' : ''}"><div class="lanes n${s.who.length}">${lanes}</div>${pre ? '<div class="countdown">Get ready…</div>' : ''}${s.scr === 'raceEnd' ? `<div class="raceWin">${E.av(s.order[0], 'xl')}<b>${esc(E.name(s.order[0]))} wins!</b></div>` : ''}</div>`;
  },
  tvLive(E, s) {
    if (s.scr !== 'race') return;
    for (const el of document.querySelectorAll('.lane')) { const p = el.dataset.p, sl = el.querySelector('.sled'); if (sl) sl.style.setProperty('--k', Math.min(1, (s.pos[p] || 0) / s.dist)); }
    const cd = document.querySelector('.countdown'); if (cd && Date.now() >= s.goAt) { cd.textContent = 'GO!'; cd.classList.add('go'); setTimeout(() => cd.remove(), 900); document.querySelector('.x-race') && document.querySelector('.x-race').classList.remove('pre'); }
  },
  after(E, s) { if (s.scr === 'race') { clearInterval(GAMES.sleigh._t); GAMES.sleigh._t = setInterval(() => { if (E.step !== s || s.mode !== 'input') return clearInterval(GAMES.sleigh._t); GAMES.sleigh.tvLive(E, s); }, 200); } }
};

/* ================= Poker Face (hold still) ================= */
GAMES.poker = {
  title: 'Poker Face', tag: 'Hold still. Don’t laugh.', color: '#f15bb5',
  icon: ICON('<circle cx="32" cy="32" r="22"/><path d="M22 26h6M36 26h6M22 42h20"/>'),
  how: ['Hold your phone flat in your hand. When it says GO, don’t move it.', 'For 30 seconds the TV throws terrible jokes, dares and very Guyanese questions at you.', 'Your phone feels every flinch and giggle. Stillest player wins.'],
  options: [{ k: 'len', label: 'Round length', def: 30, choices: [[20, '20 s'], [30, '30 s'], [45, '45 s']] }],
  say: 'Poker Face. Whatever happens, keep it together.',
  boardEvery: 3,
  start(E) { E.g.n = 0; this.advance(E); },
  advance(E) {
    E.g.n++;
    const ps = E.players().map(p => p.pid);
    const who = t => t.replace(/\{n\}/g, E.name(pick(ps)));
    const lines = shuffle(E.bank('poker', POKER, 1).concat(E.bank('pokergy', POKER_GY, 2).map(who), E.bank('pokerroom', POKER_ROOM, 1).map(who)));
    const goAt = Date.now() + 6000, len = E.opts.len * 1000;
    const s = { scr: 'still', time: (6000 + len) / 1000 + 1, label: `Round ${E.g.n}`, music: false, timer: false, jit: {}, flinch: {}, nom: [], goAt, endAt: goAt + len, lines, line: -1, nextLabel: 'Stop round' };
    E.open(s);
    E.later(() => E.say('Phones flat in your hand. Get still.'), 600);
    E.later(() => { E.sfx('stamp'); E.say('Go. Nobody move.'); E.changed(); }, 6000);
    const gap = len / (lines.length + 1);
    lines.forEach((t, i) => E.later(() => { s.line = i; E.say(t); E.live(); }, 6000 + gap * (i + .6)));
    E.later(() => { s.deadline = Date.now(); }, 6000 + len);
  },
  phone(E, s, pid) { if (s.scr === 'still' && s.mode === 'input') return { scr: 'motion', mode: 'still', n: Date.now() >= s.goAt ? 1 : 0, answered: null }; return null; },
  accept() { return false; },
  live(E, s, pid, d) {
    if (s.scr !== 'still' || !s.who.includes(pid)) return;
    if (d && d.k === 'nomotion') { if (!s.nom.includes(pid)) s.nom.push(pid); return; }
    const t = Date.now(); if (t < s.goAt || t > s.endAt) return;
    const n = clamp(+(d && d.n) || 0, 0, 50);
    s.jit[pid] = (s.jit[pid] || 0) + n;
    s.prev = s.prev || {}; if (n > 4 && !(s.prev[pid] > 4)) { s.flinch[pid] = (s.flinch[pid] || 0) + 1; } s.prev[pid] = n;
    E.live();
  },
  close(E, s) {
    const players = s.who.filter(p => !s.nom.includes(p) && s.jit[p] !== undefined);
    const order = players.sort((a, b) => s.jit[a] - s.jit[b]), pts = [1000, 750, 600, 480, 380, 300, 240, 200, 160, 130, 110, 100];
    order.forEach((p, i) => { E.award(p, pts[i] || 100, s); E.res(p, { ok: i < 3, msg: i === 0 ? 'Stone cold. Stillest in the room!' : `#${i + 1} stillest · ${s.flinch[p] || 0} flinch${s.flinch[p] === 1 ? '' : 'es'}` }, s); E.stat(p, 'wobble', s.jit[p]); });
    s.who.filter(p => !order.includes(p)).forEach(p => E.res(p, { ok: false, msg: s.nom.includes(p) ? 'Your phone has no motion sensor, so you sat this one out' : 'No movement data from your phone' }, s));
    if (order[0]) E.stat(order[0], 'pokerwin');
    E.show({ ...s, scr: 'stillEnd', order, end: true, res: s.res, nextLabel: null });
    if (order[0]) E.later(() => E.say(`${E.name(order[0])} has the best poker face in the room. ${order.length > 1 ? E.name(order[order.length - 1]) + ', you did not.' : ''}`), 800);
  },
  tv(E, s) {
    const max = Math.max(20, ...Object.values(s.jit));
    const meters = s.who.map(p => `<div class="pmeter ${s.nom.includes(p) ? 'off' : ''}" data-p="${esc(p)}" style="--c:${E.p(p).col}">${E.av(p, 'sm')}<span class="nm">${esc(E.name(p))}</span><span class="bar"><i style="width:${Math.min(100, (s.jit[p] || 0) / max * 100)}%"></i></span><b class="fl">${s.flinch[p] ? '😬'.repeat(Math.min(5, s.flinch[p])) : ''}</b></div>`).join('');
    if (s.scr === 'stillEnd') return `<div class="x-poker end"><div class="raceWin">${s.order[0] ? E.av(s.order[0], 'xl') + `<b>${esc(E.name(s.order[0]))}: best poker face</b>` : '<b>No motion data</b>'}</div><div class="pmeters">${s.order.map((p, i) => `<div class="pmeter" style="--c:${E.p(p).col}"><span class="rk">${i + 1}</span>${E.av(p, 'sm')}<span class="nm">${esc(E.name(p))}</span><b>${s.flinch[p] || 0} flinch${s.flinch[p] === 1 ? '' : 'es'}</b></div>`).join('')}</div></div>`;
    const pre = Date.now() < s.goAt;
    return `<div class="x-poker"><div class="joke" id="joke">${pre ? 'Phones flat in your hand. Get still…' : s.line >= 0 ? esc(s.lines[s.line]) : 'Nobody move…'}</div><div class="pmeters">${meters}</div></div>`;
  },
  tvLive(E, s) {
    if (s.scr !== 'still') return;
    const j = document.getElementById('joke'); if (j) { const t = Date.now() < s.goAt ? 'Phones flat in your hand. Get still…' : s.line >= 0 ? s.lines[s.line] : 'Nobody move…'; if (j.textContent !== t) { j.textContent = t; j.classList.remove('pop'); void j.offsetWidth; j.classList.add('pop'); } }
    const max = Math.max(20, ...Object.values(s.jit));
    for (const el of document.querySelectorAll('.pmeter[data-p]')) { const p = el.dataset.p; const i = el.querySelector('i'); if (i) i.style.width = Math.min(100, (s.jit[p] || 0) / max * 100) + '%'; el.querySelector('.fl').textContent = s.flinch[p] ? '😬'.repeat(Math.min(5, s.flinch[p])) : ''; el.classList.toggle('off', s.nom.includes(p)); }
  }
};

/* ================= The Long Game (predictions) ================= */
GAMES.longgame = {
  title: 'The Long Game', tag: 'Predict tonight. Paid at the end.', color: '#fee440',
  icon: ICON('<circle cx="32" cy="34" r="20"/><path d="M32 22v12l8 6M24 6h16"/>'),
  how: ['Play this first! Make three secret predictions about tonight.', 'Who wins the night? Who comes last? Who wins the most games?', 'Predictions are sealed until the Awards Ceremony, where right guesses pay out big.'],
  options: [],
  say: 'The Long Game. Make your predictions. We will see who called it.',
  boardEvery: 99,
  start(E) { E.night.pred = E.night.pred || {}; E.g.i = 0; this.advance(E); },
  advance(E) {
    if (E.g.i >= LONGQ.length) return E.finish();
    const q = LONGQ[E.g.i++];
    E.open({ scr: 'pred', q, cands: E.players().map(p => p.pid), time: 25, label: `Prediction ${E.g.i} of ${LONGQ.length}` });
  },
  validate(E, s, pid, d) { return s.cands.includes(String(d)) ? String(d) : null; },
  phone(E, s, pid) { if (s.scr === 'pred' && s.mode === 'input') return { scr: 'pick', prompt: s.q.q + ' (you can pick yourself)', people: peopleOf(E, s.cands, null), answered: s.ans[pid] ? s.ans[pid].v : null }; return null; },
  close(E, s) {
    for (const [p, a] of Object.entries(s.ans)) { const r = E.night.pred[p] = E.night.pred[p] || {}; r[s.q.k] = a.v; E.res(p, { ok: true, msg: 'Sealed until the finale 🔒' }, s); }
    E.show({ ...s, scr: 'predSealed', n: Object.keys(s.ans).length, end: true, res: s.res }); E.sfx('stamp');
  },
  over() { return `<div class="center"><div class="bigemoji">🔒</div><h2>Predictions sealed</h2><p class="muted big">They pay out at the Awards Ceremony. Play it last!</p></div>`; },
  tv(E, s) {
    if (s.scr === 'pred') return `<div class="center"><div class="bigemoji">🔮</div><h2>${esc(s.q.q)}</h2><p class="muted big">Secretly predict on your phone. Worth ${fmt(s.q.pts)} at the finale.</p></div>`;
    return `<div class="center"><div class="bigemoji stamp-in">🔒</div><h2>${s.n} predictions sealed</h2><p class="muted big">${esc(s.q.q)}</p></div>`;
  }
};

/* ================= Awards Ceremony (finale) ================= */
const AWARDS = [
  { k: 'fooled', t: 'Most Gullible', d: 'Got fooled by the most mind-blowing facts', e: '🤡' },
  { k: 'allin', t: 'High Roller', d: 'Went all in more than anyone', e: '🎰' },
  { k: 'allinlost', t: 'Should Have Folded', d: 'Lost the most all-in bets', e: '💸' },
  { k: 'mindreader', t: 'Mind Reader', d: 'Read the Hot Seat best', e: '🔮' },
  { k: 'known', t: 'Open Book', d: 'Everyone knew their answers', e: '📖' },
  { k: 'roomright', t: 'Knows Everybody', d: 'Aced The Room Knows', e: '🧠' },
  { k: 'agent', t: 'Secret Agent', d: 'Pulled off their mission', e: '🕵️' },
  { k: 'spotter', t: 'Lie Detector', d: 'Spotted the most secret missions', e: '🔎' },
  { k: 'hero', t: 'Bomb Squad', d: 'Entered the winning code', e: '💣' },
  { k: 'wrongcode', t: 'Chaos Agent', d: 'Entered the most wrong codes', e: '🧨' },
  { k: 'photovotes', t: 'Camera Ready', d: 'Most photo votes of the night', e: '📸' },
  { k: 'racewin', t: 'Speed Demon', d: 'Won the most sleigh races', e: '🛷' },
  { k: 'pokerwin', t: 'Cool Like Christmas Breeze', d: 'Best poker face of the night', e: '🌬️' },
  { k: 'tunes', t: 'Human Shazam', d: 'Named the most tunes', e: '🎧' },
  { k: 'wrongtune', t: 'Tone Deaf', d: 'Buzzed in wrong the most', e: '🙉' },
  { k: 'taboo', t: 'Word Wizard', d: 'Described the most Taboo words', e: '🗣️' },
  { k: 'fouls', t: 'Loose Lips', d: 'Said the most banned words', e: '🤐' },
  { k: 'wobble', t: 'Absolute Jelly', d: 'Shook the most during Poker Face', e: '🍮' },
];
GAMES.awards = {
  title: 'Awards Ceremony', tag: 'The grand finale. Play last.', color: '#ffd166',
  icon: ICON('<path d="M20 8h24v14a12 12 0 0 1-24 0z"/><path d="M20 12h-8a8 8 0 0 0 8 10M44 12h8a8 8 0 0 1-8 10M32 34v10M22 56h20M26 44h12v12H26z"/>'),
  how: ['The night’s real data, turned into awards.', 'The Long Game predictions pay out.', 'Then the overall champion of the night is crowned.'],
  options: [],
  say: 'Ladies and gentlemen, welcome to the Jingle Jam Awards!',
  boardEvery: 99,
  start(E) {
    const st = E.night.stats || {}, steps = [{ scr: 'aintro' }];
    const pred = E.night.pred || {};
    if (Object.keys(pred).length) steps.push({ scr: 'apred' });
    for (const a of shuffle(AWARDS.slice())) {
      const vals = Object.entries(st).filter(([p, o]) => E.p(p) && o[a.k] > 0).map(([p, o]) => [p, o[a.k]]);
      if (!vals.length) continue;
      const top = Math.max(...vals.map(v => v[1])); const w = vals.filter(v => v[1] === top).map(v => v[0]);
      steps.push({ scr: 'award', a, w, n: top });
      if (steps.length > 9) break;
    }
    steps.push({ scr: 'achamp' });
    if (teamsOf(E.st).sorted) steps.push({ scr: 'ateam' });
    E.g.steps = steps; E.g.i = 0; this.advance(E);
  },
  advance(E) {
    const st = E.g.steps[E.g.i++]; if (!st) return E.finish();
    if (st.scr === 'apred') {
      const ranked = E.all().sort((a, b) => b.score - a.score), hist = E.st.history || [];
      const wins = {}; hist.forEach(h => wins[h.pid] = (wins[h.pid] || 0) + 1);
      const topW = Math.max(0, ...Object.values(wins));
      const truth = { win: [ranked[0] && ranked[0].pid], last: [ranked[ranked.length - 1] && ranked[ranked.length - 1].pid], most: Object.keys(wins).filter(p => wins[p] === topW && topW > 0) };
      const res = {};
      for (const [p, r] of Object.entries(E.night.pred)) for (const q of LONGQ) if (r[q.k] && truth[q.k].includes(r[q.k])) { res[p] = res[p] || []; res[p].push(q); }
      st.truth = truth; st.hits = res;
      E.show({ ...st, label: 'The Long Game pays out', end: false });
      for (const [p, qs] of Object.entries(res)) { const pts = qs.reduce((a, q) => a + q.pts, 0); E.award(p, pts); E.res(p, { ok: true, msg: `Your predictions paid ${fmt(pts)}!` }); }
      E.sfx('drumroll'); E.say('The Long Game. Who called it?'); return;
    }
    if (st.scr === 'award') { E.show({ ...st, label: 'And the award goes to…' }); st.w.forEach(p => { E.award(p, 150); E.res(p, { ok: true, msg: `You won ${st.a.t}! ${st.a.e}` }); }); E.sfx('drumroll'); E.later(() => { E.say(`${st.a.t}: ${st.w.map(E.name).join(' and ')}!`); E.sfx('cheer'); }, 1800); return; }
    if (st.scr === 'achamp') { const top = E.all().sort((a, b) => b.score - a.score); E.show({ ...st, top: top.slice(0, 3).map(p => p.pid), rest: top.slice(3).map(p => p.pid), label: 'Champion of the night' }); E.sfx('fanfare'); E.confetti(300); E.later(() => E.confetti(200, [.5, .7]), 1500); if (top[0]) E.later(() => E.say(`Your Jingle Jam champion of the night: ${E.name(top[0].pid)}!`), 1200); return; }
    if (st.scr === 'ateam') { const tot = teamTotals(E.st), w = tot.indexOf(Math.max(...tot)), T = teamInfo(E.st, w); E.show({ ...st, label: 'Team of the night' }); E.sfx('drumroll'); E.later(() => { E.sfx('fanfare'); E.confetti(300); VOICE.hat(`The winning team of the night is... ${T.n}!`); }, 1500); return; }
    E.show({ ...st, label: 'Welcome' });
  },
  close() {},
  over(E) { return `<div class="center"><div class="bigemoji">🏆</div><h2>That’s a wrap!</h2><p class="muted big">Thanks for playing Jingle Jam Live.</p></div>`; },
  tv(E, s) {
    if (s.scr === 'aintro') return `<div class="center x-awards"><div class="bigemoji spin">🏆</div><h2>The Jingle Jam Awards</h2><p class="muted big">Tonight’s real data. No mercy.</p></div>`;
    if (s.scr === 'apred') return `<div class="x-pred"><h2>The Long Game: who called it?</h2>${LONGQ.map(q => `<div class="prow2"><span class="pq2">${esc(q.q)}</span><span class="pa">${(s.truth[q.k] || []).filter(Boolean).map(p => E.chip(p)).join(' ') || '—'}</span><span class="ph2">${Object.entries(s.hits).filter(([p, qs]) => qs.includes(q)).map(([p]) => E.av(p, 'sm')).join('') || '<span class="muted">nobody</span>'}</span></div>`).join('')}</div>`;
    if (s.scr === 'ateam') { const tot = teamTotals(E.st), w = tot.indexOf(Math.max(...tot)), T = teamInfo(E.st, w); return `<div class="center x-hat"><p class="muted big">And the winning team of the night is…</p><div class="hteam" style="--tc:${T.c}">${T.e} ${esc(T.n)}</div><p class="big">${fmt(tot[w])} points</p>${GAMES.hat.cols(E)}</div>`; }
    if (s.scr === 'award') return `<div class="center x-award"><div class="bigemoji">${s.a.e}</div><h2 class="atitle">${esc(s.a.t)}</h2><p class="muted big">${esc(s.a.d)}</p><div class="awin">${s.w.map(p => `<div class="cw">${E.av(p, 'xl')}<b>${esc(E.name(p))}</b></div>`).join('')}</div></div>`;
    if (s.scr === 'achamp') { const ord = [1, 0, 2].filter(i => s.top[i]); return `<div class="over"><h1>Champion of the night</h1><div class="podium">${ord.map(i => { const p = E.p(s.top[i]); return `<div class="pod p${i + 1}" style="--c:${p.col}"><div class="pav">${esc(p.av)}</div><div class="pname">${esc(p.name)}</div><div class="pscore">${fmt(p.score)}</div><div class="step"><span>${i + 1}</span></div></div>`; }).join('')}</div>${s.rest.length ? `<div class="rest">${s.rest.map((p, i) => `<span>${i + 4}. ${esc(E.name(p))} <b>${fmt(E.p(p).score)}</b></span>`).join('')}</div>` : ''}</div>`; }
    return '';
  }
};

/* ================= Name That Tune (host plays the music; everyone answers on a timer, so phone speed doesn't matter) ================= */
// The laptop plays each song itself through a hidden YouTube player (audio only: the video sits off-screen),
// so nothing about the song shows on the TV. If a video refuses to play, the backups are tried, then the song is skipped.
const SPOT = {
  yt: null, ready: false, loading: false, ids: [], k: 0, want: false, ok: false, err: '', onFail: null, failT: 0, watchT: 0,
  status: '', onStatus: null, testing: false,
  say(st) { if (st === this.status) return; this.status = st; try { this.onStatus && this.onStatus(st); } catch {} },
  init() {
    if (this.loading || this.yt) return; this.loading = true;
    let h = $('#spotHost'); if (!h) { h = document.createElement('div'); h.id = 'spotHost'; h.setAttribute('aria-hidden', 'true'); document.body.append(h); }
    const el = document.createElement('div'); el.id = 'ytp'; h.append(el);
    const make = () => {
      this.yt = new YT.Player('ytp', { width: 240, height: 240, host: 'https://www.youtube-nocookie.com',
        playerVars: { autoplay: 0, controls: 0, disablekb: 1, fs: 0, rel: 0, iv_load_policy: 3, modestbranding: 1, playsinline: 1, origin: location.origin },
        events: {
          onReady: () => { this.ready = true; try { this.yt.setVolume(100); this.yt.unMute(); } catch {} if (this.want) this.load(); },
          onStateChange: e => { if (e.data === 1) { this.ok = true; this.unblock(); clearTimeout(this.failT); try { if (this.yt.isMuted()) this.yt.unMute(); this.yt.setVolume(100); } catch {} this.say('playing'); } },
          onError: e => { this.say('broken video (' + (e && e.data) + '), trying backup'); this.next(); }
        } });
    };
    if (window.YT && YT.Player) return make();
    const prev = window.onYouTubeIframeAPIReady; window.onYouTubeIframeAPIReady = () => { prev && prev(); make(); };
    const sc = document.createElement('script'); sc.src = 'https://www.youtube.com/iframe_api'; sc.async = true;
    sc.onerror = () => { this.err = 'YouTube did not load. Check the laptop’s internet.'; this.loading = false; this.say('YouTube did not load (no internet on the laptop?)'); };
    document.head.append(sc);
  },
  // Browsers refuse to start sound until someone has clicked the page. Then: one big button on the TV.
  block() {
    if ($('#tuneGate')) return;
    const b = document.createElement('button'); b.id = 'tuneGate'; b.textContent = '🔊 Click here to start the music';
    b.onclick = () => { try { AU.unlock && AU.unlock(); this.yt.unMute(); this.yt.setVolume(100); this.yt.playVideo(); } catch {} b.remove(); };
    document.body.append(b); this.say('blocked: click the laptop screen once');
  },
  unblock() { const g = $('#tuneGate'); if (g) g.remove(); },
  state() { try { return this.yt.getPlayerState(); } catch { return -9; } },
  load() {
    const id = this.ids[this.k]; if (!id) return this.fail();
    this.ok = false; this.say('loading');
    try { this.yt.loadVideoById({ videoId: id, startSeconds: 0 }); this.yt.setVolume(100); this.yt.unMute(); } catch { return this.next(); }
    clearTimeout(this.failT); clearInterval(this.watchT);
    const t0 = Date.now(), active = () => !navigator.userActivation || navigator.userActivation.hasBeenActive;
    this.watchT = setInterval(() => {
      if (!this.want) return clearInterval(this.watchT);
      const st = this.state(), dt = Date.now() - t0;
      if (st === 1) { try { if (this.yt.isMuted()) this.yt.unMute(); } catch {} if (!this.ok) { this.ok = true; this.unblock(); this.say('playing'); } return; }
      if (this.ok) return; // was playing, now buffering or paused by the host
      if (dt > 2500 && dt < 9000) try { this.yt.playVideo(); } catch {}
      if (dt > 4000 && !active()) return this.block(); // waiting on a click: don't throw the song away
      if (dt > 9000 && !$('#tuneGate')) { clearInterval(this.watchT); this.say('stuck, trying backup'); this.next(); }
    }, 700);
  },
  next() { if (!this.want) return; this.k++; if (this.k < this.ids.length && this.ready) this.load(); else this.fail(); },
  fail() { clearTimeout(this.failT); clearInterval(this.watchT); this.unblock(); this.want = false; this.say('this song won’t play'); const f = this.onFail; this.onFail = null; f && f(); },
  play(ids, onFail) { this.ids = (ids || []).slice(); this.k = 0; this.want = true; this.ok = false; this.onFail = onFail || null; if (this.err) { this.say(this.err); return; } if (!this.yt) return this.init(); if (this.ready) this.load(); },
  again() { if (this.yt && this.ready) try { this.want = true; this.yt.seekTo(0, true); this.yt.unMute(); this.yt.playVideo(); } catch {} },
  pause() { this.want = false; clearTimeout(this.failT); clearInterval(this.watchT); this.unblock(); if (this.yt && this.ready) try { this.yt.pauseVideo(); } catch {} },
  id() { return this.ids[this.k] || ''; },
  hold() { clearInterval(this.watchT); if (this.yt && this.ready) try { this.yt.pauseVideo(); } catch {} },
  resume() { if (this.yt && this.ready) try { this.want = true; this.yt.unMute(); this.yt.playVideo(); } catch {} },
  // Remote "Test sound": play a Christmas song on the laptop for 8 s and report back.
  test(report) {
    const x = TUNES.find(t => t.yt && t.g === 'xmas') || TUNES.find(t => t.yt);
    this.testing = true; this.status = '';
    const done = msg => { if (!this.testing) return; this.testing = false; this.onStatus = prevOn; report(msg); };
    const prevOn = this.onStatus;
    this.onStatus = st => { if (st === 'playing') { done('✅ YouTube is playing on the laptop. If you hear nothing, turn up the TV/laptop volume.'); setTimeout(() => this.pause(), 8000); }
      else if (/blocked/.test(st)) done('⚠️ The laptop needs one click: click the button on the TV, then test again.');
      else if (/won’t play|did not load/.test(st)) done('❌ ' + st); };
    this.play(x.yt, () => done('❌ No test video would play. Check the laptop’s internet.'));
    setTimeout(() => done(this.err ? '❌ ' + this.err : '❌ YouTube did not start within 15 s. Check the laptop’s internet.'), 15000);
  },
};
const spLink = x => 'https://www.youtube.com/watch?v=' + ((x.yt && x.yt[0]) || '') ;
GAMES.tune = {
  title: 'Name That Tune', tag: 'Soca, chutney, Christmas. Name it!', color: '#00bbf9',
  icon: ICON('<path d="M24 46V14l28-6v32"/><circle cx="18" cy="46" r="6"/><circle cx="46" cy="40" r="6"/>'),
  how: ['The TV plays a mystery song: soca, chutney, Guyanese classics and Christmas hits.', 'Everyone picks the right title on their phone before the timer runs out. No racing, so slow Wi-Fi doesn’t matter.', 'Right answers score 500. Then the TV reveals the song.'],
  options: [
    { k: 'genres', label: 'Music', multi: true, def: ['soca', 'chutney', 'guyana', 'xmas'], choices: Object.entries(TUNE_GENRES) },
    { k: 'n', label: 'Songs', def: 15, choices: [[10, '10'], [15, '15'], [20, '20'], [40, 'All']] },
    { k: 'time', label: 'Listening time', def: 30, choices: [[20, '20 s'], [30, '30 s'], [45, '45 s']] },
  ],
  say: 'Name That Tune! Ears open.',
  boardEvery: 5,
  start(E) {
    SPOT.init(); SPOT.onStatus = () => E.changed();
    const pool = TUNES.map((x, i) => i).filter(i => TUNES[i].yt && E.opts.genres.includes(TUNES[i].g));
    const fresh = pool.filter(i => !(E.st.used.tunes || []).includes(i));
    E.g.list = shuffle(fresh.length >= Math.min(E.opts.n, pool.length) ? fresh : pool).slice(0, E.opts.n); E.g.n = 0;
    E.show({ scr: 'tready', label: 'Name That Tune', nextLabel: 'Play the first song' });
    E.later(() => E.say('Turn the speakers up. The TV picks the songs. You just name them.'), 900);
  },
  advance(E) {
    if (E.g.n >= E.g.list.length) { SPOT.pause(); return E.finish(); }
    const idx = E.g.list[E.g.n++]; (E.st.used.tunes = E.st.used.tunes || []).push(idx);
    this.ask(E, idx);
    const sid = E.step && E.step.id;
    // video won't play anywhere: skip to the next song by itself
    SPOT.play(TUNES[idx].yt, () => { const s = E.step; if (!s || s.id !== sid || s.mode !== 'input') return; (E.g.skipped = E.g.skipped || []).push(idx); E.say('That one won’t play. Next song!'); this.advance(E); });
  },
  ask(E, idx) {
    const x = TUNES[idx];
    const same = TUNES.filter(y => y !== x && y.g === x.g), other = TUNES.filter(y => y !== x && y.g !== x.g);
    const decoys = shuffle(same).slice(0, 3); while (decoys.length < 3) decoys.push(other.splice(Math.floor(Math.random() * other.length), 1)[0]);
    const opts = shuffle([x, ...decoys]).map(y => y.t);
    E.open({ scr: 'tune', idx, genre: TUNE_GENRES[x.g], opts, correct: opts.indexOf(x.t), time: E.opts.time, music: false, label: `Song ${E.g.n} of ${E.g.list.length}`, nextLabel: 'Reveal now',
      ph: { scr: 'choice', prompt: 'Which song is playing?', opts } });
  },
  // Shown only on the host's phone remote, never on the TV.
  secret(E, s) {
    if (!s || s.idx === undefined) return null;
    const x = TUNES[s.idx];
    const st = SPOT.status === 'playing' ? '🔊 Playing on the laptop' : SPOT.status ? '⚠️ Laptop: ' + SPOT.status : '';
    return { text: `Now playing: “${x.t}” by ${x.a}`, note: st, yt: s.scr === 'tune' ? SPOT.id() || (x.yt && x.yt[0]) : '', acts: s.scr === 'tune' ? [['play', '▶ Play'], ['hold', '⏸ Pause song'], ['replay', '↺ Restart'], ['backup', '🔁 No sound? Try another copy'], ['skip', '⏭ Skip this song']] : [['replay', '↺ Play it again'], ['stop', '⏹ Stop the music']] };
  },
  hostAct(E, op) {
    if (op === 'replay') SPOT.again(); if (op === 'stop') SPOT.pause(); if (op === 'play') SPOT.resume(); if (op === 'hold') SPOT.hold();
    if (op === 'backup') { SPOT.want = true; SPOT.k = (SPOT.k + 1) % Math.max(1, SPOT.ids.length); SPOT.ready && SPOT.load(); }
    if (op === 'skip' && E.step && E.step.scr === 'tune' && E.step.mode === 'input') { SPOT.pause(); this.advance(E); }
    E.changed();
  },
  key(E, s, k) { if (k === 'r') { SPOT.again(); return true; } return false; },
  validate(E, s, pid, d) { const i = +d; return Number.isInteger(i) && i >= 0 && i < s.opts.length ? i : null; },
  close(E, s) {
    if (!s || s.idx === undefined) { SPOT.pause(); return; }
    const x = TUNES[s.idx]; s.right = [];
    for (const p of s.who) {
      const a = s.ans[p];
      if (a && a.v === s.correct) { E.award(p, 500, s); E.stat(p, 'tunes'); s.right.push(p); E.res(p, { ok: true, msg: `Yes! “${x.t}”` }, s); }
      else E.res(p, { ok: false, msg: `It was “${x.t}” by ${x.a}` }, s);
    }
    E.show({ ...s, scr: 'treveal', end: true, res: s.res, nextLabel: E.g.n >= E.g.list.length ? 'Finish' : 'Next song' });
    E.sfx(s.right.length ? 'cheer' : 'whoosh');
    E.later(() => E.say(`${x.t}, by ${x.a}. ${s.right.length ? s.right.length + ' got it.' : 'Nobody got it!'}`), 600);
    if (s.right.length) E.confetti(100);
    E.auto(8000); // next song by itself
  },
  over() { SPOT.pause(); return ''; },
  tv(E, s) {
    if (s.scr === 'tready') return `<div class="center x-tready"><div class="bigemoji">🎵</div><h2>Turn the speakers up!</h2>
      <p class="muted big">The TV plays a mystery song. Pick its title on your phone before the timer runs out.</p></div>`;
    const x = TUNES[s.idx];
    if (s.scr === 'treveal') return `<div class="center x-treveal"><div class="vinyl spin"></div><p class="tgenre">${esc(s.genre)}</p><h2 class="ttitle">${esc(x.t)}</h2><p class="tartist">${esc(x.a)}</p>${x.f ? `<p class="fact">${esc(x.f)}</p>` : ''}
      ${s.right.length ? `<div class="twins">${s.right.map(p => E.chip(p)).join('')}</div>` : '<p class="muted big">Nobody got it!</p>'}</div>`;
    const n = Object.keys(s.ans).length;
    return `<div class="center x-tune"><p class="tgenre">${esc(s.genre)}</p><div class="eq">${'<i></i>'.repeat(9)}</div><h2>Name that tune!</h2><p class="muted big">Pick the title on your phone. <b id="tcount">${n}</b> answered.</p><p class="muted tnosound" id="tnosound" hidden>No sound? Press <b>R</b> to restart the song.</p></div>`;
  },
  tvLive(E, s) { const c = $('#tcount'); if (c) c.textContent = Object.keys(s.ans || {}).length; const ns = $('#tnosound'); if (ns && s.scr === 'tune') ns.hidden = SPOT.ok || Date.now() - s.start < 6000; },
};

/* ================= Who Said It? (replaced Poker Face) ================= */
GAMES.whosaid = {
  title: 'Who Said It?', tag: 'Ridiculous quotes. Who said that?!', color: '#ff70a6',
  icon: ICON('<path d="M10 14h44v26H30l-10 10V40H10z"/><path d="M22 24h20M22 31h12"/>'),
  how: ['The TV shows a real quote from a famous Guyanese person.', 'Pick who said it on your phone. Four choices, all very believable.', 'Right answer = 400 points. Then the TV reveals who said it, and where it was reported.'],
  example: 'The TV says “Goat ain’t bite me.” You pick Clement Rohee. Correct, 400 points!',
  options: [{ k: 'rounds', label: 'Quotes', def: 10, choices: [[6, '6'], [10, '10'], [15, '15']] }, { k: 'time', label: 'Answer time', def: 25, choices: [[20, '20 s'], [25, '25 s'], [35, '35 s']] }],
  say: 'Who Said It? Real things said by real Guyanese. You can’t make this up.',
  boardEvery: 5,
  start(E) { E.g.n = 0; this.advance(E); },
  advance(E) {
    if (E.g.n >= E.opts.rounds) return E.finish();
    const q = E.bank('whosaid', WHO_QUOTES, 1)[0]; E.g.n++;
    const me = WHO_PEOPLE[q.w], clash = (WHO_CLASH.find(g => g.includes(q.w)) || []), keys = Object.keys(WHO_PEOPLE).filter(k => k !== q.w && !clash.includes(k));
    const same = shuffle(keys.filter(k => WHO_PEOPLE[k].c === me.c && k !== q.w)), other = shuffle(keys.filter(k => WHO_PEOPLE[k].c !== me.c));
    const dec = same.concat(other).filter((k, i, a) => a.indexOf(k) === i && k !== q.w).slice(0, 3);
    const opts = shuffle([q.w, ...dec]);
    E.open({ scr: 'ws', q: q.q, w: q.w, src: q.src, opts, correct: opts.indexOf(q.w), time: E.opts.time, label: `Quote ${E.g.n} of ${E.opts.rounds}`, nextLabel: 'Reveal now', music: 'think',
      ph: { scr: 'choice', prompt: 'Who said it?', opts: opts.map(k => `${WHO_PEOPLE[k].e} ${WHO_PEOPLE[k].n}`) } });
    E.later(() => E.say(q.q), 700);
  },
  validate(E, s, pid, d) { const i = +d; return Number.isInteger(i) && i >= 0 && i < s.opts.length ? i : null; },
  close(E, s) {
    s.right = []; const who = WHO_PEOPLE[s.w];
    for (const p of s.who) {
      const a = s.ans[p];
      if (a && a.v === s.correct) { E.award(p, 400, s); s.right.push(p); E.res(p, { ok: true, msg: `Yes! ${who.n}` }, s); }
      else E.res(p, { ok: false, msg: `It was ${who.n}` }, s);
    }
    s.votes = s.opts.map((_, i) => Object.values(s.ans).filter(a => a.v === i).length);
    E.show({ ...s, scr: 'wsReveal', end: true, res: s.res, ph: null, nextLabel: E.g.n >= E.opts.rounds ? 'Finish' : 'Next quote' });
    E.sfx('drumroll');
    E.later(() => { E.sfx('reveal'); E.say(`${who.n}! ${s.right.length ? s.right.length + ' of you got it.' : 'Nobody got it!'} And yes, that is a real quote.`); if (s.right.length) E.confetti(90); }, 1500);
    E.auto(11000);
  },
  secret(E, s) { if (!s || !s.w) return null; return { text: `Answer: ${WHO_PEOPLE[s.w].n}. Source: ${s.src || ''}` }; },
  tvKey(s) { return String(Object.keys(s.ans || {}).length); },
  tv(E, s) {
    if (s.scr === 'ws') return `<div class="center x-ws"><div class="wsq"><span class="wsmark">“</span>${esc(s.q)}<span class="wsmark end">”</span></div>
      <div class="wsopts">${s.opts.map(k => `<div class="wsopt"><span>${WHO_PEOPLE[k].e}</span>${esc(WHO_PEOPLE[k].n)}</div>`).join('')}</div>
      <p class="muted big">Pick on your phone · <b>${Object.keys(s.ans).length}</b> answered</p></div>`;
    const tot = Math.max(1, s.votes.reduce((a, b) => a + b, 0)), who = WHO_PEOPLE[s.w];
    return `<div class="center x-ws rev"><div class="wsq sm"><span class="wsmark">“</span>${esc(s.q)}<span class="wsmark end">”</span></div>
      <div class="wswho"><span>${who.e}</span><b>${esc(who.n)}</b></div><div class="wsstamp real">✅ REAL QUOTE</div><p class="wssrc">Source: ${esc(s.src || '')}</p>
      <div class="wsopts">${s.opts.map((k, i) => `<div class="wsopt ${i === s.correct ? 'ok' : 'no'}" style="--v:${s.votes[i] / tot}"><span>${WHO_PEOPLE[k].e}</span>${esc(WHO_PEOPLE[k].n)}<b>${s.votes[i]}</b></div>`).join('')}</div>
      ${s.right.length ? `<div class="twins">${s.right.map(p => E.chip(p)).join('')}</div>` : '<p class="muted big">Nobody got it!</p>'}</div>`;
  },
};
GAME_ORDER.splice(GAME_ORDER.indexOf('poker'), 1); // Who Said It? is off the menu until it has enough real, sourced quotes

/* ================= Teams + the Sorting Hat ================= */
const TEAM_DEF = [{ n: 'Griffinwhore', c: '#e63946', e: '🦁' }, { n: 'Slither-Inch', c: '#2ec4b6', e: '🐍' }, { n: 'Huffle-Puff-Puff-Pass', c: '#ffc94a', e: '🦡' }];
const teamsOf = st => { st.teams = st.teams || { names: TEAM_DEF.map(t => t.n), sorted: false }; if (st.teams.names[1] === 'Slide-it-in') st.teams.names[1] = 'Slither-Inch'; return st.teams; };
const teamInfo = (st, i) => i === undefined || i === null || i < 0 ? null : { i, n: teamsOf(st).names[i] || TEAM_DEF[i].n, c: TEAM_DEF[i].c, e: TEAM_DEF[i].e };
// Who-knows-who comes from the host's notes. The hat keeps people who know each other apart and the teams even.
function hatAssign(st, pids) {
  const notes = st.notes || {}, players = st.players;
  const knows = (a, b) => (notes[a] && (notes[a].knows || []).includes(b)) || (notes[b] && (notes[b].knows || []).includes(a));
  const members = [0, 1, 2].map(t => Object.keys(players).filter(p => players[p].team === t && !players[p].gone));
  const total = members.reduce((n, m) => n + m.length, 0) + pids.length, cap = Math.ceil(total / 3);
  const links = p => Object.keys(players).filter(q => q !== p && knows(p, q)).length;
  const order = shuffle(pids.slice()).sort((a, b) => links(b) - links(a));
  const out = {};
  for (const p of order) {
    let best = 0, bestScore = Infinity;
    for (let t = 0; t < 3; t++) {
      const size = members[t].length;
      const sc = (size >= cap ? 1000 : 0) + size * 10 + members[t].filter(q => knows(p, q)).length * 40 + Math.random() * 6;
      if (sc < bestScore) { bestScore = sc; best = t; }
    }
    members[best].push(p); out[p] = best;
  }
  return out;
}
const teamTotals = st => [0, 1, 2].map(t => Object.values(st.players).filter(p => p.team === t && !p.gone).reduce((n, p) => n + (p.score || 0), 0) + ((st.tadj || [])[t] || 0));
const HAT_HMM = [
  'Hmmm. Difficult. Very difficult.', 'Ahh. Now what do we have here?', 'Eh-eh! This one is interesting.', 'Let me see. Let me see inside this head.',
  'Hmm. Plenty going on in here.', 'Oh ho! I know your type.', 'Sit still. The Hat is thinking.', 'Well, well, well.',
  'Ooh. A curious mind. A very curious mind.', 'Hold on. Hold on. Let me have a proper look.', 'Ahh, I have been waiting for this one.',
  'Mmm. Interesting choice of shoes.', 'Do not move. I am reading your thoughts.', 'Oh my. Oh my, my, my.', 'Hmm. Not what I expected at all.',
  'Quiet now. The Hat must concentrate.', 'Ah. A head like this I have not seen in years.', 'Hmm. Yes. No. Yes… hmm.',
  'Well now. Somebody ate good today.', 'Ahh. I can hear your thoughts. They are very loud.', 'Let me look deeper. Deeper still.',
  'Hmm. The Hat is never wrong. Let me think.', 'So. You thought you could hide from the Hat?', 'Interesting. Most interesting.',
];
const HAT_SEE = [
  'I see someone who says “I reach” before they even leave the house.', 'I see a heart of gold, and a plate piled high with cook-up.',
  'This one can wine. I can feel it from up here.', 'Plenty mischief in this one. Plenty.', 'Brave? Maybe. Loud? Definitely.',
  'A fine judge of rum. And of people.', 'This head is full of ole talk.', 'I see someone who would survive a GPL blackout with a phone torch and pure vibes.',
  'Cunning. Charming. Slightly suspicious.', 'This one would take the last piece of garlic pork and look you dead in the eye.',
  'I see big black cake energy.', 'Ambitious. Very ambitious. And a little bit hungry.', 'I sense a secret karaoke legend.',
  'I see someone who bargains at Stabroek like a professional.', 'A quiet one? Hmm. The quiet ones are dangerous.',
  'I see someone who has left a WhatsApp group on purpose. Twice.', 'This one stirs the pepperpot and the drama.',
  'I see a person who says “just one more” and means five.', 'There is a competitive streak in here. A wide one.',
  'I see someone whose granny still calls them by their pet name.', 'This mind is sharp. Sharper than Christmas morning cutlass.',
  'I see a person who claps when the plane lands.', 'This one never leaves a party without a plate wrapped in foil.',
  'Big laugh. Bigger heart. Biggest appetite.', 'I see someone who has opinions about the right way to make roti.',
  'This one dances like nobody is watching. Everybody is watching.', 'I sense someone who would win any argument at a rum shop.',
  'I see a natural leader. Or a natural bossy person. Hard to tell.', 'A soft heart behind a very hard stare.',
  'This one knows every word of every soca song and the wrong words to the rest.', 'I see someone who is always five minutes from arriving.',
  'There is a schemer in here. A lovable one.', 'I see a person who checks the fridge every ten minutes, hoping.',
  'This one would sell sorrel to a sorrel farmer.', 'I see calm on the outside and pure bacchanal on the inside.',
  'I see someone who sends voice notes longer than a sermon.', 'This one has a nickname they hope nobody here knows.',
  'I sense hidden talent. Very hidden. Well hidden.', 'I see a person who takes Christmas lights very, very seriously.',
  'This one has mastered the art of the side-eye.', 'I see someone who would cross Demerara Bridge on foot for good fried rice.',
  'There is loyalty in here. And a little bit of trouble.', 'I see a person who saves the gift bags. All of them.',
  'This head is full of good ideas and terrible jokes.', 'I see a smile that has gotten them out of plenty trouble.',
  'This one is a winner. They just do not know it yet.', 'I see someone who reads the group chat but never replies.',
  'This one would do anything for a free slice of black cake.', 'I sense a big-time planner. And a last-minute packer.',
];
const HAT_GO = ['I know exactly where you belong.', 'There is only one place for you.', 'Better be…', 'It must be…', 'No doubt about it…',
  'The Hat has decided.', 'My mind is made up.', 'Yes. I am certain now.', 'You belong with…', 'There is no question. You are…',
  'It is written.', 'The answer is clear.', 'Then let it be…', 'Without a doubt…'];
// The Hat never says the same line twice in one night. If a pool runs dry, it makes a line from the guest's name.
function hatLine(E, key, pool, name) {
  const used = E.st.used[key] = E.st.used[key] || [];
  const free = pool.map((_, i) => i).filter(i => !used.includes(i));
  if (free.length) { const i = pick(free); used.push(i); return pool[i]; }
  const own = { 'hat-hmm': [`Ahh. ${name}. I have heard about you.`, `${name}. Let me look closely.`, `So this is ${name}. Interesting.`],
    'hat-see': [`${name}, I see more in you than you show.`, `There is only one ${name}, and the Hat knows it.`, `${name}, you are full of surprises.`],
    'hat-go': [`${name}, you belong with…`, `For ${name}, it can only be…`] }[key] || [`${name}…`];
  return pick(own);
}
GAMES.hat = {
  title: 'The Sorting Hat', tag: 'Into teams for the night.', color: '#b5838d',
  icon: ICON('<path d="M14 50h36"/><path d="M20 50c2-10 6-26 14-38 2 6 4 10 10 12-4 8-4 18-2 26"/><path d="M26 34c4 2 10 2 14 0"/>'),
  how: ['Everyone gets sorted into one of three teams for the whole night. Every point you score counts for your team.', 'The Hat reads your mind and decides. Nobody knows how it chooses, and its word is final.', 'Anyone who arrives later gets sorted on the spot.'],
  options: [{ k: 'who', label: 'Sort', def: 'new', choices: [['new', 'Everyone not yet sorted'], ['all', 'Re-sort everyone']] }],
  say: 'Silence, please. The Sorting Hat is awake.',
  boardEvery: 999, min: 1,
  start(E) {
    const st = E.st, T = teamsOf(st);
    if (E.opts.who === 'all') Object.values(st.players).forEach(p => delete p.team);
    const todo = E.all().map(p => p.pid).filter(p => E.p(p).team === undefined);
    E.g.plan = hatAssign(st, todo); E.g.queue = shuffle(todo); E.g.i = 0;
    T.sorted = true;
    E.show({ scr: 'hintro', label: 'The Sorting Hat', nextLabel: todo.length ? 'Begin the sorting' : 'Show the teams', music: '' });
    E.later(() => VOICE.hat('Ahh. A fresh batch of heads. Let us see where you all belong.'), 800);
  },
  advance(E) {
    const s0 = E.step;
    if (s0 && s0.scr === 'hthink') return this.reveal(E, s0.pid);
    if (s0 && s0.scr === 'hteams') return E.finish();
    const pid = E.g.queue[E.g.i++];
    if (!pid) { E.show({ scr: 'hteams', label: 'Your teams for tonight', nextLabel: 'Done' }); VOICE.hat('There. It is done. Now go and get to know your team.'); return; }
    if (!E.p(pid)) return this.advance(E);
    const fact = E.st.notes && E.st.notes[pid] && E.st.notes[pid].fact;
    const nm = E.name(pid);
    const lines = [hatLine(E, 'hat-hmm', HAT_HMM, nm), fact ? `I'm told… ${fact}` : hatLine(E, 'hat-see', HAT_SEE, nm), hatLine(E, 'hat-go', HAT_GO, nm)];
    E.show({ scr: 'hthink', pid, lines, label: `Sorting ${E.name(pid)}`, nextLabel: 'Reveal' });
    VOICE.hat(lines.join(' ... '));
    E.later(() => { if (E.step && E.step.scr === 'hthink' && E.step.pid === pid) this.reveal(E, pid); }, 9500);
  },
  reveal(E, pid) {
    const t = E.g.plan[pid]; E.p(pid).team = t;
    const T = teamInfo(E.st, t);
    E.show({ scr: 'hdone', pid, t, label: `${E.name(pid)} is sorted`, nextLabel: 'Next guest now' });
    VOICE.hat(T.n + '!'); E.sfx('cheer'); E.confetti(120);
    // Move straight on to the next guest. The host never has to press Next.
    E.later(() => { if (E.step && E.step.scr === 'hdone' && E.step.pid === pid) this.advance(E); }, 4500);
  },
  phone(E, s, pid) {
    if (s.scr === 'hthink' && s.pid === pid) return { scr: 'wait', title: 'The Hat is reading your mind…', sub: 'Look at the TV!' };
    if (s.scr === 'hdone' && s.pid === pid) { const T = teamInfo(E.st, s.t); return { scr: 'wait', ok: true, title: `${T.e} ${T.n}!`, sub: 'Rep your team all night. Go find your teammates!' }; }
    return { scr: 'wait', title: 'The Sorting Hat', sub: s.scr === 'hthink' ? `${E.name(s.pid)} is being sorted…` : 'Eyes on the TV.' };
  },
  close() {},
  over(E) { return `<div class="center x-hat"><h2>The teams are set!</h2>${this.cols(E)}<p class="muted big">Every point you score tonight counts for your team.</p></div>`; },
  tv(E, s) {
    const hat = `<div class="hat ${s.scr === 'hthink' ? 'think' : ''}">🎩</div>`;
    if (s.scr === 'hintro') return `<div class="center x-hat">${hat}<h2>The Sorting Hat</h2><p class="muted big">Three teams. All night. Every point you score counts for your team.</p>${this.cols(E)}</div>`;
    if (s.scr === 'hthink') return `<div class="center x-hat">${hat}${E.av(s.pid, 'xl')}<h2>${esc(E.name(s.pid))}</h2><div class="hlines">${s.lines.map((l, i) => `<p style="--d:${i * 2.6}s">${esc(l)}</p>`).join('')}</div></div>`;
    if (s.scr === 'hdone') { const T = teamInfo(E.st, s.t); return `<div class="center x-hat">${E.av(s.pid, 'xl')}<h2>${esc(E.name(s.pid))}</h2><div class="hteam" style="--tc:${T.c}">${T.e} ${esc(T.n)}</div></div>`; }
    return `<div class="center x-hat"><h2>Your teams for tonight</h2>${this.cols(E)}</div>`;
  },
  cols(E) {
    return `<div class="tcols">${[0, 1, 2].map(t => { const T = teamInfo(E.st, t); const m = E.all().filter(p => p.team === t); return `<div class="tcol" style="--tc:${T.c}"><h3>${T.e} ${esc(T.n)}</h3>${m.map(p => E.chip(p.pid)).join('') || '<p class="muted">Nobody yet</p>'}</div>`; }).join('')}</div>`;
  },
};

/* ================= Guyanese Taboo (team game) ================= */
GAMES.taboo = {
  title: 'Guyanese Taboo', tag: 'Describe it. Don’t say the banned words.', color: '#ff7a00',
  icon: ICON('<rect x="14" y="8" width="36" height="48" rx="5"/><path d="M22 22h20M22 32h20M22 42h12"/><path d="M10 10l44 44"/>'),
  how: ['Teams take turns. One person on the team gets a card on their phone and describes the word. Their team shouts guesses.', 'You can’t say the word or any of the 4 banned words. The other teams see the card on their phones and hit FOUL if you slip.', 'Every word your team gets = 50 points for everyone on your team. Fouls cost the describer.'],
  options: [
    { k: 'len', label: 'Turn length', def: 60, choices: [[45, '45 s'], [60, '60 s'], [90, '90 s']] },
    { k: 'turns', label: 'Turns per team', def: 2, choices: [[1, '1'], [2, '2'], [3, '3']] },
  ],
  say: 'Guyanese Taboo! Mind your mouth.',
  boardEvery: 999, min: 2,
  start(E) {
    const st = E.st, T = teamsOf(st), all = E.all();
    // Without a sorting, split the room into 3 quick teams just for this game.
    E.g.team = {}; all.forEach((p, i) => E.g.team[p.pid] = p.team !== undefined ? p.team : i % 3);
    E.g.teams = [0, 1, 2].filter(t => all.some(p => E.g.team[p.pid] === t));
    E.g.turn = 0; E.g.giverIdx = {}; E.g.tot = {}; E.g.deck = shuffle(TABOO.map((_, i) => i));
    E.g.total = E.g.teams.length * E.opts.turns;
    this.cue(E);
  },
  members(E, t) { return E.all().filter(p => E.g.team[p.pid] === t).map(p => p.pid); },
  cue(E) {
    if (E.g.turn >= E.g.total) return E.show({ scr: 'tbend', label: 'Final scores', end: false, nextLabel: 'Finish' });
    const t = E.g.teams[E.g.turn % E.g.teams.length], m = this.members(E, t);
    const gi = E.g.giverIdx[t] = ((E.g.giverIdx[t] ?? -1) + 1) % m.length, giver = m[gi];
    // Hands-free: 30 seconds to get ready, ticking louder as it runs out, then the turn starts by itself.
    const goAt = Date.now() + 30000;
    E.show({ scr: 'tbcue', t, giver, goAt, label: `Turn ${E.g.turn + 1} of ${E.g.total}`, nextLabel: 'Start now' });
    E.say(`${teamInfo(E.st, t) ? teamInfo(E.st, t).n : 'Team ' + (t + 1)}! ${E.name(giver)}, you’re describing. Grab your phone. 30 seconds.`);
    const step = () => {
      const left = Math.max(0, Math.ceil((goAt - Date.now()) / 1000));
      const el = $('#tbcd'); if (el) { el.textContent = left; el.classList.toggle('hot', left <= 5); }
      if (left <= 0) { E.sfx('stamp'); return this.go(E, t, giver); }
      if (left <= 10 || left % 2 === 0) E.tick(1 - left / 30);
      E.later(step, 1000);
    };
    E.later(step, 1000);
  },
  advance(E) {
    const s0 = E.step;
    if (s0 && s0.scr === 'tbend') return E.finish();
    if (s0 && s0.scr === 'tbcue') return this.go(E, s0.t, s0.giver);
    E.g.turn++; this.cue(E);
  },
  card(E) { const i = E.bank('taboo', TABOO.map((_, i) => i), 1)[0]; return i == null ? Math.floor(Math.random() * TABOO.length) : i; },
  go(E, t, giver) {
    E.open({ scr: 'taboo', t, giver, time: E.opts.len, music: false, ci: 1, card: this.card(E), got: [], skip: 0, foul: 0, noTally: true, label: `${this.tname(E, t)} turn`, nextLabel: 'End turn', who: E.all().map(p => p.pid) });
    E.sfx('stamp');
  },
  tname(E, t) { const T = teamInfo(E.st, t); return T ? T.n : 'Team ' + (t + 1); },
  phone(E, s, pid) {
    if (s.scr === 'tbcue') return pid === s.giver ? { scr: 'wait', ok: true, title: 'You’re describing!', sub: 'Your card appears here when the host starts the clock.' } : { scr: 'wait', title: `${E.name(s.giver)} is describing`, sub: E.g.team[pid] === s.t ? 'Get ready to shout guesses!' : 'Get ready to catch fouls.' };
    if (s.scr !== 'taboo' || s.mode !== 'input') return null;
    const c = TABOO[s.card];
    if (pid === s.giver) return { scr: 'tgive', d: c.w, b: c.b, n: s.ci, got: s.got.length, last: s.got[s.got.length - 1] || '' };
    if (E.g.team[pid] === s.t) return { scr: 'wait', title: 'Shout your guesses!', sub: `${E.name(s.giver)} is describing. ✓ ${s.got.length} so far` };
    const pd = s.pend ? (s.pend.by === pid ? 'mine' : E.g.team[pid] === E.g.team[s.pend.by] ? 'confirm' : 'other') : '';
    return { scr: 'tfoul', d: c.w, b: c.b, n: s.ci, who: E.name(s.giver), pend: pd, pby: s.pend ? E.name(s.pend.by) : '', pk: s.pend ? s.pend.k : 0 };
  },
  // A foul only counts once a teammate of the caller confirms it, so nobody can spam FOUL.
  foul(E, s, by) { s.pend = null; s.foul++; E.award(s.giver, -50, s); E.stat(s.giver, 'fouls'); E.stat(by, 'foulcaller'); E.sfx('bad'); E.say('Foul!'); s.lastFoul = E.name(by); s.ci++; s.card = this.card(E); E.changed(); },
  accept(E, s, pid, d) {
    if (s.scr !== 'taboo' || !d || (d.k !== 'confirm' && d.k !== 'nofoul' && d.k !== 'undo' && d.n !== s.ci)) return false;
    const c = TABOO[s.card];
    if (d.k === 'got' && pid === s.giver) {
      s.got.push(c.w); this.members(E, s.t).forEach(p => E.award(p, 50, s)); E.stat(s.giver, 'taboo'); E.sfx('ding');
    } else if (d.k === 'undo' && pid === s.giver && s.got.length) { // tapped Got it by mistake
      s.got.pop(); this.members(E, s.t).forEach(p => E.award(p, -50, s)); E.sfx('whoosh'); E.changed(); return false;
    } else if (d.k === 'skip' && pid === s.giver) { s.skip++; E.sfx('whoosh'); }
    else if (d.k === 'foul' && E.g.team[pid] !== s.t) {
      if (s.pend) return false;
      const mates = E.players().map(p => p.pid).filter(q => q !== pid && E.g.team[q] === E.g.team[pid]);
      if (!mates.length) { this.foul(E, s, pid); return false; } // a team of one can't get a second opinion
      const k = (s.pk = (s.pk || 0) + 1); s.pend = { by: pid, k }; E.sfx('buzz'); E.changed();
      E.later(() => { if (E.step === s && s.pend && s.pend.k === k) { s.pend = null; E.changed(); } }, 9000);
      return false;
    } else if (d.k === 'confirm' && s.pend && d.pk === s.pend.k && pid !== s.pend.by && E.g.team[pid] === E.g.team[s.pend.by]) { this.foul(E, s, s.pend.by); return false; }
    else if (d.k === 'nofoul' && s.pend && d.pk === s.pend.k && pid !== s.pend.by && E.g.team[pid] === E.g.team[s.pend.by]) { s.pend = null; E.changed(); return false; }
    else return false;
    s.ci++; s.card = this.card(E); E.changed(); return false;
  },
  tvKey: s => '|' + (s.ci || '') + (s.pend ? 'p' + s.pend.k : ''),
  close(E, s) {
    const t = s.t; E.g.tot[t] = (E.g.tot[t] || 0) + s.got.length;
    for (const p of this.members(E, t)) E.res(p, { ok: s.got.length > 0, msg: `Your team got ${s.got.length} word${s.got.length === 1 ? '' : 's'}!` }, s);
    E.show({ ...s, scr: 'tbsum', end: true, noAuto: true, res: s.res, nextLabel: E.g.turn + 1 >= E.g.total ? 'Final scores' : 'Next team now' });
    E.say(`Time! ${this.tname(E, t)} got ${s.got.length}.`); if (s.got.length) E.sfx('cheer');
    E.later(() => { if (E.step && E.step.scr === 'tbsum') { E.g.turn++; this.cue(E); } }, 7000);
  },
  tv(E, s) {
    const T = teamInfo(E.st, s.t) || { n: this.tname(E, s.t), c: TEAM_DEF[s.t] ? TEAM_DEF[s.t].c : '#ff7a00', e: '' };
    if (s.scr === 'tbcue') return `<div class="center x-taboo"><div class="hteam" style="--tc:${T.c}">${T.e} ${esc(T.n)}</div><div class="tbz">${E.av(s.giver, 'xl')}<h2>${esc(E.name(s.giver))} is describing</h2></div><div class="tbcd" id="tbcd">${Math.max(0, Math.ceil(((s.goAt || Date.now()) - Date.now()) / 1000))}</div><p class="muted big">Starts by itself. Teammates shout guesses. Other teams: watch for banned words and hit FOUL.</p></div>`;
    if (s.scr === 'tbend') { const rows = E.g.teams.map(t => ({ t, v: E.g.tot[t] || 0 })).sort((a, b) => b.v - a.v); return `<div class="center x-taboo"><h2>Taboo results</h2><div class="tstand big2">${rows.map(r => { const TI = teamInfo(E.st, r.t) || { n: this.tname(E, r.t), c: '#888', e: '' }; return `<div class="trow" style="--tc:${TI.c}"><span>${TI.e} ${esc(TI.n)}</span><b>${r.v} words</b></div>`; }).join('')}</div></div>`; }
    const words = s.got.map(w => `<span class="tgot">✓ ${esc(w)}</span>`).join('');
    if (s.scr === 'tbsum') return `<div class="center x-taboo"><div class="hteam" style="--tc:${T.c}">${T.e} ${esc(T.n)}</div><h2>${s.got.length} word${s.got.length === 1 ? '' : 's'}!</h2><div class="tgots">${words}</div><p class="muted big">${s.skip} skipped · ${s.foul} foul${s.foul === 1 ? '' : 's'}</p></div>`;
    return `<div class="center x-taboo"><div class="hteam small" style="--tc:${T.c}">${T.e} ${esc(T.n)}</div><div class="tbz">${E.av(s.giver, 'lg')}<h2>${esc(E.name(s.giver))} is describing</h2></div>
      <div class="tcount">✓ ${s.got.length}</div><div class="tgots">${words}</div>${s.pend ? `<p class="tfoulmsg pend">🚨 ${esc(E.name(s.pend.by))} called FOUL. Waiting for a teammate to confirm…</p>` : s.lastFoul ? `<p class="tfoulmsg">🚨 FOUL confirmed! Called by ${esc(s.lastFoul)} (${s.foul})</p>` : ''}</div>`;
  },
};

/* Example rounds shown at the end of each walkthrough */
Object.entries({
  hat: 'The Hat thinks out loud about each person, then shouts their team. Cheer when you hear yours!',
  longgame: 'You secretly pick who wins tonight, who comes last, and who wins the most games. Nobody sees your picks until the Awards.',
  roomknows: 'Everyone answers “How many countries have you visited?” Then you guess: who in this room has visited the MOST?',
  mind: '“Guyana is the only country in South America where English is the official language.” True! Bet 3× if you’re sure.',
  hotseat: 'Amy is in the hot seat: “What is Amy going back for seconds of?” Amy answers secretly. Everyone else guesses what she picked.',
  defuse: 'Your phone says “There is no 🎄 anywhere in the code.” Your teammate’s says “⭐ comes somewhere before 🔔.” Huddle with your team, then punch the code in.',
  photo: '“Take your best Christmas-morning face.” Snap a selfie, then everyone votes for the funniest. You can’t vote for your own.',
  sleigh: 'When the TV says GO, shake your phone like you’re mixing a black cake. The harder you shake, the faster your sleigh. First to the finish wins.',
  poker: '“Amy, the current just came back. What do you plug in first?” Amy answers. Everyone holds their phone still and tries not to laugh.',
  tune: 'The TV plays a song. Your phone shows 4 titles: Hot Hot Hot, Dollar Wine, Big Truck, Famalay. Pick one before the timer runs out.',
  taboo: 'The card says PEPPERPOT, and you can’t say Cassareep, Meat, Christmas or Stew. Try: “Dark, slow-cooked, you eat it with bread on the 25th…”',
  emoji: 'The TV shows 🌶️🍲🎄 and says “It’s a Guyanese food”. Halfway through: “1 word, starts with P”. You type “peper pot” and it still counts.',
  doodle: 'The artist picks “Coconut tree” and draws it. Everyone types guesses like “palm tree” on their phone. Close guesses get a hint.',
  missions: 'The TV shows four missions. Which one was Ben’s? Ben confesses on his phone whether he pulled it off.',
  karaoke: 'Ben sings. Everyone taps CHEER and gives a score out of 10. Ben’s points come from your scores.',
  awards: 'Awards for the night: Most Gullible, Tone Deaf, Loose Lips… then the Long Game pays out and the winning team is crowned.',
}).forEach(([k, v]) => { if (GAMES[k]) GAMES[k].example = v; });

/* ================= Guyanese Price is Right ================= */
GAMES.price = {
  title: 'Price is Right GY', tag: 'Guess real Guyanese prices.', color: '#ff9f1c',
  icon: ICON('<path d="M10 30 30 10h22v22L32 52z"/><circle cx="43" cy="20" r="4"/><path d="M24 34h10M27 29v10"/>'),
  how: ['The TV shows something with a real price from the Guyana news or the market.', 'Type your guess in Guyana dollars on your phone. Commas are fine.', 'Closest guess WITHOUT going over wins. Go over and you bust!', 'If everybody busts, the closest one still gets something. No rush, no speed points.'],
  example: 'The TV says “ONE apple at Christmas time”. You guess 200, Ben guesses 300. The price was $260, so Ben busts and you win.',
  options: [{ k: 'rounds', label: 'Rounds', def: 10, choices: [[6, '6'], [10, '10'], [15, '15']] }, { k: 'time', label: 'Answer time', def: 35, choices: [[25, '25 s'], [35, '35 s'], [45, '45 s']] }],
  say: 'The Guyanese Price is Right! Closest without going over. Go over and you bust.',
  boardEvery: 5,
  start(E) { E.g.n = 0; this.advance(E); },
  advance(E) {
    if (E.g.n >= E.opts.rounds) { E.finish(); return; }
    const q = E.bank('price', PRICES, 1)[0]; E.g.n++;
    E.open({ scr: 'pr', q, time: E.opts.time, label: `Price ${E.g.n} of ${E.opts.rounds}`, nextLabel: 'Reveal now',
      ph: { scr: 'number', prompt: `${q.e}  ${q.q}${q.when && q.when !== 'now' && !q.q.includes(q.when) ? ` (${q.when})` : ''}`, unit: q.u } });
  },
  validate(E, s, pid, d) { const n = parseFloat(String(d && d.n !== undefined ? d.n : d).replace(/[,\s$]/g, '')); return isFinite(n) && n >= 0 && n < 1e13 ? n : null; },
  close(E, s) {
    const ans = s.q.n, fmt = v => (Math.abs(v % 1) > 1e-9 ? (Math.round(v * 100) / 100).toLocaleString('en-US') : Math.round(v).toLocaleString('en-US')); // keep decimals like 13.7 billion
    const rows = Object.entries(s.ans).map(([pid, a]) => ({ pid, v: a.v, over: a.v > ans + 1e-9, d: Math.abs(a.v - ans) }));
    const ok = rows.filter(r => !r.over).sort((a, b) => a.d - b.d), bust = rows.filter(r => r.over).sort((a, b) => a.d - b.d);
    const exact = r => r.d <= Math.max(ans * .01, 0.5);
    let rank = 0, last = null;
    ok.forEach((r, i) => {
      if (r.d !== last) { rank = i; last = r.d; } r.rank = rank;
      const pts = exact(r) ? 1500 : [1000, 600, 400][rank] || 150;
      E.award(r.pid, pts, s);
      E.res(r.pid, { ok: rank === 0, msg: exact(r) ? 'SPOT ON!' : rank === 0 ? `You win! It was ${fmt(ans)}` : `#${rank + 1} without going over. It was ${fmt(ans)}` }, s);
    });
    bust.forEach((r, i) => {
      r.rank = -1;
      if (!ok.length && i === 0) { E.award(r.pid, 400, s); r.saved = true; E.res(r.pid, { ok: true, msg: `Everyone bust, you were closest. It was ${fmt(ans)}` }, s); }
      else E.res(r.pid, { ok: false, msg: `Bust! You went over. It was ${fmt(ans)}` }, s);
    });
    const win = ok[0] || bust.find(r => r.saved);
    E.show({ ...s, scr: 'prReveal', nextLabel: 'Next price', ok, bust, win: win ? win.pid : null, end: true, res: s.res, ph: null });
    E.sfx('drumroll');
    E.later(() => { E.sfx(win ? 'reveal' : 'bad'); E.say(win ? (exact(win) ? `Spot on from ${E.name(win.pid)}!` : `${E.name(win.pid)} takes it!`) : `Nobody guessed.`); }, 1700);
    E.auto(11000);
  },
  secret(E, s) { if (!s || !s.q) return null; return { text: `Price: ${(Math.round(s.q.n * 100) / 100).toLocaleString('en-US')} ${s.q.u}${s.q.approx ? ' (approx.)' : ''}. Source: ${s.q.src}` }; },
  tvKey(s) { return String(Object.keys(s.ans || {}).length); },
  tv(E, s) {
    const q = s.q, money = v => (q.n % 1 ? (Math.round(v * 100) / 100).toLocaleString('en-US') : fmt(v));
    if (s.scr === 'pr') return `<div class="q pr"><div class="cat">${q.when && q.when !== 'now' ? esc(q.when) : 'Today'}${q.approx ? ' · approx.' : ''}</div><div class="qbig">${esc(q.e)}</div><h2 class="qprompt">${esc(q.q)}</h2>
      <p class="muted big">Guess in <b>${esc(q.u)}</b> on your phone · closest without going over · <b>${Object.keys(s.ans).length}</b> in</p></div>`;
    const row = (r, cls, tag) => `<div class="prrow ${cls}">${E.chip(r.pid)} <b>${money(r.v)}</b> ${tag}${s.res[r.pid] && s.res[r.pid].d ? ` <b class="plus">+${fmt(s.res[r.pid].d)}</b>` : ''}</div>`;
    return `<div class="q reveal pr"><div class="qbig sm">${esc(q.e)}</div><h2 class="qprompt small">${esc(q.q)}</h2>
      <div class="prans"><small>${esc(q.u.startsWith('US') ? 'US$' : 'G$')}</small><b class="cnt" id="prAns" data-to="${q.n}">0</b><span>${esc(q.u.replace(/^(G|US)\$\s?/, ''))}</span></div>
      <div class="prlist">${s.ok.slice(0, 3).map((r, i) => row(r, i === 0 ? 'win' : '', i === 0 ? '🏆' : '')).join('')}${s.bust.slice(0, s.ok.length ? 2 : 3).map(r => row(r, 'bust', r.saved ? '(bust, but closest)' : '💥 BUST')).join('')}${s.bust.length > (s.ok.length ? 2 : 3) ? `<p class="muted">+${s.bust.length - (s.ok.length ? 2 : 3)} more busted 💥</p>` : ''}${!s.ok.length && !s.bust.length ? '<p class="muted">No guesses!</p>' : ''}</div>
      <p class="fact">${q.approx ? 'Approximate. ' : ''}Source: ${esc(q.src)}</p></div>`;
  },
  after(E, s) { if (s.scr === 'prReveal') { const el = $('#prAns'); if (el) { setTimeout(() => countUp(el, 0, +el.dataset.to, 1500), 1500); setTimeout(() => { if (el.isConnected) el.textContent = (+el.dataset.to).toLocaleString('en-US'); }, 3200); } } }
};
GAME_ORDER.splice(GAME_ORDER.indexOf('emoji') + 1, 0, 'price');
