/* Jingle Jam Live — choose TV (host) or phone (player) mode */
'use strict';
(() => {
  $$('.gcard').forEach((c, i) => c.style.setProperty('--k', i));
  if (PARAMS.has('room') || PARAMS.has('join')) Player.start();
  else Host.welcome();
})();
