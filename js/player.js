/* Jingle Jam Live — the phone controller */
'use strict';
const PKEY = 'jj-player' + (PARAMS.get('slot') || '');
const Player = (() => {
  let net, room, me = store.get(PKEY) || {}, view = null, key = '', deadline = 0, total = 0, paused = false, status = 'connecting', joined = false, wake = null;
  const app = () => $('#app');
  const send = (d, lite) => net && net.send(d, lite);
  let viewHash = '';
  let actT = 0;
  const act = d => {
    if (!view || !view.sid) return;
    const ok = send({ t: 'act', sid: view.sid, d }); buzz(25);
    clearTimeout(actT);
    if (!ok) { netNote('Not connected right now. Reconnecting… tap again in a moment.'); return; }
    const k0 = key; // if the TV hasn't answered in 4 s, say so instead of doing nothing
    if (['choice', 'number', 'text', 'texts', 'vote', 'pick', 'order'].includes(view.scr)) actT = setTimeout(() => { if (key === k0 && view && view.input) netNote('The TV hasn’t answered yet. Check the TV is still open. Tap again if needed.'); }, 4000);
  };
  function netNote(msg) {
    let n = $('#netnote'); if (!n) { n = document.createElement('div'); n.id = 'netnote'; document.body.append(n); }
    n.textContent = msg; n.className = 'show'; clearTimeout(n._t); n._t = setTimeout(() => n.className = '', 5000);
  }
  const live = d => { if (!view || !view.sid) return; send({ t: 'live', sid: view.sid, d }, true); };
  const buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch {} };
  /* ---------- sound tag: a 1-second clip the TV plays whenever this guest locks in ---------- */
  const VKEY = PKEY + '-voice';
  const myVoice = () => store.get(VKEY);
  let voiceSent = 0;
  async function recordTag(btn, onDone) {
    if (!navigator.mediaDevices || !window.MediaRecorder) { btn.textContent = 'This phone can’t record. You’ll get a jingle instead.'; return; }
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
    catch { btn.textContent = 'Microphone blocked. No problem: you’ll get a jingle.'; return; }
    const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/aac'].find(t => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || '';
    let rec; try { rec = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 32000 } : undefined); } catch { rec = new MediaRecorder(stream); }
    const chunks = []; rec.ondataavailable = e => e.data && e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      stream.getTracks().forEach(t => t.stop());
      const blob = new Blob(chunks, { type: rec.mimeType || type || 'audio/webm' });
      if (!blob.size) { btn.textContent = 'Didn’t catch that. Tap to try again'; btn.disabled = false; return; }
      const fr = new FileReader(); fr.onload = () => { const d = String(fr.result); if (d.length > 60000) { btn.textContent = 'Too long. Tap to try again'; btn.disabled = false; return; } onDone(d); }; fr.readAsDataURL(blob);
    };
    btn.disabled = true; btn.classList.add('rec'); let n = 3;
    btn.textContent = 'Get ready… 3'; buzz(30);
    const cd = setInterval(() => { n--; if (n > 0) { btn.textContent = 'Get ready… ' + n; return; } clearInterval(cd); btn.textContent = '🔴 SAY IT NOW!'; buzz(80); rec.start(); setTimeout(() => { try { rec.stop(); } catch {} btn.classList.remove('rec'); }, 1200); }, 600);
  }
  function tagCard(el) {
    const v = myVoice();
    el.innerHTML = `<div class="tagcard"><b>🎙️ Your sound tag</b><small>Say your name (or make a noise) in 1 second. The TV plays it every time you lock in an answer.</small>
      ${v ? `<div class="tagrow"><button type="button" class="big" id="tplay">▶ Play mine</button><button type="button" class="big ghost" id="trec">Redo</button></div>` : `<button type="button" class="big recbtn" id="trec">🎙️ Tap to record</button>`}</div>`;
    const play = el.querySelector('#tplay'); if (play) play.onclick = () => { try { new Audio(myVoice()).play(); } catch {} };
    el.querySelector('#trec').onclick = e => recordTag(e.currentTarget, d => { store.set(VKEY, d); voiceSent = 0; try { new Audio(d).play(); } catch {} tagCard(el); if (joined) sendVoice(true); });
  }
  function sendVoice(force) { const d = myVoice(); if (!d || !net) return; if (!force && Date.now() - voiceSent < 15000) return; voiceSent = Date.now(); send({ t: 'voice', d }); }
  async function keepAwake() { try { if ('wakeLock' in navigator && !wake && !document.hidden) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => wake = null); } } catch {} }
  // Screen lock drops the wake lock and the connections: on return, grab it again and say hello straight away.
  document.addEventListener('visibilitychange', () => { if (document.hidden || !joined) return; keepAwake(); if (net && net.wake) net.wake(); setTimeout(hello, 300); });

  /* ---------- join ---------- */
  function joinScreen(err) {
    document.documentElement.classList.add('phone');
    const av = me.av || pick(AVATARS);
    app().innerHTML = `<div class="pjoin">
      <h1 class="logo sm">Jingle Jam <span>Live</span></h1>
      <form id="jf" autocomplete="off">
        ${room ? `<p class="roomtag">Room <b>${esc(room)}</b></p>` : `<label for="rc">Room code</label><input id="rc" maxlength="4" placeholder="ABCD" autocapitalize="characters" required>`}
        <label for="rn">Your real name</label><input id="rn" maxlength="30" placeholder="First and last name" value="${esc(me.real || '')}" autocapitalize="words" required>
        <label for="nm">Screen name <small class="muted">(shown on the TV, be creative)</small></label><input id="nm" maxlength="14" placeholder="Screen name" value="${esc(me.name || '')}" required>
        <label>Pick your look</label><div class="avgrid">${AVATARS.map(a => `<button type="button" class="avpick ${a === av ? 'on' : ''}" data-av="${a}">${a}</button>`).join('')}</div>
        <div id="tagbox"></div>
        ${err ? `<p class="err">${esc(err)}</p>` : ''}
        <button class="big go" type="submit">Join the party</button>
      </form></div>`;
    let chosen = av; tagCard($('#tagbox'));
    $$('.avpick').forEach(b => b.onclick = () => { chosen = b.dataset.av; $$('.avpick').forEach(x => x.classList.toggle('on', x === b)); });
    $('#jf').onsubmit = e => {
      e.preventDefault();
      const name = $('#nm').value.replace(/\s+/g, ' ').trim(); if (!name) return;
      if (!room) { const c = $('#rc').value.toUpperCase().replace(/[^A-Z]/g, ''); if (c.length !== 4) return; room = c; history.replaceState(null, '', '?room=' + c + KEEPQ); }
      const real = ($('#rn') ? $('#rn').value : '').replace(/\s+/g, ' ').trim().slice(0, 30);
      me = { ...me, name, real, av: chosen, pid: me.pid || rid(10), room };
      store.set(PKEY, me); keepAwake(); connect();
    };
  }
  function connect() {
    joined = true; status = 'connecting';
    app().innerHTML = `<div class="pwait"><div class="bigav bob">${esc(me.av)}</div><h2>Connecting to room ${esc(room)}…</h2><p class="muted" id="cstat">Connecting to the internet…</p><button class="big" id="chg" style="display:none">Wrong code? Enter it again</button></div>`;
    $('#chg').onclick = () => { joined = false; store.set(PKEY, { ...me, room: null }); location.href = '?join' + KEEPQ; };
    setTimeout(() => { const b = $('#chg'); if (b && !view) b.style.display = ''; }, 9000);
    net = playerNet(room, { onMsg, onStatus });
    // Came back after a refresh or the browser reloading the tab: show the last screen straight away while we reconnect.
    try { const c = JSON.parse(sessionStorage.getItem(PKEY + '-view') || 'null'); if (c && c.room === room && Date.now() - c.at < 30 * 60e3 && !view) { view = c.v; if (view.input) view = { ...view, input: false }; render(); } } catch {}
  }
  let relayWas = 0;
  function onStatus(s, inf) {
    status = s;
    const rn = (inf && inf.relay) || 0;
    if (s === 'ready' || (rn && !relayWas)) { hello(); setTimeout(() => send({ t: 'sync' }), 250); } // back online: say hi and ask for my screen at once
    relayWas = rn;
    const msg = { ready: `Online. Looking for room ${room} on the TV…`, open: 'Connected to the TV', nohost: `Can’t reach room ${room}. Is the TV screen still open? Retrying…`, lost: 'Connection dropped. Reconnecting…', offline: 'No internet. Check your Wi-Fi or data.' }[s] || '';
    const how = inf && (inf.peer || inf.relay) ? ` (${[inf.peer ? 'direct' : '', inf.relay ? inf.relay + ' relay' + (inf.relay > 1 ? 's' : '') : ''].filter(Boolean).join(' + ')})` : '';
    const el = $('#cstat'); if (el) el.textContent = msg + (s === 'ready' || s === 'open' ? how : '');
    const dot = $('.pdot'); if (dot) dot.className = 'pdot ' + (s === 'open' ? 'ok' : 'bad');
    if (view && (s === 'nohost' || s === 'lost')) netNote(msg);
    if (s === 'open') { const n = $('#netnote'); if (n) n.className = ''; }
    if (s === 'nohost' && !view) { const h = $('.pwait h2'); if (h) h.textContent = `Looking for room ${room}…`; }
  }
  function hello() { send({ t: 'hello', pid: me.pid, name: me.name, real: me.real || '', av: me.av }); }
  setInterval(() => { if (joined) send({ t: 'ping' }); }, 5000);

  function onMsg(m) {
    if (!m) return;
    if (m.t === 'who') return hello();
    if (m.t === 'pong') { if (m.h && m.h !== viewHash) send({ t: 'sync' }); return; }
    if (m.t === 'kicked') { view = null; joined = false; store.set(PKEY, { ...me, room: null }); app().innerHTML = `<div class="pwait"><h2>You’ve been removed from the game</h2><p><a href="?room=${esc(room)}${KEEPQ}">Rejoin</a></p></div>`; return; }
    if (m.t === 'held') { if (!view || view.scr !== 'held') { view = { scr: 'held' }; app().innerHTML = '<div class="pwait"><div class="bigemoji">🚪</div><h2>Hang tight!</h2><p class="muted big">The show has started. The host will let you in in a moment.</p></div>'; } return; }
    if (m.t === 'adopt' && m.pid) { me = { ...me, pid: String(m.pid).slice(0, 20) }; store.set(PKEY, me); view = null; hello(); send({ t: 'sync' }); return; }
    if (m.t === 'denied') { view = { scr: 'held' }; joined = false; app().innerHTML = '<div class="pwait"><div class="bigemoji">🙅</div><h2>The host didn’t let this phone in</h2><p class="muted big">You’re already playing on another phone. Ask the host if this is a mistake.</p></div>'; return; }
    if (m.t === 'reload') { setTimeout(() => window.JJ_goUpdate && JJ_goUpdate(m.v), 800 + Math.random() * 2500); return; }
    if (m.t === 'err') return feedback(m.msg);
    if (m.t === 'view') {
      viewHash = strHash(JSON.stringify(m.v));
      view = m.v; paused = m.paused; total = m.tot || 0; deadline = m.rem ? Date.now() + m.rem : 0;
      try { sessionStorage.setItem(PKEY + '-view', JSON.stringify({ room, at: Date.now(), v: m.v })); } catch {}
      render();
    }
  }

  /* ---------- rendering ---------- */
  function topbar() {
    const v = view, m = v.me;
    return `<div class="ptop" style="--c:${m.col}"><span class="ptav">${esc(m.av)}</span><span class="pnm">${esc(m.name)}</span>${m.team ? `<span class="tbadge" style="--tc:${m.team.c}" title="${esc(m.team.n)}">${m.team.e}</span>` : ''}${m.mission ? '<button class="mbtn" id="mbtn" aria-label="My secret mission">🕵️</button>' : ''}<span class="pdot ${status === 'open' ? 'ok' : 'bad'}"></span><span class="psc"><b>${fmt(m.score)}</b> pts · #${m.rank}</span></div>${v.input && deadline ? `<div class="ptimer"><i id="ptbar"></i></div>` : ''}`;
  }
  // First time a mission arrives (right after joining), pop it up. After that, the 🕵️ button shows it.
  let mSeen = false;
  function showMission(first) {
    const m = view && view.me && view.me.mission; if (!m) return;
    let o = $('#mover'); if (o && first) return; // never restart a letter that is already on screen
    if (o) o.remove();
    o = document.createElement('div'); o.id = 'mover';
    if (!first) {
      o.innerHTML = `<div class="mcard"><small>🕵️ Your secret mission</small><p>${esc(m)}</p><button class="big go">Hide it</button></div>`;
      document.body.append(o); o.onclick = () => o.remove(); return;
    }
    // First time: a sealed letter arrives. Tap the seal to open it.
    const nm = esc(view.me.name);
    o.className = 'letterwrap';
    o.innerHTML = `<div class="envelope" id="env"><div class="flap"></div><div class="pocket"></div><button class="seal" id="seal" aria-label="Break the seal">JJ</button>
      <div class="letter"><div class="lhead">🎄 Jingle Jam Live 🎄<br><small>Department of Very Secret Christmas Business</small></div>
      <p>Dear <b>${nm}</b>,</p><p>You have been chosen for a secret mission tonight. Tell <b>nobody</b>. Not your best friend. Not your auntie. Not even the pepperpot.</p>
      <div class="lmission">${esc(m)}</div>
      <p class="lsmall">Pull it off without getting caught. This letter hides under the 🕵️ button at the top.</p>
      <button class="big go" id="lok">I swear to keep it secret 🤫</button></div></div>
      <p class="ltap" id="ltap">📜 A letter has arrived for you. Tap the seal to open it.</p>`;
    document.body.append(o); buzz(60);
    $('#seal').onclick = e => { e.stopPropagation(); $('#env').classList.add('open'); $('#ltap').remove(); buzz([30, 40, 30]); };
    $('#lok').onclick = e => { e.stopPropagation(); o.classList.add('bye'); setTimeout(() => o.remove(), 450); };
  }
  function render() {
    const v = view; if (!v) return;
    if (v.me && v.me.mission && !mSeen && store.get(PKEY + '-mseen') !== v.me.mission) { mSeen = true; store.set(PKEY + '-mseen', v.me.mission); setTimeout(() => showMission(true), 400); }
    const k = [v.scr, v.sid, JSON.stringify(v.answered ?? null), v.title, v.sub, v.msg, v.d, v.pick, v.grank, v.n, v.final, v.pend, v.pk].join('|');
    if (v.me && v.me.vt === false && myVoice()) sendVoice();
    if (k === key && $('.pbody')) { const pc = $('#pclue'); if (pc && pc.textContent !== (v.clue || '')) { pc.textContent = v.clue || ''; buzz(40); } const t = $('.ptop'); if (t) t.outerHTML = topbar().replace(/<div class="ptimer">.*$/, ''); return; }
    key = k;
    app().innerHTML = `<div class="pscreen">${topbar()}<div class="pbody scr-${esc(v.scr)}">${body(v)}</div></div>`;
    bind(v);
    fitPhone();
  }
  // Shrink a screen that is taller than the phone so nobody has to scroll or zoom. Inputs stay at 16px+ (no iOS auto-zoom).
  function fitPhone() {
    const pb = $('.pbody'); if (!pb) return;
    pb.style.zoom = '';
    const hasInput = !!pb.querySelector('input:not([type=range]),textarea');
    for (let k = 0; k < 3; k++) {
      const over = document.documentElement.scrollHeight - innerHeight; if (over <= 1) break;
      const z = +pb.style.zoom || 1, h = pb.scrollHeight * z;
      pb.style.zoom = Math.max(hasInput ? .76 : .62, z * (h - over) / h);
    }
  }
  addEventListener('orientationchange', () => setTimeout(fitPhone, 300));
  const answeredView = (title, sub) => `<div class="locked"><div class="lk">✓</div><h2>${esc(title)}</h2><p class="muted">${esc(sub || 'Watch the TV')}</p></div>`;
  function body(v) {
    switch (v.scr) {
      case 'lobby': return `${!myVoice() ? '<div id="tagbox2"></div>' : ''}<div class="pwait"><div class="bigav bob">${esc(v.me.av)}</div><h2>You’re in, ${esc(v.me.name)}!</h2>${v.me.team ? `<p class="tbig" style="--tc:${v.me.team.c}">${v.me.team.e} Team ${esc(v.me.team.n)}</p>` : '<p class="tpend">Team: pending. The Sorting Hat decides soon 🎩</p>'}<p class="muted">${v.pick ? `Up next: <b>${esc(v.pick)}</b>` : 'Waiting for the host to pick a game. Look at the TV.'}</p></div>`;
      case 'wait': return `<div class="pwait"><div class="bigav ${v.ok ? 'pulse' : 'bob'}">${esc(v.ok ? '🎉' : v.me.av)}</div><h2>${esc(v.title || 'Eyes on the TV')}</h2>${v.sub ? `<p class="muted">${esc(v.sub)}</p>` : ''}</div>`;
      case 'rank': return `<div class="pwait"><div class="rankbig">#${v.grank}</div><h2>${v.final ? `You finished #${v.grank} in ${esc(v.game)}` : `You’re #${v.grank} in ${esc(v.game)}`}</h2><p class="muted">${fmt(v.me.gscore)} points this game · ${fmt(v.me.score)} tonight</p></div>`;
      case 'result': return `<div class="presult ${v.ok === true ? 'good' : v.ok === false ? 'bad' : 'meh'}"><div class="rk">${v.ok === true ? '✓' : v.ok === false ? '✗' : '★'}</div><h2>${v.d ? `+${fmt(v.d)}` : v.ok === false ? 'No points' : ''}</h2><p>${esc(v.msg || '')}</p></div>`;
      case 'choice':
        if (v.answered !== null && v.answered !== undefined) return answeredView('Locked in!', v.opts[v.answered]);
        return `<div class="pq">${v.big ? `<div class="pbig">${esc(v.big)}</div>` : ''}<p class="pprompt">${esc(v.prompt)}</p></div><div class="ptiles n${v.opts.length} ${v.two ? 'two' : ''}">${v.opts.map((o, i) => `<button class="ptile" data-i="${i}" style="--tc:${TILE[v.two ? (i ? 3 : 0) : i].c}"><span class="shape">${TILE[v.two ? (i ? 3 : 0) : i].s}</span><span>${esc(o)}</span></button>`).join('')}</div>`;
      case 'number':
        if (v.answered !== null && v.answered !== undefined) return answeredView('Guess locked!', `${fmt(v.answered)} ${v.unit || ''}`);
        return `<div class="pq"><p class="pprompt">${esc(v.prompt)}</p></div><form class="pform" id="pf"><div class="numrow"><input id="pin" inputmode="decimal" type="text" placeholder="Your guess" autocomplete="off" pattern="[0-9.,\\-]*">${v.unit ? `<span class="unit">${esc(v.unit)}</span>` : ''}</div><button class="big go">Lock it in</button></form>`;
      case 'text':
        if (v.answered !== null && v.answered !== undefined) return answeredView('Submitted!', `“${v.answered}”`);
        return `<div class="pq">${v.big ? `<div class="pbig">${esc(v.big)}</div>` : ''}<p class="pprompt">${esc(v.prompt)}</p>${v.clue !== undefined ? `<p class="pclue" id="pclue">${esc(v.clue)}</p>` : ''}</div><form class="pform" id="pf"><textarea id="pin" maxlength="${v.max || 40}" rows="2" placeholder="${esc(v.hint || 'Type here')}" autocapitalize="sentences"></textarea><div class="cc"><span id="ccn">0</span>/${v.max || 40}</div><button class="big go">Submit</button><p class="perr" id="perr"></p></form>`;
      case 'texts':
        if (v.answered !== null && v.answered !== undefined) return answeredView('All set!', 'Your statements are in. Keep a straight face.');
        return `<div class="pq"><p class="pprompt">${esc(v.prompt)}</p>${v.hint ? `<p class="muted small">${esc(v.hint)}</p>` : ''}</div><form class="pform" id="pf">${v.fields.map((f, i) => `<label class="${i === 2 ? 'liel' : ''}">${esc(f)}</label><textarea class="tin" data-i="${i}" maxlength="${v.max}" rows="2"></textarea>`).join('')}<button class="big go">Submit</button><p class="perr" id="perr"></p></form>`;
      case 'vote':
        if (v.answered !== null && v.answered !== undefined) { const o = v.opts.find(x => x.id === v.answered); return answeredView('Vote locked!', o ? o.text : ''); }
        return `<div class="pq"><p class="pprompt small">${esc(v.prompt)}</p></div><div class="pvotes">${v.opts.map(o => `<button class="pvote" data-id="${o.id}">${esc(o.text)}</button>`).join('')}</div>`;
      case 'pick':
        if (v.answered !== null && v.answered !== undefined) { const o = v.people.find(x => x.pid === v.answered); return answeredView('Vote locked!', o ? `You picked ${o.name}` : ''); }
        return `<div class="pq"><p class="pprompt">${esc(v.prompt)}</p></div><div class="ppeople">${v.people.map(p => `<button class="pperson" data-pid="${esc(p.pid)}" style="--c:${p.col}"><span>${esc(p.av)}</span>${esc(p.name)}</button>`).join('')}</div>`;
      case 'order':
        if (v.answered !== null && v.answered !== undefined) return answeredView('Order locked!', v.answered.map(i => v.items[i]).join(' → '));
        return `<div class="pq"><p class="pprompt">${esc(v.prompt)}</p><p class="muted small">Tap in order: ${esc(v.lo)} first</p></div><div class="porder" id="po">${v.items.map((t, i) => `<button class="poi" data-i="${i}"><b></b><span>${esc(t)}</span></button>`).join('')}</div><div class="prow"><button class="ghostbtn" id="preset">Reset</button><button class="big go" id="plock" disabled>Lock it in</button></div>`;
      case 'guess':
        if (v.answered) return answeredView('You got it!', 'Nice eye');
        return `<div class="pq"><p class="pprompt">${esc(v.prompt)}</p><p class="pattern">${esc(v.n || '')}</p></div><form class="pform" id="pf"><input id="pin" maxlength="40" placeholder="Type a guess" autocomplete="off" autocorrect="off" enterkeyhint="send"><button class="big go">Guess</button><p class="perr" id="perr"></p></form><div class="gtried" id="gtried"></div>`;
      case 'draw':
        return `<div class="pdraw"><p class="dword">Draw: <b>${esc(v.word)}</b></p><canvas id="pad" width="800" height="600"></canvas>
          <div class="dtools"><div class="dcols">${['#111111', '#e63946', '#1b998b', '#3a6ff7', '#f4a300', '#8b5a2b', '#9b5de5', '#ffffff'].map((c, i) => `<button class="dc ${i ? '' : 'on'}" data-c="${c}" style="--c:${c}" aria-label="colour"></button>`).join('')}</div>
          <div class="dsz">${[3, 7, 16].map((w, i) => `<button class="ds ${i === 1 ? 'on' : ''}" data-w="${w}"><i style="--w:${w}px"></i></button>`).join('')}<button class="dbtn" id="dundo">Undo</button><button class="dbtn" id="dclear">Clear</button></div></div></div>`;
      case 'tgive': return `<div class="ptaboo"><p class="pprompt">Describe this. Don’t say:</p><div class="tcard"><b>${esc(v.d)}</b>${v.b.map(x => `<span>${esc(x)}</span>`).join('')}</div><div class="tbtns"><button class="big go" id="tgot">✓ They said it</button><button class="big" id="tskip">Skip</button></div>${v.got ? `<button class="tundo" id="tundo">↩ Oops, undo “${esc(v.last)}” (−50)</button>` : ''}</div>`;
      case 'tfoul': return `<div class="ptaboo"><p class="pprompt">${esc(v.who)} is describing. Banned:</p><div class="tcard rival"><b>${esc(v.d)}</b>${v.b.map(x => `<span>${esc(x)}</span>`).join('')}</div>${
        v.pend === 'confirm' ? `<div class="fconf"><p>🚨 <b>${esc(v.pby)}</b> called FOUL. Did they say a banned word?</p><button class="buzzer foul" id="tconf">CONFIRM FOUL</button><button class="big ghost" id="tnof">No, it was fine</button></div>`
        : v.pend === 'mine' ? '<p class="fwait">🚨 Foul called. Waiting for a teammate to confirm…</p>'
        : v.pend ? `<p class="fwait">🚨 ${esc(v.pby)} called FOUL. Their team is checking…</p>`
        : '<button class="buzzer foul" id="tfoul">FOUL</button>'}</div>`;
      case 'buzz': return `<div class="pbuzz"><p class="pprompt">${esc(v.genre || '')}</p><button class="buzzer" id="buzzer">BUZZ</button><p class="muted">Know it? Smash it and shout the title!</p></div>`;
      case 'judge':
        return `<div class="pjudge"><p class="pprompt">Judging <b>${esc(v.singer)}</b></p><button class="cheer" id="cheer">CHEER</button>
          <div class="rxrow">${['👏', '🔥', '😂', '❤️', '🎄', '😱'].map(e => `<button class="rxb" data-e="${e}">${e}</button>`).join('')}</div>
          <label class="slab">Your score <b id="jv">${me.j || 7}</b>/10</label><input type="range" id="jr" min="1" max="10" step="1" value="${me.j || 7}"><p class="muted small">Your score counts when the host ends the song. You can change it any time.</p></div>`;
      case 'wager':
        if (v.answered) return answeredView('Bet placed!', `${v.opts[v.answered.a]} · ${['', 'Hunch 1×', 'Pretty sure 2×', 'ALL IN 3×'][v.answered.w]}`);
        return `<div class="pq"><p class="pprompt">${esc(v.prompt)}</p></div><div class="ptiles n${v.opts.length} ${v.opts.length === 2 ? 'two' : ''}" id="wt">${v.opts.map((o, i) => `<button class="ptile wt" data-i="${i}" style="--tc:${TILE[i].c}"><span class="shape">${TILE[i].s}</span><span>${esc(o)}</span></button>`).join('')}</div>
          <div class="betrow" id="bets" hidden><p class="betq">How sure are you?</p><div class="bets"><button data-w="1">Hunch<b>1×</b></button><button data-w="2">Pretty sure<b>2×</b></button><button data-w="3" class="allin">ALL IN<b>3×</b></button></div></div>`;
      case 'survey':
        if (v.answered) return answeredView('Survey done!', 'Your answers are hidden… for now. Watch the TV.');
        return `<div class="psurvey" id="sv"></div>`;
      case 'keypad':
        return `<div class="pkey">${v.twist ? `<p class="ktwist">${esc(v.twist)}</p>` : ''}<div class="intel"><h3>🔎 Your secret clues <small>(your team only)</small></h3>${v.clues.map(c => `<p>${esc(c)}</p>`).join('')}<small>Read them out loud!</small></div>
          <div class="entry" id="ke">${Array.from({ length: v.L }, () => '<span></span>').join('')}</div>
          <div class="keys">${v.syms.map(x => `<button class="key" data-s="${x}">${x}</button>`).join('')}</div>
          <div class="prow"><button class="ghostbtn" id="kclr">Clear</button><button class="big go" id="kgo" disabled>Enter code</button></div>
          <p class="kstrikes">Strikes: ${'❌'.repeat(v.strikes)}${'⬜'.repeat(Math.max(0, 3 - v.strikes))}${v.last ? ` · Last try: ${esc(v.last)}` : ''}</p></div>`;
      case 'camera':
        if (v.answered) return answeredView('Photo sent!', 'It’s on the TV. No names… yet.');
        return `<div class="pq"><p class="pprompt">📸 ${esc(v.prompt)}</p></div><div class="pcam"><img id="cprev" hidden alt=""><label class="big go camlab" id="clab">Open camera<input type="file" id="cfile" accept="image/*" capture="user" hidden></label>
          <div class="prow" id="crow" hidden><label class="ghostbtn">Retake<input type="file" id="cfile2" accept="image/*" capture="user" hidden></label><button class="big go" id="csend">Send it</button></div><p class="perr" id="perr"></p></div>`;
      case 'motion':
        return `<div class="pmotion ${v.mode}" id="pm"></div>`;
    }
    return `<div class="pwait"><h2>Eyes on the TV</h2></div>`;
  }
  function feedback(msg) {
    const e = $('#perr');
    if (e) { e.textContent = msg; e.classList.remove('shake'); void e.offsetWidth; e.classList.add('shake'); }
    if (view && view.scr === 'guess') { const i = $('#pin'); if (i) { const t = $('#gtried'); if (t && i.value) t.insertAdjacentHTML('afterbegin', `<span>${esc(i.value)}</span>`); i.value = ''; i.focus(); } }
    buzz([40, 40, 40]);
  }
  function shrinkImage(file) {
    return new Promise((ok, bad) => {
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => { const k = Math.min(1, 720 / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); let q = .72, d = c.toDataURL('image/jpeg', q); while (d.length > 260000 && q > .3) { q -= .12; d = c.toDataURL('image/jpeg', q); } ok(d); };
      img.onerror = bad; img.src = url;
    });
  }
  const Survey = {
    sid: null, i: 0, ans: {},
    init(v) {
      if (this.sid !== v.sid) { this.sid = v.sid; this.i = 0; this.ans = {}; }
      this.v = v; this.draw();
    },
    draw() {
      const v = this.v, q = v.qs[this.i], el = $('#sv'); if (!el || !q) return;
      el.innerHTML = `<p class="svp">Question ${this.i + 1} of ${v.qs.length} · <b>answers get revealed on the TV!</b></p><p class="pprompt">${esc(q.q)}</p>` + (q.t === 'yn'
        ? `<div class="ptiles two"><button class="ptile" data-y="1" style="--tc:${TILE[2].c}"><span class="shape">👍</span><span>Yes</span></button><button class="ptile" data-y="0" style="--tc:${TILE[3].c}"><span class="shape">👎</span><span>No</span></button></div>`
        : `<form class="pform" id="svf"><div class="numrow"><input id="svn" inputmode="decimal" type="text" placeholder="0" autocomplete="off"><span class="unit">${esc(q.unit)}</span></div><button class="big go">Next</button></form>`);
      $$('#sv .ptile').forEach(b => b.onclick = () => this.put(q.id, +b.dataset.y));
      const f = $('#svf'); if (f) { setTimeout(() => $('#svn') && $('#svn').focus(), 80); f.onsubmit = e => { e.preventDefault(); const n = parseFloat($('#svn').value.replace(/,/g, '')); if (!isFinite(n) || n < 0) return; this.put(q.id, n); }; }
      fitPhone();
    },
    put(id, val) { this.ans[id] = val; buzz(10); this.i++; if (this.i >= this.v.qs.length) act({ ans: this.ans }); else this.draw(); }
  };
  const Motion = {
    armed: false, ok: null, acc: 0, tap: 0, prev: null, t: null, mode: '', go: 0, last: 0,
    onMove: null,
    async arm() {
      try { if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') { const r = await DeviceMotionEvent.requestPermission(); if (r !== 'granted') this.ok = false; } } catch { this.ok = false; }
      this.armed = true; this.prev = null; this.acc = 0;
      if (!this.onMove) this.onMove = e => { const a = e.accelerationIncludingGravity || e.acceleration; if (!a || a.x === null) return; this.ok = true; this.last = Date.now(); const p = this.prev; this.prev = { x: a.x, y: a.y, z: a.z }; if (!p) return; const d = Math.abs(a.x - p.x) + Math.abs(a.y - p.y) + Math.abs(a.z - p.z); this.acc += this.mode === 'still' ? Math.max(0, d - .35) : d; };
      addEventListener('devicemotion', this.onMove);
      setTimeout(() => { if (this.ok !== true) { this.ok = false; if (this.mode === 'still') live({ k: 'nomotion' }); this.draw(); } }, 1500);
      clearInterval(this.t);
      this.t = setInterval(() => {
        if (!this.go) { this.acc = 0; this.tap = 0; return; }
        if (this.mode === 'shake') { const n = Math.min(40, this.acc / 3 + this.tap); this.acc = 0; this.tap = 0; if (n > 0) live({ k: 'e', n: +n.toFixed(1) }); }
        else { const n = this.acc; this.acc = 0; if (this.ok) live({ k: 'j', n: +n.toFixed(2) }); }
      }, this.mode === 'shake' ? 150 : 300);
      this.draw();
    },
    stop() { if (this.onMove) removeEventListener('devicemotion', this.onMove); clearInterval(this.t); this.armed = false; this.ok = null; this.go = 0; },
    screen(v) { if (this.mode !== v.mode && this.armed) this.stop(); this.mode = v.mode; this.go = v.n; this.title = v.title; this.draw(); if (this.armed) { /* keep running across re-renders */ addEventListener('devicemotion', this.onMove); } },
    draw() {
      const el = $('#pm'); if (!el) return;
      const shake = this.mode === 'shake';
      if (!this.armed) { el.innerHTML = `<div class="mico">${shake ? '🛷' : '🗿'}</div><h2>${shake ? 'Grip your phone tight!' : 'Hold your phone flat in your hand'}</h2><button class="big go" id="marm">${shake ? 'Tap to start your engine' : 'Tap, then hold still'}</button><p class="muted">Your phone’s motion sensor does the work.</p>`; $('#marm').onclick = () => this.arm(); return; }
      if (this.title) { el.innerHTML = `<div class="mico">🏁</div><h2>${esc(this.title)}</h2><p class="muted">Watch the TV!</p>`; return; }
      if (!this.go) { el.innerHTML = `<div class="mico pulse">${shake ? '🛷' : '🗿'}</div><h2>Get ready…</h2><p class="muted">${shake ? 'Shake when the TV says GO' : 'Hold still from GO'}</p>`; return; }
      if (shake) { el.innerHTML = `<div class="mico shakeit">🛷</div><h2 class="shout">SHAKE!</h2>${this.ok === false ? '<p class="muted">No motion sensor found. Tap like mad instead:</p>' : '<p class="muted">Or tap like mad:</p>'}<button class="tapbtn" id="mtap">TAP</button>`; $('#mtap').onclick = () => { this.tap += 7; buzz(5); }; return; }
      el.innerHTML = this.ok === false ? `<div class="mico">🙈</div><h2>No motion sensor on this phone</h2><p class="muted">You sit this one out. Try not to laugh anyway!</p>` : `<div class="mico">🗿</div><h2 class="shout">FREEZE</h2><p class="muted">Don’t move. Don’t laugh. Your phone can feel it.</p>`;
    }
  };
  document.addEventListener('click', e => {
    if (e.target.closest('#mbtn')) { if ($('#mover')) { $('#mover').remove(); return; } showMission(false); }
  });
  function bind(v) {
    const tb = $('#tagbox2'); if (tb) tagCard(tb);
    $$('.ptile').forEach(b => b.onclick = () => act(+b.dataset.i));
    $$('.pvote').forEach(b => b.onclick = () => act(+b.dataset.id));
    $$('.pperson').forEach(b => b.onclick = () => act(b.dataset.pid));
    const f = $('#pf');
    if (f) {
      const inp = $('#pin');
      if (inp && v.scr !== 'number') setTimeout(() => inp.focus(), 100);
      if (inp && $('#ccn')) inp.oninput = () => $('#ccn').textContent = inp.value.length;
      f.onsubmit = e => {
        e.preventDefault();
        if (v.scr === 'number') { const n = parseFloat(inp.value.replace(/,/g, '')); if (!isFinite(n)) return feedback('Enter a number'); act({ n }); }
        else if (v.scr === 'texts') { const t = $$('.tin').map(x => x.value.trim()); if (t.some(x => !x)) return feedback(t.length === 3 ? 'Fill in all three' : 'Fill in every box'); act({ texts: t }); }
        else { const t = inp.value.trim(); if (!t) return; act({ text: t }); if (v.scr === 'guess') { /* cleared on feedback */ } }
      };
    }
    if (v.scr === 'order' && $('#po')) {
      let seq = [];
      const draw = () => { $$('.poi').forEach(b => { const k = seq.indexOf(+b.dataset.i); b.classList.toggle('on', k >= 0); b.querySelector('b').textContent = k >= 0 ? k + 1 : ''; }); $('#plock').disabled = seq.length !== 4; };
      $$('.poi').forEach(b => b.onclick = () => { const i = +b.dataset.i; if (seq.includes(i)) seq = seq.slice(0, seq.indexOf(i)); else seq.push(i); if (seq.length === 3) seq.push([0, 1, 2, 3].find(x => !seq.includes(x))); buzz(10); draw(); });
      $('#preset').onclick = () => { seq = []; draw(); };
      $('#plock').onclick = () => seq.length === 4 && act({ order: seq });
    }
    if (v.scr === 'draw') Pad.init(v);
    if (v.scr !== 'motion') Motion.stop();
    if (v.scr === 'wager' && !v.answered) {
      let pickA = null;
      $$('.wt').forEach(b => b.onclick = () => { pickA = +b.dataset.i; $$('.wt').forEach(x => x.classList.toggle('sel', x === b)); $('#bets').hidden = false; buzz(10); fitPhone(); });
      $$('#bets button').forEach(b => b.onclick = () => { if (pickA !== null) act({ a: pickA, w: +b.dataset.w }); });
    }
    if (v.scr === 'survey' && !v.answered) Survey.init(v);
    if (v.scr === 'keypad') {
      let seq = [];
      const draw = () => { $$('#ke span').forEach((el, i) => { el.textContent = seq[i] || ''; el.classList.toggle('on', !!seq[i]); }); $('#kgo').disabled = seq.length !== v.L; };
      $$('.key').forEach(b => b.onclick = () => { if (seq.length < v.L) { seq.push(b.dataset.s); buzz(10); draw(); } });
      $('#kclr').onclick = () => { seq = []; draw(); };
      $('#kgo').onclick = () => { if (seq.length === v.L) { act({ code: seq }); $('#kgo').disabled = true; $('#kgo').textContent = 'Sending…'; } };
    }
    if (v.scr === 'camera' && !v.answered) {
      let data = null;
      const onFile = async f => { if (!f) return; try { data = await shrinkImage(f); $('#cprev').src = data; $('#cprev').hidden = false; $('#clab').hidden = true; $('#crow').hidden = false; fitPhone(); } catch { feedback('Couldn’t read that photo. Try again.'); } };
      $('#cfile').onchange = e => onFile(e.target.files[0]);
      $('#cfile2').onchange = e => onFile(e.target.files[0]);
      $('#csend').onclick = () => { if (data) { act({ img: data }); $('#csend').textContent = 'Sending…'; $('#csend').disabled = true; } };
    }
    if (v.scr === 'motion') Motion.screen(v);
    if (v.scr === 'tgive') { const n = v.n, g = $('#tgot');
      g.onclick = () => { if (g.dataset.sure) return act({ k: 'got', n }); g.dataset.sure = '1'; g.classList.add('sure'); g.textContent = 'Tap again to confirm ✓'; setTimeout(() => { if (g.isConnected) { delete g.dataset.sure; g.classList.remove('sure'); g.textContent = '✓ They said it'; } }, 3000); };
      if ($('#tundo')) $('#tundo').onclick = () => act({ k: 'undo' }); $('#tskip').onclick = () => act({ k: 'skip', n }); }
    if (v.scr === 'tfoul') { const n = v.n, pk = v.pk;
      const f = $('#tfoul'); if (f) f.onclick = () => { act({ k: 'foul', n }); buzz(120); f.disabled = true; f.textContent = 'Called!'; };
      const c = $('#tconf'); if (c) c.onclick = () => { act({ k: 'confirm', n, pk }); buzz(120); c.disabled = true; c.textContent = 'Confirmed!'; };
      const x = $('#tnof'); if (x) x.onclick = () => { act({ k: 'nofoul', n, pk }); x.disabled = true; }; }
    if (v.scr === 'buzz') $('#buzzer').onclick = () => { act({ b: 1 }); buzz(80); const b = $('#buzzer'); b.classList.add('hit'); b.disabled = true; };
    if (v.scr === 'judge') {
      let last = 0;
      $('#cheer').onclick = () => { const n = Date.now(); if (n - last < 120) return; last = n; live({ k: 'cheer' }); buzz(8); const b = $('#cheer'); b.classList.remove('hit'); void b.offsetWidth; b.classList.add('hit'); };
      $$('.rxb').forEach(b => b.onclick = () => { live({ k: 'rx', e: b.dataset.e }); buzz(8); });
      const r = $('#jr'), out = $('#jv'); let t;
      const sendScore = () => live({ k: 'score', n: +r.value });
      r.oninput = () => { out.textContent = r.value; me.j = +r.value; store.set(PKEY, me); clearTimeout(t); t = setTimeout(sendScore, 250); };
      setTimeout(sendScore, 300);
    }
    if (v.scr === 'result') buzz(v.ok ? [30, 50, 30] : 80);
  }
  // timer bar
  setInterval(() => {
    const b = $('#ptbar'); if (!b || !deadline || !total) return;
    const left = paused ? total : Math.max(0, deadline - Date.now());
    b.style.width = (left / total * 100) + '%'; b.classList.toggle('hot', left < 5000);
  }, 200);

  /* ---------- drawing pad ---------- */
  const Pad = {
    init(v) {
      const c = $('#pad'), cx = c.getContext('2d'); this.c = c; this.cx = cx; this.col = '#111111'; this.w = 7; this.strokes = []; this.cur = null; this.buf = [];
      this.paint();
      const pos = e => { const r = c.getBoundingClientRect(); return [clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1)]; };
      c.onpointerdown = e => { e.preventDefault(); c.setPointerCapture(e.pointerId); this.cur = { id: rid(6), c: this.col, w: this.w, pts: [pos(e)] }; this.strokes.push(this.cur); this.buf = [pos(e)]; this.seg(this.cur, 0); };
      c.onpointermove = e => { if (!this.cur) return; e.preventDefault(); const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e]; for (const ev of evs) { const p = pos(ev); this.cur.pts.push(p); this.buf.push(p); } this.seg(this.cur, Math.max(0, this.cur.pts.length - evs.length - 1)); };
      const up = () => { if (this.cur) { this.flush(); this.cur = null; } };
      c.onpointerup = up; c.onpointercancel = up;
      clearInterval(this.t); this.t = setInterval(() => this.flush(), 70);
      $$('.dc').forEach(b => b.onclick = () => { this.col = b.dataset.c; $$('.dc').forEach(x => x.classList.toggle('on', x === b)); });
      $$('.ds').forEach(b => b.onclick = () => { this.w = +b.dataset.w; $$('.ds').forEach(x => x.classList.toggle('on', x === b)); });
      $('#dundo').onclick = () => { this.strokes.pop(); this.paint(); live({ k: 'undo' }); };
      $('#dclear').onclick = () => { this.strokes = []; this.paint(); live({ k: 'clear' }); };
    },
    flush() {
      if (!this.cur || !this.buf.length) return;
      const pts = this.buf.map(p => [+p[0].toFixed(4), +p[1].toFixed(4)]); this.buf = [];
      live({ k: 'p', id: this.cur.id, c: this.cur.c, w: this.cur.w, pts });
      if (this.cur) this.buf = [this.cur.pts[this.cur.pts.length - 1]].slice(0, 0);
    },
    paint() { const cx = this.cx; cx.fillStyle = '#fffdf6'; cx.fillRect(0, 0, 800, 600); for (const s of this.strokes) this.seg(s, 0); },
    seg(s, from) {
      const cx = this.cx, p = s.pts; cx.strokeStyle = s.c; cx.lineWidth = s.w * 1.6; cx.lineCap = cx.lineJoin = 'round';
      cx.beginPath(); cx.moveTo(p[from][0] * 800, p[from][1] * 600); if (p.length === 1) cx.lineTo(p[0][0] * 800 + .1, p[0][1] * 600);
      for (let i = from + 1; i < p.length; i++) cx.lineTo(p[i][0] * 800, p[i][1] * 600); cx.stroke();
    }
  };

  function start() {
    document.documentElement.classList.add('phone');
    room = (PARAMS.get('room') || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4) || null;
    if (room && me.name && me.pid && me.room === room) { keepAwake(); connect(); }
    else joinScreen();
    document.addEventListener('click', keepAwake, { once: true });
  }
  return { start };
})();
