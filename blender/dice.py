"""Dés : forme arrondie, relief gravé et éclairage, calculés dans Blender.

    node masks.js <dossier>/masks
    python dice.py <dossier> ../app/dice

Produit dans app/dice/ :
  relief.png   normales (R, G) et occlusion ambiante (B) des 17 faces gravées
  paint.png    peinture au fond des gravures (points et symboles)
  light.png    reflets du studio, à trois niveaux de flou
  model.js     maillage du dé arrondi et lumière diffuse (harmoniques sphériques)
"""
import base64
import json
import math
import os
import sys

import bpy
import numpy as np
from PIL import Image
from scipy import ndimage

TILE, HIGH = 256, 512
COLS = 6
RADIUS = .125                       # arrondi des arêtes, en tailles de dé
PIPS = {2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8]}
LIGHT_RANGE = 12.0


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    return s


def mesh_object(name, verts, faces):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.update()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


# ---------- Relief des faces ----------

def heights(folder, names):
    """(profondeur, peinture) pour chaque face, en HIGH × HIGH, y vers le bas."""
    c = (np.arange(HIGH) + .5) / HIGH - .5
    x, y = np.meshgrid(c, c)
    out = []
    for v in range(2, 7):
        h = np.zeros((HIGH, HIGH))
        paint = np.zeros_like(h)
        for i in PIPS[v]:
            r = np.hypot(x - (i % 3 - 1) * .26, y - (i // 3 - 1) * .26) / .092
            h -= .042 * np.clip(1 - r ** 2, 0, 1) ** .8          # calotte creusée
            paint = np.maximum(paint, np.clip((.985 - r) * .092 * HIGH + .5, 0, 1))
        out.append((h, paint))
    for name in names:
        big = np.asarray(Image.open(os.path.join(folder, f'{name}.png')).convert('L'), 'f8') / 255
        inside = ndimage.distance_transform_edt(big > .5) / big.shape[0]
        t = np.clip(inside / .014, 0, 1)
        h = -.024 * np.sqrt(1 - (1 - t) ** 2)                    # fond plat, bords arrondis
        k = big.shape[0] // HIGH
        shrink = lambda a: a.reshape(HIGH, k, HIGH, k).mean((1, 3))
        out.append((ndimage.gaussian_filter(shrink(h), .7), shrink(big)))
    return out


def bake_tile(h):
    s = reset()
    c = (np.arange(HIGH) + .5) / HIGH - .5
    x, y = np.meshgrid(c, -c)                                    # Blender : y vers le haut
    verts = np.stack([x, y, h], -1).reshape(-1, 3)
    idx = np.arange(HIGH * HIGH).reshape(HIGH, HIGH)
    faces = np.stack([idx[1:, :-1], idx[1:, 1:], idx[:-1, 1:], idx[:-1, :-1]], -1).reshape(-1, 4)
    high = mesh_object('High', verts.tolist(), faces.tolist())
    for p in high.data.polygons:
        p.use_smooth = True
    low = mesh_object('Low', [(-.5, -.5, 0), (.5, -.5, 0), (.5, .5, 0), (-.5, .5, 0)], [(0, 1, 2, 3)])
    uv = low.data.uv_layers.new(name='UV')
    for loop, co in zip(uv.data, ((0, 0), (1, 0), (1, 1), (0, 1))):
        loop.uv = co
    mat = bpy.data.materials.new('Bake')
    mat.use_nodes = True
    low.data.materials.append(mat)
    img = bpy.data.images.new('Bake', TILE, TILE, float_buffer=True, is_data=True)
    node = mat.node_tree.nodes.new('ShaderNodeTexImage')
    node.image = img
    mat.node_tree.nodes.active = node
    high.select_set(True)
    low.select_set(True)
    bpy.context.view_layer.objects.active = low
    s.render.bake.use_selected_to_active = True
    s.render.bake.cage_extrusion = .02
    s.render.bake.margin = 0
    res = {}
    for kind, samples in (('NORMAL', 16), ('AO', 96)):
        s.cycles.samples = samples
        bpy.ops.object.bake(type=kind)
        px = np.empty(TILE * TILE * 4, 'f4')
        img.pixels.foreach_get(px)
        res[kind] = px.reshape(TILE, TILE, 4)[::-1, :, :3].copy()    # ligne 0 en haut
    return res['NORMAL'], res['AO'][..., 0]


def relief(folder, out):
    names = json.load(open(os.path.join(folder, 'names.json')))
    tiles = heights(folder, names)
    rows = math.ceil(len(tiles) / COLS)
    a = np.zeros((rows * TILE, COLS * TILE, 3), 'f4')
    a[...] = (.5, .5, 1)
    b = np.zeros((rows * TILE, COLS * TILE), 'f4')
    for i, (h, paint) in enumerate(tiles):
        n, ao = bake_tile(h)
        r, c = divmod(i, COLS)
        box = np.s_[r * TILE:(r + 1) * TILE, c * TILE:(c + 1) * TILE]
        a[box] = np.stack([n[..., 0], n[..., 1], ao], -1)
        k = HIGH // TILE
        b[box] = paint.reshape(TILE, k, TILE, k).mean((1, 3))
    Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype('u1')).save(os.path.join(out, 'relief.png'), optimize=True)
    Image.fromarray((np.clip(b, 0, 1) * 255 + .5).astype('u1')).save(os.path.join(out, 'paint.png'), optimize=True)
    return names, rows


# ---------- Forme ----------

def die_mesh():
    reset()
    bpy.ops.mesh.primitive_cube_add(size=1)
    o = bpy.context.object
    m = o.modifiers.new('Bevel', 'BEVEL')
    m.width, m.segments, m.profile = RADIUS, 7, .5
    bpy.ops.object.modifier_apply(modifier='Bevel')
    me = o.data
    me.calc_loop_triangles()
    co = np.array([v.co[:] for v in me.vertices])
    core = np.clip(co, -(.5 - RADIUS), .5 - RADIUS)              # normale exacte d'un cube arrondi
    n = (co - core) / np.linalg.norm(co - core, axis=1, keepdims=True)
    tris = np.array([t.vertices[:] for t in me.loop_triangles])
    return co, n, tris


# ---------- Lumière ----------

def emitter(name, loc, size, colour, power):
    bpy.ops.mesh.primitive_plane_add(size=1, location=loc)
    o = bpy.context.object
    o.name = name
    o.scale = (*size, 1)
    from mathutils import Vector
    o.rotation_euler = (-Vector(loc)).to_track_quat('Z', 'Y').to_euler()
    o.data.materials.append(shader(name, colour, power))


def shader(name, colour, power=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    n, l = mat.node_tree.nodes, mat.node_tree.links
    n.clear()
    out = n.new('ShaderNodeOutputMaterial')
    s = n.new('ShaderNodeEmission' if power else 'ShaderNodeBsdfDiffuse')
    s.inputs['Color'].default_value = (*colour, 1)
    if power:
        s.inputs['Strength'].default_value = power
    l.new(s.outputs[0], out.inputs['Surface'])
    return mat


def studio(folder):
    """Vue à 360° d'un studio : boîte à lumière au-dessus du tapis vert."""
    s = reset()
    bpy.ops.mesh.primitive_plane_add(size=40)
    bpy.context.object.data.materials.append(shader('Felt', (.022, .15, .07)))
    bpy.ops.mesh.primitive_cube_add(size=18, location=(0, 0, 8.9))
    bpy.context.object.data.materials.append(shader('Room', (.30, .22, .16)))
    emitter('Key', (-2.0, 2.3, 4.6), (3.4, 2.6), (1, .95, .87), 9.5)
    emitter('Fill', (4.6, .6, 2.6), (1.2, 3.6), (1, .80, .58), 3.2)
    emitter('Front', (.6, -5.0, 2.2), (4.0, .9), (.80, .90, 1), 2.6)
    cam = bpy.data.cameras.new('Pano')
    cam.type = 'PANO'
    cam.panorama_type = 'EQUIRECTANGULAR'
    o = bpy.data.objects.new('Pano', cam)
    o.location = (0, 0, .5)
    o.rotation_euler = (math.pi / 2, 0, 0)
    s.collection.objects.link(o)
    s.camera = o
    s.render.resolution_x, s.render.resolution_y = 512, 256
    s.cycles.samples = 256
    s.view_settings.view_transform = 'Raw'
    s.render.image_settings.file_format = 'OPEN_EXR'
    path = os.path.join(folder, 'studio.exr')
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)
    img = bpy.data.images.load(path)
    px = np.empty(512 * 256 * 4, 'f4')
    img.pixels.foreach_get(px)
    return px.reshape(256, 512, 4)[::-1, :, :3].copy()


def directions(w, h):
    """Direction de chaque pixel, dans le repère de l'écran (x droite, y bas, z joueur)."""
    lon = ((np.arange(w) + .5) / w - .5) * 2 * np.pi
    lat = (.5 - (np.arange(h) + .5) / h) * np.pi
    lon, lat = np.meshgrid(lon, lat)
    d = np.stack([np.cos(lat) * np.sin(lon), -np.cos(lat) * np.cos(lon), np.sin(lat)], -1)
    return d, np.cos(lat) * (2 * np.pi / w) * (np.pi / h)


def lighting(env, out):
    small = env.reshape(64, 4, 128, 4, 3).mean((1, 3))
    d, dw = directions(128, 64)
    d, dw, c = d.reshape(-1, 3), dw.reshape(-1), small.reshape(-1, 3)
    # Lumière diffuse : 9 harmoniques sphériques, déjà convoluées par le cosinus.
    x, y, z = d.T
    basis = np.stack([.282095 + 0 * x, .488603 * y, .488603 * z, .488603 * x, 1.092548 * x * y,
                      1.092548 * y * z, .315392 * (3 * z * z - 1), 1.092548 * x * z, .546274 * (x * x - y * y)])
    band = np.array([1, 2 / 3, 2 / 3, 2 / 3, .25, .25, .25, .25, .25])
    sh = (basis * dw) @ c * band[:, None]
    # Reflets : l'image nette, puis floutée par un lobe GGX.
    maps = [env.reshape(128, 2, 256, 2, 3).mean((1, 3))]
    big, _ = directions(256, 128)
    for alpha in (.10, .32):
        rows = []
        for row in big:
            dot = np.clip(row @ d.T, 0, 1)
            half = np.sqrt((1 + dot) / 2)
            k = dot * dw * alpha ** 2 / ((half ** 2) * (alpha ** 2 - 1) + 1) ** 2
            rows.append(k @ c / k.sum(1, keepdims=True))
        maps.append(np.array(rows))
    a = np.concatenate(maps)
    enc = np.sqrt(np.clip(a / LIGHT_RANGE, 0, 1))
    Image.fromarray((enc * 255 + .5).astype('u1')).save(os.path.join(out, 'light.png'), optimize=True)
    return sh


def main(folder, out):
    os.makedirs(out, exist_ok=True)
    names, rows = relief(os.path.join(folder, 'masks'), out)
    co, n, tris = die_mesh()
    sh = lighting(studio(folder), out)
    b64 = lambda a: base64.b64encode(a.tobytes()).decode()
    flip = np.array([1, -1, 1])                                   # vers le repère de l'écran
    model = {
        'faces': names, 'cols': COLS, 'rows': rows, 'radius': RADIUS, 'range': LIGHT_RANGE,
        'sh': np.round(sh, 4).tolist(),
        'position': b64(np.round(co * flip * 32767).astype('<i2')),
        'normal': b64(np.round(n * flip * 32767).astype('<i2')),
        'index': b64(tris.astype('<u2')),
    }
    with open(os.path.join(out, 'model.js'), 'w') as f:
        f.write("'use strict';\n/* Généré par blender/dice.py : ne pas modifier à la main. */\n")
        f.write(f'const DIE_MODEL = {json.dumps(model)};\n')


if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    main(*a)
