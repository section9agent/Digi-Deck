// Digi-Deck Remote - the companion app. Served by Digi-Deck itself (remote.js) to phones on the same network; talks to it over
// a WebSocket. Pairing: a 6-digit code (from the QR code's link, or typed) gives a token, kept on the phone; the Android app
// passes its token in the address (#t=...).
(() => {
  const $ = s => document.querySelector(s), el = (t, a = {}, ...k) => { const n = document.createElement(t); for (const [x, v] of Object.entries(a)) { if (x.startsWith('on')) n[x] = v; else if (x === 'class') n.className = v; else if (x === 'style') n.style.cssText = v; else n.setAttribute(x, v); } for (const c of k.flat()) if (c != null && c !== false) n.append(c.nodeType ? c : String(c)); return n; };
  const fmt = s => { s = Math.max(0, Math.floor(s || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const KEY = 'dd-token';
  let token = localStorage.getItem(KEY) || '', ws = null, n = 0, waits = new Map(), st = null, retry = 0, seeking = false, libCache = null;
  const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 2600); };

  // ---- pairing
  const params = new URLSearchParams(location.search), hash = new URLSearchParams(location.hash.slice(1));
  if (hash.get('t')) { token = hash.get('t'); localStorage.setItem(KEY, token); history.replaceState(null, '', location.pathname); }
  async function pair(code) {
    $('#pairMsg').textContent = '';
    const name = /android/i.test(navigator.userAgent) ? 'Android phone' : /iphone/i.test(navigator.userAgent) ? 'iPhone' : /ipad/i.test(navigator.userAgent) ? 'iPad' : 'Phone';
    try {
      const r = await fetch('/api/pair', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: String(code).replace(/\D/g, ''), name }) });
      const j = await r.json(); if (!r.ok) throw new Error(j.error || 'Pairing failed');
      token = j.token; localStorage.setItem(KEY, token); history.replaceState(null, '', location.pathname); start();
    } catch (e) { $('#pairMsg').textContent = e.message; $('#pair').hidden = false; $('#main').hidden = true; }
  }
  $('#pairBtn').onclick = () => pair($('#code').value);
  $('#code').addEventListener('keydown', e => { if (e.key === 'Enter') pair($('#code').value); });

  // ---- the link
  function connect() {
    try { ws && ws.close(); } catch {}
    ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
    ws.onopen = () => ws.send(JSON.stringify({ hello: token }));
    ws.onmessage = e => {
      const m = JSON.parse(e.data);
      if (m.error === 'unpaired') { localStorage.removeItem(KEY); token = ''; showPair('This phone is not paired (or was removed in Digi-Deck). Type the pairing code.'); return; }
      if (m.welcome) { retry = 0; $('#conn').classList.add('ok'); $('#conn').title = 'Connected to ' + m.name; return; }
      if (m.push === 'state') return render(m.data);
      if (m.push === 'theme') return applyTheme(m.data);
      if (m.id && waits.has(m.id)) { const w = waits.get(m.id); waits.delete(m.id); m.ok ? w.res(m.result) : w.rej(new Error(m.error)); }
    };
    ws.onclose = ev => { $('#conn').classList.remove('ok'); if (ev.code === 4001) return; setTimeout(connect, Math.min(8000, 600 * 2 ** retry++)); };
  }
  const cmd = (c, args) => new Promise((res, rej) => {
    if (!ws || ws.readyState !== 1) return rej(new Error('Not connected to Digi-Deck'));
    const id = ++n; waits.set(id, { res, rej }); ws.send(JSON.stringify({ id, cmd: c, args }));
    setTimeout(() => { if (waits.has(id)) { waits.delete(id); rej(new Error('Digi-Deck did not answer')); } }, 25000);
  });
  const go = (c, a) => cmd(c, a).catch(e => toast(e.message));
  const art = p => p ? `/art?t=${encodeURIComponent(token)}&p=${encodeURIComponent(p)}` : '';

  // ---- the theme: Digi-Deck's colours and font
  function applyTheme(t) {
    const r = document.documentElement.style, set = (k, v) => v && r.setProperty(k, v);
    set('--bg', t.bg); set('--panel', t.panel); set('--panel2', t.panel2); set('--line', t.line); set('--ink', t.ink); set('--dim', t.dim);
    set('--accent', t.accent); set('--accent2', t.accent2); set('--accent-ink', t.accentInk); if (t.font) set('--font', t.font);
    document.body.dataset.theme = t.name || 'original';
    const mt = document.querySelector('meta[name=theme-color]'); if (mt && t.bg) mt.content = t.bg;
  }

  // ---- the animated background: on unless turned off here (or the phone asks for less motion); still while the screen is hidden
  const FX = (() => { try { const v = localStorage.getItem('ddFx'); return v ? v === '1' : !matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return true; } })();
  function setFx(on) { document.body.classList.toggle('fx-off', !on); $('#fxBtn').classList.toggle('on', on); try { localStorage.setItem('ddFx', on ? '1' : '0'); } catch {} }
  setFx(FX);
  $('#fxBtn').addEventListener('click', () => setFx(document.body.classList.contains('fx-off')));
  document.addEventListener('visibilitychange', () => document.body.classList.toggle('fx-paused', document.hidden));

  // ---- drawing what's playing
  let tracksKey = '', queueKey = '', baseTime = 0, baseAt = 0;
  function render(s) {
    st = s;
    const deck = (s.decks.find(d => d.mode === s.mode) || {}).name || s.mode || 'Pick a deck';
    $('#deckName').textContent = deck;
    document.body.classList.toggle('windable', !!s.windable);
    const al = s.album, t = al && s.cur >= 0 ? al.tracks[s.cur] : null;
    $('#song').textContent = t ? t.title : al ? (s.kind === 'games' ? 'Pick a track' : 'Stopped') : s.kind === 'games' ? 'No game in' : 'No album loaded';
    $('#album').textContent = al ? al.title : ''; $('#artist').textContent = al ? al.artist : '';
    const a = $('#art'); a.style.backgroundImage = al && al.art ? `url("${art(al.art)}")` : ''; a.classList.toggle('has', !!(al && al.art));
    $('#bPlay').textContent = s.playing ? '⏸\uFE0E' : '▶\uFE0E';   // \uFE0E: the plain symbol, not the emoji picture
    $('#bRew').classList.toggle('on', s.winding < 0); $('#bFf').classList.toggle('on', s.winding > 0);
    baseTime = s.time; baseAt = performance.now(); tick();
    if (document.activeElement !== $('#vol')) $('#vol').value = Math.round((s.volume || 0) * 100);
    // the playlist (rebuilt only when it changes; the song playing is highlighted)
    const key = JSON.stringify([s.mode, al && al.id, al && al.tracks.length, al && al.title]);
    if (key !== tracksKey) {
      tracksKey = key; const ol = $('#tracks'); ol.replaceChildren(); let side = null;
      if (!al) ol.append(el('li', { class: 'dim' }, s.kind === 'games' ? 'Choose a game in the Library tab.' : 'Choose an album in the Library tab.'));
      else al.tracks.forEach((tr, i) => {
        if (tr.side && tr.side !== side && al.tracks.some(x => x.side && x.side !== tr.side)) { side = tr.side; ol.append(el('li', { class: 'side' }, /^[A-Z]$/.test(side) ? 'Side ' + side : side)); }
        ol.append(el('li', { 'data-i': i, class: tr.missing ? 'missing' : '', onclick: () => go('track', { i }) }, el('span', { class: 'n' }, el('span', {}, i + 1)), el('span', { class: 't' }, tr.title), el('span', { class: 'd' }, tr.dur ? fmt(tr.dur) : '')));
      });
    }
    let curLi = null;
    for (const li of document.querySelectorAll('#tracks li[data-i]')) { const on = +li.dataset.i === s.cur; li.classList.toggle('cur', on); if (on) curLi = li; }
    if (curLi && curLi.dataset.i !== render.lastCur) { render.lastCur = curLi.dataset.i; if (!$('#tab-playlist').hidden) curLi.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
    // the queue
    $('#qCount').textContent = s.upNext && s.upNext.length ? `(${s.upNext.length})` : '';
    const qk = JSON.stringify([s.upNext, s.list]);
    if (qk !== queueKey) {
      queueKey = qk;
      $('#listInfo').textContent = s.list ? `Album list "${s.list.name}": album ${s.list.pos} of ${s.list.len}` : '';
      $('#queue').replaceChildren(...(s.upNext || []).map((x, i) => el('li', {}, x.art ? el('img', { src: art(x.art) }) : el('span', { class: 'noimg' }), el('div', {}, el('b', {}, x.title || 'Untitled'), el('small', {}, x.artist || '')), el('button', { onclick: () => go('unqueue', { i }) }, '✕'))));
      if (!(s.upNext || []).length) $('#queue').append(el('li', { class: 'dim' }, s.kind === 'games' ? 'The queue is for the album decks.' : 'Nothing queued.'));
      $('#clearQ').hidden = !(s.upNext || []).length;
    }
    if (render.mode !== s.mode) { render.mode = s.mode; libCache = null; if (!$('#tab-library').hidden) loadLib(); }
  }
  function tick() {
    if (!st) return;
    const t = st.playing ? baseTime + (performance.now() - baseAt) / 1000 : baseTime, d = st.dur || 0;
    $('#tCur').textContent = fmt(Math.min(t, d || t)); $('#tDur').textContent = fmt(d);
    if (!seeking) $('#seek').value = d ? Math.round(Math.min(1, t / d) * 1000) : 0;
  }
  setInterval(tick, 500);

  // ---- controls
  $('#bPlay').onclick = () => go('play'); $('#bNext').onclick = () => go('next'); $('#bPrev').onclick = () => go('prev'); $('#bStop').onclick = () => go('stop');
  $('#bRew').onclick = () => go('wind', { dir: -1 }); $('#bFf').onclick = () => go('wind', { dir: 1 });
  $('#vol').oninput = e => { clearTimeout(tick.v); tick.v = setTimeout(() => go('volume', { v: e.target.value / 100 }), 60); };
  $('#seek').addEventListener('input', () => { seeking = true; });
  $('#seek').addEventListener('change', e => { seeking = false; if (st && st.dur) go('seek', { t: e.target.value / 1000 * st.dur }); });
  $('#clearQ').onclick = () => go('clearQueue');
  for (const b of document.querySelectorAll('.tabs button')) b.onclick = () => {
    for (const x of document.querySelectorAll('.tabs button')) x.classList.toggle('on', x === b);
    for (const tab of ['playlist', 'library', 'queue']) $('#tab-' + tab).hidden = tab !== b.dataset.tab;
    if (b.dataset.tab === 'library') loadLib();
  };

  // ---- sheets: the deck selector, an album's choices
  function sheet(...content) { const s = $('#sheet'); $('#sheetCard').replaceChildren(...content); s.hidden = false; s.onclick = e => { if (e.target === s) s.hidden = true; }; }
  const closeSheet = () => { $('#sheet').hidden = true; };
  $('#deckBtn').onclick = () => {
    if (!st) return;
    sheet(el('h3', {}, 'Deck selector'), el('div', { class: 'row' }, ...st.decks.map(d => el('button', { class: d.mode === st.mode ? 'cur primary' : '', onclick: async () => { closeSheet(); toast('Switching to ' + d.name + '…'); await go('deck', { mode: d.mode }); } }, d.name))));
  };

  // ---- the library
  async function loadLib() {
    const box = $('#lib');
    if (!libCache) { box.replaceChildren(el('p', { class: 'dim' }, 'Loading…')); try { libCache = await cmd('library', {}); } catch (e) { box.replaceChildren(el('p', { class: 'dim' }, e.message)); return; } }
    const q = $('#q').value.trim().toLowerCase(), items = libCache.items.filter(x => !q || `${x.title} ${x.artist}`.toLowerCase().includes(q));
    box.replaceChildren();
    if (!items.length) { box.append(el('p', { class: 'dim' }, libCache.items.length ? 'Nothing matches.' : 'This deck\'s library is empty.')); return; }
    let grp = null;
    for (const x of items.slice(0, 600)) {
      if (libCache.games && x.group !== grp) { grp = x.group; if (grp) box.append(el('h5', {}, grp)); }
      const cv = el('div', { class: 'cv' + (x.art ? ' has' : ''), style: x.art ? `background-image:url("${art(x.art)}")` : '' }, el('span', {}, libCache.games ? '🎮' : '♪'));
      box.append(el('button', { class: 'it', onclick: () => choose(x) }, cv, el('b', {}, x.title || 'Untitled'), el('small', {}, x.artist || '')));
    }
  }
  $('#q').addEventListener('input', () => { clearTimeout(loadLib.h); loadLib.h = setTimeout(loadLib, 200); });
  function choose(x) {
    const games = libCache && libCache.games, mode = libCache && libCache.mode;
    sheet(el('div', { class: 'hero' }, el('div', { class: 'cv', style: x.art ? `background-image:url("${art(x.art)}")` : '' }), el('div', {}, el('b', {}, x.title), el('div', { class: 'dim' }, x.artist || ''))),
      el('div', { class: 'row' },
        el('button', { class: 'cur primary', onclick: async () => { closeSheet(); toast('Loading ' + x.title + '…'); await go('load', { mode, id: x.id }); } }, games ? '▶  Play this game' : '▶  Play now'),
        games ? null : el('button', { onclick: async () => { closeSheet(); const r = await cmd('queue', { id: x.id }).catch(e => { toast(e.message); return null; }); if (r) toast(`Up next (${r.n} queued): ${x.title}`); } }, '⤵  Play next (add to the queue)'),
        el('button', { class: 'ghost', onclick: closeSheet }, 'Cancel')));
  }

  // ---- start
  function showPair(msg) { $('#pair').hidden = false; $('#main').hidden = true; $('#pairMsg').textContent = msg || ''; setTimeout(() => $('#code').focus(), 50); }
  function start() { $('#pair').hidden = true; $('#main').hidden = false; connect(); }
  if (params.get('code') && !token) pair(params.get('code'));
  else if (token) { if (params.get('code')) history.replaceState(null, '', location.pathname); start(); }
  else showPair();
  // (installable: the browser's "Add to Home Screen" keeps it like an app)
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
