"""
Prepara para la web los modelos de BlendKit elegidos (ver picks.json):
quita lo que sobra, aligera la malla, centra, deja la fruta en 1 unidad, baja las texturas y exporta GLB.
Uso: blender -b --factory-startup --python tools/frutas/prep.py -- <carpeta_descargas> [frutas...]
"""
import json
import os
import sys

import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import lib  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(ROOT, 'public', 'models', 'frutas')
args = sys.argv[sys.argv.index('--') + 1:]
src, only = args[0], set(args[1:])
picks = json.load(open(os.path.join(HERE, 'picks.json'), encoding='utf-8'))


def tris_of(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)


def grape_mat():
    m = bpy.data.materials.new('grape')
    n = m.node_tree.nodes['Principled BSDF']
    n.inputs['Base Color'].default_value = lib.rgba('#3b1446')
    n.inputs['Roughness'].default_value = 0.32
    n.inputs['Coat Weight'].default_value = 0.35
    n.inputs['Sheen Weight'].default_value = 0.6
    n.inputs['Sheen Tint'].default_value = lib.rgba('#c9b6e8')
    n.inputs['Sheen Roughness'].default_value = 0.45
    stem = bpy.data.materials.new('grape_stem')
    s = stem.node_tree.nodes['Principled BSDF']
    s.inputs['Base Color'].default_value = lib.rgba('#6b7a3a')
    s.inputs['Roughness'].default_value = 0.7
    return m, stem


def ice_mat():
    m = bpy.data.materials.new('ice')
    n = m.node_tree.nodes['Principled BSDF']
    n.inputs['Base Color'].default_value = lib.rgba('#eef9ff')
    n.inputs['Roughness'].default_value = 0.06
    n.inputs['IOR'].default_value = 1.31
    n.inputs['Transmission Weight'].default_value = 1.0
    return m


for kind, p in picks.items():
    if only and kind not in only:
        continue
    lib.reset()
    bpy.ops.import_scene.gltf(filepath=os.path.join(src, p['src'], 'model.glb'))
    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    # Todo en coordenadas del mundo, sin padres.
    for o in meshes:
        mw = o.matrix_world.copy()
        o.parent = None
        o.matrix_world = mw
    keep = p.get('keep', 'all')
    if keep == 'largest':
        keep_obs = [max(meshes, key=lambda o: o.dimensions.x * o.dimensions.y * o.dimensions.z)]
    elif keep == 'all':
        keep_obs = meshes
    else:
        keep_obs = [o for o in meshes if any(k in o.name for k in keep)]
    for o in list(bpy.context.scene.objects):
        if o not in keep_obs:
            bpy.data.objects.remove(o, do_unlink=True)
    lib.select_only(*keep_obs)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    ob = lib.join(keep_obs, kind)

    if p.get('material') == 'grape':
        m, stem = grape_mat()
        ob.data.materials.clear()
        ob.data.materials.append(m)
        ob.data.materials.append(stem)
        # Las uvas son las piezas gruesas; el raspón, lo fino. Se separa por tamaño de cada pieza suelta.
        import bmesh
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        seen = set()
        for f in bm.faces:
            if f.index in seen:
                continue
            stack, island = [f], []
            seen.add(f.index)
            while stack:
                g = stack.pop()
                island.append(g)
                for e in g.edges:
                    for h in e.link_faces:
                        if h.index not in seen:
                            seen.add(h.index)
                            stack.append(h)
            vs = {v for g in island for v in g.verts}
            lo = Vector((min(v.co.x for v in vs), min(v.co.y for v in vs), min(v.co.z for v in vs)))
            hi = Vector((max(v.co.x for v in vs), max(v.co.y for v in vs), max(v.co.z for v in vs)))
            ext = sorted(hi - lo)
            thin = ext[1] < 0.35 * ext[2]
            for g in island:
                g.material_index = 1 if thin else 0
        bm.to_mesh(ob.data)
        bm.free()
    if p.get('material') == 'ice':
        ob.data.materials.clear()
        ob.data.materials.append(ice_mat())

    sub = p.get('subdiv', 0)
    if sub:
        # Las normales que trae el GLB son de la malla gruesa: fuera, para que el suavizado salga redondo.
        lib.select_only(ob)
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
        if p.get('weld'):
            bpy.ops.object.mode_set(mode='EDIT')
            bpy.ops.mesh.select_all(action='SELECT')
            bpy.ops.mesh.remove_doubles(threshold=p['weld'])
            bpy.ops.object.mode_set(mode='OBJECT')
        md = ob.modifiers.new('sub', 'SUBSURF')
        md.levels = md.render_levels = sub
        lib.apply_modifiers(ob)
    for poly in ob.data.polygons:
        poly.use_smooth = True

    target = p.get('tris', 14000)
    before = tris_of(ob)
    if before > target * 1.1:
        md = ob.modifiers.new('dec', 'DECIMATE')
        md.ratio = target / before
        md.use_collapse_triangulate = True
        lib.apply_modifiers(ob)

    # Centro en el medio de la caja y lado mayor = 1.
    bpy.context.view_layer.update()
    pts = [ob.matrix_world @ Vector(c) for c in ob.bound_box]
    lo = Vector((min(v.x for v in pts), min(v.y for v in pts), min(v.z for v in pts)))
    hi = Vector((max(v.x for v in pts), max(v.y for v in pts), max(v.z for v in pts)))
    s = p.get('size', 1.0) / max(hi - lo)
    ob.location = -(lo + hi) / 2 * s
    ob.scale = (s, s, s)
    rot = p.get('rot')
    if rot:
        import math
        ob.rotation_euler = [math.radians(a) for a in rot]
    lib.select_only(ob)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    size = p.get('tex', 1024)
    for img in bpy.data.images:
        if img.size[0] > size or img.size[1] > size:
            img.scale(min(size, img.size[0]), min(size, img.size[1]))

    path = os.path.join(OUT, kind + '.glb')
    lib.export_glb([ob], path)
    print(f'PREP {kind}: {before} -> {tris_of(ob)} tris, {os.path.getsize(path) // 1024} KB')
