// Pictures from the web for Edit info (consoles and arcade): S.webImage.pick(query) opens a search over the dialog - results as
// thumbnails, one click takes it - with a box for pasting a picture's web address instead; S.webImage.dropTarget(el, onPath)
// lets a picture be dropped on a slot (a file, or one dragged from a browser). Either way the picture is saved on this
// computer first, and the slot gets that file, as if it had been chosen with Choose…
(() => {
  const S = window.S, el = S.el;
  const W = S.webImage = {
    // resolves to the saved file's path, or null if closed without choosing
    // rom: an arcade game's ROM set, which is as good as its name for looking it up; what: the kind of picture, in a word
    pick(query, { title = 'Find a picture on the web', platform = '', game = '', con = '', slot = '', rom = '', what = '' } = {}) {
      return new Promise(resolve => {
        let done = false;
        const finish = p => { if (done) return; done = true; root.remove(); window.removeEventListener('keydown', esc, true); resolve(p || null); };
        const esc = e => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); finish(null); } };
        const q = el('input', { value: query || '', placeholder: 'What to search for', style: { flex: 1 } });
        // where to look: the web (an image search), or the LaunchBox Games Database / TheGamesDB / The Cover Project / Games Database pictures
        // for the game (The Cover Project's scans are mostly whole wraps - back, spine and front in one - so Adjust… picks the part)
        let source = (() => { try { const v = localStorage.getItem('wiSource') || 'web'; return v === 'moby' ? 'coverproject' : v; } catch { return 'web'; } })();
        const places = [['web', 'Web'], ['screenscraper', 'ScreenScraper'], ['launchbox', 'LaunchBox'], ['arcadedb', 'Arcade Database'], ['tgdb', 'TheGamesDB'], ['coverproject', 'The Cover Project'], ['gamesdb', 'Games Database']].filter(([k]) => k === 'web' || (platform && (k !== 'arcadedb' || con === 'arcade'))); if (!places.some(([k]) => k === source)) source = 'web';
        const srcBtns = places.map(([k, n]) => el('button', { class: 'wi-src' + (k === source ? ' on' : ''), onclick: () => {
          source = k; try { localStorage.setItem('wiSource', k); } catch {} srcBtns.forEach(b => b.classList.toggle('on', b.dataset.k === k)); hint();
          if ([query, game, ''].includes(q.value.trim())) q.value = (k === 'web' ? query : game) || q.value; search(); }, 'data-k': k }, n));      // (what's been typed stays)
        const url = el('input', { placeholder: 'or paste a picture\'s web address (https://…)', style: { flex: 1 } });
        // (an arcade game: its ROM's name is as good as its title)
        const either = el('div', { class: 'note' }), hint = () => { either.hidden = !rom; either.replaceChildren(...(/^(screenscraper|launchbox|arcadedb)$/.test(source) ? ['Looked for by its ROM (', el('b', {}, rom + '.zip'), ') or by its name. You can type either one above.'] : ['A ROM name works above too (this one is ', el('b', {}, rom), ').'])); };
        const grid = el('div', { class: 'wi-grid' }), msg = el('div', { class: 'wi-msg note' }, 'Search, then click a picture to use it.');
        const take = async (u, from) => {
          msg.textContent = 'Getting the picture…'; root.classList.add('busy');
          try { finish(await window.api.webSaveImage(u, from)); }
          catch (e) { root.classList.remove('busy'); msg.textContent = 'Could not use that picture: ' + String(e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''); }
        };
        const search = async () => {
          const t = q.value.trim(); if (!t) return;
          grid.replaceChildren(); msg.textContent = 'Searching…';
          try {
            const res = await window.api.webImageSearch(t, { source, platform, con, slot, rom, what, own: t === (source === 'web' ? query : game), game: source === 'web' ? game : t });
            msg.textContent = res.length ? `${res.length} pictures - click one to use it` : 'Nothing found - try other words, or paste a picture\'s address below.';
            grid.replaceChildren(...res.map(r => el('button', { class: 'wi-cell', title: `${r.title || ''}${r.w ? `\n${r.w} × ${r.h}` : ''}\n${r.source || r.image}`, onclick: () => take(r.image, r.thumb) },
              el('img', { src: r.thumb }), r.w ? el('small', {}, `${r.w}×${r.h}`) : null)));
          } catch (e) { msg.textContent = 'The search did not work: ' + String(e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''); }
        };
        q.onkeydown = e => { if (e.key === 'Enter') search(); };
        url.onkeydown = e => { if (e.key === 'Enter' && url.value.trim()) take(url.value.trim()); };
        const root = el('div', { class: 'wi-back', onclick: e => { if (e.target === root) finish(null); } },
          el('div', { class: 'dlg wi-dlg' },
            el('div', { class: 'dlg-head' }, el('h3', {}, title), el('button', { onclick: () => finish(null) }, '✕')),
            el('div', { class: 'dlg-body' },
              el('div', { class: 'wi-row wi-srcs' }, el('span', { class: 'note' }, 'Look on:'), ...srcBtns),
              el('div', { class: 'wi-row' }, q, el('button', { class: 'primary', onclick: search }, 'Search')),
              either, msg, grid,
              el('div', { class: 'wi-row' }, url, el('button', { onclick: () => url.value.trim() && take(url.value.trim()) }, 'Use address')),
              el('div', { class: 'note' }, 'Or ', el('a', { href: '#', onclick: e => { e.preventDefault(); window.api.webOpenSearch(q.value.trim()); } }, 'search in your web browser'), ', then drag a picture into this window or copy its address into the box above.'))));
        document.body.append(root); window.addEventListener('keydown', esc, true);
        W.dropTarget(root, p => finish(p));
        hint(); if (source !== 'web' && game) q.value = game;
        if (q.value.trim()) search(); else q.focus();
      });
    },
    // drops on `target`: a picture file from disk, or a picture (its address) dragged from a web page
    dropTarget(target, onPath) {
      target.addEventListener('dragover', e => { e.preventDefault(); e.stopPropagation(); target.classList.add('wi-over'); });
      target.addEventListener('dragleave', () => target.classList.remove('wi-over'));
      target.addEventListener('drop', async e => {
        e.preventDefault(); e.stopPropagation(); target.classList.remove('wi-over');
        const dt = e.dataTransfer;
        for (const f of dt.files) { const p = window.api.pathForFile(f); if (p && /\.(png|jpe?g|webp|gif|bmp)$/i.test(p)) return onPath(p); }
        const html = dt.getData('text/html'), m = html && html.match(/<img[^>]+src=["']([^"']+)["']/i);
        const u = (m && m[1]) || (dt.getData('text/uri-list') || '').split(/\r?\n/).find(l => l && !l.startsWith('#')) || dt.getData('text/plain');
        if (!u || !/^(https?:|data:image\/)/i.test(u.trim())) return S.toast('Drop a picture, or a picture dragged from a web page');
        try { onPath(await window.api.webSaveImage(u.trim().replace(/&amp;/g, '&'))); } catch (x) { S.toast('Could not use that picture: ' + String(x.message || x).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')); }
      });
    }
  };
})();

