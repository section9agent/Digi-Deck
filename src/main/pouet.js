// Disk labels from pouet.net (the demoscene's database) for the floppy deck: a disk image or archive's name is looked up with
// Pouet's public API (https://api.pouet.net, source: github.com/pouetnet/pouet2.0-api) and the productions found are offered
// with their screenshots. /v1/search/prod/?q= matches every word of the query inside the production's name (up to 100,
// alphabetical); /v1/prod/?id= gives one production with its screenshot address (content.pouet.net/files/screenshots/...).
const { get } = require('./websearch');
const API = process.env.DD_POUET_API || 'https://api.pouet.net/v1/';   // (the override is for tests)
const cache = new Map();

// a disk or archive name as a Pouet query, and looser ones to fall back on:
// "RetroCity2020_Fixed" -> "Retro City 2020", "Retro City", "Retro"; "pdx-herc" -> "pdx herc", "herc"
function queries(name) {
  let s = String(name || '').replace(/\.[a-z0-9]{1,4}$/i, '')
    .replace(/[([{][^)\]}]*[)\]}]/g, ' ')                                         // (1995) [PC] {disk 1}
    .replace(/[_\-.]+(fixed|final|fix|v\d+(\.\d+)*|disk ?\d+|d\d|side ?[ab12]|[ab])$/i, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2').replace(/([A-Za-z])(\d+)\b/g, '$1 $2').replace(/[_\-.+]+/g, ' ').replace(/\s+/g, ' ').trim();
  const words = s.split(' ').filter(w => w.length > 1), out = [];
  if (words.length) out.push(words.join(' '));
  const noNum = words.filter(w => !/^\d+$/.test(w)); if (noNum.length && noNum.length < words.length) out.push(noNum.join(' '));
  if (noNum.length > 1) { out.push(noNum.slice(0, 2).join(' '), noNum.slice(1).join(' ')); const long = [...noNum].sort((a, b) => b.length - a.length)[0]; if (long.length >= 5) out.push(long); }
  return [...new Set(out)].filter(q => q.length >= 3);
}

async function api(path) { const t = await get(API + path, { headers: { Accept: 'application/json' }, timeout: 15000 }); return JSON.parse(t); }

// productions for a name: [{ id, name, group, year, platform, type, screenshot, page }], best first
async function search(name, { platform = '', exact = false, limit = 12 } = {}) {
  const key = name + '|' + platform + '|' + exact; if (cache.has(key)) return cache.get(key);
  const tries = exact ? [String(name).trim()] : queries(name);
  let found = [], used = '';
  for (const q of tries) {
    const r = await api('search/prod/?q=' + encodeURIComponent(q));
    if (r && Array.isArray(r.results) && r.results.length) { found = r.results; used = q; break; }
  }
  const plat = p => Object.values(p.platforms || {}).map(x => x && x.name).filter(Boolean).join(', ');
  const want = String(platform).toLowerCase(), qn = used.toLowerCase().replace(/\s+/g, '');
  const score = p => (String(p.name || '').toLowerCase().replace(/\s+/g, '') === qn ? 4 : 0) + (want && plat(p).toLowerCase().includes(want) ? 2 : 0) + (/musicdisk|music disk|disk|track/i.test(p.type || '') ? 1 : 0);
  found.sort((a, b) => score(b) - score(a));
  // the screenshots come with each production's own record (a few at a time - the API is rate-limited)
  const top = found.slice(0, limit), out = [];
  for (let i = 0; i < top.length; i += 3) {
    const recs = await Promise.all(top.slice(i, i + 3).map(p => api('prod/?id=' + p.id).then(r => r && r.prod).catch(() => null)));
    recs.forEach((full, k) => {
      const p = full || top[i + k], groups = (p.groups || []).map(g => g && g.name).filter(Boolean).join(' & ');
      out.push({ id: +p.id, name: p.name, group: groups, year: String(p.releaseDate || p.release_date || '').slice(0, 4), platform: plat(p), type: p.type || '',
        screenshot: full && full.screenshot ? String(full.screenshot) : '', page: 'https://www.pouet.net/prod.php?which=' + p.id });
    });
  }
  // the screenshots as data: thumbnails (the page can't load remote pictures itself)
  await Promise.all(out.map(async o => { if (!o.screenshot) return; try { const { buf, type } = await get(o.screenshot, { as: 'buffer', timeout: 15000 }); o.thumb = `data:${/image\//.test(type) ? type.split(';')[0] : 'image/png'};base64,` + buf.toString('base64'); } catch {} }));
  const res = { query: used, results: out, more: Math.max(0, found.length - out.length) };
  cache.set(key, res); return res;
}
module.exports = { search, queries };
