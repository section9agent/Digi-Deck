#!/usr/bin/env python3
"""The PlayStation's jewel case and disc, from sodaraptor's free "PSX Jewel Case" pack (the US / NTSC model only).

  python3 tools/psx-case/build.py <unzipped pack folder>

writes assets/consoles/models/ps1/psx-case.json (the model, in Digi-Deck's units - mm, lying flat, the lid on its hinge, the disc
centred) and assets/consoles/models/ps1/psx-case/*.webp (the pack's templates with their placeholder art taken out: the game's own
cover, back, spine and disc label are drawn behind them in the app - src/renderer/ps1_3d.js).
"""
import sys, os, json
import numpy as np
from PIL import Image

PACK = sys.argv[1]
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'consoles', 'models', 'ps1')
CASE_W = 142.0                      # a jewel case is 142 mm wide

# ---- the model: OBJ (Y up, the case standing, facing +Z) -> lying flat, top toward the back: (x, y, z) = (x, z, -y)
V, VT, VN, parts, cur = [], [], [], {}, None
for line in open(os.path.join(PACK, 'Models', 'psx_case_NTSC.obj')):
    p = line.split()
    if not p: continue
    if p[0] == 'v': V.append([float(x) for x in p[1:4]])
    elif p[0] == 'vt': VT.append([float(x) for x in p[1:3]])
    elif p[0] == 'vn': VN.append([float(x) for x in p[1:4]])
    elif p[0] == 'o': cur = p[1].replace('ntsc_', ''); parts[cur] = []
    elif p[0] == 'f':
        idx = [[int(a) - 1 if a else None for a in (t.split('/') + ['', ''])[:3]] for t in p[1:]]
        for k in range(1, len(idx) - 1): parts[cur].append([idx[0], idx[k], idx[k + 1]])      # fans -> triangles
V, VT, VN = np.array(V), np.array(VT), np.array(VN)
allv = np.array([V[c[0]] for tris in parts.values() for t in tris for c in t])
S = CASE_W / (allv[:, 0].max() - allv[:, 0].min())
cx, cy, zmin = (allv[:, 0].max() + allv[:, 0].min()) / 2, (allv[:, 1].max() + allv[:, 1].min()) / 2, allv[:, 2].min()
def tr(v): return [(v[0] - cx) * S, (v[2] - zmin) * S, -(v[1] - cy) * S]
def trn(n): return [n[0], n[2], -n[1]]
def mesh(name, origin=(0, 0, 0)):
    pos, nrm, uv = [], [], []
    for t in parts[name]:
        for vi, ti, ni in t:
            q = tr(V[vi]); pos += [round(q[0] - origin[0], 3), round(q[1] - origin[1], 3), round(q[2] - origin[2], 3)]
            nrm += [round(x, 4) for x in trn(VN[ni])] if ni is not None else [0, 1, 0]
            uv += [round(VT[ti][0], 5), round(VT[ti][1], 5)] if ti is not None else [0, 0]
    return {'pos': pos, 'nrm': nrm, 'uv': uv}
def bounds(names):
    pts = np.array([tr(V[c[0]]) for n in names for t in parts[n] for c in t]); return pts.min(0), pts.max(0)
# the lid (the front and the booklet inside it) turns on the hinge along its left edge, at mid height
lmin, lmax = bounds(['case_front', 'case_promo'])
hinge = [round(float(lmin[0]), 3), round(float((lmin[1] + lmax[1]) / 2), 3), 0]
# the disc: its own origin at the centre of its underside, so it turns and travels about that
dmin, dmax = bounds(['disc_front', 'disc_back'])
dc = [float((dmin[0] + dmax[0]) / 2), float(dmin[1]), float((dmin[2] + dmax[2]) / 2)]
cmin, cmax = bounds(list(parts))
model = {
    'source': 'sodaraptor - Free PSX Jewel Case (NTSC)', 'scale': round(S, 5),
    'size': [round(float(x), 2) for x in (cmax - cmin)], 'hinge': hinge,
    'disc': {'at': [round(x, 3) for x in dc], 'r': round(float((dmax[0] - dmin[0]) / 2), 3)},
    'parts': {'back': mesh('case_back'), 'inner': mesh('case_inner'), 'front': mesh('case_front', hinge), 'promo': mesh('case_promo', hinge),
              'discFront': mesh('disc_front', dc), 'discBack': mesh('disc_back', dc)},
}
os.makedirs(OUT, exist_ok=True)
json.dump(model, open(os.path.join(OUT, 'psx-case.json'), 'w'), separators=(',', ':'))
print('model', model['size'], 'hinge', hinge, 'disc', model['disc'], {k: len(v['pos']) // 9 for k, v in model['parts'].items()}, 'triangles')

# ---- the templates, with their placeholders taken out (the game's own art goes behind them)
T = os.path.join(PACK, 'Blank Templates'); D = os.path.join(OUT, 'psx-case'); os.makedirs(D, exist_ok=True)
def clear(a, x0, x1, y0, y1): a[y0:y1 + 1, x0:x1 + 1, 3] = 0
def save(a, name, alpha=True):
    im = Image.fromarray(a.astype(np.uint8), 'RGBA' if alpha else 'RGB'); im.save(os.path.join(D, name), 'WEBP', quality=90, method=6)
REG = {'front': (296, 1430, 23, 970), 'back': (211, 1428, 23, 970), 'spine': (1452, 1528, 23, 970), 'promo': (202, 1352, 21, 982),
       'disc': {'c': [543.5, 538.5], 'hub': 185, 'r': 476}}
a = np.array(Image.open(os.path.join(T, 'ntsc_case_front1.png')).convert('RGBA')); clear(a, *REG['front']); save(a, 'front.webp')
a = np.array(Image.open(os.path.join(T, 'ntsc_case_back1.png')).convert('RGBA')); clear(a, *REG['back']); clear(a, *REG['spine']); save(a, 'back.webp')
save(np.array(Image.open(os.path.join(T, 'case_promo1.png')).convert('RGBA')), 'promo.webp')       # (no placeholders: tabs and shading stay)
save(np.array(Image.open(os.path.join(T, 'case_inner_empty1.png')).convert('RGB')), 'inner.webp', False)
save(np.array(Image.open(os.path.join(T, 'disc_back1.png')).convert('RGB')), 'disc-back.webp', False)
# the disc's label ring: the placeholders (boxes, ring of text, compact disc mark) go; the soft shine over the label stays, rebuilt
# from each radius's typical value so nothing of the placeholders shows through
a = np.array(Image.open(os.path.join(T, 'ntsc_disc_front1.png')).convert('RGBA')).astype(float)
h, w = a.shape[:2]; yy, xx = np.mgrid[0:h, 0:w]; c = REG['disc']['c']; rr = np.hypot(xx - c[0], yy - c[1])
ring = (rr >= REG['disc']['hub']) & (rr < REG['disc']['r'])
for r in range(REG['disc']['hub'], REG['disc']['r'] + 1):
    m = ring & (rr >= r) & (rr < r + 1)
    if m.any(): a[m] = np.median(a[m], axis=0)
save(a, 'disc-front.webp')
json.dump(REG, open(os.path.join(D, 'regions.json'), 'w'))
print('templates', sorted(os.listdir(D)), sum(os.path.getsize(os.path.join(D, f)) for f in os.listdir(D)) // 1024, 'KB')
