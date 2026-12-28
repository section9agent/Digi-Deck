// The window of a long download job that goes on in the background (Get art and Get videos, on the console shelves and on the arcade's):
// how things stand, a few choices, Start and Stop, how it's getting on, and at the end what wasn't found. The job itself
// runs in the main process: this window can be closed and opened again meanwhile.
(function (S) {
  const el = (...a) => S.el(...a);
  S.bytes = n => n >= 1073741824 ? (n / 1073741824).toFixed(1) + ' GB' : n < 104858 ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / 1048576).toFixed(n < 10485760 ? 1 : 0) + ' MB';
  S.count = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const open = new Set(), mins = s => s < 90 ? 'about a minute left' : s < 5400 ? `about ${Math.round(s / 60)} minutes left` : `about ${(s / 3600).toFixed(1)} hours left`;
  const kept = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v === '1'; } catch { return d; } }, keep = (k, v) => { try { localStorage.setItem(k, v ? '1' : '0'); } catch {} };
  // the credit Arcade Database asks for, wherever it's used
  S.adbCredit = () => el('p', { class: 'note' }, 'Scraping using ', el('a', { href: '#', onclick: e => { e.preventDefault(); window.api.webOpenPage('https://adb.arcadeitalia.net/'); } }, 'Arcade Database'), ' by motoschifo.');
  S.fetchJob = {
    isOpen: id => open.has(id),
    // o: id, title, intro; options [{ key, label, on }]; counts(st): how things stand; idle(st): nothing to start for; soFar(p) and got(r): what
    // has come, in words; missing(r): its heading; row(m): { title, sub, button, find(row) } for each game something wasn't found for;
    // onError(message): what to add under an error; credit: Arcade Database is one of the places looked in
    async window(o) {
      if (open.has(o.id)) return; open.add(o.id);
      let st; try { st = await window.api.fetchState(o.id); } catch (e) { open.delete(o.id); return S.toast(e.message); }
      const counts = el('p', {}), body = el('div', { class: 'vb' }), go = el('button', { class: 'primary' });
      const boxes = o.options.map(x => { const c = el('input', { type: 'checkbox', checked: x.keep === false ? !!x.on : kept(`fetch.${o.id}.${x.key}`, x.on !== false), onchange: () => { if (x.keep !== false) keep(`fetch.${o.id}.${x.key}`, c.checked); draw(); } }); return { ...x, c }; });
      const picked = () => Object.fromEntries(boxes.map(b => [b.key, b.c.checked]));
      // how it's getting on
      const pTop = el('b', {}), pPct = el('span', { class: 'vid-pct' }), pFill = el('div', { class: 'vid-fill' }), pNow = el('small', {}), pSum = el('small', {});
      const bar = el('div', { class: 'vid-prog', hidden: true }, el('div', { class: 'vid-prog-top' }, pTop, pPct), el('div', { class: 'vid-bar' }, pFill), pNow, pSum);
      const show = p => {
        if (!p) return; const f = p.total ? (p.done + (p.f > 0 && p.title ? p.f * 0.9 : 0)) / p.total : 0;
        pTop.textContent = p.total ? `Game ${Math.min(p.total, p.done + 1)} of ${p.total}` : 'Starting…'; pPct.textContent = Math.floor(f * 100) + '%'; pFill.style.width = (f * 100).toFixed(1) + '%';
        pNow.textContent = (p.title ? `${p.title}${p.console ? ` (${p.console})` : ''}${p.what ? ': ' : ''}` : '') + (p.what || '') + (p.detail ? ' · ' + p.detail : !p.title && p.f > 0 ? ` · ${Math.floor(p.f * 100)}%` : '');
        pSum.textContent = [`${o.soFar(p)} so far${p.bytes ? ', ' + S.bytes(p.bytes) : ''}`, p.bytes && p.done > 9 && p.total - p.done > 9 ? `about ${S.bytes(p.bytes / p.done * p.total)} in all` : '', p.left > 20 ? mins(p.left) : ''].filter(Boolean).join(' · ');
      };
      const result = r => {
        if (!r) return []; if (r.error) return [el('p', { class: 'note warn' }, r.error), ...(o.onError ? o.onError(r.error) : [])];
        if (!r.total) return [el('p', {}, o.nothing || 'Nothing was missing.')];
        const out = [el('p', {}, `${r.stopped ? 'Stopped' : r.note ? 'Stopped early' : 'Done'}: ${o.got(r)}.${r.left > 0 ? ` ${S.count(r.left, 'game')} still to look for: Start goes on from there.` : ''}`)];
        for (const n of [r.note, r.webNote]) if (n) out.push(el('p', { class: 'note warn' }, n));
        if (r.missing.length) out.push(el('p', { class: 'note' }, o.missing(r)), el('div', { class: 'dl-list vb-miss' }, ...r.missing.map(m => { const x = o.row(m), row = el('div', { class: 'dl-row' }, el('span', { class: 't' }, x.title, el('small', {}, ' ' + x.sub)), el('button', { onclick: () => x.find(row) }, x.button)); return row; })));
        return out;
      };
      const draw = () => {
        counts.textContent = o.counts(st); go.textContent = st.running ? 'Stop' : 'Start'; go.className = st.running ? 'danger' : 'primary'; go.disabled = !st.running && !!(o.idle && o.idle(st, picked()));
        for (const b of boxes) b.c.disabled = st.running; bar.hidden = !st.running; if (st.running) show(st.at); body.replaceChildren(...(st.running ? [] : result(st.last)));
      };
      go.onclick = async () => {
        if (st.running) { go.disabled = true; go.textContent = 'Stopping…'; await window.api.fetchStop(o.id); return; }
        try { pTop.textContent = 'Starting…'; pPct.textContent = pNow.textContent = pSum.textContent = ''; pFill.style.width = '0'; await window.api.fetchStart(o.id, picked()); st = { ...st, running: true, at: null, last: null }; draw(); } catch (e) { S.toast(e.message); }
      };
      const off = window.api.onFetchProgress(o.id, async p => { if (p.end) { try { st = await window.api.fetchState(o.id); } catch {} draw(); } else if (p.what !== undefined) show(p); });
      const dlg = S.modal(o.title, [el('p', {}, o.intro), counts, ...boxes.map(b => el('label', { class: 'vb-opt' }, b.c, ' ' + b.label)), bar, body,
        el('p', { class: 'note' }, 'You can close this window and keep using Digi-Deck: it goes on in the background, and keeps the computer awake until it\'s done.'), o.credit ? S.adbCredit() : null].filter(Boolean),
      [go, el('button', { onclick: () => dlg.close() }, 'Close')], { onClose: () => { open.delete(o.id); off(); } });
      draw();
    },
    // outside that window: a line on the shelves while it works (`line` gives where), and a word when it's done
    watch(id, name, line, { onPiece, onEnd } = {}) {
      if (!window.api.onFetchProgress) return;
      window.api.onFetchProgress(id, p => {
        const s = line(), on = s && s.isConnected;
        if (p.end) { if (on) s.textContent = s.title = ''; if (!open.has(id)) S.toast(p.end.error ? `${name}: ${p.end.error}` : `${name}: ${p.end.stopped ? 'stopped' : p.end.note ? 'stopped early - ' + p.end.note : 'done'}`); if (onEnd) onEnd(p.end); return; }
        if (p.what === undefined) { if (onPiece) onPiece(p); return; }
        if (on) s.title = s.textContent = `${name} ${p.done} / ${p.total}${p.title ? ': ' + p.title : ''}`;
      });
    }
  };
})(window.S);
