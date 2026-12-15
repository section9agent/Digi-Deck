// The mixtape recorder. The cassette deck can record: from any other deck it sits underneath the deck that is playing (the
// "dock") and records what that deck plays; in the cassette deck's own window it records its AUX input - the whole system's
// sound, or one application (Windows). Recording is in real time, onto a C90 (45 minutes a side), as it is heard: the deck's
// own sound (crackle, wow, the needle going down) goes onto the tape too. Pausing the deck that is playing pauses the tape
// with it, and playing again carries on with no gap - a "pause tape", made the way they were made off the radio.
// When a side fills up mid-song the recording stops and the source pauses, ready to flip and carry on. Each song recorded
// from a Digi-Deck deck becomes a track of the mixtape; on Eject it is saved to the cassette shelf with its own label and
// a hand-written J-card listing the songs.
(function (S) {
  const SIDE_SECS = 45 * 60;
  const el = S.el;

  const R = S.rec = {
    open: false, stage: null, dock: null, state: 'stop', side: 'A', input: 'deck', app: null,
    tape: null, pos: { A: 0, B: 0 }, marks: { A: [], B: [] }, takes: { A: 0, B: 0 }, full: { A: false, B: false },
    lvl: [-90, -90]
  };

  // ---------------------------------------------------------------- audio: what is recorded
  let ctx = null, bus = null, dest = null, an = [], abufs = [], comp = null, srcNode = null, auxStream = null, appNext = 0, mr = null, mrSide = null, writing = Promise.resolve();
  function graph() {
    if (bus) return true;
    if (!S.meter.ensure()) return false;
    ctx = S.meter.ctx; bus = ctx.createGain(); dest = ctx.createMediaStreamDestination(); bus.connect(dest);
    const split = ctx.createChannelSplitter(2); bus.connect(split);
    for (let i = 0; i < 2; i++) { const a = ctx.createAnalyser(); a.fftSize = 1024; a.smoothingTimeConstant = 0; split.connect(a, i); an.push(a); abufs.push(new Float32Array(1024)); }
    comp = ctx.createGain(); comp.connect(bus);
    return true;
  }
  // the deck's volume knob comes before the recorder's tap: undo it, so the tape gets the same level whatever the volume
  function setComp() { if (comp) comp.gain.setTargetAtTime(R.input === 'deck' ? 1 / Math.max(0.03, S.app.audio.volume) : 1, ctx.currentTime, 0.05); }
  async function connectInput() {
    graph();
    if (srcNode) { try { srcNode.disconnect(); } catch {} srcNode = null; }
    if (auxStream) { auxStream.getTracks().forEach(t => t.stop()); auxStream = null; }
    window.api.recAppStop().catch(() => {});
    if (R.input === 'deck') {
      const extEng = S.app.mode === 'arcade' ? S.arcadeEngine : S.app.mode === 'console' ? S.consoleEngine : null;
      if (extEng) { srcNode = ctx.createMediaStreamSource(extEng.recStream()); srcNode.connect(comp); }
      else if (S.meter.out) { S.meter.attach(S.app.audio); const tap = S.meter.out; tap.connect(comp); srcNode = { disconnect: () => tap.disconnect(comp) }; }
    } else if (R.input === 'system') {
      auxStream = await systemAudio();
      srcNode = ctx.createMediaStreamSource(auxStream); srcNode.connect(comp);
    } else if (R.input === 'line') {
      // LINE IN: an input on this computer - a line-in socket, a USB audio interface, a turntable or tape deck through one, or
      // a microphone - taken as it is (no echo cancelling, noise suppression or automatic level), at the level set in its dialog
      const L = R.line || {};
      auxStream = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: L.deviceId ? { exact: L.deviceId } : undefined, channelCount: { ideal: 2 }, echoCancellation: false, noiseSuppression: false, autoGainControl: false, sampleRate: { ideal: 48000 } } })
        .catch(e => { throw new Error(/NotFound|Overconstrained/.test(e.name) ? `The input "${L.label || 'line in'}" isn't connected any more - pick it again on the INPUT knob` : /NotAllowed|Security/.test(e.name) ? 'This computer won\'t let Digi-Deck use its audio input (check the microphone privacy settings)' : 'Line in: ' + e.message); });
      const src = ctx.createMediaStreamSource(auxStream), gain = ctx.createGain(); gain.gain.value = Math.pow(10, (L.gainDb || 0) / 20);
      src.connect(gain); gain.connect(comp);
      // hearing it: what comes in isn't otherwise heard (unlike the system's or an application's sound), so it is played out too,
      // unless that's turned off (a microphone near the speakers would howl)
      let mon = null; if (L.monitor !== false) { mon = ctx.createGain(); mon.gain.value = 1; gain.connect(mon); mon.connect(ctx.destination); }
      R.lineGain = gain; R.lineMon = mon;
      srcNode = { disconnect: () => { try { src.disconnect(); gain.disconnect(); mon && mon.disconnect(); } catch {} R.lineGain = R.lineMon = null; } };
    } else if (R.input === 'app' && R.app) {
      appNext = 0;
      window.api.onRecPcm(feedPcm);
      window.api.onRecPcmEnd(err => { if (R.input === 'app') { S.toast(err ? 'AUX: ' + err : `${R.app.name} closed`); if (R.state === 'rec' || R.state === 'hold') R.pause(); } });
      await window.api.recAppStart(R.app.pid);
    }
    setComp();
  }
  // the whole system's sound: Windows (and macOS 13+) through the screen-capture loopback; Linux through the PulseAudio /
  // PipeWire "Monitor of ..." input
  async function systemAudio() {
    try {
      const s = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      s.getVideoTracks().forEach(t => t.stop());
      if (s.getAudioTracks().length) return new MediaStream(s.getAudioTracks());
    } catch (e) { console.warn('system audio loopback', e); }
    const devs = await navigator.mediaDevices.enumerateDevices().catch(() => []);
    const mon = devs.find(d => d.kind === 'audioinput' && /monitor/i.test(d.label));
    if (mon) return navigator.mediaDevices.getUserMedia({ audio: { deviceId: { exact: mon.deviceId }, echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    throw new Error('This system doesn\'t let Digi-Deck hear its sound output');
  }
  // one application's sound, arriving from the main process as 48 kHz stereo 16-bit PCM
  function feedPcm(d) {
    if (!ctx || R.input !== 'app') return;
    const b = d instanceof Uint8Array ? d : new Uint8Array(d), n = Math.floor(b.byteLength / 4); if (!n) return;
    const v = new Int16Array(b.buffer, b.byteOffset, n * 2), buf = ctx.createBuffer(2, n, 48000), L = buf.getChannelData(0), Rr = buf.getChannelData(1);
    for (let i = 0; i < n; i++) { L[i] = v[i * 2] / 32768; Rr[i] = v[i * 2 + 1] / 32768; }
    const s = ctx.createBufferSource(); s.buffer = buf; s.connect(comp);
    const now = ctx.currentTime; if (appNext < now + 0.05 || appNext > now + 1) appNext = now + 0.15;
    s.start(appNext); appNext += n / 48000;
  }
  R.levels = () => {
    if (!an.length) return null;
    return an.map((a, i) => { a.getFloatTimeDomainData(abufs[i]); let pk = 0, sum = 0; for (const v of abufs[i]) { const x = Math.abs(v); if (x > pk) pk = x; sum += v * v; } return 20 * Math.log10(Math.max(1e-5, pk * 0.5 + Math.sqrt(sum / abufs[i].length) * 0.9)); });
  };

  // ---------------------------------------------------------------- the recording
  function recorder() {
    if (mr && mrSide === R.side) return mr;
    const side = R.side, take = R.takes[side]++, id = R.tape.id;
    const type = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/webm'].find(t => MediaRecorder.isTypeSupported(t));
    mr = new MediaRecorder(dest.stream, { mimeType: type, audioBitsPerSecond: 192000 }); mrSide = side;
    mr.ondataavailable = e => { if (e.data && e.data.size) { const blob = e.data; writing = writing.then(async () => window.api.recWrite(id, side, take, new Uint8Array(await blob.arrayBuffer()))).catch(err => console.error('rec write', err)); } };
    mr.start(1000);
    return mr;
  }
  function closeRecorder() {
    if (!mr) return Promise.resolve();
    const m = mr; mr = null; mrSide = null;
    return new Promise(res => { m.onstop = () => setTimeout(() => writing.then(res), 50); try { m.stop(); } catch { res(); } });
  }
  // what is playing now, for the track list
  function nowPlaying() {
    if (R.input === 'system') return { key: 'system', title: 'AUX - System audio', artist: '' };
    if (R.input === 'line') return { key: 'line', title: `LINE IN${R.line && R.line.label ? ' - ' + R.line.label : ''}`, artist: '' };
    if (R.input === 'app') return { key: 'app' + (R.app && R.app.pid), title: `AUX - ${R.app ? R.app.title || R.app.name : 'Application'}`, artist: '' };
    const A = S.app;
    if (A.mode === 'console') { const st = A.stage, g = st && st.game, t = g && g.tracks[st.idx]; return g ? { key: g.id + ':' + st.idx, title: t ? t.title : g.title, artist: g.artist || g.title } : null; }
    if (A.mode === 'arcade') { const st = A.stage, g = st && st.game, t = st && st.curTrack && st.curTrack(); return g ? { key: g.name + ':' + (t ? t.code : 'game'), title: t ? (t.title || `${g.title} - track ${t.code}`) : g.title, artist: g.maker || '' } : null; }
    const t = A.album && A.cur >= 0 ? A.album.tracks[A.cur] : null;
    return t ? { key: (A.album.id || A.album.key || '') + ':' + A.cur, title: t.title || 'Untitled', artist: t.artist || A.album.artist || '' } : null;
  }
  function mark() {
    const np = nowPlaying(); if (!np) return;
    const list = R.marks[R.side], last = list[list.length - 1];
    if (last && last.key === np.key) return;
    list.push({ t: R.pos[R.side], key: np.key, title: np.title, artist: np.artist });
  }
  R.record = async () => {
    if (!R.open) return;
    if (R.full[R.side]) { S.toast(`Side ${R.side} is full - flip the tape`); return; }
    if (R.input === 'deck' && S.app.mode === 'cassette') { R.input = 'system'; }
    try { if (!R.connected) { await connectInput(); R.connected = true; } } catch (e) { S.toast(e.message); return; }
    if (R.input === 'deck' && S.app.audio.volume < 0.02 && S.app.mode !== 'arcade' && S.app.mode !== 'console') S.toast('The volume is all the way down - turn it up a little so there is something to record');
    if (!R.tape.id) R.tape.id = await window.api.recBegin();
    const m = recorder(); if (m.state === 'paused') m.resume();
    R.state = 'rec'; mark();
  };
  R.pause = () => {
    if (R.state === 'rec' || R.state === 'hold') { if (mr && mr.state === 'recording') mr.pause(); R.state = 'pause'; }
    else if (R.state === 'pause') R.record();
  };
  // is the deck being recorded playing right now? (paused, stopped, loading or between songs = no)
  function sourcePlaying() {
    if (R.input !== 'deck') return true;
    if (S.app.mode === 'arcade' || S.app.mode === 'console') { const e = S.app.mode === 'arcade' ? S.arcadeEngine : S.consoleEngine; return !!(e && e.playing && !e.wait); }
    const a = S.app.audio; return !!(a && !a.paused && !a.ended && a.readyState > 2);
  }
  R.stop = () => { if (mr && mr.state === 'recording') mr.pause(); R.state = 'stop'; };
  // the tape is full: stop, and pause what is playing so nothing is lost while the tape is turned over
  function sideFull() {
    R.stop(); R.full[R.side] = true;
    if (R.input === 'deck') { if (S.app.mode === 'arcade' || S.app.mode === 'console') { const e = S.app.mode === 'arcade' ? S.arcadeEngine : S.consoleEngine; e && e.pause && e.pause(); } else if (!S.app.audio.paused) S.app.togglePlay(); }
    S.toast(R.side === 'A' || R.side === 'C' ? `Side ${R.side} is full (45 minutes) - flip the tape to carry on` : `Side ${R.side} is full - the tape is used up. Eject to save it.`);
  }
  R.flip = async () => {
    if (!R.open || R.stage.busy) return;
    const was = R.state; R.stop(); await closeRecorder();
    const to = S.partnerSide(R.side); await R.stage.flipTo(to); R.side = to;
    if (was === 'rec' && !R.full[to]) { await R.record(); }
  };
  // Eject: the tape is saved to the cassette shelf (or thrown away if nothing was recorded)
  R.eject = async () => {
    if (!R.open) return;
    R.stop(); await closeRecorder(); await window.api.recAppStop().catch(() => {});
    const used = ['A', 'B'].filter(s => R.pos[s] > R.base[s] + 1);
    if (!used.length) { if (R.tape.id && !R.tape.album) window.api.recDiscard(R.tape.id); R.close(); return; }      // nothing new: an old mixtape stays as it was
    const name = await askTitle(R.tape.title); if (name === null) return;       // cancelled: keep recording
    S.toast('Saving the mixtape…');
    try {
      const old = R.tape.album ? R.tape.album.tracks || [] : [];
      const sides = {}; for (const s of ['A', 'B']) sides[s] = { takes: R.takes[s], dur: R.pos[s] - R.base[s], first: old.filter(t => (t.side || 'A') === s).length,
        marks: R.marks[s].map(({ t, title, artist }) => ({ t: Math.max(0, t - R.base[s]), title, artist })) };
      const r = await window.api.recFinish(R.tape.id, sides);
      const album = await saveMixtape(name, r.tracks);
      R.close(); S.toast(`"${album.title}" is on the cassette shelf`);
    } catch (e) { console.error(e); S.toast('The mixtape couldn\'t be saved: ' + e.message); }
  };
  function askTitle(def) {
    return new Promise(res => {
      let done = false;
      const inp = el('input', { value: def, style: { width: '100%' }, onkeydown: e => { if (e.key === 'Enter') ok(); } });
      const ok = () => { done = true; dlg.close(); res(inp.value.trim() || def); };
      const dlg = S.modal('Name the mixtape', [el('label', {}, 'Title', inp), el('p', { class: 'note' }, 'It goes on the cassette shelf with its own label and a hand-written J-card listing the songs.')],
        [el('button', { onclick: () => { done = true; dlg.close(); res(null); } }, 'Keep recording'), el('button', { class: 'primary', onclick: ok }, 'Save')], { narrow: true, onClose: () => { if (!done) res(null); } });
      setTimeout(() => { inp.focus(); inp.select(); }, 50);
    });
  }
  async function saveMixtape(title, fresh) {
    // adding to a mixtape: its songs so far, then the new ones, side by side
    const old = R.tape.album ? (R.tape.album.tracks || []) : [];
    const tracks = ['A', 'B'].flatMap(s => [...old.filter(t => (t.side || 'A') === s), ...fresh.filter(t => t.side === s)]);
    const date = new Date(), artists = [...new Set(tracks.map(t => t.artist).filter(Boolean))];
    const album = { ...(R.tape.album || {}), kind: 'set', title, artist: artists.length === 1 ? artists[0] : 'Various Artists', year: (R.tape.album && R.tape.album.year) || String(date.getFullYear()), label: 'Digi-Deck mixtape', release_type: 'mixtape',
      color: R.tape.color, is_generic: 0, sides: 2, side_minutes: 45, key: 'mixtape:' + R.tape.id, tracks };
    // its own paper labels and a hand-written J-card with the track list (new file names, so nothing shows a stale copy)
    const v = Date.now().toString(36);
    for (const s of ['A', 'B']) album['label_' + s.toLowerCase()] = await window.api.artSaveData(S.mixtapeArt.label(album, s).toDataURL('image/png'), `mixtape-${R.tape.id}-label-${s}-${v}.png`, 'cassette');
    album.jcard = await window.api.artSaveData(S.mixtapeArt.jcard(album).toDataURL('image/png'), `mixtape-${R.tape.id}-jcard-${v}.png`, 'cassette');
    return window.api.librarySave('cassette', album);
  }
  // how much room a mixtape has left on each side (seconds)
  R.spaceLeft = a => { const used = s => (a.tracks || []).filter(t => (t.side || 'A') === s).reduce((n, t) => n + (t.duration || 0), 0); return { A: Math.max(0, SIDE_SECS - used('A')), B: Math.max(0, SIDE_SECS - used('B')) }; };
  R.hasSpace = a => { const l = R.spaceLeft(a); return l.A >= 10 || l.B >= 10; };

  // ---------------------------------------------------------------- the dock (the cassette deck under the playing deck)
  R.toggle = () => (R.open ? R.eject() : R.chooseTape());
  // the Record button: a new blank tape, or one of the mixtapes that still has room on it
  R.chooseTape = async () => {
    let rows = []; try { rows = (await window.api.libraryList('cassette')).filter(a => a.release_type === 'mixtape'); } catch {}
    const open = []; for (const r of rows) { const a = await window.api.libraryLoad('cassette', r.id).catch(() => null); if (a && R.hasSpace(a)) open.push(a); }
    if (!open.length) return R.openDock();
    const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
    const pick = await new Promise(res => {
      let done = false; const go = v => { done = true; dlg.close(); res(v); };
      const dlg = S.modal('Record a mixtape', [el('div', { class: 'rec-apps' },
        el('button', { onclick: () => go('new') }, el('b', {}, '● A new blank tape'), el('span', {}, 'C-90: 45 minutes a side')),
        ...open.map(a => { const l = R.spaceLeft(a); return el('button', { onclick: () => go(a) }, el('b', {}, '+ Add to "' + (a.title || 'Mixtape') + '"'), el('span', {}, `${(a.tracks || []).length} song${(a.tracks || []).length === 1 ? '' : 's'} · room left: side A ${fmt(l.A)}, side B ${fmt(l.B)}`)); }))],
        [el('button', { onclick: () => go(null) }, 'Cancel')], { onClose: () => { if (!done) res(null); } });
    });
    if (pick === 'new') return R.openDock();
    if (pick) return R.openDock(pick);
  };
  // album: an existing mixtape to carry on recording onto (where its sides end)
  R.openDock = async (album) => {
    if (R.open) return;
    if (!graph()) { S.toast('Recording needs Web Audio, which isn\'t available here'); return; }
    const A = S.app;
    R.open = true; R.state = 'stop'; R.side = 'A'; R.pos = { A: 0, B: 0 }; R.base = { A: 0, B: 0 }; R.marks = { A: [], B: [] }; R.takes = { A: 0, B: 0 }; R.full = { A: false, B: false }; R.connected = false;
    R.input = A.mode === 'cassette' ? 'system' : 'deck'; R.app = null;
    const d = new Date();
    R.tape = { id: null, title: `Mixtape ${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`, color: 'clear' };
    if (album) {
      const left = R.spaceLeft(album);
      R.tape = { id: String(album.key || '').replace(/^mixtape:/, '') || null, title: album.title || R.tape.title, color: album.color || 'clear', album };
      for (const s of ['A', 'B']) { R.base[s] = R.pos[s] = SIDE_SECS - left[s]; R.full[s] = left[s] < 10; }
      R.side = R.full.A ? 'B' : 'A';
      if (!R.tape.id) R.tape.id = await window.api.recBegin();
    }
    R.dock = el('section', { id: 'recDock', class: 'rec-dock' + (A.mode === 'cassette' ? ' full' : '') });
    document.querySelector('#stage').after(R.dock);
    document.body.classList.add('recording-open');
    R.stage = new S.stages.cassette(R.dock, { recorder: R });
    await R.stage.setAlbum(blankTape());
    R.stage.layout(); A.stage && A.stage.layout && A.stage.layout();
    if (R.side !== 'A' && R.stage.flipTo) await R.stage.flipTo(R.side);
    if (album) S.toast(`Carrying on "${R.tape.title}" at side ${R.side}, ${Math.floor(R.pos[R.side] / 60)}:${String(Math.floor(R.pos[R.side] % 60)).padStart(2, '0')}`);
    document.querySelector('#btnRec').classList.add('on');
  };
  R.close = () => {
    R.open = false; R.state = 'stop'; closeRecorder();
    if (srcNode) { try { srcNode.disconnect(); } catch {} srcNode = null; }
    if (auxStream) { auxStream.getTracks().forEach(t => t.stop()); auxStream = null; }
    window.api.recAppStop().catch(() => {});
    if (R.stage) R.stage.destroy(); R.stage = null;
    if (R.dock) R.dock.remove(); R.dock = null;
    document.body.classList.remove('recording-open');
    document.querySelector('#btnRec').classList.remove('on');
    const A = S.app; A.stage && A.stage.layout && A.stage.layout();
  };
  // an empty C90: two 45-minute sides
  function blankTape() {
    const t = { id: 0, title: R.tape.title, artist: '', kind: 'set', release_type: 'mixtape', color: R.tape.color, blank: !R.tape.album,
      tracks: [{ title: '', side: 'A', duration: SIDE_SECS }, { title: '', side: 'B', duration: SIDE_SECS }] };
    t.label_a = S.mixtapeArt.label(t, 'A').toDataURL('image/png'); t.label_b = S.mixtapeArt.label(t, 'B').toDataURL('image/png');     // its own printed labels
    if (R.tape.album) { t.artist = R.tape.album.artist || ''; if (R.tape.album.label_a) t.label_a = R.tape.album.label_a; if (R.tape.album.label_b) t.label_b = R.tape.album.label_b; }   // carrying on: the tape's own labels
    return t;
  }
  // the deck's mode changed underneath: the recorder follows (cassette deck: AUX only)
  R.modeChanged = () => {
    if (!R.open) return;
    R.dock.classList.toggle('full', S.app.mode === 'cassette');
    if (S.app.mode === 'cassette' && R.input === 'deck') { R.input = 'system'; R.connected = false; if (R.state === 'rec' || R.state === 'hold') R.stop(); }
    else if (R.input === 'deck') { R.connected = false; if (R.state === 'rec' || R.state === 'hold') { connectInput().catch(e => S.toast(e.message)); R.connected = true; } }
    R.stage && R.stage.layout();
  };
  // LINE IN: which input, how loud, and whether to hear it. The inputs' names are only given once Digi-Deck may use one, so it asks
  // for the default input first (and lets it go again straight away).
  try { R.line = JSON.parse(localStorage.getItem('recLine') || 'null'); } catch {}
  R.pickLine = async () => {
    let devs = [];
    try { const s = await navigator.mediaDevices.getUserMedia({ audio: true }); s.getTracks().forEach(t => t.stop()); } catch (e) { S.toast(/NotAllowed|Security/.test(e.name) ? 'This computer won\'t let Digi-Deck use its audio inputs (check the microphone privacy settings)' : 'No audio input found - plug one in, then try again'); return null; }
    devs = (await navigator.mediaDevices.enumerateDevices().catch(() => [])).filter(d => d.kind === 'audioinput' && d.deviceId !== 'communications');
    if (!devs.length) { S.toast('No audio input found - plug one in, then try again'); return null; }
    const cur = R.line || {}, name = d => d.deviceId === 'default' ? `Default input${d.label ? ' - ' + d.label.replace(/^Default - /, '') : ''}` : d.label || 'Audio input';
    let chosen = devs.find(d => d.deviceId === cur.deviceId) || devs.find(d => /line|stereo mix|aux|usb|interface/i.test(d.label) && !/monitor/i.test(d.label)) || devs[0];
    const list = el('div', { class: 'rec-apps' });
    const meterBar = el('i'), meter = el('div', { class: 'line-meter' }, meterBar), dbOut = el('span', { class: 'note' });
    const gain = el('input', { type: 'range', min: -18, max: 18, step: 1, value: cur.gainDb || 0 }), gainOut = el('b', {}, '');
    const mon = el('input', { type: 'checkbox', checked: cur.monitor !== false });
    // a live level for the input picked, so the level can be set before recording
    let test = null, tctx = null, tan = null, tg = null, raf = 0;
    const stopTest = () => { cancelAnimationFrame(raf); if (test) test.getTracks().forEach(t => t.stop()); test = null; try { tctx && tctx.close(); } catch {} tctx = null; };
    const startTest = async () => {
      stopTest();
      try { test = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: { exact: chosen.deviceId }, echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); } catch { dbOut.textContent = 'This input can\'t be opened'; return; }
      tctx = new AudioContext(); const src = tctx.createMediaStreamSource(test); tg = tctx.createGain(); tan = tctx.createAnalyser(); tan.fftSize = 1024; src.connect(tg); tg.connect(tan);
      const buf = new Float32Array(1024);
      const tick = () => { tg.gain.value = Math.pow(10, gain.value / 20); tan.getFloatTimeDomainData(buf); let pk = 0; for (const v of buf) pk = Math.max(pk, Math.abs(v));
        const db = 20 * Math.log10(Math.max(1e-5, pk)); meterBar.style.width = Math.max(0, Math.min(100, (db + 48) / 48 * 100)) + '%'; meter.classList.toggle('hot', db > -1);
        dbOut.textContent = pk < 0.0003 ? 'nothing coming in' : `${db.toFixed(0)} dB${db > -1 ? ' - too loud, turn it down' : db < -30 ? ' - quiet, turn it up' : ''}`; raf = requestAnimationFrame(tick); };
      tick();
    };
    const draw = () => list.replaceChildren(...devs.map(d => el('button', { class: d === chosen ? 'sel' : '', onclick: () => { chosen = d; draw(); startTest(); } }, el('b', {}, name(d)))));
    const showGain = () => { gainOut.textContent = (gain.value > 0 ? '+' : '') + gain.value + ' dB'; }; gain.oninput = showGain; showGain();
    draw(); startTest();
    return new Promise(res => {
      let done = false; const finish = v => { if (done) return; done = true; stopTest(); dlg.close(); res(v); };
      const dlg = S.modal('Record from line in', [
        el('p', { class: 'note' }, 'Anything plugged into this computer: its line-in socket, a USB audio interface (a turntable, tape deck or mixer through one), or a microphone. It goes onto the tape just as it comes in.'),
        list, el('div', { class: 'line-level' }, el('span', {}, 'Level'), gain, gainOut), el('div', { class: 'line-level' }, meter, dbOut),
        el('label', { class: 'chk' }, mon, ' Hear it through Digi-Deck while it records (turn this off for a microphone near the speakers)')],
        [el('button', { onclick: () => finish(null) }, 'Cancel'), el('button', { class: 'primary', onclick: () => finish({ deviceId: chosen.deviceId, label: name(chosen), gainDb: +gain.value, monitor: mon.checked }) }, 'Use this input')],
        { onClose: () => finish(null) });
    });
  };
  // the INPUT knob: what is recorded
  R.inputMenu = async anchor => {
    const sup = await window.api.recSupport().catch(() => ({ apps: false }));
    const items = [];
    if (S.app.mode !== 'cassette') items.push(['deck', `DECK - the ${S.app.MODE_NAMES[S.app.mode] || S.app.mode} deck`]);
    items.push(['system', 'AUX - System audio (everything you hear)']);
    items.push(['app', sup.apps ? 'AUX - Application…' : 'AUX - Application (Windows 10/11 for now)', !sup.apps]);
    items.push(['line', `LINE IN - an input on this computer…${R.line && R.line.label ? ` (${R.line.label})` : ''}`]);
    const menu = el('div', { class: 'rec-menu' }, el('b', {}, 'Record from'),
      ...items.map(([k, label, off]) => el('button', { class: R.input === k ? 'sel' : '', disabled: !!off, onclick: async () => { menu.remove(); await R.setInput(k); } }, label)));
    document.body.append(menu);
    const r = anchor.getBoundingClientRect(); Object.assign(menu.style, { left: Math.min(innerWidth - 320, r.left) + 'px', top: Math.max(10, r.top - menu.offsetHeight - 8) + 'px' });
    setTimeout(() => document.addEventListener('pointerdown', function off(e) { if (!menu.contains(e.target)) { menu.remove(); document.removeEventListener('pointerdown', off); } }), 0);
  };
  R.setInput = async k => {
    if (k === 'app') {
      const list = await window.api.recApps().catch(e => { S.toast(e.message); return []; });
      if (!list.length) { S.toast('No open applications found'); return; }
      const pick = await new Promise(res => {
        let done = false;
        const dlg = S.modal('Record an application', [el('p', { class: 'note' }, 'Only the sound of the application you pick is recorded. The ones making sound right now are marked ♪.'),
          el('div', { class: 'rec-apps' }, ...list.map(a => el('button', { onclick: () => { done = true; dlg.close(); res(a); } }, el('b', {}, (a.audio ? '♪ ' : '') + a.name.replace(/\.exe$/i, '')), el('span', {}, a.title || ''))))],
          [el('button', { onclick: () => { done = true; dlg.close(); res(null); } }, 'Cancel')], { onClose: () => { if (!done) res(null); } });
      });
      if (!pick) return;
      R.app = pick;
    }
    if (k === 'line') { const pick = await R.pickLine(); if (!pick) return; R.line = pick; try { localStorage.setItem('recLine', JSON.stringify(pick)); } catch {} }
    const was = R.state === 'hold' ? 'rec' : R.state; if (was === 'rec') R.stop();
    R.input = k; R.connected = false;
    try { await connectInput(); R.connected = true; } catch (e) { S.toast(e.message); return; }
    if (was === 'rec') R.record();
  };
  R.inputLabel = () => R.input === 'deck' ? 'DECK' : R.input === 'system' ? 'AUX  SYSTEM' : R.input === 'line' ? 'LINE IN' : `AUX  ${(R.app ? R.app.name.replace(/\.exe$/i, '') : 'APP').toUpperCase().slice(0, 12)}`;

  // called every frame by the app
  R.frame = (dt) => {
    if (!R.open) return;
    // the pause tape: while the deck is paused the tape holds (recording stays armed), and carries on seamlessly when it plays
    if (R.state === 'rec' && !sourcePlaying()) { if (mr && mr.state === 'recording') mr.pause(); R.state = 'hold'; }
    else if (R.state === 'hold' && sourcePlaying()) { if (mr && mr.state === 'paused') mr.resume(); R.state = 'rec'; }
    if (R.state === 'rec') {
      setComp();
      R.pos[R.side] += dt; mark();
      if (R.pos[R.side] >= SIDE_SECS) { R.pos[R.side] = SIDE_SECS; sideFull(); }
    }
    const t = R.pos[R.side];
    R.stage.frame(dt, { playing: R.state === 'rec', sideTime: t, sideFrac: t / SIDE_SECS, hasTrack: true, side: R.side });
  };
  R.SIDE_SECS = SIDE_SECS;
})(window.S);

