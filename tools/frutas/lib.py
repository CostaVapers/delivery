"""
Utilidades comunes para modelar, texturizar, hornear, renderizar y exportar las frutas.
Se ejecuta dentro de Blender (5.x):  blender -b --factory-startup --python tools/frutas/run.py -- <frutas>
"""
import math
import os
import random

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector, kdtree, noise

TAU = math.tau

# ───────────────────────────── escena ─────────────────────────────


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    for kind in ('OPTIX', 'CUDA'):
        try:
            prefs.compute_device_type = kind
            (prefs.refresh_devices if hasattr(prefs, 'refresh_devices') else prefs.get_devices)()
            if any(d.type == kind for d in prefs.devices):
                break
        except Exception:
            pass
    for d in prefs.devices:
        d.use = d.type != 'CPU'
    sc.cycles.device = 'GPU'
    sc.view_settings.view_transform = 'AgX'
    try:
        sc.view_settings.look = 'AgX - Medium High Contrast'
    except Exception:
        pass
    return sc


def link(ob):
    bpy.context.scene.collection.objects.link(ob)
    return ob


def obj_from_bm(name, bm, smooth=True, sharp=None):
    me = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    if smooth:
        me.shade_smooth()
    if sharp:
        me.set_sharp_from_angle(angle=math.radians(sharp))
    return link(bpy.data.objects.new(name, me))


def empty(name):
    return link(bpy.data.objects.new(name, None))


def select_only(*obs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]


def apply_modifiers(ob):
    select_only(ob)
    for m in list(ob.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)


def join(obs, name):
    obs = [o for o in obs if o is not None]
    if len(obs) > 1:
        select_only(*obs)
        bpy.ops.object.join()
    ob = obs[0]
    ob.name = name
    return ob


def parent(ob, root):
    mw = ob.matrix_world.copy()
    ob.parent = root
    ob.matrix_world = mw


# ───────────────────────────── ruido y formas ─────────────────────────────


def fbm(p, octaves=4, lac=2.0, gain=0.5, seed=0.0):
    """Ruido fractal en [-1, 1] aprox."""
    a, f, s = 1.0, 1.0, 0.0
    off = Vector((seed * 17.13, seed * 5.71, seed * 11.3))
    for _ in range(octaves):
        s += a * noise.noise((p + off) * f)
        a *= gain
        f *= lac
    return s


def vnoise(p, seed=0.0):
    return noise.noise_vector(p + Vector((seed * 7.1, seed * 3.3, seed * 9.7)))


def smoothstep(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


def wrap(a):
    return (a + math.pi) % TAU - math.pi


def fib_points(n, seed=1, jitter=0.35):
    """n direcciones repartidas por la esfera (espiral de Fibonacci con algo de desorden natural)."""
    rnd = random.Random(seed)
    pts = []
    ga = math.pi * (3 - math.sqrt(5))
    for i in range(n):
        z = 1 - (i + 0.5) / n * 2 + rnd.uniform(-jitter, jitter) / n
        z = max(-1.0, min(1.0, z))
        r = math.sqrt(max(0.0, 1 - z * z))
        th = ga * i + rnd.uniform(-jitter, jitter) * ga
        pts.append(Vector((math.cos(th) * r, math.sin(th) * r, z)).normalized())
    return pts


def kd_of(points):
    kd = kdtree.KDTree(len(points))
    for i, p in enumerate(points):
        kd.insert(p, i)
    kd.balance()
    return kd


# ───────────────────────────── geometría ─────────────────────────────


def ico(sub=5):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1.0)
    return bm


def uvsphere(segs, rings):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=1.0)
    return bm


def bm_add(dst, src, matrix=None):
    """Copia la malla src dentro de dst (con transformación) y libera src."""
    me = bpy.data.meshes.new('tmp')
    src.to_mesh(me)
    src.free()
    if matrix is not None:
        me.transform(matrix)
    dst.from_mesh(me)
    bpy.data.meshes.remove(me)


def frame(z_axis, y_hint):
    """Matriz 3x3 con Z = z_axis y la Y lo más cerca posible de y_hint."""
    z = z_axis.normalized()
    y = (y_hint - z * y_hint.dot(z))
    if y.length < 1e-5:
        y = Vector((0, 1, 0)) if abs(z.y) < 0.9 else Vector((1, 0, 0))
        y = y - z * y.dot(z)
    y.normalize()
    x = y.cross(z)
    return Matrix((x, y, z)).transposed()


