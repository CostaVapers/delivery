"""
Revisa modelos descargados (GLB): los importa, los centra, los ilumina con el estudio y renderiza 2 vistas.
Uso: blender -b --factory-startup --python tools/frutas/review.py -- <carpeta_descargas> <carpeta_salida>
Cada subcarpeta de <carpeta_descargas> tiene un model.glb.
"""
import json
import os
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lib  # noqa: E402

args = sys.argv[sys.argv.index('--') + 1:]
src, out = args[0], args[1]
only = set(args[2:])
os.makedirs(out, exist_ok=True)
report = {}

for name in sorted(os.listdir(src)):
    glb = os.path.join(src, name) if name.endswith('.glb') else os.path.join(src, name, 'model.glb')
    name = name.removesuffix('.glb')
    if not os.path.isfile(glb) or (only and name not in only):
        continue
    lib.reset()
    bpy.ops.import_scene.gltf(filepath=glb)
    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    root = lib.empty('root')
    for o in bpy.context.scene.objects:
        if o.parent is None and o is not root:
            lib.parent(o, root)
    bpy.context.view_layer.update()
    pts = [o.matrix_world @ Vector(c) for o in meshes for c in o.bound_box]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    s = 1.0 / max((hi - lo).length, 1e-6)
    root.scale = (s, s, s)
    root.location = -(lo + hi) / 2 * s
    tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in meshes)
    imgs = sorted({f'{i.name}:{i.size[0]}x{i.size[1]}' for i in bpy.data.images if i.size[0]})
    mats = sorted({m.name for o in meshes for m in o.data.materials if m})
    report[name] = {'tris': tris, 'meshes': len(meshes), 'images': imgs, 'materials': mats,
                    'size': [round(v, 3) for v in (hi - lo)]}
    print('REVIEW', name, json.dumps(report[name]))
    lib.studio()
    lib.camera()
    lib.render_views(root, os.path.join(out, name + '.png'), angles=((0, 0, 0), (0, 0, 120)), res=384, samples=48)

with open(os.path.join(out, 'report.json'), 'w') as f:
    json.dump(report, f, indent=1)
