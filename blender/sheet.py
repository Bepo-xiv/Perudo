"""Assemble les images de l'explosion en une planche : python sheet.py <dossier> ../app/dice/blast.webp"""
import glob
import os
import sys

import numpy as np
from PIL import Image

COLS = 10
FRAMES = 50

files = sorted(glob.glob(os.path.join(sys.argv[1], 'frames', '*.png')))[:FRAMES]
w, h = Image.open(files[0]).size
sheet = Image.new('RGBA', (w * COLS, h * -(-len(files) // COLS)))
# Bords estompés, au cas où la fumée atteint le cadre.
y, x = np.mgrid[0:h, 0:w]
ramp = lambda d, n: np.clip(d / n, 0, 1) ** 2 * (3 - 2 * np.clip(d / n, 0, 1))
mask = ramp(h - 1 - y, h * .05) * ramp(y, h * .05) * ramp(x, w * .05) * ramp(w - 1 - x, w * .05)
for i, f in enumerate(files):
    a = np.asarray(Image.open(f)).astype('f4')
    a[..., 3] *= mask
    sheet.paste(Image.fromarray((a + .5).astype('u1')), (i % COLS * w, i // COLS * h))
sheet.save(sys.argv[2], quality=66, alpha_quality=60, method=6)
print(sheet.size, os.path.getsize(sys.argv[2]) // 1024, 'Ko')