def tube_bm(points, radii, sides=12):
    """Tubo a lo largo de una polilínea, con radio variable (tallos, rabillos). Extremos con tapa redondeada."""
    bm = bmesh.new()
    rings = []
    prev_x = None
    for i, p in enumerate(points):
        t = (points[min(i + 1, len(points) - 1)] - points[max(i - 1, 0)]).normalized()
        if prev_x is None:
            hint = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))
            prev_x = (hint - t * hint.dot(t)).normalized()
        else:
            prev_x = (prev_x - t * prev_x.dot(t)).normalized()
        y = t.cross(prev_x)
        ring = []
        for k in range(sides):
            a = TAU * k / sides
            ring.append(bm.verts.new(p + (prev_x * math.cos(a) + y * math.sin(a)) * radii[i]))
        rings.append(ring)
    for i in range(len(rings) - 1):
        for k in range(sides):
            bm.faces.new((rings[i][k], rings[i][(k + 1) % sides], rings[i + 1][(k + 1) % sides], rings[i + 1][k]))
    for ring, p, sgn in ((rings[0], points[0], -1), (rings[-1], points[-1], 1)):
        t = (points[-1] - points[-2]) if sgn > 0 else (points[1] - points[0])
        c = bm.verts.new(p + t.normalized() * sgn * radii[0 if sgn < 0 else -1] * 0.35)
        for k in range(sides):
            bm.faces.new((ring[k], ring[(k + 1) % sides], c))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return bm


def bezier(p0, p1, p2, p3, n):
    out = []
    for i in range(n):
        t = i / (n - 1)
        out.append(p0 * (1 - t) ** 3 + p1 * 3 * (1 - t) ** 2 * t + p2 * 3 * (1 - t) * t * t + p3 * t ** 3)
    return out


def lathe_bm(segments, angle=TAU, segs=128, cap_mat=0):
    """
    Revoluciona un perfil (r, z) alrededor de Z.
    segments: [(puntos, material), ...] que se encadenan (el primer punto de cada tramo repite el último del anterior).
    Con ángulo < 2π, cierra las dos caras de corte con cap_mat.
    """
    pts, mats = [], []
    for k, (seg, m) in enumerate(segments):
        s = seg if k == 0 else seg[1:]
        for p in s:
            if pts:
                mats.append(m)
            pts.append(p)
    full = angle >= TAU - 1e-6
    nk = segs if full else segs + 1
    a0 = -angle / 2
    bm = bmesh.new()
    rings = []
    for r, z in pts:
        if r < 1e-6:
            v = bm.verts.new((0, 0, z))
            rings.append([v] * nk)
        else:
            rings.append([bm.verts.new((r * math.cos(a0 + angle * k / segs), r * math.sin(a0 + angle * k / segs), z)) for k in range(nk)])
    for i in range(len(pts) - 1):
        for k in range(segs):
            k2 = (k + 1) % nk if full else k + 1
            vs = []
            for v in (rings[i][k], rings[i][k2], rings[i + 1][k2], rings[i + 1][k]):
                if v not in vs:
                    vs.append(v)
            if len(vs) >= 3:
                try:
                    f = bm.faces.new(vs)
                    f.material_index = mats[i]
                except ValueError:
                    pass
    if not full:
        for k in (0, segs):
            vs = []
            for ring in rings:
                if ring[k] not in vs:
                    vs.append(ring[k])
            f = bm.faces.new(vs)
            f.material_index = cap_mat
            bmesh.ops.triangulate(bm, faces=[f], quad_method='BEAUTY', ngon_method='EAR_CLIP')
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return bm


def line(p0, p1, n):
    return [(p0[0] + (p1[0] - p0[0]) * i / (n - 1), p0[1] + (p1[1] - p0[1]) * i / (n - 1)) for i in range(n)]


def arc(cx, cz, rx, rz, a0, a1, n):
    return [(cx + rx * math.cos(a0 + (a1 - a0) * i / (n - 1)), cz + rz * math.sin(a0 + (a1 - a0) * i / (n - 1))) for i in range(n)]


