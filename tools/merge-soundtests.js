#!/usr/bin/env node
// Merge sound test lists exported from Digi-Deck (Settings > Arcade > Export sound test lists) into the bundled list,
// assets/arcade/soundtests.json, so every user gets those games' track lists without walking the sound test themselves.
//   node tools/merge-soundtests.js exported1.json [exported2.json ...]
// A game already in the bundle keeps its list unless the new one found more music.
const fs = require('fs'), path = require('path');
const dst = path.join(__dirname, '..', 'assets', 'arcade', 'soundtests.json');
const db = fs.existsSync(dst) ? JSON.parse(fs.readFileSync(dst, 'utf8')) : { format: 'digi-deck sound tests', version: 1, games: {} };
let added = 0, updated = 0;
for (const f of process.argv.slice(2)) {
  const j = JSON.parse(fs.readFileSync(f, 'utf8'));
  if (j.format !== 'digi-deck sound tests') { console.error('skipped (not a sound test export):', f); continue; }
  for (const [name, g] of Object.entries(j.games || {})) {
    const music = x => (x.tracks || []).filter(t => t.kind === 'music').length, old = db.games[name];
    if (!old) { db.games[name] = { title: g.title, route: g.route, tracks: g.tracks, mame: j.mame }; added++; }
    else if (music(g) > music(old)) { db.games[name] = { title: g.title, route: g.route, tracks: g.tracks, mame: j.mame }; updated++; }
  }
}
fs.writeFileSync(dst, JSON.stringify(db, null, 1));
console.log(`${added} added, ${updated} updated, ${Object.keys(db.games).length} games in ${dst}`);
