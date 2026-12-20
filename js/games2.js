/* Jingle Jam Live — games 6-11 */
'use strict';

/* ================= 6. Closest Wins ================= */
GAMES.closest = {
  title: 'Closest Wins', tag: 'Guess the number. Nearest guess takes it.', color: '#00c2a8',
  icon: ICON('<circle cx="32" cy="32" r="22"/><circle cx="32" cy="32" r="12"/><circle cx="32" cy="32" r="3"/><path d="M48 16l8-8M50 8h6v6"/>'),
  how: ['A question with a number answer appears.', 'Type your best guess on your phone.', 'Closest guess wins big. A bullseye wins even bigger.'],
  options: [{ k: 'time', label: 'Answer time', def: 25, choices: [[20, '20 s'], [25, '25 s'], [35, '35 s']] }],
  say: 'Closest Wins! You don’t have to be right. Just less wrong than everyone else.',
  boardEvery: 5,
  start(E) { E.g.n = 0; this.advance(E); },
  advance(E) {
    const q = E.bank('closest', CLOSEST, 1)[0]; E.g.n++;
    E.open({ scr: 'num', q, time: E.opts.time, label: `Question ${E.g.n}`, ph: { scr: 'number', prompt: q.q, unit: q.u || '' } });
  },
  validate(E, s, pid, d) { const n = parseFloat(String(d && d.n !== undefined ? d.n : d).replace(/,/g, '')); return isFinite(n) && Math.abs(n) < 1e12 ? n : null; },
  close(E, s) {
    const ans = s.q.n, rows = Object.entries(s.ans).map(([pid, a]) => ({ pid, v: a.v, d: Math.abs(a.v - ans) })).sort((a, b) => a.d - b.d);
    let rank = 0, last = null;
    rows.forEach((r, i) => {
      if (r.d !== last) { rank = i; last = r.d; }
      r.rank = rank;
      const pts = r.d === 0 ? 1500 : [1000, 700, 500][rank] || (r.d <= Math.abs(ans) * .1 ? 300 : 100);
      E.award(r.pid, pts, s);
      E.res(r.pid, { ok: rank === 0, msg: r.d === 0 ? 'BULLSEYE!' : rank === 0 ? 'Closest guess!' : `#${rank + 1} closest. Answer: ${fmt(ans)}` }, s);
    });
    E.show({ ...s, scr: 'numReveal', rows, end: true, res: s.res, ph: null });
    E.sfx('drumroll');
    E.later(() => E.say(rows[0] ? (rows[0].d === 0 ? `Bullseye from ${E.name(rows[0].pid)}!` : `${E.name(rows[0].pid)} was closest!`) : `The answer was ${fmt(ans)}.`), 1700);
  },
  tv(E, s) {
    if (s.scr === 'num') return `<div class="q"><h2 class="qprompt">${esc(s.q.q)}</h2><p class="muted big">Type a number on your phone${s.q.u ? ` (${esc(s.q.u)})` : ''}</p></div>`;
    const ans = s.q.n, vals = s.rows.map(r => r.v).concat(ans);
    let lo = Math.min(...vals), hi = Math.max(...vals); if (lo === hi) { lo -= 1; hi += 1; }
    const pad = (hi - lo) * .06; lo -= pad; hi += pad;
    const x = v => ((v - lo) / (hi - lo) * 100).toFixed(2);
    return `<div class="closest"><h2 class="qprompt small">${esc(s.q.q)}</h2>
      <div class="answer"><b class="cnt" id="numAns" data-to="${ans}">0</b> <span>${esc(s.q.u || '')}</span></div>
      <div class="nline"><div class="axis"></div>${s.rows.map((r, i) => `<div class="npin ${r.rank === 0 ? 'win' : ''}" style="left:${x(r.v)}%;--row:${i % 3};--d:${(i * .08).toFixed(2)}s">${E.av(r.pid, 'sm')}<small>${fmt(r.v)}</small></div>`).join('')}
      <div class="ntrue" style="left:${x(ans)}%"><i></i></div></div>
      <div class="ntop">${s.rows.slice(0, 3).map(r => `<div class="nt">${E.chip(r.pid)} guessed <b>${fmt(r.v)}</b> <span class="muted">off by ${fmt(r.d)}</span> <b class="plus">+${fmt(s.res[r.pid].d)}</b></div>`).join('') || '<p class="muted">No guesses!</p>'}</div>
      ${s.q.f ? `<p class="fact">${esc(s.q.f)}</p>` : ''}</div>`;
  },
  after(E, s) { if (s.scr === 'numReveal') { const el = $('#numAns'); setTimeout(() => countUp(el, 0, +el.dataset.to, 1500), 200); } }
};

