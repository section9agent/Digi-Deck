#!/usr/bin/env python3
# after render.js: crop the render, cut the screen glass out (the picture tube shows through), and print the numbers for crt.js
import json, sys, numpy as np
from PIL import Image
from scipy import ndimage
A = 'assets/consoles/'
im = Image.open(A + 'tv-school-raw.png'); mk = Image.open(A + 'tv-school-mask.png').convert('L')
bb = im.getbbox(); im = im.crop(bb); mk = mk.crop(bb)
a = np.array(im); m = ndimage.binary_dilation(np.array(mk) > 128, iterations=2)
a[m, 3] = 0
W, H = im.size
Image.fromarray(a).save(A + 'tv-school.png')
ys, xs = np.where(m)
lay = json.loads(sys.argv[1]); RH = 2600; RW = 1400
shelf_y = (lay['shelf']['y'] * RH - bb[1]) / W
print(json.dumps({'size': [W, H], 'h': round(H / W, 6), 'scr': {'x': round(xs.min() / W, 4), 'y': round(ys.min() / W, 4), 'w': round((xs.max() - xs.min() + 1) / W, 4), 'h': round((ys.max() - ys.min() + 1) / W, 4)}, 'shelf': round(shelf_y, 4)}))