def disc_profile(R, h, b, flat_mat=1, rim_mat=0, n_flat=48, n_rim=18, bulge=0.0):
    """
    Rodaja: cara plana arriba y abajo (pulpa) y canto de piel. b es el redondeo de la arista del corte
    (pequeño: un cuchillo deja arista viva) y bulge lo que abomba la piel hacia fuera.
    """
    rim = arc(R - b, h / 2 - b, b, b, math.pi / 2, 0, 5)
    for i in range(1, n_rim - 1):
        t = i / (n_rim - 1)
        z = (h / 2 - b) * (1 - 2 * t)
        rim.append((R + bulge * math.sin(math.pi * t), z))
    rim += arc(R - b, -h / 2 + b, b, b, 0, -math.pi / 2, 5)
    return [
        (line((0, h / 2), (R - b, h / 2), n_flat), flat_mat),
        (rim, rim_mat),
        (line((R - b, -h / 2), (0, -h / 2), n_flat), flat_mat),
    ]


def leaf_bm(length, width, segs_l=22, segs_w=10, curl=0.2, droop=0.0, twist=0.0, serr=0.0, serr_n=14,
            rug=0.0, seed=0, thick=0.006, shape=None, veins=7, xform=None, drape=None):
    """
    Hoja: rejilla a lo largo del nervio (Y), anchura variable, borde aserrado, bordes curvados hacia arriba (curl),
    caída hacia la punta (droop), torsión y arrugas entre nervios (rug). Con grosor. Atributos lu (0 base → 1 punta)
    y lv (-1 borde, 0 nervio, 1 borde). xform la coloca; drape(co, u, v) puede apoyarla sobre otra superficie
    (antes de darle grosor, para que no se aplaste).
    """
    bm = bmesh.new()
    lu_l = bm.verts.layers.float.new('lu')
    lv_l = bm.verts.layers.float.new('lv')
    grid = []
    for i in range(segs_l + 1):
        u = i / segs_l
        w = (shape(u) if shape else math.sin(math.pi * min(1.0, u ** 0.85)) ** 0.9) * width * 0.5
        if serr:
            saw = (u * serr_n + seed * 0.37) % 1.0
            w *= 1 - serr * saw * smoothstep(0.05, 0.25, u) * (1 - smoothstep(0.85, 1.0, u))
        row = []
        for j in range(segs_w + 1):
            v = j / segs_w * 2 - 1
            x = v * w
            y = u * length
            z = curl * v * v * w + droop * u * u * length
            # el nervio central queda hundido y las zonas entre nervios abombadas
            z -= 0.10 * w * math.exp(-(v / 0.12) ** 2) * (1 - u)
            if rug:
                lat = math.sin((u * veins - abs(v) * 0.9) * math.pi)
                z += rug * width * (0.5 + 0.5 * lat) * (1 - abs(v)) * math.sin(math.pi * u)
            z += 0.01 * length * fbm(Vector((x * 6, y * 6, seed)), 2)
            ang = twist * u
            x, z = x * math.cos(ang) - z * math.sin(ang), x * math.sin(ang) + z * math.cos(ang)
            co = Vector((x, y, z))
            if xform is not None:
                co = xform @ co
            if drape is not None:
                co = drape(co, u, v)
            vert = bm.verts.new(co)
            vert[lu_l] = u
            vert[lv_l] = v
            row.append(vert)
        grid.append(row)
    for i in range(segs_l):
        for j in range(segs_w):
            bm.faces.new((grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-7)
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=thick)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return bm


# ───────────────────────────── materiales ─────────────────────────────


def hexrgb(h):
    """Hex sRGB -> lineal (lo que esperan los nodos de color)."""
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def rgba(h):
    return (*hexrgb(h), 1.0)


