/* Jingle Jam Live — choose TV (host) or phone (player) mode */
'use strict';
(() => {
  $$('.gcard').forEach((c, i) => c.style.setProperty('--k', i));
  if (PARAMS.has('tunes')) { const d = new DOMParser().parseFromString(tuneListHTML(PARAMS.get('tunes').split('.').map(Number), -1), 'text/html'); document.head.innerHTML = d.head.innerHTML; document.body.innerHTML = d.body.innerHTML; document.body.removeAttribute('class'); return; }
  if (PARAMS.has('hostkey') && PARAMS.has('room')) Remote.start();
  else if (PARAMS.has('room') || PARAMS.has('join')) Player.start();
  else Host.welcome();
})();
