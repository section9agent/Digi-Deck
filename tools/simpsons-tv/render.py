#!/usr/bin/env python3
"""The "Simpsons TV" for the console player, from a low-poly model (Blender OBJ + palette texture): drawn front on into
assets/consoles/tv-simpsons.png with the screen glass cut out (the picture tube shows through the hole, as with the Panasonic).
Prints the cabinet's numbers for src/renderer/crt.js.

  python3 tools/simpsons-tv/render.py "<folder with Simpsons TV.obj and simpsons_pallete.png>"
"""
import sys, os, json
import numpy as np
from PIL import Image, ImageFilter

D = sys.argv[1]
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'consoles', 'tv-simpsons.png')
GLASS = (150, 206, 213)          # the screen's palette colour

V, VT, F = [], [], []
for l in open(os.path.join(D, 'Simpsons TV.obj')):
    p = l.split()
    if not p: continue
    if p[0] == 'v': V.append([float(x) for x in p[1:4]])
    elif p[0] == 'vt': VT.append([float(x) for x in p[1:3]])
    elif p[0] == 'f': F.append([[int(t.split('/')[0]) - 1, int(t.split('/')[1]) - 1] for t in p[1:4]])
V, VT, F = np.array(V), np.array(VT), np.array(F)
pal = np.array(Image.open(os.path.join(D, 'simpsons_pallete.png')).convert('RGB')).astype(float); ph, pw = pal.shape[:2]
uv = VT[F[:, :, 1]].mean(1)
col = pal[np.clip(((1 - uv[:, 1]) * ph).astype(int), 0, ph - 1), np.clip((uv[:, 0] * pw).astype(int), 0, pw - 1)]
glass = np.all(np.abs(col - GLASS) < 3, axis=1)
T = V[F[:, :, 0]]
# the view: from the front (+x), z to the viewer's left... so screen-right is -z; y up
R, U, FW = np.array([0, 0, -1.]), np.array([0, 1, 0.]), np.array([1, 0, 0.])
P = np.stack([T @ R, T @ U, T @ FW], -1)
lo, hi = P.reshape(-1, 3).min(0), P.reshape(-1, 3).max(0)
W = 1600; s = (W - 1) / (hi[0] - lo[0]); H = int(round((hi[1] - lo[1]) * s)) + 1
SS = 2; w2, h2, k2 = W * SS, H * SS, s * SS
px = (P[..., 0] - lo[0]) * k2; py = (hi[1] - P[..., 1]) * k2; dep = -P[..., 2]
n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); n /= (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12)
L = 0.35 * R + 0.7 * U + 0.65 * FW; L /= np.linalg.norm(L)
shade = 0.5 + 0.5 * np.clip(n @ L, 0, 1) + 0.12
zb = np.full((h2, w2), np.inf); img = np.zeros((h2, w2, 3)); alpha = np.zeros((h2, w2)); hole = np.zeros((h2, w2), bool)
for i in range(len(T)):
    x0, x1, x2 = px[i]; y0, y1, y2 = py[i]
    a = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
    if abs(a) < 1e-12: continue
    bx0, bx1 = int(max(0, np.floor(min(x0, x1, x2)))), int(min(w2 - 1, np.ceil(max(x0, x1, x2))))
    by0, by1 = int(max(0, np.floor(min(y0, y1, y2)))), int(min(h2 - 1, np.ceil(max(y0, y1, y2))))
    if bx1 < bx0 or by1 < by0: continue
    gx, gy = np.meshgrid(np.arange(bx0, bx1 + 1) + 0.5, np.arange(by0, by1 + 1) + 0.5)
    w0 = ((x1 - gx) * (y2 - gy) - (x2 - gx) * (y1 - gy)) / a; w1 = ((x2 - gx) * (y0 - gy) - (x0 - gx) * (y2 - gy)) / a; wz = 1 - w0 - w1
    m = (w0 >= -1e-6) & (w1 >= -1e-6) & (wz >= -1e-6)
    if not m.any(): continue
    z = w0 * dep[i, 0] + w1 * dep[i, 1] + wz * dep[i, 2]
    sub = zb[by0:by1 + 1, bx0:bx1 + 1]; u = m & (z < sub); sub[u] = z[u]
    img[by0:by1 + 1, bx0:bx1 + 1][u] = col[i] * min(1.15, shade[i]); alpha[by0:by1 + 1, bx0:bx1 + 1][u] = 1
    hole[by0:by1 + 1, bx0:bx1 + 1][u] = glass[i]
alpha[hole] = 0
im = Image.fromarray(np.dstack([np.clip(img, 0, 255), alpha * 255]).astype(np.uint8), 'RGBA').resize((W, H), Image.LANCZOS)
im.save(OUT)
hs = np.array(Image.fromarray(hole.astype(np.uint8) * 255).resize((W, H), Image.BILINEAR)) > 127
ys, xs = np.where(hs)
# the power switch: the upper of the two knobs (the steel-blue ones, beside the screen)
knob = np.all(np.abs(col - (90, 133, 172)) < 3, axis=1) & (T[:, :, 1].mean(1) > 0.6)
kx, ky = px[knob].reshape(-1) / SS, py[knob].reshape(-1) / SS
print(json.dumps({'size': [W, H], 'h': round(H / W, 6), 'scr': {'x': round(xs.min() / W, 4), 'y': round(ys.min() / W, 4), 'w': round((xs.max() - xs.min() + 1) / W, 4), 'h': round((ys.max() - ys.min() + 1) / W, 4)}, 'power': [round(kx.min() / W, 4), round(ky.min() / W, 4), round((kx.max() - kx.min()) / W, 4), round((ky.max() - ky.min()) / W, 4)]}))