class Mat:
    """Ayudante para montar materiales de nodos procedurales."""

    def __init__(self, name):
        self.mat = bpy.data.materials.new(name)
        try:
            self.mat.use_nodes = True
        except Exception:
            pass
        self.nt = self.mat.node_tree
        self.nt.nodes.clear()
        self.out = self.n('ShaderNodeOutputMaterial')
        self.bsdf = self.n('ShaderNodeBsdfPrincipled')
        self.link(self.bsdf.outputs[0], self.out.inputs['Surface'])
        tc = self.n('ShaderNodeTexCoord')
        self.obj = tc.outputs['Object']
        sep = self.n('ShaderNodeSeparateXYZ')
        self.link(self.obj, sep.inputs[0])
        self.x, self.y, self.z = sep.outputs
        self.color = self.rough = None
        self.params = {}

    # básicos
    def n(self, kind, **inputs):
        node = self.nt.nodes.new(kind)
        for k, v in inputs.items():
            if k in node.inputs.keys():
                self.set_in(node, k, v)
            else:
                setattr(node, k, v)
        return node

    def set_in(self, node, key, v):
        sock = node.inputs[key]
        if isinstance(v, bpy.types.NodeSocket):
            self.link(v, sock)
        elif isinstance(v, str):
            sock.default_value = rgba(v)
        else:
            sock.default_value = v

    def link(self, a, b):
        self.nt.links.new(a, b)

    def attr(self, name):
        return self.n('ShaderNodeAttribute', attribute_name=name).outputs['Fac']

    def comb(self, a, b, c):
        n = self.n('ShaderNodeCombineXYZ')
        for i, v in enumerate((a, b, c)):
            self.set_in(n, i, v)
        return n.outputs[0]

    def polar(self):
        r = self.vec('LENGTH', self.comb(self.x, self.y, 0.0))
        a = self.math('ARCTAN2', self.y, self.x)
        return r, a

    # matemáticas
    def math(self, op, a, b=0.0, c=None, clamp=False):
        n = self.n('ShaderNodeMath', operation=op, use_clamp=clamp)
        self.set_in(n, 0, a)
        self.set_in(n, 1, b)
        if c is not None:
            self.set_in(n, 2, c)
        return n.outputs[0]

    def add(self, a, b): return self.math('ADD', a, b)
    def sub(self, a, b): return self.math('SUBTRACT', a, b)
    def mul(self, a, b): return self.math('MULTIPLY', a, b)
    def absv(self, a): return self.math('ABSOLUTE', a)

    def vec(self, op, a, b=(0, 0, 0)):
        n = self.n('ShaderNodeVectorMath', operation=op)
        self.set_in(n, 0, a)
        self.set_in(n, 1, b)
        return n.outputs['Value'] if op in ('LENGTH', 'DOT_PRODUCT', 'DISTANCE') else n.outputs['Vector']

    def mr(self, v, a0, a1, b0=0.0, b1=1.0, smooth=True):
        n = self.n('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP' if smooth else 'LINEAR')
        self.set_in(n, 'Value', v)
        n.inputs['From Min'].default_value = a0
        n.inputs['From Max'].default_value = a1
        n.inputs['To Min'].default_value = b0
        n.inputs['To Max'].default_value = b1
        return n.outputs['Result']

    def mix(self, fac, a, b, blend='MIX'):
        n = self.n('ShaderNodeMix', data_type='RGBA', blend_type=blend)
        self.set_in(n, 'Factor', fac)
        self.set_in(n, 6, a)
        self.set_in(n, 7, b)
        return n.outputs[2]

    def lerp(self, fac, a, b):
        n = self.n('ShaderNodeMix', data_type='FLOAT')
        self.set_in(n, 'Factor', fac)
        self.set_in(n, 2, a)
        self.set_in(n, 3, b)
        return n.outputs[0]

    def ramp(self, fac, stops, interp='EASE'):
        n = self.n('ShaderNodeValToRGB')
        cr = n.color_ramp
        cr.interpolation = interp
        while len(cr.elements) > 1:
            cr.elements.remove(cr.elements[-1])
        for i, (pos, col) in enumerate(stops):
            el = cr.elements[0] if i == 0 else cr.elements.new(pos)
            el.position = pos
            el.color = rgba(col) if isinstance(col, str) else col
        self.set_in(n, 'Fac', fac)
        return n.outputs['Color']

    # texturas
    def noise(self, vec=None, scale=5.0, detail=4.0, rough=0.5, distort=0.0, out='Fac'):
        n = self.n('ShaderNodeTexNoise')
        n.inputs['Scale'].default_value = scale
        n.inputs['Detail'].default_value = detail
        n.inputs['Roughness'].default_value = rough
        n.inputs['Distortion'].default_value = distort
        self.link(vec if vec is not None else self.obj, n.inputs['Vector'])
        return n.outputs[out]

    def voronoi(self, vec=None, scale=5.0, feature='F1', randomness=1.0, out='Distance'):
        n = self.n('ShaderNodeTexVoronoi', feature=feature)
        n.inputs['Scale'].default_value = scale
        n.inputs['Randomness'].default_value = randomness
        self.link(vec if vec is not None else self.obj, n.inputs['Vector'])
        return n.outputs[out]

    def scaled(self, sx, sy, sz, vec=None, off=(0, 0, 0)):
        n = self.n('ShaderNodeMapping')
        self.link(vec if vec is not None else self.obj, n.inputs['Vector'])
        n.inputs['Scale'].default_value = (sx, sy, sz)
        n.inputs['Location'].default_value = off
        return n.outputs[0]

    def warp(self, vec=None, amount=0.1, scale=3.0):
        """Coordenadas deformadas con ruido: rompe la regularidad de los patrones."""
        v = vec if vec is not None else self.obj
        nz = self.n('ShaderNodeTexNoise')
        nz.inputs['Scale'].default_value = scale
        nz.inputs['Detail'].default_value = 2.0
        self.link(v, nz.inputs['Vector'])
        c = self.vec('SUBTRACT', nz.outputs['Color'], (0.5, 0.5, 0.5))
        s = self.n('ShaderNodeVectorMath', operation='SCALE')
        self.link(c, s.inputs[0])
        s.inputs['Scale'].default_value = amount
        return self.vec('ADD', v, s.outputs['Vector'])

    def finish(self, color, rough, height=None, bump=0.3, dist=0.01, **bsdf):
        """Conecta todo al Principled. bsdf: entradas extra con espacios cambiados por _ (Subsurface_Weight...)."""
        self.color, self.rough = color, rough
        self.set_in(self.bsdf, 'Base Color', color)
        self.set_in(self.bsdf, 'Roughness', rough)
        if height is not None:
            b = self.n('ShaderNodeBump')
            b.inputs['Strength'].default_value = bump
            b.inputs['Distance'].default_value = dist
            self.link(height, b.inputs['Height'])
            self.link(b.outputs['Normal'], self.bsdf.inputs['Normal'])
        for k, v in bsdf.items():
            self.set_in(self.bsdf, k.replace('_', ' '), v)
        self.params = bsdf
        return self


