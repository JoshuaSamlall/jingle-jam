/* Jingle Jam Live — Survey Seh! A Guyanese survey-board game show for 3 teams.
   The boards come from the room's own answers when enough people answer; otherwise from the classic boards below. */
'use strict';
// Classic boards: [answer (aliases after |), points]. Made by us, not a real poll: the TV calls them "classic boards".
const SEH_BANK = [
  { q: 'Something you’ll find in every Guyanese kitchen', a: [['Pepper sauce|pepper|wiri wiri|hot sauce', 28], ['Curry powder|curry|masala', 20], ['Rice', 16], ['Cassareep', 12], ['Tawa|tawah|roti pan|baking stone', 9], ['Coconut|coconut milk|coconuts', 7]] },
  { q: 'Something a Guyanese mother threatens you with', a: [['Belt|leather|licks|beating|cut your tail', 32], ['Slipper|chappal|shoe|slippers', 22], ['Wooden spoon|spoon|pot spoon|dabla', 15], ['Tamarind whip|tamarind|whip|switch|stick', 12], ['Telling your father|father|dad|daddy|wait till your father', 10], ['No dinner|no food|dinner|food', 5]] },
  { q: 'An excuse for Guyanese time', a: [['Traffic|traffic jam', 30], ['Rain|raining|flood|flooding', 22], ['Light gone|blackout|power cut|gpl|no light', 15], ['Minibus|bus|no bus|waiting on bus', 12], ['Overslept|sleep|slept|woke up late', 10], ['Getting ready|dressing|ironing|bathing', 6]] },
  { q: 'A must-have at a Guyanese Christmas', a: [['Pepperpot|pepper pot', 30], ['Black cake|fruit cake|cake', 25], ['Garlic pork|pork', 15], ['Sorrel|sorrel drink', 12], ['Ginger beer|ginger', 8], ['Ham|christmas ham', 6]] },
  { q: 'Something you see on a minibus', a: [['Loud music|music|speakers|sound system|boom box', 30], ['Lights|neon lights|led|neon', 18], ['Stickers|sticker|decals', 15], ['Conductor|bus boy|wuk man', 12], ['Name on the windscreen|name|windshield|windscreen', 10], ['TV screen|tv|screen|television', 6]] },
  { q: 'A reason the light gone', a: [['GPL|guyana power|power company', 35], ['Load shedding|shedding|scheduled outage', 20], ['Didn’t pay the bill|bill|didnt pay|cut off|disconnected', 14], ['Transformer blow|transformer|transformer blew', 12], ['Car hit the light pole|pole|light pole|accident', 10], ['Power station breakdown|power station|plant down|generator|engine down', 9]] },
  { q: 'Something people bring back from New York', a: [['Barrel|barrels', 30], ['Clothes|clothing|shoes|sneakers|jeans', 22], ['Electronics|phone|iphone|tv|laptop', 12], ['Corned beef|canned food|tin food|tins', 10], ['Perfume|cologne|spray', 8], ['Vitamins|medicine|tylenol|pills', 6]] },
  { q: 'A Guyanese breakfast', a: [['Bake and saltfish|bake|saltfish|fried bake', 30], ['Roti and curry|roti', 18], ['Bread and cheese|cheese|bread|plait bread', 14], ['Eggs|egg|fried egg|boiled egg', 12], ['Porridge|cornmeal porridge|plantain porridge|oats', 10], ['Tea|bush tea|cocoa tea|coffee', 8]] },
  { q: 'Something you do on the Seawall', a: [['Lime|liming|hang out|chill|vibes', 30], ['Walk|jog|run|exercise|walking', 20], ['Eat|coconut water|snacks|nuts|channa', 14], ['Drink|beer|rum|banks beer', 12], ['Watch the sunset|sunset|sea|view|breeze', 10], ['Kiss|romance|couples|make out|date', 8]] },
  { q: 'A Guyanese snack', a: [['Plantain chips|chips|plantain', 26], ['Chicken foot|chicken feet', 18], ['Pine tart|pine tarts|pineapple tart', 14], ['Cheese roll|cheese rolls', 12], ['Salara|red cake|coconut roll', 10], ['Tamarind ball|tamarind balls', 8]] },
  { q: 'A place Guyanese people go for a holiday at home', a: [['Kaieteur|kaieteur falls', 28], ['Lethem|rupununi|interior', 15], ['Bartica', 14], ['Linden', 12], ['Berbice|new amsterdam', 10], ['Lake Mainstay|mainstay', 9]] },
  { q: 'Something you hear at a Guyanese wedding', a: [['Chutney music|chutney|music', 26], ['Speeches|speech|toast', 16], ['Rum|alcohol|drinks', 14], ['Seven curry|curry|food', 12], ['Tassa drums|tassa|drums', 10], ['Firecrackers|fireworks|crackers', 8]] },
  { q: 'An excuse for not paying back money', a: [['I get paid Friday|friday|payday|pay day|salary|month end', 30], ['I forgot|forgot|forget', 20], ['No money|broke|bruk', 16], ['Bank closed|bank|atm', 10], ['Cash grant late|cash grant|grant', 10], ['Phone dead|phone|didnt see the message', 6]] },
  { q: 'Something Guyanese people put pepper in', a: [['Everything|all|all food', 30], ['Fried rice|rice', 14], ['Chow mein|chowmein', 12], ['Soup', 12], ['Metemgee|mettagee|metagee', 10], ['Mango sour|sour|achar|fruit', 10]] },
  { q: 'Something every Guyanese house has', a: [['Hammock|hamock', 25], ['Plastic on the furniture|plastic|plastic cover', 15], ['Picture of Jesus|jesus|cross|bible', 14], ['Water tank|black tank|tank', 12], ['Burglar bars|bars|grill|grills', 12], ['Bottle of rum|rum|el dorado', 10]] },
  { q: 'Something you’d find at Stabroek Market', a: [['Fish|fish market', 25], ['Vendors|vendor|hustlers|sellers', 18], ['The clock|clock|clock tower', 15], ['Pickpockets|thief|tiefman|pickpocket', 12], ['Fruits and greens|fruit|fruits|vegetables|greens', 12], ['Minibuses|bus|buses|minibus', 10]] },
  { q: 'Something people do when the light gone', a: [['Light a candle|candle|candles|flashlight|torch', 30], ['Cuss GPL|curse|complain|cuss|cursing', 20], ['Go outside|sit outside|outside|fresh air', 14], ['Sleep|go to bed|bed', 12], ['Start the generator|generator', 10], ['Check their phone|phone|social media', 6]] },
  { q: 'A kind of Guyanese curry', a: [['Chicken|chicken curry', 30], ['Duck|duck curry', 20], ['Goat|mutton|goat curry', 18], ['Shrimp|prawns|shrimps', 12], ['Fish|fish curry|gilbaka|hassa', 8], ['Aloo|potato|channa|chickpea', 6]] },
  { q: 'Something Guyanese people say about the oil money', a: [['Where my share|where is it|my share|where mine|where de money', 30], ['Cash grant|grant|grants', 20], ['Roads and bridges|roads|bridge|infrastructure|highway', 15], ['Jobs|employment|work', 12], ['Prices going up|prices|cost of living|expensive', 10], ['Exxon|exxonmobil', 7]] },
  { q: 'Something you need for a Guyanese cook-up', a: [['Rice', 28], ['Black-eye peas|peas|blackeye|black eye peas|beans', 22], ['Coconut milk|coconut|coconut cream', 18], ['Salt meat|meat|beef|pigtail|chicken', 14], ['Thyme|herbs|seasoning|green seasoning', 8], ['Pepper|wiri wiri', 6]] },
  { q: 'A popular Guyanese drink', a: [['Rum|el dorado|xm|white rum', 30], ['Banks beer|beer|banks', 20], ['Mauby', 16], ['Sorrel', 12], ['Coconut water|coconut', 10], ['Swank|lime juice|lemonade|fly', 8]] },
];
const SEH_PTS = 4; // each team member gets the round bank x 4 (a full 100-point board = 400 each)
// Pure payout rule, unit-tested. Normal: clear = bank; strikes -> best steal takes bank (+ its tile); no steal = control keeps bank.
// Double Down: clear = bank x 2; strikes + steal = stealer takes bank; strikes + no steal = control gets 0 (lost the bet).
function sehPayout({ bank, dd, cleared, stealTeam, stealPts, ctrl }) {
  bank = Math.max(0, Math.round(+bank || 0)); stealPts = Math.max(0, Math.round(+stealPts || 0));
  if (cleared) return { team: ctrl, pts: dd ? bank * 2 : bank, why: dd ? 'double' : 'clear' };
  if (stealTeam !== null && stealTeam !== undefined) return { team: stealTeam, pts: bank + stealPts, why: 'steal' };
  return dd ? { team: ctrl, pts: 0, why: 'ddlost' } : { team: ctrl, pts: bank, why: 'kept' };
}
// Which board answer does a guess hit? Returns the index or -1.
function sehHit(board, guess) {
  const g = String(guess || '').trim(); if (!g) return -1;
  let best = -1;
  // check each spelling on its own: matches() stops at the first 'close' one
  board.a.forEach((x, i) => { if (best < 0 && (x.t + '|' + (x.al || '')).split('|').filter(Boolean).some(t => matches(g, t) === 2)) best = i; });
  return best;
}
// Build a board from the room's answers to one prompt. Answers that match a classic answer join it; the rest cluster by spelling.
function sehRoomBoard(seed, answers) {
  const list = answers.map(a => String(a || '').replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 60);
  if (list.length < 5) return null;
  const cl = [];
  for (const a of list) {
    let c = null;
    const si = seed.a.findIndex(([t]) => t.split('|').some(x => matches(a, x) === 2));
    if (si >= 0) c = cl.find(x => x.si === si) || (cl.push({ si, t: seed.a[si][0].split('|')[0], al: seed.a[si][0], n: 0, raw: {} }), cl[cl.length - 1]);
    else c = cl.find(x => x.si < 0 && x.al.split('|').some(y => matches(a, y) === 2)) || (cl.push({ si: -1, t: a, al: a, n: 0, raw: {} }), cl[cl.length - 1]);
    c.n++; const k = a.toLowerCase(); c.raw[k] = (c.raw[k] || 0) + 1; if (c.si < 0) c.al = Object.keys(c.raw).join('|');
  }
  cl.sort((x, y) => y.n - x.n);
  if (cl.length < 4 || cl[0].n < 2) return null; // too spread out to make a fun board
  const top = cl.slice(0, 6);
  return { q: seed.q, room: true, n: list.length, a: top.map(c => {
    const label = c.si >= 0 ? c.t : Object.entries(c.raw).sort((a, b) => b[1] - a[1])[0][0];
    return { t: label.charAt(0).toUpperCase() + label.slice(1, 28), al: c.al, pts: Math.max(1, Math.round(100 * c.n / list.length)) };
  }) };
}
const sehSeedBoard = seed => ({ q: seed.q, room: false, a: seed.a.map(([t, p]) => ({ t: t.split('|')[0], al: t, pts: p })) });