/* ================= 7. Emoji Decoder (typed answers) ================= */
// Every accepted spelling of an answer: the title, the title without brackets or punctuation tails, plus aliases.
function emojiAnswers(title) {
  const out = [title], base = title.replace(/\s*\(.*?\)\s*/g, ' ').trim();
  if (base !== title) out.push(base);
  const m = title.match(/\(([^)]+)\)/); if (m) out.push(m[1]);
  const cut = title.split(/[!?,:]/)[0].trim(); if (cut && cut !== title && cut.split(' ').length > 1) out.push(cut);
  if (typeof EMOJI_ALIAS !== 'undefined' && EMOJI_ALIAS[title]) out.push(...EMOJI_ALIAS[title].split('|'));
  return out;
}
function emojiMatch(guess, title) {
  const g = norm(guess).replace(/\bxmas\b/g, 'christmas'); if (!g) return 0;
  let best = 0;
  for (const a of emojiAnswers(title)) {
    const t = norm(a); if (!t) continue;
    if (t.length >= 4 && (` ${g} `).includes(` ${t} `)) return 2; // "it's hot hot hot" counts
    best = Math.max(best, matches(g, t));
    if (best === 2) return 2;
  }
  return best;
}
function emojiClue(title) {
  const words = norm(title.replace(/\s*\(.*?\)\s*/g, ' ')).split(' ').filter(Boolean);
  const first = title.replace(/^(the|a|an)\s+/i, '').trim()[0].toUpperCase();
  return `${words.length} ${words.length === 1 ? 'word' : 'words'} · starts with “${first}”`;
}
GAMES.emoji = {
  title: 'Emoji Decoder', tag: 'Guyanese things, soca, Christmas.', color: '#fee440',
  icon: ICON('<circle cx="32" cy="32" r="22"/><path d="M22 38c4 6 16 6 20 0"/><circle cx="24" cy="27" r="2" fill="currentColor"/><circle cx="40" cy="27" r="2" fill="currentColor"/>'),
  how: ['An emoji puzzle appears on the TV with a clue: what kind of thing it is.', 'Type your answer on your phone. Spelling doesn’t have to be perfect.', 'Stuck? A second clue pops up by itself halfway through: how many words and the first letter.', 'Everyone who gets it scores 500. No rush, no speed points.'],
  options: [
    { k: 'cats', label: 'Categories', multi: true, def: ['guyana', 'soca', 'xsongs', 'xmovies'], choices: [['guyana', 'Guyanese things'], ['soca', 'Caribbean songs'], ['xsongs', 'Christmas songs'], ['xmovies', 'Christmas movies'], ['movies', 'Movies'], ['songs', 'Pop songs'], ['tv', 'TV shows']] },
    { k: 'time', label: 'Answer time', def: 35, choices: [[25, '25 s'], [35, '35 s'], [45, '45 s']] }
  ],
  say: 'Emoji Decoder! Translate the hieroglyphics. Type what you think it is.',
  boardEvery: 6,
  start(E) { E.g.n = 0; this.advance(E); },
  advance(E) {
    const cats = E.opts.cats.filter(c => EMOJI[c]);
    const pool = cats.flatMap(c => EMOJI[c].map(x => [c, x]));
    const [cat, item] = E.bank('emoji', pool, 1)[0];
    E.g.n++;
    const kind = (typeof EMOJI_KIND !== 'undefined' && EMOJI_KIND[item[1]]) || EMOJI_NAMES[cat];
    const s = { scr: 'emo', big: item[0], answer: item[1], kind, clue2: emojiClue(item[1]), hint2: false, time: E.opts.time, label: `Puzzle ${E.g.n}`, nextLabel: 'Reveal now',
      ph: { scr: 'text', big: item[0], prompt: `It’s a ${kind}. What is it?`, max: 40, hint: 'Type your answer', clue: '' } };
    E.open(s);
    // the second clue arrives by itself, no penalty
    E.later(() => { s.hint2 = true; s.ph = { ...s.ph, clue: '💡 ' + s.clue2 }; E.sfx('pop'); E.changed(); }, Math.round(E.opts.time * 450));
  },
  tvKey(s) { return (s.hint2 ? 'h' : '') + (s.right ? s.right.length : ''); },
  validate(E, s, pid, d) { const t = String(d && d.text !== undefined ? d.text : d || '').trim().slice(0, 40); return t ? t : null; },
  close(E, s) {
    const right = [], close = [], wrong = [];
    for (const p of s.who) {
      const a = s.ans[p]; if (!a) { E.res(p, { ok: false, msg: `It was “${s.answer}”` }, s); continue; }
      const m = emojiMatch(a.v, s.answer);
      if (m === 2) { right.push(p); E.award(p, 500, s); E.stat(p, 'emoji'); E.res(p, { ok: true, msg: `Yes! “${s.answer}”` }, s); }
      else { (m === 1 ? close : wrong).push(p); E.res(p, { ok: false, msg: `It was “${s.answer}”. ${m === 1 ? 'So close! The host can still give it to you.' : ''}` }, s); }
    }
    E.show({ ...s, scr: 'emoReveal', nextLabel: 'Next puzzle', right, close, wrong, end: true, res: s.res, ph: null });
    E.sfx(right.length ? 'reveal' : 'bad');
    E.say(right.length ? `It was ${s.answer}! ${right.length === 1 ? E.name(right[0]) + ' got it.' : right.length + ' people got it.'}` : `Nobody! It was ${s.answer}.`);
    E.auto(9000);
  },
  // Host remote only: the answer during the puzzle, and buttons to accept near-misses after the reveal.
  secret(E, s) {
    if (!s || !s.answer) return null;
    if (s.scr === 'emo') {
      const typed = Object.entries(s.ans).map(([p, a]) => `${E.name(p)}: “${a.v}”${emojiMatch(a.v, s.answer) === 2 ? ' ✓' : ''}`).join(' · ');
      return { text: `Answer: “${s.answer}”. ${typed ? 'So far: ' + typed : 'No answers yet.'}` };
    }
    const miss = [...(s.close || []), ...(s.wrong || [])].filter(p => s.ans[p] && !s.right.includes(p));
    return { text: `Answer: “${s.answer}”. ${miss.length ? 'Tap a guess to count it as right (+500).' : 'Nothing to fix.'}`, acts: miss.slice(0, 10).map(p => ['ok:' + p, `✓ ${E.name(p)}: “${s.ans[p].v}”`]) };
  },
  hostAct(E, op) {
    const s = E.step; if (!s || s.scr !== 'emoReveal' || !op.startsWith('ok:')) return;
    const p = op.slice(3); if (!s.ans[p] || s.right.includes(p)) return;
    s.right.push(p); s.close = s.close.filter(x => x !== p); s.wrong = s.wrong.filter(x => x !== p);
    E.award(p, 500, s); E.stat(p, 'emoji'); E.res(p, { ok: true, msg: `The host gave it to you! “${s.answer}”` }, s);
    E.sfx('ding'); E.changed();
  },
  tv(E, s) {
    if (s.scr === 'emo') {
      const n = Object.keys(s.ans).length;
      return `<div class="q emo"><div class="cat">It’s a ${esc(s.kind)}</div><div class="qbig">${esc(s.big)}</div>
        <div class="eclue ${s.hint2 ? 'on' : ''}">${s.hint2 ? '💡 ' + esc(s.clue2) : 'Second clue coming soon…'}</div>
        <p class="muted big">Type your answer on your phone · <b>${n}</b> in</p></div>`;
    }
    const wrongShown = [...s.close, ...s.wrong].slice(0, 6);
    return `<div class="q reveal emo"><div class="qbig sm">${esc(s.big)}</div><h2 class="eans">${esc(s.answer)}</h2>
      <div class="gotit">${s.right.length ? 'Got it: ' + s.right.map(p => `<span class="pts">${E.av(p, 'sm')}+500</span>`).join('') : '<span class="muted">Nobody cracked it</span>'}</div>
      ${wrongShown.length ? `<div class="ewrong">${wrongShown.map(p => `<span>${E.av(p, 'sm')} “${esc(s.ans[p].v)}”</span>`).join('')}</div>` : ''}</div>`;
  }
};