def assign(ob, *mats):
    # Sin clear(): vaciar los huecos reinicia el material de cada cara.
    slots = ob.data.materials
    for i, m in enumerate(mats):
        m = m.mat if isinstance(m, Mat) else m
        if i < len(slots):
            slots[i] = m
        else:
            slots.append(m)


# ───────────────────────────── horneado ─────────────────────────────


def uv_unwrap(ob, margin=0.006):
    select_only(ob)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=margin, area_weight=0.0, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')


def new_image(name, size, data=True):
    img = bpy.data.images.new(name, size, size, alpha=False)
    img.colorspace_settings.name = 'Non-Color' if data else 'sRGB'
    return img


def _target(mat, img):
    nt = mat.node_tree
    node = nt.nodes.get('__bake__') or nt.nodes.new('ShaderNodeTexImage')
    node.name = '__bake__'
    node.image = img
    for n in nt.nodes:
        n.select = False
    nt.nodes.active = node
    node.select = True


def _bake(low, high, kind, img, samples, **kw):
    for m in low.data.materials:
        _target(m, img)
    sc = bpy.context.scene
    sc.cycles.samples = samples
    if high is not None:
        select_only(low, high)
        bpy.context.view_layer.objects.active = low
        bpy.ops.object.bake(type=kind, use_selected_to_active=True, cage_extrusion=0.025, margin=16, use_clear=True, **kw)
    else:
        select_only(low)
        bpy.ops.object.bake(type=kind, margin=16, use_clear=True, **kw)


def _emit(low, high, mats, which, img, samples=4):
    """Hornea un valor del material (color o rugosidad) llevándolo a emisión: exacto, sin luz."""
    saved = []
    for m in mats:
        sock = getattr(m, which)
        nt = m.nt
        prev = m.out.inputs['Surface'].links[0].from_socket
        em = nt.nodes.new('ShaderNodeEmission')
        if isinstance(sock, bpy.types.NodeSocket):
            nt.links.new(sock, em.inputs['Color'])
        elif isinstance(sock, str):
            em.inputs['Color'].default_value = rgba(sock)
        else:
            em.inputs['Color'].default_value = (sock, sock, sock, 1)
        nt.links.new(em.outputs[0], m.out.inputs['Surface'])
        saved.append((nt, m, prev, em))
    _bake(low, high, 'EMIT', img, samples)
    for nt, m, prev, em in saved:
        nt.links.new(prev, m.out.inputs['Surface'])
        nt.nodes.remove(em)


