#!/usr/bin/env python3
"""Build assets/arcade/m1.json.gz from M1's game database (m1.xml) and its song lists (lists/en/*.lst, lists/jp/*.lst).

    python3 tools/m1-lists.py path/to/m1.xml path/to/lists

M1 (the arcade music player) documents, for each game it supports, the sound board, the stop / default codes, and a
list of the sound codes with the names of the pieces (and often their lengths). Digi-Deck uses it to show which of
your games it can play as a track list and to name the tracks. Home consoles (Genesis / Mega Drive) are left out.
"""
import sys, os, re, json, gzip, html
import xml.etree.ElementTree as ET

xml_path, lists = sys.argv[1], sys.argv[2]
SKIP_BOARDS = {'Sega Genesis/MegaDrive'}

def secs(t):
    if not t: return 0
    p = t.split(':'); v = 0.0
    try:
        for x in p: v = v * 60 + float(x)
    except ValueError: return 0
    return round(v, 2)

def parse_list(path):
    raw = open(path, 'rb').read()
    for enc in ('utf-8-sig', 'cp932', 'latin-1'):
        try: txt = raw.decode(enc); break
        except UnicodeDecodeError: pass
    out, seen, main = [], set(), False
    for line in txt.splitlines():
        s = line.strip()
        if s.lower().startswith('$main'): main = True; continue
        if s.lower().startswith('$end'): break
        if not main or s.startswith('//'): continue
        m = re.match(r'^([#$])([0-9A-Fa-f]+)\s+(.*)$', s)
        if not m: continue
        try: code = int(m.group(2), 16 if m.group(1) == '$' else 10)
        except ValueError: continue
        rest = html.unescape(m.group(3))
        tm = re.search(r'<time="([^"]*)"', rest)
        title = re.sub(r'<[^>]*>', '', rest).strip()
        t = secs(tm.group(1)) if tm else 0
        low = title.lower()
        if low.startswith('[command') or low.startswith('[stop') or 'sound stop' in low: continue
        kind = 'music'
        if title.startswith('['):
            k = low[1:].split(']')[0]
            kind = 'sfx' if 'sfx' in k or 'se' == k.strip() else 'voice' if 'voice' in k else 'jingle'
        elif (t and t < 8) or 'logo' in low: kind = 'jingle'
        if code in seen: continue
        seen.add(code); out.append([code, title, t, kind])
    return out

games = {}
for g in ET.parse(xml_path).getroot().iter('game'):
    board = g.get('board') or ''
    if board in SKIP_BOARDS: continue
    d = g.find('m1data'); stop = int(d.get('stop', '-1'), 0) if d is not None else -1; dflt = int(d.get('default', '1'), 0) if d is not None else 1
    games[g.get('name')] = [board, stop, dflt, [], (g.findtext('description') or '').strip()]
n_lists = 0
for lang in ('en', 'jp'):
    folder = os.path.join(lists, lang)
    if not os.path.isdir(folder): continue
    for f in sorted(os.listdir(folder)):
        if not f.endswith('.lst'): continue
        name = f[:-4]
        if name not in games:
            continue
        if games[name][3]: continue                     # English list already read
        tr = parse_list(os.path.join(folder, f))
        if tr: games[name][3] = tr; n_lists += 1
out = os.path.join(os.path.dirname(__file__), '..', 'assets', 'arcade', 'm1.json.gz')
with gzip.open(out, 'wt', encoding='utf-8') as fh: json.dump({'games': games}, fh, ensure_ascii=False, separators=(',', ':'))
print(f'{len(games)} games, {n_lists} with song lists -> {out}')
