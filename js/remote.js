/* Jingle Jam Live — host remote. Joshua's phone: guest notes, teams, Next button. */
'use strict';
const Remote = (() => {
  const code = String(PARAMS.get('room') || '').toUpperCase(), key = PARAMS.get('hostkey') || '';
  let net = null, st = null, lastHeard = 0, renderKey = '', open = {}, wantFile = false;
  try { const o = JSON.parse(localStorage.getItem('jj-remote-bk') || 'null'); if (o && Date.now() - o.t > 24 * 3600e3) localStorage.removeItem('jj-remote-bk'); } catch {}
  setInterval(() => send({ op: 'backup' }), 300000);
  const send = d => net && net.send({ t: 'adm', key, ...d });
  const app = () => $('#app') || document.body;
  function start() {
    document.title = 'Host remote · Jingle Jam Live';
    document.body.classList.add('remote');
    app().innerHTML = '<div class="rm"><div class="rmtop"><b>📱 Host remote</b><span id="rmst">Connecting…</span></div><div id="rmbody"><p class="muted">Finding the TV…</p></div></div>';
    net = playerNet(code, { onMsg, onStatus: s => { if (s === 'open' || s === 'ready') send({ op: 'get' }); status(); } });
    setInterval(() => { send({ op: 'get' }); status(); }, 4000);
    const back = () => { if (document.visibilityState === 'visible') { try { net.wake && net.wake(); } catch {} send({ op: 'get' }); } };
    document.addEventListener('visibilitychange', back); addEventListener('pageshow', back); addEventListener('online', back);
    app().addEventListener('click', onClick); app().addEventListener('change', onChange);
  }
  function status() { const e = $('#rmst'); if (e) { const ok = Date.now() - lastHeard < 12000; e.textContent = ok ? '● Connected to the TV' : '○ Reconnecting…'; e.className = ok ? 'ok' : 'bad'; } }
  function onMsg(m) {
    if (!m || m.t !== 'adm') return;
    lastHeard = Date.now(); status();
    if (m.bad) { $('#rmbody').innerHTML = '<p class="big">This remote link is out of date.</p><p class="muted">Open 👥 Guests & teams on the laptop and scan the phone QR again.</p>'; return; }
    if (m.note) { toastR(m.note); return; }
    if (m.bk) { try { localStorage.setItem('jj-remote-bk', JSON.stringify({ t: Date.now(), s: m.bk })); } catch {} if (wantFile) { wantFile = false; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(m.bk)], { type: 'application/json' })); a.download = 'jingle-jam-' + m.bk.code + '.json'; document.body.append(a); a.click(); a.remove(); } return; }
    st = m; render();
  }
  function render() {
    if (!st) return;
    const busy = document.activeElement && document.activeElement.closest && document.activeElement.closest('#rmbody input');
    const ctl = `<div class="rmctl"><p class="rmph">${['setup', 'howto', 'gameover'].includes(st.phase) ? '<button class="big ghost" data-r="arrive">🚪 Show who’s here on TV (arrival screen)</button>' : ''}
      ${st.phase === 'hub' ? (st.arrive ? 'TV: arrival screen' : 'TV: games menu') : esc(st.game) + (st.label ? ' · ' + esc(st.label) : '')}</p>
      ${st.secret ? `<div class="rsecret"><small>🤫 Only you can see this</small><p>${esc(st.secret.text)}</p>${st.secret.note ? `<p class="rsnote">${esc(st.secret.note)}</p>` : ''}${(st.secret.acts || []).map(([a, l]) => `<button class="big ghost" data-ga="${esc(a)}">${esc(l)}</button>`).join('')}${st.secret.yt ? '<button class="big ghost" data-phone="1">📱 Laptop silent? Play it on this phone</button>' : ''}</div>` : ''}
      ${st.next ? `<button class="big go" data-r="next">${esc(st.next)} ▶</button>` : ''}
      ${st.phase === 'howto' ? '<button class="big" data-r="skip">Skip the how-to</button>' : ''}
      ${st.phase === 'game' ? `<div class="rmrow"><button class="big ghost" data-r="pause">${st.mode === 'input' ? (st.paused ? '▶ Resume timer' : '⏸ Pause timer') : (st.paused ? '▶ Carry on' : '✋ Hold this screen')}</button>${st.mode === 'input' ? '<button class="big ghost" data-r="plus">+15 s</button>' : ''}</div>` : ''}
      ${st.phase === 'game' || st.phase === 'board' ? '<button class="big ghost rmend" data-r="end">⏹ End this game now</button>' : ''}
      ${st.list ? `<p class="rmph">Start a game</p><div class="rmgames">${st.list.map(([id, t, pl]) => `<button class="rmgame ${pl ? 'pl' : ''}" data-pick="${id}">${esc(t)}${pl ? ' ✓' : ''}</button>`).join('')}</div>` : ''}
      ${st.phase === 'hub' || st.phase === 'gameover' ? '<button class="big" data-r="hat">🎩 Open the Sorting Hat</button>' : ''}
      ${st.phase === 'hub' ? (st.arrive ? '<button class="big ghost" data-r="games">🎮 Show the games menu on TV</button>' : '<button class="big ghost" data-r="arrive">🚪 Show the arrival screen on TV</button>') : ''}
      ${['setup', 'howto', 'gameover'].includes(st.phase) ? '<button class="big ghost" data-r="hub">Back to games menu</button>' : ''}
      ${['setup', 'howto'].includes(st.phase) ? '<button class="big ghost rmend" data-r="end">⏹ Cancel this game</button>' : ''}
      <div class="rmrow"><button class="big ghost" data-r="soundtest">🔊 Test sound</button><button class="big ghost" data-r="music">${st.music ? '🎵 Menu music: on' : '🔇 Menu music: off'}</button></div></div>`;
    const pend = (st.pending || []).length ? `<div class="rmpend"><h3>🚪 Waiting to join</h3>${st.pending.map(x => `<div class="rpcard"><b>${esc(x.av)} ${esc(x.name)}</b>${x.real ? ` <small>(${esc(x.real)})</small>` : ''}
      ${x.mname ? `<p class="rpwarn">⚠️ Looks like <b>${esc(x.mname)}</b> again (same name). Probably a second phone or a private window.</p>` : ''}
      <button class="big go" data-adm="admit" data-p="${x.pid}">✅ Let them in as a new player</button>
      <label>Or it’s someone already playing:<select data-mergesel="${x.pid}">${st.guests.map(g => `<option value="${g.pid}" ${g.pid === x.match ? 'selected' : ''}>${esc(g.av)} ${esc(g.name)}${g.real ? ' (' + esc(g.real) + ')' : ''}</option>`).join('')}</select></label>
      <button class="big" data-adm="merge" data-p="${x.pid}">🔗 Same person: put them back as that player</button>
      <button class="big ghost rmend" data-adm="deny" data-p="${x.pid}">🚫 Duplicate: don’t let this phone in</button></div>`).join('')}</div>` : '';
    const pb0 = $('#rmpendbox'); if (pb0 && pb0.dataset.k !== JSON.stringify(st.pending || [])) { pb0.innerHTML = pend; pb0.dataset.k = JSON.stringify(st.pending || []); }
    let ub = $('#rmupd'); if (st.upd && !ub) { ub = document.createElement('button'); ub.id = 'rmupd'; ub.className = 'big go'; (document.querySelector('.rm') || document.body).prepend(ub); ub.onclick = () => { if (ub.dataset.sure) { send({ op: 'update' }); ub.textContent = 'Updating… the TV and phones reload in a few seconds'; ub.disabled = true; setTimeout(() => { const u = new URL(location.href); u.searchParams.set('jjv', st.upd); location.replace(u.toString()); }, 9000); } else { ub.dataset.sure = '1'; ub.textContent = 'Tap again to update now (scores are kept)'; } }; }
    if (ub && !ub.dataset.sure) ub.textContent = `⬆️ New version ${st.upd} ready. Update between games`; if (ub && !st.upd) ub.remove();
    const c = $('#rmctl'); if (c) c.innerHTML = ctl;
    phonePlayer();
    const k = JSON.stringify([st.guests.map(g => [g.pid, g.name, g.real, g.av, g.team, g.here, g.score]), st.teams]); open.pts = $('#rmpts') ? $('#rmpts').open : open.pts; // notes typed here are not echoed back into the page
    if (busy && $('#rmlist')) { // never wipe what Joshua is typing
      st.guests.forEach(g => { const h = $(`[data-here="${g.pid}"]`); if (h) h.textContent = g.here ? 'here' : 'away'; }); return;
    }
    if (k === renderKey && $('#rmlist')) return; renderKey = k;
    const here = st.guests.filter(g => g.here).length;
    $('#rmbody').innerHTML = `<button class="rmwho" data-go="rmguests">👥 Who’s here: ${here} of ${st.guests.length}</button><div id="rmpendbox" data-k='${esc(JSON.stringify(st.pending || []))}'>${pend}</div><div id="rmctl">${ctl}</div>
      <h3 class="rmh" id="rmguests">Guests <small>${here} here · ${st.guests.length} total</small></h3>
      <div id="rmlist">${st.guests.length ? st.guests.map(g => card(g)).join('') : '<p class="muted">Nobody has scanned in yet. Names appear here as guests join.</p>'}</div>
      <details class="rmpts" id="rmpts" ${open.pts ? 'open' : ''}><summary>🧮 Fix points (misclicks)</summary>
        ${st.sorted ? st.teams.map((t, i) => `<div class="rprow" style="--tc:${t.c}"><span>${t.e} ${esc(t.n)}</span><b>${t.pts}</b>${[-100, -50, 50, 100].map(d => `<button data-pts="${d}" data-tm="${i}">${d > 0 ? '+' : '−'}${Math.abs(d)}</button>`).join('')}</div>`).join('') : ''}
        ${st.guests.map(g => `<div class="rprow"><span>${esc(g.av)} ${esc(g.name)}</span><b id="sc-${g.pid}">${g.score}</b>${[-100, -50, 50, 100].map(d => `<button data-pts="${d}" data-pp="${g.pid}">${d > 0 ? '+' : '−'}${Math.abs(d)}</button>`).join('')}</div>`).join('')}
      </details>
      <button class="big ghost rmend" data-newshow="1">🆕 New game (clear everyone)</button>
      <button class="big ghost" data-bk="1">💾 Save a backup of the show to this phone</button>
      <details class="rmteams"><summary>Rename teams</summary>${st.teams.map((t, i) => `<label style="--tc:${t.c}">${t.e}<input data-tn="${i}" value="${esc(t.n)}"></label>`).join('')}</details>`;
  }
  function card(g) {
    const others = st.guests.filter(q => q.pid !== g.pid);
    const isOpen = open[g.pid] ?? g.nu;
    return `<details class="rmg ${g.nu ? 'nu' : ''}" data-g="${g.pid}" ${isOpen ? 'open' : ''}><summary><span class="rav">${esc(g.av)}</span><b>${esc(g.name)}</b>${g.real ? `<small class="rreal">${esc(g.real)}</small>` : ''}${g.nu ? '<span class="rnew">new</span>' : ''}<span class="rhere ${g.here ? 'on' : ''}" data-here="${g.pid}">${g.here ? 'here' : 'away'}</span>${g.team !== null ? `<span class="rteam" style="--tc:${st.teams[g.team].c}">${st.teams[g.team].e}</span>` : '<span class="rteam pend">⏳</span>'}</summary>
      <label>Private note (only you see it)<input data-f="note" data-p="${g.pid}" value="${esc(g.note)}" placeholder="e.g. Maria's cousin, shy"></label>
      <label>Fun fact the Hat may say out loud<input data-f="fact" data-p="${g.pid}" value="${esc(g.fact)}" placeholder="optional"></label>
      ${others.length ? `<div class="rknows"><span>Already knows</span>${others.map(q => `<button type="button" class="kchip ${g.knows.includes(q.pid) ? 'on' : ''}" data-k="${g.pid}" data-q="${q.pid}">${esc(q.av)} ${esc(q.name)}</button>`).join('')}</div>` : ''}
      <label>Team<select data-team="${g.pid}"><option value="">Let the Hat decide</option>${st.teams.map((t, i) => `<option value="${i}" ${g.team === i ? 'selected' : ''}>${t.e} ${esc(t.n)}</option>`).join('')}</select></label>
      <button type="button" class="rkick" data-kick="${g.pid}">🚪 ${esc(g.name)} left the party</button>
      <p class="rsaved" id="sv-${g.pid}"></p></details>`;
  }
  // Fallback: the song plays from Joshua's phone (same video as the laptop, so the answers still match). Never leaves the console.
  let ppId = '';
  function phonePlayer(start) {
    const id = st && st.secret && st.secret.yt || '';
    let box = $('#rmplayer');
    if (!id || (ppId && id !== ppId && !start)) { if (box) box.remove(); ppId = ''; if (!start || !id) return; }
    if (!start) return;
    if (!box) { box = document.createElement('div'); box.id = 'rmplayer'; const c = $('#rmctl'); (c ? c.parentNode : $('#rmbody')).insertBefore(box, c ? c.nextSibling : null); }
    ppId = id;
    box.innerHTML = `<small>📱 Playing on this phone (tap ▶ if it doesn't start). Hold your phone near the mic or connect a speaker.</small><iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&playsinline=1&controls=1&rel=0" allow="autoplay; encrypted-media" allowfullscreen></iframe><button class="big ghost" data-phoneoff="1">✕ Stop playing on this phone</button>`;
  }
  function toastR(msg) { let t = $('#rmtoast'); if (!t) { t = document.createElement('div'); t.id = 'rmtoast'; document.body.append(t); } t.textContent = msg; t.className = 'on'; clearTimeout(t._t); t._t = setTimeout(() => { t.className = ''; }, 9000); t.onclick = () => { t.className = ''; }; }
  const saved = pid => { const e = $('#sv-' + pid); if (e) { e.textContent = '✓ Saved'; setTimeout(() => { if (e) e.textContent = ''; }, 1500); } };
  function onClick(e) {
    if (e.target.closest('[data-phone]')) { send({ op: 'gact', a: 'hold' }); phonePlayer(true); return; }
    if (e.target.closest('[data-phoneoff]')) { const b = $('#rmplayer'); if (b) b.remove(); ppId = ''; return; }
    if (e.target.closest('[data-r="soundtest"]')) toastR('Testing the laptop sound… listen to the TV.');
    const ad = e.target.closest('[data-adm]'); if (ad) { const pid = ad.dataset.p, op = ad.dataset.adm; const into = op === 'merge' ? ($(`[data-mergesel="${pid}"]`) || {}).value : undefined; if (op === 'merge' && !into) return; send({ op, pid, into }); ad.disabled = true; ad.textContent = 'Done ✓'; return; }
    const pb = e.target.closest('[data-pts]'); if (pb) { const d = +pb.dataset.pts; send(pb.dataset.pp ? { op: 'pts', pid: pb.dataset.pp, d } : { op: 'pts', team: +pb.dataset.tm, d }); try { navigator.vibrate && navigator.vibrate(15); } catch {} return; }
    const ga = e.target.closest('[data-ga]'); if (ga) { send({ op: 'gact', a: ga.dataset.ga }); return; }
    const kb = e.target.closest('[data-kick]'); if (kb) { if (kb.dataset.sure) { send({ op: 'kick', pid: kb.dataset.kick }); kb.textContent = 'Removed'; kb.disabled = true; } else { kb.dataset.sure = '1'; kb.textContent = 'Tap again to remove them'; setTimeout(() => { if (kb.isConnected && !kb.disabled) { delete kb.dataset.sure; kb.textContent = '🚪 Left the party'; } }, 4000); } return; }
    const ns = e.target.closest('[data-newshow]'); if (ns) { if (ns.dataset.sure) { send({ op: 'newshow' }); ns.textContent = 'Starting a new show… scan the new remote QR on the laptop'; ns.disabled = true; } else { ns.dataset.sure = '1'; ns.textContent = 'Tap again: clears everyone and all scores'; setTimeout(() => { if (!ns.disabled) { delete ns.dataset.sure; ns.textContent = '🆕 New game (clear everyone)'; } }, 4000); } return; }
    if (e.target.closest('[data-bk]')) { wantFile = true; send({ op: 'backup' }); return; }
    const go = e.target.closest('[data-go]'); if (go) { const el = document.getElementById(go.dataset.go); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    const pk = e.target.closest('[data-pick]'); if (pk) { send({ op: 'pick', gid: pk.dataset.pick }); try { navigator.vibrate && navigator.vibrate(20); } catch {} return; }
    const r = e.target.closest('[data-r]'); if (r) { send({ op: r.dataset.r }); try { navigator.vibrate && navigator.vibrate(20); } catch {} return; }
    const k = e.target.closest('.kchip');
    if (k) { k.classList.toggle('on'); const pid = k.dataset.k; send({ op: 'set', pid, knows: [...document.querySelectorAll(`.kchip.on[data-k="${pid}"]`)].map(b => b.dataset.q) }); saved(pid); return; }
    const sm = e.target.closest('summary'); if (sm && sm.parentElement.dataset.g) { const g = sm.parentElement.dataset.g; setTimeout(() => { open[g] = sm.parentElement.open; }, 0); }
  }
  function onChange(e) {
    const t = e.target;
    if (t.dataset.f) { send({ op: 'set', pid: t.dataset.p, [t.dataset.f]: t.value }); saved(t.dataset.p); }
    else if (t.dataset.team !== undefined) { send({ op: 'set', pid: t.dataset.team, team: t.value === '' ? null : +t.value }); saved(t.dataset.team); }
    else if (t.dataset.tn !== undefined) send({ op: 'tname', i: +t.dataset.tn, v: t.value });
  }
  return { start };
})();
