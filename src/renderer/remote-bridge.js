// The companion app, on this side: the phone's commands (through remote.js in the main process) are carried out here, as if
// clicked, and what the phone shows - the deck, the album and its playlist with the song playing, the queue, the theme - is sent
// to it as it changes. Also the Companion app window (📱 in the top bar): turn the link on, the QR code and pairing code, and
// the paired phones.
(() => {
  const S = window.S, el = S.el;
  const A = () => S.app;
  const DECKS = () => S.$$('.mode-card').map(b => ({ mode: b.dataset.mode, name: (b.querySelector('b, h3, .name, strong') || b).textContent.trim().split('\n')[0] }));
  const isGames = m => m === 'arcade' || m === 'console';
  const artOf = a => a && (a.front || (a.art && a.art.front) || a.cover || null);
  const gamePic = a => a && (a.front || a.box || a.flyer || a.cover || a.marquee) || null;          // (a console game's box; an arcade game's flyer)

  // ---- what the phone shows
  function snapshot() {
    const a = A(), art = [], mode = a.mode, st = a.mode ? a.computeState() : {};
    const s = { mode, decks: DECKS(), windable: a.windable ? a.windable(mode) : false, volume: a.audio.volume, upNext: [], list: null };
    if (isGames(mode)) {
      const g = a.stage && a.stage.game, tr = a.stage && a.stage.transport ? a.stage.transport() : { time: 0, dur: 0, playing: false };
      const tracks = !g ? [] : mode === 'console' ? g.tracks : (a.stage.tracks ? a.stage.tracks() : []);
      const f = g && gamePic(g.art);
      if (f) art.push(f);
      Object.assign(s, { kind: 'games', album: g ? { id: g.id || g.name, title: g.title || g.name, artist: g.publisher || g.maker || '', art: f || null,
          tracks: tracks.map((t, k) => ({ title: t.title || t.name || `Track ${k + 1}`, dur: t.duration || t.len || t.length || 0 })) } : null,
        cur: g ? (mode === 'console' ? a.stage.idx : a.stage.trackIdx) : -1, playing: !!tr.playing, time: tr.time || 0, dur: tr.dur || 0 });
    } else {
      const al = a.album;
      if (al && artOf(al)) art.push(artOf(al));
      Object.assign(s, { kind: 'albums', album: al ? { id: al.id || null, title: al.title || 'Playlist', artist: al.artist || '', art: artOf(al),
          tracks: al.tracks.map(t => ({ title: t.title || (t.path || '').split(/[\\/]/).pop(), dur: t.duration || 0, side: t.side || '', missing: !!t.missing })) } : null,
        cur: st.trackIndex != null ? st.trackIndex : a.cur, playing: !!st.playing, time: st.trackTime || 0, dur: st.trackDur || 0, winding: st.winding || 0, stopped: !!a.stopped });
      s.upNext = (a.upNext || []).map(x => { if (artOf(x)) art.push(artOf(x)); return { id: x.id, title: x.title, artist: x.artist, art: artOf(x) }; });
      if (a.albumList) s.list = { name: a.albumList.name, pos: a.albumList.pos + 1, len: a.albumList.order.length };
    }
    s.art = art; return s;
  }
  function theme() {
    const cs = getComputedStyle(document.body), v = n => cs.getPropertyValue(n).trim();
    return { name: document.body.dataset.theme || 'original', bg: v('--bg'), panel: v('--panel'), panel2: v('--panel2'), line: v('--line'), ink: v('--ink'), dim: v('--dim'),
      accent: v('--accent'), accent2: v('--accent2'), accentInk: v('--accent-ink'), font: cs.fontFamily, ramp: S.skin && S.skin.def && S.skin.def.ramp || null };
  }
  let lastKey = '', lastT = 0, lastTheme = '';
  function pushLoop() {
    if (!live) return;
    try {
      const s = snapshot(), { time, ...rest } = s, key = JSON.stringify(rest), now = performance.now();
      if (key !== lastKey || now - lastT > 1000) { lastKey = key; lastT = now; window.api.remotePush('state', s); }
      const th = theme(), tk = JSON.stringify(th); if (tk !== lastTheme) { lastTheme = tk; window.api.remotePush('theme', th); }
    } catch (e) { console.error(e); }
  }
  let live = false, timer = null;
  function setLive(on) { live = on; clearInterval(timer); timer = on ? setInterval(pushLoop, 350) : null; if (on) { lastKey = ''; lastTheme = ''; pushLoop(); } }

  // ---- the phone's commands
  const H = {
    play: () => A().togglePlay(), stop: () => A().stop(), next: () => A().next(), prev: () => A().prev(),
    wind: ({ dir }) => A().startWind && A().startWind(dir > 0 ? 1 : -1),
    volume: ({ v }) => { const a = A(); a.volume((+v || 0) - a.audio.volume); },
    seek: ({ t }) => { const a = A(); if (isGames(a.mode)) { const tr = a.stage.transport(); if (tr.dur) a.stage.seekFrac(S.clamp(t / tr.dur, 0, 1)); } else if (a.cur >= 0) a.seekTo(a.cur, +t || 0); },
    track: ({ i }) => { const a = A(); if (isGames(a.mode)) return a.stage && a.stage.playTrack(+i); return a.playIndex(+i); },
    deck: async ({ mode }) => { if (!DECKS().some(d => d.mode === mode)) throw new Error('No such deck'); await A().pickDeck(mode); },
    // the deck's library: albums (or games) with their pictures; `q` filters
    library: async ({ mode, q }) => {
      const m = mode || A().mode, art = []; let items;
      if (m === 'console') items = (await window.api.conList()).map(g => ({ id: g.id, title: g.title, artist: (S.consoles && S.consoles.CON[g.console] || {}).label || g.console, art: g.art && g.art.front || null, group: (S.consoles && S.consoles.CON[g.console] || {}).label || '' }));
      else if (m === 'arcade') items = (await window.api.arcadeList()).map(g => ({ id: g.name, title: g.title || g.name, artist: [g.maker, g.year].filter(Boolean).join(' · '), art: gamePic(g.art), group: g.family || '' }));
      else items = (await window.api.libraryList(m)).map(x => ({ id: x.id, title: x.title, artist: x.artist, art: x.front || null, group: '' }));
      if (q) { const w = String(q).toLowerCase(); items = items.filter(x => `${x.title} ${x.artist}`.toLowerCase().includes(w)); }
      items.sort((x, y) => String(x.artist || '').localeCompare(String(y.artist || '')) || String(x.title || '').localeCompare(String(y.title || '')));
      for (const x of items) if (x.art) art.push(x.art);
      return { mode: m, games: isGames(m), items, art };
    },
    // play an album (or game) from the library - on its deck, coming out of its packaging as from the shelf
    load: async ({ mode, id }) => {
      const a = A(); if (mode && mode !== a.mode) await a.pickDeck(mode);
      if (a.mode === 'console') { const g = (await window.api.conList()).find(x => x.id === id); if (!g) throw new Error('That game is gone'); return a.stage.plug(g); }
      if (a.mode === 'arcade') { const g = (await window.api.arcadeList()).find(x => x.name === id); if (!g) throw new Error('That game is gone'); return a.stage.plug(g); }
      if (a.albumList) S.albumList.stopList();
      const lb = document.getElementById('btnLibrary'), r = lb && lb.getBoundingClientRect(), T = S.transit;
      if (T && T.enabled() && r) return a.playFromLibrary(id, { left: r.left, top: r.top, width: r.width, height: r.height }, () => {});
      return a.openLibraryAlbum(id, { autoplay: true, confirmed: true });
    },
    // the queue: albums to play after this one, in turn
    queue: async ({ id }) => { const a = A(); if (isGames(a.mode)) throw new Error('The queue is for albums'); const x = (await window.api.libraryList(a.mode)).find(y => y.id === id); if (!x) throw new Error('That album is gone'); S.albumList.enqueue(x); return { n: a.upNext.length }; },
    unqueue: ({ i }) => S.albumList.dequeue(+i),
    clearQueue: () => S.albumList.dequeue(-1),
    state: () => snapshot()
  };
  window.api.onRemoteCmd && window.api.onRemoteCmd(async ({ id, cmd, args }) => {
    try {
      if (!H[cmd]) throw new Error('unknown command ' + cmd);
      const r = await H[cmd](args || {});
      window.api.remoteReply(id, true, r && typeof r === 'object' && !(r instanceof Node) ? r : null);
      setTimeout(pushLoop, 60);
    } catch (e) { window.api.remoteReply(id, false, null, e.message); }
  });

  // ---- the Companion app window
  let info = null;
  window.api.onRemoteInfo && window.api.onRemoteInfo(i => { info = i; setLive(i.on && i.connected > 0); if (S.remoteUi) S.remoteUi.redraw(); badge(); });
  function badge() { const b = document.getElementById('btnPhone'); if (b) { b.classList.toggle('on', !!(info && info.on)); b.title = info && info.on ? `Companion app: on${info.connected ? ` - ${info.connected} connected` : ''}` : 'Companion app (phone remote)'; } }
  async function openUi() {
    info = await window.api.remoteInfo();
    const body = el('div', { class: 'rm-body' });
    let dlg;
    const redraw = async () => {
      const on = info.on, url = on && info.urls[0] ? `${info.urls[0]}?code=${info.code}` : '';
      const qr = url ? await window.api.remoteQr(url).catch(() => null) : null;
      body.replaceChildren(
        el('p', { class: 'note' }, 'Control Digi-Deck from your phone: playback, the playlist, the decks, the library and the queue, in the colours of your theme. The phone has to be on the same network as this computer (Wi-Fi or cable, either is fine).'),
        el('label', { class: 'rm-switch' }, el('input', { type: 'checkbox', checked: on, onchange: async e => { info = e.target.checked ? await window.api.remoteStart().catch(err => { S.toast('Could not start the companion link: ' + err.message); return info; }) : await window.api.remoteStop(); redraw(); badge(); } }), ' Let phones connect'),
        on ? el('div', { class: 'rm-pair' },
          qr ? el('img', { class: 'rm-qr', src: qr, alt: 'QR code' }) : el('div', { class: 'rm-qr none' }, 'No network found'),
          el('div', { class: 'rm-how' },
            el('b', {}, '1. Scan the QR code with your phone\'s camera,'), el('div', { class: 'note' }, 'or open this in its browser:'),
            ...info.urls.slice(0, 3).map(u => el('code', { class: 'rm-url' }, u)),
            el('b', {}, '2. Pairing code'), el('div', { class: 'rm-code' }, info.code.replace(/(\d{3})(\d{3})/, '$1 $2')),
            el('div', { class: 'note' }, 'The Android app finds Digi-Deck by itself and asks for this code. On an iPhone or any phone, use the browser\'s "Add to Home Screen" to keep it like an app.'),
            el('button', { onclick: async () => { info = await window.api.remoteNewCode(); redraw(); } }, 'New code'))) : el('p', { class: 'note' }, 'Off: nothing on the network can reach Digi-Deck. (The first time it is turned on, Windows may ask whether to let Digi-Deck use the network: allow it on private networks.)'),
        el('h4', {}, 'Paired phones'),
        info.devices.length ? el('div', { class: 'rm-devs' }, ...info.devices.map(d => el('div', { class: 'rm-dev' }, el('b', {}, d.name), el('span', { class: 'note' }, d.seen ? 'last seen ' + new Date(d.seen).toLocaleString() : 'paired ' + new Date(d.added).toLocaleDateString()),
          el('button', { onclick: async () => { info = await window.api.remoteForget(d.id); redraw(); } }, 'Remove')))) : el('p', { class: 'note' }, 'None yet.'),
        on ? el('p', { class: 'note' }, `${info.connected} connected now · port ${info.port}`) : '');
    };
    S.remoteUi = { redraw };
    await redraw();
    dlg = S.modal('📱 Companion app', el('div', { class: 'rm' }, body), el('button', { onclick: () => dlg.close() }, 'Close'), { onClose: () => { S.remoteUi = null; } });
  }
  S.remote = { open: openUi, snapshot };
  window.addEventListener('DOMContentLoaded', () => { const b = document.getElementById('btnPhone'); if (b) b.onclick = openUi; window.api.remoteInfo && window.api.remoteInfo().then(i => { info = i; badge(); setLive(i.on && i.connected > 0); }).catch(() => {}); });
})();