// gameplay clips from the web: a search (the Internet Archive's films, and YouTube and the like through DuckDuckGo), or a pasted
// address; the chosen clip is downloaded and handed back as a file (yt-dlp does the ones that aren't plain video files)
(() => {
  const S = window.S, el = (...a) => S.el(...a);
  const fmt = s => s ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : '';
  S.webVideo = {
    pick(query, { title = 'Gameplay video - from the web', con = '', game = '', rom = '' } = {}) {
      return new Promise(resolve => {
        let dlg, done = false; const finish = v => { if (done) return; done = true; off && off(); offS && offS(); dlg.close(); resolve(v); };
        const q = el('input', { value: query, style: { flex: 1 }, onkeydown: e => { if (e.key === 'Enter') search(); } });
        const url = el('input', { placeholder: 'Or paste a video\'s address (YouTube, archive.org, a .mp4 link…)', style: { flex: 1 } });
        const list = el('div', { class: 'vid-list' }), msg = el('div', { class: 'note' });
        // the download's progress: what it's doing, how far (a moving stripe while that isn't known), size, speed, time left
        const pStage = el('b', {}, 'Downloading'), pPct = el('span', { class: 'vid-pct' }), pFill = el('div', { class: 'vid-fill' }), pDetail = el('small', {});
        const bar = el('div', { class: 'vid-prog' }, el('div', { class: 'vid-prog-top' }, pStage, pPct), el('div', { class: 'vid-bar' }, pFill), pDetail);
        const setBar = (f, info = {}) => { bar.hidden = false; if (info.stage) pStage.textContent = info.stage;
          const known = f >= 0 && f <= 1 && !(f === 0 && !info.detail); bar.classList.toggle('busy', !known);
          pFill.style.width = known ? (f * 100).toFixed(1) + '%' : ''; pPct.textContent = known ? Math.floor(f * 100) + '%' : '';
          pDetail.textContent = info.detail || ''; };
        const off = window.api.onWebVideoProgress ? window.api.onWebVideoProgress((f, info) => setBar(f, info)) : null;
        let dlMsg = ''; const offS = window.api.onWebVideoStatus ? window.api.onWebVideoStatus(t => { if (t) setBar(-1, { stage: t, detail: '' }); }) : null;
        const fetchIt = async (u, label) => {
          msg.textContent = dlMsg = `${label || u} - only the first 10 minutes of a YouTube clip are kept`; setBar(-1, { stage: 'Starting the download', detail: '' });
          list.classList.add('dl'); bar.scrollIntoView({ block: 'nearest' });
          try { const f = await window.api.webVideoGet(u); setBar(1, { stage: 'Done', detail: '' }); finish(f); } catch (e) { msg.textContent = e.message; bar.hidden = true; list.classList.remove('dl'); if (/yt-dlp/.test(e.message)) list.prepend(ytHelp()); }
        };
        const ytHelp = () => el('div', { class: 'note warn' }, 'YouTube clips download with yt-dlp, which is built in - it could not be got just now. Check the internet connection, or ', el('button', { onclick: async () => { const p = await window.api.webLocateYtdlp(); if (p) { msg.textContent = 'yt-dlp: ' + p; search(); } } }, 'show where a copy of yt-dlp is…'));
        // which site: all of them, or just one
        const SRC = [['all', 'All'], ['screenscraper', 'ScreenScraper'], ...(con === 'arcade' ? [['arcadedb', 'Arcade Database']] : []), ['youtube', 'YouTube'], ['archive', 'Internet Archive']];
        let only = (() => { try { return localStorage.getItem('vidSource') || 'all'; } catch { return 'all'; } })(); if (!SRC.some(x => x[0] === only)) only = 'all';
        const chips = el('div', { class: 'vid-src' }, ...SRC.map(([k, label]) => el('button', { class: k === only ? 'on' : '', 'data-k': k, onclick: () => { only = k; try { localStorage.setItem('vidSource', k); } catch {} for (const b of chips.children) b.classList.toggle('on', b.dataset.k === k); search(); } }, label)));
        const search = async () => {
          list.replaceChildren(); msg.textContent = only === 'all' ? 'Searching…' : `Searching ${SRC.find(x => x[0] === only)[1]}…`;
          try {
            const t = q.value.trim(), own = t === query, r = await window.api.webVideoSearch(t, { con, rom, own, only, what: 'gameplay', game: own ? game : t.replace(/\b(arcade\s+)?gameplay\b/ig, '').trim() });
            const skipped = only !== 'all' ? [] : [!r.sites.screenscraper && 'ScreenScraper', !r.sites.emumovies && 'EmuMovies'].filter(Boolean);
            msg.textContent = `${r.results.length} clips${r.ytdlp ? '' : ' (yt-dlp is fetched the first time a YouTube clip is used)'}`;
            if (skipped.length) list.append(el('div', { class: 'note' }, `To search ${skipped.join(' and ')} too, add your login in Settings > Consoles.`));
            if (r.errors && r.errors.length) list.append(el('div', { class: 'note warn' }, 'Not reached: ' + r.errors.join(' · ')));
            list.append(...r.results.map(v => el('div', { class: 'vid-row' + (v.canGet ? '' : ' off') },
              v.thumb ? el('img', { src: v.thumb }) : el('div', { class: 'vid-noimg' }),
              el('div', { class: 'vid-t' }, el('b', {}, v.title), el('small', {}, [v.source, fmt(v.seconds), v.size ? (v.size / 1048576).toFixed(v.size < 10485760 ? 1 : 0) + ' MB' : ''].filter(Boolean).join(' · '))),
              el('button', { onclick: () => window.api.webOpenPage(v.page) }, 'Watch'),
              el('button', { class: 'primary', disabled: !v.canGet, onclick: () => fetchIt(v.url, v.title) }, 'Use'))));
          } catch (e) { msg.textContent = e.message; }
        };
        bar.hidden = true;
        dlg = S.modal(title, [el('div', { class: 'vid-dlg' }, chips, el('div', { class: 'con-row2', style: { gap: '8px' } }, q, el('button', { onclick: search }, 'Search')),
          rom ? el('div', { class: 'note' }, 'ScreenScraper and Arcade Database look for its ROM (', el('b', {}, rom + '.zip'), ') or its name. Either one can be typed above.') : null,
          el('div', { class: 'con-row2', style: { gap: '8px', marginTop: '6px' } }, url, el('button', { onclick: () => url.value.trim() && fetchIt(url.value.trim()) }, 'Download')), msg, bar, list)],
          [el('button', { onclick: () => finish(null) }, 'Cancel')], { onClose: () => { if (!done) { done = true; off && off(); offS && offS(); resolve(null); } } });
        search();
      });
    },
  };
})();
