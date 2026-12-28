#!/usr/bin/env python3
# The arcade player's parts, cut out of the pictures they were made as (src/: Emmanuel's connector, blank screen and circuit
# screen) and out of a front-on render of the "Blue Upright" cabinet (render.js draws it), into assets/arcade/player/.
#   python3 make.py [cabinet render.png]
# Everything is made at twice the size it's laid out at (arcadecab.js: 1612 x 990 units).
import sys, os, json
import cv2, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); SRC = os.path.join(HERE, 'src'); OUT = os.path.join(HERE, '../../assets/arcade/player'); os.makedirs(OUT, exist_ok=True)
read = lambda n: cv2.imread(os.path.join(SRC, n)).astype(np.float32)
geo = {}

def matte(im, close=3):
    """RGBA (premultiplied floats, 0-1) of the grey-and-blue thing on the blue-to-lilac backdrop"""
    mx, mn = im.max(2), im.min(2); ch = mx - mn; b, g, r = im[..., 0], im[..., 1], im[..., 2]
    fg = ((ch < 26) | ((ch > 88) & (r < 95) & (b > g + 50))).astype(np.uint8)
    fg = cv2.morphologyEx(fg, cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8))          # (joins the blue trim to the grey: the line between them is neither)
    n, lab, st, _ = cv2.connectedComponentsWithStats(fg, connectivity=4); k = 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA])); m = (lab == k).astype(np.uint8)
    inv = 1 - m; n, lab, st, _ = cv2.connectedComponentsWithStats(inv, connectivity=4); edge = lab[0, 0]; m = (lab != edge).astype(np.uint8)          # holes filled
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((close // 4 | 1, close), np.uint8))
    e = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)); sure = cv2.erode(m, e, iterations=2); far = 1 - cv2.dilate(m, e, iterations=2)
    def nearest(mask):            # every pixel's nearest colour out of mask
        _, lb = cv2.distanceTransformWithLabels(1 - mask, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL); ys, xs = np.where(mask > 0); idx = np.zeros(lb.max() + 1, np.int64); idx[lb[ys, xs]] = ys * im.shape[1] + xs; return im.reshape(-1, 3)[idx[lb]]
    F, B = nearest(sure), nearest(far); d = F - B; a = np.clip(((im - B) * d).sum(2) / np.maximum((d * d).sum(2), 1), 0, 1); a[sure > 0] = 1; a[far > 0] = 0
    a = cv2.GaussianBlur(cv2.medianBlur((a * 255).astype(np.uint8), 5), (3, 3), 0.7).astype(np.float32) / 255          # (JPEG noise off the straight edges)
    col = np.where((a > 0.8)[..., None], np.clip((im - (1 - a)[..., None] * B) / np.maximum(a, 0.8)[..., None], 0, 255), F)
    return np.dstack([col * a[..., None] / 255, a])

def size(p, w, h):                # premultiplied RGBA to w x h
    down = w < p.shape[1]; q = cv2.resize(p, (w, h), interpolation=cv2.INTER_AREA if down else cv2.INTER_LANCZOS4); return np.clip(q, 0, 1)

def hole(p, x0, y0, x1, y1, r):   # cut a rounded window out (drawn at 8x for a smooth edge)
    k = 8; H, W = p.shape[:2]; X0, Y0, X1, Y1 = int(x0) - 2, int(y0) - 2, int(x1) + 3, int(y1) + 3; m = np.zeros(((Y1 - Y0) * k, (X1 - X0) * k), np.uint8); a = [int(round((v - o) * k)) for v, o in ((x0, X0), (y0, Y0), (x1, X0), (y1, Y0))]; R = int(r * k)
    cv2.rectangle(m, (a[0] + R, a[1]), (a[2] - R, a[3]), 255, -1); cv2.rectangle(m, (a[0], a[1] + R), (a[2], a[3] - R), 255, -1)
    for cx, cy in ((a[0] + R, a[1] + R), (a[2] - R, a[1] + R), (a[0] + R, a[3] - R), (a[2] - R, a[3] - R)): cv2.circle(m, (cx, cy), R, 255, -1)
    m = cv2.resize(m, (X1 - X0, Y1 - Y0), interpolation=cv2.INTER_AREA).astype(np.float32) / 255; p[Y0:Y1, X0:X1] *= (1 - m)[..., None]; return p