// The mixtape's own artwork: a printed blank-tape label (retro stripes, "MIXTAPE", C-90) with the title and side written on
// in marker, and a J-card (back flap | spine | cover) with the songs of each side written in by hand.
(function (S) {
  const HAND = '"Desyrel", "Segoe Print", "Comic Sans MS", cursive', PRINT = '"Helvetica Neue", Helvetica, Arial, sans-serif';
  const STRIPES = ['#e8442e', '#f08a24', '#f6c431', '#3aa6a1', '#2b5f9e'];
  const paper = (x, w, h) => {
    const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#f7f1e3'); g.addColorStop(1, '#ede4cf'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    for (let i = 0; i < w * h / 900; i++) { x.fillStyle = `rgba(120,100,60,${Math.random() * 0.05})`; x.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5); }
  };
  const stripes = (x, X, Y, w, h, slant = 0) => {
    const sh = h / STRIPES.length;
    STRIPES.forEach((c, i) => { x.fillStyle = c; x.beginPath(); x.moveTo(X, Y + i * sh); x.lineTo(X + w, Y + i * sh - slant); x.lineTo(X + w, Y + (i + 1) * sh - slant); x.lineTo(X, Y + (i + 1) * sh); x.closePath(); x.fill(); });
  };
  const fit = (x, t, max, size, font) => { x.font = `${size}px ${font}`; const w = x.measureText(t).width; if (w > max) { size *= max / w; x.font = `${size}px ${font}`; } return size; };
  const ink = (x, t, X, Y, size, max, rot = 0, col = '#1b2240') => { x.save(); x.translate(X, Y); x.rotate(rot); fit(x, t, max, size, HAND); x.fillStyle = col; x.fillText(t, 0, 0); x.restore(); };
  // the side label: a strip across the bottom of the shell's window (like a real C-90's): the side in a black box with the
  // length under it, a fine grid to write on, noise-reduction boxes and a little MIXTAPE stripe on the right
  function label(a, side) {
    const W = 2440, H = 352, c = S.newCanvas(W, H), x = c.getContext('2d');
    x.fillStyle = '#fbfbf8'; x.fillRect(0, 0, W, H);
    for (let i = 0; i < W * H / 1400; i++) { x.fillStyle = `rgba(120,110,90,${Math.random() * 0.04})`; x.fillRect(Math.random() * W, Math.random() * H, 2, 2); }
    // grid
    const gx = 250, gw = W - 760, cell = 44;
    x.strokeStyle = 'rgba(70,150,90,.28)'; x.lineWidth = 2;
    for (let X = gx; X <= gx + gw + 0.5; X += cell) { x.beginPath(); x.moveTo(X, 30); x.lineTo(X, H - 30); x.stroke(); }
    for (let Y = 30; Y <= H - 30 + 0.5; Y += cell) { x.beginPath(); x.moveTo(gx, Y); x.lineTo(gx + Math.floor(gw / cell) * cell, Y); x.stroke(); }
    // side box and length
    x.fillStyle = '#111'; x.fillRect(48, 34, 150, 150); x.fillStyle = '#fff'; x.font = `800 120px ${PRINT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(side, 123, 114);
    x.fillStyle = '#2aa84a'; x.font = `700 96px ${PRINT}`; x.fillText('90', 123, 250);
    x.fillStyle = '#1d1d22'; x.font = `800 30px ${PRINT}`; x.fillText('METAL', 123, 312);
    // right: MIXTAPE stripe, noise reduction
    const rx = W - 470;
    stripes(x, rx, 40, 420, 60, 0);
    x.fillStyle = '#1d1d22'; x.font = `800 64px ${PRINT}`; x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.fillText('MIXTAPE', rx, 168);
    x.font = `500 40px ${PRINT}`; x.fillText('Noise Reduction', rx, 232);
    x.lineWidth = 4; x.strokeStyle = '#1d1d22';
    x.beginPath(); x.moveTo(rx + 12, 256); x.lineTo(rx, 256); x.lineTo(rx, 296); x.lineTo(rx + 12, 296); x.moveTo(rx + 408, 256); x.lineTo(rx + 420, 256); x.lineTo(rx + 420, 296); x.lineTo(rx + 408, 296); x.stroke();
    x.font = `500 36px ${PRINT}`; x.strokeRect(rx + 40, 260, 30, 30); x.fillText('IN', rx + 80, 288); x.strokeRect(rx + 210, 260, 30, 30); x.fillText('OUT', rx + 250, 288);
    ink(x, '✓', rx + 206, 290, 54, 60, 0);
    // written in: the title, and under it the artist / songs and length
    x.textAlign = 'left';
    ink(x, a.title || 'Mixtape', gx + 20, 150, 120, gw - 40, -0.01);
    const songs = (a.tracks || []).filter(t => t.side === side);
    const sub = songs.length && !a.blank ? `${songs.length} song${songs.length === 1 ? '' : 's'} · ${S.fmt(songs.reduce((s, t) => s + (t.duration || 0), 0))}` : '';
    ink(x, [a.artist && a.artist !== 'Various Artists' ? a.artist : '', sub, a.year || ''].filter(Boolean).join('   '), gx + 26, 280, 76, gw - 60, 0.006);
    return c;
  }
  // the J-card: back flap | spine | cover, cover 2.75 x 4.25 in (measured on a real J-card), written in by hand
  function jcard(a) {
    const H = 1700, CWd = Math.round(H * 2.75 / 4.25), SW = Math.round(H * 0.1326), FW = 640, W = FW + SW + CWd;
    const c = S.newCanvas(W, H), x = c.getContext('2d'); paper(x, W, H);
    const sideList = s => a.tracks.filter(t => t.side === s);
    const list = (tracks, X, Y, w, h, head) => {
      x.fillStyle = '#e8442e'; x.font = `800 54px ${PRINT}`; x.textBaseline = 'alphabetic'; x.fillText(head, X, Y + 50);
      const n = Math.max(tracks.length, 1), lh = Math.min(78, (h - 80) / n), fs = Math.min(58, lh * 0.82);
      x.strokeStyle = 'rgba(43,95,158,.28)'; x.lineWidth = 2;
      tracks.forEach((t, i) => {
        const y = Y + 80 + (i + 1) * lh;
        x.beginPath(); x.moveTo(X, y + 8); x.lineTo(X + w, y + 8); x.stroke();
        const txt = `${i + 1}. ${t.title}${t.artist ? ' - ' + t.artist : ''}`;
        ink(x, txt, X + 6, y, fs, w - 12, (Math.random() - 0.5) * 0.01);
      });
    };
    // cover: stripes, MIXTAPE, the title, side A
    const cx = FW + SW;
    stripes(x, cx, 70, CWd, 150, 40);
    x.fillStyle = '#1d1d22'; x.font = `800 96px ${PRINT}`; x.textBaseline = 'alphabetic'; x.fillText('MIXTAPE', cx + 50, 330);
    x.font = `700 44px ${PRINT}`; x.fillStyle = '#3b3f55'; x.fillText('C-90  ·  METAL (TYPE IV)  ·  2 x 45 min', cx + 52, 390);
    ink(x, a.title || 'Mixtape', cx + 50, 520, 120, CWd - 100, -0.015);
    list(sideList('A'), cx + 50, 580, CWd - 100, H - 640, 'SIDE A');
    // back flap: side B
    list(sideList('B'), 40, 70, FW - 80, H - 130, 'SIDE B');
    // spine: title written along it
    x.fillStyle = '#1d1d22'; x.fillRect(FW, 0, SW, H);
    x.save(); x.translate(FW + SW / 2, H - 60); x.rotate(-Math.PI / 2);
    x.fillStyle = '#f7f1e3'; fit(x, a.title || 'Mixtape', H - 400, SW * 0.62, HAND); x.textBaseline = 'middle'; x.fillText(a.title || 'Mixtape', 0, 0);
    x.restore();
    x.save(); x.translate(FW + SW / 2, 160); x.rotate(-Math.PI / 2); x.fillStyle = '#f6c431'; x.font = `800 ${SW * 0.42}px ${PRINT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('C-90', 0, 0); x.restore();
    // fold lines
    x.strokeStyle = 'rgba(0,0,0,.12)'; x.lineWidth = 2; for (const X of [FW, FW + SW]) { x.beginPath(); x.moveTo(X, 0); x.lineTo(X, H); x.stroke(); }
    return c;
  }
  S.mixtapeArt = { label, jcard };
})(window.S);