def _px(img):
    a = np.empty(len(img.pixels), dtype=np.float32)
    img.pixels.foreach_get(a)
    return a.reshape(-1, 4)


def bake_part(part, all_lows):
    """
    De una pieza de alto detalle (con su material procedural) saca la versión ligera para la web:
    malla reducida + UV + texturas horneadas (color con oclusión, rugosidad, normales) + material glTF.
    part: dict(high, mats, ratio, size, ao, nstr, base, bsdf, name)
    """
    bpy.context.view_layer.update()
    high = part['high']
    name = part.get('name', high.name)
    size = part.get('size', 1024)
    ratio = part.get('ratio', 0.25)
    base = part.get('base') or high
    if ratio >= 1 and base is high:
        low, src = high, None  # se hornea en su sitio
    else:
        me = base.data.copy()
        low = link(bpy.data.objects.new(name + '_web', me))
        low.matrix_world = base.matrix_world.copy()
        if ratio < 1:
            mod = low.modifiers.new('dec', 'DECIMATE')
            mod.ratio = ratio
            mod.use_collapse_triangulate = True
            apply_modifiers(low)
        low.data.materials.clear()
        low.data.materials.append(bpy.data.materials.new(name + '_bake'))
        src = high
        if base is not high:
            bpy.data.objects.remove(base)
    # La malla ligera no debe tapar los rayos de oclusión del original.
    for o in all_lows + [low]:
        if o is not high:
            for attr in ('visible_shadow', 'visible_diffuse', 'visible_glossy', 'visible_transmission', 'visible_volume_scatter'):
                setattr(o, attr, False)
    uv_unwrap(low)

    col = new_image(name + '_col', size, data=False)
    rough = new_image(name + '_rgh', size)
    nrm = new_image(name + '_nrm', size)
    mats = part['mats']
    _emit(low, src, mats, 'color', col)
    _emit(low, src, mats, 'rough', rough)
    _bake(low, src, 'NORMAL', nrm, 4, normal_space='TANGENT')
    ao = part.get('ao', 0.6)
    if ao > 0:
        occ = new_image(name + '_ao', size)
        bpy.context.scene.world.light_settings.distance = part.get('ao_dist', 0.12)
        _bake(low, src, 'AO', occ, 48)
        c = _px(col)
        o = _px(occ)[:, :1]
        c[:, :3] *= (1 - ao) + ao * o ** 1.2
        col.pixels.foreach_set(c.ravel())
        bpy.data.images.remove(occ)

    if os.environ.get('FRUTAS_DEBUG'):
        for img in (col, rough, nrm):
            img.filepath_raw = os.path.join(os.environ['FRUTAS_DEBUG'], img.name + '.png')
            img.file_format = 'PNG'
            img.save()
    low.data.materials.clear()
    low.data.materials.append(export_material(name, col, rough, nrm, part.get('nstr', 1.0), part.get('bsdf', {})))
    low.name = name
    low.data.name = name
    return low


def export_material(name, col, rough, nrm, nstr, bsdf):
    """Material final, solo con texturas y valores que glTF entiende."""
    m = Mat(name)
    ic = m.n('ShaderNodeTexImage')
    ic.image = col
    ir = m.n('ShaderNodeTexImage')
    ir.image = rough
    inm = m.n('ShaderNodeTexImage')
    inm.image = nrm
    nm = m.n('ShaderNodeNormalMap')
    nm.inputs['Strength'].default_value = nstr
    m.link(ic.outputs['Color'], m.bsdf.inputs['Base Color'])
    sep = m.n('ShaderNodeSeparateColor')
    m.link(ir.outputs['Color'], sep.inputs[0])
    m.link(sep.outputs[1], m.bsdf.inputs['Roughness'])
    m.link(inm.outputs['Color'], nm.inputs['Color'])
    m.link(nm.outputs['Normal'], m.bsdf.inputs['Normal'])
    for k, v in bsdf.items():
        key = k.replace('_', ' ')
        if key.startswith('Subsurface'):
            continue  # glTF no lo lleva; en la web se imita
        m.set_in(m.bsdf, key, v)
    return m.mat


