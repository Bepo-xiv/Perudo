"""Icône de l'application : un dé gravé du poisson, posé sur le tapis.

    node masks.js <dossier>/masks
    python icon.py <dossier> ../app/icons [taille] [échantillons]
"""
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector
from PIL import Image
from scipy import ndimage

from dice import HIGH, RADIUS, heights, reset

N = 560                             # points par côté de face
RED, IVORY = (.56, .018, .012), (.90, .84, .72)
VIEW = 2.38                        # largeur cadrée, en tailles de dé
ICONS = {                           # fichier : (taille, part de l'image gardée)
    'icon-512.png': (512, .78), 'icon-192.png': (192, .78), 'apple-touch-icon.png': (180, .78),
    'icon-maskable-512.png': (512, 1),
}


def sample(a, zoom=1):
    """Valeurs de la face (y vers le bas) aux N × N points de la grille."""
    k = ((np.arange(N) / (N - 1) - .5) / zoom + .5) * HIGH - .5
    return ndimage.map_coordinates(a, np.meshgrid(k, k, indexing='ij'), order=1, mode='nearest')


def die(faces):
    """Dé arrondi, gravures comprises. faces : (axe droite, axe bas, relief, peinture)."""
    c = np.linspace(-.5, .5, N)
    u, v = np.meshgrid(c, c)
    idx = np.arange(N * N).reshape(N, N)
    quad = np.stack([idx[:-1, :-1], idx[1:, :-1], idx[1:, 1:], idx[:-1, 1:]], -1).reshape(-1, 4)
    pos, paint, quads = [], [], []
    for k, (right, down, h, ink) in enumerate(faces):
        zoom = 1.2 if k == 0 else 1                             # poisson lisible en tout petit
        right, down = np.array(right, 'f8'), np.array(down, 'f8')
        p = u[..., None] * right + v[..., None] * down + .5 * np.cross(down, right)
        core = np.clip(p, RADIUS - .5, .5 - RADIUS)
        n = p - core
        n /= np.linalg.norm(n, axis=-1, keepdims=True)
        pos.append((core + (RADIUS + sample(h, zoom))[..., None] * n).reshape(-1, 3))
        paint.append(sample(ink, zoom).reshape(-1))
        quads.append(quad + k * N * N)
    pos, paint, quads = np.concatenate(pos), np.concatenate(paint), np.concatenate(quads)
    me = bpy.data.meshes.new('Die')
    me.vertices.add(len(pos))
    me.vertices.foreach_set('co', pos.astype('f4').ravel())
    me.loops.add(quads.size)
    me.loops.foreach_set('vertex_index', quads.astype('i4').ravel())
    me.polygons.add(len(quads))
    me.polygons.foreach_set('loop_start', np.arange(0, quads.size, 4, dtype='i4'))
    me.update(calc_edges=True)
    me.polygons.foreach_set('use_smooth', np.ones(len(quads), bool))
    me.attributes.new('paint', 'FLOAT', 'POINT').data.foreach_set('value', paint.astype('f4'))
    o = bpy.data.objects.new('Die', me)
    bpy.context.scene.collection.objects.link(o)
    return o


def material(name, **inputs):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    n, l = mat.node_tree.nodes, mat.node_tree.links
    s = n['Principled BSDF']
    for key, value in inputs.items():
        s.inputs[key.replace('_', ' ')].default_value = value
    return mat, n, l, s


def resin():
    mat, n, l, s = material('Resin', Subsurface_Weight=.12, Subsurface_Scale=.05, Coat_Weight=.6, Coat_Roughness=.06)
    ink = n.new('ShaderNodeAttribute')
    ink.attribute_name = 'paint'
    mix = n.new('ShaderNodeMix')
    mix.data_type = 'RGBA'
    mix.inputs[6].default_value, mix.inputs[7].default_value = (*RED, 1), (*IVORY, 1)
    l.new(ink.outputs['Fac'], mix.inputs[0])
    l.new(mix.outputs[2], s.inputs['Base Color'])
    # Micro-rayures : le brillant n'est jamais parfaitement uniforme.
    noise = n.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value, noise.inputs['Detail'].default_value = 7, 8
    ramp = n.new('ShaderNodeMapRange')
    ramp.inputs['To Min'].default_value, ramp.inputs['To Max'].default_value = .16, .34
    l.new(noise.outputs[0], ramp.inputs[0])
    l.new(ramp.outputs[0], s.inputs['Roughness'])
    return mat


