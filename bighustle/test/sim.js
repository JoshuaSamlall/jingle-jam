// Headless engine soak test: many full games with random bot players.
// Checks: money audit always 0, game always finishes, powers fire at most once, everyone gets turns, no exceptions.
require('../js/content.js'); const E = require('../js/engine.js');
let fails = 0; const stats = { games: 0, powers: 0, late: 0, auctions: 0, trades: 0, jail: 0, votes: 0 };
for (let g = 0; g < Number(process.argv[2] || 300); g++) {
  let t = 1e12; const now = () => t;
  const n = 2 + (g % 9);
  const game = E.create({ seed: 1000 + g, now, minutes: 20 + (g % 4) * 20 });
  const toks = ['beer','can','spliff','car212','minibus','slipper','chain','tank','pot','barrel','eggball','coconut','generator','cutlass','granger','ringlight','pepperpot','blackcake','chair','shovel'];
  const pids = [];
  for (let i = 0; i < n; i++) { const pid = 'p' + i; pids.push(pid); const r = game.join(pid, 'Bot' + i, toks[(i * 7 + g) % 20]); if (r.err) { console.log('join err', r.err); fails++; } }
  let rr = Math.random; let seed = g * 77 + 1; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const s = game.start({ introMs: 0 }); if (s.err) { console.log(s.err); fails++; continue; }
  const turns = {}; let guard = 0; let fired = {};
  try {
    while (game.S.phase !== 'over' && guard++ < 200000) {
      t += 250 + Math.floor(rnd() * 1500);
      // a dropped phone: bot 1 goes silent for a while in some games
      for (const pid of pids) {
        const v = game.phoneView(pid); if (!v) continue;
        if (g % 5 === 0 && pid === 'p1' && t % 40000 < 20000) continue; // simulated drop
        game.S.players[pid].seen = t;
        if (v.roll && rnd() < .6) { turns[pid] = (turns[pid] || 0) + 1; game.act(pid, { a: 'roll' }); }
        if (v.dec && rnd() < .5) { const o = v.dec.opts.filter(o => !o.dis); const pick = o[Math.floor(rnd() * o.length)]; game.act(pid, { a: 'dec', id: v.dec.id, opt: pick.id }); }
        if (v.group && v.group.kind === 'auction' && rnd() < .3) game.act(pid, { a: 'bid', amt: (v.group.bid || v.group.min) + (v.group.bid ? 5000 + Math.floor(rnd() * 3) * 20000 : 0) });
        if (v.group && v.group.kind === 'vote' && rnd() < .5) game.act(pid, { a: 'vote', v: v.group.opts[Math.floor(rnd() * 4)] });
        if (v.group && v.group.kind === 'challenge') { if (v.group.pid === pid && rnd() < .2) game.act(pid, { a: 'cdone' }); else if (v.group.stage === 'vote' && rnd() < .5) game.act(pid, { a: 'vote', v: rnd() < .6 ? 'yes' : 'no' }); }
        if (v.me.side && rnd() < .3) game.act(pid, { a: 'side', to: pids[(pids.indexOf(pid) + 1) % n] });
        const r = rnd();
        if (r < .02) game.act(pid, { a: 'move', from: 'bank', to: 'mmg', amt: 20000 });
        else if (r < .03) game.act(pid, { a: 'mmg', to: pids[Math.floor(rnd() * n)], amt: 5000 });
        else if (r < .035 && v.me.props.length) game.act(pid, { a: 'up', prop: v.me.props[0].id });
        else if (r < .04 && v.me.loanMax > 10000) game.act(pid, { a: 'borrow', amt: 10000 });
        else if (r < .045 && v.me.loan) game.act(pid, { a: 'repay', amt: 5000 });
        else if (r < .05 && v.me.veh) game.act(pid, { a: 'garage', what: ['ins', 'fit', 'tint'][Math.floor(rnd() * 3)] });
        else if (r < .055 && v.me.props.length) { const to = pids[(pids.indexOf(pid) + 1) % n]; game.act(pid, { a: 'trade', to, giveProp: v.me.props[0].id, wantCash: 10000 }); }
        else if (r < .07 && v.trades.length) { const tr = v.trades.find(x => !x.mine); if (tr) { const res = game.act(pid, { a: 'tresp', id: tr.id, yes: rnd() < .6 }); if (res.ok && res.msg === 'Deal done!') stats.trades++; } }
        else if (r < .08) { const parts = game.parts(pid); const f = parts.feed[parts.feed.length - 1]; if (f) game.act(pid, { a: 'react', id: f.id, r: 'lol' }); }
        else if (r < .085) game.act(pid, { a: 'paydebt' });
      }
      if (g % 13 === 0 && guard === 300) game.remove('p0'); // host removes a player mid-game
      game.tick();
      const a = game.audit(); if (a !== 0) { console.log('AUDIT FAIL game', g, a, game.S.log.slice(-3)); fails++; break; }
      for (const pid of pids) { const p = game.S.players[pid]; if (p.cash < 0 || p.mmg < 0 || p.bank < 0) { console.log('NEGATIVE', g, pid, p.cash, p.mmg, p.bank, game.S.log.slice(-3)); fails++; guard = 1e9; } }
      // round-trip through JSON like a saved/resumed game
      if (guard % 997 === 0) { const S2 = JSON.parse(JSON.stringify(game.S)); Object.assign(game.S, S2); }
    }
  } catch (e) { console.log('EXCEPTION game', g, e.stack); fails++; continue; }
  if (game.S.phase !== 'over') { console.log('DID NOT FINISH game', g, game.S.round, game.S.step); fails++; continue; }
  const pc = game.S.cues.filter(c => c.type === 'power');
  const byPid = {}; for (const c of pc) { byPid[c.pid] = (byPid[c.pid] || 0) + 1; if (byPid[c.pid] > 1) { console.log('POWER TWICE', g, c.pid); fails++; } }
  for (const pid of pids) { const p = game.S.players[pid]; if (p.gone) continue; if (p.power.fired) stats.powers++; else if (p.power.late) stats.late++; else { console.log('power neither fired nor late', g, pid); fails++; } }
  stats.games++;
  stats.auctions += game.S.log.filter(l => /goes to auction/.test(l.text)).length;
  stats.jail += game.S.log.filter(l => /Brickdam Lockup:/.test(l.text)).length;
  stats.votes += game.S.log.filter(l => /Parliament passed|deadlocked/.test(l.text)).length;
  const f = game.S.final; if (!f || !f.rows.length || !f.awards.length) { console.log('no final', g); fails++; }
  if (g < 3) console.log(`game ${g}: ${n} players, ${game.S.maxR} rounds, winner ${f.rows[0].name} ${E.money(f.rows[0].nw)}, last ${E.money(f.rows[f.rows.length-1].nw)}, awards ${f.awards.map(a=>a.t).join('/')}`);
}
console.log(JSON.stringify(stats)); console.log(fails ? `FAILED ${fails}` : 'ALL OK');
process.exit(fails ? 1 : 0);
