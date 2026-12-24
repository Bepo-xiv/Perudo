"""Rendu Cycles de l'explosion (images .vdb de vdb_write.py), vue de dessus, sur fond transparent.

    python explosion_render.py <dossier> <largeur> <échantillons> <image> [<image> ...]
"""
import math
import os
import sys

import bpy

VIEW = 6.5                 # largeur cadrée au sol : toute la boîte simulée
HEIGHT = 17                # de la caméra ; le nuage grossit en montant vers elle


def material():
    """Fumée éclairée de l'extérieur, et gaz chaud qui rayonne selon sa chaleur."""
    mat = bpy.data.materials.new('Cloud')
    mat.use_nodes = True
    n, l = mat.node_tree.nodes, mat.node_tree.links
    n.clear()
    out = n.new('ShaderNodeOutputMaterial')
    vol = n.new('ShaderNodeVolumePrincipled')
    vol.inputs['Color'].default_value = (.50, .40, .33, 1)
    vol.inputs['Anisotropy'].default_value = .2
    vol.inputs['Density Attribute'].default_value = ''
    dens, heat = n.new('ShaderNodeAttribute'), n.new('ShaderNodeAttribute')
    dens.attribute_name, heat.attribute_name = 'density', 'heat'

    k = n.new('ShaderNodeMath')
    k.operation = 'MULTIPLY'
    k.inputs[1].default_value = 13
    l.new(dens.outputs['Fac'], k.inputs[0])
    l.new(k.outputs[0], vol.inputs['Density'])

    ramp = n.new('ShaderNodeValToRGB')
    e = ramp.color_ramp.elements
    e[0].position, e[0].color = .10, (0, 0, 0, 1)
    e[1].position, e[1].color = 1, (1, .74, .34, 1)
    for p, c in ((.22, (.12, .006, .0, 1)), (.40, (.75, .09, .004, 1)), (.62, (1, .27, .02, 1)), (.80, (1, .48, .08, 1))):
        e.new(p).color = c
    l.new(heat.outputs['Fac'], ramp.inputs['Fac'])
    l.new(ramp.outputs['Color'], vol.inputs['Emission Color'])
    p = n.new('ShaderNodeMath')
    p.operation = 'POWER'
    p.inputs[1].default_value = 2.2
    g = n.new('ShaderNodeMath')
    g.operation = 'MULTIPLY'
    g.inputs[1].default_value = 34
    l.new(heat.outputs['Fac'], p.inputs[0])
    l.new(p.outputs[0], g.inputs[0])
    l.new(g.outputs[0], vol.inputs['Emission Strength'])
    l.new(vol.outputs[0], out.inputs['Volume'])
    return mat


def main(folder, width, samples, frames):
    folder = os.path.abspath(folder)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    s.cycles.samples = samples
    s.cycles.use_denoising = True
    s.cycles.volume_bounces = 3
    s.render.film_transparent = True
    s.render.resolution_x, s.render.resolution_y = width, width
    s.render.image_settings.file_format = 'PNG'
    s.render.image_settings.color_mode = 'RGBA'
    s.view_settings.view_transform = 'Standard'
    s.view_settings.exposure = -.35

    cam = bpy.data.cameras.new('Cam')
    cam.angle = 2 * math.atan(VIEW / 2 / HEIGHT)
    co = bpy.data.objects.new('Cam', cam)
    co.location = (0, 0, HEIGHT)
    s.collection.objects.link(co)
    s.camera = co
    for rot, power, col in (((.85, -.7, 0), 5.0, (1, .92, .80)), ((-1.0, .9, 0), 2.2, (.70, .82, 1))):
        li = bpy.data.lights.new('Sun', 'SUN')
        li.energy, li.color, li.angle = power, col, .25
        lo = bpy.data.objects.new('Sun', li)
        lo.rotation_euler = rot
        s.collection.objects.link(lo)
    w = bpy.data.worlds.new('World')
    s.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes.get('Background') or w.node_tree.nodes.new('ShaderNodeBackground')
    bg.inputs[0].default_value = (.50, .60, .62, 1)
    bg.inputs[1].default_value = .4

    mat = material()
    for f in frames:
        bpy.ops.object.volume_import(filepath=os.path.join(folder, 'vdb', f'{f:03d}.vdb'))
        o = bpy.context.object
        o.location, o.rotation_euler = (0, 0, 0), (0, 0, 0)
        o.data.materials.append(mat)
        s.render.filepath = os.path.join(folder, 'frames', f'{f:03d}.png')
        bpy.ops.render.render(write_still=True)
        bpy.data.objects.remove(o)


if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    main(a[0], int(a[1]), int(a[2]), [int(v) for v in a[3:]])
