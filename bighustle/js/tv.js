/* Big Hustle — the TV / laptop host. Runs the authoritative engine and the public board. */
'use strict';
const TV = (() => {
  const { BOARD, DISTRICTS, LEVELS, LEVEL_IC, TOKENS, VEHICLES, BUDGET, CALENDAR } = BHC;
  const { tokenSvg, pieceSvg, SCENE } = BHA;
  const money = BHE.money;
  const SAVE = 'bh-host';
  let game, net, code, netStatus = 'starting', cidOf = {}, pidOf = {}, sent = {}, sentParts = {}, seenAid = {}, lastCue = 0, saveT = 0;
  let disp = {}; // displayed piece positions (animated)
  let showQ = [], showing = null, showT = 0, lastLogId = 0;
  const app = () => $('#app');
  const now = () => Date.now();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tokName = id => (TOKENS.find(t => t.id === id) || {}).name || id;

  /* ---------- soca-steelpan loop (original, synthesized) ---------- */
  AU.loops.soca = { bpm: 152, len: 32, step(a, i, t, spb) {
    const pan = ['C5', 'E5', 'G5', 'E5', 'A5', 'G5', 'E5', 'D5', 'F5', 'A5', 'C6', 'A5', 'G5', 'E5', 'D5', 'C5'];
    if ([0, 3, 6, 8, 11, 14].includes(i % 16)) { const n = pan[(i + (i / 16 | 0) * 3) % 16]; a.osc(a.hz(n), t, .45, { type: 'sine', g: .1, dest: a.mus }); a.osc(a.hz(n) * 2.01, t, .2, { type: 'triangle', g: .03, dest: a.mus }); }
    if (i % 4 === 0) a.osc(110, t, .18, { g: .45, to: 45, dest: a.mus });
    if (i % 8 === 4 || i % 8 === 7) a.noise(t, .1, { g: .09, f: 1800, type: 'bandpass', q: .8, dest: a.mus });
    if (i % 2 === 1) a.noise(t, .04, { g: .03, f: 9000, dest: a.mus });
    if (i % 8 === 0 || i % 8 === 3) { const b = ['C3', 'C3', 'F2', 'G2'][(i / 8 | 0) % 4]; a.osc(a.hz(b), t, spb * 2.5, { type: 'triangle', g: .22, dest: a.mus }); }
  } };
  AU.sfx2 = function (name) {
    if (!this.ctx || !this.sfxOn) return; const t = this.ctx.currentTime + .01;
    if (name === 'cash') { for (let i = 0; i < 6; i++) this.noise(t + i * .05, .04, { g: .2, f: 4000, type: 'bandpass', q: 3 }); this.bell(this.hz('C7'), t + .32, .6, .15); }
    if (name === 'siren') { for (let i = 0; i < 4; i++) { this.osc(700, t + i * .5, .25, { type: 'square', g: .05, to: 950 }); this.osc(950, t + i * .5 + .25, .25, { type: 'square', g: .05, to: 700 }); } }
    if (name === 'trombone') { ['A3', 'G#3', 'G3', 'F#3'].forEach((n, i) => this.osc(this.hz(n), t + i * .32, i === 3 ? .9 : .3, { type: 'sawtooth', g: .07 })); }
    if (name === 'generator') { for (let i = 0; i < 10; i++) this.noise(t + i * .12 + (i < 4 ? i * .1 : 0), .1, { g: .25, f: 200 + i * 20, type: 'lowpass' }); }
    if (name === 'ring') { for (let i = 0; i < 4; i++) { this.osc(1320, t + i * .4, .15, { type: 'sine', g: .12 }); this.osc(1660, t + i * .4 + .17, .15, { type: 'sine', g: .12 }); } }
  };

  /* ---------- welcome ---------- */
  function welcome() {
    document.documentElement.classList.add('tvmode');
    const saved = store.get(SAVE);
    const ok = saved && saved.S && now() - (saved.t || 0) < 16 * 3600e3 && saved.S.phase !== 'over';
    const small = matchMedia('(max-width: 820px)').matches || /Android|iPhone|iPod|Mobile/i.test(navigator.userAgent);
    app().innerHTML = `<div class="welcome">
      <div class="wlogo">${logo()}</div>
      <p class="tag">One Guyana. Plenty Bacchanal.</p>
      <div class="wchoice ${small ? 'phonefirst' : ''}">
        <section class="wcard"><h2>📱 Join a game</h2><p>On your phone. Type the code on the TV, or scan its QR code with your camera.</p>
          <form id="wj" class="wjrow"><input id="wcode" maxlength="4" placeholder="CODE" autocomplete="off" autocapitalize="characters" aria-label="Room code"><button class="btn gold">Join</button></form><p class="werr" id="werr"></p></section>
        <section class="wcard"><h2>📺 Host on this screen</h2><p>On the laptop plugged into the TV. This screen becomes the board.</p>
          ${ok ? `<button class="btn gold" id="resume">Resume game ${esc(saved.S.code)} · round ${saved.S.round || 0} · ${Object.values(saved.S.players).filter(p => !p.gone).length} players</button>` : ''}
          <button class="btn ${ok ? '' : 'gold'}" id="newg">Open a new room</button>
          ${small ? '<p class="warn">You\'re on a phone. Host on the laptop; guests use Join.</p>' : ''}</section>
      </div>
      <details class="howto"><summary>How to host (read before the party)</summary><ol>
        <li>Laptop on the TV, open <b>joshuasamlall.github.io/jingle-jam/bighustle</b> in Chrome or Edge. Sound up.</li>
        <li>Click <b>Open a new room</b>, press <b>F</b> for full screen. Everyone scans the QR, types a name and picks an item.</li>
        <li>2 to 10 players. Pick 45, 60 or 90 minutes and press <b>Start</b>.</li>
        <li>On your turn, your phone shows ROLL. Everything else (wallet, deals, news, messages) works any time.</li>
        <li><b>Space</b> skips a cutscene or hurries a slow player. <b>P</b> pauses. <b>M</b> music. If the laptop refreshes, open the page and press <b>Resume</b>; phones reconnect on their own.</li>
        <li>All money is fake. Satire, not facts. Keep the laptop plugged in and set not to sleep.</li>
      </ol></details>
      <a class="back" href="../">← Back to Jingle Jam games</a></div>`;
    $('#wj').onsubmit = e => { e.preventDefault(); const c = $('#wcode').value.toUpperCase().replace(/[^A-Z]/g, ''); if (c.length === 4) location.href = '?room=' + c + KEEPQ; else $('#werr').textContent = 'Codes are 4 letters. Check the TV.'; };
    $('#newg').onclick = () => { const c = Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.random() * 24 | 0]).join(''); begin(BHE.create({ code: c, seed: (Math.random() * 2 ** 31) >>> 0 })); };
    if (ok) $('#resume').onclick = () => { Object.values(saved.S.players).forEach(p => p.seen = 0); begin(BHE.load(saved.S)); };
  }
  const logo = (cls = '') => `<div class="logo ${cls}"><span class="l1">BIG HUSTLE</span><span class="l2">Christmas Bacchanal</span></div>`;

  function begin(g) {
    game = g; code = g.S.code;
    AU.init(); VOICE.init(); AU.loop('soca');
    if (game.S.phase === 'play' && game.S.paused === undefined) game.S.paused = false;
    for (const pid in game.S.players) disp[pid] = game.S.players[pid].pos;
    lastCue = game.S.cues.length ? game.S.cues[game.S.cues.length - 1].id : 0;
    lastLogId = game.S.log.length ? game.S.log[game.S.log.length - 1].id : 0;
    net = hostNet('bh-' + code, { onMsg, onStatus: s => { netStatus = s; renderNet(); if (s === 'ready') { sent = {}; sentParts = {}; } } });
    document.addEventListener('keydown', onKey);
    document.addEventListener('click', onClick);
    shell();
    if (game.S.phase === 'lobby') setTimeout(() => VOICE.say('Welcome to Big Hustle! Basically, a Guyanese property trading game, but with more fuckery. Scan de code, use yuh phone, and leh we mek some money!'), 600);
    setInterval(loop, 200);
    addEventListener('beforeunload', save);
  }
  function save() { try { store.set(SAVE, { t: now(), S: game.S }); } catch {} }

  /* ---------- network ---------- */
  function onMsg(cid, m) {
    if (!m || typeof m !== 'object') return;
    if (m.t === 'peek') { net.send(cid, { t: 'peek', taken: game.S.order.filter(p => !game.S.players[p].gone).map(p => [p, game.S.players[p].tok]), phase: game.S.phase }); return; }
    if (m.t === 'hello') {
      const pid = String(m.pid || '').slice(0, 24); if (!pid) return;
      const r = game.join(pid, m.name, m.tok);
      if (r.err) { net.send(cid, { t: 'joinerr', msg: r.err }); return; }
      if (cidOf[pid] && cidOf[pid] !== cid) delete pidOf[cidOf[pid]];
      cidOf[pid] = cid; pidOf[cid] = pid; delete sent[pid]; delete sentParts[pid];
      game.S.players[pid].seen = now();
      if (!r.rejoin) { AU.sfx('pop'); if (disp[pid] == null) disp[pid] = game.S.players[pid].pos; }
      game.touch(); return;
    }
    const pid = pidOf[cid];
    if (!pid || !game.S.players[pid]) { net.send(cid, { t: 'who' }); return; }
    const p = game.S.players[pid]; p.seen = now();
    if (m.t === 'ping') { net.send(cid, { t: 'pong', h: hashFor(pid), now: now() }); return; }
    if (m.t === 'sync') { delete sent[pid]; delete sentParts[pid]; return; }
    if (m.t === 'leave') { game.remove(pid); return; }
    if (m.t === 'act') {
      const seen = seenAid[pid] = seenAid[pid] || [];
      if (m.aid && seen.includes(m.aid)) { net.send(cid, { t: 'ack', aid: m.aid, ok: true, dup: true }); return; } // same tap arrived twice: never double-charge
      if (m.aid) { seen.push(m.aid); if (seen.length > 200) seen.shift(); }
      let r; try { r = game.act(pid, m.d || {}); } catch (e) { console.error(e); r = { err: 'Something went wrong on the TV. Try again.' }; }
      net.send(cid, { t: 'ack', aid: m.aid, ok: !!(r && r.ok), err: r && r.err, msg: r && r.msg, quiet: r && r.quiet });
    }
  }
  function hashFor(pid) { const sp = sentParts[pid] || {}; return strHash((sent[pid] || '') + ['feed', 'ledger', 'inbox'].map(k => sp[k] || '').join('')); }
  function broadcast() {
    for (const pid of game.S.order) {
      const cid = cidOf[pid], p = game.S.players[pid]; if (!cid || !p) continue;
      const v = JSON.stringify(game.phoneView(pid));
      if (v !== sent[pid]) { sent[pid] = v; net.send(cid, { t: 'view', v: JSON.parse(v), now: now() }); }
      const parts = game.parts(pid); sentParts[pid] = sentParts[pid] || {};
      for (const k in parts) { const s = JSON.stringify(parts[k]); if (s !== sentParts[pid][k]) { sentParts[pid][k] = s; net.send(cid, { t: 'part', k, v: parts[k] }); } }
    }
  }

  /* ---------- main loop ---------- */
  function loop() {
    let changed = false;
    try { changed = game.tick(); } catch (e) { console.error(e); }
    const cues = game.S.cues.filter(c => c.id > lastCue);
    if (cues.length) { lastCue = cues[cues.length - 1].id; cues.forEach(onCue); }
    if (changed) { broadcast(); render(); clearTimeout(saveT); saveT = setTimeout(save, 500); }
    else renderClock();
    present();
  }

  /* ---------- cues → sounds, animations, cutscenes ---------- */
  function onCue(c) {
    const P = game.S.players, nm = pid => (P[pid] || {}).name || '';
    switch (c.type) {
      case 'join': AU.sfx('pop'); break;
      case 'intro': showQ.push({ kind: 'intro', ms: 11000 }); break;
      case 'turn': AU.sfx('reveal'); if (P[c.pid] && !showing) VOICE.say(`${nm(c.pid)}, roll de dice!`); break;
      case 'round': showQ.push({ kind: 'banner', ms: 2600, title: c.date, sub: `Round ${c.round} of ${game.S.maxR}` }); break;
      case 'move': animateMove(c); break;
      case 'payday': AU.sfx2('cash'); flash(c.pid, '+' + money(100000)); break;
      case 'buy': AU.sfx2('cash'); AU.sfx('stamp'); flash(c.pid, 'SOLD!'); break;
      case 'farm': showQ.push({ kind: 'scene', scene: 'farm', ms: 4500, title: 'De Lil Farm, Long Creek', sub: `${nm(c.pid)} just bought "a lil farm".`, say: `${nm(c.pid)} buy de lil farm. Is just a lil farm, eh.` }); break;
      case 'oil': showQ.push({ kind: 'scene', scene: 'oil', ms: 4500, title: 'OIL DADDY!', sub: `${nm(c.pid)} owns the Oil Block. Royalties every PAYDAY.`, say: `Big oil! ${nm(c.pid)} is de real big boss now.` }); break;
      case 'upgrade': AU.sfx('fanfare'); flash(c.pid, LEVELS[c.lvl]); break;
      case 'rent': if (c.amt) { AU.sfx2('cash'); flash(c.owner, '+' + money(c.amt)); } break;
      case 'card': showQ.push({ kind: 'card', ms: 3600, title: c.title, text: c.text, ic: c.ic, pid: c.pid }); break;
      case 'blackout': showQ.push({ kind: 'scene', scene: 'blackout', ms: 4800, title: 'CURRENT GONE!', sub: `${c.why}. Everybody's food spoil.`, cls: 'blackout', say: 'Current gone again! Everybody food spoil.' }); break;
      case 'lightson': AU.sfx('good'); break;
      case 'jail': showQ.push({ kind: 'scene', scene: 'jail', ms: 3600, title: 'BRICKDAM LOCKUP', sub: `${nm(c.pid)}: ${c.why}`, sfx: 'stamp', say: `${nm(c.pid)} going to Brickdam!` }); break;
      case 'police': if (!c.walk) showQ.push({ kind: 'scene', scene: 'police', ms: 4200, title: 'HEROES HIGHWAY', sub: `${nm(c.pid)} pulled over. ${c.fines ? 'Officer checking documents…' : 'Papers all good?'}`, cls: 'police', sfx2: 'siren', say: 'Licence and documents, boss.' }); break;
      case 'gra': AU.sfx('stamp'); break;
      case 'call': AU.sfx2('ring'); break;
      case 'car': AU.sfx('fanfare'); flash(c.pid, '🚗 NEW RIDE'); break;
      case 'auction': AU.sfx('drumroll'); VOICE.say('Auction! Everybody bid on yuh phone!'); break;
      case 'bid': AU.sfx('tick'); break;
      case 'sold': if (!c.none) { AU.sfx('stamp'); AU.sfx2('cash'); } else AU.sfx('bad'); break;
      case 'vote': AU.sfx('reveal'); VOICE.say('Parliament in session. Vote on yuh phone!'); break;
      case 'voted': AU.sfx(c.none ? 'buzz' : 'fanfare'); break;
      case 'challenge': AU.sfx('drumroll'); VOICE.say('Seawall challenge! Thirty seconds, go!'); break;
      case 'cvote': AU.sfx('reveal'); VOICE.say('Room, vote now. Yes or no?'); break;
      case 'cresult': AU.sfx(c.y > c.n ? 'cheer' : 'bad'); if (c.y > c.n) FX.confetti(120); break;
      case 'power': showQ.unshift({ kind: 'power', ms: 5200, pid: c.pid, tok: c.tok, name: c.name, line: c.line, fx: c.fx }); break;
      case 'deal': AU.sfx2('cash'); break;
      case 'share': AU.sfx('good'); break;
      case 'repost': AU.sfx('pop'); break;
      case 'finale': showQ.length = 0; showQ.push({ kind: 'finale', ms: 6000 }); break;
    }
  }
  function animateMove(c) {
    const pid = c.pid;
    if (c.jump || !c.steps || reduced) { disp[pid] = c.to; placePieces(); AU.sfx('whoosh'); return; }
    if (c.d1) showDice(c.d1, c.d2, pid);
    let i = 0; const N = BOARD.length;
    setTimeout(function hop() {
      i++; disp[pid] = (c.from + i) % N; placePieces(true, pid); AU.sfx(i % 2 ? 'tick' : 'tock');
      if (i < c.steps) setTimeout(hop, 260);
    }, c.d1 ? 1300 : 100);
  }
  function showDice(a, b, pid) {
    const el = $('#dice'); if (!el) return;
    const p = game.S.players[pid];
    el.innerHTML = `<div class="die r1">${pips(a)}</div><div class="die r2">${pips(b)}</div><div class="dsum">${a + b}</div>`;
    el.className = 'show'; el.style.setProperty('--c', p ? p.col : '#fff');
    AU.sfx('drumroll');
    clearTimeout(el._t); el._t = setTimeout(() => el.className = '', 2600);
  }
  const pips = n => `<span class="pips p${n}">${'<i></i>'.repeat(n)}</span>`;
  function flash(pid, text) {
    const pc = $(`.pc[data-pid="${CSS.escape(pid || '')}"]`); if (!pc) return;
    const f = document.createElement('div'); f.className = 'flash'; f.textContent = text; pc.append(f); setTimeout(() => f.remove(), 2200);
  }

  /* cutscene presenter: never blocks the game, every scene has a max length and can be skipped */
  function present() {
    if (showing && now() > showT) { endShow(); }
    if (!showing && showQ.length) {
      showing = showQ.shift(); showT = now() + (reduced ? Math.min(showing.ms, 2500) : showing.ms);
      const ov = $('#overlay'); if (!ov) return;
      ov.className = 'show k-' + showing.kind + ' ' + (showing.cls || '');
      ov.innerHTML = showHTML(showing) + '<button class="skip" data-act="skipshow">Skip ▸ <kbd>Space</kbd></button>';
      if (showing.say) VOICE.say(showing.say);
      if (showing.sfx) AU.sfx(showing.sfx); if (showing.sfx2) AU.sfx2(showing.sfx2);
      if (showing.kind === 'blackout' || showing.cls === 'blackout') { AU.sfx2('trombone'); setTimeout(() => AU.sfx2('generator'), 2500); }
      if (showing.kind === 'power') { AU.sfx('boom'); setTimeout(() => AU.sfx('fanfare'), 500); VOICE.say(`Wait nah! ${game.S.players[showing.pid].name}, your item got a lil something! ${showing.name}!`); FX.confetti(140, [.5, .55]); }
      if (showing.kind === 'card') AU.sfx('whoosh');
      if (showing.kind === 'intro') runIntro();
      if (showing.kind === 'finale') { AU.sfx('boom'); fireworks(); VOICE.say('Happy Old Year\'s Night! Let we see who make de most money.'); }
      if (showing.kind === 'banner') AU.sfx('reveal');
    }
  }
  function endShow() { const ov = $('#overlay'); if (ov) { ov.className = ''; ov.innerHTML = ''; } const was = showing; showing = null; if (was && was.kind === 'finale') render(true); }
  function showHTML(s) {
    const P = game.S.players;
    switch (s.kind) {
      case 'intro': return `<div class="intro"><div class="ifr f1"><div class="ibig">🎄 Georgetown, Christmas</div><div class="isub">Stabroek clock. Regent Street crowds. Minibus music.</div></div><div class="ifr f2">${SCENE.police}<div class="isub">Santa in a black Land Cruiser on Heroes Highway…</div></div><div class="ifr f3">${SCENE.farm}<div class="isub">A lil farm. A big oil field. Grangers raining.</div></div><div class="ifr f4">${SCENE.blackout}<div class="isub">…and then GPL take the current.</div></div><div class="ifr f5">${logo('huge')}<div class="isub">Everybody reach? Good. Friendship ends when rent due.</div></div></div>`;
      case 'banner': return `<div class="banner"><div class="bdate">${esc(s.title)}</div><div class="bsub">${esc(s.sub)}</div></div>`;
      case 'scene': return `<div class="scene"><div class="sart">${SCENE[s.scene] || ''}</div><div class="stitle">${esc(s.title)}</div><div class="ssub">${esc(s.sub)}</div></div>`;
      case 'card': { const p = P[s.pid]; return `<div class="bcard"><div class="bchead">${p ? tokenSvg(p.tok) : ''}<span>${esc(p ? p.name : '')} drew a</span><b>BACCHANAL CARD</b></div><div class="bcic">${s.ic || '🎴'}</div><div class="bctitle">${esc(s.title)}</div><div class="bctext">${esc(s.text)}</div></div>`; }
      case 'power': { const p = P[s.pid]; return `<div class="power"><div class="pwrays"></div><div class="pwtok">${tokenSvg(s.tok)}</div><div class="pwwait">WAIT NAH…</div><div class="pwwho">${esc(p ? p.name : '')}'s ${esc(tokName(s.tok))} got a lil something!</div><div class="pwname">${esc(s.name)}</div><div class="pwfx">${esc(s.fx)}</div></div>`; }
      case 'finale': return `<div class="finale-intro"><div class="fw">🎆</div><div class="bdate">OLD YEAR'S NIGHT</div><div class="bsub">Midnight. Fireworks. Who really get money?</div></div>`;
    }
    return '';
  }
  function runIntro() { $$('.intro .ifr').forEach((f, i) => setTimeout(() => f.classList.add('on'), i * 2100)); AU.sfx('whoosh'); setTimeout(() => AU.sfx2('siren'), 2200); setTimeout(() => { AU.sfx2('trombone'); }, 6300); setTimeout(() => AU.sfx2('generator'), 7300); setTimeout(() => { AU.sfx('boom'); FX.confetti(200); }, 8500); setTimeout(() => VOICE.say('Everybody reach? Good. Friendship ends when rent due.'), 8600); }
  function fireworks() { let n = 0; const t = setInterval(() => { FX.confetti(90, [Math.random() * .8 + .1, Math.random() * .4 + .3]); AU.sfx('boom'); if (++n > 6) clearInterval(t); }, 700); }

  /* ---------- layout (v1.2: 8x8 board around a Guyana map, roster + action panel on the right) ---------- */
  // board index → grid cell: 0-7 bottom row left→right, 8-13 right column bottom→top, 14-21 top row right→left, 22-27 left column top→bottom
  function cell(i) {
    if (i <= 7) return { c: i + 1, r: 8 };
    if (i <= 13) return { c: 8, r: 7 - (i - 8) };
    if (i <= 21) return { c: 8 - (i - 14), r: 1 };
    return { c: 1, r: 2 + (i - 22) };
  }
  const STOP_CLS = { payday: 'event', card: 'event', gpl: 'utility', gra: 'utility', jail: 'police', police: 'police', gojail: 'police', carlot: 'event', party: 'event', airport: 'event', parliament: 'event' };
  const SHORT = { 'Police Want To See You': 'Police Want You', 'Robb St Car Lot': 'Robb St Car Lot', 'South Ruimveldt': 'S. Ruimveldt' };
  function shell() {
    app().innerHTML = `<div class="tv"><div class="garland" aria-hidden="true"></div>
      <header class="tvhead"><div class="brand">BIG HUSTLE<span>Christmas Bacchanal</span></div><div class="tvturn" id="tvturn"></div>
        <div class="tclock"><div class="date" id="tdate"></div><div class="time"><b id="clock"></b><small id="clocklbl">Seconds</small></div></div></header>
      <main class="tvmain"><section class="boardframe"><div class="board" id="board">
          <div class="map-scene" aria-hidden="true"><div class="map-title">GUYANA<small>Christmas in the 592</small></div><div class="map-caption">STYLIZED GAME MAP · SATIRE</div></div>
          <div id="stops"></div><div id="pieces"></div><div class="center" id="center"></div></div></section>
        <aside class="side"><section class="sheet-tv roster" id="side"></section><section class="sheet-tv decision" id="action"></section>
          <div class="tjoin" id="tjoin"></div></aside></main>
      <footer class="tvfoot"><div class="ticker" id="ticker"></div><div class="ctl" id="ctl"></div></footer>
      <div id="dice"></div><div id="overlay"></div><div id="tvtoast"></div></div>`;
    render(true);
  }
  function stopHTML(b, i, activeI) {
    const pr = game.S.props[b.id], owner = pr && game.S.players[pr.owner], { c, r } = cell(i);
    const d = b.d && DISTRICTS[b.d], prop = b.type === 'prop';
    const label = SHORT[b.name] || b.name;
    const sub = prop ? (owner ? `<span class="owner" style="--o:${owner.col}">${LEVEL_IC[pr.lvl]} ${esc(owner.name.slice(0, 10))}</span>` : `<span class="price">${money(b.price).replace(',000,000', 'M').replace(',000', 'k').replace('G$1,600k', 'G$1.6M')}</span>`) : `<span class="price">${esc(b.sub || (b.type === 'card' ? 'Draw a card' : ''))}</span>`;
    return `<div class="stop ${prop ? 'sprop' : 'special ' + (STOP_CLS[b.type] || 'event')} ${owner ? 'owned' : ''} ${i === activeI ? 'active' : ''}" data-i="${i}" style="--c:${c};--r:${r};--district:${d ? d.col : ''};${owner ? `--own:${owner.col}` : ''}">
      <div class="stop-inner">${prop ? '' : `<div class="stop-icon" aria-hidden="true">${b.ic}</div>`}<b>${esc(label)}</b>${sub}</div></div>`;
  }
  function placePieces(hop, hopPid) {
    const el = $('#pieces'); if (!el) return;
    const ps = game.S.order.filter(p => !game.S.players[p].gone).map(p => game.S.players[p]);
    const at = {};
    for (const p of ps) { const i = disp[p.pid] ?? p.pos; (at[i] = at[i] || []).push(p); }
    for (const p of ps) {
      let pc = el.querySelector(`.pc[data-pid="${CSS.escape(p.pid)}"]`);
      if (!pc) { pc = document.createElement('div'); pc.className = 'pc'; pc.dataset.pid = p.pid; pc.innerHTML = pieceSvg(p.tok, p.col) + `<span class="pcn" style="--c:${p.col}">${esc(p.name)}</span>`; el.append(pc); }
      const i = disp[p.pid] ?? p.pos, { c, r } = cell(i), grp = at[i], k = grp.indexOf(p), n = grp.length;
      // pieces sit on the tile's top-right corner (like the mockup) so the stop name stays readable; extras fan out to the left
      const ox = -k * (n > 4 ? 2.1 : 2.8), oy = n > 4 && k % 2 ? 3.2 : 0;
      pc.style.left = ((c - .14) / 8 * 100 + ox) + '%'; pc.style.top = ((r - .86) / 8 * 100 + oy) + '%';
      pc.classList.toggle('turn', !!(game.S.step && game.S.step.pid === p.pid));
      pc.classList.toggle('jailed', !!p.jail);
      if (hop && p.pid === hopPid) { pc.classList.remove('hop'); void pc.offsetWidth; pc.classList.add('hop'); }
    }
    el.querySelectorAll('.pc').forEach(pc => { if (!ps.some(p => p.pid === pc.dataset.pid)) pc.remove(); });
  }

  /* ---------- render ---------- */
  let lastStopsKey = '';
  function render() {
    if (!game) return;
    const S = game.S, P = S.players, st = S.step;
    document.body.classList.toggle('lobby', S.phase === 'lobby'); document.body.classList.toggle('over', S.phase === 'over');
    const tp = st && st.pid && P[st.pid];
    const activeI = tp ? (disp[tp.pid] ?? tp.pos) : -1;
    const sk = JSON.stringify(S.props) + S.order.map(p => P[p].col + P[p].name).join() + '|' + activeI;
    if (sk !== lastStopsKey) { lastStopsKey = sk; const g = $('#stops'); if (g) g.innerHTML = BOARD.map((b, i) => stopHTML(b, i, activeI)).join(''); }
    placePieces();
    $('#tdate').innerHTML = S.phase === 'play' ? `<b>${esc(game.dateOf(S.round))}</b><small>Round ${S.round} of ${S.maxR}</small>` : S.phase === 'over' ? '<b>Old Year\'s Night</b><small>Final results</small>' : '<b>December 2026</b><small>Christmas edition</small>';
    $('#tvturn').innerHTML = S.phase === 'play' && tp ? `<span class="ttok" style="--c:${tp.col}">${tokenSvg(tp.tok)}</span><div><small>ON TURN</small><b style="color:${tp.col}">${esc(tp.name)}</b></div>` : S.phase === 'lobby' ? `<div><small>ROOM CODE</small><b class="tcode">${esc(code)}</b></div>` : S.phase === 'play' ? `<div><small>${S.paused ? 'PAUSED' : 'NEXT UP'}</small><b>${S.paused ? 'Press P' : 'Get ready…'}</b></div>` : '';
    $('#tjoin').innerHTML = `<div class="qr">${qrSvg(joinUrl(code))}</div><div class="tjtext"><small>Join or rejoin</small><b>${esc(code)}</b><span id="tnet"></span></div>`;
    $('#center').innerHTML = centerHTML(); $('#center').className = 'center ' + (S.phase === 'play' ? '' : 'full');
    $('#side').innerHTML = sideHTML();
    $('#action').innerHTML = actionHTML(); $('#action').className = 'sheet-tv decision ' + actionKind();
    $('#ticker').innerHTML = tickerHTML();
    $('#ctl').innerHTML = ctlHTML();
    renderNet(); renderClock();
    bindLobby();
    const newLogs = S.log.filter(l => l.id > lastLogId); if (newLogs.length) lastLogId = newLogs[newLogs.length - 1].id;
  }
  function renderNet() {
    const el = $('#tnet'); if (!el || !game) return;
    const on = game.S.order.filter(p => { const x = game.S.players[p]; return !x.gone && x.seen && now() - x.seen < 20000; }).length;
    const ok = netStatus === 'ready';
    el.innerHTML = `<span class="ndot ${ok ? 'ok' : 'bad'}"></span>${ok ? `${on} phone${on === 1 ? '' : 's'} online` : ({ starting: 'Opening the room…', reconnecting: 'Internet trouble. Retrying…', offline: 'No internet on this laptop!' }[netStatus] || 'Connecting…')}`;
  }
  function timer() {
    const S = game.S, st = S.step;
    if (S.group) return { dl: S.group.dl, tot: S.group.kind === 'auction' ? 12000 : S.group.kind === 'vote' ? 20000 : S.group.stage === 'perform' ? 30000 : 15000 };
    if (st && st.dec) return { dl: st.dec.dl, tot: st.dec.ms || 20000 };
    if (st && st.stage === 'roll') return { dl: st.dl, tot: 30000 };
    return { dl: 0, tot: 1 };
  }
  function renderClock() {
    const el = $('#clock'); if (!el) return;
    const S = game.S, { dl, tot } = timer(), left = Math.max(0, dl - now());
    el.textContent = S.paused ? '⏸' : dl ? Math.ceil(left / 1000) : (S.phase === 'play' ? '–' : '');
    el.parentElement.classList.toggle('low', left < 5000 && left > 0);
    const lbl = $('#clocklbl'); if (lbl) lbl.textContent = S.paused ? 'Paused' : dl ? 'Seconds left' : S.phase === 'lobby' ? 'Lobby' : 'Timer';
    const bar = $('#abar'); if (bar) bar.style.width = (dl ? Math.min(100, left / tot * 100) : 0) + '%';
    const al = $('#aleft'); if (al) al.textContent = dl ? `${Math.ceil(left / 1000)}s LEFT` : '';
  }
  function actionKind() { const S = game.S, g = S.group, st = S.step; return S.phase !== 'play' ? 'k-' + S.phase : g ? 'k-' + g.kind : st && st.dec ? 'k-dec' : st && st.stage === 'roll' ? 'k-roll' : 'k-log'; }
  const timerRow = label => `<div class="progress"><span id="abar"></span></div><div class="timerlabel"><span>${label}</span><span id="aleft"></span></div>`;
  function actionHTML() {
    const S = game.S, P = S.players, st = S.step, g = S.group, tp = st && st.pid && P[st.pid];
    if (S.phase === 'lobby') return `<div class="kicker">HOW TO PLAY</div><ol class="howp"><li><b>Roll</b> on your phone when it's your turn.</li><li><b>Buy</b> property, upgrade it, collect rent.</li><li>Pass <b>PAYDAY</b> for G$100,000.</li><li>Dodge <b>GPL</b>, <b>GRA</b> and police on <b>Heroes Highway</b>.</li><li>Your item has a <b>secret</b> power.</li><li>Your money is private. Richest on <b>Old Year's Night</b> wins.</li></ol>`;
    if (S.phase === 'over') return `<div class="kicker">GAME OVER</div><h2>Happy Old Year!</h2><p>Results are on the board. Press <b>New game</b> to play again.</p>`;
    if (g && g.kind === 'auction') {
      const b = BOARD.find(x => x.id === g.prop), L = g.leader && P[g.leader];
      return `<div class="kicker">🔨 AUCTION</div><h2>${esc(b.name)}</h2><div class="ask num">${g.bid ? money(g.bid) : 'Opening ' + money(g.min)}</div><p>${L ? `Leading: <b style="color:${L.col}">${esc(L.name)}</b>` : 'Everybody bid on your phone!'}</p><div class="bidlog">${g.bids.slice(-3).reverse().map(([p, a]) => `<span style="--c:${P[p].col}">${esc(P[p].name)} ${money(a)}</span>`).join('')}</div>${timerRow('BIDDING')}`;
    }
    if (g && g.kind === 'vote') {
      const n = Object.keys(g.votes).length, tot = S.order.filter(p => !P[p].gone).length;
      return `<div class="kicker">🏛️ PARLIAMENT · BUDGET VOTE</div><h2>Vote on your phone</h2><div class="vopts">${BUDGET.map(b => `<div><b>${esc(b.l)}</b><small>${esc(b.x)}</small></div>`).join('')}</div><p>${n} of ${tot} voted · a tie means nothing passes</p>${timerRow('VOTING')}`;
    }
    if (g && g.kind === 'challenge') {
      const p = P[g.pid];
      return `<div class="kicker">🎤 SEAWALL CHALLENGE · ${g.stage === 'perform' ? 'PERFORMING' : 'ROOM VOTES'}</div><h2 style="color:${p.col}">${esc(p.name)}</h2><p class="cch">${esc(g.ch)}</p><p>${g.stage === 'perform' ? 'Go! Everybody else, watch and judge.' : `Vote YES or NO on your phone · ${Object.keys(g.votes).length} voted`}</p>${g.stage === 'perform' ? '<button class="btn" data-act="cdone">Done performing ▸</button>' : ''}${timerRow(g.stage === 'perform' ? 'PERFORMING' : 'VOTING')}`;
    }
    if (st && st.dec && tp) {
      const d = st.dec, b = d.data && d.data.prop && BOARD.find(x => x.id === d.data.prop);
      if (d.kind === 'buy' && b) return `<div class="kicker">PROPERTY FOR SALE</div><h2>${esc(b.name)}</h2><div class="ask num">${money(b.price)}</div><p>${esc(tp.name)} is deciding on their phone.</p>${timerRow('DECISION')}`;
      return `<div class="kicker">${esc(d.ic || '🤔')} ${esc(tp.name)} IS DECIDING</div>${d.who ? `<p class="cwho">📞 ${esc(d.who)}</p>` : ''}<h2>${esc(d.title)}</h2><p>${esc(d.text || '')}</p><div class="copts">${d.opts.map(o => `<span class="${o.dis ? 'dis' : ''}">${o.dis ? '🔒 ' : ''}${esc(o.l)}</span>`).join('')}</div>${timerRow('DECISION')}`;
    }
    if (st && st.stage === 'roll' && tp) return `<div class="kicker">📱 YOUR MOVE</div><h2><span style="color:${tp.col}">${esc(tp.name)}</span>, roll on your phone!</h2><p>${tp.jail ? 'In Brickdam Lockup' : `On ${esc(BOARD[tp.pos].name)}`}</p>${timerRow('ROLL')}`;
    const l = S.log.slice(-1)[0];
    return `<div class="kicker">${S.paused ? '⏸ PAUSED' : 'ON THE BOARD'}</div><p class="big">${l ? esc(l.text) : 'Here we go…'}</p>`;
  }
  function centerHTML() {
    const S = game.S, P = S.players;
    if (S.phase === 'lobby') {
      const ps = S.order.filter(p => !P[p].gone).map(p => P[p]);
      return `<div class="lobby"><p class="ltag">Everybody rich pon Facebook. Nobody got change for a Granger.</p>
        <div class="ljoin"><div class="qr big">${qrSvg(joinUrl(code))}</div><div class="lsteps"><p>Scan with your phone camera, or go to</p><p class="url">${esc(location.host + location.pathname.replace(/index\.html$/, ''))}</p><p>and enter code <b class="code">${esc(code)}</b></p><p class="muted">Pick a name and a ridiculous Guyanese item. 2 to 10 players.</p></div></div>
        <div class="lplayers">${ps.length ? ps.map(p => `<div class="lp" style="--c:${p.col}">${tokenSvg(p.tok)}<b>${esc(p.name)}</b><small>${esc(tokName(p.tok))}</small></div>`).join('') : '<p class="muted">Waiting for players…</p>'}</div>
        <div class="lstart"><div class="mins">${[45, 60, 90].map(m => `<button class="btn ${S.minutes === m ? 'gold' : ''}" data-min="${m}">${m} min</button>`).join('')}</div>
        <button class="btn gold big" data-act="start" ${ps.length < 2 ? 'disabled' : ''}>${ps.length < 2 ? 'Need 2+ players' : `Start with ${ps.length} players ▸`}</button></div></div>`;
    }
    if (S.phase === 'over') return finaleHTML();
    const recent = S.log.slice(-3).reverse().map(l => `<li>${esc(l.text)}</li>`).join('');
    return `<ul class="clog">${recent}</ul>`;
  }
  function sideHTML() {
    const S = game.S, P = S.players;
    const ps = S.order.filter(p => !P[p].gone).map(p => P[p]);
    const on = ps.filter(p => p.seen && now() - p.seen < 20000).length;
    return `<div class="roster-title"><b>Players</b><span><i class="ndot ok"></i>${on} ONLINE</span></div>${ps.length ? ps.map(p => {
      const away = !p.seen || now() - p.seen > 20000;
      const v = p.veh && VEHICLES.find(x => x.id === p.veh.id);
      const here = S.phase === 'play' ? BOARD[p.pos].name : tokName(p.tok);
      return `<div class="player ${S.step && S.step.pid === p.pid ? 'now' : ''} ${away ? 'away' : ''}" style="--player:${p.col}"><span class="rtok">${tokenSvg(p.tok)}</span><div class="ptext"><b>${esc(p.name)}</b><small>${esc(here)}${S.phase === 'play' ? ` · ${p.props.length} 🏠${v ? ' · ' + v.ic : ''}${p.jail ? ' · 🚔' : ''}` : ''}${away ? ' · 📵 reconnecting' : ''}</small></div><span class="online ${away ? 'off' : ''}"></span><button class="kick" data-kick="${esc(p.pid)}" title="Remove player">✕</button></div>`;
    }).join('') : '<p class="muted">Nobody yet. Scan the code!</p>'}<p class="rnote">Money stays secret till the end.</p>`;
  }
  function tickerHTML() {
    const S = game.S; const items = S.ticker.slice(-8).reverse().map(t => t.text);
    const base = ['592 BACCHANAL NEWS · SATIRE / IN-GAME', 'ALL MONEY IS FAKE · NOT LEGAL TENDER', 'NO SNOW IN GUYANA, ONLY CHRISTMAS LIGHTS AND BLACKOUTS'];
    const all = [...items, ...base];
    return `<span class="tlabel">592 <small>BREAKING</small></span><div class="tscroll"><div class="tinner">${all.map(t => `<span>${esc(t)}</span>`).join('<i>◆</i>')}<i>◆</i>${all.map(t => `<span>${esc(t)}</span>`).join('<i>◆</i>')}</div></div>`;
  }
  function ctlHTML() {
    const S = game.S;
    const b = (act, label, cls = '') => `<button class="btn sm ${cls}" data-act="${act}">${label}</button>`;
    if (S.phase === 'lobby') return b('music', AU.musicOn ? '🔊 Music on' : '🔇 Music off') + b('fs', '⛶ Full screen <kbd>F</kbd>') + `<a class="btn sm" href="../">← Games hub</a>`;
    if (S.phase === 'over') return b('newgame', 'New game', 'gold') + `<a class="btn sm" href="../">← Games hub</a>`;
    return b('pause', S.paused ? '▶ Resume <kbd>P</kbd>' : '⏸ Pause <kbd>P</kbd>') + b('skip', '⏭ Hurry up <kbd>Space</kbd>') + b('music', AU.musicOn ? '🔊 Music' : '🔇 Music') + b('fs', '⛶ <kbd>F</kbd>') + b('end', S.confirmEnd ? 'Really end now?' : 'End game', S.confirmEnd ? 'red' : '');
  }
  function finaleHTML() {
    const S = game.S, F = S.final, P = S.players; if (!F) return '';
    return `<div class="finale"><div class="ftitle">🎆 Old Year's Night Results 🎆</div>
      <ol class="frank">${F.rows.map((r, i) => `<li style="--c:${r.col};--d:${(F.rows.length - i) * .35}s">${tokenSvg(r.tok)}<span class="fn">${i === 0 ? '👑 ' : ''}${esc(r.name)}</span><span class="fnw">${money(r.nw)}</span><small>cash+bank ${money(r.liquid)} · ${r.props} props · debt ${money(r.debt)}</small></li>`).join('')}</ol>
      <div class="fawards">${F.awards.map(a => `<div class="aw"><b>${esc(a.t)}</b><span>${esc(P[a.pid].name)}</span><small>${esc(a.why)}</small></div>`).join('')}</div>
      <div class="fpowers"><b>Secret item powers:</b> ${F.powers.map(x => `<span>${tokenSvg(x.tok)} ${esc(P[x.pid].name)}: <i>${esc(x.name)}</i> ${x.fired ? `(round ${x.round})` : '(never showed up)'}</span>`).join('')}</div></div>`;
  }

  /* ---------- controls ---------- */
  function bindLobby() { $$('[data-min]').forEach(b => b.onclick = () => { game.S.minutes = +b.dataset.min; game.touch(); render(); }); }
  function onClick(e) {
    const t = e.target.closest('[data-act],[data-kick]'); if (!t) return;
    AU.init();
    if (t.dataset.kick) { const pid = t.dataset.kick; if (t.classList.contains('sure')) { game.remove(pid); const cid = cidOf[pid]; if (cid) net.send(cid, { t: 'kicked' }); } else { t.classList.add('sure'); t.textContent = 'Remove?'; setTimeout(() => { t.classList.remove('sure'); t.textContent = '✕'; }, 3000); } return; }
    act(t.dataset.act);
  }
  function act(a) {
    const S = game.S;
    if (a === 'start') { const r = game.start({ minutes: S.minutes }); if (r.err) toast(r.err); else AU.loop('soca'); }
    if (a === 'skipshow') { showT = 0; }
    if (a === 'skip') { if (showing) showT = 0; else game.skip(); }
    if (a === 'pause') game.pause(!S.paused);
    if (a === 'music') { AU.setMusic(!AU.musicOn); if (AU.musicOn) AU.loop('soca'); render(); }
    if (a === 'fs') { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); }
    if (a === 'end') { if (S.confirmEnd) { S.confirmEnd = false; game.finish(); } else { S.confirmEnd = true; setTimeout(() => { S.confirmEnd = false; game.touch(); }, 4000); } game.touch(); }
    if (a === 'cdone') game.endChallenge();
    if (a === 'newgame') { store.del(SAVE); location.href = location.pathname + (KEEPQ ? '?' + KEEPQ.slice(1) : ''); }
    game.touch();
  }
  function onKey(e) {
    if (e.target.matches('input,textarea')) return;
    const k = e.key.toLowerCase();
    if (k === ' ') { e.preventDefault(); act(showing ? 'skipshow' : 'skip'); }
    if (k === 'p') act('pause'); if (k === 'f') act('fs'); if (k === 'm') act('music');
  }
  function toast(msg) { const t = $('#tvtoast'); if (!t) return; t.textContent = msg; t.className = 'show'; clearTimeout(t._t); t._t = setTimeout(() => t.className = '', 4000); }

  return { welcome, _game: () => game };
})();
