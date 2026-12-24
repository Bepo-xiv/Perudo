"""Simulation de l'explosion, pensée pour être vue de dessus : boule de feu,
chapeau qui s'enroule et souffle de poussière au ras du sol.

    python explosion_sim.py <dossier> [résolution, 128 par défaut]

Fluide incompressible sur grille décalée (MAC) : advection MacCormack,
poussée de la chaleur, confinement de tourbillons, pression résolue
exactement par transformée en cosinus. Écrit une image .npz par pas affiché ;
vdb_write.py les convertit ensuite en OpenVDB pour Blender.
"""
import os
import sys

import numba as nb
import numpy as np
from scipy import fft

FRAMES = 52      # images écrites
STEPS = 3        # pas de calcul par image


@nb.njit(fastmath=True, inline='always')
def sample(a, x, y, z):
    nx, ny, nz = a.shape
    x = min(max(x, 0.0), nx - 1.001)
    y = min(max(y, 0.0), ny - 1.001)
    z = min(max(z, 0.0), nz - 1.001)
    i, j, k = int(x), int(y), int(z)
    fx, fy, fz = x - i, y - j, z - k
    c00 = a[i, j, k] * (1 - fx) + a[i + 1, j, k] * fx
    c10 = a[i, j + 1, k] * (1 - fx) + a[i + 1, j + 1, k] * fx
    c01 = a[i, j, k + 1] * (1 - fx) + a[i + 1, j, k + 1] * fx
    c11 = a[i, j + 1, k + 1] * (1 - fx) + a[i + 1, j + 1, k + 1] * fx
    return (c00 * (1 - fy) + c10 * fy) * (1 - fz) + (c01 * (1 - fy) + c11 * fy) * fz


@nb.njit(fastmath=True, parallel=True)
def trace(a, u, v, w, dt, ox, oy, oz):
    """Advection semi-lagrangienne (point milieu). (ox, oy, oz) : décalage de la grille."""
    out = np.empty_like(a)
    nx, ny, nz = a.shape
    for i in nb.prange(nx):
        for j in range(ny):
            for k in range(nz):
                x, y, z = i + ox, j + oy, k + oz     # position en cellules
                vx = sample(u, x, y - .5, z - .5)
                vy = sample(v, x - .5, y, z - .5)
                vz = sample(w, x - .5, y - .5, z)
                mx, my, mz = x - .5 * dt * vx, y - .5 * dt * vy, z - .5 * dt * vz
                vx = sample(u, mx, my - .5, mz - .5)
                vy = sample(v, mx - .5, my, mz - .5)
                vz = sample(w, mx - .5, my - .5, mz)
                out[i, j, k] = sample(a, x - dt * vx - ox, y - dt * vy - oy, z - dt * vz - oz)
    return out


@nb.njit(fastmath=True, parallel=True)
def correct(a, fwd, back):
    """Correction MacCormack, bornée par les voisins pour rester stable."""
    out = np.empty_like(a)
    nx, ny, nz = a.shape
    for i in nb.prange(nx):
        for j in range(ny):
            for k in range(nz):
                val = fwd[i, j, k] + .5 * (a[i, j, k] - back[i, j, k])
                lo = hi = fwd[i, j, k]
                for d in (-1, 1):
                    for q in (fwd[min(max(i + d, 0), nx - 1), j, k],
                              fwd[i, min(max(j + d, 0), ny - 1), k],
                              fwd[i, j, min(max(k + d, 0), nz - 1)]):
                        lo, hi = min(lo, q), max(hi, q)
                out[i, j, k] = min(max(val, lo), hi)
    return out


def advect(a, vel, dt, off):
    fwd = trace(a, *vel, dt, *off)
    return correct(a, fwd, trace(fwd, *vel, -dt, *off))


def centred(u, v, w):
    return (u[1:] + u[:-1]) / 2, (v[:, 1:] + v[:, :-1]) / 2, (w[:, :, 1:] + w[:, :, :-1]) / 2


def add_centred(u, v, w, fx, fy, fz):
    u[1:-1] += (fx[1:] + fx[:-1]) / 2
    v[:, 1:-1] += (fy[:, 1:] + fy[:, :-1]) / 2
    w[:, :, 1:-1] += (fz[:, :, 1:] + fz[:, :, :-1]) / 2


def confinement(u, v, w, eps):
    cx, cy, cz = centred(u, v, w)
    dx, dy, dz = (lambda a: np.gradient(a, axis=0)), (lambda a: np.gradient(a, axis=1)), (lambda a: np.gradient(a, axis=2))
    ox, oy, oz = dy(cz) - dz(cy), dz(cx) - dx(cz), dx(cy) - dy(cx)
    m = np.sqrt(ox * ox + oy * oy + oz * oz)
    gx, gy, gz = np.gradient(m)
    n = np.sqrt(gx * gx + gy * gy + gz * gz) + 1e-5
    gx, gy, gz = gx / n, gy / n, gz / n
    add_centred(u, v, w, eps * (gy * oz - gz * oy), eps * (gz * ox - gx * oz), eps * (gx * oy - gy * ox))


