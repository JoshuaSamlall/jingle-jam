/* Big Hustle — the phone controller: Play · Wallet · Empire · Bacchanal · News */
'use strict';
const Phone = (() => {
  const { BOARD, DISTRICTS, LEVELS, LEVEL_IC, TOKENS, VEHICLES, MISSIONS, BUDGET, REACTIONS, QUICK_MSGS } = BHC;
  const { tokenSvg } = BHA;
  const money = BHE.money;
  const KEY = 'bh-player' + (PARAMS.get('slot') || '');
  let me = store.get(KEY) || {}, room = '', net = null, view = null, parts = { feed: [], ledger: [], inbox: [] }, raw = { v: '', feed: '', ledger: '', inbox: '' };
  let tab = 'play', offset = 0, status = 'connecting', joined = false, taken = [], pending = {}, wake = null;
  let hideAuction = '', seenTk = 0, shownTk = [], newsSeen = new Set(), newsHold = 0, filter = 'all', sheet = null, lastTurn = false;
  const app = () => $('#app');
  const tokName = id => (TOKENS.find(t => t.id === id) || {}).name || id;
  const hostNow = () => Date.now() + offset;
  const left = dl => Math.max(0, dl - hostNow());
  const buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch {} };
  const nameOf = pid => { const p = view && view.pub.players.find(x => x.pid === pid); return p ? p.name : 'Someone'; };
  const pl = pid => view && view.pub.players.find(x => x.pid === pid);
  async function keepAwake() { try { if ('wakeLock' in navigator && !wake && !document.hidden) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => wake = null); } } catch {} }
  document.addEventListener('visibilitychange', () => { if (document.hidden || !joined) return; keepAwake(); if (net && net.wake) net.wake(); setTimeout(hello, 300); });

  function start() {
    document.documentElement.classList.add('phonemode');
    room = (PARAMS.get('room') || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
    if (room && me.room === room && me.pid && me.name && me.tok) { seenTk = store.get(KEY + '-tk-' + room) || 0; connect(true); return; }
    joinScreen();
    if (room) { net = playerNet('bh-' + room, { onMsg, onStatus }); }
  }

  /* ---------- join ---------- */
  function joinScreen(err) {
    const sel = me.tok && !taken.includes(me.tok) ? me.tok : '';
    app().innerHTML = `<div class="pjoin">
      <div class="logo sm"><span class="l1">BIG HUSTLE</span><span class="l2">Christmas Bacchanal</span></div>
      <form id="jf" autocomplete="off">
        ${room ? `<p class="roomtag">Room <b>${esc(room)}</b> <span class="jnet" id="jnet">${status === 'open' ? '● connected' : '○ connecting…'}</span></p>` : `<label for="rc">Room code (on the TV)</label><input id="rc" maxlength="4" placeholder="ABCD" autocapitalize="characters" required>`}
        <label for="nm">Your name</label><input id="nm" maxlength="14" placeholder="Name" value="${esc(me.name || '')}" required>
        <label>Pick your item <small>(it's you for the whole game, and it has a secret)</small></label>
        <div class="itemgrid">${TOKENS.map(t => `<button type="button" class="item ${t.id === sel ? 'on' : ''} ${taken.includes(t.id) ? 'taken' : ''}" data-tok="${t.id}" ${taken.includes(t.id) ? 'disabled' : ''}>${tokenSvg(t.id)}<b>${esc(t.name)}</b><small>${taken.includes(t.id) ? 'Taken' : esc(t.vibe)}</small></button>`).join('')}</div>
        <p class="err" id="jerr">${esc(err || '')}</p>
        <button class="btn gold big" type="submit">Join the hustle</button>
        <p class="fine">All money is fake. Satire, not facts. Adults-only humour.</p>
      </form></div>`;
    let chosen = sel;
    $$('.item').forEach(b => b.onclick = () => { chosen = b.dataset.tok; $$('.item').forEach(x => x.classList.toggle('on', x === b)); buzz(15); });
    $('#jf').onsubmit = e => {
      e.preventDefault();
      const name = $('#nm').value.replace(/\s+/g, ' ').trim(); if (!name) return;
      if (!chosen) { $('#jerr').textContent = 'Pick an item first. Tap one of the pictures.'; return; }
      if (!room) { const c = $('#rc').value.toUpperCase().replace(/[^A-Z]/g, ''); if (c.length !== 4) { $('#jerr').textContent = 'Room codes are 4 letters.'; return; } room = c; history.replaceState(null, '', '?room=' + c + KEEPQ); }
      me = { ...me, name, tok: chosen, pid: me.room === room && me.pid ? me.pid : rid(10), room };
      store.set(KEY, me); AU.init(); keepAwake(); connect(false);
    };
  }
  function connect(auto) {
    joined = true;
    app().innerHTML = `<div class="pwait">${tokenSvg(me.tok, 'bob')}<h2>Joining room ${esc(room)}…</h2><p class="muted" id="cstat">Connecting…</p><button class="btn" id="chg" style="display:none">Wrong room? Start over</button></div>`;
    $('#chg').onclick = () => { joined = false; store.set(KEY, { ...me, room: null }); location.href = location.pathname + (KEEPQ ? '?' + KEEPQ.slice(1) : ''); };
    setTimeout(() => { const b = $('#chg'); if (b && !view) b.style.display = ''; }, 9000);
    if (!net) net = playerNet('bh-' + room, { onMsg, onStatus });
    hello();
    if (auto) document.addEventListener('click', () => AU.init(), { once: true });
  }
  function onStatus(s, inf) {
    status = s;
    if (s === 'ready' || s === 'open') { if (joined) hello(); else if (net) net.send({ t: 'peek' }); }
    const msg = { ready: `Online. Looking for room ${room}…`, open: 'Connected to the TV', nohost: `Can't reach room ${room}. Is the TV page still open? Retrying…`, lost: 'Connection dropped. Reconnecting…', offline: 'No internet. Check Wi-Fi or data.' }[s] || '';
    const el = $('#cstat'); if (el) el.textContent = msg;
    const j = $('#jnet'); if (j) j.textContent = s === 'open' ? '● connected' : s === 'ready' ? '○ looking for TV…' : '○ connecting…';
    const d = $('.ndot'); if (d) d.className = 'ndot ' + (s === 'open' ? 'ok' : 'bad');
    if (view && (s === 'nohost' || s === 'lost')) netNote(msg);
    if (s === 'open') { const n = $('#netnote'); if (n) n.className = ''; }
  }
  function hello() { if (joined && net) net.send({ t: 'hello', pid: me.pid, name: me.name, tok: me.tok }); }
  setInterval(() => { if (joined && net) net.send({ t: 'ping' }); }, 5000);
  setInterval(() => { if (!joined && room && net && status !== 'connecting') net.send({ t: 'peek' }); }, 6000);

  function onMsg(m) {
    if (!m) return;
    if (m.t === 'peek') { const newTaken = (m.taken || []).filter(([p]) => p !== me.pid).map(([, t]) => t); if (!joined && newTaken.join() !== taken.join()) { taken = newTaken; const nmv = $('#nm') && $('#nm').value; joinScreen(); if (nmv) $('#nm').value = nmv; } return; }
    if (m.t === 'who') return hello();
    if (m.t === 'joinerr') { joined = false; taken = []; net.send({ t: 'peek' }); joinScreen(m.msg); return; }
    if (m.t === 'kicked') { joined = false; view = null; store.set(KEY, { ...me, room: null }); app().innerHTML = `<div class="pwait"><h2>You were removed from the game</h2><p><a href="?room=${esc(room)}${KEEPQ}">Rejoin</a></p></div>`; return; }
    if (m.t === 'pong') { if (m.now) offset = m.now - Date.now(); if (m.h && m.h !== strHash(raw.v + raw.feed + raw.ledger + raw.inbox)) net.send({ t: 'sync' }); return; }
    if (m.t === 'ack') return onAck(m);
    if (m.t === 'part') { raw[m.k] = JSON.stringify(m.v); parts[m.k] = m.v; if (view) partChanged(m.k); return; }
    if (m.t === 'view') {
      raw.v = JSON.stringify(m.v); offset = m.now - Date.now();
      const first = !view; view = m.v;
      if (first) { shell(); }
      update();
    }
  }

  /* ---------- actions with acknowledgements: nothing fails silently ---------- */
  function act(d, btn, label) {
    if (!net) return;
    const aid = rid(8);
    const ok = net.send({ t: 'act', aid, d });
    buzz(20); AU.init();
    if (btn) { btn.classList.add('busy'); btn.disabled = true; }
    pending[aid] = { btn, label, t: Date.now() };
    if (!ok) netNote('Not connected right now. Reconnecting… try again in a moment.');
    setTimeout(() => {
      const p = pending[aid]; if (!p) return;
      netNote('The TV hasn\'t answered. Check the TV page is open. Your tap is safe to repeat.');
      if (p.btn) { p.btn.classList.remove('busy'); p.btn.disabled = false; }
      // resend the same action id: the TV ignores duplicates, so this can never double-charge
      net.send({ t: 'act', aid, d });
      setTimeout(() => { delete pending[aid]; }, 8000);
    }, 4500);
  }
  function onAck(m) {
    const p = pending[m.aid]; delete pending[m.aid];
    if (p && p.btn) { p.btn.classList.remove('busy'); p.btn.disabled = false; }
    if (m.err) { toast(m.err, 'bad'); AU.sfx('bad'); buzz([40, 40, 40]); }
    else if (m.msg && !m.quiet) { toast(m.msg, 'good'); }
    if (m.ok && sheet && sheet.closeOnOk) closeSheet();
  }
  function netNote(msg) { let n = $('#netnote'); if (!n) { n = document.createElement('div'); n.id = 'netnote'; document.body.append(n); } n.textContent = msg; n.className = 'show'; clearTimeout(n._t); n._t = setTimeout(() => n.className = '', 6000); }
  function toast(msg, cls = '') { const t = $('#ptoast'); if (!t) return; const d = document.createElement('div'); d.className = 'pt ' + cls; d.textContent = msg; t.append(d); setTimeout(() => d.classList.add('out'), 3200); setTimeout(() => d.remove(), 3700); }

  /* ---------- shell ---------- */
  function shell() {
    app().innerHTML = `<div class="ph">
      <header class="phead" id="phead"></header>
      <section class="hero" id="hero"></section>
      <main class="pmain" id="pmain"></main>
      <nav class="pnav" id="pnav">${[['play', '🎲', 'Play'], ['wallet', '💳', 'Wallet'], ['empire', '🏛️', 'Empire'], ['bacchanal', '💬', 'Bacchanal'], ['news', '📰', 'News']].map(([k, ic, l]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}"><span class="nic">${ic}</span><span class="nl">${l}</span><i class="badge" id="b-${k}"></i></button>`).join('')}</nav>
      <div id="ov"></div><div id="sheet"></div><div id="ptoast"></div></div>`;
    $$('#pnav button').forEach(b => b.onclick = () => { tab = b.dataset.tab; $$('#pnav button').forEach(x => x.classList.toggle('on', x === b)); if (tab === 'bacchanal') markRead(); if (tab === 'news') newsHold = 0; renderTab(true); buzz(10); });
    document.addEventListener('click', onClick);
    setInterval(timers, 250);
  }
  let tabKey = '';
  function update() {
    if (!$('#phead')) shell();
    renderHead(); renderHero(); renderTab(); renderOverlay(); badges();
    const myTurn = !!view.roll;
    if (myTurn && !lastTurn) { AU.sfx('reveal'); buzz([60, 60, 120]); if (tab !== 'play') { tab = 'play'; $$('#pnav button').forEach(x => x.classList.toggle('on', x.dataset.tab === 'play')); renderTab(true); } }
    lastTurn = myTurn;
  }
  function partChanged(k) {
    if (k === 'feed') { if (tab === 'news') renderNews(false); renderTab(); badges(); }
    if (k === 'ledger' && tab === 'wallet') renderTab(true);
    if (k === 'inbox') { if (tab === 'bacchanal') { renderTab(true); markRead(); } badges(); }
    if (k === 'ledger' && tab === 'play') renderTab();
  }
  function renderHead() {
    const v = view, m = v.me, pub = v.pub, tp = pl(pub.turn);
    const turnTxt = pub.phase === 'lobby' ? 'In the lobby' : pub.phase === 'over' ? 'Game over' : v.roll ? 'YOUR TURN' : v.dec ? 'DECIDE NOW' : tp ? `${tp.name}'s turn` : '…';
    $('#phead').innerHTML = `<div class="garland" aria-hidden="true"></div><span class="token" style="--c:${m.col}">${tokenSvg(m.tok)}</span><div class="hname"><b>${esc(m.name)}</b><small>${esc(m.status)} · ${esc(tokName(m.tok))}</small></div>
      <div class="hmeta"><span class="hround">${pub.phase === 'play' ? `${esc(pub.date).toUpperCase()} · ROUND ${pub.round}/${pub.maxR}` : 'BIG HUSTLE'}</span><span class="hturn ${v.roll || v.dec ? 'mine' : ''}"><span class="ndot ${status === 'open' ? 'ok' : 'bad'}" title="Connection"></span>${esc(turnTxt)}</span></div>`;
  }
  function renderHero() {
    const m = view.me, liab = m.debts + m.loan;
    $('#hero').className = 'hero ' + (tab === 'play' || tab === 'wallet' ? 'full' : 'mini');
    $('#hero').innerHTML = `<div class="hnw"><div><small>NET WORTH</small><b class="num">${money(m.nw)}</b></div><span class="private">🔒 Private</span></div>
      <div class="hacc"><span><small>CASH</small><b class="num">${money(m.cash)}</b></span><span><small>MMG</small><b class="num">${money(m.mmg)}</b></span><span><small>BANK</small><b class="num">${money(m.bank)}</b></span></div>
      ${liab ? `<div class="hliab">Owes <b class="num">${money(liab)}</b>${m.loan ? ` (loan ${money(m.loan)})` : ''}</div>` : ''}`;
  }
  function badges() {
    const unread = parts.inbox.filter(x => !x.read).length + (view ? view.trades.filter(t => !t.mine).length : 0);
    const nb = $('#b-bacchanal'); if (nb) { nb.textContent = unread || ''; nb.className = 'badge ' + (unread ? 'on' : ''); }
    const fresh = parts.feed.filter(f => !newsSeen.has(f.fid)).length;
    const nn = $('#b-news'); if (nn) { nn.textContent = fresh > 9 ? '9+' : fresh || ''; nn.className = 'badge ' + (fresh ? 'on' : ''); }
    const pb = $('#b-play'); if (pb) { const mine = view && (view.roll || view.dec); pb.textContent = mine ? '!' : ''; pb.className = 'badge ' + (mine ? 'on red' : ''); }
  }
  function markRead() { if (parts.inbox.some(x => !x.read)) act({ a: 'read' }); }

  /* ---------- tabs ---------- */
  function renderTab(force) {
    const el = $('#pmain'); if (!el || !view) return;
    $('#hero').className = 'hero ' + (tab === 'play' || tab === 'wallet' ? 'full' : 'mini');
    if (tab === 'news') { if (force || !el.querySelector('.news')) renderNews(true); return; }
    const html = { play: playTab, wallet: walletTab, empire: empireTab, bacchanal: bacchTab }[tab]();
    if (!force && html === tabKey) return;
    tabKey = html; const st = el.scrollTop; el.innerHTML = html; if (!force) el.scrollTop = st; else el.scrollTop = 0;
  }
  function playTab() {
    const v = view, m = v.me, pub = v.pub, b = BOARD[m.pos], pr = pub.props[b.id], owner = pr && pl(pr.owner);
    if (pub.phase === 'lobby') return `<div class="card center"><div class="bigtok">${tokenSvg(m.tok, 'bob')}</div><h2>You're in, ${esc(m.name)}!</h2><p class="muted">Waiting for the host to start. ${pub.players.length} player${pub.players.length === 1 ? '' : 's'} so far.</p><div class="lobbyps">${pub.players.map(p => `<span style="--c:${p.col}">${tokenSvg(p.tok)}${esc(p.name)}</span>`).join('')}</div><p class="muted small">Tip: your item has a secret power. Nobody knows when it happens.</p></div>`;
    if (pub.phase === 'over' && v.final) return finalTab();
    const d = b.d && DISTRICTS[b.d];
    const desc = b.type === 'prop' ? `${d ? esc(d.name) + ' · ' : ''}${owner ? `Owned by ${esc(owner.name)} · ${LEVELS[pr.lvl]}` : `For sale · ${money(b.price)}`}` : esc(b.sub || '');
    const loc = `<div class="loc ${b.type === 'prop' ? 'house' : 'spot'}" style="--dc:${d ? d.col : '#d4ba63'}">${b.type === 'prop' ? '' : `<span class="locic" aria-hidden="true">${b.ic}</span>`}<div class="locbody"><div class="kicker">${m.jail ? '🚔 In Brickdam Lockup' : `${esc(pub.date)} · You're at`}</div><h2>${esc(b.name)}</h2><div class="desc">${desc}</div></div><span class="locveh">${m.veh ? `${m.veh.ic} ${esc(m.veh.name)}` : '🚶 On foot'}</span></div>`;
    let main;
    if (v.roll) main = `<button class="btn roll" data-roll>🎲 ROLL DICE</button><div class="tbar"><i id="rollbar"></i></div>`;
    else if (v.dec) main = `<button class="next" data-reopen><span class="numicon">${v.dec.kind === 'buy' ? '🏷️' : v.dec.ic || '🤔'}</span><div><strong>${v.dec.kind === 'buy' ? 'Property decision waiting' : 'Your decision is waiting'}</strong><small>${esc(v.dec.title)}</small></div><span class="go">›</span></button>`;
    else if (v.group) main = `<button class="next" data-reopen><span class="numicon">${v.group.kind === 'auction' ? '🔨' : v.group.kind === 'vote' ? '🏛️' : '🎤'}</span><div><strong>${v.group.kind === 'auction' ? 'Auction live' : v.group.kind === 'vote' ? 'Budget vote' : 'Seawall challenge'}</strong><small>${v.group.kind === 'auction' ? 'Tap to see the bids' : 'Tap to vote'}</small></div><span class="go">›</span></button>`;
    else { const tp = pl(pub.turn); main = `<div class="waiting">${tp ? `<span class="wtok" style="--c:${tp.col}">${tokenSvg(tp.tok)}</span><span>Waiting on <b style="color:${tp.col}">${esc(tp.name)}</b>${pub.stage === 'decide' ? ' to decide' : pub.stage === 'moving' ? ' (moving)' : pub.stage === 'roll' ? ' to roll' : ''}</span>` : '<span>Next turn coming…</span>'}</div>`; }
    const myDeals = v.trades.filter(t => !t.mine).length;
    const latest = parts.feed.slice(-2).reverse();
    return `${loc}${main}
      ${myDeals ? `<button class="short" data-go="bacchanal">🤝 ${myDeals} deal${myDeals > 1 ? 's' : ''} waiting for you ▸</button>` : ''}
      ${m.side ? `<button class="short gold" data-reopen>🎁 Pick who to share with ▸</button>` : ''}
      <div class="card"><div class="ch">What just happened</div><ul class="lastlog">${v.last.slice().reverse().map(l => `<li>${esc(l)}</li>`).join('')}</ul></div>
      ${latest.length ? `<button class="news-preview" data-go="news"><span class="newsmark">592</span><div><div class="kicker">Bacchanal News · <span class="live">LIVE</span></div>${latest.map(f => `<div class="headline">${f.ic} ${esc(f.h)}</div>`).join('')}</div></button>` : ''}`;
  }
  function walletTab() {
    const m = view.me;
    const led = parts.ledger.slice().reverse().slice(0, 30);
    const L = Math.max(1, m.cash + m.mmg + m.bank), pc = k => (Math.max(0, m[k]) / L * 100).toFixed(1);
    const assets = Math.max(0, m.nw - m.liquid - (m.recv || 0) + m.debts + m.loan);
    const k = n => money(n).replace(/,000$/, 'k');
    return `<div class="section-label"><h2>Wallet</h2><small>GAME MONEY ONLY</small></div>
      <section class="wallet-summary"><div class="sumhead"><h2>Available to spend</h2><span class="label">LIQUID</span></div><div class="liquid num">${money(m.liquid)}</div>
        <div class="composition" aria-hidden="true"><span style="width:${pc('cash')}%"></span><span style="width:${pc('mmg')}%"></span><span style="width:${pc('bank')}%"></span></div>
        <div class="splits"><div class="split"><small>💵 Cash</small><b>${k(m.cash)}</b></div><div class="split"><small>📱 MMG</small><b>${k(m.mmg)}</b></div><div class="split"><small>🏦 Bank</small><b>${k(m.bank)}</b></div></div></section>
      <div class="wallet-actions"><button class="btn" data-sheet="move"><span class="action-icon">↔</span>Move money</button><button class="btn gold" data-sheet="send"><span class="action-icon">↗</span>Send MMG</button><button class="btn" data-sheet="loan"><span class="action-icon">🏦</span>Loans</button></div>
      ${m.debts ? `<button class="btn red wide" data-paydebt>Pay debts · ${money(m.debts)}</button>` : ''}
      <section class="breakdown"><div><small>Property &amp; vehicle</small><b class="num">${money(assets)}</b></div><div class="debt"><small>Debts &amp; loans</small><b class="num">${money(m.debts + m.loan)}</b></div>${m.recv ? `<div class="recv"><small>Owed to you</small><b class="num">${money(m.recv)}</b></div><div><small>Net worth</small><b class="num">${money(m.nw)}</b></div>` : ''}<p>Net worth = money + property + vehicle + money owed to you − debts. Property is not cash: borrow against it on Loans.</p></section>
      <div class="section-label"><h2>Transactions</h2><small>LATEST FIRST</small></div>
      ${led.length ? `<ul class="ledger">${led.map(l => `<li class="${l.amt > 0 ? 'in' : 'out'}"><span class="txic" aria-hidden="true">${l.amt > 0 ? '↙' : '↗'}</span><span class="lw"><strong>${esc(l.what)}</strong><small>${esc(l.acct.toUpperCase())}${l.cp ? ' · ' + esc(l.cp) : ''}</small></span><b class="num">${l.amt > 0 ? '+' : '−'}${money(Math.abs(l.amt))}</b></li>`).join('')}</ul>` : '<p class="muted">No transactions yet.</p>'}
      <p class="footnote">All money in Big Hustle is fake. Not legal tender, not even in Stabroek.</p>`;
  }
  function empireTab() {
    const m = view.me, v = view;
    const tok = TOKENS.find(t => t.id === m.tok);
    const item = `<div class="card itemcard">${tokenSvg(m.tok)}<div><small>YOUR ITEM</small><b>${esc(tok.name)}</b>${m.power ? `<p class="pwr">⚡ ${esc(m.power.n)}: ${esc(m.power.fx)}</p>` : `<p class="muted">${esc(tok.vibe)}. Something about this item… nobody knows when.</p>`}</div></div>`;
    const mis = m.mission ? `<div class="card mission ${m.mission.done ? 'done' : ''}"><div class="ch">🕵️ Secret mission ${m.mission.done ? '· DONE ✓' : ''}</div><b>${esc(m.mission.t)}</b><small>Reward ${money(m.mission.r)} · only you can see this</small></div>` : '';
    const props = m.props.length ? m.props.map(p => { const b = BOARD.find(x => x.id === p.id), d = DISTRICTS[b.d]; return `<div class="prop" style="--dc:${d.col}"><div class="pic">${LEVEL_IC[p.lvl]}</div><div class="pinfo"><b>${esc(b.name)}</b><small>${esc(d.name)} · ${LEVELS[p.lvl]}</small><small>Rent ${money(p.rent)} · Value ${money(p.value)}</small></div><div class="pbtns">${p.lvl < 5 ? `<button class="btn sm gold" data-up="${p.id}">Upgrade ${money(p.up)}</button>` : '<span class="max">MAX</span>'}<button class="btn sm" data-sell="${p.id}" data-val="${p.sell}">Sell ${money(p.sell)}</button></div></div>`; }).join('') : '<p class="muted">No property yet. Land on one and buy it, or win an auction.</p>';
    const veh = m.veh ? `<div class="veh"><div class="vic">${m.veh.ic}</div><div class="pinfo"><b>${esc(m.veh.name)}</b><small>Value ${money(m.veh.value)} · +${money(m.veh.hustle)} side-hustle each PAYDAY · fuel G$3,000</small>
        <div class="docs"><span class="${m.veh.ins ? 'ok' : 'no'}">${m.veh.ins ? '✓' : '✗'} Insurance</span><span class="${m.veh.fit ? 'ok' : 'no'}">${m.veh.fit ? '✓' : '✗'} Fitness</span><span class="${m.veh.tint ? 'no' : 'ok'}">${m.veh.tint ? '✗ Dark tint' : '✓ No tint'}</span></div></div></div>
        <div class="acts">${!m.veh.ins ? `<button class="btn sm" data-garage="ins">Insurance ${money(m.veh.insCost)}</button>` : ''}${!m.veh.fit ? '<button class="btn sm" data-garage="fit">Fitness G$8,000</button>' : ''}${m.veh.tint ? '<button class="btn sm" data-garage="tint">Remove tint G$5,000</button>' : ''}<button class="btn sm" data-garage="sell">Sell ${money(m.veh.value)}</button></div>` : '<p class="muted">On foot. Buy a ride at the Robb St Car Lot. Police only stop vehicles.</p>';
    return `${item}${mis}<div class="card"><div class="ch">🏠 Property (${m.props.length})</div>${props}<p class="muted small">Own a whole district and its rent doubles. Upgrades: ${LEVELS.join(' → ')}.</p></div><div class="card"><div class="ch">🚗 Garage</div>${veh}</div>`;
  }
  function bacchTab() {
    const v = view, others = v.pub.players.filter(p => p.pid !== v.me.pid);
    const deals = v.trades.map(t => `<div class="deal ${t.mine ? 'mine' : ''}"><b>${t.mine ? 'You offered' : '🤝 Deal for you'}</b><p>${esc(t.text)}</p><div class="acts">${t.mine ? `<button class="btn sm" data-tresp="${t.id}" data-yes="0">Cancel</button>` : `<button class="btn sm gold" data-tresp="${t.id}" data-yes="1">Accept</button><button class="btn sm red" data-tresp="${t.id}" data-yes="0">Reject</button>`}</div></div>`).join('');
    const inbox = parts.inbox.slice().reverse().map(x => { const p = pl(x.from); return `<li class="${x.read ? '' : 'unread'}">${p ? `<span class="iav" style="--c:${p.col}">${tokenSvg(p.tok)}</span>` : ''}<div><b>${esc(nameOf(x.from))}</b> ${esc(x.text)}${x.story ? `<div class="shared"><span>${x.story.ic}</span><b>${esc(x.story.h)}</b><small>${esc(x.story.p)}</small></div>` : ''}</div></li>`; }).join('');
    return `<div class="acts"><button class="btn gold" data-sheet="deal">🤝 Make a deal</button><button class="btn" data-sheet="send">📲 Send MMG</button></div>
      ${deals ? `<div class="card"><div class="ch">Open deals</div>${deals}</div>` : ''}
      <div class="card"><div class="ch">Quick message</div><div class="quick">${others.map(p => `<button class="qp" data-sheet="msg" data-to="${p.pid}" style="--c:${p.col}">${tokenSvg(p.tok)}<span>${esc(p.name)}</span><i class="${p.on ? 'on' : ''}"></i></button>`).join('')}</div></div>
      <div class="card"><div class="ch">Inbox</div>${inbox ? `<ul class="inbox">${inbox}</ul>` : '<p class="muted">Nothing yet. Make a deal, send a message, share a story.</p>'}</div>`;
  }
  function finalTab() {
    const f = view.final, r = f.row;
    return `<div class="card center final"><div class="frk">#${f.rank}<small> of ${f.of}</small></div><h2>${f.rank === 1 ? '👑 DE OIL DADDY!' : 'Old Year\'s Night'}</h2>
      <div class="sums"><div><small>Net worth</small><b class="num">${money(r.nw)}</b></div><div><small>Money</small><b class="num">${money(r.liquid)}</b></div><div><small>Properties</small><b>${r.props}</b></div><div class="neg"><small>Debt</small><b class="num">${money(r.debt)}</b></div></div>
      ${f.awards.map(a => `<div class="award">🏆 ${esc(a.t)}<small>${esc(a.why)}</small></div>`).join('')}
      ${f.power ? `<div class="itemcard">${tokenSvg(view.me.tok)}<div><small>YOUR ITEM'S SECRET</small><b>${esc(f.power.name)}</b><p class="muted">${esc(f.power.line)}${f.power.fired ? '' : ' (it never got its moment)'}</p></div></div>` : ''}
      <p class="headline">"${esc(view.me.name.toUpperCase())} ${f.rank === 1 ? 'CLAIMS HUMBLE BEGINNINGS AFTER BUYING HALF THE MAP' : r.debt > 0 ? 'SAYS JANUARY WILL BE "A RESET"' : 'SURVIVES CHRISTMAS WITH MOST OF HIS SANITY'}"</p></div>`;
  }

  /* ---------- news ---------- */
  const CATS = [['all', 'All'], ['politics', 'Politics'], ['street', 'Street'], ['money', 'Money'], ['xmas', 'Christmas'], ['friends', 'Friends']];
  function renderNews(full) {
    const el = $('#pmain'); if (!el) return;
    const items = parts.feed.filter(f => filter === 'all' || f.c === filter).slice().reverse();
    if (full || !el.querySelector('.news')) {
      el.innerHTML = `<div class="news"><div class="nhead"><b>592 BACCHANAL NEWS</b><span class="live">● LIVE</span><span class="sat">SATIRE / IN-GAME</span></div>
        <div class="nfilt">${CATS.map(([k, l]) => `<button data-filt="${k}" class="${filter === k ? 'on' : ''}">${l}</button>`).join('')}</div>
        <button class="newpill" id="newpill" data-newpill></button><div class="nlist" id="nlist">${items.map(storyHTML).join('')}</div></div>`;
      el.scrollTop = 0; items.forEach(f => newsSeen.add(f.fid)); badges(); return;
    }
    // incremental: add new stories at the top without moving what the reader is looking at
    const list = $('#nlist'), have = new Set($$('.story', list).map(s => +s.dataset.fid));
    const fresh = items.filter(f => !have.has(f.fid));
    $$('.story', list).forEach(s => { const f = parts.feed.find(x => x.fid === +s.dataset.fid); if (f) { const rx = s.querySelector('.rx'); if (rx) rx.outerHTML = rxHTML(f); } else s.remove(); });
    if (!fresh.length) return;
    if (el.scrollTop > 60) {
      newsHold += fresh.length; const p = $('#newpill'); p.textContent = `▲ ${newsHold} new stor${newsHold > 1 ? 'ies' : 'y'}`; p.classList.add('show');
      const h0 = list.scrollHeight; list.insertAdjacentHTML('afterbegin', fresh.map(storyHTML).join('')); el.scrollTop += list.scrollHeight - h0;
    } else { list.insertAdjacentHTML('afterbegin', fresh.map(storyHTML).join('')); fresh.forEach(f => newsSeen.add(f.fid)); }
    badges();
  }
  function storyHTML(f) {
    const ago = Math.max(0, Math.round((hostNow() - f.at) / 60000));
    return `<article class="story c-${f.c} ${f.ev ? 'ev' : ''}" data-fid="${f.fid}"><div class="sth">${f.ic}</div><div class="stb"><small>${esc(f.src)} · ${ago ? ago + ' min ago' : 'just now'}${f.ev ? ' · <b>FRIENDS</b>' : ''}</small><h3>${esc(f.h)}</h3><p>${esc(f.p)}</p>${rxHTML(f)}</div></article>`;
  }
  function rxHTML(f) { return `<div class="rx">${REACTIONS.map(r => `<button data-rx="${r.id}" data-sid="${esc(f.id)}" class="${f.my === r.id ? 'on' : ''}" title="${r.l}">${r.ic}<b>${(f.rx && f.rx[r.id]) || ''}</b></button>`).join('')}<button data-shr="${f.fid}" title="Share with a player">↗ Share</button><button data-tvs="${f.fid}" title="Send to the TV">📺</button></div>`; }

  /* ---------- overlays: decisions, auctions, votes, takeovers ---------- */
  let ovKey = '';
  function renderOverlay() {
    const v = view, el = $('#ov'); if (!el) return;
    let k = '', html = '';
    if (v.dec) { k = 'd' + v.dec.id; html = decHTML(v.dec); }
    else if (v.group && !(v.group.kind === 'auction' && hideAuction === v.group.prop + v.group.dl0)) { const g = v.group; k = 'g' + g.kind + g.stage + g.bid + g.leader + g.mine + g.n; html = groupHTML(g); }
    else if (v.me.side) { k = 's' + v.me.side.dl; html = sideHTML(v.me.side); }
    else {
      const next = v.tk.find(t => t.id > seenTk && ['power', 'jail', 'mission', 'trade', 'note', 'asset'].includes(t.kind) || (t.id > seenTk && t.kind === 'charge' && Math.abs(t.amt) >= 10000));
      // small money events become toasts
      for (const t of v.tk) if (t.id > seenTk && !shownTk.includes(t.id) && (t.kind === 'money' || (t.kind === 'charge' && Math.abs(t.amt) < 10000))) { shownTk.push(t.id); toast(`${t.amt > 0 ? '+' : '−'}${money(Math.abs(t.amt))} · ${t.title}`, t.amt > 0 ? 'good' : 'bad'); AU.sfx(t.amt > 0 ? 'ding' : 'bad'); if (t.amt > 0) buzz(30); }
      if (next) { k = 't' + next.id; html = tkHTML(next); }
      else { const last = v.tk.length ? v.tk[v.tk.length - 1].id : 0; if (last > seenTk && !v.tk.some(t => t.id > seenTk && !shownTk.includes(t.id))) { seenTk = last; store.set(KEY + '-tk-' + room, seenTk); } }
    }
    if (k === ovKey) return; ovKey = k;
    el.className = html ? 'show' : ''; el.innerHTML = html;
    clearTimeout(renderOverlay.t);
    if (html && k[0] === 't') { const id = +k.slice(1), t = v.tk.find(x => x.id === id); if (t && t.kind !== 'power' && t.kind !== 'trade') renderOverlay.t = setTimeout(() => { if (ovKey === k) { seenTk = Math.max(seenTk, id); shownTk.push(id); store.set(KEY + '-tk-' + room, seenTk); ovKey = null; renderOverlay(); } }, 7000); }
    if (html && k[0] === 'd') { AU.sfx(v.dec.kind === 'police' ? 'buzz' : v.dec.kind === 'call' ? 'reveal' : 'pop'); buzz(v.dec.kind === 'call' ? [200, 100, 200, 100, 200] : v.dec.kind === 'police' ? [100, 50, 100, 50, 100] : 40); }
    if (html && k[0] === 't') { const t = v.tk.find(x => 't' + x.id === k); if (t && t.kind === 'power') { AU.sfx('fanfare'); buzz([80, 40, 80, 40, 200]); } else if (t && t.kind === 'charge') { AU.sfx('buzz'); buzz(150); } else AU.sfx('good'); }
  }
  function decHTML(d) {
    const cls = { police: 'police', call: 'call', jail: 'jail', buy: 'buy', upgrade: 'buy', gra: 'gra' }[d.kind] || '';
    const ghost = id => ['pass', 'skip', 'wait'].includes(id);
    const btn = o => o.dis
      ? `<button class="btn dis locked" disabled data-dec="${o.id}" data-did="${d.id}"><span class="lock" aria-hidden="true">🔒</span><span>${esc(o.l)}${o.sub ? `<small>${esc(o.sub)}</small>` : ''}</span></button>`
      : `<button class="btn ${ghost(o.id) ? 'ghost' : 'gold'} ${o.id === 'loan' ? 'borrow' : ''}" data-dec="${o.id}" data-did="${d.id}"><span>${esc(o.l)}${o.sub ? `<small>${esc(o.sub)}</small>` : ''}</span>${ghost(o.id) ? '' : '<span class="chev" aria-hidden="true">›</span>'}</button>`;
    let head;
    const b = d.prop && BOARD.find(x => x.id === d.prop), m = view.me;
    if ((d.kind === 'buy' || d.kind === 'upgrade') && b) {
      const dist = b.d && DISTRICTS[b.d], pr = view.pub.props[b.id];
      const cost = d.kind === 'buy' ? b.price : (d.cost || 0);
      const short = Math.max(0, cost - m.liquid);
      head = `<div class="sale-art" style="--dc:${dist ? dist.col : '#7bc950'}"><div><span class="sale-title">${d.kind === 'buy' ? 'Property for sale' : `Upgrade · ${LEVELS[pr ? pr.lvl : 0]} → ${LEVELS[Math.min(5, (pr ? pr.lvl : 0) + 1)]}`}</span><h1>${esc(b.name)}</h1><span class="district">${dist ? esc(dist.name) : ''}</span></div></div>
        <div class="sale-cost"><div><span class="small">${d.kind === 'buy' ? 'Asking price' : 'Upgrade cost'}</span><strong class="num">${money(cost)}</strong></div><div class="available"><span class="small">Available funds</span><b class="num">${money(m.liquid)}</b>${short ? `<span class="shortfall">Short ${money(short)}</span>` : '<span class="enough">Enough ✓</span>'}</div></div>`;
    } else if (d.kind === 'call') head = `<div class="caller"><div class="cav">${d.ic || '📞'}</div><small>INCOMING CALL</small><b>${esc(d.who || 'Unknown')}</b></div><h2>${esc(d.title)}</h2><p>${esc(d.text || '')}</p>`;
    else head = `<div class="dhead"><span class="dic">${d.ic || (d.kind === 'jail' ? '🚔' : '🤔')}</span><h2>${esc(d.title)}</h2></div><p>${esc(d.text || '')}</p>`;
    const defL = (d.opts.find(o => o.id === d.def && !o.dis) || d.opts.filter(o => !o.dis).slice(-1)[0] || {}).l || 'safe default';
    return `<section class="dec ${cls}" role="dialog" aria-modal="true"><div class="drag" aria-hidden="true"></div>${head}<div class="dopts">${d.opts.map(btn).join('')}</div><div class="deadline"><div class="tbar"><i class="dbar" data-dl="${d.dl}" data-tot="${d.ms || 20000}"></i></div><b class="dleft" data-dl="${d.dl}"></b></div><p class="fallback">Time runs out → ${esc(defL)}</p></section>`;
  }
  function groupHTML(g) {
    const m = view.me;
    if (g.kind === 'auction') {
      const b = BOARD.find(x => x.id === g.prop), L = pl(g.leader), need = g.bid ? g.bid + 5000 : g.min;
      const steps = g.bid ? [5000, 25000, 100000].map(s => g.bid + s) : [g.min, g.min + 25000, g.min + 100000];
      return `<div class="dec auction"><div class="drag"></div><div class="dic">🔨</div><small>AUCTION</small><h2>${esc(b.name)}</h2><p>List price ${money(b.price)}</p><div class="abid">${g.bid ? money(g.bid) : 'No bids yet'}</div><p>${L ? (g.leader === m.pid ? '<b class="good">You\'re winning!</b>' : `Leading: <b style="color:${L.col}">${esc(L.name)}</b>`) : `Opening bid ${money(g.min)}`}</p>
        ${steps.some(a => a <= m.liquid) ? `<div class="dopts three">${steps.filter(a => a <= m.liquid).map(a => `<button class="btn gold" data-bid="${a}">${money(a)}</button>`).join('')}</div><p class="muted small">You have ${money(m.liquid)} in cash, MMG and bank.</p>` : `<p class="cant">You have ${money(m.liquid)}, and the next bid is ${money(need)}. You can't bid on this one.</p>`}
        ${g.leader === m.pid ? '' : '<button class="btn" data-nobid>Not bidding, hide this</button>'}<div class="tbar"><i class="dbar" data-dl="${g.dl}" data-tot="12000"></i></div></div>`;
    }
    if (g.kind === 'vote') return `<div class="dec vote"><div class="drag"></div><div class="dic">🏛️</div><small>PARLIAMENT</small><h2>Budget vote</h2><p>Majority wins. A tie means nothing passes.</p><div class="dopts">${BUDGET.map(b => `<button class="btn ${g.mine === b.id ? 'gold' : ''}" data-vote="${b.id}">${esc(b.l)}<small>${esc(b.x)}</small></button>`).join('')}</div><p class="muted small">${g.n} voted${g.mine ? ' · you can change your vote' : ''}</p><div class="tbar"><i class="dbar" data-dl="${g.dl}"></i></div></div>`;
    const p = pl(g.pid);
    if (g.pid === m.pid) return `<div class="dec chal"><div class="drag"></div><div class="dic">🎤</div><small>SEAWALL CHALLENGE</small><h2>${g.stage === 'perform' ? 'You\'re on! Perform now:' : 'The room is voting…'}</h2><p class="chtext">${esc(g.ch)}</p>${g.stage === 'perform' ? '<button class="btn gold big" data-cdone>I\'m done ▸</button>' : '<p>Fingers crossed. 4 Grangers if they say yes.</p>'}<div class="tbar"><i class="dbar" data-dl="${g.dl}" data-tot="30000"></i></div></div>`;
    return `<div class="dec chal"><div class="drag"></div><div class="dic">🎤</div><small>SEAWALL CHALLENGE</small><h2>${esc(p ? p.name : '')} is performing</h2><p class="chtext">${esc(g.ch)}</p>${g.stage === 'vote' ? `<div class="dopts two"><button class="btn ${g.mine === 'yes' ? 'gold' : ''}" data-vote="yes">👍 YES</button><button class="btn ${g.mine === 'no' ? 'red' : ''}" data-vote="no">👎 NO</button></div>` : '<p>Watch them. You\'ll vote in a moment.</p>'}<div class="tbar"><i class="dbar" data-dl="${g.dl}" data-tot="${g.stage === 'vote' ? 15000 : 30000}"></i></div></div>`;
  }
  function sideHTML(s) {
    const others = view.pub.players.filter(p => p.pid !== view.me.pid);
    return `<div class="dec power"><div class="dic">🎁</div><small>${esc(s.title)}</small><h2>Share ${money(s.amt)} with…</h2><p>It's on the house (well, on your item).</p><div class="dopts">${others.map(p => `<button class="btn" data-side="${p.pid}" style="--c:${p.col}">${esc(p.name)}</button>`).join('')}</div><div class="tbar"><i class="dbar" data-dl="${s.dl}"></i></div></div>`;
  }
  function tkHTML(t) {
    if (t.kind === 'power') return `<div class="dec power reveal"><div class="rays"></div><div class="ptok">${tokenSvg(t.tok)}</div><small>WAIT NAH… YOUR ITEM GOT A LIL SOMETHING!</small><h2>${esc(t.title)}</h2><p>${esc(t.text)}</p><p class="fx">${esc(t.fx)}</p><button class="btn gold big" data-tkok="${t.id}">Bai! 🔥</button></div>`;
    if (t.kind === 'charge') return `<div class="dec charge"><div class="dic">💸</div><small>CHARGE</small><h2>${esc(t.title)}</h2><div class="abid neg">−${money(Math.abs(t.amt))}</div><p>${t.parts ? `Paid from ${esc(t.parts)}` : ''}${t.cp ? ` · to ${esc(t.cp)}` : ''}</p>${t.short ? `<p class="neg">Short by ${money(t.short)}: added to your debts.</p>` : ''}<button class="btn big" data-tkok="${t.id}">OK</button></div>`;
    const ic = { jail: '🚔', mission: '🕵️', trade: '🤝', note: '📣', asset: '🏠' }[t.kind] || '📣';
    return `<div class="dec ${t.kind}"><div class="dic">${ic}</div><h2>${esc(t.title)}</h2><p>${esc(t.text || '')}</p><button class="btn gold big" data-tkok="${t.id}">${t.kind === 'trade' ? 'See deal' : 'OK'}</button></div>`;
  }

  /* ---------- sheets (forms) ---------- */
  const AMTS = [5000, 10000, 25000, 50000, 100000];
  function openSheet(kind, data = {}) {
    const m = view.me, others = view.pub.players.filter(p => p.pid !== m.pid);
    const ppl = (sel) => `<div class="ppl">${others.map(p => `<button type="button" data-pick="${p.pid}" class="${sel === p.pid ? 'on' : ''}" style="--c:${p.col}">${tokenSvg(p.tok)}<span>${esc(p.name)}</span></button>`).join('')}</div>`;
    const amt = (id, max) => `<div class="amts">${AMTS.map(a => `<button type="button" data-amt="${a}" data-for="${id}" ${max != null && a > max ? 'disabled' : ''}>${money(a).replace(',000', 'k')}</button>`).join('')}</div><input id="${id}" class="amtin" inputmode="numeric" placeholder="Amount G$" autocomplete="off">`;
    let html = '';
    sheet = { kind, to: data.to || null, closeOnOk: true };
    if (kind === 'move') html = `<h3>Move money</h3><label>From</label><div class="seg" data-seg="from">${['cash', 'mmg', 'bank'].map(a => `<button type="button" data-v="${a}" class="${a === 'bank' ? 'on' : ''}">${a.toUpperCase()}<small>${money(m[a])}</small></button>`).join('')}</div><label>To</label><div class="seg" data-seg="to">${['cash', 'mmg', 'bank'].map(a => `<button type="button" data-v="${a}" class="${a === 'mmg' ? 'on' : ''}">${a.toUpperCase()}</button>`).join('')}</div><label>Amount</label>${amt('mv')}<p class="muted small">Bank → Cash has a G$500 ATM fee.</p><button class="btn gold big" data-submit="move">Move it</button>`;
    if (kind === 'send') html = `<h3>Send MMG</h3><p class="muted small">You have ${money(m.mmg)} on MMG.</p><label>To</label>${ppl(sheet.to)}<label>Amount</label>${amt('sd', m.mmg)}<label>Note</label><div class="seg wrap" data-seg="note">${['', 'Merry Christmas! 🎄', 'Fuh de deal', 'Pay me back Friday', 'Hush money 🤫'].map((n, i) => `<button type="button" data-v="${esc(n)}" class="${i === 0 ? 'on' : ''}">${n || 'No note'}</button>`).join('')}</div><button class="btn gold big" data-submit="send">Send on MMG</button>`;
    if (kind === 'loan') html = `<h3>Bank of Bacchanal loans</h3><p>Borrow up to <b>${money(m.loanMax)}</b> (half your property value). 10% fee. ${m.loan ? `You owe <b>${money(m.loan)}</b>.` : ''}</p><label>Amount</label>${amt('ln')}<div class="acts"><button class="btn gold" data-submit="borrow" ${m.loanMax < 10000 ? 'disabled' : ''}>Borrow</button><button class="btn" data-submit="repay" ${!m.loan ? 'disabled' : ''}>Repay from Bank</button></div>${m.loanMax < 10000 ? '<p class="muted small">Buy property first: loans are secured on it.</p>' : ''}`;
    if (kind === 'msg') { const p = pl(data.to); html = `<h3>Message ${esc(p ? p.name : '')}</h3><div class="qmsgs">${QUICK_MSGS.map(q => `<button class="btn" data-qmsg="${esc(q)}">${esc(q)}</button>`).join('')}</div><button class="btn" data-sheet="send" data-to="${esc(data.to)}">📲 Send them MMG</button><button class="btn" data-sheet="deal" data-to="${esc(data.to)}">🤝 Make them a deal</button>`; }
    if (kind === 'share') html = `<h3>Share this story with…</h3>${ppl(null)}<button class="btn gold big" data-submit="share">Share</button>`;
    if (kind === 'deal') {
      const theirs = sheet.to ? Object.entries(view.pub.props).filter(([, pr]) => pr.owner === sheet.to).map(([id]) => id) : [];
      html = `<h3>Make a deal</h3><label>With</label>${ppl(sheet.to)}
        <label>You give</label><select id="gp"><option value="">No property</option>${m.props.map(p => `<option value="${p.id}">${esc(BOARD.find(b => b.id === p.id).name)}</option>`).join('')}</select>${amt('gc', m.mmg)}
        <label>You want</label><select id="wp" ${sheet.to ? '' : 'disabled'}><option value="">${sheet.to ? 'No property' : 'Pick a player first'}</option>${theirs.map(id => `<option value="${id}">${esc(BOARD.find(b => b.id === id).name)}</option>`).join('')}</select>${amt('wc')}
        <p class="muted small">Money moves on MMG. Nothing happens until they accept. Offers expire in 3 minutes.</p><button class="btn gold big" data-submit="deal">Send offer</button>`;
      sheet.fid = data.fid;
    }
    if (kind === 'share') sheet.fid = data.fid;
    $('#sheet').className = 'show'; $('#sheet').innerHTML = `<div class="sbg" data-close></div><div class="sbody"><button class="sx" data-close>✕</button>${html}</div>`;
  }
  function closeSheet() { sheet = null; const s = $('#sheet'); if (s) { s.className = ''; s.innerHTML = ''; } }
  const segVal = n => { const b = $(`[data-seg="${n}"] .on`); return b ? b.dataset.v : ''; };
  const num = id => { const el = $('#' + id); return el ? Math.round(+String(el.value).replace(/[^0-9]/g, '')) || 0 : 0; };
  function submit(kind, btn) {
    if (kind === 'move') return act({ a: 'move', from: segVal('from'), to: segVal('to'), amt: num('mv') }, btn);
    if (kind === 'send') { if (!sheet.to) return toast('Pick who to send to', 'bad'); return act({ a: 'mmg', to: sheet.to, amt: num('sd'), note: segVal('note') }, btn); }
    if (kind === 'borrow') return act({ a: 'borrow', amt: num('ln') }, btn);
    if (kind === 'repay') return act({ a: 'repay', amt: num('ln') || view.me.loan }, btn);
    if (kind === 'share') { if (!sheet.to) return toast('Pick a player', 'bad'); return act({ a: 'share', fid: sheet.fid, to: sheet.to }, btn); }
    if (kind === 'deal') { if (!sheet.to) return toast('Pick a player', 'bad'); return act({ a: 'trade', to: sheet.to, giveProp: $('#gp').value || null, giveCash: num('gc'), wantProp: $('#wp').value || null, wantCash: num('wc') }, btn); }
  }

  /* ---------- clicks ---------- */
  function onClick(e) {
    const t = e.target.closest('button,[data-close]'); if (!t) return;
    const D = t.dataset;
    if (D.close != null) return closeSheet();
    if (D.roll != null) return act({ a: 'roll' }, t);
    if (D.dec) return act({ a: 'dec', id: +D.did, opt: D.dec }, t);
    if (D.bid) return act({ a: 'bid', amt: +D.bid }, t);
    if (D.nobid != null) { hideAuction = view.group.prop + view.group.dl0; ovKey = null; renderOverlay(); return; }
    if (D.vote) return act({ a: 'vote', v: D.vote }, t);
    if (D.cdone != null) return act({ a: 'cdone' }, t);
    if (D.side) return act({ a: 'side', to: D.side }, t);
    if (D.tkok) { seenTk = Math.max(seenTk, +D.tkok); shownTk.push(+D.tkok); store.set(KEY + '-tk-' + room, seenTk); ovKey = null; const was = view.tk.find(x => x.id === +D.tkok); renderOverlay(); if (was && was.kind === 'trade') { tab = 'bacchanal'; $$('#pnav button').forEach(x => x.classList.toggle('on', x.dataset.tab === tab)); renderTab(true); } return; }
    if (D.reopen != null) { hideAuction = ''; ovKey = null; renderOverlay(); return; }
    if (D.go) { tab = D.go; $$('#pnav button').forEach(x => x.classList.toggle('on', x.dataset.tab === tab)); renderTab(true); return; }
    if (D.sheet) return openSheet(D.sheet, { to: D.to });
    if (D.pick) { sheet.to = D.pick; $$('[data-pick]').forEach(b => b.classList.toggle('on', b === t)); if (sheet.kind === 'deal') { const keep = { gp: $('#gp').value, gc: $('#gc').value, wc: $('#wc').value }; openSheet('deal', { to: D.pick }); $('#gp').value = keep.gp; $('#gc').value = keep.gc; $('#wc').value = keep.wc; } return; }
    if (D.amt) { const i = $('#' + D.for); if (i) i.value = D.amt; $$(`[data-for="${D.for}"]`).forEach(b => b.classList.toggle('on', b === t)); return; }
    if (t.closest('[data-seg]') && D.v != null) { $$('button', t.parentElement).forEach(b => b.classList.toggle('on', b === t)); return; }
    if (D.submit) return submit(D.submit, t);
    if (D.qmsg) return act({ a: 'msg', to: sheet.to, text: D.qmsg }, t);
    if (D.paydebt != null) return act({ a: 'paydebt' }, t);
    if (D.up) return act({ a: 'up', prop: D.up }, t);
    if (D.sell) { if (t.classList.contains('sure')) return act({ a: 'sell', prop: D.sell }, t); t.classList.add('sure'); t.textContent = `Tap again to sell for ${money(+D.val)}`; setTimeout(() => { t.classList.remove('sure'); t.textContent = `Sell ${money(+D.val)}`; }, 3500); return; }
    if (D.garage) { if (D.garage === 'sell' && !t.classList.contains('sure')) { t.classList.add('sure'); t.textContent = 'Tap again to sell'; return; } return act({ a: 'garage', what: D.garage }, t); }
    if (D.tresp) return act({ a: 'tresp', id: D.tresp, yes: D.yes === '1' }, t);
    if (D.rx) return act({ a: 'react', id: D.sid, r: D.rx }, t);
    if (D.shr) return openSheet('share', { fid: +D.shr });
    if (D.tvs) return act({ a: 'tv', fid: +D.tvs }, t);
    if (D.filt) { filter = D.filt; renderNews(true); return; }
    if (D.newpill != null) { $('#pmain').scrollTo({ top: 0, behavior: 'smooth' }); newsHold = 0; t.classList.remove('show'); parts.feed.forEach(f => newsSeen.add(f.fid)); badges(); return; }
  }

  /* ---------- timers ---------- */
  function timers() {
    if (!view) return;
    $$('.dbar').forEach(b => { const dl = +b.dataset.dl, tot = +(b.dataset.tot || 20000); b.style.width = Math.min(100, left(dl) / tot * 100) + '%'; });
    $$('.dleft').forEach(b => { b.textContent = Math.ceil(left(+b.dataset.dl) / 1000) + 's LEFT'; });
    const rb = $('#rollbar'); if (rb && view.roll) rb.style.width = Math.min(100, left(view.roll.dl) / 30000 * 100) + '%';
    const pm = $('#pmain');
    if (pm && tab === 'news' && pm.scrollTop < 30 && newsHold) { newsHold = 0; const p = $('#newpill'); if (p) p.classList.remove('show'); parts.feed.forEach(f => newsSeen.add(f.fid)); badges(); }
  }

  return { start };
})();
