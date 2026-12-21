/* Jingle Jam Live — choose TV (host) or phone (player) mode */
'use strict';
(() => {
  $$('.gcard').forEach((c, i) => c.style.setProperty('--k', i));
  if (PARAMS.has('tunes')) { const d = new DOMParser().parseFromString(tuneListHTML(PARAMS.get('tunes').split('.').map(Number), -1), 'text/html'); document.head.innerHTML = d.head.innerHTML; document.body.innerHTML = d.body.innerHTML; document.body.removeAttribute('class'); return; }
  if (PARAMS.has('bots')) return; // test-bot page (js/bot.js)
  if (PARAMS.has('hostkey') && PARAMS.has('room')) Remote.start();
  else if (PARAMS.has('room') || PARAMS.has('join')) Player.start();
  else Host.welcome();
})();
// Never run an old cached build: check the live version and reload onto it (host only between games).
(() => {
  if (PARAMS.has('local') || PARAMS.has('bots') || PARAMS.has('bot')) return;
  const mine = window.JJ_V || '';
  const check = async () => {
    try {
      const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) return;
      const v = String((await r.json()).v || ''); if (!v || v === mine) return;
      const isHost = !PARAMS.has('room') && !PARAMS.has('join');
      // A show is running: never reload by surprise. The host gets an "Update now" button on the remote instead,
      // and phones reload only when the host taps it.
      if (isHost && typeof Host !== 'undefined' && Host.hasShow && Host.hasShow()) { Host.updateReady(v); return; }
      if (!isHost) return;
      const tried = (sessionStorage.getItem('jj-upd') || '').split('|'); if (tried[0] === v && Date.now() - +tried[1] < 300000) return; // don't loop
      sessionStorage.setItem('jj-upd', v + '|' + Date.now());
      try { typeof Host !== 'undefined' && Host.saveNow && Host.saveNow(); } catch {}
      const u = new URL(location.href); u.searchParams.set('jjv', v); u.searchParams.delete('new'); location.replace(u.toString());
    } catch {}
  };
  window.JJ_goUpdate = v => { const u = new URL(location.href); u.searchParams.set('jjv', v || Date.now()); u.searchParams.delete('new'); location.replace(u.toString()); };
  setTimeout(check, 1500); setInterval(check, 60000);
})();
