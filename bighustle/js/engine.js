/* Big Hustle: Christmas Bacchanal — authoritative game engine.
   Runs inside the TV/laptop browser (the "server"). Pure logic: no DOM, so it also runs in Node for tests.
   All money is integer simulated G$. Every movement goes through xfer(), so
   treasury + escrow + every player's cash/MMG/bank always sums to zero. */
'use strict';
(function (root) {
  const C = root.BHC || (typeof require !== 'undefined' ? (require('./content.js'), globalThis.BHC) : null);
  const { G, BOARD, LEVELS, RENT_MULT, TOKENS, POWERS, VEHICLES, CARDS, AIRPORT, CHALLENGES, BUDGET, MISSIONS, NEWS, NEWS_T, REACTIONS, CALENDAR, STATUS } = C;
  const N = BOARD.length;
  const NODE = Object.fromEntries(BOARD.map((b, i) => [b.id, i]));
  const COLS = ['#ff5a5f', '#f5d375', '#2ec4b6', '#3a86ff', '#c77dff', '#ff7ac6', '#8ac926', '#ff924c', '#4cc9f0', '#f15bb5', '#fee440', '#9bf6ff'];
  const START = { cash: 150 * G, mmg: 150 * G, bank: 300 * G };
  const PAYDAY = 100 * G;
  const ACCTS = ['cash', 'mmg', 'bank'];
  const ACCT_NAME = { cash: 'Cash', mmg: 'MMG', bank: 'Bank' };
  const T = { dec: 20000, roll: 30000, away: 7000, auction: 12000, vote: 20000, perform: 30000, cvote: 15000, side: 20000 };
  const money = n => 'G$' + Math.round(n).toLocaleString('en-US');

  function rngNext(S) { // mulberry32, state kept in S so a resumed game continues the same sequence
    let t = (S.rng = (S.rng + 0x6D2B79F5) >>> 0);
    t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  }

  function create(opts = {}) {
    const S = {
      v: 1, code: opts.code || 'TEST', seed: opts.seed >>> 0 || 12345, rng: opts.seed >>> 0 || 12345,
      phase: 'lobby', minutes: opts.minutes || 60, maxR: 10, round: 0, ti: 0, order: [], players: {},
      props: {}, treasury: 0, escrow: 0, seq: 0, step: null, group: null, cues: [], log: [], ticker: [],
      deck: [], react: {}, reactBy: {}, trades: {}, fx: { noBlackout: 0, noTax: 0 }, final: null, created: 0,
    };
    return wrap(S, opts.now || (() => Date.now()));
  }
  function load(S, now) { return wrap(S, now || (() => Date.now())); }

  function wrap(S, now) {
    const R = () => rngNext(S);
    const ri = n => Math.floor(R() * n);
    const shuffleR = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = ri(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const P = pid => S.players[pid];
    const nm = pid => (P(pid) || {}).name || 'Someone';
    const active = () => S.order.filter(pid => P(pid) && !P(pid).gone);
    const others = pid => active().filter(x => x !== pid);
    const node = i => BOARD[i];
    const tokName = tok => (TOKENS.find(t => t.id === tok) || {}).name || tok;
    let dirty = true;
    const touch = () => { dirty = true; };

    /* ---------- cues (TV presentation queue) & logs ---------- */
    function cue(type, o = {}) { const c = { id: ++S.seq, type, t: now(), ...o }; S.cues.push(c); if (S.cues.length > 60) S.cues.splice(0, S.cues.length - 60); touch(); return c; }
    function log(text) { S.log.push({ id: ++S.seq, text, t: now() }); if (S.log.length > 40) S.log.shift(); touch(); }
    function tick_(text) { S.ticker.push({ id: ++S.seq, text, t: now() }); if (S.ticker.length > 12) S.ticker.shift(); }
    // private phone takeover / toast
    function tk(pid, kind, o) { const p = P(pid); if (!p) return; p.tk.push({ id: ++S.seq, kind, t: now(), ...o }); if (p.tk.length > 8) p.tk.shift(); touch(); }

    /* ---------- money ---------- */
    function ledger(pid, acct, amt, what, cp) { const p = P(pid); p.ledger.push({ id: ++S.seq, t: now(), acct, amt, what, cp: cp || '', bal: p[acct] }); if (p.ledger.length > 60) p.ledger.shift(); }
    // move amt from one account to another. side = 'T' (treasury) | 'E' (escrow) | [pid, acct]
    function xfer(from, to, amt, what, cpFrom, cpTo) {
      amt = Math.round(amt); if (!(amt > 0)) return 0;
      if (from === 'T') S.treasury -= amt; else if (from === 'E') S.escrow -= amt; else { P(from[0])[from[1]] -= amt; ledger(from[0], from[1], -amt, what, cpTo); }
      if (to === 'T') S.treasury += amt; else if (to === 'E') S.escrow += amt; else { P(to[0])[to[1]] += amt; ledger(to[0], to[1], amt, what, cpFrom); }
      touch(); return amt;
    }
    const liquid = p => p.cash + p.mmg + p.bank;
    // take up to amt from a player following an account order; returns {paid, parts}
    function drain(pid, amt, order, to, what, cp) {
      const p = P(pid); let left = amt; const parts = [];
      for (const a of order) { if (left <= 0) break; const take = Math.min(left, Math.max(0, p[a])); if (take > 0) { xfer([pid, a], to, take, what, '', cp); parts.push([a, take]); left -= take; } }
      return { paid: amt - left, parts, short: left };
    }
    const partsText = parts => parts.map(([a, v]) => `${ACCT_NAME[a]} ${money(v)}`).join(' + ');
    function orderFor(pref) {
      if (pref === 'cashonly') return ['cash'];
      if (ACCTS.includes(pref)) return [pref, ...ACCTS.filter(a => a !== pref)];
      return ['mmg', 'cash', 'bank'];
    }
    function credit(pid, amt, what, acct = 'bank', cp = 'Bank of Bacchanal') {
      if (amt <= 0) return 0; xfer('T', [pid, acct], amt, what, cp);
      tk(pid, 'money', { amt, title: what, acct });
      return amt;
    }
    // A required charge. Powers may change it. Shortfall becomes a debt (no elimination).
    function charge(pid, amt, what, o = {}) {
      const p = P(pid); if (!p || amt <= 0) return { paid: 0 };
      const ctx = { amt, what, rebate: false, xmas: !!o.xmas, to: o.to || null };
      power(pid, 'charge', ctx); if (o.xmas) power(pid, 'xmas', ctx);
      if (ctx.amt <= 0) return { paid: 0, cancelled: true };
      const to = ctx.to ? [ctx.to, 'bank'] : 'T';
      const cp = ctx.to ? nm(ctx.to) : (o.cp || 'Bank of Bacchanal');
      const r = drain(pid, ctx.amt, orderFor(o.acct), to, what, cp);
      if (r.short > 0) { p.debts.push({ to: ctx.to || 'T', amt: r.short, why: what }); if (ctx.to) P(ctx.to).recv += r.short; }
      tk(pid, 'charge', { amt: -ctx.amt, title: what, parts: partsText(r.parts), short: r.short, cp });
      if (ctx.rebate) { credit(pid, ctx.amt + (ctx.rebateB || 0), 'Rebate: ' + what); }
      return { paid: r.paid, short: r.short, parts: r.parts };
    }
    // Voluntary payment from a chosen source ('mix' = any). Fails cleanly if it can't be covered.
    function spend(pid, amt, src, what, cp = 'Bank of Bacchanal', to = 'T') {
      const p = P(pid);
      if (src && src !== 'mix') { if (p[src] < amt) return { err: `Not enough in ${ACCT_NAME[src]}` }; xfer([pid, src], to, amt, what, '', cp); return { parts: [[src, amt]] }; }
      if (liquid(p) < amt) return { err: `You need ${money(amt)} but only have ${money(liquid(p))} liquid` };
      return drain(pid, amt, ['bank', 'mmg', 'cash'], to, what, cp);
    }
    function settleDebts(pid) {
      const p = P(pid);
      for (const d of p.debts) {
        if (d.amt <= 0) continue;
        const to = d.to === 'T' ? 'T' : [d.to, 'bank'];
        const r = drain(pid, d.amt, ['bank', 'mmg', 'cash'], to, 'Debt repayment: ' + d.why, d.to === 'T' ? 'Bank of Bacchanal' : nm(d.to));
        d.amt -= r.paid; if (d.to !== 'T') P(d.to).recv -= r.paid;
      }
      p.debts = p.debts.filter(d => d.amt > 0);
    }
    const debtTotal = p => p.debts.reduce((s, d) => s + d.amt, 0) + p.loan;
    const propValue = id => { const pr = S.props[id]; return pr ? pr.invested : 0; };
    const vehValue = p => p.veh ? Math.round(VEHICLES.find(v => v.id === p.veh.id).price * .6) : 0;
    function netWorth(p) { return liquid(p) + p.props.reduce((s, id) => s + propValue(id), 0) + vehValue(p) + p.recv - debtTotal(p); }
    const loanMax = p => Math.max(0, Math.floor(p.props.reduce((s, id) => s + propValue(id), 0) * .5 / 1000) * 1000 - p.loan);
    function rentOf(id) { const b = BOARD[NODE[id]], pr = S.props[id]; let r = Math.round(b.price * .06 * RENT_MULT[pr ? pr.lvl : 0] / 500) * 500; if (pr) { const set = BOARD.filter(x => x.d === b.d); if (set.length > 1 && set.every(x => S.props[x.id] && S.props[x.id].owner === pr.owner)) r *= 2; } return r; }
    const upCost = id => Math.round(BOARD[NODE[id]].price * .4 / 1000) * 1000;
    const sellValue = id => Math.round(propValue(id) * .6 / 1000) * 1000;
    const statusOf = nw => { let s = STATUS[0][1]; for (const [v, n] of STATUS) if (nw >= v) s = n; return s; };

    /* ---------- secret item powers (host only, never sent to phones before they fire) ---------- */
    function power(pid, hook, ctx = {}) {
      const p = P(pid); if (!p || !p.power || p.power.fired || S.phase !== 'play') return false;
      const pw = POWERS[p.tok][p.power.vi];
      const late = S.round >= S.maxR - 1;
      const hookOk = pw.hook === hook || (late && hook === 'round');
      if (!hookOk || S.round < p.power.armed) return false;
      if (pw.fx === 'upgrade' && !p.props.some(id => S.props[id].lvl < 5) && R() < .5) return false;
      if (pw.fx === 'debt_wipe' && !debtTotal(p) && R() < .5) return false;
      if (R() > (late ? .6 : .32)) return false;
      p.power.fired = true; p.power.at = S.round;
      const fxText = applyPower(pid, pw, ctx);
      p.power.result = fxText;
      cue('power', { pid, tok: p.tok, name: pw.n, line: pw.line, fx: fxText });
      tk(pid, 'power', { title: pw.n, text: pw.line, fx: fxText, tok: p.tok });
      log(`WAIT NAH! ${p.name}'s ${tokName(p.tok)} had a secret: ${pw.n}. ${fxText}`);
      tick_(`${p.name.toUpperCase()}'S ${tokName(p.tok).toUpperCase()} JUST DID SOMETHING`);
      newsEvent('power', pid, tokName(p.tok));
      return true;
    }
    function applyPower(pid, pw, ctx) {
      const p = P(pid), src = 'Secret power: ' + pw.n;
      switch (pw.fx) {
        case 'cancel': ctx.amt = 0; if (pw.b) credit(pid, pw.b, src); return `${ctx.what} cancelled${pw.b ? ` and +${money(pw.b)}` : ''}.`;
        case 'halve': ctx.amt = Math.floor(ctx.amt / 2 / 500) * 500; if (pw.b) credit(pid, pw.b, src); return `${ctx.what} cut in half${pw.b ? ` plus ${money(pw.b)}` : ''}.`;
        case 'rebate': ctx.rebate = true; ctx.rebateB = pw.b; return `${ctx.what} refunded in full plus ${money(pw.b)}.`;
        case 'gift': credit(pid, pw.amt, src); return `${p.name} +${money(pw.amt)}.`;
        case 'all': credit(pid, pw.own, src); others(pid).forEach(o => credit(o, pw.amt, `${p.name}'s ${tokName(p.tok)}`)); return `${p.name} +${money(pw.own)}, everybody else +${money(pw.amt)}.`;
        case 'share': credit(pid, pw.amt, src); if (others(pid).length) { p.side = { kind: 'share', amt: pw.amt2, title: pw.n, dl: now() + T.side }; } return `${p.name} +${money(pw.amt)} and gets to share ${money(pw.amt2)} with somebody.`;
        case 'clout': p.clout += pw.n; credit(pid, pw.amt, src); return `${p.name} +${pw.n} clout and +${money(pw.amt)}.`;
        case 'double_rent': if (ctx.rent) credit(pid, ctx.rent, src); return `Rent doubled: +${money(ctx.rent || 0)} extra.`;
        case 'payday': ctx.teleport = true; return `${p.name} zooms straight to PAYDAY.`;
        case 'immune': ctx.immune = pid; return `${p.name} is immune and charges everyone ${money(pw.f)} for emergency service.`;
        case 'upgrade': {
          const id = p.props.filter(x => S.props[x].lvl < 5).sort((a, b) => S.props[a].lvl - S.props[b].lvl)[0];
          if (!id) { credit(pid, pw.amt, src); return `No property to upgrade, so +${money(pw.amt)} instead.`; }
          const c = upCost(id); S.props[id].lvl++; S.props[id].invested += c; p.stats.upgrades++; // the build is a gift: no money moves
          return `${BOARD[NODE[id]].name} upgraded free to ${LEVELS[S.props[id].lvl]}.`;
        }
        case 'debt_wipe': {
          let left = pw.amt;
          for (const d of p.debts) { const k = Math.min(left, d.amt); if (k <= 0) continue; d.amt -= k; left -= k; if (d.to !== 'T') { xfer('T', [d.to, 'bank'], k, `${p.name}'s debt paid by a coconut`, 'Bank of Bacchanal'); P(d.to).recv -= k; } }
          p.debts = p.debts.filter(d => d.amt > 0);
          const lk = Math.min(left, p.loan); p.loan -= lk; left -= lk;
          if (left > 0) credit(pid, left, src);
          return `Debts paid off by the coconut. Anything left over: +${money(left)}.`;
        }
      }
      return '';
    }

    /* ---------- news ---------- */
    function feedPush(pid, item) { const p = P(pid); if (!p) return; p.feed.push({ ...item, at: now(), fid: ++S.seq }); if (p.feed.length > 40) p.feed.shift(); touch(); }
    function newsEvent(kind, pid, prop) {
      const list = NEWS_T[kind]; if (!list) return;
      for (const q of active()) {
        const h = list[ri(list.length)].replace('{N}', nm(pid).toUpperCase()).replace('{P}', String(prop || '').toUpperCase());
        P(q).feedQ.unshift({ id: 'e' + S.seq + kind, c: 'friends', ic: '🗞️', h, p: q === pid ? 'This one is about you. Everybody can see it.' : ['Sources say it was "very loud".', 'Comment section already at 200.', 'Auntie has already forwarded this twice.', 'Neighbours "not surprised".'][ri(4)], src: '592 Bacchanal News', ev: true, due: now() + 1500 + ri(9000) });
      }
    }
    function deliverNews(pid, n) {
      const p = P(pid);
      for (let i = 0; i < n; i++) {
        let it = null;
        const evIdx = p.feedQ.findIndex(x => x.ev && x.due <= now());
        if (evIdx >= 0) it = p.feedQ.splice(evIdx, 1)[0];
        else {
          if (!p.newsQ.length) p.newsQ = shuffleR(NEWS.map(x => x.id));
          const id = p.newsQ.shift(); it = NEWS.find(x => x.id === id);
        }
        if (it) { const { due, ...rest } = it; feedPush(pid, rest); }
      }
    }

    /* ---------- players ---------- */
    function join(pid, name, tok) {
      name = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 14);
      if (!pid || !name) return { err: 'Enter a name' };
      if (!TOKENS.some(t => t.id === tok)) return { err: 'Pick an item' };
      const ex = P(pid);
      if (ex) { // rejoin
        if (ex.gone && S.phase !== 'lobby') ex.gone = false;
        ex.gone = false; if (S.phase === 'lobby') { ex.name = name; if (!takenBy(tok, pid)) ex.tok = tok; }
        touch(); return { ok: true, rejoin: true };
      }
      if (active().length >= 10) return { err: 'Game full (10 players max)' };
      if (takenBy(tok, pid)) return { err: 'Somebody already picked that item. Pick another one.' };
      const used = active().map(x => P(x).col);
      const p = S.players[pid] = {
        pid, name, tok, col: COLS.find(c => !used.includes(c)) || COLS[ri(COLS.length)], cash: 0, mmg: 0, bank: 0, pos: 0, veh: null, clout: 0, jail: 0,
        props: [], debts: [], loan: 0, recv: 0, ledger: [], inbox: [], feed: [], feedQ: [], newsQ: [], nextNews: now() + 15000 + ri(15000), tk: [], side: null,
        stats: { rentIn: 0, rentOut: 0, upgrades: 0, gifts: [], trades: 0, auctions: 0, fines: 0, perf: 0 }, mission: null, power: null, joined: now(), gone: false, msgT: 0,
      };
      S.order.push(pid);
      for (const a of ACCTS) xfer('T', [pid, a], START[a], 'Starting money', 'Bank of Bacchanal');
      deliverNews(pid, 3);
      if (S.phase === 'play') { setupSecrets(pid); cue('join', { pid }); log(`${name} joined late and starts at PAYDAY.`); }
      else cue('join', { pid });
      return { ok: true };
    }
    const takenBy = (tok, pid) => active().some(x => x !== pid && P(x).tok === tok);
    function setupSecrets(pid) {
      const p = P(pid);
      const lastR = Math.max(2, Math.floor(S.maxR * .5));
      p.power = { vi: ri(POWERS[p.tok].length), armed: 1 + ri(lastR), fired: false };
      const used = active().map(x => P(x).mission && P(x).mission.id);
      const pool = MISSIONS.filter(m => !used.includes(m.id));
      const m = (pool.length ? pool : MISSIONS)[ri((pool.length ? pool : MISSIONS).length)];
      p.mission = { id: m.id, done: false };
    }
    function remove(pid) { const p = P(pid); if (!p) return; p.gone = true; if (S.step && S.step.pid === pid) endTurn(); touch(); }

    /* ---------- game flow ---------- */
    function start(o = {}) {
      if (S.phase !== 'lobby') return { err: 'Already started' };
      if (active().length < 2) return { err: 'Need at least 2 players' };
      S.minutes = o.minutes || S.minutes;
      const n = active().length;
      S.maxR = o.rounds || Math.max(5, Math.min(20, Math.round(S.minutes * 60 / (n * 38))));
      S.order = shuffleR(active());
      S.deck = shuffleR(CARDS.map(c => c.id));
      S.phase = 'play'; S.round = 1; S.ti = 0; S.started = now();
      active().forEach(setupSecrets);
      cue('intro', {}); log(`Big Hustle begins! ${n} players, ${S.maxR} rounds. Friendship ends when rent due.`);
      S.introUntil = now() + (o.introMs != null ? o.introMs : 11000);
      S.step = { pid: null, stage: 'intro' };
      return { ok: true };
    }
    const dateOf = r => CALENDAR[Math.min(CALENDAR.length - 1, Math.floor((r - 1) / Math.max(1, S.maxR) * CALENDAR.length))];
    function beginTurn() {
      const order = active(); if (!order.length) return;
      if (S.ti >= S.order.length) { S.ti = 0; return newRound(); }
      const pid = S.order[S.ti];
      if (!P(pid) || P(pid).gone) { S.ti++; return beginTurn(); }
      const p = P(pid);
      S.step = { pid, stage: 'roll', dl: now() + (isAway(pid) ? T.away : T.roll), n: ++S.seq };
      if (p.jail) {
        S.step.stage = 'decide';
        decide(pid, 'jail', { title: 'Brickdam Lockup', text: `You're in the lockup. Bail is ${money(20 * G)}.`, opts: [{ id: 'bail', l: `Pay bail ${money(20 * G)}` }, { id: 'appeal', l: 'Appeal: roll doubles to walk free' }, { id: 'wait', l: 'Wait it out (lose this turn)' }], def: 'wait' });
      }
      cue('turn', { pid }); touch();
    }
    function newRound() {
      if (S.round >= S.maxR) return finish();
      S.round++;
      const d = dateOf(S.round);
      cue('round', { round: S.round, date: d }); log(`Round ${S.round}: ${d}.`);
      for (const pid of active()) power(pid, 'round');
      beginTurn();
    }
    const isAway = pid => { const p = P(pid); return !p || p.gone || (p.seen && now() - p.seen > 20000); };
    function decide(pid, kind, o) {
      S.step.stage = 'decide';
      S.step.dec = { kind, pid, id: ++S.seq, title: o.title, text: o.text, opts: o.opts, def: o.def, ic: o.ic, who: o.who, data: o.data || {}, dl: now() + (o.ms || (isAway(pid) ? T.away : T.dec)) }; S.step.dec.ms = S.step.dec.dl - now();
      touch();
    }
    function roll(pid) {
      const st = S.step; if (!st || st.pid !== pid || st.stage !== 'roll') return { err: 'Not your roll right now' };
      const d1 = 1 + ri(6), d2 = 1 + ri(6);
      move(pid, d1 + d2, { d1, d2 });
      return { ok: true };
    }
    function move(pid, steps, dice) {
      const p = P(pid), from = p.pos;
      let passed = false;
      for (let i = 1; i <= steps; i++) if ((from + i) % N === 0 && i !== steps) passed = true;
      p.pos = (from + steps) % N;
      if (passed) lapPay(pid);
      S.step.stage = 'moving';
      S.step.until = now() + (dice ? 1400 : 300) + steps * 260;
      cue('move', { pid, from, to: p.pos, steps, ...(dice || {}) });
      touch();
    }
    function lapPay(pid) {
      const p = P(pid);
      credit(pid, PAYDAY, 'PAYDAY: lap salary');
      if (p.veh) { const v = VEHICLES.find(x => x.id === p.veh.id); credit(pid, v.hustle, `${v.name} side-hustle`, 'mmg', 'Taxi customers'); charge(pid, 3 * G, 'Fuel top-up', { cp: 'Gas station' }); }
      const oil = S.props.oil; if (oil && oil.owner !== pid) credit(oil.owner, 15 * G, `De 2% Royalty (${nm(pid)} passed PAYDAY)`, 'bank', 'Oil consortium');
      settleDebts(pid);
      cue('payday', { pid });
      power(pid, 'payday');
    }
    function teleport(pid, idx) { const p = P(pid); const from = p.pos; p.pos = idx; cue('move', { pid, from, to: idx, steps: 0, jump: true }); }
    function land(pid) {
      const p = P(pid), b = node(p.pos);
      const ctx = {};
      if (power(pid, 'land', ctx) && ctx.teleport) { teleport(pid, 0); lapPay(pid); return endTurn(); }
      switch (b.type) {
        case 'payday': credit(pid, 25 * G, 'Landed on PAYDAY bonus'); log(`${p.name} landed right on PAYDAY. Bonus!`); return endTurn();
        case 'prop': return landProp(pid, b);
        case 'card': return drawCard(pid);
        case 'gpl': return blackout(pid, `${p.name} touched the GPL pole`);
        case 'jail': log(`${p.name} is just visiting Brickdam. Waving at old friends.`); return endTurn();
        case 'gojail': return toJail(pid, 'Police want to see you');
        case 'carlot': return carLot(pid);
        case 'police': return policeStop(pid);
        case 'party': return partyOffer(pid);
        case 'gra': return graVisit(pid);
        case 'airport': return airport(pid);
        case 'parliament': return startVote(pid);
      }
      endTurn();
    }
    // One clear way to pay: all accounts (bank, then MMG, then cash), or borrow the gap against your property.
    function splitText(p, amt) { let left = amt; const parts = []; for (const a of ['bank', 'mmg', 'cash']) { const t = Math.min(left, p[a]); if (t > 0) { parts.push(`${ACCT_NAME[a]} ${money(t)}`); left -= t; } } return parts.join(' + '); }
    function payOpts(p, cost, verb) {
      const L = liquid(p);
      if (L >= cost) return { opts: [{ id: 'pay', l: `${verb} for ${money(cost)}`, sub: `Paid from ${splitText(p, cost)}` }], note: '' };
      const need = Math.max(10 * G, Math.ceil((cost - L) / 1000) * 1000);
      if (loanMax(p) >= need) return { opts: [{ id: 'loan', l: `Borrow ${money(need)} & ${verb.toLowerCase()}`, sub: `Bank of Bacchanal loan on your property · you'll owe ${money(Math.round(need * 1.1))}` }], note: `You have ${money(L)} in cash, MMG and bank.` };
      return { opts: [{ id: 'nope', l: `${verb} for ${money(cost)}`, sub: `Not enough money · short ${money(cost - L)}`, dis: true }], note: `You have ${money(L)} in cash, MMG and bank${p.props.length ? `, and can only borrow ${money(loanMax(p))} on your property` : ''}. Not enough this time.` };
    }
    function payWith(pid, opt, cost) { if (opt === 'loan') { const need = Math.ceil((cost - liquid(P(pid))) / 1000) * 1000; if (need > 0) { const r = borrow(pid, Math.max(10 * G, need)); if (r.err) return r; } } return { ok: true }; }
    function landProp(pid, b) {
      const p = P(pid), pr = S.props[b.id];
      if (!pr) {
        const pay = payOpts(p, b.price, 'Buy');
        const opts = [...pay.opts, { id: 'pass', l: pay.opts.some(o => !o.dis) ? 'Pass: send it to auction' : 'Send it to auction (you can still bid)' }];
        cue('spot', { pid, node: b.id });
        return decide(pid, 'buy', { title: `${b.name} is for sale`, text: `${money(b.price)} · rent from ${money(Math.round(b.price * .06 / 500) * 500)}. ${pay.note}`, opts, def: 'pass', data: { prop: b.id } });
      }
      if (pr.owner === pid) {
        if (pr.lvl >= 5) { log(`${p.name} visits their mansion at ${b.name}.`); return endTurn(); }
        const c = upCost(b.id);
        const pay = payOpts(p, c, 'Upgrade');
        return decide(pid, 'upgrade', { title: `Your ${b.name}`, text: `Upgrade ${LEVELS[pr.lvl]} → ${LEVELS[pr.lvl + 1]} for ${money(c)}. ${pay.note}`, opts: [...pay.opts, { id: 'skip', l: 'Not now' }], def: 'skip', data: { prop: b.id, cost: c } });
      }
      const rent = rentOf(b.id), owner = pr.owner;
      const ctx = { rent };
      const r = charge(pid, rent, `Rent at ${b.name}`, { to: owner });
      if (!r.cancelled) { P(owner).stats.rentIn += rent; p.stats.rentOut += rent; power(owner, 'rent_in', ctx); }
      cue('rent', { pid, owner, node: b.id, amt: r.cancelled ? 0 : rent });
      log(r.cancelled ? `${p.name} owed rent at ${b.name}... and somehow didn't pay.` : `${p.name} paid ${nm(owner)} ${money(rent)} rent at ${b.name}.`);
      if (P(owner)) tk(owner, 'money', { amt: r.paid || 0, title: `Rent from ${p.name} at ${b.name}`, acct: 'bank', short: r.short });
      endTurn();
    }
    function buyProp(pid, id, src, price, how = 'buy') {
      const r = spend(pid, price, src, `Bought ${BOARD[NODE[id]].name}`);
      if (r.err) return r;
      S.props[id] = { owner: pid, lvl: 0, invested: price };
      P(pid).props.push(id);
      const b = BOARD[NODE[id]];
      cue(b.d === 'farm' ? 'farm' : b.d === 'oil' ? 'oil' : 'buy', { pid, node: id, price });
      log(`${nm(pid)} bought ${b.name} for ${money(price)}.`);
      tick_(`${nm(pid).toUpperCase()} NOW OWNS ${b.name.toUpperCase()}`);
      newsEvent(b.d === 'farm' ? 'farm' : b.d === 'oil' ? 'oil' : how === 'auction' ? 'auction' : 'buy', pid, b.name);
      tk(pid, 'asset', { title: `You own ${b.name}`, text: `${money(price)} · ${partsText(r.parts || [])}` });
      return { ok: true };
    }
    function upgrade(pid, id) {
      const p = P(pid), pr = S.props[id];
      if (!pr || pr.owner !== pid) return { err: 'Not your property' };
      if (pr.lvl >= 5) return { err: 'Already a mansion' };
      if (S.group && S.group.kind === 'auction') return { err: 'Wait for the auction to finish' };
      const c = upCost(id), r = spend(pid, c, 'mix', `Upgraded ${BOARD[NODE[id]].name}`, 'Contractor (says Friday)');
      if (r.err) return r;
      pr.lvl++; pr.invested += c; p.stats.upgrades++;
      cue('upgrade', { pid, node: id, lvl: pr.lvl });
      log(`${p.name} upgraded ${BOARD[NODE[id]].name} to ${LEVELS[pr.lvl]}.`);
      newsEvent('upgrade', pid, BOARD[NODE[id]].name);
      return { ok: true };
    }
    function sellProp(pid, id) {
      const p = P(pid), pr = S.props[id];
      if (!pr || pr.owner !== pid) return { err: 'Not your property' };
      if (Object.values(S.trades).some(t => t.st === 'open' && (t.give.prop === id || t.want.prop === id))) return { err: 'That property is in an open trade' };
      const v = sellValue(id); delete S.props[id]; p.props = p.props.filter(x => x !== id);
      credit(pid, v, `Sold ${BOARD[NODE[id]].name} to the bank`);
      log(`${p.name} sold ${BOARD[NODE[id]].name} back to the bank.`); return { ok: true };
    }
    function drawCard(pid) {
      if (!S.deck.length) S.deck = shuffleR(CARDS.map(c => c.id));
      const cid = S.deck.shift(), c = CARDS.find(x => x.id === cid) || CARDS[ri(CARDS.length)], p = P(pid);
      cue('card', { pid, card: c.id, title: c.t, text: c.x, ic: c.ic });
      log(`${p.name} drew "${c.t}".`);
      return applyCard(pid, c);
    }
    function applyCard(pid, c) {
      const p = P(pid);
      switch (c.k) {
        case 'pay': {
          if (c.dispute) return decide(pid, 'card', { title: c.t, text: c.x, ic: c.ic, opts: [{ id: 'pay', l: `Pay ${money(c.a)}` }, { id: 'dispute', l: 'Dispute it' }], def: 'pay', data: { card: c.id } });
          charge(pid, c.a, c.t, { acct: c.acct, xmas: c.tag === 'xmas' }); return endTurn();
        }
        case 'get': credit(pid, c.a, c.t, c.acct || 'bank', 'Bacchanal'); return endTurn();
        case 'allpay': for (const q of active()) charge(q, c.a, c.t, { xmas: c.tag === 'xmas' }); return endTurn();
        case 'allget': for (const q of active()) credit(q, c.a, c.t); return endTurn();
        case 'collect': for (const q of others(pid)) charge(q, c.a, `${c.t} (to ${p.name})`, { to: pid, xmas: c.tag === 'xmas' }); return endTurn();
        case 'move': { const to = NODE[c.to]; if (c.to === 'wantsee') return toJail(pid, c.t); const from = p.pos; if (to < from && to !== 0) lapPay(pid); teleport(pid, to); if (to === 0) { lapPay(pid); return endTurn(); } S.step.stage = 'moving'; S.step.until = now() + 1500; return; }
        case 'blackout': return blackout(pid, c.t);
        case 'oilbonus': { const o = S.props.oil; if (o) credit(o.owner, c.a, c.t, 'bank', 'Oil consortium'); else log('Nobody owns the Oil Block yet. The press release was very nice though.'); return endTurn(); }
        case 'airport': return airport(pid);
        case 'choice': case 'call':
          return decide(pid, c.k === 'call' ? 'call' : 'card', { title: c.t, text: c.x, ic: c.ic, who: c.who, opts: c.opts.map((o, i) => ({ id: 'o' + i, l: o.l })), def: 'o' + (c.opts.length - 1), data: { card: c.id } });
      }
      endTurn();
    }
    function resolveOpt(pid, o, what) {
      const p = P(pid);
      let msg = o.msg || '';
      if (o.chance != null) {
        const lucky = R() < o.chance;
        if (o.back != null) { if (o.pay) charge(pid, o.pay, what); if (lucky) { credit(pid, o.back, what); msg = o.ok; } }
        else if (lucky) msg = o.ok; else if (o.pay) charge(pid, o.pay, what);
      } else if (o.pay) charge(pid, o.pay, what);
      if (o.clout) p.clout = Math.max(0, p.clout + o.clout);
      if (msg) tk(pid, 'note', { title: what, text: msg });
      log(`${p.name}: ${msg}`);
    }
    function blackout(pid, why) {
      if (S.fx.noBlackout >= S.round) { log(`${why}... but Parliament fixed de current. Lights stay on!`); cue('lightson', { pid }); return endTurn(); }
      cue('blackout', { pid, why });
      tick_('GPL: CURRENT GONE ACROSS THE MAP');
      const ctx = {}; for (const q of active()) power(q, 'blackout', ctx);
      for (const q of active()) {
        if (ctx.immune === q) continue;
        const amt = q === pid ? 15 * G : 5 * G;
        charge(q, amt, q === pid ? 'Blackout: fridge, freezer and the pepperpot' : 'Blackout: food spoil', { cp: 'GPL' });
        if (ctx.immune) { const f = POWERS[P(ctx.immune).tok][P(ctx.immune).power.vi].f; charge(q, f, `Emergency power from ${nm(ctx.immune)}`, { to: ctx.immune }); }
      }
      log(`${why}. Blackout! Everybody's food spoil.`);
      endTurn();
    }
    function toJail(pid, why) {
      const p = P(pid); p.jail = 1; teleport(pid, NODE.brickdam);
      cue('jail', { pid, why }); log(`${p.name} carried to Brickdam Lockup: ${why}.`);
      tk(pid, 'jail', { title: 'Brickdam Lockup', text: `${why}. Next turn: pay bail, appeal, or wait.` });
      newsEvent('jail', pid); tick_(`${p.name.toUpperCase()} TAKEN TO BRICKDAM`);
      endTurn();
    }
    function carLot(pid) {
      const p = P(pid);
      const all = VEHICLES.filter(v => !p.veh || p.veh.id !== v.id);
      const opts = all.filter(v => liquid(p) + vehValue(p) >= v.price).map(v => ({ id: 'car_' + v.id, l: `${v.ic} ${v.name}`, sub: `${money(v.price)}${p.veh ? ` (${money(Math.max(0, v.price - vehValue(p)))} after trade-in)` : ''}` }));
      const cheapest = all.filter(v => liquid(p) + vehValue(p) < v.price)[0];
      opts.push({ id: 'skip', l: 'Just looking' });
      return decide(pid, 'carlot', { title: 'Robb Street Car Lot', text: (p.veh ? `Trade in your ${VEHICLES.find(v => v.id === p.veh.id).name} (worth ${money(vehValue(p))}) for something flashier?` : 'Salesman: "Boss, this one is foreign-used, only drive to church."') + (opts.length === 1 && cheapest ? ` Cheapest here is ${money(cheapest.price)}; you have ${money(liquid(p))}.` : ''), opts, def: 'skip', ic: '🚗' });
    }
    function buyCar(pid, vid) {
      const p = P(pid), v = VEHICLES.find(x => x.id === vid); if (!v) return { err: 'No such car' };
      const trade = vehValue(p);
      const need = Math.max(0, v.price - trade);
      if (liquid(p) < need) return { err: `Need ${money(need)}` };
      if (p.veh) { const old = p.veh; p.veh = null; credit(pid, trade, `Trade-in: ${VEHICLES.find(x => x.id === old.id).name}`, 'bank', 'Car lot'); }
      const r = spend(pid, v.price, 'mix', `Bought ${v.name}`, 'Robb St Car Lot');
      if (r.err) return r;
      p.veh = { id: v.id, ins: false, fit: false, tint: v.tint };
      p.clout += v.clout;
      cue('car', { pid, veh: v.id }); log(`${p.name} drove off in a ${v.name}!`); newsEvent('car', pid, v.name);
      return { ok: true };
    }
    function policeStop(pid) {
      const p = P(pid);
      if (!p.veh) { log(`${p.name} walked past the Heroes Highway police stop. Officer: "Merry Christmas, walk good."`); cue('police', { pid, walk: true }); return endTurn(); }
      const fines = []; if (!p.veh.ins) fines.push(['Insurance', 25 * G]); if (!p.veh.fit) fines.push(['Fitness', 10 * G]); if (p.veh.tint) fines.push(['Tint', 15 * G]);
      cue('police', { pid, fines: fines.length });
      newsEvent('police', pid);
      if (!fines.length) { p.clout += 1; log(`${p.name}'s papers all good at Heroes Highway. Officer disappointed.`); tk(pid, 'note', { title: 'Heroes Highway', text: 'Insurance ✓ Fitness ✓ No tint ✓. Officer had to let you go. +1 clout' }); return endTurn(); }
      const total = fines.reduce((s, f) => s + f[1], 0);
      const big = p.veh.id === 'cruiser';
      const opts = [{ id: 'pay', l: `Pay fine ${money(total)} via MMG` }, { id: 'contest', l: 'Contest it (50/50: free or double)' }];
      if (big) opts.push({ id: 'boss', l: '"You know who I is?" (needs 5+ clout)' });
      return decide(pid, 'police', { title: 'Heroes Highway Police Stop', text: 'Officer: "License and documents, boss."', ic: '🚨', opts, def: 'pay', data: { fines, total } });
    }
    function partyOffer(pid) {
      const ch = CHALLENGES[ri(CHALLENGES.length)];
      if (!others(pid).length) { log('Seawall lime, but nobody else around to judge.'); return endTurn(); }
      return decide(pid, 'party', { title: 'Seawall Lime Challenge', text: ch, ic: '🎤', opts: [{ id: 'go', l: 'Do it! (room votes, win 4 Grangers)' }, { id: 'skip', l: 'Skip, I shy' }], def: 'skip', data: { ch } });
    }
    function graVisit(pid) {
      const p = P(pid);
      if (S.fx.noTax >= S.round) { log(`${p.name} visited GRA during the Tax Holiday. Officer just waved.`); return endTurn(); }
      const a = Math.max(20 * G, Math.min(80 * G, Math.round(liquid(p) * .1 / 1000) * 1000));
      cue('gra', { pid });
      return decide(pid, 'gra', { title: 'GRA Wants To See Yuh', text: `Provisional assessment: ${money(a)}. The officer has a towering folder.`, ic: '📑', opts: [{ id: 'pay', l: `Pay ${money(a)}` }, { id: 'contest', l: 'Contest (50/50: nothing or 1.5x)' }], def: 'pay', data: { a } });
    }
    function airport(pid) {
      cue('call', { pid, who: AIRPORT.who });
      return decide(pid, 'call', { title: 'Incoming call', who: AIRPORT.who, text: AIRPORT.x, ic: '✈️', opts: AIRPORT.opts.map((o, i) => ({ id: 'o' + i, l: o.l })), def: 'o1', data: { airport: true } });
    }

    /* ---------- decisions ---------- */
    function answer(pid, opt) {
      const st = S.step, d = st && st.dec;
      if (!d || d.pid !== pid || st.stage !== 'decide') return { err: 'Nothing to decide right now' };
      const o = d.opts.find(x => x.id === opt); if (!o) return { err: 'Unknown choice' };
      if (o.dis) return { err: 'You can\'t afford that one' };
      const p = P(pid), k = d.kind;
      st.dec = null; st.stage = 'resolve';
      if (k === 'jail') {
        if (opt === 'bail') { const r = spend(pid, 20 * G, 'mix', 'Bail at Brickdam', 'Brickdam Lockup'); if (r.err) { charge(pid, 20 * G, 'Bail at Brickdam (on credit)'); } p.jail = 0; st.stage = 'roll'; st.dl = now() + T.roll; log(`${p.name} paid bail and is free.`); touch(); return { ok: true }; }
        if (opt === 'appeal') { const d1 = 1 + ri(6), d2 = 1 + ri(6); if (d1 === d2) { p.jail = 0; log(`${p.name} won the appeal with doubles!`); move(pid, d1 + d2, { d1, d2 }); } else { cue('dice', { pid, d1, d2 }); p.jail++; if (p.jail > 2) { p.jail = 0; log(`${p.name} lost the appeal but served their time. Free next turn.`); } else log(`${p.name} lost the appeal (${d1}+${d2}).`); endTurn(); } return { ok: true }; }
        p.jail++; if (p.jail > 2) p.jail = 0; log(`${p.name} waits in the lockup.`); endTurn(); return { ok: true };
      }
      if (k === 'buy') {
        if (opt === 'pass') return startAuction(pid, d.data.prop), { ok: true };
        const b = BOARD[NODE[d.data.prop]], pw = payWith(pid, opt, b.price);
        const r = pw.err ? pw : buyProp(pid, b.id, 'mix', b.price);
        if (r.err) { st.dec = d; st.stage = 'decide'; return r; }
        endTurn(); return { ok: true };
      }
      if (k === 'upgrade') { if (opt !== 'skip') { const pw = payWith(pid, opt, upCost(d.data.prop)); const r = pw.err ? pw : upgrade(pid, d.data.prop); if (r.err) { st.dec = d; st.stage = 'decide'; return r; } } endTurn(); return { ok: true }; }
      if (k === 'card' || k === 'call') {
        if (d.data.airport) { resolveOpt(pid, AIRPORT.opts[+opt.slice(1)], 'Auntie at CJIA'); return endTurn(), { ok: true }; }
        const c = CARDS.find(x => x.id === d.data.card);
        if (c.k === 'pay') { // dispute flow
          if (opt === 'dispute') { if (R() < c.dispute) { tk(pid, 'note', { title: 'Dispute won', text: 'The bank "found the error". No charge.' }); log(`${p.name} disputed "${c.t}" and won!`); } else { charge(pid, c.a, c.t + ' (dispute lost)', { acct: c.acct }); log(`${p.name} disputed and lost. Paid anyway.`); } }
          else charge(pid, c.a, c.t, { acct: c.acct });
          return endTurn(), { ok: true };
        }
        resolveOpt(pid, c.opts[+opt.slice(1)], c.t); return endTurn(), { ok: true };
      }
      if (k === 'carlot') { if (opt.startsWith('car_')) { const r = buyCar(pid, opt.slice(4)); if (r.err) { st.dec = d; st.stage = 'decide'; return r; } } endTurn(); return { ok: true }; }
      if (k === 'police') {
        const { total, fines } = d.data; const w = fines.map(f => f[0]).join(', ');
        if (opt === 'pay') { charge(pid, total, `Police fine (${w})`, { acct: 'mmg', cp: 'Heroes Highway police' }); p.stats.fines += total; }
        else if (opt === 'contest') { if (R() < .5) { tk(pid, 'note', { title: 'Contest won', text: 'You talked for 9 minutes straight. Officer let you go just to stop the talking.' }); log(`${p.name} contested the fine and walked free!`); } else { charge(pid, total * 2, `Police fine doubled (${w})`, { acct: 'mmg', cp: 'Heroes Highway police' }); p.stats.fines += total * 2; log(`${p.name} contested and lost. Fine doubled.`); } }
        else if (opt === 'boss') { if (p.clout >= 5 && R() < .75) { log(`${p.name}: "You know who I is?" Officer saluted. Satire, obviously.`); tk(pid, 'note', { title: 'Big Man energy', text: 'The officer recognised the Land Cruiser and waved you through.' }); } else { charge(pid, total * 2, 'Police fine doubled (attitude)', { acct: 'mmg', cp: 'Heroes Highway police' }); p.stats.fines += total * 2; log(`${p.name} tried "You know who I is?". The officer did not know. Double fine.`); } }
        return endTurn(), { ok: true };
      }
      if (k === 'party') { if (opt === 'go') return startChallenge(pid, d.data.ch), { ok: true }; log(`${p.name} skipped the seawall challenge. Shy.`); return endTurn(), { ok: true }; }
      if (k === 'gra') {
        const a = d.data.a;
        if (opt === 'pay') charge(pid, a, 'GRA assessment', { acct: 'bank', cp: 'GRA (parody)' });
        else if (R() < .5) { tk(pid, 'note', { title: 'GRA', text: 'The officer went on lunch at 10:45 and never came back. Case closed.' }); log(`${p.name} contested GRA and won.`); }
        else { charge(pid, Math.round(a * 1.5), 'GRA assessment (contest lost)', { acct: 'bank', cp: 'GRA (parody)' }); log(`${p.name} contested GRA and lost.`); }
        return endTurn(), { ok: true };
      }
      endTurn(); return { ok: true };
    }
    function timeoutDecision() { const d = S.step.dec; if (d) { const def = d.opts.find(o => o.id === d.def && !o.dis) ? d.def : d.opts.filter(o => !o.dis).slice(-1)[0].id; answer(d.pid, def); } }

    /* ---------- group phases: auction, budget vote, seawall challenge ---------- */
    function startAuction(pid, id) {
      const b = BOARD[NODE[id]];
      const min = Math.max(5 * G, Math.round(b.price * .1 / 5000) * 5000);
      S.group = { kind: 'auction', t0: now(), prop: id, bid: 0, min, leader: null, bids: [], dl: now() + T.auction, from: pid };
      S.step.stage = 'group';
      cue('auction', { node: id }); log(`${b.name} goes to auction! Bids open at ${money(min)}.`);
      touch();
    }
    function bid(pid, amt) {
      const g = S.group; if (!g || g.kind !== 'auction') return { err: 'No auction right now' };
      const p = P(pid); amt = Math.round(+amt);
      const need = g.bid ? g.bid + 5 * G : g.min;
      if (!(amt >= need)) return { err: `Bid must be at least ${money(need)}` };
      if (liquid(p) < amt) return { err: `You only have ${money(liquid(p))} liquid` };
      g.bid = amt; g.leader = pid; g.bids.push([pid, amt]);
      g.dl = Math.max(g.dl, now() + 5000);
      cue('bid', { pid, amt }); touch(); return { ok: true };
    }
    function closeAuction() {
      const g = S.group; S.group = null;
      const b = BOARD[NODE[g.prop]];
      if (g.leader && liquid(P(g.leader)) >= g.bid) {
        buyProp(g.leader, g.prop, 'mix', g.bid, 'auction'); P(g.leader).stats.auctions++;
        cue('sold', { pid: g.leader, node: g.prop, amt: g.bid });
      } else { cue('sold', { node: g.prop, none: true }); log(`No bids for ${b.name}. Still for sale.`); }
      endTurn();
    }
    function startVote(pid) {
      S.group = { kind: 'vote', opts: BUDGET.map(b => b.id), votes: {}, dl: now() + T.vote, from: pid };
      S.step.stage = 'group';
      cue('vote', {}); log(`${nm(pid)} called a Budget vote in Parliament! Everybody vote on your phone.`);
      touch();
    }
    function vote(pid, v) {
      const g = S.group; if (!g || !P(pid)) return { err: 'No vote right now' };
      if (g.kind === 'vote') { if (!g.opts.includes(v)) return { err: 'Bad option' }; g.votes[pid] = v; }
      else if (g.kind === 'challenge' && g.stage === 'vote') { if (pid === g.pid) return { err: 'You can\'t vote for yourself' }; if (!['yes', 'no'].includes(v)) return { err: 'Bad vote' }; g.votes[pid] = v; }
      else return { err: 'No vote right now' };
      touch();
      const voters = g.kind === 'vote' ? active() : others(g.pid);
      if (voters.filter(x => !isAway(x)).every(x => g.votes[x])) g.dl = Math.min(g.dl, now() + 1200);
      return { ok: true };
    }
    function closeVote() {
      const g = S.group; S.group = null;
      const tally = {}; for (const v of Object.values(g.votes)) tally[v] = (tally[v] || 0) + 1;
      const top = Math.max(0, ...Object.values(tally)), win = Object.keys(tally).filter(k => tally[k] === top);
      if (!top || win.length > 1) { cue('voted', { none: true, tally }); log('Parliament deadlocked. Recount scheduled for never.'); return endTurn(); }
      const w = win[0], B = BUDGET.find(b => b.id === w);
      cue('voted', { win: w, tally });
      if (w === 'grant') active().forEach(q => credit(q, 25 * G, 'Budget: Cash Grant', 'bank', 'Ministry of Finance (parody)'));
      if (w === 'subsidy') active().forEach(q => { const n = P(q).props.length; if (n) credit(q, n * 8 * G, 'Budget: Business Subsidy', 'bank', 'Ministry of Finance (parody)'); });
      if (w === 'infra') S.fx.noBlackout = S.round + 2;
      if (w === 'tax') S.fx.noTax = S.round + 2;
      log(`Parliament passed: ${B.l}. ${B.x}`); tick_(`PARLIAMENT PASSES ${B.l.toUpperCase()}`);
      endTurn();
    }
    function startChallenge(pid, ch) {
      S.group = { kind: 'challenge', pid, ch, stage: 'perform', votes: {}, dl: now() + T.perform };
      S.step.stage = 'group';
      cue('challenge', { pid, ch }); log(`${nm(pid)} takes the Seawall challenge: ${ch}`);
      touch();
    }
    function challengeNext(pid) { const g = S.group; if (!g || g.kind !== 'challenge' || g.stage !== 'perform') return { err: 'Not now' }; if (pid && pid !== g.pid && pid !== 'host') return { err: 'Only the performer can end it' }; g.stage = 'vote'; g.dl = now() + T.cvote; cue('cvote', { pid: g.pid }); touch(); return { ok: true }; }
    function closeChallenge() {
      const g = S.group; S.group = null;
      const y = Object.values(g.votes).filter(v => v === 'yes').length, n = Object.values(g.votes).filter(v => v === 'no').length;
      const p = P(g.pid);
      if (y > n) { credit(g.pid, 20 * G, 'Seawall challenge: the room voted YES', 'cash', 'The crowd'); p.clout += 1; p.stats.perf++; log(`The room loved it! ${p.name} wins 4 Grangers (${money(20 * G)}). ${y} yes, ${n} no.`); newsEvent('party', g.pid); }
      else log(y === n ? `Tie vote (${y}-${n}). No Grangers, but respect.` : `The room said no (${y}-${n}). Tough crowd.`);
      cue('cresult', { pid: g.pid, y, n });
      endTurn();
    }

    function endTurn() {
      if (S.phase !== 'play') return;
      checkMissions();
      S.ti++;
      S.step = { pid: null, stage: 'gap', until: now() + 1600 };
      touch();
    }

    /* ---------- missions ---------- */
    function checkMissions() {
      for (const pid of active()) {
        const p = P(pid), m = p.mission; if (!m || m.done) continue;
        const ok = {
          props3: () => p.props.length >= 3, vehicle: () => p.veh && p.veh.ins && p.veh.fit, auction: () => p.stats.auctions > 0,
          rent100: () => p.stats.rentIn >= 100 * G, gift2: () => p.stats.gifts.length >= 2, upgrade3: () => p.stats.upgrades >= 3,
          clout6: () => p.clout >= 6, trade: () => p.stats.trades > 0, bank400: () => p.bank >= 400 * G,
        }[m.id];
        if (ok && ok()) { m.done = true; const M = MISSIONS.find(x => x.id === m.id); credit(pid, M.r, 'Secret mission complete!', 'bank', 'Mission control'); tk(pid, 'mission', { title: 'Secret mission complete!', text: `${M.t}. +${money(M.r)}` }); log(`${p.name} completed a secret mission!`); }
      }
    }

    /* ---------- free actions any time (wallet, empire, bacchanal) ---------- */
    function moveMoney(pid, from, to, amt) {
      const p = P(pid); amt = Math.round(+amt);
      if (!ACCTS.includes(from) || !ACCTS.includes(to) || from === to) return { err: 'Pick two different accounts' };
      if (!(amt >= 1000)) return { err: 'Minimum G$1,000' };
      const fee = from === 'bank' && to === 'cash' ? 500 : 0;
      if (p[from] < amt + fee) return { err: `Not enough in ${ACCT_NAME[from]}` };
      if (fee) xfer([pid, from], 'T', fee, 'ATM fee', '', 'Bank of Bacchanal');
      xfer([pid, from], 'E', amt, `Moved to ${ACCT_NAME[to]}`, '', 'You');
      xfer('E', [pid, to], amt, `Moved from ${ACCT_NAME[from]}`, 'You');
      checkMissions();
      return { ok: true, msg: `${money(amt)} moved ${ACCT_NAME[from]} → ${ACCT_NAME[to]}${fee ? ' (ATM fee G$500)' : ''}` };
    }
    function sendMMG(pid, to, amt, note) {
      const p = P(pid), q = P(to); amt = Math.round(+amt);
      if (!q || q.gone || to === pid) return { err: 'Pick a player' };
      if (!(amt >= 1000)) return { err: 'Minimum G$1,000' };
      if (p.mmg < amt) return { err: `Only ${money(p.mmg)} on MMG. Top up from Bank in Wallet.` };
      xfer([pid, 'mmg'], [to, 'mmg'], amt, `MMG ${to === pid ? '' : 'to ' + q.name}`, p.name, q.name);
      if (!p.stats.gifts.includes(to)) p.stats.gifts.push(to);
      inbox(to, { from: pid, kind: 'mmg', text: `sent you ${money(amt)} on MMG${note ? `: "${String(note).slice(0, 60)}"` : ''}` });
      tk(to, 'money', { amt, title: `MMG from ${p.name}`, acct: 'mmg' });
      checkMissions();
      return { ok: true, msg: `Sent ${money(amt)} to ${q.name}` };
    }
    function inbox(pid, m) { const p = P(pid); if (!p) return; p.inbox.push({ id: ++S.seq, t: now(), read: false, ...m }); if (p.inbox.length > 40) p.inbox.shift(); touch(); }
    function message(pid, to, text) {
      const p = P(pid); if (!P(to) || to === pid) return { err: 'Pick a player' };
      if (now() - p.msgT < 2500) return { err: 'Easy nah, wait a second' };
      p.msgT = now(); inbox(to, { from: pid, kind: 'msg', text: String(text).slice(0, 80) }); return { ok: true, msg: 'Sent' };
    }
    function borrow(pid, amt) {
      const p = P(pid); amt = Math.round(+amt / 1000) * 1000;
      if (!(amt >= 10 * G)) return { err: 'Minimum loan G$10,000' };
      if (amt > loanMax(p)) return { err: `You can borrow up to ${money(loanMax(p))} (half your property value)` };
      xfer('T', [pid, 'bank'], amt, 'Loan from Bank of Bacchanal', 'Bank of Bacchanal'); p.loan += Math.round(amt * 1.1);
      return { ok: true, msg: `Borrowed ${money(amt)}. You owe ${money(Math.round(amt * 1.1))} (10% fee).` };
    }
    function repay(pid, amt) {
      const p = P(pid); amt = Math.min(Math.round(+amt), p.loan);
      if (!(amt > 0)) return { err: 'No loan to repay' };
      if (p.bank < amt) return { err: 'Not enough in Bank' };
      xfer([pid, 'bank'], 'T', amt, 'Loan repayment', '', 'Bank of Bacchanal'); p.loan -= amt;
      return { ok: true, msg: `Repaid ${money(amt)}` };
    }
    function payDebts(pid) { const before = debtTotal(P(pid)); settleDebts(pid); const d = before - debtTotal(P(pid)); return d > 0 ? { ok: true, msg: `Paid ${money(d)} of debts` } : { err: 'No money to pay debts with' }; }
    function garage(pid, what) {
      const p = P(pid); if (!p.veh) return { err: 'No vehicle yet. Visit the Robb St Car Lot.' };
      const v = VEHICLES.find(x => x.id === p.veh.id);
      const cost = { ins: Math.round(v.price * .05 / 1000) * 1000, fit: 8 * G, tint: 5 * G }[what];
      if (what === 'sell') { const val = vehValue(p); p.veh = null; p.clout = Math.max(0, p.clout - v.clout); credit(pid, val, `Sold ${v.name}`, 'bank', 'Car lot'); return { ok: true, msg: `Sold for ${money(val)}` }; }
      if (cost == null) return { err: 'Unknown' };
      if (what === 'tint' ? !p.veh.tint : p.veh[what]) return { err: 'Already sorted' };
      const r = spend(pid, cost, 'mix', { ins: 'Insurance policy (SIBC-ish parody)', fit: 'Fitness certificate', tint: 'Tint removal' }[what], { ins: 'Insurance office', fit: 'Licence office', tint: 'Tint man' }[what]);
      if (r.err) return r;
      if (what === 'tint') { p.veh.tint = false; p.clout = Math.max(0, p.clout - 1); } else p.veh[what] = true;
      checkMissions();
      return { ok: true, msg: 'Done' };
    }
    function offerTrade(pid, o) {
      const p = P(pid), q = P(o.to);
      if (!q || q.gone || o.to === pid) return { err: 'Pick a player' };
      const give = { prop: o.giveProp || null, cash: Math.max(0, Math.round(+o.giveCash || 0)) }, want = { prop: o.wantProp || null, cash: Math.max(0, Math.round(+o.wantCash || 0)) };
      if (!give.prop && !give.cash && !want.prop && !want.cash) return { err: 'Offer something' };
      if (give.prop && (!S.props[give.prop] || S.props[give.prop].owner !== pid)) return { err: 'You don\'t own that' };
      if (want.prop && (!S.props[want.prop] || S.props[want.prop].owner !== o.to)) return { err: 'They don\'t own that' };
      if (give.cash > p.mmg) return { err: `You only have ${money(p.mmg)} on MMG` };
      if (Object.values(S.trades).filter(t => t.st === 'open' && t.from === pid).length >= 3) return { err: 'You already have 3 open offers' };
      const id = 't' + (++S.seq);
      S.trades[id] = { id, from: pid, to: o.to, give, want, st: 'open', exp: now() + 180000 };
      inbox(o.to, { from: pid, kind: 'trade', trade: id, text: 'sent you a deal' });
      tk(o.to, 'trade', { title: `Deal from ${p.name}`, text: tradeText(S.trades[id], o.to) });
      return { ok: true, msg: `Offer sent to ${q.name}` };
    }
    function tradeText(t, viewer) {
      const pn = id => BOARD[NODE[id]].name;
      const g = [t.give.prop && pn(t.give.prop), t.give.cash && money(t.give.cash)].filter(Boolean).join(' + ') || 'nothing';
      const w = [t.want.prop && pn(t.want.prop), t.want.cash && money(t.want.cash)].filter(Boolean).join(' + ') || 'nothing';
      return viewer === t.to ? `${nm(t.from)} gives you ${g} for your ${w}` : `You give ${nm(t.to)} ${g} for their ${w}`;
    }
    function respondTrade(pid, id, yes) {
      const t = S.trades[id]; if (!t || t.st !== 'open') return { err: 'That deal is no longer open' };
      if (pid !== t.to && !(pid === t.from && !yes)) return { err: 'Not your deal' };
      if (!yes) { t.st = pid === t.from ? 'cancelled' : 'rejected'; inbox(t.from === pid ? t.to : t.from, { from: pid, kind: 'msg', text: pid === t.from ? 'cancelled their deal' : 'rejected your deal' }); touch(); return { ok: true, msg: 'Deal declined' }; }
      const a = P(t.from), b = P(t.to);
      const err = (t.give.prop && S.props[t.give.prop]?.owner !== t.from) ? `${a.name} no longer owns that property`
        : (t.want.prop && S.props[t.want.prop]?.owner !== t.to) ? 'You no longer own that property'
        : t.give.cash > a.mmg ? `${a.name} doesn't have the MMG anymore` : t.want.cash > b.mmg ? `You need ${money(t.want.cash)} on MMG` : (S.group && S.group.kind === 'auction') ? 'Wait for the auction to finish' : '';
      if (err) return { err };
      if (t.give.cash) xfer([t.from, 'mmg'], [t.to, 'mmg'], t.give.cash, `Deal with ${b.name}`, a.name, b.name);
      if (t.want.cash) xfer([t.to, 'mmg'], [t.from, 'mmg'], t.want.cash, `Deal with ${a.name}`, b.name, a.name);
      const mv = (prop, from, to) => { S.props[prop].owner = to; P(from).props = P(from).props.filter(x => x !== prop); P(to).props.push(prop); };
      if (t.give.prop) mv(t.give.prop, t.from, t.to);
      if (t.want.prop) mv(t.want.prop, t.to, t.from);
      t.st = 'done'; a.stats.trades++; b.stats.trades++;
      inbox(t.from, { from: pid, kind: 'msg', text: 'ACCEPTED your deal ✅' });
      cue('deal', { a: t.from, b: t.to }); log(`Deal done between ${a.name} and ${b.name}! ${tradeText(t, null).replace(/^You give/, a.name + ' gives')}`);
      checkMissions();
      return { ok: true, msg: 'Deal done!' };
    }
    function reactNews(pid, id, r) {
      if (!REACTIONS.some(x => x.id === r)) return { err: 'Bad reaction' };
      const k = id + '|' + pid, prev = S.reactBy[k];
      const o = S.react[id] = S.react[id] || {};
      if (prev) o[prev] = Math.max(0, (o[prev] || 1) - 1);
      if (prev === r) { delete S.reactBy[k]; } else { S.reactBy[k] = r; o[r] = (o[r] || 0) + 1; }
      touch(); return { ok: true };
    }
    function shareNews(pid, fid, to) {
      const p = P(pid), it = p.feed.find(f => f.fid === fid); if (!it || !P(to) || to === pid) return { err: 'Pick a player' };
      if (now() - p.msgT < 2500) return { err: 'Easy nah, wait a second' };
      p.msgT = now();
      inbox(to, { from: pid, kind: 'story', text: 'shared a story with you', story: { h: it.h, p: it.p, ic: it.ic } });
      return { ok: true, msg: `Shared with ${nm(to)}` };
    }
    function tvNews(pid, fid) {
      const p = P(pid), it = p.feed.find(f => f.fid === fid); if (!it) return { err: 'Story gone' };
      if (now() - (p.tvT || 0) < 60000) return { err: 'You can send one story to the TV per minute' };
      p.tvT = now(); cue('repost', { pid, h: it.h, ic: it.ic }); tick_(`${p.name.toUpperCase()} SHARED: ${it.h}`);
      return { ok: true, msg: 'Sent to the TV!' };
    }
    function sideAnswer(pid, to) {
      const p = P(pid), s = p.side; if (!s) return { err: 'Nothing to pick' };
      if (!P(to) || to === pid || P(to).gone) return { err: 'Pick a player' };
      p.side = null; credit(to, s.amt, `${p.name} shared their ${s.title}`, 'mmg', p.name);
      log(`${p.name} shared ${money(s.amt)} with ${nm(to)}.`); cue('share', { pid, to, amt: s.amt });
      return { ok: true };
    }

    /* ---------- the clock ---------- */
    function tick() {
      const t = now();
      if (S.phase === 'play' && !S.paused) {
        const st = S.step;
        if (st) {
          if (st.stage === 'intro' && t >= S.introUntil) { S.ti = 0; beginTurn(); }
          else if (st.stage === 'gap' && t >= st.until) beginTurn();
          else if (st.stage === 'roll' && t >= st.dl) roll(st.pid);
          else if (st.stage === 'moving' && t >= st.until) land(st.pid);
          else if (st.stage === 'decide' && st.dec && t >= st.dec.dl) timeoutDecision();
          else if (st.stage === 'group' && S.group && t >= S.group.dl) {
            const g = S.group;
            if (g.kind === 'auction') closeAuction(); else if (g.kind === 'vote') closeVote();
            else if (g.kind === 'challenge') { if (g.stage === 'perform') challengeNext('host'); else closeChallenge(); }
          }
        }
        for (const pid of active()) { const p = P(pid); if (p.side && t >= p.side.dl) { const o = others(pid); if (o.length) sideAnswer(pid, o[ri(o.length)]); else p.side = null; } }
        for (const id in S.trades) { const tr = S.trades[id]; if (tr.st === 'open' && t >= tr.exp) { tr.st = 'expired'; touch(); } }
      }
      if (S.phase !== 'over') for (const pid of active()) { const p = P(pid); if (t >= p.nextNews) { deliverNews(pid, 1 + (R() < .35 ? 1 + ri(2) : 0)); p.nextNews = t + 20000 + ri(25000); } else if (p.feedQ.some(x => x.ev && x.due <= t)) deliverNews(pid, 1); }
      const d = dirty; dirty = false; return d;
    }

    /* ---------- the end ---------- */
    function finish() {
      if (S.phase === 'over') return;
      for (const pid of active()) { const p = P(pid); if (p.power && !p.power.fired) { p.power.late = true; credit(pid, 15 * G, `Your ${tokName(p.tok)} had a lil something after all`); } }
      const ps = active().map(P);
      const rows = ps.map(p => ({ pid: p.pid, name: p.name, tok: p.tok, col: p.col, nw: netWorth(p), liquid: liquid(p), props: p.props.length, clout: p.clout, debt: debtTotal(p), rent: p.stats.rentIn, upgrades: p.stats.upgrades, fines: p.stats.fines, bank: p.bank, bush: p.props.filter(id => S.props[id].lvl === 0).length })).sort((a, b) => b.nw - a.nw);
      const best = (k, cond = () => true) => { const c = rows.filter(r => r[k] > 0 && cond(r)).sort((a, b) => b[k] - a[k]); return c[0] && c[0].pid; };
      const awards = [
        ['De Oil Daddy', 'Highest net worth', rows[0] && rows[0].pid],
        ['Christmas Grinch', 'Collected the most rent', best('rent')],
        ['Facebook Millionaire', 'Most clout', best('clout')],
        ['De Minister of Finance', 'Biggest bank balance', best('bank')],
        ['Come Back January', 'Most debt', best('debt')],
        ['Heroes Highway Regular', 'Paid the most police fines', best('fines')],
        ['Promising Contractor', 'Most bush lots never built', best('bush')],
      ].filter(a => a[2]).map(([t, why, pid]) => ({ t, why, pid }));
      const powers = ps.map(p => { const pw = POWERS[p.tok][p.power ? p.power.vi : 0]; return { pid: p.pid, tok: p.tok, name: pw.n, fired: !!(p.power && p.power.fired), line: pw.line, round: p.power && p.power.at }; });
      S.final = { rows, awards, powers };
      S.phase = 'over'; S.step = null; S.group = null;
      cue('finale', {}); log('Old Year\'s Night! Fireworks! Final results are in.');
      touch();
    }

    /* ---------- views ---------- */
    function pubPlayers() { return active().map(pid => { const p = P(pid); return { pid, name: p.name, tok: p.tok, col: p.col, pos: p.pos, clout: p.clout, np: p.props.length, veh: p.veh && p.veh.id, jail: p.jail, on: !isAway(pid) }; }); }
    function pub() {
      const st = S.step;
      return { phase: S.phase, round: S.round, maxR: S.maxR, date: S.round ? dateOf(S.round) : CALENDAR[0], turn: st && st.pid, stage: st && st.stage, players: pubPlayers(), props: S.props, paused: !!S.paused };
    }
    function phoneView(pid) {
      const p = P(pid); if (!p) return null;
      const st = S.step, g = S.group, nw = netWorth(p);
      const v = {
        pub: pub(),
        me: {
          pid, name: p.name, tok: p.tok, col: p.col, cash: p.cash, mmg: p.mmg, bank: p.bank, liquid: liquid(p), nw, status: statusOf(nw), clout: p.clout, pos: p.pos, jail: p.jail,
          debts: p.debts.reduce((s, d) => s + d.amt, 0), loan: p.loan, loanMax: loanMax(p), recv: p.recv,
          veh: p.veh && { ...p.veh, ...VEHICLES.find(x => x.id === p.veh.id), value: vehValue(p), insCost: Math.round(VEHICLES.find(x => x.id === p.veh.id).price * .05 / 1000) * 1000 },
          props: p.props.map(id => ({ id, lvl: S.props[id].lvl, value: propValue(id), rent: rentOf(id), up: upCost(id), sell: sellValue(id) })),
          mission: p.mission && { ...MISSIONS.find(m => m.id === p.mission.id), done: p.mission.done },
          power: p.power && p.power.fired ? { n: POWERS[p.tok][p.power.vi].n, fx: p.power.result } : null,
          side: p.side && { kind: p.side.kind, amt: p.side.amt, title: p.side.title, dl: p.side.dl },
        },
        dec: st && st.dec && st.dec.pid === pid ? { kind: st.dec.kind, id: st.dec.id, title: st.dec.title, text: st.dec.text, opts: st.dec.opts, def: st.dec.def, ic: st.dec.ic, who: st.dec.who, dl: st.dec.dl, prop: st.dec.data && st.dec.data.prop, cost: st.dec.data && st.dec.data.cost, ms: st.dec.ms } : null,
        roll: st && st.stage === 'roll' && st.pid === pid ? { dl: st.dl, n: st.n } : null,
        group: g ? (g.kind === 'auction' ? { kind: 'auction', dl0: g.t0, prop: g.prop, bid: g.bid, min: g.min, leader: g.leader, dl: g.dl } : g.kind === 'vote' ? { kind: 'vote', opts: g.opts, mine: g.votes[pid] || null, n: Object.keys(g.votes).length, dl: g.dl } : { kind: 'challenge', pid: g.pid, ch: g.ch, stage: g.stage, mine: g.votes[pid] || null, dl: g.dl }) : null,
        trades: Object.values(S.trades).filter(t => t.st === 'open' && (t.from === pid || t.to === pid)).map(t => ({ id: t.id, from: t.from, to: t.to, text: tradeText(t, pid), mine: t.from === pid, exp: t.exp })),
        tk: p.tk,
        last: S.log.slice(-4).map(l => l.text),
        final: S.phase === 'over' && S.final ? { rank: S.final.rows.findIndex(r => r.pid === pid) + 1, of: S.final.rows.length, row: S.final.rows.find(r => r.pid === pid), awards: S.final.awards.filter(a => a.pid === pid), power: S.final.powers.find(x => x.pid === pid) } : null,
      };
      return v;
    }
    const parts = pid => { const p = P(pid); return { feed: p.feed.map(f => ({ ...f, rx: S.react[f.id] || null, my: S.reactBy[f.id + '|' + pid] || null })), ledger: p.ledger.slice(-40), inbox: p.inbox.slice(-30) }; };

    // money audit: must always be zero
    function audit() { let s = S.treasury + S.escrow; for (const pid in S.players) { const p = S.players[pid]; s += p.cash + p.mmg + p.bank; } return s; }

    // one entry point for phone commands
    function act(pid, a) {
      const p = P(pid); if (!p) return { err: 'Not in this game' };
      p.seen = now();
      if (S.phase === 'over' && a.a !== 'react') return { err: 'Game over' };
      if (S.paused && ['roll', 'dec', 'bid'].includes(a.a)) return { err: 'Game is paused' };
      switch (a.a) {
        case 'roll': return roll(pid);
        case 'dec': if (!S.step || !S.step.dec || S.step.dec.id !== a.id) return { err: 'That choice expired' }; return answer(pid, a.opt);
        case 'bid': return bid(pid, a.amt);
        case 'vote': return vote(pid, a.v);
        case 'cdone': return challengeNext(pid);
        case 'move': return moveMoney(pid, a.from, a.to, a.amt);
        case 'mmg': return sendMMG(pid, a.to, a.amt, a.note);
        case 'msg': return message(pid, a.to, a.text);
        case 'borrow': return borrow(pid, a.amt);
        case 'repay': return repay(pid, a.amt);
        case 'paydebt': return payDebts(pid);
        case 'up': return upgrade(pid, a.prop);
        case 'sell': return sellProp(pid, a.prop);
        case 'garage': return garage(pid, a.what);
        case 'trade': return offerTrade(pid, a);
        case 'tresp': return respondTrade(pid, a.id, !!a.yes);
        case 'react': return reactNews(pid, a.id, a.r);
        case 'share': return shareNews(pid, a.fid, a.to);
        case 'tv': return tvNews(pid, a.fid);
        case 'side': return sideAnswer(pid, a.to);
        case 'read': p.inbox.forEach(m => m.read = true); touch(); return { ok: true, quiet: true };
      }
      return { err: 'Unknown action' };
    }

    return {
      S, act, join, start, tick, remove, finish, phoneView, parts, pub, netWorth: pid => netWorth(P(pid)), audit,
      pause(on) { S.paused = on; if (!on && S.step) { const t = now(); if (S.step.dl) S.step.dl = Math.max(S.step.dl, t + 8000); if (S.step.dec) S.step.dec.dl = Math.max(S.step.dec.dl, t + 8000); if (S.group) S.group.dl = Math.max(S.group.dl, t + 6000); } touch(); },
      skip() { const st = S.step; if (!st) return; if (st.stage === 'roll') roll(st.pid); else if (st.stage === 'decide') timeoutDecision(); else if (st.stage === 'group' && S.group) S.group.dl = 0; else if (st.stage === 'intro') S.introUntil = 0; touch(); },
      endChallenge: () => challengeNext('host'),
      touch, money, liquid: pid => liquid(P(pid)), dateOf, tokName, rentOf, nm,
      _power: power, _debug: { charge, credit, blackout, toJail, land, move },
    };
  }
  const API = { create, load, money: n => 'G$' + Math.round(n).toLocaleString('en-US') };
  root.BHE = API;
  if (typeof module !== 'undefined') module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
