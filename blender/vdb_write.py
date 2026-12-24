"""Convertit les images .npz de la simulation en OpenVDB (paquet python3-openvdb).

    python3 vdb_write.py <dossier>
"""
import glob
import os
import sys

import numpy as np
import pyopenvdb as vdb

folder = sys.argv[1]
os.makedirs(os.path.join(folder, 'vdb'), exist_ok=True)
for path in sorted(glob.glob(os.path.join(folder, 'npz', '*.npz'))):
    data = np.load(path)
    grids = []
    n = data['density'].shape
    for name in ('density', 'heat'):
        a = data[name].astype('f4')
        a[a < .004] = 0
        g = vdb.FloatGrid()
        g.copyFromArray(a)
        g.name = name
        # Boîte de 6,5 unités de côté, posée au sol et centrée.
        size = 6.5 / n[0]
        g.transform = vdb.createLinearTransform([
            [size, 0, 0, 0], [0, size, 0, 0], [0, 0, size, 0],
            [-n[0] * size / 2, -n[1] * size / 2, 0, 1]])
        grids.append(g)
    vdb.write(os.path.join(folder, 'vdb', os.path.basename(path)[:-3] + 'vdb'), grids=grids)
