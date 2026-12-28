#!/usr/bin/env python3
"""Turns a front-on render (render.js) into a TV cabinet picture for the console player: cropped, scaled, the screen glass cut out
(from the render's glass mask, or a rounded rectangle given by hand), and prints its numbers for src/renderer/crt.js.

  python3 tools/tv-models/finish.py <spec.json>
spec: { "raw": "x-raw.png", "mask": "x-mask.png" | "shape": [x, y, w, h, r], "power": [x, y, w, h], "out": "...png", "width": 1000 }
(shape and power as fractions of the cropped picture's width and height; r as a fraction of its width)
"""
import sys, json
import numpy as np, cv2

sp = json.load(open(sys.argv[1]))
im = cv2.imread(sp['raw'], cv2.IMREAD_UNCHANGED)
ys, xs = np.where(im[:, :, 3] > 8); x0, y0, x1, y1 = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
im = im[y0:y1, x0:x1]; H, W = im.shape[:2]
if 'mask' in sp:
    m = cv2.imread(sp['mask'], cv2.IMREAD_GRAYSCALE)[y0:y1, x0:x1]; m = (m > 128).astype(np.uint8) * 255
    cs, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE); c = max(cs, key=cv2.contourArea)
    hole = np.zeros((H, W), np.uint8); cv2.fillPoly(hole, [cv2.convexHull(c)], 255, cv2.LINE_AA)
else:
    x, y, w, h, r = sp['shape']; S = 4; big = np.zeros((H * S, W * S), np.uint8)
    X0, Y0, X1, Y1, R = int(x * W * S), int(y * H * S), int((x + w) * W * S), int((y + h) * H * S), int(r * W * S)
    cv2.rectangle(big, (X0 + R, Y0), (X1 - R, Y1), 255, -1); cv2.rectangle(big, (X0, Y0 + R), (X1, Y1 - R), 255, -1)
    for cx, cy in [(X0 + R, Y0 + R), (X1 - R, Y0 + R), (X0 + R, Y1 - R), (X1 - R, Y1 - R)]: cv2.circle(big, (cx, cy), R, 255, -1)
    hole = cv2.resize(big, (W, H), interpolation=cv2.INTER_AREA)
im[:, :, 3] = (im[:, :, 3].astype(np.float32) * (1 - hole / 255.0)).astype(np.uint8)
hy, hx = np.where(hole > 127); bx, by, bw, bh = hx.min(), hy.min(), hx.max() - hx.min() + 1, hy.max() - hy.min() + 1
# the corner: how far in, along the diagonal, the hole's edge is from its box's corner -> its rounding (the tube a little rounder-cornered
# than that would show past the cut, so it's kept a touch under)
d = 0
while d < min(bw, bh) // 2 and hole[by + d, bx + d] < 128: d += 1
r = d / (1 - 0.7071) * 0.8
OW = sp.get('width', 1000); k = OW / W; out = cv2.resize(im, (OW, round(H * k)), interpolation=cv2.INTER_AREA)
cv2.imwrite(sp['out'], out)
px, py, pw, ph = sp['power']
n = lambda v: round(float(v) / W, 4)
print(json.dumps({ 'h': round(H / W, 6), 'scr': { 'x': n(bx), 'y': n(by), 'w': n(bw), 'h': n(bh), 'r': n(r) }, 'power': [n(px * W), n(py * H), n(pw * W), n(ph * H)] }))