/* ================= 8. Order Up ================= */
GAMES.order = {
  title: 'Order Up', tag: 'Put four things in the right order.', color: '#c77dff',
  icon: ICON('<rect x="10" y="10" width="20" height="10" rx="2"/><rect x="10" y="27" width="30" height="10" rx="2"/><rect x="10" y="44" width="44" height="10" rx="2"/>'),
  how: ['Four things appear, like movies or inventions.', 'Tap them on your phone in the right order, for example oldest to newest.', 'Points for every one in the right spot, plus a big bonus for a perfect order.'],
  options: [{ k: 'time', label: 'Answer time', def: 35, choices: [[25, '25 s'], [35, '35 s'], [45, '45 s']] }],
  say: 'Order Up! Put things in order. Easier said than done.',
  boardEvery: 5,
  start(E) { E.g.n = 0; this.advance(E); },
  advance(E) {
    const q = E.bank('order', ORDER, 1)[0]; E.g.n++;
    const shown = shuffle([0, 1, 2, 3]);
    E.open({ scr: 'ord', q, shown, time: E.opts.time, label: `Puzzle ${E.g.n}`,
      ph: { scr: 'order', prompt: q.q, items: shown.map(i => q.items[i][0]), lo: q.lo, hi: q.hi } });
  },
  validate(E, s, pid, d) { const o = d && d.order; return Array.isArray(o) && o.length === 4 && [0, 1, 2, 3].every(i => o.includes(i)) ? o.map(Number) : null; },
  close(E, s) {
    // player's order is a list of displayed indexes; convert to true indexes
    for (const [pid, a] of Object.entries(s.ans)) {
      const trueOrder = a.v.map(i => s.shown[i]);
      const right = trueOrder.filter((t, pos) => t === pos).length;
      let pts = right * 200;
      if (right === 4) pts += 400 + Math.round(300 * clamp(1 - a.t / s.total, 0, 1));
      E.award(pid, pts, s); a.right = right;
      E.res(pid, { ok: right === 4, msg: right === 4 ? 'Perfect order!' : `${right} of 4 in the right spot` }, s);
    }
    E.show({ ...s, scr: 'ordReveal', end: true, res: s.res, ph: null });
    E.sfx('reveal');
    const perfect = Object.values(s.ans).filter(a => a.right === 4).length;
    E.say(perfect ? `${perfect} perfect ${perfect === 1 ? 'answer' : 'answers'}!` : 'Nobody got it perfect!');
  },
  tv(E, s) {
    if (s.scr === 'ord') return `<div class="order"><h2 class="qprompt">${esc(s.q.q)}</h2><div class="olist">${s.shown.map((i, k) => `<div class="oitem" style="--i:${k}">${esc(s.q.items[i][0])}</div>`).join('')}</div><p class="muted">${esc(s.q.lo)} first, ${esc(s.q.hi.toLowerCase())} last</p></div>`;
    const perfect = Object.keys(s.ans).filter(p => s.ans[p].right === 4);
    return `<div class="order"><h2 class="qprompt small">${esc(s.q.q)}</h2><div class="olist reveal"><span class="olab">${esc(s.q.lo)}</span>${s.q.items.map((it, k) => `<div class="oitem" style="--i:${k}"><b>${k + 1}</b><span>${esc(it[0])}</span><em>${esc(it[1])}</em></div>`).join('')}<span class="olab">${esc(s.q.hi)}</span></div>
      <div class="gotit">${perfect.length ? 'Perfect: ' + perfect.map(p => `<span class="pts">${E.av(p, 'sm')}+${fmt(s.res[p].d)}</span>`).join('') : '<span class="muted">No perfect orders this time</span>'}</div></div>`;
  }
};