def felt():
    """Tapis : une surface mate couverte de fibres courtes."""
    bpy.ops.mesh.primitive_plane_add(size=9)
    o = bpy.context.object
    mat, *_ = material('Felt', Base_Color=(.016, .185, .075, 1), Roughness=1, Sheen_Weight=.35, Sheen_Roughness=.5)
    o.data.materials.append(mat)
    rng = np.random.default_rng(4)
    count, steps = 420_000, 4
    root = np.column_stack([rng.uniform(-2.3, 2.3, (count, 2)), np.zeros(count)])
    a = rng.uniform(0, 2 * np.pi, count)
    lean = np.column_stack([np.cos(a), np.sin(a), rng.uniform(.25, .9, count)]) * rng.uniform(.012, .034, count)[:, None]
    curl = rng.normal(0, .006, (count, 3))
    t = np.linspace(0, 1, steps)[None, :, None]
    points = root[:, None] + lean[:, None] * t + curl[:, None] * t ** 2
    points[..., 2] = np.maximum(points[..., 2], 0)
    hair = bpy.data.hair_curves.new('Fibres')
    hair.add_curves([steps] * count)
    hair.attributes['position'].data.foreach_set('vector', points.astype('f4').ravel())
    hair.attributes.new('radius', 'FLOAT', 'POINT').data.foreach_set(
        'value', np.tile(np.linspace(.0021, .0010, steps), count).astype('f4'))
    hair.materials.append(mat)
    bpy.context.scene.collection.objects.link(bpy.data.objects.new('Fibres', hair))


def light(loc, size, colour, power):
    d = bpy.data.lights.new('Area', 'AREA')
    d.shape, d.size, d.size_y, d.color, d.energy = 'RECTANGLE', *size, colour, power
    o = bpy.data.objects.new('Area', d)
    o.location = loc
    o.rotation_euler = (Vector((0, 0, .4)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.collection.objects.link(o)


def main(folder, out, size=1024, samples=192):
    faces = heights(os.path.join(folder, 'masks'), ['poisson'])
    pip = {v: faces[v - 2] for v in range(2, 7)}
    s = reset()
    # Dessus : poisson. Devant : 2, à droite : 3 ; les faces opposées font 7.
    o = die([
        ((1, 0, 0), (0, -1, 0), *faces[5]), ((1, 0, 0), (0, 1, 0), *pip[6]),
        ((1, 0, 0), (0, 0, -1), *pip[2]), ((-1, 0, 0), (0, 0, -1), *pip[5]),
        ((0, 1, 0), (0, 0, -1), *pip[3]), ((0, -1, 0), (0, 0, -1), *pip[4]),
    ])
    o.data.materials.append(resin())
    o.location = (0, 0, .512)
    o.rotation_euler = (0, 0, math.radians(-24))
    felt()

    light((-1.9, 2.9, 4.3), (2.6, 1.6), (1, .95, .88), 370)      # grande boîte à lumière
    light((3.6, -1.2, 2.2), (.8, 2.6), (1, .82, .62), 110)
    light((-1.6, -4.2, 2.0), (3.0, .8), (.90, .94, 1), 170)
    s.world = bpy.data.worlds.new('World')
    s.world.use_nodes = True
    s.world.node_tree.nodes['Background'].inputs[0].default_value = (.16, .18, .17, 1)

    cam = bpy.data.cameras.new('Cam')
    far = 7.5
    cam.angle = 2 * math.atan(VIEW / 2 / far)
    c = bpy.data.objects.new('Cam', cam)
    tilt = math.radians(58)                                      # hauteur de l'œil sur l'horizon
    c.location = (0, -far * math.cos(tilt), .47 + far * math.sin(tilt))
    c.rotation_euler = (math.pi / 2 - tilt, 0, 0)
    cam.dof.use_dof, cam.dof.focus_distance, cam.dof.aperture_fstop = True, far - .45, 1.1
    s.collection.objects.link(c)
    s.camera = c

    s.render.resolution_x = s.render.resolution_y = size
    s.cycles.samples = samples
    s.cycles.use_denoising = False
    s.view_settings.view_transform = 'Khronos PBR Neutral'
    s.render.filepath = os.path.join(folder, 'icon.png')
    bpy.ops.render.render(write_still=True)
    export(s.render.filepath, out)


def export(path, out):
    """Coins légèrement assombris, puis une image par usage."""
    big = np.asarray(Image.open(path).convert('RGB'), 'f8')
    size = len(big)
    g = np.linspace(-1, 1, size)
    r2 = g[:, None] ** 2 + g[None] ** 2
    big = Image.fromarray(np.clip(big * (1 - .26 * np.clip(r2 - .35, 0, None))[..., None] + .5, 0, 255).astype('u1'))
    os.makedirs(out, exist_ok=True)
    for name, (px, part) in ICONS.items():
        m = size * (1 - part) / 2
        icon = big.resize((px, px), Image.LANCZOS, box=(m, m, size - m, size - m))
        if px > 200:                                             # palette affinée : fichier trois fois plus léger
            icon = icon.quantize(256, method=Image.Quantize.MAXCOVERAGE, kmeans=8, dither=Image.Dither.NONE)
        icon.save(os.path.join(out, name), optimize=True)


if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    main(*a[:2], *map(int, a[2:]))
