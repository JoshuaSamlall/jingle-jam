/* Jingle Jam Live — the TV/host engine */
'use strict';
const Host = (() => {
  let ST, net, cidOf = {}, pidOf = {}, sent = {}, netStatus = 'starting', tickT, saveT, lastKey = '', paused = false, pauseLeft = 0, closing = false;
  const CODECH = 'BCDFGHJKLMNPQRSTVWXZ';
  const now = () => Date.now();
  const P = () => ST.players;
  const isActive = pid => P()[pid] && !P()[pid].gone && now() - (P()[pid].seen || 0) < 25000;

  /* ---------- engine API given to games ---------- */
  const E = {
    get st() { return ST; }, get g() { return ST.g; }, get opts() { return ST.opts; }, get step() { return ST.step; },
    players: () => ST.order.filter(isActive).map(pid => ({ pid, ...P()[pid] })),
    all: () => ST.order.filter(pid => P()[pid] && !P()[pid].gone).map(pid => ({ pid, ...P()[pid] })),
    p: pid => P()[pid],
    name: pid => (P()[pid] || {}).name || 'Someone',
    open(step) {
      step.id = rid(6); step.mode = 'input'; step.ans = step.ans || {}; step.res = {};
      step.who = step.who || E.players().map(p => p.pid);
      step.total = (step.time || 20) * 1000; step.start = now(); step.deadline = now() + step.total;
      ST.step = step; paused = false; closing = false;
      if (step.music !== false) AU.loop(step.music || 'think');
      AU.sfx('whoosh'); changed();
    },
    show(step) {
      step.id = rid(6); step.mode = 'show'; step.res = step.res || {}; ST.step = step; closing = false;
      AU.loop(step.music || ''); changed();
    },
    get night() { return ST.night = ST.night || {}; },
    stat(pid, k, n = 1) { const st = (ST.night = ST.night || {}).stats = ST.night.stats || {}; const o = st[pid] = st[pid] || {}; o[k] = (o[k] || 0) + n; },
    award(pid, pts, step = ST.step) {
      const p = P()[pid]; if (!p || !pts) return;
      if (pts < 0) pts = -Math.min(-pts, p.score);
      if (!pts) return;
      p.score += pts; p.gscore += pts;
      step.res[pid] = step.res[pid] || { d: 0 }; step.res[pid].d += pts;
    },
    res(pid, o, step = ST.step) { step.res[pid] = Object.assign(step.res[pid] || { d: 0 }, o); },
    finish() { gameOver(); },
    say: t => VOICE.say(t), sfx: n => AU.sfx(n), confetti: (n, f) => FX.confetti(n, f),
    changed: () => changed(), live: () => liveTV(),
    later(fn, ms) { const id = ST.step && ST.step.id; setTimeout(() => { if (ST.step && ST.step.id === id) fn(); }, ms); },
    bank(key, arr, n = 1) { // draw unused items, remembering across games tonight
      const used = ST.used[key] = ST.used[key] || [];
      let idx = arr.map((_, i) => i).filter(i => !used.includes(i));
      if (idx.length < n) { ST.used[key] = []; idx = arr.map((_, i) => i); }
      const out = shuffle(idx).slice(0, n); ST.used[key].push(...out); return out.map(i => arr[i]);
    },
    left: () => ST.step ? Math.max(0, (paused ? pauseLeft : ST.step.deadline - now())) : 0,
    av: (pid, cls = '') => { const p = P()[pid] || {}; return `<span class="av ${cls}" style="--c:${p.col || '#888'}">${esc(p.av || '❔')}</span>`; },
    chip: (pid, extra = '') => { const p = P()[pid] || {}; return `<span class="chip" style="--c:${p.col || '#888'}"><span class="av sm">${esc(p.av)}</span>${esc(p.name)}${extra}</span>`; }
  };
  window.E = E;

  /* ---------- state ---------- */
  function fresh(code) {
    return { v: 2, code, players: {}, order: [], phase: 'hub', gid: null, opts: {}, g: {}, step: null, items: 0, used: {}, snap: {}, history: [], t: now() };
  }
  function save() { clearTimeout(saveT); saveT = setTimeout(() => { ST.t = now(); store.set('jj-host', JSON.parse(JSON.stringify(ST, (k, v) => k === 'strokes' || k === 'imgs' ? undefined : v))); }, 400); }
  function changed() { save(); renderTV(); broadcast(); }

  /* ---------- networking ---------- */
  function onMsg(cid, m) {
    if (!m || typeof m !== 'object') return;
    let pid = pidOf[cid];
    if (m.t === 'hello') {
      pid = String(m.pid || '').slice(0, 20); if (!pid) return;
      const name = String(m.name || '').replace(/\s+/g, ' ').trim().slice(0, 14); if (!name) return;
      const av = AVATARS.includes(m.av) ? m.av : pick(AVATARS);
      if (cidOf[pid] && cidOf[pid] !== cid) delete pidOf[cidOf[pid]];
      cidOf[pid] = cid; pidOf[cid] = pid; delete sent[pid];
      let p = P()[pid];
      if (!p) {
        const used = Object.values(P()).map(x => x.col);
        p = P()[pid] = { name, av, col: COLORS.find(c => !used.includes(c)) || pick(COLORS), score: 0, gscore: 0, seen: now(), joined: now() };
        ST.order.push(pid); AU.sfx('pop');
        if (ST.phase !== 'hub') toast(`${p.name} joined`);
      } else { p.name = name; p.av = av; p.gone = false; }
      p.seen = now(); changed(); return;
    }
    if (!pid || !P()[pid]) { net.send(cid, { t: 'who' }); return; }
    P()[pid].seen = now();
    if (m.t === 'ping') { net.send(cid, { t: 'pong', h: sent[pid] ? strHash(sent[pid]) : '' }); return; }
    if (m.t === 'sync') { delete sent[pid]; broadcast(); return; }
    if (m.t === 'bye') return;
    if (m.t === 'leave') { P()[pid].gone = true; changed(); return; }
    const step = ST.step, G = GAMES[ST.gid];
    if (ST.phase !== 'game' || !step || !G) return;
    if (m.t === 'live' && G.live && m.sid === step.id) { G.live(E, step, pid, m.d); return; }
    if (m.t !== 'act' || m.sid !== step.id || step.mode !== 'input' || closing) return;
    if (now() > step.deadline + 800 && !paused) return;
    let r;
    if (G.accept) r = G.accept(E, step, pid, m.d);
    else {
      if (!step.who.includes(pid) || step.ans[pid]) return;
      const v = G.validate ? G.validate(E, step, pid, m.d) : m.d;
      if (v && v.err) r = v; else if (v === undefined || v === null) return; else { step.ans[pid] = { v, t: now() - step.start }; r = true; }
    }
    if (r && r.err) { net.send(cid, { t: 'err', msg: r.err }); return; }
    if (r) { AU.sfx('lock'); checkAllIn(); changed(); }
  }
  function checkAllIn() {
    const s = ST.step; if (!s || s.mode !== 'input' || closing) return;
    const done = s.doneCheck ? s.doneCheck(s) : s.who.every(pid => s.ans[pid] || !isActive(pid));
    if (done && Object.keys(s.ans).length) { closing = true; setTimeout(() => { if (ST.step === s) close(); }, 900); }
  }
  function viewFor(pid) {
    const p = P()[pid], G = GAMES[ST.gid];
    const ranked = ST.order.filter(x => P()[x] && !P()[x].gone).sort((a, b) => P()[b].score - P()[a].score);
    const mis = ST.night && ST.night.missions && ST.night.missions[pid];
    const base = { me: { name: p.name, av: p.av, col: p.col, score: p.score, gscore: p.gscore, rank: ranked.indexOf(pid) + 1, of: ranked.length, mission: mis ? mis.text : '' }, game: G ? G.title : '' };
    if (ST.phase === 'hub' || ST.phase === 'setup') return { ...base, scr: 'lobby', pick: ST.phase === 'setup' ? G.title : '' };
    if (ST.phase === 'board' || ST.phase === 'gameover') {
      const gr = ST.order.filter(x => P()[x] && !P()[x].gone).sort((a, b) => P()[b].gscore - P()[a].gscore);
      return { ...base, scr: 'rank', grank: gr.indexOf(pid) + 1, final: ST.phase === 'gameover' };
    }
    const s = ST.step; if (!s) return { ...base, scr: 'wait' };
    let v = G.phone ? G.phone(E, s, pid) : null;
    if (!v) {
      if (s.mode === 'input' && s.who.includes(pid)) v = { ...(s.ph || {}), answered: s.ans[pid] ? s.ans[pid].v : null };
      else if (s.mode === 'show' && s.res[pid]) v = { scr: 'result', ...s.res[pid] };
      else v = { scr: 'wait', title: s.mode === 'input' ? 'Sit tight' : 'Eyes on the TV', sub: s.waitMsg || '' };
    }
    return { ...base, sid: s.id, input: s.mode === 'input', ...v };
  }
  function broadcast() {
    for (const pid of ST.order) {
      const cid = cidOf[pid]; if (!cid || !P()[pid]) continue;
      const v = JSON.stringify(viewFor(pid));
      if (v === sent[pid]) continue; sent[pid] = v;
      net.send(cid, { t: 'view', v: JSON.parse(v), rem: ST.step && ST.step.mode === 'input' && ST.step.timer !== false ? E.left() : 0, tot: ST.step ? ST.step.total : 0, paused });
    }
  }
  function resendAll() { sent = {}; broadcast(); }

  /* ---------- flow ---------- */
  function close() {
    const s = ST.step, G = GAMES[ST.gid]; if (!s || s.mode !== 'input') return;
    closing = true; s.mode = 'closed'; AU.stopLoop();
    if (s.deadline - now() < 300) AU.sfx('buzz');
    G.close(E, s);
  }
  function next() {
    AU.init();
    const G = GAMES[ST.gid];
    if (ST.phase === 'setup') return startGame();
    if (ST.phase === 'board') { ST.phase = 'game'; return G.advance(E); }
    if (ST.phase === 'gameover') { ST.phase = 'hub'; ST.gid = null; ST.step = null; AU.loop('jingle'); return changed(); }
    if (ST.phase !== 'game' || !ST.step) return;
    const s = ST.step;
    if (s.mode === 'input') return close();
    if (s.mode === 'closed') return;
    if (s.end) {
      ST.items++;
      const every = G.boardEvery || 5;
      if (ST.items % every === 0) return showBoard();
    }
    G.advance(E);
  }
  function showBoard() {
    ST.phase = 'board'; ST.boardFrom = { ...ST.snap }; ST.snap = Object.fromEntries(ST.order.map(p => [p, P()[p].gscore]));
    AU.loop('jingle'); AU.sfx('whoosh'); changed();
    const lead = ST.order.filter(p => P()[p] && !P()[p].gone).sort((a, b) => P()[b].gscore - P()[a].gscore)[0];
    if (lead) VOICE.say(pick([`Scoreboard time! ${E.name(lead)} is out in front.`, `Let's check the scores. ${E.name(lead)} is leading the pack.`, `Here's how it stands. ${E.name(lead)} is on top, for now.`]));
  }
  function openSetup(gid) { AU.init(); ST.phase = 'setup'; ST.gid = gid; const G = GAMES[gid]; ST.opts = {}; (G.options || []).forEach(o => ST.opts[o.k] = o.def); AU.sfx('whoosh'); changed(); }
  function startGame() {
    const G = GAMES[ST.gid];
    const n = E.players().length, need = G.min || 1;
    if (n < need) { toast(n === 0 ? 'Nobody has joined yet. Scan the QR code with a phone first.' : `${G.title} needs at least ${need} phones. ${n} connected so far.`, true); AU.sfx('buzz'); return; }
    ST.phase = 'game'; ST.g = {}; ST.items = 0; ST.step = null;
    ST.order.forEach(p => P()[p].gscore = 0); ST.snap = Object.fromEntries(ST.order.map(p => [p, 0]));
    if (G.say) VOICE.say(G.say);
    G.start(E);
  }
  function gameOver() {
    const G = GAMES[ST.gid];
    ST.phase = 'gameover'; AU.stopLoop(); AU.sfx('fanfare');
    const ranked = ST.order.filter(p => P()[p] && !P()[p].gone && P()[p].gscore > 0).sort((a, b) => P()[b].gscore - P()[a].gscore);
    if (ranked[0]) { ST.history.push({ gid: ST.gid, pid: ranked[0], t: now() }); VOICE.say(`That's the end of ${G.title}! Your champion is ${E.name(ranked[0])}!`); }
    changed(); setTimeout(() => FX.confetti(260), 400); setTimeout(() => FX.confetti(120, [.5, .75]), 1600);
  }
  function endGame() { if (ST.phase === 'game' || ST.phase === 'board') { if (ST.step) ST.step.mode = 'closed'; gameOver(); } }
  function toHub() { ST.phase = 'hub'; ST.gid = null; ST.step = null; AU.loop('jingle'); changed(); }
  function togglePause() {
    const s = ST.step; if (!s || s.mode !== 'input') return;
    if (!paused) { paused = true; pauseLeft = Math.max(0, s.deadline - now()); AU.stopLoop(); }
    else { paused = false; s.deadline = now() + pauseLeft; AU.loop(s.music || 'think'); }
    resendAll(); renderTV();
  }
  function addTime(sec) { const s = ST.step; if (!s || s.mode !== 'input') return; if (paused) pauseLeft += sec * 1000; else s.deadline += sec * 1000; s.total += sec * 1000; resendAll(); }
  function tick() {
    const s = ST.step;
    if (ST.phase === 'game' && s && s.mode === 'input' && !paused) {
      const left = s.deadline - now();
      const sec = Math.ceil(left / 1000);
      if (sec !== tick.last) { tick.last = sec; if (sec <= 5 && sec > 0) AU.sfx(sec % 2 ? 'tick' : 'tock'); }
      if (left <= 0 && !closing) close();
    }
    updateTimer();
    // presence changes
    const act = ST.order.filter(isActive).join();
    if (act !== tick.act) { tick.act = act; renderLive(); checkAllIn(); }
  }

  /* ---------- TV rendering ---------- */
  const app = () => $('#app');
  let netDetail = {};
  function netPill() {
    const ok = netStatus === 'ready';
    const txt = ok ? `Room open · ${E.all().filter(p => isActive(p.pid)).length} phones connected` : ({ starting: 'Opening the room…', reconnecting: 'Can’t reach the game server. Retrying…', offline: 'No internet on this laptop' }[netStatus] || 'Connecting…');
    return `<span class="netpill ${ok ? 'ok' : 'bad'}"><i></i>${esc(txt)}</span>`;
  }
  function header() {
    const G = GAMES[ST.gid];
    const url = joinUrl(ST.code);
    const shortUrl = url.replace(/^https?:\/\//, '').replace(/\?.*/, '');
    const sub = ST.phase === 'game' && ST.step && ST.step.label ? ST.step.label : ST.phase === 'board' ? 'Scoreboard' : '';
    return `<header class="topbar">
      <div class="brandwrap"><div class="brand" data-act="hub" title="Back to the game menu">Jingle Jam <b>Live</b></div><div id="netpill">${netPill()}</div></div>
      <div class="gtitle">${G && ST.phase !== 'hub' ? `<span>${esc(G.title)}</span>${sub ? `<small>${esc(sub)}</small>` : ''}` : ''}</div>
      <div class="joinpill"><div class="qr">${qrSvg(url)}</div><div><small>Join at ${esc(shortUrl)}</small><b>${esc(ST.code)}</b></div></div>
    </header>`;
  }
  function controls() {
    const ph = ST.phase, s = ST.step;
    const btn = (act, label, cls = '') => `<button class="cbtn ${cls}" data-act="${act}">${label}</button>`;
    let left = '';
    if (ph === 'game' && s && s.mode === 'input' && s.timer !== false) left = `<div class="answered" id="answered"></div>`;
    let b = '';
    if (ph === 'game' || ph === 'board') {
      if (s && s.mode === 'input' && s.timer !== false) b += btn('pause', paused ? 'Resume' : 'Pause') + btn('time', '+15 s');
      b += btn('end', 'End game');
      const nextLabel = (s && s.nextLabel) || (s && s.mode === 'input' ? 'Close answers' : 'Next');
      b += btn('next', nextLabel + ' <kbd>Space</kbd>', 'go');
    } else if (ph === 'gameover') b += btn('next', 'Back to games <kbd>Space</kbd>', 'go');
    else if (ph === 'setup') b += btn('hub', 'Back') + btn('next', 'Start game <kbd>Space</kbd>', 'go');
    const tog = `${btn('music', AU.musicOn ? 'Music on' : 'Music off', 'ghost')}${btn('voice', VOICE.on ? 'Voice on' : 'Voice off', 'ghost')}${btn('fs', 'Full screen', 'ghost')}`;
    return `<footer class="ctl">${left}<div class="cbtns">${tog}<span class="sep"></span>${b}</div></footer>`;
  }
  function renderTV() {
    const s = ST.step;
    const key = ST.phase + '|' + (ST.gid || '') + '|' + (ST.phase === 'game' && s ? s.id : '');
    const statusBanner = netStatus === 'ready' || netStatus === 'starting' ? '' : `<div class="netbanner">${esc({ starting: 'Opening the room…', waiting: 'Reclaiming room ' + ST.code + '… (a few seconds)', reconnecting: 'Reconnecting to the game server…', offline: 'Can’t reach the game server. Check the internet connection.', incompatible: 'This browser can’t host. Try Chrome or Edge.' }[netStatus] || netStatus)}</div>`;
    if (key !== lastKey) {
      lastKey = key;
      let body = '';
      if (ST.phase === 'hub') body = hubHTML();
      else if (ST.phase === 'setup') body = setupHTML();
      else if (ST.phase === 'board') body = boardHTML();
      else if (ST.phase === 'gameover') body = overHTML();
      else if (s) body = GAMES[ST.gid].tv(E, s);
      app().innerHTML = `<div class="tv ph-${ST.phase}">${header()}<main id="stage" class="scene anim">${body}${s && ST.phase === 'game' && s.mode !== 'show' && s.timer !== false ? `<div class="timer" id="timer"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" class="trk"/><circle cx="50" cy="50" r="44" class="arc" id="tarc"/></svg><b id="tnum"></b></div>` : ''}</main>${controls()}${statusBanner}<div id="toasts"></div></div>`;
      afterRender();
      setTimeout(() => { const st = $('#stage'); if (st) st.classList.remove('anim'); }, 2500);
    } else {
      // refresh chrome that can change without a scene change
      const f = $('.ctl'); if (f) f.outerHTML = controls();
      const nb = $('.netbanner'); if (nb) nb.remove(); if (statusBanner) $('.tv').insertAdjacentHTML('beforeend', statusBanner);
      const pill = $('.gtitle small'); if (pill && s && s.label) pill.textContent = s.label;
    }
    renderLive();
  }
  function renderLive() {
    const np = $('#netpill'); if (np) np.innerHTML = netPill();
    if (ST.phase === 'hub' || ST.phase === 'setup') { const l = $('#lobbyPlayers'); if (l) l.innerHTML = lobbyPlayersHTML(); const c = $('#pcount'); if (c) c.textContent = E.all().length; const nb = $('#nightboard'); if (nb) nb.innerHTML = nightHTML(); }
    const a = $('#answered'), s = ST.step;
    if (a && s && s.who) {
      const who = s.who.filter(pid => P()[pid] && !P()[pid].gone);
      const n = who.filter(pid => s.ans[pid]).length;
      a.innerHTML = `<span class="acount"><b>${n}</b>/${who.length} in</span>` + who.map(pid => `<span class="aslot ${s.ans[pid] ? 'in' : ''} ${isActive(pid) ? '' : 'off'}" title="${esc(E.name(pid))}">${E.av(pid, 'sm')}</span>`).join('');
    }
    if (ST.phase === 'game' && s && GAMES[ST.gid].tvLive) GAMES[ST.gid].tvLive(E, s);
    const st = $('#stage'); if (st && !st.classList.contains('anim')) fitStage(false);
  }
  function liveTV() { renderLive(); }
  function updateTimer() {
    const s = ST.step, el = $('#tnum'); if (!el || !s) return;
    const left = E.left(), k = s.total ? left / s.total : 0;
    el.textContent = paused ? 'II' : Math.ceil(left / 1000);
    const arc = $('#tarc'); if (arc) { arc.style.strokeDashoffset = String(276.5 * (1 - k)); arc.classList.toggle('hot', left < 5500); }
  }
  function toast(msg, big) { const t = $('#toasts'); if (!t) return; const d = document.createElement('div'); d.className = 'toast' + (big ? ' big' : ''); d.textContent = msg; t.append(d); setTimeout(() => d.remove(), 3500); }

  function lobbyPlayersHTML() {
    const ps = E.all();
    if (!ps.length) return `<div class="empty">Waiting for players. Scan the code with your phone camera.</div>`;
    return ps.map(p => `<button class="pchip ${isActive(p.pid) ? '' : 'off'} ${ST.kick === p.pid ? 'kick' : ''}" data-kick="${esc(p.pid)}" style="--c:${p.col}"><span class="av">${esc(p.av)}</span><span class="pn">${ST.kick === p.pid ? 'Remove?' : esc(p.name)}</span></button>`).join('');
  }
  function nightHTML() {
    const ps = E.all().filter(p => p.score > 0).sort((a, b) => b.score - a.score).slice(0, 8);
    if (!ps.length) return `<p class="muted">Scores add up across every game tonight.</p>`;
    return `<ol class="nlist">${ps.map((p, i) => `<li><span class="rk">${i + 1}</span>${E.av(p.pid, 'sm')}<span class="nm">${esc(p.name)}</span><b>${fmt(p.score)}</b></li>`).join('')}</ol>`;
  }
  function hubHTML() {
    const url = joinUrl(ST.code);
    const cards = GAME_ORDER.map(id => { const G = GAMES[id]; return `<button class="gcard" data-game="${id}" style="--gc:${G.color}"><span class="gicon">${G.icon}</span><span class="gname">${esc(G.title)}</span><span class="gtag">${esc(G.tag)}</span>${ST.history.some(h => h.gid === id) ? '<span class="played">Played</span>' : ''}</button>`; }).join('');
    return `<div class="hub">
      <section class="hubgames"><h1 class="hubh">Pick a game <a href="bighustle/" target="_blank" style="font-size:.5em;vertical-align:middle;background:#f5d375;color:#1b1208;padding:.2em .6em;border-radius:.5em;text-decoration:none">💸 Big Hustle (main event) ▸</a></h1><div class="ggrid">${cards}</div></section>
      <aside class="hubside">
        <div class="joinbig"><div class="qrbig">${qrSvg(url)}</div><div class="jtxt"><span>Scan to join, or go to</span><b class="url">${esc(url.replace(/^https?:\/\//, '').replace(/\?.*/, ''))}</b><span>and enter code</span><b class="code">${esc(ST.code)}</b></div></div>
        <h2>Players <span id="pcount">${E.all().length}</span></h2>
        <div class="lobbyPlayers" id="lobbyPlayers"></div>
        <h2>Tonight’s standings</h2><div id="nightboard"></div>
      </aside></div>`;
  }
  function setupHTML() {
    const G = GAMES[ST.gid];
    const opts = (G.options || []).map(o => `<div class="opt"><label>${esc(o.label)}</label><div class="chips">${o.choices.map(([v, l]) => {
      const on = o.multi ? (ST.opts[o.k] || []).includes(v) : ST.opts[o.k] === v;
      return `<button class="ochip ${on ? 'on' : ''}" data-opt="${o.k}" data-val="${esc(v)}">${esc(l)}</button>`;
    }).join('')}</div></div>`).join('');
    return `<div class="setup" style="--gc:${G.color}">
      <div class="sicon">${G.icon}</div>
      <div class="sbody"><h1>${esc(G.title)}</h1><p class="stag">${esc(G.tag)}</p>
      <ol class="how">${G.how.map(h => `<li>${esc(h)}</li>`).join('')}</ol>
      ${opts}
      <p class="muted">${E.all().length} players ready. Anyone can join mid-game. Press End game whenever you want to move on.</p></div></div>`;
  }
  function boardHTML() {
    const ps = E.all().sort((a, b) => b.gscore - a.gscore);
    const from = ST.boardFrom || {};
    const prevOrder = ps.slice().sort((a, b) => (from[b.pid] || 0) - (from[a.pid] || 0)).map(p => p.pid);
    const max = Math.max(1, ...ps.map(p => p.gscore));
    const rows = ps.slice(0, 12).map((p, i) => {
      const was = prevOrder.indexOf(p.pid), gain = p.gscore - (from[p.pid] || 0);
      return `<div class="brow" data-to="${i}" style="--from:${Math.min(was, 11)};--to:${i};--c:${p.col}"><span class="rk">${i + 1}</span>${E.av(p.pid)}<span class="nm">${esc(p.name)}</span><span class="bar"><i style="--w:${(p.gscore / max * 100).toFixed(1)}%"></i></span>${gain > 0 ? `<span class="gain">+${fmt(gain)}</span>` : '<span class="gain"></span>'}<b class="sc" data-from="${from[p.pid] || 0}" data-to-score="${p.gscore}">${fmt(from[p.pid] || 0)}</b></div>`;
    }).join('');
    return `<div class="board"><h1>Scoreboard</h1><div class="brows" style="--n:${Math.min(ps.length, 12)}">${rows}</div></div>`;
  }
  function overHTML() {
    const G = GAMES[ST.gid];
    const ps = E.all().sort((a, b) => b.gscore - a.gscore);
    const top = ps.slice(0, 3), order = [1, 0, 2].filter(i => top[i]);
    const extra = G.awards ? G.awards(E) : '';
    const custom = G.over && G.over(E); if (custom) return custom;
    return `<div class="over"><h1>${esc(G.title)} champions</h1>
      <div class="podium">${order.map(i => `<div class="pod p${i + 1}" style="--c:${top[i].col}"><div class="pav">${esc(top[i].av)}</div><div class="pname">${esc(top[i].name)}</div><div class="pscore">${fmt(top[i].gscore)}</div><div class="step"><span>${i + 1}</span></div></div>`).join('')}</div>
      ${ps.length > 3 ? `<div class="rest">${ps.slice(3, 12).map((p, i) => `<span>${i + 4}. ${esc(p.name)} <b>${fmt(p.gscore)}</b></span>`).join('')}</div>` : ''}
      ${extra}</div>`;
  }
  function afterRender() {
    if (ST.phase === 'board') {
      requestAnimationFrame(() => setTimeout(() => {
        $$('.brow').forEach(r => r.classList.add('go'));
        $$('.brow .sc').forEach(el => countUp(el, +el.dataset.from, +el.dataset.toScore, 1400));
      }, 500));
    }
    const G = GAMES[ST.gid];
    if (ST.phase === 'game' && ST.step && G && G.after) G.after(E, ST.step);
    updateTimer();
    fitStage(true);
    setTimeout(() => fitStage(false), 2700);
  }
  // Shrink a scene that is taller than the stage so nothing is ever cut off on the TV.
  function fitStage(reset) {
    const st = $('#stage'); if (!st) return;
    const root = st.firstElementChild; if (!root || root.id === 'timer' || ST.phase === 'hub' || root.classList.contains('doodle') || root.classList.contains('x-photos')) return;
    if (matchMedia('(max-aspect-ratio:1/1)').matches) { root.style.zoom = ''; return; }
    if (reset) { root.style.zoom = ''; st.classList.add('fitm'); }
    let z = +root.style.zoom || 1;
    for (let k = 0; k < 4; k++) {
      const sh = st.scrollHeight, ch = st.clientHeight;
      if (sh - ch <= 2) break;
      z = Math.max(.5, z * (ch / sh) * .985); root.style.zoom = z;
    }
    if (reset) { void st.offsetHeight; st.classList.remove('fitm'); }
  }
  window.addEventListener('resize', () => fitStage(true));

  /* ---------- input ---------- */
  function onClick(e) {
    const t = e.target.closest('[data-act],[data-game],[data-opt],[data-kick],[data-gact]'); if (!t) return;
    AU.init();
    if (t.dataset.gact) { const G = GAMES[ST.gid]; if (ST.phase === 'game' && G && G.click && ST.step) G.click(E, ST.step, t.dataset); return; }
    if (t.dataset.game) return openSetup(t.dataset.game);
    if (t.dataset.opt) {
      const G = GAMES[ST.gid], o = G.options.find(x => x.k === t.dataset.opt), raw = t.dataset.val;
      const val = o.choices.find(c => String(c[0]) === raw)[0];
      if (o.multi) { const a = ST.opts[o.k] = ST.opts[o.k] || []; const i = a.indexOf(val); if (i >= 0) { if (a.length > 1) a.splice(i, 1); } else a.push(val); }
      else ST.opts[o.k] = val;
      lastKey = ''; return changed();
    }
    if (t.dataset.kick) {
      const pid = t.dataset.kick;
      if (ST.kick === pid) { P()[pid].gone = true; ST.kick = null; const cid = cidOf[pid]; if (cid) net.send(cid, { t: 'kicked' }); }
      else { ST.kick = pid; setTimeout(() => { if (ST.kick === pid) { ST.kick = null; renderLive(); } }, 3000); }
      return changed();
    }
    switch (t.dataset.act) {
      case 'next': return next();
      case 'pause': return togglePause();
      case 'time': return addTime(15);
      case 'end': return endGame();
      case 'hub': if (ST.phase === 'setup' || ST.phase === 'gameover' || ST.phase === 'hub') return toHub(); return;
      case 'music': AU.setMusic(!AU.musicOn); if (AU.musicOn) AU.loop(ST.phase === 'hub' ? 'jingle' : (ST.step && ST.step.mode === 'input' ? (ST.step.music || 'think') : '')); return renderTV();
      case 'voice': VOICE.on = !VOICE.on; if (!VOICE.on) try { speechSynthesis.cancel(); } catch {} return renderTV();
      case 'fs': try { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); } catch {} return;
    }
  }
  function onKey(e) {
    if (e.target.closest('input,textarea')) return;
    if (e.code === 'Space' || e.code === 'Enter' || e.code === 'ArrowRight') { e.preventDefault(); next(); }
    else if (e.key === 'p') togglePause();
    else if (e.key === 'f') onClick({ target: { closest: () => ({ dataset: { act: 'fs' } }) } });
    else if (e.key === 'm') { AU.setMusic(!AU.musicOn); renderTV(); }
  }

  /* ---------- boot ---------- */
  function welcome() {
    const saved = store.get('jj-host');
    const fresh12 = saved && saved.v === 2 && now() - saved.t < 12 * 3600e3;
    document.documentElement.classList.add('host');
    const small = matchMedia('(max-width: 820px)').matches || /Android|iPhone|iPod|Mobile/i.test(navigator.userAgent) || (matchMedia('(pointer: coarse)').matches && matchMedia('(max-width: 1100px)').matches);
    app().innerHTML = `<div class="welcome">
      <h1 class="logo">Jingle Jam <span>Live</span></h1>
      <p class="lead">Party games on the TV. Everyone plays on their phone.</p>
      <a class="bhfeat" href="bighustle/${KEEPQ ? '?' + KEEPQ.slice(1) : ''}" style="display:block;width:min(980px,100%);text-decoration:none;background:linear-gradient(135deg,#1d3526,#0b1610);border:3px solid #f5d375;border-radius:22px;padding:16px 20px;color:#fff;box-shadow:0 8px 24px rgba(0,0,0,.4)"><span style="font-family:'Lilita One';font-size:clamp(30px,4vw,52px);color:#f5d375;line-height:1">💸 BIG HUSTLE</span><span style="display:block;font-weight:900;font-size:clamp(16px,1.6vw,22px)">Christmas Bacchanal · the main event · Guyanese property hustle on the TV, played on phones · tap to host or join ▸</span></a>
      <div class="wchoice ${small ? 'phonefirst' : ''}">
        <section class="wcard wjoincard">
          <div class="wic">📱</div><h2>Join a game</h2><p>On your phone. Type the 4-letter code shown on the TV, or scan the TV’s QR code with your camera.</p>
          <form id="wj" class="wjrow"><input id="wcode" maxlength="4" placeholder="CODE" autocomplete="off" autocapitalize="characters" aria-label="Room code"><button class="big go">Join</button></form>
        </section>
        <section class="wcard whostcard">
          <div class="wic">📺</div><h2>Host on this screen</h2><p>On the laptop plugged into the TV. This screen becomes the game show.</p>
          ${fresh12 ? `<button class="big go" id="resume">Resume room ${esc(saved.code)} (${Object.keys(saved.players).length} players)</button>` : ''}
          <button class="big ${fresh12 ? '' : 'go'}" id="newShow">${small ? 'Host on this phone anyway' : 'Start a new game night'}</button>
          ${small ? '<p class="wwarn">You’re on a phone. Hosting works best on a laptop or TV. Guests use “Join a game”.</p>' : ''}
        </section>
      </div>
      <details class="howto"><summary>How to host (read me before the party)</summary><ol>
        <li>Plug the laptop into the TV, open <b>joshuasamlall.github.io/jingle-jam</b> in Chrome or Edge, and turn the sound up.</li>
        <li>Click <b>Start a new game night</b>, then press <b>F</b> for full screen.</li>
        <li>Guests point their phone camera at the QR code on the TV, or open the same site and type the 4-letter code. No app, no sign-up.</li>
        <li>Click a game, pick its options, and press <b>Space</b> to start. Space (or the yellow button) moves to the next screen. <b>P</b> pauses, <b>M</b> turns music on or off.</li>
        <li>Press <b>End game</b> whenever you want to switch games. Scores carry across the whole night.</li>
        <li><b>Best order:</b> start with <b>The Long Game</b> and <b>Secret Missions</b> (they run all night), mix the rest, open Secret Missions again for the Showdown, and finish with the <b>Awards Ceremony</b>.</li>
        <li>Sleigh Race and Poker Face use the phone’s motion sensor. On iPhone, guests tap the button and allow motion access when asked.</li>
        <li>If the page closes or refreshes, open the site again and press <b>Resume room</b>. Everyone keeps their spot and score (for 12 hours).</li>
        <li>Keep the laptop plugged in and set it not to sleep. Phones need internet (Wi-Fi or data). For karaoke, play the song on YouTube from any device.</li>
      </ol></details></div>`;
    const wj = $('#wj'); if (wj) wj.onsubmit = e => { e.preventDefault(); const c = $('#wcode').value.toUpperCase().replace(/[^A-Z]/g, ''); if (c.length === 4) location.href = '?room=' + c + KEEPQ; else { let er = $('.wjerr'); if (!er) { er = document.createElement('p'); er.className = 'wjerr'; wj.after(er); } er.textContent = 'Room codes are 4 letters. Check the TV.'; } };
    $('#newShow').onclick = () => begin(fresh(Array.from({ length: 4 }, () => pick(CODECH.split(''))).join('')));
    if (fresh12) $('#resume').onclick = () => { saved.players && Object.values(saved.players).forEach(p => p.seen = 0); begin(saved); };
  }
  function begin(state) {
    AU.init(); VOICE.init();
    ST = state; store.set('jj-host', ST);
    net = hostNet(ST.code, { onMsg, onStatus: (s, d) => { netStatus = s; netDetail = d || {}; renderTV(); if (s === 'ready') resendAll(); } });
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    tickT = setInterval(tick, 200);
    setInterval(() => { // keep phones in sync with remaining time
      if (ST.step && ST.step.mode === 'input') resendAll();
    }, 10000);
    FX.snow(70);
    if (ST.phase === 'hub') AU.loop('jingle');
    if (ST.step && ST.step.mode === 'input') { ST.step.deadline = now() + Math.max(10000, ST.step.deadline - ST.t); }
    renderTV();
    VOICE.say(ST.order.length ? 'Welcome back to Jingle Jam Live!' : 'Welcome to Jingle Jam Live! Grab your phones and scan the code to join.');
  }
  return { welcome, E, debug: () => ST };
})();