GAMES.seh = {
  title: 'Survey Seh!', tag: 'Guyanese survey board. 3 teams.', color: '#f72585', min: 3,
  icon: ICON('<rect x="8" y="10" width="48" height="36" rx="4"/><path d="M8 22h48M8 34h48M32 10v36"/><path d="M24 54h16"/>'),
  how: ['First, everybody secretly answers a few survey questions on their phone. The boards are built from YOUR answers.',
    'Face-off: one player from each team types a guess at the same time. The most popular answer wins control.',
    'The team in control answers one by one on their own phones. Three wrong answers and the other teams get one secret steal.',
    'Watch out for curveballs: Double Down, the Minibus Swap… and if the light gone, it’s part of the game!'],
  example: '“Something you’ll find in every Guyanese kitchen.” You type “pepper sauce”. It’s the #1 answer, so your team takes control.',
  options: [{ k: 'rounds', label: 'Rounds', def: 4, choices: [[3, '3'], [4, '4'], [5, '5']] }, { k: 'survey', label: 'Boards from', def: 1, choices: [[1, 'This room’s answers'], [0, 'Classic boards only']] }],
  say: 'Survey Seh! Three teams, one board. What did the survey say?',
  boardEvery: 999,
  start(E) {
    const all = E.all();
    E.g.team = {}; all.forEach((p, i) => E.g.team[p.pid] = p.team !== undefined && p.team !== null ? p.team : i % 3);
    E.g.teams = [0, 1, 2].filter(t => all.some(p => E.g.team[p.pid] === t));
    E.g.R = E.opts.rounds || 4; E.g.round = 0; E.g.rot = {}; E.g.tot = {}; E.g.face = 0;
    E.g.qs = E.bank('seh', SEH_BANK.map((_, i) => i), E.g.R);
    // Curveballs: each at most once a game, in a random round (never the first for the swap and the blackout).
    const r2 = () => 2 + Math.floor(Math.random() * Math.max(1, E.g.R - 1));
    E.g.swapRound = E.g.teams.length >= 2 && Math.random() < .65 ? r2() : 0;
    E.g.boRound = Math.random() < .7 ? r2() : 0;
    E.g.ddRound = 1 + Math.floor(Math.random() * E.g.R); E.g.boDone = false;
    if (E.opts.survey && all.length >= 5) {
      const qs = E.g.qs.map(i => SEH_BANK[i].q);
      E.open({ scr: 'sehSurvey', time: 40 + qs.length * 15, label: 'Secret survey', music: 'think',
        ph: { scr: 'texts', prompt: 'Secret survey! First thing that comes to mind:', hint: 'One or two words each. Nobody sees who said what.', fields: qs, max: 30 } });
    } else { E.g.boards = E.g.qs.map(i => sehSeedBoard(SEH_BANK[i])); this.round(E); }
  },
  validate(E, s, pid, d) {
    if (s.scr === 'sehSurvey') { const a = Array.isArray(d) ? d : d && (d.texts || d.a); return Array.isArray(a) ? a.slice(0, 6).map(x => String(x || '').slice(0, 30)) : null; }
    if (s.scr === 'sehDD') { const i = +d; return i === 0 || i === 1 ? i : null; }
    const t = String(d && typeof d === 'object' ? (d.text ?? d.t ?? '') : d || '').replace(/\s+/g, ' ').trim().slice(0, 40); return t ? t : null;
  },
  teamName(E, t) { const T = teamInfo(E.st, t); return T ? T.n : 'Team ' + (t + 1); },
  tm(E, t) { return E.all().filter(p => (E.g.rt || E.g.team)[p.pid] === t).map(p => p.pid); },
  nextOf(E, t) { const m = this.tm(E, t); if (!m.length) return null; const i = E.g.rot[t] = ((E.g.rot[t] ?? -1) + 1) % m.length; return m[i]; },
  round(E) {
    const g = E.g;
    if (g.round >= g.R) return E.finish();
    g.round++;
    g.b = g.boards[g.round - 1]; g.open = g.b.a.map(() => false); g.bank = 0; g.strikes = 0; g.dd = false; g.ctrl = null; g.turns = 0; g.blackout = false; g.last = null;
    g.rt = { ...g.team }; g.swap = null;
    if (g.round === g.swapRound) {
      const ok = g.teams.filter(t => this.tm(E, t).length >= 2);
      if (ok.length >= 2) { const [ta, tb] = shuffle(ok).slice(0, 2), pa = pick(this.tm(E, ta)), pb = pick(this.tm(E, tb)); g.rt[pa] = tb; g.rt[pb] = ta; g.swap = { pa, pb, ta, tb }; }
    }
    if (g.round === g.boRound) g.boAt = 2 + Math.floor(Math.random() * 3); // blackout on this round's 2nd-4th answer
    E.show({ scr: 'sehIntro', label: `Round ${g.round} of ${g.R}`, nextLabel: 'Face-off!' });
    E.sfx('fanfare');
    E.later(() => E.say(`Round ${g.round}. ${g.b.room ? 'We surveyed this room.' : 'Classic board.'} ${g.b.q}.`), 600);
    if (g.swap) E.later(() => { E.sfx('boom'); E.say(`Minibus swap! Small up yourself! ${E.name(g.swap.pa)} and ${E.name(g.swap.pb)}, switch a people! Just for this round.`); }, 4200);
    E.auto(g.swap ? 12000 : 8000);
  },
  faceoff(E) {
    const g = E.g, who = g.teams.map(t => this.nextOf(E, t)).filter(Boolean);
    g.facers = who;
    E.open({ scr: 'sehFace', time: 25, who, label: `Round ${g.round} · Face-off`, nextLabel: 'Close answers', music: 'think',
      ph: { scr: 'text', prompt: g.b.q, big: '⚡ Face-off!', hint: 'Your best guess', max: 30 } });
    E.say(`Face-off! ${who.map(p => E.name(p)).join(', ')}. Type your answer.`);
  },
  turn(E) {
    const g = E.g, p = this.nextOf(E, g.ctrl); if (!p) return this.settle(E);
    g.turns++;
    g.blackout = !g.boDone && g.boAt && g.turns === g.boAt; if (g.blackout) g.boDone = true;
    E.open({ scr: 'sehTurn', time: 25, who: [p], answerer: p, label: `Round ${g.round} · ${this.teamName(E, g.ctrl)}`, nextLabel: 'Close answer', music: false,
      ph: { scr: 'text', prompt: g.b.q, big: g.blackout ? '🔦 Light gone! Remember the board!' : `Strikes: ${'❌'.repeat(g.strikes) || 'none'}`, hint: 'Your answer', max: 30 } });
    if (g.blackout) { E.sfx('boom'); E.say('Light gone! Don’t worry, this is part of the game. Remember what’s on the board!'); }
    else E.say(`${E.name(p)}, your answer.`);
  },
  steal(E) {
    const g = E.g, who = g.teams.filter(t => t !== g.ctrl).map(t => this.nextOf(E, t)).filter(Boolean);
    if (!who.length) return this.settle(E);
    E.open({ scr: 'sehSteal', time: 25, who, label: `Round ${g.round} · Steal!`, nextLabel: 'Close steals', music: 'think',
      ph: { scr: 'text', prompt: g.b.q, big: '🕵🏾 Steal! One secret guess', hint: 'Pick an answer still hidden', max: 30 } });
    E.say(`Three strikes! ${who.map(p => this.teamName(E, g.rt[p])).join(' and ')}, one secret steal each.`);
  },
  advance(E) {
    const s = E.step, g = E.g;
    if (!s) return;
    if (s.scr === 'sehSurveyed') return this.round(E);
    if (s.scr === 'sehIntro') return this.faceoff(E);
    if (s.scr === 'sehFaceRes') {
      if (g.open.every(Boolean)) return this.settle(E, true);
      if (g.round === g.ddRound && g.ctrl !== null) { // Double Down offer to the face-off winner
        const cap = g.capt;
        return E.open({ scr: 'sehDD', time: 15, who: [cap], label: `Round ${g.round} · Double Down?`, nextLabel: 'Close', music: 'think',
          ph: { scr: 'choice', prompt: `Double Down? Clear the board = DOUBLE points. Three strikes and nobody steals = ZERO.`, opts: ['🎲 Double Down!', '🙂 Play it safe'] } });
      }
      return this.turn(E);
    }
    if (s.scr === 'sehDDRes') return this.turn(E);
    if (s.scr === 'sehTurnRes') {
      if (g.open.every(Boolean)) return this.settle(E, true);
      if (g.strikes >= 3) return this.steal(E);
      return this.turn(E);
    }
    if (s.scr === 'sehEnd') return this.round(E);
  },
  close(E, s) {
    const g = E.g;
    if (s.scr === 'sehSurvey') {
      g.boards = g.qs.map((qi, k) => sehRoomBoard(SEH_BANK[qi], Object.values(s.ans).map(a => (a.v || [])[k])) || sehSeedBoard(SEH_BANK[qi]));
      E.show({ scr: 'sehSurveyed', label: 'Survey done', nextLabel: 'Round 1', rooms: g.boards.filter(b => b.room).length });
      E.say(`The survey is in! ${g.boards.filter(b => b.room).length} of the boards come from you.`);
      E.auto(5000);
      return;
    }
    if (s.scr === 'sehFace') {
      const hits = g.facers.map(p => ({ p, t: g.rt[p], v: s.ans[p] ? s.ans[p].v : '', i: s.ans[p] ? sehHit(g.b, s.ans[p].v) : -1 })).map(x => ({ ...x, pts: x.i >= 0 ? g.b.a[x.i].pts : -1 }));
      const newly = [];
      hits.forEach(x => { if (x.i >= 0 && !g.open[x.i]) { g.open[x.i] = true; g.bank += g.b.a[x.i].pts; newly.push(x.i); } });
      const best = Math.max(...hits.map(x => x.pts));
      let win = null;
      if (best >= 0) { const top = hits.filter(x => x.pts === best); win = top.length === 1 ? top[0] : pick(top); }
      if (win) { g.ctrl = win.t; g.capt = win.p; }
      else { const tt = teamTotals(E.st); g.ctrl = g.teams.slice().sort((a, b) => (tt[a] || 0) - (tt[b] || 0))[0]; g.capt = this.tm(E, g.ctrl)[0]; }
      E.show({ scr: 'sehFaceRes', hits, newly, win: win ? win.p : null, label: `Round ${g.round} · Face-off`, nextLabel: 'Play' });
      E.sfx(newly.length ? 'ding' : 'buzz');
      E.later(() => E.say(win ? `${E.name(win.p)} found ${g.b.a[win.i].t}! ${this.teamName(E, g.ctrl)} take control.` : `Nobody hit the board! ${this.teamName(E, g.ctrl)} are behind, so they get control.`), 900);
      E.auto(7500);
      return;
    }
    if (s.scr === 'sehDD') {
      const a = s.ans[g.capt]; g.dd = !!a && a.v === 0;
      E.show({ scr: 'sehDDRes', label: `Round ${g.round}`, nextLabel: 'Play' });
      E.sfx(g.dd ? 'drumroll' : 'whoosh'); E.say(g.dd ? `${this.teamName(E, g.ctrl)} double down! Clear the board for double points!` : 'Playing it safe.');
      E.auto(g.dd ? 6000 : 3500);
      return;
    }
    if (s.scr === 'sehTurn') {
      const p = s.answerer, v = s.ans[p] ? s.ans[p].v : '', i = v ? sehHit(g.b, v) : -1;
      let kind;
      if (i >= 0 && !g.open[i]) { g.open[i] = true; g.bank += g.b.a[i].pts; kind = 'hit'; }
      else { g.strikes++; kind = !v ? 'time' : i >= 0 ? 'dup' : 'miss'; }
      g.last = { p, v, i, kind };
      E.show({ scr: 'sehTurnRes', label: `Round ${g.round} · ${this.teamName(E, g.ctrl)}`, nextLabel: 'Next', newly: kind === 'hit' ? [i] : [] });
      if (kind === 'hit') { E.sfx('ding'); E.later(() => E.say(g.b.a[i].t + '!'), 500); }
      else { E.sfx('buzz'); E.later(() => E.say(kind === 'dup' ? 'Already on the board! Strike.' : kind === 'time' ? 'Time! Strike.' : 'Strike!'), 500); }
      E.auto(kind === 'hit' ? 4000 : 4500);
      return;
    }
    if (s.scr === 'sehSteal') {
      const hits = s.who.map(p => ({ p, t: g.rt[p], v: s.ans[p] ? s.ans[p].v : '', i: s.ans[p] ? sehHit(g.b, s.ans[p].v) : -1 })).map(x => ({ ...x, pts: x.i >= 0 && !g.open[x.i] ? g.b.a[x.i].pts : -1 }));
      const best = Math.max(-1, ...hits.map(x => x.pts));
      let win = null; if (best >= 0) { const top = hits.filter(x => x.pts === best); win = top.length === 1 ? top[0] : pick(top); }
      g.stealHits = hits;
      if (win) { g.open[win.i] = true; return this.settle(E, false, win); }
      return this.settle(E, false, null);
    }
  },
  // End of round: pay out with the tested rule, then flip every remaining tile.
  settle(E, cleared, steal) {
    const g = E.g;
    const pay = sehPayout({ bank: g.bank, dd: g.dd, cleared: !!cleared, stealTeam: steal ? steal.t : null, stealPts: steal ? g.b.a[steal.i].pts : 0, ctrl: g.ctrl });
    const each = pay.pts * SEH_PTS, mem = this.tm(E, pay.team), sorted = teamsOf(E.st).sorted, tadj = E.st.tadj = E.st.tadj || [0, 0, 0];
    const s0 = E.step;
    for (const p of mem) {
      if (!each) break;
      const before = E.p(p).score; E.award(p, each, s0); const got = E.p(p).score - before;
      const home = E.p(p).team; if (sorted && home !== undefined && home !== null && home !== pay.team && got) { tadj[home] -= got; tadj[pay.team] += got; } // swapped player: points count for this round's team
    }
    g.tot[pay.team] = (g.tot[pay.team] || 0) + pay.pts;
    const res = {}; for (const p of E.all().map(x => x.pid)) res[p] = { ok: g.rt[p] === pay.team && each > 0, msg: g.rt[p] === pay.team ? (each ? `Your team wins ${fmt(each)} each!` : 'Double Down lost. No points this round.') : `${this.teamName(E, pay.team)} won the round` };
    const hidden = g.b.a.map((_, i) => i).filter(i => !g.open[i]); hidden.forEach(i => g.open[i] = true);
    E.show({ scr: 'sehEnd', pay, each, steal: steal ? steal.p : null, newly: (steal ? [steal.i] : []).concat(hidden), late: hidden, end: true, res, label: `Round ${g.round} of ${g.R}`, nextLabel: g.round >= g.R ? 'Finish' : 'Next round' });
    E.sfx(each ? 'cheer' : 'bad'); if (each) E.confetti(120);
    const T = this.teamName(E, pay.team);
    E.later(() => E.say(pay.why === 'double' ? `Board cleared! Double points for ${T}!` : pay.why === 'clear' ? `Board cleared! ${T} take the round!` : pay.why === 'steal' ? `Stolen! ${T} take it!` : pay.why === 'ddlost' ? `Nobody stole it, but ${T} doubled down and lost the bet. Zero!` : `Nobody stole it! ${T} keep the points.`), 700);
    g.rt = { ...g.team }; // swap is over
    E.auto(11000 + hidden.length * 500);
  },
  phone(E, s, pid) {
    const g = E.g;
    if (s.mode !== 'input' || s.scr === 'sehSurvey') return null;
    if (s.who.includes(pid)) return null; // the default input screen
    const mine = (g.rt || g.team)[pid];
    if (s.scr === 'sehTurn') return mine === g.ctrl ? { scr: 'wait', title: `${E.name(s.answerer)} is answering`, sub: 'Help them out loud! It’s your team’s board.' } : { scr: 'wait', title: `${this.teamName(E, g.ctrl)} are playing`, sub: 'Watch the board. Your steal might come!' };
    if (s.scr === 'sehFace') return { scr: 'wait', title: 'Face-off!', sub: `${s.who.map(p => E.name(p)).join(' vs ')}. No shouting answers!` };
    if (s.scr === 'sehSteal') return { scr: 'wait', title: 'Steal time!', sub: 'Quiet! The other teams are guessing.' };
    if (s.scr === 'sehDD') return { scr: 'wait', title: 'Double Down?', sub: `${E.name(g.capt)} is deciding…` };
    return null;
  },
  secret(E, s) {
    const g = E.g; if (!g.b) return null;
    const list = g.b.a.map((x, i) => `${g.open[i] ? '✅' : '⬜'} ${i + 1}. ${x.t} (${x.pts})`).join('  ·  ');
    const acts = [];
    if (s && s.scr === 'sehTurnRes' && g.last && g.last.kind !== 'hit') g.b.a.forEach((x, i) => { if (!g.open[i]) acts.push(['fix:' + i, `✓ Count “${g.last.v || '…'}” as ${x.t}`]); });
    return { text: `Board: ${list}${g.last && g.last.v ? `  ·  Last answer: “${g.last.v}”` : ''}`, acts };
  },
  hostAct(E, op) {
    const g = E.g, s = E.step, m = /^fix:(\d+)$/.exec(op || ''); if (!m || !s || s.scr !== 'sehTurnRes' || !g.last || g.last.kind === 'hit') return;
    const i = +m[1]; if (g.open[i] || !g.b.a[i]) return;
    g.open[i] = true; g.bank += g.b.a[i].pts; g.strikes = Math.max(0, g.strikes - 1); g.last.kind = 'hit'; g.last.i = i;
    E.show({ scr: 'sehTurnRes', label: s.label, nextLabel: 'Next', newly: [i], fixed: true }); E.sfx('ding'); E.say(`The host says yes! ${g.b.a[i].t}!`); E.auto(4000);
  },
  tvKey(s) { return String(Object.keys(s.ans || {}).length); },
  // ---------- the stage ----------
  tv(E, s) {
    const g = E.g;
    if (s.scr === 'sehSurvey') { const n = Object.keys(s.ans).length; return `<div class="seh"><div class="sehlights"></div><div class="sehlogo">Survey <b>Seh!</b></div><h2 class="sehbig">📋 Secret survey!</h2><p class="muted big">Answer on your phone. The boards get built from what YOU say.</p><p class="sehcount"><b>${n}</b> of ${s.who.length} answered</p></div>`; }
    if (s.scr === 'sehSurveyed') return `<div class="seh"><div class="sehlights"></div><div class="sehlogo">Survey <b>Seh!</b></div><h2 class="sehbig">The survey is in! 📊</h2><p class="muted big">${s.rooms} of ${g.boards.length} boards come from this room. The rest are classic boards.</p></div>`;
    const b = g.b; if (!b) return '';
    const newly = s.newly || [], late = s.late || [];
    const tiles = b.a.map((x, i) => {
      const op = g.open[i], fl = newly.includes(i), d = fl ? (late.includes(i) ? 1.2 + late.indexOf(i) * .45 : .5) : 0;
      return `<div class="stile ${op ? 'open' : ''} ${fl ? 'flip' : ''} ${late.includes(i) ? 'missed' : ''}" style="--d:${d}s"><div class="sfront"><span>${i + 1}</span></div><div class="sback"><b>${esc(x.t)}</b><i>${x.pts}</i></div></div>`;
    }).join('');
    const dark = s.scr === 'sehTurn' && g.blackout;
    const pods = g.teams.map(t => { const T = teamInfo(E.st, t) || { n: 'Team ' + (t + 1), e: '⭐', c: '#fff' }; const on = g.ctrl === t && !['sehIntro', 'sehFace'].includes(s.scr); return `<div class="spod ${on ? 'on' : ''}" style="--tc:${T.c}"><div class="spodtop">${T.e}</div><b>${esc(T.n)}</b><span>${fmt(teamTotals(E.st)[t])}</span>${on && g.dd ? '<em>🎲 x2</em>' : ''}</div>`; }).join('');
    let mid = '';
    if (s.scr === 'sehIntro') mid = `<div class="sehround">Round ${g.round}</div>${b.room ? '<div class="sehsrc">📊 You said this! (this room’s survey)</div>' : '<div class="sehsrc">Classic board</div>'}` + (g.swap ? `<div class="sehswap"><div class="bus">🚐</div><h3>MINIBUS SWAP!</h3><p>“Small up yourself!” ${E.chip(g.swap.pa)} ⇄ ${E.chip(g.swap.pb)} switch a people for this round!</p></div>` : '');
    if (s.scr === 'sehFace') mid = `<div class="sehmsg">⚡ FACE-OFF ⚡</div><div class="sehvs">${s.who.map(p => `<span>${E.chip(p)}${s.ans[p] ? ' ✅' : ' …'}</span>`).join('<i>vs</i>')}</div>`;
    if (s.scr === 'sehFaceRes') mid = `<div class="sehvs res">${s.hits.map(x => `<span class="${x.p === s.win ? 'win' : ''}">${E.chip(x.p)} “${esc(x.v || '…')}” ${x.i >= 0 ? `<b>#${x.i + 1}</b>` : '❌'}</span>`).join('')}</div><div class="sehmsg sm">${esc(this.teamName(E, g.ctrl))} take control!</div>`;
    if (s.scr === 'sehDD') mid = `<div class="sehmsg">🎲 DOUBLE DOWN? 🎲</div><p class="muted big">${E.chip(g.capt)} is deciding: clear the board for double, or risk getting nothing.</p>`;
    if (s.scr === 'sehDDRes') mid = g.dd ? `<div class="sehdd">🎲 DOUBLED DOWN! <small>Clear it: ${fmt(g.bank * 2)}+ · Fail and nobody steals: 0</small></div>` : `<div class="sehmsg sm">Playing it safe 🙂</div>`;
    if (s.scr === 'sehTurn') mid = `<div class="sehmsg sm">${E.chip(s.answerer)} is answering…</div>`;
    if (s.scr === 'sehTurnRes') { const L = g.last || {}; mid = L.kind === 'hit' ? `<div class="sehmsg sm ok">“${esc(L.v)}” ✅${s.fixed ? ' (host approved)' : ''}</div>` : `<div class="sehbigx">${'<span>✖</span>'.repeat(Math.max(1, g.strikes))}</div><div class="sehmsg sm">“${esc(L.v || 'no answer')}” ${L.kind === 'dup' ? 'is already up there!' : L.kind === 'time' ? 'Time!' : ''}</div>`; }
    if (s.scr === 'sehSteal') mid = `<div class="sehmsg">🕵🏾 STEAL! 🕵🏾</div><div class="sehvs">${s.who.map(p => `<span>${E.chip(p)}${s.ans[p] ? ' ✅' : ' …'}</span>`).join('<i>&amp;</i>')}</div>`;
    if (s.scr === 'sehEnd') { const P = s.pay, T = teamInfo(E.st, P.team) || { n: '', e: '' }; mid = `<div class="sehwin" style="--tc:${T.c}">${T.e} ${esc(T.n)} <b>${P.why === 'ddlost' ? 'lost the Double Down: 0' : '+' + fmt(s.each) + ' each'}</b><small>${P.why === 'double' ? 'Board cleared · DOUBLE!' : P.why === 'clear' ? 'Board cleared!' : P.why === 'steal' ? 'Stolen!' : P.why === 'ddlost' ? 'Three strikes, no steal, bet lost' : 'Nobody stole it'}</small></div>`; }
    const strikes = ['sehTurn', 'sehTurnRes'].includes(s.scr) && g.strikes ? `<div class="sehx">${'✖'.repeat(g.strikes)}</div>` : '';
    return `<div class="seh ${dark ? 'dark' : ''}"><div class="sehlights"></div>
      <div class="sehtop"><div class="sehbank"><small>BANK</small><b>${fmt(g.bank)}</b></div>${strikes}</div>
      <div class="sehq">${esc(b.q)}</div>
      <div class="sboard n${b.a.length}">${tiles}</div>
      <div class="sehmid ${['sehIntro', 'sehDD', 'sehDDRes'].includes(s.scr) ? 'center' : ''}">${mid}</div>
      <div class="spods">${pods}</div>
      ${dark ? '<div class="sehbo"><div class="torch"></div><div class="bob">LIGHT GONE! 🔦<small>This is part of the game. Remember the board!</small></div></div>' : ''}</div>`;
  },
};
GAME_ORDER.splice(GAME_ORDER.indexOf('taboo') + 1, 0, 'seh');