# ───────────────────────────── estudio y render ─────────────────────────────


def studio(bg='#160c1e'):
    """Estudio de fotografía de producto: caja de luz principal suave, dos contraluces de contorno, relleno y cenital."""
    sc = bpy.context.scene
    w = bpy.data.worlds.new('estudio')
    try:
        w.use_nodes = True
    except Exception:
        pass
    bgn = w.node_tree.nodes['Background']
    bgn.inputs['Color'].default_value = rgba(bg)
    bgn.inputs['Strength'].default_value = 0.6
    sc.world = w

    def area(name, loc, size, power, color='#ffffff', sy=None):
        ld = bpy.data.lights.new(name, 'AREA')
        ld.shape = 'RECTANGLE'
        ld.size = size
        ld.size_y = sy or size
        ld.energy = power
        ld.color = hexrgb(color)
        ob = link(bpy.data.objects.new(name, ld))
        ob.location = loc
        ob.rotation_euler = (-Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        return ob

    area('key', (-2.4, -2.8, 2.2), 2.6, 260, '#fff4e6')
    area('rimL', (-2.6, 2.6, 0.9), 0.45, 240, '#ffe4c8', 3.0)
    area('rimR', (2.7, 2.3, 1.4), 0.45, 260, '#ffd6ad', 3.0)
    area('fill', (3.0, -2.6, 0.2), 3.2, 45, '#d6e2ff')
    area('top', (0.3, 0.2, 3.4), 1.6, 80, '#ffffff')


def camera(lens=90):
    cd = bpy.data.cameras.new('cam')
    cd.lens = lens
    cd.dof.use_dof = True
    cd.dof.aperture_fstop = 8
    cam = link(bpy.data.objects.new('cam', cd))
    bpy.context.scene.camera = cam
    return cam


def frame_object(root, cam, fill=0.95):
    pts = []
    for o in root.children_recursive:
        if o.type == 'MESH' and not o.hide_render:
            pts += [o.matrix_world @ Vector(c) for c in o.bound_box]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    center = (lo + hi) / 2
    size = (hi - lo).length * 0.82
    fov = 2 * math.atan(36 / 2 / cam.data.lens)
    dist = size / fill / (2 * math.tan(fov / 2))
    d = Vector((0, -1, 0.22)).normalized()
    cam.location = center + d * dist
    cam.rotation_euler = (center - cam.location).to_track_quat('-Z', 'Y').to_euler()
    cam.data.dof.focus_distance = dist


def render_views(root, path, angles=((0, 0, 0), (0, 0, 130), (40, 0, 250)), res=640, samples=128):
    """Renderiza desde varios ángulos y los junta en una tira PNG."""
    sc = bpy.context.scene
    sc.render.resolution_x = sc.render.resolution_y = res
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    sc.render.film_transparent = False
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGB'
    cam = sc.camera
    tiles = []
    base = root.rotation_euler.copy()
    for i, (rx, ry, rz) in enumerate(angles):
        root.rotation_euler = (base.x + math.radians(rx), base.y + math.radians(ry), base.z + math.radians(rz))
        bpy.context.view_layer.update()
        frame_object(root, cam)
        tmp = path.replace('.png', f'__{i}.png')
        sc.render.filepath = tmp
        bpy.ops.render.render(write_still=True)
        img = bpy.data.images.load(tmp)
        tiles.append(_px(img).reshape(res, res, 4))
        bpy.data.images.remove(img)
        os.remove(tmp)
    root.rotation_euler = base
    strip = np.concatenate(tiles, axis=1)
    out = bpy.data.images.new('strip', res * len(tiles), res, alpha=False)
    out.pixels.foreach_set(strip.ravel())
    out.filepath_raw = path
    out.file_format = 'PNG'
    out.save()
    bpy.data.images.remove(out)


def export_glb(objs, path):
    select_only(*objs)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format='GLB',
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_tangents=True,
        export_materials='EXPORT',
        export_image_format='WEBP',
        export_image_quality=88,
        export_draco_mesh_compression_enable=False,
        export_animations=False,
        export_cameras=False,
        export_lights=False,
        export_extras=False,
    )
