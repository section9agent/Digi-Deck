// "Download music": game music from the web onto the shelves, for the consoles and (NAOMI and Atomiswave) the arcade. Pick a console and a
// site: Modland is searched by name, vgmrips and Zophar are gone through a page at a time, and the other sites open in a window of their
// own, where whatever is clicked is caught and put on the shelf. Downloads go one after another, and on with this window closed.
(function (S) {
  const $ = S.$, el = (...a) => S.el(...a);
  const kept = (k, d) => { try { return localStorage.getItem(k) || d; } catch { return d; } }, keep = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
  // con: the console to start with ('arcade': the arcade's window, with no choice of console); q: what to look for; game: the arcade game it's for
  // (its ROM set and title); consoles: [[key, label]…]; added(r): something has come
  S.musicDownload = async function ({ con = '', q = '', game = null, consoles = [], added = () => {}, closed = () => {} } = {}) {
    const arcade = con === 'arcade', st = { con: con || kept('md.con', 'genesis'), site: '', sites: [], page: 1, games: [], next: false, total: 0, busy: false, came: 0, log: [] };
    const conSel = el('select', {}, ...consoles.map(([k, n]) => el('option', { value: k, selected: k === st.con }, n))), siteSel = el('select', {}), find = el('input', { value: q, style: { flex: 1 } });
    const list = el('div', { class: 'dl-list' }), msg = el('div', { class: 'note' }), about = el('p', { class: 'note' }), folderNote = el('div', { class: 'note' }), note = t => { folderNote.textContent = `Downloads go to: ${t}`; };
    const prev = el('button', { onclick: () => { if (st.page > 1) { st.page--; load(); } } }, '‹ Previous'), next = el('button', { onclick: () => { st.page++; load(); } }, 'Next ›'), pageLbl = el('span', { class: 'note' }), nav = el('div', { class: 'dl-nav' }, prev, pageLbl, next);
    const again = el('button', { title: 'Digi-Deck keeps Modland\'s list for a month. This gets today\'s.', onclick: () => load(true) }, 'Refresh the list'), site = () => st.sites.find(s => s.id === st.site) || { how: '' };
    // what has come, in words; the arcade's sets say which game they are
    const said = (title, r) => arcade ? `${title}: ${S.count(r.tracks || 0, 'piece')} of music, ${r.added ? 'on your shelves as its own board' : 'now with your copy of the game'}.` : `${title}: ${S.bytes(r.bytes)}${r.kind === 'mp3' ? ' (MP3s - the site has no emulated files for it)' : ''} - ${r.added ? 'added to the shelves' : 'already on the shelves'}.`;
    const got = (title, r) => { st.came++; const t = said(title, r); msg.textContent = t; if (st.closed) S.toast(t); added(r); };
    const say = p => {
      if (p.windowClosed) { st.win = false; if (st.closed && off) off(); return; }
      if (p.added) { st.log.unshift(said(p.title, p.added)); got(p.title, p.added); if (site().how === 'window') draw(); return; }
      if (p.error) { msg.textContent = p.error; return; }
      if (p.human) { msg.textContent = `${p.human} wants to check that you're human: answer it in the window that just opened, and Digi-Deck carries on from there.`; return; }
      const how = p.got && p.total > 0 ? `${S.bytes(p.got)} of ${S.bytes(p.total)}` : p.got ? S.bytes(p.got) : ''; if (p.what) { msg.textContent = `${p.what}… ${how}`; return; }
      if (!p.title) return; st.now = p.title; msg.textContent = `Downloading ${p.title}… ${how}`;
    };
    const off = window.api.onConSiteProgress ? window.api.onConSiteProgress(say) : null;
    const get = async g => {
      g.busy = true; if (!st.now) msg.textContent = `Downloading ${g.title}…`; draw();
      try { const r = await window.api.conSiteDownload(st.site, st.con, { title: g.title, url: g.url, download: g.download }, game && game.name); g.done = true; st.now = ''; got(g.title, r); }
      catch (x) { st.now = ''; msg.textContent = `${g.title}: ${x.message}`; if (st.closed) S.toast(msg.textContent); }
      g.busy = false; draw();
    };
    const row = g => {
      const small = [g.by, g.files > 1 && S.count(g.files, 'file'), g.bytes && S.bytes(g.bytes), g.port && arcade && 'from the Dreamcast version', { music: 'you have its music', silent: 'you have this game, without its music' }[g.mine]].filter(Boolean).join(' · ');
      return el('div', { class: 'dl-row' + (g.mine === 'silent' ? ' want' : '') }, el('span', { class: 't' }, g.title, small ? el('small', {}, small) : null), el('button', { class: g.mine === 'silent' && !g.done ? 'primary' : '', disabled: !!g.done || !!g.busy, onclick: () => get(g) }, g.done ? 'Downloaded' : g.busy ? '…' : 'Download'));
    };
    const openSite = async () => { const s = site(); try { await window.api.conSiteOpen(st.site, st.con, game); st.win = true; msg.textContent = `${s.name} is open in its own window.`; } catch (e) { msg.textContent = e.message; } };
    const draw = () => {
      const s = site(), t = find.value.trim().toLowerCase(); nav.hidden = s.how === 'window'; again.hidden = st.site !== 'modland'; find.hidden = s.how === 'window';
      if (s.how === 'window') {
        list.replaceChildren(el('div', { class: 'dl-open' }, el('p', {}, `${s.name} opens in a window of its own. ${s.find} Digi-Deck catches the download and puts it on your shelves${game ? `, and ${game.title} plays it` : ''}. The window stays open, so you can click as many as you like.`),
          el('button', { class: 'primary', onclick: () => openSite() }, `Open ${s.name}…`), ...st.log.slice(0, 12).map(x => el('p', { class: 'note' }, x)))); return;
      }
      const gs = s.how === 'pages' ? st.games.filter(g => !t || g.title.toLowerCase().includes(t)) : st.games, lost = st.lost && !t; nav.hidden = nav.hidden || lost;
      if (lost) { list.replaceChildren(el('div', { class: 'dl-open' }, el('p', {}, `${s.name} has nothing for ${game.title}. JoshW's archive has the most of these games, and Zophar has some. (Everything ${s.name} has comes up when you search.)`), ...st.sites.filter(x => x.id !== st.site).sort((a, b) => (b.id === 'joshw') - (a.id === 'joshw')).map((x, i) => el('button', { class: i ? '' : 'primary', style: { marginRight: '8px' }, onclick: () => { siteSel.value = x.id; siteSel.onchange(); if (x.how === 'window') openSite(); } }, x.how === 'window' ? `Open ${x.name}…` : `Look on ${x.name}`)))); return; }
      list.replaceChildren(...gs.map(row));
      prev.disabled = st.page <= 1 || st.busy; next.disabled = !st.next || st.busy; pageLbl.textContent = s.how === 'search' && st.total ? `Page ${st.page} of ${Math.max(1, Math.ceil(st.total / 100))} · ${S.count(st.total, 'game')}` : `Page ${st.page}`;
    };
    const load = async (fresh = false) => {
      const s = site(), ask = st.ask = {}; st.games = []; st.next = st.lost = false; st.total = 0; st.busy = s.how !== 'window';
      find.placeholder = s.how === 'search' ? 'Search by game or composer…' : 'Filter this page…';
      about.textContent = st.site === 'modland' ? (arcade ? 'Modland keeps the music files of NAOMI and Atomiswave games just as they are on the board. Type part of a name to find one.' : 'Modland keeps the music files just as they are in the games. Type part of a name to find one.') : st.site === 'zophar' ? (arcade ? 'Zophar has NAOMI games among its Dreamcast ones. ' : '') + 'Only the emulated music files are taken (NSF, SPC, VGM, PSF, DSF and the like) - the MP3 sets only when a game has nothing else.' : '';
      about.hidden = !about.textContent; draw(); if (s.how === 'window') { if (!st.now) msg.textContent = ''; return; } if (!st.now) msg.textContent = `Reading ${s.name}…${s.how === 'pages' ? ' (the first page can take a few seconds)' : ''}`;
      try { const r = await window.api.conSiteList(st.site, st.con, st.page, s.how === 'search' ? find.value.trim() : '', fresh === true, game && game.name); if (ask !== st.ask) return; st.games = r.games || []; st.next = !!r.next; st.total = r.total || 0; st.lost = !!game && r.match === 0; if (!st.now) msg.textContent = st.games.length ? '' : s.how === 'search' && find.value.trim() ? `Nothing called "${find.value.trim()}" there. Try fewer words, or another site.` : 'Nothing found on this page.'; }
      catch (x) { if (ask !== st.ask) return; msg.textContent = x.message; } st.busy = false; draw();
    };
    const pick = async () => {      // the sites for this console
      st.sites = []; try { const r = await window.api.conSitesFor(st.con); st.sites = r.sites || []; if (r.folder) note(r.folder); } catch (e) { msg.textContent = e.message; }
      const was = game ? '' : kept(arcade ? 'md.site.arcade' : 'md.site', ''); st.site = (st.sites.find(s => s.id === was) || st.sites[0] || { id: '' }).id; siteSel.replaceChildren(...st.sites.map(s => el('option', { value: s.id, selected: s.id === st.site }, s.name + (s.how === 'window' ? ' (opens in a window)' : '')))); st.page = 1; return load();
    };
    let wait = null; find.oninput = () => { if (site().how !== 'search') return draw(); clearTimeout(wait); wait = setTimeout(() => { st.page = 1; load(); }, 220); };
    conSel.onchange = () => { st.con = conSel.value; keep('md.con', st.con); find.value = ''; pick(); }; siteSel.onchange = () => { st.site = siteSel.value; if (!game) keep(arcade ? 'md.site.arcade' : 'md.site', st.site); st.page = 1; load(); };
    const dlg = S.modal(arcade ? game ? `Find music for ${game.title}` : 'Download music for NAOMI and Atomiswave games' : 'Download game music', [
      el('div', { class: 'dl-top' }, arcade ? null : el('label', {}, 'Console ', conSel), el('label', {}, 'Site ', siteSel), find), about, list, nav, msg, folderNote,
    ].filter(Boolean), [again, el('button', { onclick: async () => { const f = await window.api.conSiteFolder(st.con); if (f) note(f); } }, 'Download folder…'),
        el('button', { class: 'primary', onclick: () => dlg.close() }, 'Done')], { onClose: () => { st.closed = true; closed(st.came); if (!st.win && off) off(); } });      // (a site's own window can still be open, with more to come)
    if (!arcade) { const ok = await Promise.all(consoles.map(([k]) => window.api.conSitesFor(k).then(r => r.sites.length, () => 0))); consoles.forEach(([k], i) => { if (!ok[i]) { const o = [...conSel.options].find(o => o.value === k); if (o) o.remove(); } }); if (conSel.value) st.con = conSel.value; }
    await pick(); if (!find.hidden) find.focus();
  };
})(window.S);
