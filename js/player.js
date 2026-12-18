/* Jingle Jam Live — the phone controller */
'use strict';
const PKEY = 'jj-player' + (PARAMS.get('slot') || '');
const Player = (() => {
  let net, room, me = store.get(PKEY) || {}, view = null, key = '', deadline = 0, total = 0, paused = false, status = 'connecting', joined = false, wake = null;
  const app = () => $('#app');
  const send = d => net && net.send(d);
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
  const live = d => { if (!view || !view.sid) return; send({ t: 'live', sid: view.sid, d }); };
  const buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch {} };
  async function keepAwake() { try { if ('wakeLock' in navigator && !wake) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => wake = null); } } catch {} }

  /* ---------- join ---------- */
  function joinScreen(err) {
    document.documentElement.classList.add('phone');
    const av = me.av || pick(AVATARS);
    app().innerHTML = `<div class="pjoin">
      <h1 class="logo sm">Jingle Jam <span>Live</span></h1>
      <form id="jf" autocomplete="off">
        ${room ? `<p class="roomtag">Room <b>${esc(room)}</b></p>` : `<label for="rc">Room code</label><input id="rc" maxlength="4" placeholder="ABCD" autocapitalize="characters" required>`}
        <label for="nm">Your name</label><input id="nm" maxlength="14" placeholder="Name" value="${esc(me.name || '')}" required>
        <label>Pick your look</label><div class="avgrid">${AVATARS.map(a => `<button type="button" class="avpick ${a === av ? 'on' : ''}" data-av="${a}">${a}</button>`).join('')}</div>
        ${err ? `<p class="err">${esc(err)}</p>` : ''}
        <button class="big go" type="submit">Join the party</button>
      </form></div>`;
    let chosen = av;
    $$('.avpick').forEach(b => b.onclick = () => { chosen = b.dataset.av; $$('.avpick').forEach(x => x.classList.toggle('on', x === b)); });
    $('#jf').onsubmit = e => {
      e.preventDefault();
      const name = $('#nm').value.replace(/\s+/g, ' ').trim(); if (!name) return;
      if (!room) { const c = $('#rc').value.toUpperCase().replace(/[^A-Z]/g, ''); if (c.length !== 4) return; room = c; history.replaceState(null, '', '?room=' + c + KEEPQ); }
      me = { ...me, name, av: chosen, pid: me.pid || rid(10), room };
      store.set(PKEY, me); keepAwake(); connect();
    };
  }
  function connect() {
    joined = true; status = 'connecting';
    app().innerHTML = `<div class="pwait"><div class="bigav bob">${esc(me.av)}</div><h2>Connecting to room ${esc(room)}…</h2><p class="muted" id="cstat">Connecting to the internet…</p><button class="big" id="chg" style="display:none">Wrong code? Enter it again</button></div>`;
    $('#chg').onclick = () => { joined = false; store.set(PKEY, { ...me, room: null }); location.href = '?join' + KEEPQ; };
    setTimeout(() => { const b = $('#chg'); if (b && !view) b.style.display = ''; }, 9000);
    net = playerNet(room, { onMsg, onStatus });
  }
  function onStatus(s) {
    status = s;
    if (s === 'ready') hello();
    const msg = { ready: `Online. Looking for room ${room} on the TV…`, open: 'Connected to the TV', nohost: `Can’t reach room ${room}. Is the TV screen still open? Retrying…`, lost: 'Connection dropped. Reconnecting…', offline: 'No internet. Check your Wi-Fi or data.' }[s] || '';
    const el = $('#cstat'); if (el) el.textContent = msg;
    const dot = $('.pdot'); if (dot) dot.className = 'pdot ' + (s === 'open' ? 'ok' : 'bad');
    if (view && (s === 'nohost' || s === 'lost')) netNote(msg);
    if (s === 'open') { const n = $('#netnote'); if (n) n.className = ''; }
    if (s === 'nohost' && !view) { const h = $('.pwait h2'); if (h) h.textContent = `Looking for room ${room}…`; }
  }
  function hello() { send({ t: 'hello', pid: me.pid, name: me.name, av: me.av }); }
  setInterval(() => { if (joined) send({ t: 'ping' }); }, 5000);

  function onMsg(m) {
    if (!m) return;
    if (m.t === 'who') return hello();
    if (m.t === 'kicked') { view = null; joined = false; store.set(PKEY, { ...me, room: null }); app().innerHTML = `<div class="pwait"><h2>You’ve been removed from the game</h2><p><a href="?room=${esc(room)}${KEEPQ}">Rejoin</a></p></div>`; return; }
    if (m.t === 'err') return feedback(m.msg);
    if (m.t === 'view') {
      view = m.v; paused = m.paused; total = m.tot || 0; deadline = m.rem ? Date.now() + m.rem : 0;
      render();
    }
  }

  /* ---------- rendering ---------- */
  function topbar() {
    const v = view, m = v.me;
    return `<div class="ptop" style="--c:${m.col}"><span class="ptav">${esc(m.av)}</span><span class="pnm">${esc(m.name)}</span><span class="pdot ${status === 'open' ? 'ok' : 'bad'}"></span><span class="psc"><b>${fmt(m.score)}</b> pts · #${m.rank}</span></div>${v.input && deadline ? `<div class="ptimer"><i id="ptbar"></i></div>` : ''}`;
  }
  function render() {
    const v = view; if (!v) return;
    const k = [v.scr, v.sid, JSON.stringify(v.answered ?? null), v.title, v.sub, v.msg, v.d, v.pick, v.grank, v.n, v.final].join('|');
    if (k === key && $('.pbody')) { const t = $('.ptop'); if (t) t.outerHTML = topbar().replace(/<div class="ptimer">.*$/, ''); return; }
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
      case 'lobby': return `<div class="pwait"><div class="bigav bob">${esc(v.me.av)}</div><h2>You’re in, ${esc(v.me.name)}!</h2><p class="muted">${v.pick ? `Up next: <b>${esc(v.pick)}</b>` : 'Waiting for the host to pick a game. Look at the TV.'}</p></div>`;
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
        return `<div class="pq"><p class="pprompt">${esc(v.prompt)}</p></div><form class="pform" id="pf"><textarea id="pin" maxlength="${v.max || 40}" rows="2" placeholder="${esc(v.hint || 'Type here')}" autocapitalize="sentences"></textarea><div class="cc"><span id="ccn">0</span>/${v.max || 40}</div><button class="big go">Submit</button><p class="perr" id="perr"></p></form>`;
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
      case 'judge':
        return `<div class="pjudge"><p class="pprompt">Judging <b>${esc(v.singer)}</b></p><button class="cheer" id="cheer">CHEER</button>
          <div class="rxrow">${['👏', '🔥', '😂', '❤️', '🎄', '😱'].map(e => `<button class="rxb" data-e="${e}">${e}</button>`).join('')}</div>
          <label class="slab">Your score <b id="jv">${me.j || 7}</b>/10</label><input type="range" id="jr" min="1" max="10" step="1" value="${me.j || 7}"><p class="muted small">Your score counts when the host ends the song. You can change it any time.</p></div>`;
    }
    return `<div class="pwait"><h2>Eyes on the TV</h2></div>`;
  }
  function feedback(msg) {
    const e = $('#perr');
    if (e) { e.textContent = msg; e.classList.remove('shake'); void e.offsetWidth; e.classList.add('shake'); }
    if (view && view.scr === 'guess') { const i = $('#pin'); if (i) { const t = $('#gtried'); if (t && i.value) t.insertAdjacentHTML('afterbegin', `<span>${esc(i.value)}</span>`); i.value = ''; i.focus(); } }
    buzz([40, 40, 40]);
  }
  function bind(v) {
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
        else if (v.scr === 'texts') { const t = $$('.tin').map(x => x.value.trim()); if (t.some(x => !x)) return feedback('Fill in all three'); act({ texts: t }); }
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
