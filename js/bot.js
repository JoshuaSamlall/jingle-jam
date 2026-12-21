/* Jingle Jam Live — test bots.
   ?bots=8&room=CODE  opens a page of 8 bot phones (iframes) that join and play by themselves.
   Each bot phone is a normal player page with &bot=N: it fills in the join form and answers whatever its screen asks. */
'use strict';
(() => {
  if (PARAMS.has('bots') && PARAMS.has('room')) {
    const n = Math.max(1, Math.min(12, +PARAMS.get('bots') || 8)), room = String(PARAMS.get('room')).toUpperCase(), keep = location.search.replace(/^\?/, '').split('&').filter(x => /^(local|ps|mq)=?/.test(x)).join('&');
    document.addEventListener('DOMContentLoaded', () => {
      document.title = '🤖 Test bots · ' + room;
      document.body.innerHTML = `<style>body{margin:0;background:#111;color:#fff;font-family:system-ui}h1{font-size:18px;margin:8px 12px}.bg{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:8px;padding:8px}iframe{width:100%;height:470px;border:2px solid #333;border-radius:14px;background:#000}</style>
        <h1>🤖 ${n} test bots in room ${room}. They join and answer by themselves. Close this tab to remove them (use “left the party” on the remote to clear their names).</h1>
        <div class="bg">${Array.from({ length: n }, (_, i) => `<iframe src="?room=${room}&slot=bot${i + 1}&bot=${i + 1}${keep ? '&' + keep : ''}" title="bot ${i + 1}"></iframe>`).join('')}</div>`;
    });
    return;
  }
  if (!PARAMS.has('bot')) return;
  const k = +PARAMS.get('bot') || 1;
  const NAMES = ['Uncle Bot', 'Aunty Bot', 'Bai Bot', 'Gyal Bot', 'Coolie Bot', 'Bush Bot', 'Bot Pepper', 'Mauby Bot', 'Roti Bot', 'Seawall Bot', 'Minibus Bot', 'Pepperpot Bot'];
  const WORDS = ['pepperpot', 'black cake', 'rice', 'curry', 'traffic', 'GPL', 'barrel', 'roti', 'belt', 'rum', 'mauby', 'hammock', 'chicken', 'Kaieteur', 'music', 'Christmas', 'Georgetown', 'cook-up', 'sorrel', 'plantain chips'];
  const rnd = a => a[Math.floor(Math.random() * a.length)], wait = (a, b) => a + Math.random() * (b - a);
  let lastScreen = null, busy = false;
  const setVal = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
  const answerText = () => {
    if (typeof SEH_BANK !== 'undefined' && Math.random() < .55) { const b = rnd(SEH_BANK); return rnd(b.a)[0].split('|')[0]; }
    return rnd(WORDS);
  };
  function act() {
    // join form
    const jf = document.querySelector('#jf');
    if (jf) { const rn = jf.querySelector('#rn'), nm = jf.querySelector('#nm'); if (rn && !rn.value) setVal(rn, 'Test Bot ' + k); if (nm) setVal(nm, NAMES[(k - 1) % NAMES.length]); jf.requestSubmit(); return; }
    // secret letter
    const seal = document.querySelector('#seal'), lok = document.querySelector('#lok');
    if (seal && !document.querySelector('#env.open')) { seal.click(); return; }
    if (lok) { lok.click(); return; }
    const body = document.querySelector('.pbody'); if (!body || busy) return;
    if (body === lastScreen) { // keep shaking / tapping on motion screens
      if (body.classList.contains('scr-motion')) { const b = body.querySelector('button'); if (b) for (let i = 0; i < 6; i++) b.click(); }
      return;
    }
    const scr = (body.className.match(/scr-(\w+)/) || [])[1] || '';
    if (['lobby', 'wait', 'rank', 'result', 'held', 'camera', 'draw'].includes(scr)) { lastScreen = body; return; }
    busy = true;
    setTimeout(() => {
      busy = false; lastScreen = body; if (!body.isConnected) return;
      if (scr === 'tgive') { const g = body.querySelector('#tgot'); if (g && Math.random() < .7) { g.click(); setTimeout(() => g.isConnected && g.click(), 400); } else { const s = body.querySelector('#tskip'); s && s.click(); } lastScreen = null; return; }
      if (scr === 'tfoul') return; // bots never call fouls
      if (scr === 'wager') { const t = [...body.querySelectorAll('.wt')]; if (t.length) { rnd(t).click(); setTimeout(() => { const w = [...body.querySelectorAll('#bets button')]; w.length && rnd(w).click(); }, 400); } return; }
      if (scr === 'keypad') { if (!body.isConnected) return; const keys = [...body.querySelectorAll('.key')], L = body.querySelectorAll('#ke span').length; for (let i = 0; i < L && body.isConnected; i++) rnd(keys).click(); setTimeout(() => { const g = body.isConnected && body.querySelector('#kgo'); g && g.click(); lastScreen = null; }, 300); return; }
      if (scr === 'survey') { // step-by-step screens: answer whatever is showing, then come back for the next one
        lastScreen = null;
        body.querySelectorAll('input').forEach(i => { if (!i.value) setVal(i, String(Math.round(wait(0, 30)))); });
        const bs = [...body.querySelectorAll('button')].filter(b => !b.disabled); const go = bs.find(b => /next|done|submit|send|ok|✓|→/i.test(b.textContent));
        (go || (bs.length ? rnd(bs) : null))?.click(); return;
      }
      const f = body.querySelector('form');
      if (f) {
        body.querySelectorAll('input[type=number], input[inputmode=numeric], input[inputmode=decimal]').forEach(i => setVal(i, String(Math.round(Math.random() < .5 ? wait(1, 100) : wait(100, 50000)))));
        body.querySelectorAll('textarea, input[type=text], input:not([type])').forEach(i => { if (!i.value) setVal(i, /\d/.test(i.placeholder || '') || i.inputMode === 'numeric' ? String(Math.round(wait(1, 500))) : answerText()); });
        const opts = body.querySelectorAll('.ptile, .yn button, .opt'); if (opts.length) rnd([...opts]).click();
        if (f.isConnected) f.requestSubmit();
        return;
      }
      const btns = [...body.querySelectorAll('.ptile, button')].filter(b => !b.disabled && !/undo|oops/i.test(b.textContent));
      if (btns.length) rnd(btns).click();
    }, wait(1500, 6000));
  }
  setInterval(act, 900);
})();
