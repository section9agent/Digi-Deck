// Playlists of single pieces of game music, across games and systems - console tracks and arcade boards in one list if you like.
// Kept in userData/game-playlists.json (the library backup copies it). Each piece remembers its game (a console game's id, an
// arcade set's name) and the track (its place in a console game's list; an arcade piece's sound code), so playing a list plugs in
// each game in turn - switching between the console and arcade players when the next piece needs the other.
(() => {
  const S = window.S, el = (...a) => S.el(...a);
  const G = S.gpl = {
    data: null, active: null,     // active: { list id, pos }
    async load() { if (!this.data) { try { this.data = await window.api.gplLoad(); } catch { this.data = null; } if (!this.data || !Array.isArray(this.data.lists)) this.data = { lists: [] }; } return this.data; },
    async save() { try { await window.api.gplSave(this.data); } catch (e) { S.toast(e.message); } },
    list(id) { return (this.data && this.data.lists.find(l => l.id === id)) || null; },
    async create() { const name = await S.app.askName(''); if (!name) return null; const l = { id: Date.now().toString(36), name, items: [] }; this.data.lists.push(l); await this.save(); return l; },
    // the piece playing now in the console or arcade player, as a playlist item
    current() {
      const st = S.app.stage, g = st && st.game; if (!g) return null;
      if (S.app.mode === 'console') { const t = g.tracks[st.idx]; if (!t) return null; return { kind: 'console', game: g.id, track: st.idx, title: t.title, gameTitle: g.title, system: g.consoleLabel || g.console, length: t.length || 0 }; }
      if (S.app.mode === 'arcade') { const list = st.tracks(), t = st.modeSel.value === 'tracks' && list.length ? list[st.trackIdx % list.length] : null; if (!t) return null; return { kind: 'arcade', game: g.name, code: t.code, title: t.title || `Track ${st.trackIdx + 1}`, gameTitle: g.title, system: 'Arcade', length: t.secs || 0 }; }
      return null;
    },
    async addCurrent(listId) {
      const it = this.current(); if (!it) return S.toast('Play a track first');
      let l = listId === '+new' ? await this.create() : this.list(listId); if (!l) return;
      l.items.push(it); await this.save(); S.toast(`Added "${it.title}" to ${l.name}`); this.refresh();
    },
    async remove(l, i) { l.items.splice(i, 1); if (this.active && this.active.id === l.id && this.active.pos >= i) this.active.pos--; await this.save(); this.refresh(); },
    async move(l, i, d) { const j = i + d; if (j < 0 || j >= l.items.length) return; [l.items[i], l.items[j]] = [l.items[j], l.items[i]]; await this.save(); this.refresh(); },
    async drop(l) { if (!(await S.app.ask('Delete playlist', `Delete the playlist "${l.name}"? The music itself stays on the shelves.`, [['Cancel', false], ['Delete', true, true]]))) return; this.data.lists = this.data.lists.filter(x => x !== l); if (this.active && this.active.id === l.id) this.active = null; this.shown = null; await this.save(); this.refresh(); },
    refresh() { const st = S.app.stage; if (st && st.renderInfo) st.renderInfo(); },
    // play the list from a piece: plug in its game (in the player it needs) and play that track
    async play(l, pos) {
      const it = l.items[pos]; if (!it) { this.active = null; this.refresh(); return; }
      this.active = { id: l.id, pos };
      try {
        if (it.kind === 'console') {
          if (S.app.mode !== 'console') await S.app.setMode('console');
          const st = S.app.stage, g = (await window.api.conList()).find(z => z.id === it.game);
          if (!g) { S.toast(`"${it.gameTitle}" is no longer on the shelves - skipping`); return this.play(l, pos + 1); }
          if (st.game && st.game.id === g.id) st.playTrack(it.track); else await st.plug(g, it.track);
        } else {
          if (S.app.mode !== 'arcade') await S.app.setMode('arcade');
          const st = S.app.stage, g = await window.api.arcadeGame(it.game);
          if (!g) { S.toast(`"${it.gameTitle}" is no longer on the shelves - skipping`); return this.play(l, pos + 1); }
          if (!st.game || st.game.name !== g.name) await st.plug(g, { quiet: true });
          await st.readSound(); const i = st.tracks().findIndex(t => t.code === it.code);
          if (i < 0) { S.toast(`That piece of "${it.gameTitle}" wasn't found - skipping`); return this.play(l, pos + 1); }
          st.playTrack(i);
        }
      } catch (e) { S.toast(e.message); }
      this.refresh();
    },
    // a piece ended in either player: on to the next in the playing list (returns false when no list is playing)
    onEnded() {
      if (!this.active) return false; const l = this.list(this.active.id); if (!l) { this.active = null; return false; }
      const next = this.active.pos + 1; if (next >= l.items.length) { this.active = null; this.refresh(); return false; }
      setTimeout(() => this.play(l, next), 600); return true;
    },
    stopList() { this.active = null; this.refresh(); },
    // the Playlists part of the side panel (under the console's or the board's track list)
    section() {
      if (!this.data) { this.load().then(() => this.refresh()); return el('div'); }
      const lists = this.data.lists, l = this.list(this.shown) || (this.active && this.list(this.active.id)) || null;
      const pick = el('select', { onchange: e => { this.shown = e.target.value || null; this.refresh(); } }, el('option', { value: '' }, lists.length ? 'Show a playlist…' : 'No playlists yet'), ...lists.map(x => el('option', { value: x.id, selected: l === x }, `${x.name} (${x.items.length})`)));
      const add = el('select', { title: 'Add the piece playing now to a playlist', onchange: e => { const v = e.target.value; e.target.value = ''; if (v) this.addCurrent(v); } }, el('option', { value: '' }, '+ Add this track to…'), ...lists.map(x => el('option', { value: x.id }, x.name)), el('option', { value: '+new' }, 'A new playlist…'));
      const out = el('div', { class: 'gpl' }, el('div', { class: 'sec' }, 'Playlists'), el('div', { class: 'gpl-row' }, add), el('div', { class: 'gpl-row' }, pick));
      if (l) {
        const playing = this.active && this.active.id === l.id ? this.active.pos : -1;
        out.append(el('div', { class: 'gpl-row' }, el('button', { class: 'primary', onclick: () => this.play(l, 0), disabled: !l.items.length }, 'Play'), playing >= 0 ? el('button', { onclick: () => this.stopList() }, 'Stop the list') : '', el('button', { onclick: () => this.drop(l) }, 'Delete')),
          el('div', { class: 'arc-tracks gpl-items' }, ...l.items.map((it, i) => el('div', { class: 'arc-track' + (i === playing ? ' on' : '') },
            el('span', { class: 'n' }, String(i + 1).padStart(2, '0')),
            el('span', { class: 't', onclick: () => this.play(l, i), title: 'Play from here' }, it.title, el('small', {}, `${it.gameTitle} · ${it.system}`)),
            el('span', { class: 'gpl-ops' }, el('button', { title: 'Up', onclick: () => this.move(l, i, -1) }, '▲'), el('button', { title: 'Down', onclick: () => this.move(l, i, 1) }, '▼'), el('button', { title: 'Take it out of the list', onclick: () => this.remove(l, i) }, '✕'))))));
      }
      return out;
    },
  };
})();