def save(name, p):
    a = p[..., 3:4]; c = np.where(a > 0.002, p[..., :3] / np.maximum(a, 0.002), 0); out = np.dstack([np.clip(c, 0, 1), a]); cv2.imwrite(os.path.join(OUT, name), (out * 255 + 0.5).astype(np.uint8), [cv2.IMWRITE_PNG_COMPRESSION, 9]); print(name, p.shape[1], 'x', p.shape[0], os.path.getsize(os.path.join(OUT, name)) // 1024, 'KB')

def bbox(p, t=0.1): ys, xs = np.where(p[..., 3] > t); return xs.min(), ys.min(), xs.max() + 1, ys.max() + 1

# ---- the screens' frame: as it is (tall), and with part of its plain middle taken out (short)
im = read('blank.jpg'); f = matte(im); x0, y0, x1, y1 = bbox(f); f = f[y0:y1, x0:x1]; GL = (133 - x0, 404 - y0, 723.5 - x0, 744 - y0); W = 518 * 2; k = W / f.shape[1]
print('frame', f.shape, 'glass', GL, 'scale', k)
tall = size(f, W, round(f.shape[0] * k)); g = [v * k for v in GL]; tall = hole(tall, *g, 5); save('screen-tall.png', tall); geo['tall'] = dict(w=W / 2, h=tall.shape[0] / 2, glass=[round(v / 2, 2) for v in (g[0], g[1], g[2] - g[0], g[3] - g[1])])
def short(H, border=0.74):        # H: the height it's wanted at (layout units); its top and bottom rails a little slimmer
    H2 = H * 2; top = round(GL[1] * k * border); bot = round((f.shape[0] - GL[3]) * k * border); mid = H2 - top - bot
    a = size(f[:int(GL[1])], W, top); c = size(f[int(GL[3]):], W, bot); m = size(f[int(GL[1]):int(GL[3])], W, round((GL[3] - GL[1]) * k))
    cut = m.shape[0] - mid; s0 = m.shape[0] // 2 - cut // 2 - 14; fe = 28          # the seam, faded over 28 px
    up, dn = m[:s0 + fe], m[s0 + cut:]; w = np.linspace(0, 1, fe)[:, None, None]; j = up[-fe:] * (1 - w) + dn[:fe] * w; m = np.vstack([up[:-fe], j, dn[fe:]]); p = np.vstack([a, m, c]); gx0, gx1 = GL[0] * k, GL[2] * k
    p = hole(p, gx0, top, gx1, top + mid, 5); return p, dict(w=W / 2, h=p.shape[0] / 2, glass=[round(v / 2, 2) for v in (gx0, top, gx1 - gx0, mid)])
p, geo['short'] = short(244); save('screen-short.png', p)

# ---- the dark inner bezel on its own, cut to a panel for the cabinet's front (the meters)
def bezel(w, h, b=0.72 * 2):      # nine-slice of the frame's dark part with the bevel round it
    e = 9; X0, Y0, X1, Y1 = 112 - x0 - e, 378 - y0 - e, 752 - x0 + e, 769 - y0 + e; s = f[Y0:Y1, X0:X1]; cw, chh = 60, 60; S = lambda q, W_, H_: size(q, W_, H_); c = round(cw * b); Wm, Hm = w * 2 - 2 * c, h * 2 - 2 * c; hh, ww = s.shape[:2]
    rows = []
    for (ya, yb, H_) in ((0, chh, c), (chh, hh - chh, Hm), (hh - chh, hh, c)): rows.append(np.hstack([S(s[ya:yb, :cw], c, H_), S(s[ya:yb, cw:ww - cw], Wm, H_), S(s[ya:yb, ww - cw:], c, H_)]))
    q = np.vstack(rows); gl = [(GL[0] - X0) * b, (GL[1] - Y0) * b, w * 2 - (X1 - GL[2]) * b, h * 2 - (Y1 - GL[3]) * b]; return q, gl, e * b

# ---- the connector the boards plug into: its back edge (behind the board) and the rest (in front of it)
im = read('connector.jpg'); c = matte(im, 41); x0c, y0c, x1c, y1c = bbox(c); c = c[y0c:y1c, x0c:x1c]; kc = W / c.shape[1]; c = size(c, W, round(c.shape[0] * kc)); print('connector', c.shape, kc, (x0c, y0c, x1c, y1c))
c[..., :3] = np.minimum(np.clip(c[..., :3] * 1.24, 0, 1), c[..., 3:4])                    # as light as the screens
lip = round((490 - y0c) * kc); back = c.copy(); back[lip + 6:] = 0; front = c.copy(); X = [round((v - x0c) * kc) for v in (149, 715)]; front[:lip, X[0]:X[1]] = 0
save('connector.png', front); save('connector-back.png', back[:lip + 8]); geo['conn'] = dict(w=W / 2, h=c.shape[0] / 2, lip=lip / 2, slot=[X[0] / 2, X[1] / 2], panel=[round((v - o) * kc / 2, 1) for v, o in ((162, x0c), (536, y0c), (700, x0c), (614, y0c))])

# ---- the circuit board
im = read('circuit.jpg')[405:744, 138:724]; g = [v for v in geo['tall']['glass']]; pcb = cv2.resize(im, (round(g[2] * 2), round(g[3] * 2)), interpolation=cv2.INTER_LANCZOS4); cv2.imwrite(os.path.join(OUT, 'circuit.jpg'), np.clip(pcb, 0, 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 92]); print('circuit', pcb.shape, os.path.getsize(os.path.join(OUT, 'circuit.jpg')) // 1024, 'KB')

# ---- the cabinet: the render, with its marquee, monitor and a new panel for the meters cut open (the joystick stays in front of
# the monitor), and a dark strip for the buttons across the front of its control panel
if len(sys.argv) > 1:
    c = cv2.imread(sys.argv[1], cv2.IMREAD_UNCHANGED).astype(np.float32) / 255; c[..., :3] *= c[..., 3:4]; X0, Y0, X1, Y1 = bbox(c, 0.08); c = c[Y0:Y1, X0:X1]
    CW = 440 * 2; kc = CW / c.shape[1]; c = size(c, CW, round(c.shape[0] * kc)); u = CW / 864.; R4 = lambda *v: [q * u for q in v]          # (measured on a picture 864 wide)
    def put(p, q, x, y, feather=0):                # q over p, its edge faded in
        h, w = q.shape[:2]; x, y = round(x), round(y); q = q.copy()
        if feather: r = np.minimum(np.minimum(np.arange(w) + 1, w - np.arange(w))[None, :], np.minimum(np.arange(h) + 1, h - np.arange(h))[:, None]) / feather; q *= np.clip(r, 0, 1)[..., None].astype(np.float32)
        p[y:y + h, x:x + w] = q + p[y:y + h, x:x + w] * (1 - q[..., 3:4]); return p
    q, gl, e = bezel(346, 264); vx, vy = CW / 2 - q.shape[1] / 2, 1516 * u - q.shape[0] / 2; put(c, q, vx, vy, 7); vu = [round(vx) + gl[0], round(vy) + gl[1], round(vx) + gl[2], round(vy) + gl[3]]
    q, gl, e = bezel(296, 50, 0.5); q[int(gl[1]):int(gl[3]) + 1, int(gl[0]):int(gl[2]) + 1] = (0.085, 0.078, 0.075, 1); vx, vy = CW / 2 - q.shape[1] / 2, 1104 * u - q.shape[0] / 2; put(c, q, vx, vy, 4); strip = [round(vx) + gl[0], round(vy) + gl[1], round(vx) + gl[2], round(vy) + gl[3]]
    mq = R4(70, 53, 795, 230); hole(c, *mq, 5); hole(c, *vu, 5)
    # the monitor's glass, a little wider at the foot; the joystick's ball is left standing in front of it
    k = 6; H, W_ = c.shape[:2]; m = np.zeros((H * k // 2, W_ * k // 2), np.uint8); f8 = k / 2.; cv2.fillPoly(m, [np.int32([[a * u * f8, b * u * f8] for a, b in ((141.5, 417.5), (722.5, 417.5), (725, 873.5), (139, 873.5))])], 255); cv2.circle(m, (int(257.5 * u * f8), int(873 * u * f8)), int(43.4 * u * f8), 0, -1)
    m = cv2.resize(m, (W_, H), interpolation=cv2.INTER_AREA).astype(np.float32) / 255; c *= (1 - m)[..., None]
    n = c[..., :3].max(2) - c[..., :3].min(2); L = c[..., :3].mean(2); hi = np.clip((L - 0.8) / 0.15, 0, 1); hi = hi * hi * (3 - 2 * hi); g_ = 1 + 0.07 * np.clip((L - 0.35) / 0.2, 0, 1) * np.clip(1 - n / 0.12, 0, 1) * (1 - hi); c[..., :3] = np.minimum(c[..., :3] * g_[..., None], c[..., 3:4])          # its plastic as light as the screens'
    save('cabinet.png', c); r2 = lambda v: [round(float(q) / 2, 1) for q in v]; box = lambda v: r2((v[0], v[1], v[2] - v[0], v[3] - v[1]))
    a = c[..., 3]; side = {str(y): [round(float(np.where(a[y * 2] > 0.5)[0][0]) / 2, 1), round(float(np.where(a[y * 2] > 0.5)[0][-1]) / 2, 1)] for y in range(20, c.shape[0] // 2 - 4, 60)}
    geo['cab'] = dict(w=CW / 2, h=c.shape[0] / 2, marquee=box(mq), screen=box(R4(139, 417.5, 725, 873.5)), vu=box(vu), strip=box(strip), side=side)
json.dump(geo, open('/tmp/geo.json', 'w'), indent=1); print(json.dumps(geo))
