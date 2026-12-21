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
      // Every reveal moves on by itself after 12 s unless the game set its own timer (E.auto) or opted out.
      if (step.end && !step.noAuto) { const at = step.autoAt = now() + 12000; setTimeout(() => { if (ST.step === step && step.autoAt === at && ST.phase === 'game' && step.mode === 'show' && !paused && !step.noAuto && !step.hold) next(); }, 12000); }
    },
    // Move on by itself after ms, with a "get ready" countdown on the TV. The host can still press Next sooner.
    auto(ms) { const s = ST.step; if (!s) return; s.autoAt = now() + ms; setTimeout(() => { if (ST.step === s && s.autoAt && ST.phase === 'game' && !paused && !s.hold) next(); }, ms); },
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
    close: () => close(), next: () => next(),
    say: t => VOICE.say(t), sfx: n => AU.sfx(n), tick: k => AU.tick(k), confetti: (n, f) => FX.confetti(n, f),
    changed: () => changed(), live: () => liveTV(),
    later(fn, ms) { const id = ST.step && ST.step.id; setTimeout(() => { if (ST.step && ST.step.id === id) fn(); }, ms); },
    bank(key, arr, n = 1) { // draw unused items, remembering across games tonight
      const used = ST.used[key] = ST.used[key] || [];
      let idx = arr.map((_, i) => i).filter(i => !used.includes(i));
      if (idx.length < n) { // bank ran out: free only the oldest, so the last ~150 never come back
      const keep = Math.max(0, Math.min(150, arr.length - n * 3)); ST.used[key] = used.slice(used.length - keep);
      idx = arr.map((_, i) => i).filter(i => !ST.used[key].includes(i));
    }
      const out = shuffle(idx).slice(0, n); ST.used[key].push(...out); return out.map(i => arr[i]);
    },
    left: () => ST.step ? Math.max(0, (paused ? pauseLeft : ST.step.deadline - now())) : 0,
    av: (pid, cls = '') => { const p = P()[pid] || {}; return `<span class="av ${cls}" style="--c:${p.col || '#888'}">${esc(p.av || '❔')}</span>`; },
    chip: (pid, extra = '') => { const p = P()[pid] || {}; return `<span class="chip" style="--c:${p.col || '#888'}"><span class="av sm">${esc(p.av)}</span>${esc(p.name)}${extra}</span>`; }
  };
  window.E = E;

  /* ---------- state ---------- */
  function fresh(code) {
    return { v: 2, code, players: {}, order: [], phase: 'hub', arrive: true, gid: null, opts: {}, g: {}, step: null, items: 0, used: {}, snap: {}, history: [], t: now() };
  }
  function save() { clearTimeout(saveT); saveT = setTimeout(() => { if (leaving) return; ST.t = now(); store.set('jj-host', JSON.parse(JSON.stringify(ST, (k, v) => k === 'strokes' || k === 'imgs' ? undefined : v))); }, 400); }
  function changed() { save(); renderTV(); broadcast(); pushAdmin(); }
  const snapshot = () => JSON.parse(JSON.stringify({ ...ST, t: now() }, (k, v) => k === 'strokes' || k === 'imgs' ? undefined : v));
  let leaving = false;
  function newShow() { saveNow(); leaving = true; try { localStorage.removeItem('jj-host'); } catch {} location.href = location.pathname + '?new' + (KEEPQ ? '&' + KEEPQ.slice(1) : ''); }
  function saveNow() { if (!ST || leaving) return; clearTimeout(saveT); const s = snapshot(); store.set('jj-host', s); store.set('jj-host-bk', s); }
  function downloadBackup() { const s = snapshot(), a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(s)], { type: 'application/json' })); a.download = `jingle-jam-${s.code}-${new Date().toTimeString().slice(0, 5).replace(':', '')}.json`; document.body.append(a); a.click(); a.remove(); }

  // Every guest gets a secret mission the moment they join, so it runs quietly all party. The Secret Missions game is the Showdown.
  function giveMission(pid) {
    const m = (ST.night = ST.night || {}).missions = ST.night.missions || {};
    if (!m[pid]) m[pid] = { text: E.bank('missions', MISSIONS, 1)[0] || pick(MISSIONS), at: now() };
  }
  /* ---------- arrivals + teams ---------- */
  function arrive(pid) {
    const p = P()[pid], T = teamsOf(ST);
    if (T.sorted && p.team === undefined) {
      const t = hatAssign(ST, [pid])[pid]; p.team = t; const TI = teamInfo(ST, t);
      toast(`🎩 The Hat puts ${p.name} in ${TI.e} ${TI.n}!`, true);
      if (ST.phase === 'hub') VOICE.hat(`${p.name}... ${TI.n}!`);
    } else {
      if (!(ST.phase === 'hub' && ST.arrive)) toast(`🎉 ${p.name} is here! Team pending`, true);
      ST.inbox = ST.inbox || []; if (!ST.inbox.includes(pid)) ST.inbox.push(pid);
    }
    if (ST.phase === 'hub' && !ST.arrive) lastKey = '';
  }
  function guestsDialog() {
    const T = teamsOf(ST), N = ST.notes = ST.notes || {}, ps = E.all();
    let o = $('#guestDlg'); if (o) o.remove();
    o = document.createElement('div'); o.id = 'guestDlg';
    const teamSel = p => `<select data-team="${esc(p.pid)}"><option value="">Pending</option>${[0, 1, 2].map(t => `<option value="${t}" ${p.team === t ? 'selected' : ''}>${esc(teamInfo(ST, t).n)}</option>`).join('')}</select>`;
    o.innerHTML = `<form class="gcard2"><div class="ghead"><h2>👥 Guests & teams</h2><span class="muted">Notes stay private. Fill these in, then play <b>The Sorting Hat</b>.</span><details class="gremote" open><summary>📱 Do this on my phone instead</summary><div class="gqr">${qrSvg(remoteUrl())}</div><p class="muted">Scan with <b>your</b> phone only. It becomes your host remote: guest notes, teams, and a Next button. Don't let guests scan this one.</p></details></div>
      <div class="gbots"><b>🤖 Test bots</b> <span class="muted">Fake players that join and answer by themselves, for finding bugs.</span>${[3, 6, 9].map(n => `<button type="button" class="ghost" data-bots="${n}">Add ${n}</button>`).join('')}</div>
      <div class="tnames">${[0, 1, 2].map(t => `<label style="--tc:${TEAM_DEF[t].c}">${TEAM_DEF[t].e} Team ${t + 1}<input data-tname="${t}" value="${esc(T.names[t])}"></label>`).join('')}</div>
      <div class="glist">${ps.length ? ps.map(p => { const n = N[p.pid] || {}; return `<div class="grow2 ${(ST.inbox || []).includes(p.pid) ? 'new' : ''}"><div class="gwho">${E.av(p.pid, 'sm')}<b>${esc(p.name)}</b>${p.real ? `<span class="muted">(${esc(p.real)})</span>` : ''}${isActive(p.pid) ? '<span class="here">here</span>' : '<span class="gone2">away</span>'}${teamSel(p)}</div>
        <input data-note="${esc(p.pid)}" placeholder="Private note (only you see this)" value="${esc(n.note || '')}">
        <input data-fact="${esc(p.pid)}" placeholder="Fun fact the Hat may say out loud (optional)" value="${esc(n.fact || '')}">
        <div class="knows"><span class="muted">Already knows:</span>${ps.filter(q => q.pid !== p.pid).map(q => `<button type="button" class="kchip ${(n.knows || []).includes(q.pid) ? 'on' : ''}" data-k="${esc(p.pid)}" data-q="${esc(q.pid)}">${esc(q.name)}</button>`).join('')}</div></div>`; }).join('') : '<p class="muted">Nobody has scanned in yet.</p>'}</div>
      <div class="wrow"><button type="submit" class="big go">Save</button><button type="button" class="big ghost" id="gx">Close</button></div></form>`;
    document.body.append(o);
    o.querySelectorAll('.kchip').forEach(b => b.onclick = () => b.classList.toggle('on'));
    $('#gx').onclick = () => o.remove();
    o.querySelectorAll('[data-bots]').forEach(b => b.onclick = () => { const w = open(`?bots=${b.dataset.bots}&room=${ST.code}${KEEPQ}`, '_blank'); if (!w) toast('Allow pop-ups to open the test bots'); else toast(`🤖 ${b.dataset.bots} test bots are joining (they're in a new tab)`); });
    o.querySelector('form').onsubmit = e => {
      e.preventDefault();
      o.querySelectorAll('[data-tname]').forEach(i => { const v = i.value.trim(); if (v) T.names[+i.dataset.tname] = v.slice(0, 28); });
      for (const p of ps) {
        const n = N[p.pid] = N[p.pid] || {};
        n.note = (o.querySelector(`[data-note="${p.pid}"]`) || {}).value || '';
        n.fact = ((o.querySelector(`[data-fact="${p.pid}"]`) || {}).value || '').slice(0, 120);
        n.knows = [...o.querySelectorAll(`.kchip.on[data-k="${p.pid}"]`)].map(b => b.dataset.q);
        const sel = o.querySelector(`[data-team="${p.pid}"]`); if (sel) { if (sel.value === '') delete P()[p.pid].team; else P()[p.pid].team = +sel.value; }
      }
      ST.inbox = []; o.remove(); lastKey = ''; changed();
    };
  }
  /* ---------- host remote: Joshua's phone fills in guest notes and presses Next ---------- */
  const admins = new Map(); let admT = 0, admLast = '', updV = '';
  const hostKey = () => ST.hkey || (ST.hkey = rid(8));
  const remoteUrl = () => joinUrl(ST.code) + '&hostkey=' + hostKey();
  function locked() { return ST.order.some(q => P()[q] && !P()[q].gone) && (teamsOf(ST).sorted || ST.history.length > 0 || ST.phase === 'game' || ST.phase === 'board'); }
  function admState() {
    const G = GAMES[ST.gid], N = ST.notes || {}, T = teamsOf(ST);
    return { t: 'adm', ok: 1, phase: ST.phase, arrive: !!ST.arrive, game: G ? G.title : '', label: ST.step ? (ST.step.label || '') : '', next: ST.phase === 'hub' ? '' : ST.phase === 'setup' ? 'Start game' : ST.phase === 'howto' ? 'Next tip' : ST.phase === 'gameover' ? 'Back to games' : (ST.step && ST.step.nextLabel) || (ST.step && ST.step.mode === 'input' ? 'Close answers' : 'Next'),
      pending: Object.entries(ST.pending || {}).map(([pid, x]) => ({ pid, ...x, mname: x.match && P()[x.match] ? P()[x.match].name : '' })), upd: updV, music: AU.musicOn, paused: ST.step ? (ST.step.mode === 'input' ? paused : !!ST.step.hold) : false, mode: ST.step ? ST.step.mode : '',
      list: ['hub', 'gameover'].includes(ST.phase) ? GAME_ORDER.map(id => [id, GAMES[id].title, ST.history.some(h => h.gid === id)]) : null,
      secret: G && G.secret && ST.phase === 'game' ? G.secret(E, ST.step) : null,
      sorted: !!T.sorted, teams: [0, 1, 2].map(t => ({ n: teamInfo(ST, t).n, e: TEAM_DEF[t].e, c: TEAM_DEF[t].c, pts: teamTotals(ST)[t] })),
      guests: ST.order.filter(pid => P()[pid] && !P()[pid].gone).map(pid => { const p = P()[pid], n = N[pid] || {}; return { pid, name: p.name, real: p.real || '', av: p.av, score: p.score || 0, here: isActive(pid), team: p.team ?? null, note: n.note || '', fact: n.fact || '', knows: n.knows || [], nu: (ST.inbox || []).includes(pid) }; }) };
  }
  function pushAdmin(force) {
    if (!admins.size || !net) return;
    clearTimeout(admT); admT = setTimeout(() => {
      const st = admState(), j = JSON.stringify(st); if (j === admLast && !force) return; admLast = j;
      for (const [cid, t] of admins) { if (now() - t > 120e3) { admins.delete(cid); continue; } net.send(cid, st); }
    }, force ? 0 : 250);
  }
  function onAdmin(cid, m) {
    if (!ST.hkey || m.key !== ST.hkey) { net.send(cid, { t: 'adm', bad: 1 }); return; }
    admins.set(cid, now());
    const N = ST.notes = ST.notes || {};
    if (m.op === 'set' && P()[m.pid]) {
      const n = N[m.pid] = N[m.pid] || {};
      if (typeof m.note === 'string') n.note = m.note.slice(0, 300);
      if (typeof m.fact === 'string') n.fact = m.fact.slice(0, 120);
      if (Array.isArray(m.knows)) n.knows = m.knows.filter(q => P()[q] && q !== m.pid).slice(0, 40);
      if ('team' in m) { if (m.team === null || m.team === '') delete P()[m.pid].team; else if ([0, 1, 2].includes(+m.team)) P()[m.pid].team = +m.team; }
      ST.inbox = (ST.inbox || []).filter(x => x !== m.pid); lastKey = ''; changed();
    } else if (m.op === 'tname' && [0, 1, 2].includes(m.i) && String(m.v || '').trim()) { teamsOf(ST).names[m.i] = String(m.v).trim().slice(0, 28); lastKey = ''; changed(); }
    else if (m.op === 'kick' && P()[m.pid]) { P()[m.pid].gone = true; ST.inbox = (ST.inbox || []).filter(x => x !== m.pid); const c = cidOf[m.pid]; if (c) net.send(c, { t: 'kicked' }); lastKey = ''; changed(); checkAllIn(); }
    else if (m.op === 'pts' && Number.isFinite(+m.d) && Math.abs(+m.d) <= 5000) { // host fixes a misclick
      const d = Math.round(+m.d);
      if (m.pid && P()[m.pid]) { const p = P()[m.pid]; const v = Math.max(-p.score, d); p.score += v; p.gscore = Math.max(0, (p.gscore || 0) + v); toast(`${p.name}: ${v > 0 ? '+' : ''}${v} (host)`); }
      else if ([0, 1, 2].includes(m.team)) { ST.tadj = ST.tadj || [0, 0, 0]; ST.tadj[m.team] += d; toast(`${teamInfo(ST, m.team).n}: ${d > 0 ? '+' : ''}${d} (host)`); }
      lastKey = ''; changed(); resendAll();
    }
    else if (m.op === 'admit' && (ST.pending || {})[m.pid]) { (ST.approved = ST.approved || {})[m.pid] = true; delete ST.pending[m.pid]; const c = cidOf[m.pid]; if (c) net.send(c, { t: 'who' }); changed(); }
    else if (m.op === 'merge' && (ST.pending || {})[m.pid] && P()[m.into]) { const c = cidOf[m.pid]; delete ST.pending[m.pid]; (ST.denied = ST.denied || {})[m.pid] = true; P()[m.into].gone = false; if (c) net.send(c, { t: 'adopt', pid: m.into }); toast(`${P()[m.into].name} is back on their own team.`); changed(); }
    else if (m.op === 'deny' && (ST.pending || {})[m.pid]) { const c = cidOf[m.pid]; delete ST.pending[m.pid]; (ST.denied = ST.denied || {})[m.pid] = true; if (c) net.send(c, { t: 'denied' }); changed(); }
    else if (m.op === 'update' && updV) { saveNow(); for (const pid of ST.order) { const c = cidOf[pid]; if (c) net.send(c, { t: 'reload', v: updV }); } toast('Updating…'); const v = updV; setTimeout(() => window.JJ_goUpdate && JJ_goUpdate(v), 1500); return; }
    else if (m.op === 'newshow') { newShow(); return; }
    else if (m.op === 'soundtest') { AU.sfx('fanfare'); const busy = ST.gid === 'tune' && ST.step && ST.step.mode === 'input'; if (busy) net.send(cid, { t: 'adm', note: 'A song is playing right now: use the song buttons instead.' }); else SPOT.test(msg => net.send(cid, { t: 'adm', note: msg })); return; }
    else if (m.op === 'music') { AU.setMusic(!AU.musicOn); if (AU.musicOn && ST.phase === 'hub') AU.loop('jingle'); renderTV(); }
    else if (m.op === 'backup') { const s = snapshot(); delete s.voices; net.send(cid, { t: 'adm', bk: s }); return; }
    else if (m.op === 'next') next();
    else if (m.op === 'pick' && GAMES[m.gid] && ['hub', 'gameover'].includes(ST.phase)) { ST.arrive = false; openSetup(m.gid); }
    else if (m.op === 'pause' && ST.phase === 'game' && ST.step) {
      const s = ST.step;
      if (s.mode === 'input') togglePause();
      else if (s.hold) { s.hold = false; E.auto(6000); changed(); }
      else { s.hold = true; s.autoAt = 0; changed(); }
    }
    else if (m.op === 'plus' && ST.phase === 'game') addTime(15);
    else if (m.op === 'end' && (ST.phase === 'game' || ST.phase === 'board')) endGame();
    else if (m.op === 'end' && ['setup', 'howto'].includes(ST.phase)) toHub();
    else if (m.op === 'hat' && (ST.phase === 'hub' || ST.phase === 'gameover')) { ST.arrive = false; openSetup('hat'); }
    else if (m.op === 'hub' && ['setup', 'howto', 'gameover', 'board'].includes(ST.phase)) toHub();
    else if (m.op === 'skip' && ST.phase === 'howto') beginGame();
    else if (m.op === 'gact' && GAMES[ST.gid] && GAMES[ST.gid].hostAct) GAMES[ST.gid].hostAct(E, m.a);
    else if (m.op === 'games' && ST.phase === 'hub') { ST.arrive = false; changed(); }
    else if (m.op === 'arrive' && ['hub', 'setup', 'howto', 'gameover'].includes(ST.phase)) { if (ST.phase !== 'hub') toHub(); ST.arrive = true; changed(); }
    admLast = ''; pushAdmin(true);
  }
  /* ---------- guest Wi-Fi (kept only on this laptop, never sent anywhere) ---------- */
  const wifi = () => { const w = store.get('jj-wifi'); return w && w.ssid ? w : null; };
  const wq = v => String(v).replace(/([\\;,:"])/g, '\\$1');
  const wifiCode = w => w.sec === 'nopass' ? `WIFI:T:nopass;S:${wq(w.ssid)};;` : `WIFI:T:${w.sec || 'WPA'};S:${wq(w.ssid)};P:${wq(w.pass || '')};;`;
  function wifiDialog() {
    const w = wifi() || { ssid: '', pass: '', sec: 'WPA' };
    let o = $('#wifiDlg'); if (o) o.remove();
    o = document.createElement('div'); o.id = 'wifiDlg';
    o.innerHTML = `<form class="wcard2"><h2>📶 Guest Wi-Fi</h2><p class="muted">Guests scan this first, then the game code. Saved only on this laptop, never online.</p>
      <label>Wi-Fi name<input id="wfs" value="${esc(w.ssid)}" autocomplete="off" spellcheck="false" required></label>
      <label>Password<input id="wfp" value="${esc(w.pass || '')}" autocomplete="off" spellcheck="false"></label>
      <label>Security<select id="wfe"><option value="WPA">WPA / WPA2 / WPA3 (most home Wi-Fi)</option><option value="WEP">WEP (very old routers)</option><option value="nopass">No password</option></select></label>
      <div class="wrow"><button type="submit" class="big go">Save</button><button type="button" class="big" id="wfprint">🖨️ Print the QR sign</button>${wifi() ? '<button type="button" class="big ghost" id="wfclear">Remove Wi-Fi</button>' : ''}<button type="button" class="big ghost" id="wfx">Close</button></div></form>`;
    document.body.append(o);
    $('#wfe').value = w.sec || 'WPA';
    const read = () => ({ ssid: $('#wfs').value.trim(), pass: $('#wfp').value, sec: $('#wfe').value });
    o.querySelector('form').onsubmit = e => { e.preventDefault(); const v = read(); if (v.ssid) store.set('jj-wifi', v); o.remove(); lastKey = ''; renderTV(); };
    $('#wfx').onclick = () => o.remove();
    if ($('#wfclear')) $('#wfclear').onclick = () => { store.del('jj-wifi'); o.remove(); lastKey = ''; renderTV(); };
    $('#wfprint').onclick = () => { const v = read(); if (v.ssid) store.set('jj-wifi', v); printSign(); };
  }
  function printSign() {
    const w = wifi(), url = joinUrl(ST.code), short = url.replace(/^https?:\/\//, '').replace(/\?.*/, '');
    const win = open('', '_blank'); if (!win) return toast('Allow pop-ups to print the sign');
    win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Jingle Jam Live: join sign</title><style>
      body{font-family:system-ui,-apple-system,Segoe UI,sans-serif;margin:0;padding:28px;color:#111;text-align:center}
      h1{font-size:44px;margin:0 0 6px}h1 b{color:#c1121f}.sub{font-size:20px;margin:0 0 22px;color:#444}
      .steps{display:flex;gap:28px;justify-content:center;flex-wrap:wrap}.st{border:3px solid #111;border-radius:22px;padding:20px 22px;width:330px}
      .n{display:inline-block;background:#111;color:#fff;border-radius:50%;width:46px;height:46px;line-height:46px;font-size:26px;font-weight:800}
      h2{font-size:28px;margin:10px 0}.qr svg{width:270px;height:270px}.big{font-size:22px;font-weight:700;word-break:break-all}.code{font-size:54px;font-weight:900;letter-spacing:.12em;color:#c1121f}
      .muted{color:#555;font-size:17px}.foot{margin-top:22px;font-size:18px;color:#333}@media print{.noprint{display:none}}
      button{font-size:20px;padding:12px 26px;border-radius:12px;border:0;background:#111;color:#fff;margin-top:18px;cursor:pointer}</style></head><body>
      <h1>🎄 Jingle Jam <b>Live</b></h1><p class="sub">Grab your phone. Two quick scans and you’re in.</p><div class="steps">
      ${w ? `<div class="st"><span class="n">1</span><h2>Join the Wi-Fi</h2><div class="qr">${qrSvg(wifiCode(w))}</div><p class="big">${esc(w.ssid)}</p>${w.sec !== 'nopass' && w.pass ? `<p class="muted">Password: <b>${esc(w.pass)}</b></p>` : ''}</div>` : ''}
      <div class="st"><span class="n">${w ? 2 : 1}</span><h2>Join the game</h2><div class="qr">${qrSvg(url)}</div><p class="muted">or go to <b>${esc(short)}</b> and enter</p><p class="code">${esc(ST.code)}</p></div></div>
      <p class="foot">${w ? 'No Wi-Fi? Mobile data works too. Just do step 2.' : 'Works on Wi-Fi or mobile data.'} Your secret mission pops up the moment you join. 🤫</p>
      <button class="noprint" onclick="print()">Print</button></body></html>`);
    win.document.close(); setTimeout(() => { try { win.focus(); win.print(); } catch {} }, 400);
  }
  /* ---------- networking ---------- */
  function onMsg(cid, m) {
    if (!m || typeof m !== 'object') return;
    let pid = pidOf[cid];
    if (m.t === 'hello') {
      pid = String(m.pid || '').slice(0, 20); if (!pid) return;
      let name = String(m.name || '').replace(/\s+/g, ' ').trim().slice(0, 14); if (!name) return;
      { const taken = n => Object.entries(P()).some(([q, x]) => q !== String(m.pid) && !x.gone && x.name.toLowerCase() === n.toLowerCase()); if (taken(name)) { let k = 2; while (taken(name.slice(0, 12) + ' ' + k)) k++; name = name.slice(0, 12) + ' ' + k; } }
      const av = AVATARS.includes(m.av) ? m.av : pick(AVATARS);
      if (cidOf[pid] && cidOf[pid] !== cid) delete pidOf[cidOf[pid]];
      cidOf[pid] = cid; pidOf[cid] = pid; delete sent[pid];
      let p = P()[pid];
      // Anti-cheat: once the show is going, a brand-new phone (or a private window) waits for the host to let it in.
      if (!p && (ST.denied || {})[pid]) { net.send(cid, { t: 'denied' }); return; }
      if (!p && locked() && !(ST.approved || {})[pid]) {
        const real0 = String(m.real || '').replace(/\s+/g, ' ').trim().slice(0, 30), pend = ST.pending = ST.pending || {};
        const lc = x => String(x || '').toLowerCase().trim();
        const match = ST.order.find(q => P()[q] && ((real0 && lc(P()[q].real) === lc(real0)) || lc(P()[q].name) === lc(m.name)));
        const isNew = !pend[pid]; pend[pid] = { name: String(m.name || '').trim().slice(0, 14), real: real0, av: AVATARS.includes(m.av) ? m.av : '🙂', t: now(), match: match || '' };
        net.send(cid, { t: 'held' });
        if (isNew) { AU.sfx('pop'); toast('🚪 Someone new wants to join. Host: check your phone remote.'); changed(); }
        return;
      }
      if (!p) {
        const used = Object.values(P()).map(x => x.col);
        p = P()[pid] = { name, av, col: COLORS.find(c => !used.includes(c)) || pick(COLORS), score: 0, gscore: 0, seen: now(), joined: now() };
        ST.order.push(pid); AU.sfx('pop');
        giveMission(pid); arrive(pid);
      } else { p.name = name; p.av = av; p.gone = false; giveMission(pid); }
      const real = String(m.real || '').replace(/\s+/g, ' ').trim().slice(0, 30); if (real) p.real = real;
      p.seen = now(); changed(); return;
    }
    if (m.t === 'adm') return onAdmin(cid, m);
    if (!pid || !P()[pid]) { net.send(cid, { t: 'who' }); return; }
    P()[pid].seen = now();
    if (m.t === 'ping') { net.send(cid, { t: 'pong', h: sent[pid] ? strHash(sent[pid]) : '' }); return; }
    if (m.t === 'sync') { delete sent[pid]; broadcast(); return; }
    if (m.t === 'bye') return;
    if (m.t === 'voice') { const d = String(m.d || ''); if (/^data:audio\/[\w.+-]+(;[^,]*)?;base64,/.test(d) && d.length < 60000) { (ST.voices = ST.voices || {})[pid] = d; changed(); playTag(pid); } return; }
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
    if (r) { playTag(pid); checkAllIn(); changed(); }
  }
  // Each guest's lock-in sound: their own 1-second recording, or a jingle made from their id. Queued so they never pile up.
  const tagQ = []; let tagBusy = false;
  function playTag(pid) {
    if (tagQ.length >= 3) { AU.sfx('lock'); return; }
    if (tagQ.includes(pid)) return;
    tagQ.push(pid); if (!tagBusy) nextTag();
  }
  function nextTag() {
    const pid = tagQ.shift(); if (!pid) { tagBusy = false; return; }
    tagBusy = true; const done = () => setTimeout(nextTag, 120);
    const v = ST.voices && ST.voices[pid];
    if (v) {
      try {
        const a = new Audio(v); a.volume = .95; let fin = false;
        const end = () => { if (!fin) { fin = true; done(); } };
        const fallback = () => { AU.jingle(pid); setTimeout(end, 700); };
        a.onended = end; a.onerror = fallback;
        setTimeout(() => { try { a.pause(); } catch {} end(); }, 1400);
        a.play().catch(fallback); return;
      } catch {}
    }
    AU.jingle(pid); setTimeout(done, 700);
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
    const base = { me: { name: p.name, av: p.av, col: p.col, score: p.score, gscore: p.gscore, rank: ranked.indexOf(pid) + 1, of: ranked.length, mission: mis ? mis.text : '', team: teamInfo(ST, p.team), vt: !!(ST.voices && ST.voices[pid]) }, game: G ? G.title : '' };
    if (ST.phase === 'hub' || ST.phase === 'setup') return { ...base, scr: 'lobby', pick: ST.phase === 'setup' ? G.title : '' };
    if (ST.phase === 'howto') { const st = howSteps(G); return { ...base, scr: 'wait', title: `How to play ${G.title}`, sub: `${ST.how.i + 1}/${st.length} · ${st[ST.how.i]}` }; }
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
    if (ST.phase === 'howto') { const st = howSteps(GAMES[ST.gid]); if (ST.how.i < st.length - 1) { ST.how.i++; changed(); sayHow(); return; } return beginGame(); }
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
    const tok = ST.boardTok = (ST.boardTok || 0) + 1; // the scoreboard moves on by itself
    setTimeout(() => { if (ST.phase === 'board' && ST.boardTok === tok) next(); }, 9000);
    const lead = ST.order.filter(p => P()[p] && !P()[p].gone).sort((a, b) => P()[b].gscore - P()[a].gscore)[0];
    if (lead) VOICE.say(pick([`Scoreboard time! ${E.name(lead)} is out in front.`, `Let's check the scores. ${E.name(lead)} is leading the pack.`, `Here's how it stands. ${E.name(lead)} is on top, for now.`]));
  }
  function openSetup(gid) { AU.init(); ST.phase = 'setup'; ST.gid = gid; const G = GAMES[gid]; ST.opts = {}; (G.options || []).forEach(o => ST.opts[o.k] = o.def); AU.sfx('whoosh'); changed(); }
  function startGame() {
    const G = GAMES[ST.gid];
    const n = E.players().length, need = G.min || 1;
    if (n < need) { toast(n === 0 ? 'Nobody has joined yet. Scan the QR code with a phone first.' : `${G.title} needs at least ${need} phones. ${n} connected so far.`, true); AU.sfx('buzz'); return; }
    if (howSteps(G).length && !ST.skipHow) return beginHow();
    beginGame();
  }
  // Walkthrough: before each game the TV teaches it one big step at a time (voice reads it); phones show the same tip.
  const howSteps = G => (G.how || []).concat(G.example ? ['Example: ' + G.example] : []);
  let howT = 0;
  function beginHow() {
    ST.phase = 'howto'; ST.how = { i: 0 }; AU.loop('jingle'); AU.sfx('whoosh'); changed(); sayHow();
  }
  function sayHow() {
    const G = GAMES[ST.gid], st = howSteps(G), i = ST.how.i; clearTimeout(howT);
    VOICE.say((i === 0 ? `How to play ${G.title}. ` : '') + st[i]);
    if (i < st.length - 1) howT = setTimeout(() => { if (ST.phase === 'howto' && ST.how.i === i) { ST.how.i++; changed(); sayHow(); } }, 2200 + st[i].length * 62);
  }
  function beginGame() {
    clearTimeout(howT);
    const G = GAMES[ST.gid];
    ST.phase = 'game'; ST.g = {}; ST.items = 0; ST.step = null;
    ST.order.forEach(p => P()[p].gscore = 0); ST.snap = Object.fromEntries(ST.order.map(p => [p, 0]));
    if (G.say) VOICE.say(G.say);
    G.start(E);
  }
  function howHTML() {
    const G = GAMES[ST.gid], st = howSteps(G);
    return `<div class="walk" style="--gc:${G.color}"><div class="hicon">${G.icon}</div><h1>How to play <b>${esc(G.title)}</b></h1>
      <ol class="hsteps">${st.map((t, k) => `<li class="hstep ${k <= ST.how.i ? 'on' : ''} ${t.startsWith('Example: ') ? 'ex' : ''}"><span class="hn">${t.startsWith('Example: ') ? '💡' : k + 1}</span><span>${esc(t.replace(/^Example: /, ''))}</span></li>`).join('')}</ol></div>`;
  }
  function gameOver() {
    const G = GAMES[ST.gid];
    try { SPOT.pause(); } catch {} paused = false; ST.phase = 'gameover'; AU.stopLoop(); AU.sfx('fanfare');
    const ranked = ST.order.filter(p => P()[p] && !P()[p].gone && P()[p].gscore > 0).sort((a, b) => P()[b].gscore - P()[a].gscore);
    if (ranked[0]) { ST.history.push({ gid: ST.gid, pid: ranked[0], t: now() }); VOICE.say(`That's the end of ${G.title}! Your champion is ${E.name(ranked[0])}!`); }
    changed(); setTimeout(() => FX.confetti(260), 400); setTimeout(() => FX.confetti(120, [.5, .75]), 1600);
  }
  function endGame() { if (ST.phase === 'game' || ST.phase === 'board') { if (ST.step) ST.step.mode = 'closed'; gameOver(); } }
  function toHub() { try { SPOT.pause(); } catch {} paused = false; ST.phase = 'hub'; ST.gid = null; ST.step = null; AU.loop('jingle'); changed(); }
  function togglePause() {
    const s = ST.step; if (!s || s.mode !== 'input') return;
    if (!paused) { paused = true; pauseLeft = Math.max(0, s.deadline - now()); AU.stopLoop(); if (ST.gid === 'tune') try { SPOT.hold(); } catch {} }
    else { paused = false; s.deadline = now() + pauseLeft; if (s.music !== false) AU.loop(s.music || 'think'); if (ST.gid === 'tune') try { SPOT.resume(); } catch {} }
    resendAll(); renderTV();
  }
  function addTime(sec) { const s = ST.step; if (!s || s.mode !== 'input') return; if (paused) pauseLeft += sec * 1000; else s.deadline += sec * 1000; s.total += sec * 1000; resendAll(); }
  function tick() {
    const s = ST.step;
    const ab = $('#autobar');
    if (ST.phase === 'game' && s && s.autoAt && s.mode === 'show') {
      const l = Math.ceil((s.autoAt - now()) / 1000);
      const html = l > 0 ? `Get ready… next in ${l}` : '';
      if (!ab) { const d = document.createElement('div'); d.id = 'autobar'; document.body.append(d); }
      $('#autobar').textContent = html; $('#autobar').hidden = !html;
    } else if (ab) ab.hidden = true;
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
    let b = btn('newshow', '🆕 New game');
    if (ph === 'game' || ph === 'board') {
      if (s && s.mode === 'input' && s.timer !== false) b += btn('pause', paused ? 'Resume' : 'Pause') + btn('time', '+15 s');
      b += btn('end', 'End game');
      const nextLabel = (s && s.nextLabel) || (s && s.mode === 'input' ? 'Close answers' : 'Next');
      b += btn('next', nextLabel + ' <kbd>Space</kbd>', 'go');
    } else if (ph === 'gameover') b += btn('next', 'Back to games <kbd>Space</kbd>', 'go');
    else if (ph === 'setup') b += btn('hub', 'Back') + btn('next', 'Start game <kbd>Space</kbd>', 'go');
    else if (ph === 'howto') { const st = howSteps(GAMES[ST.gid]); b += btn('skiphow', 'Skip, let’s play') + btn('next', (ST.how.i < st.length - 1 ? 'Next tip' : 'Let’s play!') + ' <kbd>Space</kbd>', 'go'); }
    const tog = `${btn('music', AU.musicOn ? 'Music on' : 'Music off', 'ghost')}${btn('voice', VOICE.on ? 'Voice on' : 'Voice off', 'ghost')}${btn('fs', 'Full screen', 'ghost')}`;
    return `<footer class="ctl">${left}<div class="cbtns">${tog}<span class="sep"></span>${b}</div></footer>`;
  }
  function renderTV() {
    const s = ST.step;
    const G0 = GAMES[ST.gid];
    const key = ST.phase + (ST.phase === 'hub' && ST.arrive ? 'A' : '') + '|' + (ST.gid || '') + '|' + (ST.phase === 'game' && s ? s.id + (G0 && G0.tvKey ? G0.tvKey(s) : '') : '');
    const statusBanner = netStatus === 'ready' || netStatus === 'starting' ? '' : `<div class="netbanner">${esc({ starting: 'Opening the room…', waiting: 'Reclaiming room ' + ST.code + '… (a few seconds)', reconnecting: 'Reconnecting to the game server…', offline: 'Can’t reach the game server. Check the internet connection.', incompatible: 'This browser can’t host. Try Chrome or Edge.' }[netStatus] || netStatus)}</div>`;
    if (key !== lastKey) {
      lastKey = key;
      let body = '';
      if (ST.phase === 'hub' && ST.arrive) body = arriveHTML();
      else if (ST.phase === 'hub') body = hubHTML();
      else if (ST.phase === 'setup') body = setupHTML();
      else if (ST.phase === 'howto') body = howHTML();
      else if (ST.phase === 'board') body = boardHTML();
      else if (ST.phase === 'gameover') body = overHTML();
      else if (s) body = GAMES[ST.gid].tv(E, s);
      app().innerHTML = `<div class="tv ph-${ST.phase}${ST.phase === 'hub' && ST.arrive ? ' ph-arrive' : ''}">${header()}<main id="stage" class="scene anim">${body}${s && ST.phase === 'game' && s.mode !== 'show' && s.timer !== false ? `<div class="timer" id="timer"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" class="trk"/><circle cx="50" cy="50" r="44" class="arc" id="tarc"/></svg><b id="tnum"></b></div>` : ''}</main>${controls()}${statusBanner}<div id="toasts"></div></div>`;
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
    if (ST.phase === 'howto') { $$('.hstep').forEach((el, k) => el.classList.toggle('on', k <= ST.how.i)); const f = $('.ctl'); if (f) f.outerHTML = controls(); }
    if (ST.phase === 'hub' && ST.arrive) arriveNames();
    if (ST.phase === 'hub' || ST.phase === 'setup') { const l = $('#lobbyPlayers'); if (l) { l.innerHTML = lobbyPlayersHTML(); fitPlayers(); } const c = $('#pcount'); if (c) c.textContent = E.all().length; const nb = $('#nightboard'); if (nb) nb.innerHTML = nightHTML(); }
    const a = $('#answered'), s = ST.step;
    if (a && s && s.who && s.noTally) a.innerHTML = '';
    else if (a && s && s.who) {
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
    const ps = E.all().slice().sort((a, b) => b.score - a.score);
    if (!ps.length) return `<div class="empty">Waiting for players. Scan the code with your phone camera.</div>`;
    const scored = ps.some(p => p.score > 0);
    return ps.map((p, i) => `<button class="prow ${isActive(p.pid) ? '' : 'off'} ${ST.kick === p.pid ? 'kick' : ''}" data-kick="${esc(p.pid)}" style="--c:${p.col}">${scored ? `<span class="rk">${i + 1}</span>` : ''}<span class="av" ${p.team !== undefined ? `style="box-shadow:0 0 0 3px ${TEAM_DEF[p.team].c}"` : ''}>${esc(p.av)}</span><span class="pn">${ST.kick === p.pid ? 'Remove?' : esc(p.name)}${p.team === undefined ? ' <i class="pend">⏳</i>' : ''}</span>${scored ? `<b>${fmt(p.score)}</b>` : ''}</button>`).join('');
  }
  function nightHTML() {
    const ps = E.all().filter(p => p.score > 0).sort((a, b) => b.score - a.score).slice(0, 8);
    if (!ps.length) return `<p class="muted">Scores add up across every game tonight.</p>`;
    return `<ol class="nlist">${ps.map((p, i) => `<li><span class="rk">${i + 1}</span>${E.av(p.pid, 'sm')}<span class="nm">${esc(p.name)}</span><b>${fmt(p.score)}</b></li>`).join('')}</ol>`;
  }
  // Arrival screen: only the join QR (and Wi-Fi QR) plus everyone's name floating in as they scan.
  function arriveHTML() {
    const url = joinUrl(ST.code), short = url.replace(/^https?:\/\//, '').replace(/\?.*/, ''), w = wifi();
    return `<div class="arrive"><aside class="aqr">
      ${w ? `<div class="ajs"><span>STEP 1 · Wi-Fi first 📶</span><div class="qrbig">${qrSvg(wifiCode(w))}</div><b>${esc(w.ssid)}</b></div>` : ''}
      <div class="ajs main"><span>${w ? 'STEP 2 · Join the game 🎉' : 'Scan to join the party'}</span><div class="qrbig">${qrSvg(url)}</div><b class="code">${esc(ST.code)}</b><small>${esc(short)}</small></div></aside>
      <div class="amain">${w ? `<div class="asteps"><p><b>1</b> Scan the <em>Wi-Fi</em> code first</p><p><b>2</b> Then scan the <em>join</em> code</p></div>` : ''}<section class="anames" id="arrNames"></section></div>
      <div class="ahost"><button class="cbtn anew" data-act="newshow">🆕 New game</button><button class="cbtn ghost" data-act="guests">👥</button><button class="cbtn ghost" data-act="games">🎮 Games menu</button></div></div>`;
  }
  function arriveNames() {
    const box = $('#arrNames'); if (!box) return;
    const ps = ST.order.filter(pid => P()[pid] && !P()[pid].gone);
    box.classList.toggle('many', ps.length > 10); box.classList.toggle('lots', ps.length > 18);
    [...box.children].forEach(el => { if (!ps.includes(el.dataset.pid)) el.remove(); });
    ps.forEach((pid, i) => {
      if (box.querySelector(`[data-pid="${pid}"]`)) return;
      const p = P()[pid], el = document.createElement('div'); el.className = 'aname'; el.dataset.pid = pid;
      el.style.setProperty('--c', p.col || '#888'); el.style.setProperty('--dl', (i % 7) * -.9 + 's'); el.style.setProperty('--dur', 5 + (i % 4) + 's');
      el.innerHTML = `<span class="aav">${esc(p.av)}</span><b>${esc(p.name)}</b>`; box.append(el);
    });
    if (!ps.length && !box.querySelector('.aempty')) box.innerHTML = `<p class="aempty">${wifi() ? 'Your name pops up here when you join 🎄' : 'Scan the code to join the party 🎄'}</p>`;
    else if (ps.length) { const e = box.querySelector('.aempty'); if (e) e.remove(); }
  }
  function hubHTML() {
    const url = joinUrl(ST.code);
    const cards = GAME_ORDER.map(id => { const G = GAMES[id]; return `<button class="gcard" data-game="${id}" style="--gc:${G.color}"><span class="gicon">${G.icon}</span><span class="gname">${esc(G.title)}</span><span class="gtag">${esc(G.tag)}</span>${ST.history.some(h => h.gid === id) ? '<span class="played">Played</span>' : ''}</button>`; }).join('');
    return `<div class="hub">
      <section class="hubgames"><h1 class="hubh">Pick a game <a href="bighustle/" target="_blank" style="font-size:.5em;vertical-align:middle;background:#f5d375;color:#1b1208;padding:.2em .6em;border-radius:.5em;text-decoration:none">💸 Big Hustle (main event) ▸</a></h1><div class="ggrid">${cards}</div></section>
      <aside class="hubside">
        ${wifi() ? `<div class="joinsteps"><div class="jstep"><span class="stepn">1 · Join the Wi-Fi</span><div class="qrbig">${qrSvg(wifiCode(wifi()))}</div><b class="ssid">${esc(wifi().ssid)}</b></div>
          <div class="jstep"><span class="stepn">2 · Join the game</span><div class="qrbig">${qrSvg(url)}</div><b class="code">${esc(ST.code)}</b></div></div>
          <p class="jnote">No Wi-Fi? Mobile data works too, just scan 2. Or go to <b>${esc(url.replace(/^https?:\/\//, '').replace(/\?.*/, ''))}</b></p>`
        : `<div class="joinbig"><div class="qrbig">${qrSvg(url)}</div><div class="jtxt"><span>Scan to join, or go to</span><b class="url">${esc(url.replace(/^https?:\/\//, '').replace(/\?.*/, ''))}</b><span>and enter code</span><b class="code">${esc(ST.code)}</b></div></div>`}
        ${(ST.inbox || []).length ? `<button class="arrivals" data-act="guests">📝 New: ${ST.inbox.map(p => esc(E.name(p))).join(', ')}. Tap to add info</button>` : ''}
        ${teamsOf(ST).sorted ? `<div class="tstand">${[0, 1, 2].map(t => ({ t, v: teamTotals(ST)[t] })).sort((a, b) => b.v - a.v).map(x => { const T = teamInfo(ST, x.t); return `<div class="trow" style="--tc:${T.c}"><span>${T.e} ${esc(T.n)}</span><b>${fmt(x.v)}</b></div>`; }).join('')}</div>` : ''}
        <div class="hbtns"><button class="cbtn wifibtn" data-act="arrive">🚪 Arrival screen</button><button class="cbtn wifibtn" data-act="guests">👥 Guests & teams</button><button class="cbtn wifibtn" data-act="wifi">📶 ${wifi() ? 'Wi-Fi & sign' : 'Wi-Fi QR & sign'}</button><button class="cbtn wifibtn" data-act="backup">💾 Backup file</button><button class="cbtn wifibtn" data-act="newshow">🆕 New game</button></div>
        <h2>Players <span id="pcount">${E.all().length}</span></h2>
        <div class="lobbyPlayers" id="lobbyPlayers"></div>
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
    const tt = teamsOf(ST).sorted ? `<div class="tstrip">${[0, 1, 2].map(t => { const T = teamInfo(ST, t); return `<span style="--tc:${T.c}">${T.e} ${esc(T.n)} <b>${fmt(teamTotals(ST)[t])}</b></span>`; }).join('')}</div>` : '';
    return `<div class="board"><h1>Scoreboard</h1>${tt}<div class="brows" style="--n:${Math.min(ps.length, 12)}">${rows}</div></div>`;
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
  // Squeeze the hub's player list (more columns, smaller chips) until everyone fits.
  function fitPlayers() {
    const l = $('#lobbyPlayers'); if (!l) return;
    l.classList.remove('dense', 'denser');
    if (l.scrollHeight > l.clientHeight + 2) l.classList.add('dense');
    if (l.scrollHeight > l.clientHeight + 2) l.classList.add('denser');
  }
  function fitStage(reset) {
    fitPlayers();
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
      case 'wifi': return wifiDialog();
      case 'backup': return downloadBackup();
      case 'newshow': if (confirm('Start a brand-new game? Everyone is cleared and scores go back to zero. (The old show stays restorable for 24 hours.)')) newShow(); return;
      case 'skiphow': if (ST.phase === 'howto') beginGame(); return;
      case 'guests': return guestsDialog();
      case 'games': ST.arrive = false; return changed();
      case 'arrive': ST.arrive = true; return changed();
      case 'pause': return togglePause();
      case 'time': return addTime(15);
      case 'end': return endGame();
      case 'hub': if (ST.phase === 'setup' || ST.phase === 'howto' || ST.phase === 'gameover' || ST.phase === 'hub') return toHub(); return;
      case 'music': AU.setMusic(!AU.musicOn); if (AU.musicOn) AU.loop(ST.phase === 'hub' ? 'jingle' : (ST.step && ST.step.mode === 'input' ? (ST.step.music || 'think') : '')); return renderTV();
      case 'voice': VOICE.on = !VOICE.on; if (!VOICE.on) try { speechSynthesis.cancel(); } catch {} return renderTV();
      case 'fs': try { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); } catch {} return;
    }
  }
  function onKey(e) {
    if (e.target.closest('input,textarea,select,#wifiDlg,#guestDlg')) return;
    if (e.code === 'Space' || e.code === 'Enter' || e.code === 'ArrowRight') { e.preventDefault(); next(); }
    else if (ST.phase === 'game' && ST.step && GAMES[ST.gid] && GAMES[ST.gid].key && !e.ctrlKey && !e.metaKey && GAMES[ST.gid].key(E, ST.step, e.key)) return;
    else if (e.key === 'p') togglePause();
    else if (e.key === 'f') onClick({ target: { closest: () => ({ dataset: { act: 'fs' } }) } });
    else if (e.key === 'm') { AU.setMusic(!AU.musicOn); renderTV(); }
  }

  /* ---------- boot ---------- */
  function soundGate() {
    if (AU.ctx && AU.ctx.state === 'running') return;
    const g = document.createElement('button'); g.id = 'soundgate'; g.textContent = '🔊 Click anywhere to turn the sound on';
    document.body.append(g);
    const on = () => { AU.init(); try { VOICE.init(); } catch {} g.remove(); removeEventListener('pointerdown', on, true); removeEventListener('keydown', on, true); };
    addEventListener('pointerdown', on, true); addEventListener('keydown', on, true);
  }
  function welcome() {
    const saved = store.get('jj-host');
    const fresh12 = saved && saved.v === 2 && now() - saved.t < 24 * 3600e3;
    const bk = store.get('jj-host-bk'), bkOk = bk && bk.v === 2 && now() - bk.t < 24 * 3600e3 && (!fresh12 || bk.code !== saved.code) && Object.keys(bk.players || {}).length;
    if (saved && !fresh12) try { localStorage.removeItem('jj-host'); } catch {}
    if (bk && !bkOk && now() - bk.t >= 24 * 3600e3) try { localStorage.removeItem('jj-host-bk'); } catch {}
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
          ${bkOk ? `<button class="big" id="resumeBk">Restore earlier show ${esc(bk.code)} (${Object.keys(bk.players).length} players)</button>` : ''}
          <label class="big ghost wimport">📂 Restore from a backup file<input type="file" id="bkfile" accept=".json,application/json" hidden></label>
          <button class="big go" id="newShow">${small ? 'Host on this phone anyway' : '🆕 New game (fresh room, nobody in it)'}</button>
          ${small ? '<p class="wwarn">You’re on a phone. Hosting works best on a laptop or TV. Guests use “Join a game”.</p>' : ''}
        </section>
      </div>
      <details class="howto"><summary>How to host (read me before the party)</summary><ol>
        <li>Plug the laptop into the TV, open <b>joshuasamlall.github.io/jingle-jam</b> in Chrome or Edge, and turn the sound up.</li>
        <li>Click <b>Start a new game night</b>, then press <b>F</b> for full screen.</li>
        <li><b>Before guests arrive:</b> click <b>📶 Add guest Wi-Fi QR</b> on the game menu, type your Wi-Fi name and password (kept only on this laptop), and print the sign. Guests scan step 1 for Wi-Fi, then step 2 for the game. Print after starting the night, and use <b>Resume room</b> if you refresh, so the code on the sign stays right.</li>
        <li>Guests point their phone camera at the QR code on the TV, or open the same site and type the 4-letter code. No app, no sign-up.</li>
        <li>Click a game, pick its options, and press <b>Space</b> to start. Space (or the yellow button) moves to the next screen. <b>P</b> pauses, <b>M</b> turns music on or off.</li>
        <li>Press <b>End game</b> whenever you want to switch games. Scores carry across the whole night.</li>
        <li>Every guest gets a <b>secret mission</b> on their phone the moment they join. It runs quietly all party. Their name pops up on the TV with <b>Team pending</b>.</li>
        <li>As people arrive, click <b>👥 Guests & teams</b>: add a private note, a fun fact the Hat can say, and tick who already knows who. Team names can be changed there too.</li>
        <li>When everyone’s in, play <b>The Sorting Hat</b>. It quietly uses your guest notes to mix people up and keep the 3 teams even (it never says so out loud). Anyone who arrives later is sorted on the spot. Every point counts for your team all night.</li>
        <li><b>Best order:</b> The Sorting Hat, then The Long Game, then mix the rest (Taboo and Name That Tune are great with teams). Play <b>Secret Missions</b> near the end for the Showdown and finish with the <b>Awards Ceremony</b>, which crowns the winning team.</li>
        <li><b>Name That Tune:</b> the laptop plays each song itself (audio only, from YouTube). Your remote shows what’s playing and can restart or stop it.</li>
        <li>Sleigh Race and Poker Face use the phone’s motion sensor. On iPhone, guests tap the button and allow motion access when asked.</li>
        <li>If the page closes or refreshes, open the site again and press <b>Resume room</b>. Everyone keeps their spot and score (for 12 hours).</li>
        <li>Keep the laptop plugged in and set it not to sleep. Phones need internet (Wi-Fi or data). For karaoke, play the song on YouTube from any device.</li>
      </ol></details></div>`;
    const wj = $('#wj'); if (wj) wj.onsubmit = e => { e.preventDefault(); const c = $('#wcode').value.toUpperCase().replace(/[^A-Z]/g, ''); if (c.length === 4) location.href = '?room=' + c + KEEPQ; else { let er = $('.wjerr'); if (!er) { er = document.createElement('p'); er.className = 'wjerr'; wj.after(er); } er.textContent = 'Room codes are 4 letters. Check the TV.'; } };
    $('#newShow').onclick = () => begin(fresh(Array.from({ length: 4 }, () => pick(CODECH.split(''))).join('')));
    const restore = st => { if (!st || st.v !== 2 || !st.players || !st.code) { alert('That backup file did not work.'); return; } Object.values(st.players).forEach(p => p.seen = 0); st.t = now(); begin(st); };
    if (bkOk) $('#resumeBk').onclick = () => restore(bk);
    $('#bkfile').onchange = e => { const f = e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { try { restore(JSON.parse(r.result)); } catch { alert('That backup file did not work.'); } }; r.readAsText(f); };
    if (fresh12) $('#resume').onclick = () => { saved.players && Object.values(saved.players).forEach(p => p.seen = 0); begin(saved); };
    // Laptop refreshed or crashed mid-party: go straight back to the room, nobody has to rejoin.
    if (PARAMS.has('new') && !small) { history.replaceState(null, '', location.pathname + (KEEPQ ? '?' + KEEPQ.slice(1) : '')); setTimeout(() => { const b = $('#newShow'); if (b) b.click(); }, 300); }
    else if (fresh12 && !small && Object.keys(saved.players || {}).length) setTimeout(() => { const b = $('#resume'); if (b) b.click(); }, 400);
  }
  function begin(state) {
    AU.init(); VOICE.init();
    ST = state; store.set('jj-host', ST);
    net = hostNet(ST.code, { onMsg, onStatus: (s, d) => { netStatus = s; netDetail = d || {}; renderTV(); if (s === 'ready') resendAll(); } });
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    tickT = setInterval(tick, 200);
    addEventListener('pagehide', saveNow); addEventListener('beforeunload', saveNow); document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });
    setInterval(saveNow, 30000);
    // Team reminder: every 90 seconds the teams slide up along the bottom of the TV for 12 seconds.
    setInterval(() => {
      if (!teamsOf(ST).sorted || (ST.phase === 'hub' && ST.arrive)) return;
      let r = $('#teamroll'); if (r) r.remove();
      r = document.createElement('div'); r.id = 'teamroll';
      r.innerHTML = [0, 1, 2].map(t => { const T = teamInfo(ST, t), m = Object.entries(P()).filter(([, p]) => p.team === t && !p.gone); return m.length ? `<div class="troll" style="--tc:${T.c}"><b>${T.e} ${esc(T.n)}</b><span>${m.map(([, p]) => `${esc(p.av)} ${esc(p.name)}`).join(' · ')}</span></div>` : ''; }).join('');
      document.body.append(r); setTimeout(() => r.classList.add('out'), 12000); setTimeout(() => r.remove(), 13000);
    }, 90000);
    setInterval(() => { // keep phones in sync with remaining time
      if (ST.step && ST.step.mode === 'input') resendAll();
    }, 10000);
    FX.snow(70);
    soundGate();
    if (ST.phase === 'hub') AU.loop('jingle');
    if (ST.step && ST.step.mode === 'input') { ST.step.deadline = now() + Math.max(10000, ST.step.deadline - ST.t); }
    renderTV();
    VOICE.say(ST.order.length ? 'Welcome back to Jingle Jam Live!' : 'Welcome to Jingle Jam Live! Grab your phones and scan the code to join.');
  }
  return { welcome, E, debug: () => ST, saveNow: () => saveNow(), hasShow: () => !!ST && ST.order.some(q => P()[q] && !P()[q].gone), updateReady: v => { if (updV !== v) { updV = v; admLast = ''; pushAdmin(true); } }, upd: () => updV, busy: () => !!ST && ['game', 'board', 'howto'].includes(ST.phase) };
})();