class Pressure:
    def __init__(self, shape):
        lam = [2 - 2 * np.cos(np.pi * np.arange(n) / n) for n in shape]
        self.k = (lam[0][:, None, None] + lam[1][None, :, None] + lam[2][None, None, :]).astype('f4')
        self.k[0, 0, 0] = 1

    def project(self, u, v, w, source):
        div = np.diff(u, axis=0) + np.diff(v, axis=1) + np.diff(w, axis=2) - (source - source.mean())
        p = fft.dctn(div, type=2, workers=-1) / -self.k
        p[0, 0, 0] = 0
        p = fft.idctn(p, type=2, workers=-1).astype('f4')
        u[1:-1] -= np.diff(p, axis=0)
        v[:, 1:-1] -= np.diff(p, axis=1)
        w[:, :, 1:-1] -= np.diff(p, axis=2)


def noise(shape, scale, rng):
    """Bruit lisse à plusieurs octaves, d'écart type 1."""
    out = np.zeros(shape, 'f4')
    freq = np.sqrt(sum(f ** 2 for f in np.meshgrid(*[fft.fftfreq(n) for n in shape[:2]], fft.rfftfreq(shape[2]), indexing='ij')))
    spec = fft.rfftn(rng.standard_normal(shape).astype('f4'), workers=-1)
    out = fft.irfftn(spec * np.exp(-(freq * scale) ** 2) * (freq + 1 / scale) ** -1.2, s=shape, workers=-1)
    return (out / out.std()).astype('f4')


def run(folder, n):
    os.makedirs(os.path.join(folder, 'npz'), exist_ok=True)
    m = n * 13 // 8                           # côté de la boîte, hauteur 1,25 n
    nz = n * 5 // 4
    shape = (m, m, nz)
    s = n / 128                               # toutes les longueurs suivent la grille
    rng = np.random.default_rng(7)
    u, v, w = np.zeros((m + 1, m, nz), 'f4'), np.zeros((m, m + 1, nz), 'f4'), np.zeros((m, m, nz + 1), 'f4')
    x, y, z = np.meshgrid(*[np.arange(q, dtype='f4') + .5 for q in shape], indexing='ij')
    x, y = (x - m / 2) / s, (y - m / 2) / s
    z = z / s
    r = np.hypot(x, y)
    rough = noise(shape, 7 * s, rng)
    fine = noise(shape, 3 * s, rng)

    ball = np.sqrt(r ** 2 + ((z - 15) / .95) ** 2) + 3.4 * rough
    ball = np.clip((13.5 - ball) / 3, 0, 1)
    smoke = ball * np.clip(1 + .25 * fine, .3, 2)
    heat = ball * np.clip(1 + .22 * rough, .4, 1.6)
    solver = Pressure(shape)
    dt = 1.0
    gusts = [noise(shape, 16 * s, rng) for _ in range(3)]     # remous qui cassent la symétrie

    for step in range(FRAMES * STEPS):
        t = step / STEPS                      # temps en images
        # Expansion brutale au départ, puis poussée de la chaleur.
        source = np.minimum(heat, 1) * (.80 * np.exp(-t / 1.6)) if t < 9 else np.zeros(shape, 'f4')
        if t < 46:                            # la colonne reste alimentée
            k = np.clip((9 + 1.6 * rough - r) / 3, 0, 1) * np.clip((16 - z) / 6, 0, 1)
            k *= min(1, t / 3) * min(1, (46 - t) / 14)
            smoke = np.maximum(smoke, k * .9)
            heat = np.maximum(heat, k * .5)
        if t < 20:                            # souffle : anneau de poussière au sol
            front = 22 + 3.1 * t
            k = np.exp(-((r - front) / 5) ** 2) * np.clip((7 + 5 * rough - z) / 3, 0, 1) * (1 - t / 20)
            smoke = np.maximum(smoke, k)
            heat = np.maximum(heat, k * .20)
            add_centred(u, v, w, .16 * s * k * x / (r + 1), .16 * s * k * y / (r + 1), 0 * k)

        gust = .05 * s * np.clip(heat, 0, 1) * np.exp(-t / 14)
        add_centred(u, v, w, *(gust * g for g in gusts))
        lift = .072 * s * heat + .006 * s * np.minimum(smoke, 1)
        zero = np.zeros(shape, 'f4')
        add_centred(u, v, w, zero, zero, lift)
        confinement(u, v, w, .16)
        solver.project(u, v, w, source.astype('f4'))

        vel = (u, v, w)
        smoke, heat = advect(smoke, vel, dt, (.5, .5, .5)), advect(heat, vel, dt, (.5, .5, .5))
        u, v, w = (advect(u, vel, dt, (0, .5, .5)), advect(v, vel, dt, (.5, 0, .5)), advect(w, vel, dt, (.5, .5, 0)))
        u *= .997; v *= .997; w *= .997
        # Refroidissement : rayonnement (rapide quand c'est chaud) puis mélange.
        heat = np.maximum(0, heat - .008 * heat ** 3 - .0019 * heat - .0003)
        smoke *= .9985

        if step % STEPS == STEPS - 1:
            f = step // STEPS + 1
            np.savez(os.path.join(folder, 'npz', f'{f:03d}.npz'), density=smoke.astype('f2'), heat=heat.astype('f2'))
            if f % 8 == 0:
                print(f'image {f}/{FRAMES}  vitesse max {float(np.abs(w).max()):.2f}  chaleur max {float(heat.max()):.2f}', flush=True)


if __name__ == '__main__':
    run(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 128)