/* ================= 9. Crowd Pleaser ================= */
GAMES.crowd = {
  title: 'Crowd Pleaser', tag: 'Would you rather? Side with the majority.', color: '#3a86ff',
  icon: ICON('<circle cx="32" cy="32" r="22"/><path d="M32 10v44"/><path d="M18 30l4 4 6-8M40 26l8 8M48 26l-8 8"/>'),
  how: ['A “would you rather” question appears.', 'Pick a side on your phone.', 'Everyone on the bigger side scores. Lone wolves get roasted.'],
  options: [{ k: 'deck', label: 'Questions', def: 'mix', choices: [['mix', 'Mixed'], ['xmas', 'Holiday only'], ['spicy', 'Extra cheeky']] }],
  say: 'Crowd Pleaser! Do you think like the herd?',
  boardEvery: 6,
  start(E) { E.g.n = 0; this.advance(E); },
  advance(E) {
    const deck = E.opts.deck === 'xmas' ? WYR.xmas : E.opts.deck === 'spicy' ? WYR.spicy : WYR.xmas.concat(WYR.general, WYR.spicy);
    const q = E.bank('wyr-' + E.opts.deck, deck, 1)[0]; E.g.n++;
    E.open({ scr: 'wyr', q, time: 15, label: `Question ${E.g.n}`, ph: { scr: 'choice', prompt: 'Would you rather…', opts: q, two: true } });
  },
  validate(E, s, pid, d) { const i = +d; return i === 0 || i === 1 ? i : null; },
  close(E, s) {
    const votes = Object.fromEntries(Object.entries(s.ans).map(([p, a]) => [p, a.v]));
    const c = [0, 1].map(i => Object.values(votes).filter(v => v === i).length), n = c[0] + c[1];
    const maj = c[0] === c[1] ? -1 : c[0] > c[1] ? 0 : 1;
    for (const [p, v] of Object.entries(votes)) {
      if (maj === -1 || v === maj) { E.award(p, maj === -1 ? 250 : 400, s); E.res(p, { ok: true, msg: maj === -1 ? 'Dead even split!' : 'You’re with the crowd' }, s); }
      else E.res(p, { ok: false, msg: c[v] === 1 && n >= 4 ? 'Lone wolf! Nobody agrees with you' : 'You’re in the minority' }, s);
    }
    const lone = n >= 4 ? [0, 1].find(i => c[i] === 1) : undefined;
    E.show({ ...s, scr: 'wyrReveal', votes, c, maj, lone, end: true, res: s.res, ph: null });
    E.sfx('reveal');
    if (lone !== undefined) { const p = Object.keys(votes).find(x => votes[x] === lone); E.say(`${E.name(p)}, you are all alone on this one.`); }
    else if (maj === -1) E.say('A perfect split!');
  },
  tv(E, s) {
    const reveal = s.scr === 'wyrReveal', n = reveal ? Math.max(1, s.c[0] + s.c[1]) : 1;
    return `<div class="wyr"><h2 class="wyrh">Would you rather…</h2><div class="wyrsides">${s.q.map((t, i) => `${i ? '<div class="or">or</div>' : ''}<div class="side s${i} ${reveal ? (s.maj === -1 || s.maj === i ? 'win' : 'lose') : ''}" style="--tc:${TILE[i ? 3 : 0].c}">
      <div class="st">${esc(t)}</div>${reveal ? `<div class="pct">${Math.round(s.c[i] / n * 100)}%</div><div class="sav">${Object.keys(s.votes).filter(p => s.votes[p] === i).map(p => E.av(p, 'sm')).join('')}</div>${s.lone === i ? '<div class="lone">Lone wolf</div>' : ''}` : ''}</div>`).join('')}</div>
      ${reveal ? `<div class="split"><i style="width:${(s.c[0] / n * 100).toFixed(1)}%"></i></div>` : ''}</div>`;
  }
};

