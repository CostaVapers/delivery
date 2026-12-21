"""
Genera las frutas 3D de la web.

  blender -b --factory-startup --python tools/frutas/run.py -- [frutas...] [--sin-render] [--sin-web]

Por cada fruta: modela la versión de alto detalle con materiales procedurales, hace renders de referencia
con Cycles desde varios ángulos (tools/frutas/out/<fruta>.png), hornea el detalle en texturas sobre una malla
ligera, renderiza esa versión web para compararla (<fruta>_web.png) y la exporta a public/models/frutas/<fruta>.glb.
"""
import importlib
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import lib  # noqa: E402
import fruits  # noqa: E402

importlib.reload(lib)
importlib.reload(fruits)

ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(HERE, 'out')
GLB = os.path.join(ROOT, 'public', 'models', 'frutas')

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
flags = {a for a in argv if a.startswith('--')}
kinds = [a for a in argv if not a.startswith('--')] or list(fruits.BUILD)
os.makedirs(OUT, exist_ok=True)

for kind in kinds:
    t0 = time.time()
    lib.reset()
    root, parts = fruits.BUILD[kind]()
    lib.studio()
    lib.camera()
    if '--sin-render' not in flags:
        lib.render_views(root, os.path.join(OUT, f'{kind}.png'), angles=fruits.ANGLES.get(kind, ((0, 0, 0), (0, 0, 130), (40, 0, 250))))
    if '--sin-web' in flags:
        print(f'[frutas] {kind}: {time.time() - t0:.0f}s (solo render)')
        continue
    # Se hornea y exporta en la orientación de modelado (la web gira cada fruta a su manera).
    view_rot = root.rotation_euler.copy()
    root.rotation_euler = (0, 0, 0)
    lib.bpy.context.view_layer.update()
    lows = []
    for p in parts:
        lows.append(lib.bake_part(p, lows))
    for p in parts:
        if p['high'] not in lows:
            p['high'].hide_render = True
    web = lib.empty(kind + '_web_root')
    for lo in lows:
        lib.parent(lo, web)
        for attr in ('visible_shadow', 'visible_diffuse', 'visible_glossy', 'visible_transmission', 'visible_volume_scatter'):
            setattr(lo, attr, True)
    if '--sin-render' not in flags:
        web.rotation_euler = view_rot
        lib.render_views(web, os.path.join(OUT, f'{kind}_web.png'), angles=fruits.ANGLES.get(kind, ((0, 0, 0),))[:1], samples=96)
        web.rotation_euler = (0, 0, 0)
        lib.bpy.context.view_layer.update()
    for lo in lows:
        mw = lo.matrix_world.copy()
        lo.parent = None
        lo.matrix_world = mw
    path = os.path.join(GLB, f'{kind}.glb')
    lib.export_glb(lows, path)
    tris = sum(sum(len(f.vertices) - 2 for f in lo.data.polygons) for lo in lows)
    print(f'[frutas] {kind}: {tris} triángulos, {os.path.getsize(path) / 1024:.0f} KB, {time.time() - t0:.0f}s')