/* ================= 10. Most Likely To ================= */
GAMES.likely = {
  title: 'Most Likely To', tag: 'Vote for who fits. Face the music.', color: '#ff5a5f',
  icon: ICON('<path d="M14 46l6-26 12 14 12-14 6 26z"/><path d="M14 52h36"/><circle cx="20" cy="18" r="3"/><circle cx="32" cy="30" r="0"/><circle cx="44" cy="18" r="3"/>'),
  how: ['A “who’s most likely to…” prompt appears.', 'Vote for anyone in the room except yourself.', 'Vote with the majority to score. The winner gets the title, for better or worse.'],
  options: [{ k: 'deck', label: 'Prompts', def: 'mix', choices: [['mix', 'Mixed'], ['xmas', 'Holiday only'], ['spicy', 'Extra cheeky']] }],
  say: 'Most Likely To! Friendships will be tested.',
  boardEvery: 5,
  start(E) { E.g.n = 0; E.g.titles = []; this.advance(E); },
  advance(E) {
    const ps = E.players();
    if (ps.length < 3) return E.show({ scr: 'lwait', label: 'Need 3+ players' });
    const deck = E.opts.deck === 'xmas' ? MLT.xmas : E.opts.deck === 'spicy' ? MLT.spicy : MLT.xmas.concat(MLT.general, MLT.spicy);
    const q = E.bank('mlt-' + E.opts.deck, deck, 1)[0]; E.g.n++;
    const cands = ps.map(p => p.pid);
    E.open({ scr: 'mlt', q, cands, time: 20, label: `Prompt ${E.g.n}` });
  },
  validate(E, s, pid, d) { const v = String(d); return s.cands.includes(v) && v !== pid ? v : null; },
  phone(E, s, pid) {
    if (s.scr === 'mlt' && s.mode === 'input') return { scr: 'pick', prompt: `Who is most likely to ${s.q}?`, people: s.cands.filter(p => p !== pid).map(p => ({ pid: p, name: E.name(p), av: E.p(p).av, col: E.p(p).col })), answered: s.ans[pid] ? s.ans[pid].v : null };
    return null;
  },
  close(E, s) {
    const votes = Object.fromEntries(Object.entries(s.ans).map(([p, a]) => [p, a.v]));
    const tally = {}; Object.values(votes).forEach(v => tally[v] = (tally[v] || 0) + 1);
    const top = Math.max(0, ...Object.values(tally)), winners = Object.keys(tally).filter(p => tally[p] === top);
    for (const [p, v] of Object.entries(votes)) {
      if (winners.includes(v)) { E.award(p, 300, s); E.res(p, { ok: true, msg: 'You voted with the room' }, s); }
      else E.res(p, { ok: false, msg: 'The room disagreed' }, s);
    }
    winners.forEach(w => E.res(w, { msg: `The room says it’s YOU (${top} votes)` }, s));
    if (winners.length) E.g.titles.push({ q: s.q, w: winners });
    const rows = Object.keys(tally).sort((a, b) => tally[b] - tally[a]).map(p => ({ p, n: tally[p], voters: Object.keys(votes).filter(x => votes[x] === p) }));
    E.show({ ...s, scr: 'mltReveal', rows, top, winners, end: true, res: s.res, ph: null });
    E.sfx('drumroll');
    if (winners.length) E.later(() => { E.say(`The room has spoken. Most likely to ${s.q}: ${winners.map(E.name).join(' and ')}!`); E.sfx('cheer'); }, 1700);
  },
  tv(E, s) {
    if (s.scr === 'lwait') return `<div class="center"><h2>Most Likely To needs at least 3 players</h2></div>`;
    if (s.scr === 'mlt') return `<div class="mlt"><h2 class="qprompt"><small>Who is most likely to…</small>${esc(s.q)}?</h2><div class="cands">${s.cands.map((p, i) => `<div class="cand" style="--i:${i}">${E.av(p)}<span>${esc(E.name(p))}</span></div>`).join('')}</div></div>`;
    return `<div class="mlt reveal"><h2 class="qprompt small"><small>Most likely to…</small>${esc(s.q)}</h2>
      ${s.winners.length ? `<div class="crown">${s.winners.map(p => `<div class="cw">${E.av(p, 'xl')}<b>${esc(E.name(p))}</b></div>`).join('')}</div>` : '<p>No votes!</p>'}
      <div class="mrows">${s.rows.slice(0, 6).map((r, i) => `<div class="mrow" style="--i:${i}">${E.chip(r.p)}<span class="bar"><i style="--w:${(r.n / s.top * 100).toFixed(0)}%"></i></span><b>${r.n}</b><span class="mv">${r.voters.map(v => E.av(v, 'xs')).join('')}</span></div>`).join('')}</div></div>`;
  },
  awards(E) {
    const t = (E.g.titles || []).slice(-8);
    return t.length ? `<div class="titles"><h3>Tonight’s titles</h3>${t.map(x => `<div class="ti"><span>Most likely to ${esc(x.q)}</span>${x.w.map(p => E.chip(p)).join('')}</div>`).join('')}</div>` : '';
  }
};

/* ================= 11. Karaoke Judges ================= */
const KCOMMENTS = [[9.5, ['Call the record label.', 'The angels are jealous.', 'Somebody get this person a world tour.']], [8, ['Genuinely impressive.', 'The crowd loved it.', 'Encore! Encore!']], [6.5, ['Solid performance.', 'Respectable. Very respectable.', 'You had your moments.']], [5, ['Brave. Very brave.', 'The confidence carried it.', 'It was certainly… a performance.']], [0, ['The neighbors have filed a complaint.', 'Bold choices were made.', 'We’ll always remember this. Unfortunately.']]];
GAMES.karaoke = {
  title: 'Karaoke Judges', tag: 'Someone sings. Everyone judges.', color: '#f15bb5',
  icon: ICON('<circle cx="40" cy="20" r="10"/><path d="M33 27L14 50l4 4 23-19"/><path d="M36 16l8 8"/>'),
  how: ['Pick a singer on the TV, or spin for a random one with a suggested song.', 'While they sing, everyone taps Cheer and sends reactions that fly across the TV.', 'When the song ends, press Next. Everyone’s scores are averaged, and the singer earns points.'],
  options: [],
  say: 'Karaoke Judges! Grab the mic. Your friends will be gentle. Probably.',
  boardEvery: 1000,
  start(E) { E.g.sung = []; this.choose(E); },
  choose(E) { E.show({ scr: 'kchoose', label: 'Pick a singer', nextLabel: 'Spin for a singer', song: null }); },
  advance(E) {
    const s = E.step;
    if (s.scr === 'kchoose') { // spin
      const ps = E.players().map(p => p.pid); if (!ps.length) return;
      const fresh = ps.filter(p => !E.g.sung.some(x => x.pid === p));
      const singer = pick(fresh.length ? fresh : ps), song = pick(KSONGS);
      E.sfx('drumroll');
      E.show({ scr: 'kspin', singer, song, label: 'The wheel has chosen', nextLabel: 'Start singing' });
      E.later(() => E.say(`${E.name(singer)}! You're singing ${song.split(' — ')[0]}!`), 1600);
      return;
    }
    if (s.scr === 'kspin') return this.sing(E, s.singer, s.song);
    this.choose(E);
  },
  click(E, s, ds) {
    if (s.scr === 'kchoose' && ds.singer && E.p(ds.singer)) { E.sfx('pop'); this.sing(E, ds.singer, null); }
  },
  sing(E, singer, song) {
    const who = E.players().map(p => p.pid).filter(p => p !== singer);
    E.open({ scr: 'ksing', singer, song, who, time: 900, timer: false, music: false, cheers: 0, heat: 0, scores: {}, rx: [], label: `Now singing: ${E.name(singer)}`, nextLabel: 'Song’s over',
      doneCheck: () => false, waitMsg: 'Sing your heart out!' });
    E.say(`Put your hands together for ${E.name(singer)}!`); E.sfx('cheer');
  },
  accept() { return false; },
  live(E, s, pid, d) {
    if (s.scr !== 'ksing' || pid === s.singer || !d) return;
    if (d.k === 'cheer') { s.cheers++; s.heat = Math.min(100, s.heat + 6); KJ.bump(s); }
    else if (d.k === 'rx' && ['👏', '🔥', '😂', '❤️', '🎄', '😱'].includes(d.e)) { KJ.float(d.e, E.p(pid)); }
    else if (d.k === 'score') { const n = +d.n; if (n >= 1 && n <= 10) { s.scores[pid] = n; KJ.count(E, s); } }
  },
  phone(E, s, pid) {
    if (s.scr === 'ksing' && s.mode === 'input') return pid === s.singer ? { scr: 'wait', title: 'You’re on!', sub: 'Sing your heart out. The judges are watching.' } : { scr: 'judge', singer: E.name(s.singer) };
    if (s.scr === 'kchoose' || s.scr === 'kspin') return { scr: 'wait', title: s.scr === 'kspin' ? `${E.name(s.singer)} is up!` : 'Who’s singing next?', sub: 'Volunteers, tell the host!' };
    return null;
  },
  close(E, s) {
    const vals = Object.values(s.scores), avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
    const pts = Math.round(avg * 100) + Math.min(500, s.cheers * 5);
    E.award(s.singer, pts, s);
    const cm = pick(KCOMMENTS.find(([m]) => avg >= m)[1]);
    E.res(s.singer, { ok: avg >= 7, msg: `Judges gave you ${avg.toFixed(1)}. ${cm}` }, s);
    E.g.sung.push({ pid: s.singer, avg, song: s.song });
    E.show({ ...s, scr: 'kres', avg, n: vals.length, cm, pts, end: true, res: s.res, nextLabel: 'Next singer' });
    E.sfx('drumroll'); E.later(() => { E.say(`${avg.toFixed(1)}! ${cm}`); if (avg >= 8) FX.confetti(200); E.sfx('cheer'); }, 1600);
  },
  standings(E) {
    const best = {}; (E.g.sung || []).forEach(x => { if (!best[x.pid] || x.avg > best[x.pid].avg) best[x.pid] = x; });
    const rows = Object.values(best).sort((a, b) => b.avg - a.avg).slice(0, 6);
    return rows.length ? `<div class="kstand"><h3>Top performances</h3>${rows.map((r, i) => `<div class="ks">${i + 1}. ${E.chip(r.pid)} <b>${r.avg.toFixed(1)}</b></div>`).join('')}</div>` : '';
  },
  tv(E, s) {
    if (s.scr === 'kchoose') return `<div class="kar"><h2 class="qprompt">Who’s singing next?</h2><p class="muted">Click a name, or press Next to spin for a random singer and song.</p><div class="cands">${E.players().map(p => `<button class="cand pickable" data-gact="1" data-singer="${esc(p.pid)}">${E.av(p.pid)}<span>${esc(p.name)}</span>${E.g.sung.some(x => x.pid === p.pid) ? '<em>sang</em>' : ''}</button>`).join('')}</div>${this.standings(E)}</div>`;
    if (s.scr === 'kspin') return `<div class="kar center"><div class="spin">${E.av(s.singer, 'xl')}</div><h2 class="kname">${esc(E.name(s.singer))}</h2><p class="ksong">${esc(s.song)}</p><p class="muted">Find it on YouTube by searching the song name plus “karaoke”.</p></div>`;
    if (s.scr === 'ksing') return `<div class="kar sing"><div class="stagelights"></div><div class="now"><small>Now singing</small>${E.av(s.singer, 'xl')}<h2 class="kname">${esc(E.name(s.singer))}</h2>${s.song ? `<p class="ksong">${esc(s.song)}</p>` : ''}</div>
      <div class="meter"><div class="mfill" id="mfill"></div><span>Crowd meter</span></div><div class="kcount" id="kcount"></div><div id="rx"></div></div>`;
    return `<div class="kar center"><small class="muted">The judges have scored</small>${E.av(s.singer, 'xl')}<h2 class="kname">${esc(E.name(s.singer))}</h2><div class="kscore" id="kscore" data-v="${s.avg.toFixed(1)}">0.0</div><p class="kcm">“${esc(s.cm)}”</p><p class="muted">${s.n} judges · ${s.cheers} cheers · <b>+${fmt(s.pts)}</b> points</p></div>`;
  },
  after(E, s) {
    if (s.scr === 'ksing') KJ.loop(s);
    if (s.scr === 'kres') { const el = $('#kscore'); const v = +el.dataset.v, t0 = performance.now(); const f = n => { const k = Math.min(1, (n - t0) / 1600); el.textContent = (v * (1 - (1 - k) ** 3)).toFixed(1); if (k < 1) requestAnimationFrame(f); }; setTimeout(() => requestAnimationFrame(f), 200); }
  }
};
const KJ = {
  bump(s) { const m = $('#mfill'); if (m) m.style.height = s.heat + '%'; if (s.heat > 90) AU.sfx('clap'); },
  loop(s) { const id = s.id; const t = setInterval(() => { if (!E.step || E.step.id !== id) return clearInterval(t); s.heat = Math.max(0, s.heat * .94 - .5); const m = $('#mfill'); if (m) m.style.height = s.heat + '%'; }, 200); KJ.count(E, s); },
  count(E, s) { const el = $('#kcount'); if (el) el.textContent = `${Object.keys(s.scores).length} of ${s.who.length} judges have scored`; },
  float(e, p) {
    const box = $('#rx'); if (!box) return;
    const d = document.createElement('div'); d.className = 'rxf'; d.textContent = e;
    d.style.left = (10 + Math.random() * 80) + '%'; d.style.setProperty('--dx', ((Math.random() - .5) * 120) + 'px');
    box.append(d); setTimeout(() => d.remove(), 3000);
  }
};
