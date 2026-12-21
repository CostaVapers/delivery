"""
Modelos de alto detalle de cada fruta, con materiales procedurales PBR.
Cada constructor devuelve (raíz, piezas). Una pieza es un dict para lib.bake_part:
  high   objeto de alto detalle (ya emparentado a la raíz)
  mats   lista de lib.Mat que usa
  base   (opcional) malla de la que sale la versión ligera, si no es la propia high
  ratio  proporción de triángulos que se queda la versión ligera
  size   resolución de las texturas
  bsdf   valores que viajan en el glTF (Coat_Weight, Sheen_Weight, Transmission_Weight, IOR...)
Unidades: la fruta mide aprox. 1 de alto o ancho.
"""
import math
import random

import bmesh
from mathutils import Matrix, Vector

from lib import (TAU, Mat, arc, assign, bezier, bm_add, disc_profile, empty, fbm, fib_points, frame, ico, join,
                 kd_of, lathe_bm, leaf_bm, line, link, obj_from_bm, parent, smoothstep, tube_bm, uvsphere, vnoise, wrap)

BUILD = {}
ANGLES = {}


def fruit(name, angles=None):
    def deco(fn):
        BUILD[name] = fn
        if angles:
            ANGLES[name] = angles
        return fn
    return deco


def wobble(bm, amp, freq, seed=0.0):
    """Deformación suave de baja frecuencia: nada es perfectamente redondo ni plano."""
    for v in bm.verts:
        v.co += vnoise(v.co * freq, seed) * amp


def ellipsoid(rx, ry, rz, segs=14, rings=10):
    bm = uvsphere(segs, rings)
    for v in bm.verts:
        v.co = Vector((v.co.x * rx, v.co.y * ry, v.co.z * rz))
    return bm


def dup(ob):
    """Copia enlazada a la escena con su propia malla."""
    c = ob.copy()
    c.data = ob.data.copy()
    return link(c)


def set_attr(bm, name, value):
    lay = bm.verts.layers.float.get(name) or bm.verts.layers.float.new(name)
    for v in bm.verts:
        v[lay] = value(v) if callable(value) else value


# ───────────────────────────── materiales comunes ─────────────────────────────


def leaf_mat(name, base=('#2c6417', '#4a8d24'), vein='#8fc25a', tip=None, rough=0.42, sheen=0.4, lateral=7):
    """Hoja con nervio central y laterales, borde algo más oscuro, punta seca opcional."""
    m = Mat(name)
    lu, lv = m.attr('lu'), m.attr('lv')
    alv = m.absv(lv)
    var = m.noise(scale=9, detail=5)
    col = m.ramp(var, [(0.3, base[0]), (0.7, base[1])])
    edge = m.mr(alv, 0.75, 1.0)
    col = m.mix(m.mul(edge, 0.45), col, '#1d4610')
    mid = m.mr(alv, 0.07, 0.0)
    lat = m.math('SINE', m.mul(m.sub(m.mul(lu, lateral), m.mul(alv, 0.9)), math.pi))
    latv = m.mul(m.mr(lat, 0.92, 1.0), m.mr(alv, 0.1, 0.85, 1.0, 0.0))
    veins = m.math('MAXIMUM', mid, m.mul(latv, 0.7))
    col = m.mix(m.mul(veins, 0.6), col, vein)
    if tip:
        dry = m.mr(m.add(lu, m.mul(m.sub(var, 0.5), 0.2)), 0.78, 0.98)
        col = m.mix(dry, col, tip)
    r = m.add(rough, m.mul(m.sub(var, 0.5), 0.15))
    h = m.add(m.mul(veins, -0.6), m.mul(m.noise(scale=60, detail=3), 0.4))
    return m.finish(col, r, h, bump=0.35, dist=0.004, Sheen_Weight=sheen, Sheen_Roughness=0.4,
                    Sheen_Tint=(0.85, 1.0, 0.8, 1.0), Subsurface_Weight=0.25, Subsurface_Radius=(0.4, 1.0, 0.3),
                    Subsurface_Scale=0.02)


def stem_mat(name, green='#6f8f2e', wood='#6b4a26', fuzz=0.3):
    m = Mat(name)
    var = m.noise(scale=14, detail=4)
    t = m.mr(m.attr('tu'), 0.55, 1.0)
    col = m.mix(t, m.ramp(var, [(0.3, green), (0.8, '#8ea845')]), wood)
    streak = m.noise(m.scaled(40, 40, 3), scale=1, detail=3)
    col = m.mix(m.mul(streak, 0.3), col, '#3c2a14', 'MULTIPLY')
    return m.finish(col, m.add(0.45, m.mul(var, 0.15)), streak, bump=0.4, dist=0.003, Sheen_Weight=fuzz,
                    Sheen_Roughness=0.5, Subsurface_Weight=0.1)


def stem(points, radii, sides=10):
    """Tallo con atributo tu (0 en la fruta → 1 en la punta) para el degradado verde → leñoso."""
    bm = tube_bm(points, radii, sides)
    total = sum((points[i + 1] - points[i]).length for i in range(len(points) - 1))
    lay = bm.verts.layers.float.new('tu')
    for v in bm.verts:
        best, acc, bi = 1e9, 0.0, 0.0
        for i in range(len(points) - 1):
            a, b = points[i], points[i + 1]
            ab = b - a
            t = max(0.0, min(1.0, (v.co - a).dot(ab) / ab.length_squared))
            d = (a + ab * t - v.co).length
            if d < best:
                best, bi = d, (acc + ab.length * t) / total
            acc += ab.length
        v[lay] = bi
    return bm


# ───────────────────────────── fresa ─────────────────────────────


def berry_shape(d):
    """Forma de fresa a partir de una dirección: hombros anchos, cono hacia la punta, hueco del cáliz, asimetría."""
    z = d.z
    phi = math.atan2(d.y, d.x)
    w = 0.5 * (0.52 + 0.48 * smoothstep(-1.05, 0.5, z))
    w *= 1 + 0.035 * math.sin(3 * phi + 0.7) * (0.5 + 0.5 * z) + 0.045 * fbm(d * 1.2, 3, seed=1)
    zz = z * (0.40 if z > 0 else 0.66)
    zz -= 0.085 * math.exp(-(1 - z) / 0.03)          # hueco del cáliz
    zz += 0.015 * fbm(d * 2.0, 2, seed=4)
    x = d.x * w + 0.06 * max(0.0, -z) ** 2            # la punta no queda centrada
    return Vector((x, d.y * w, zz))


def shaped(sub, fn, name):
    """Malla ligera con la misma forma (sin el microdetalle) para la web."""
    bm = ico(sub)
    for v in bm.verts:
        v.co = fn(v.co.normalized())
    return obj_from_bm(name, bm)


@fruit('strawberry', angles=((0, 0, 0), (0, 0, 140), (55, 0, 230)))
def strawberry():
    root = empty('strawberry')
    bm = ico(6)
    bm.verts.ensure_lookup_table()
    seeds = [d for d in fib_points(250, seed=7, jitter=0.3) if d.z < 0.80 and d.z > -0.985]
    kd = kd_of(seeds)
    dl = bm.verts.layers.float.new('dimp')
    dirs = []
    for v in bm.verts:
        d = v.co.normalized()
        dirs.append(d)
        z = d.z
        v.co = berry_shape(d)
        _, _, dist = kd.find(d)
        scale = 0.55 + 0.45 * smoothstep(0.75, 0.1, z)    # semillas más pequeñas cerca de los hombros
        v[dl] = 1 - smoothstep(0.0, 0.062 * (0.7 + 0.3 * scale), dist)
    bm.normal_update()
    for v, d in zip(bm.verts, dirs):
        depth = 0.010 * (0.6 + 0.4 * smoothstep(0.75, 0.0, d.z)) * smoothstep(0.82, 0.6, d.z)
        v.co -= v.normal * depth * v[dl] ** 1.2
        v.co += v.normal * 0.002 * (1 - v[dl])             # el entre-semillas abomba un poco
    bm.normal_update()
    body = obj_from_bm('strawberry_body', bm)
    from mathutils.bvhtree import BVHTree
    bvh = BVHTree.FromPolygons([v.co for v in body.data.vertices], [p.vertices for p in body.data.polygons])

    # Aquenios (las «semillas»): pequeñas lágrimas metidas en su hoyuelo, apuntando hacia la punta.
    vkd = kd_of(dirs)
    me = body.data
    sb = bmesh.new()
    rnd = random.Random(3)
    for s in seeds:
        _, idx, _ = vkd.find(s)
        vtx = me.vertices[idx]
        p, n = vtx.co.copy(), vtx.normal.copy()
        size = (0.55 + 0.45 * smoothstep(0.75, 0.1, s.z)) * rnd.uniform(0.85, 1.1)
        e = ellipsoid(0.0085 * size, 0.014 * size, 0.008 * size, 10, 7)
        set_attr(e, 'rnd', rnd.random())
        down = Vector((0, 0, -1)) + Vector((rnd.uniform(-.3, .3), rnd.uniform(-.3, .3), 0))
        m = frame(n, down).to_4x4()
        m.translation = p + n * 0.0025 * size
        bm_add(sb, e, m)
    seeds_ob = obj_from_bm('strawberry_seeds', sb)

    mb = Mat('strawberry_flesh')
    dimp = mb.attr('dimp')
    big = mb.noise(scale=2.2, detail=5)
    fine = mb.noise(scale=55, detail=3)
    col = mb.ramp(big, [(0.30, '#7f0812'), (0.50, '#b5141f'), (0.68, '#d8262b'), (0.85, '#e9452f')])
    top = mb.mr(mb.add(mb.z, mb.mul(mb.sub(big, 0.5), 0.12)), 0.2, 0.33)
    col = mb.mix(mb.mul(top, 0.45), col, '#ee6a3e')
    col = mb.mix(mb.mr(mb.z, 0.30, 0.34), col, '#f0c98c')
    col = mb.mix(mb.mul(dimp, 0.45), col, '#5c0510')
    spark = mb.mr(mb.voronoi(scale=170), 0.12, 0.0)
    col = mb.mix(mb.mul(spark, 0.25), col, '#ff9a8a')
    rough = mb.add(mb.add(0.2, mb.mul(fine, 0.14)), mb.mul(dimp, 0.12))
    h = mb.add(mb.mul(fine, 0.4), mb.mul(spark, 0.25))
    mb.finish(col, rough, h, bump=0.12, dist=0.004,
              Subsurface_Weight=0.35, Subsurface_Radius=(1.0, 0.22, 0.12), Subsurface_Scale=0.05,
              Coat_Weight=0.35, Coat_Roughness=0.12, Specular_IOR_Level=0.55)
    ms = Mat('strawberry_seed')
    sr = ms.attr('rnd')
    ms.finish(ms.ramp(sr, [(0.0, '#e2c25a'), (0.45, '#c9933c'), (1.0, '#8c3a1f')]), 0.32,
              ms.noise(scale=400, detail=2), bump=0.2, dist=0.001, Subsurface_Weight=0.2)
    assign(body, mb)
    assign(seeds_ob, ms)
    for f in seeds_ob.data.polygons:
        f.material_index = 0
    body_hi = join([body, seeds_ob], 'strawberry_hi')
    body = shaped(4, berry_shape, 'strawberry_low')

    # Cáliz: sépalos que salen del hueco y se apoyan sobre los hombros, y un rabillo peludo.
    lb = bmesh.new()
    n = 9

    def make_drape(lift):
        def drape(co, u, v):
            # Proyecta el sépalo desde el centro de la fresa sobre su piel (conserva su anchura) y
            # lo separa un poco; la punta se despega y se riza hacia fuera.
            hit, nrm, _, _ = bvh.ray_cast(Vector((0, 0, 0.05)), (co - Vector((0, 0, 0.05))).normalized())
            if hit is None:
                return co
            want = 0.004 + lift * u ** 2.6 + 0.008 * abs(v) * u
            return hit + nrm * want
        return drape

    for k in range(n):
        a = TAU * k / n + rnd.uniform(-0.15, 0.15)
        L = rnd.uniform(0.27, 0.36)
        shape = (lambda u: (1 - u) ** 0.8 * math.sin(math.pi * min(1.0, u * 2.2 + 0.1)) ** 0.6)
        m = Matrix.Rotation(a - math.pi / 2, 4, 'Z') @ Matrix.Rotation(math.radians(-25), 4, 'X')
        m.translation = Vector((0, 0, 0.33))
        leaf = leaf_bm(L, 0.15, 20, 8, curl=0.2, twist=rnd.uniform(-0.3, 0.3), shape=shape,
                       seed=k, thick=0.005, xform=m, drape=make_drape(rnd.uniform(0.04, 0.11)))
        bm_add(lb, leaf)
    sepals = obj_from_bm('strawberry_sepals', lb)
    pts = bezier(Vector((0, 0, 0.27)), Vector((0, 0, 0.42)), Vector((0.03, 0.02, 0.5)), Vector((0.09, 0.03, 0.58)), 14)
    st = obj_from_bm('strawberry_stem', stem(pts, [0.026 - 0.007 * i / 13 for i in range(14)], 12))
    ml = leaf_mat('strawberry_calyx', base=('#2e6a14', '#4f8f22'), tip='#9b8a48', sheen=0.5)
    mst = stem_mat('strawberry_stalk', green='#4d7a1e', wood='#6b7a2c', fuzz=0.35)
    assign(sepals, ml)
    assign(st, mst)
    calyx = join([sepals, st], 'strawberry_calyx')
    for o in (body, body_hi, calyx):
        parent(o, root)
    body.hide_render = True
    root.rotation_euler = (math.radians(-12), 0, 0)
    return root, [
        dict(name='strawberry_body', high=body_hi, base=body, mats=[mb, ms], ratio=1, size=1024,
             bsdf=dict(Coat_Weight=0.35, Coat_Roughness=0.12)),
        dict(name='strawberry_calyx', high=calyx, mats=[ml, mst], ratio=1, size=512, ao=0.4,
             bsdf=dict(Sheen_Weight=0.6, Sheen_Roughness=0.4, Sheen_Tint=(0.85, 1.0, 0.8, 1.0))),
    ]


# ───────────────────────────── cítricos ─────────────────────────────


def chan(m, color, i=0):
    s = m.n('ShaderNodeSeparateColor')
    m.link(color, s.inputs[0])
    return s.outputs[i]


def citrus_face(m, R, nseg, pulp, pith, peel, membrane='#fff3c0', core='#fff8dc', pith_w=0.09, peel_w=0.03):
    """
    Cara cortada de un cítrico: piel, albedo blanco con borde irregular, gajos llenos de vesículas de zumo
    (lágrimas alargadas hacia el centro, cada una con su brillo), membranas finas y translúcidas, corazón blanco.
    """
    r, a = m.polar()
    rn = m.math('DIVIDE', r, R)
    seg = TAU / nseg
    wob = m.mul(m.sub(m.noise(scale=5, detail=3), 0.5), 0.3 * seg)
    la = m.sub(m.math('FLOORED_MODULO', m.add(m.add(a, math.pi), wob), seg), seg / 2)
    arcd = m.mul(m.sub(seg / 2, m.absv(la)), r)
    memb = m.mul(m.mr(arcd, 0.0065, 0.0015), m.mr(rn, 0.06, 0.12))
    # vesículas: celdas alargadas en la dirección radial
    vec = m.warp(m.comb(m.mul(rn, 11.0), m.mul(m.mul(a, rn), 30.0), m.mul(m.z, 25.0)), 0.18, 1.5)
    ves = m.voronoi(vec, scale=1.0)
    edge = m.voronoi(vec, scale=1.0, feature='DISTANCE_TO_EDGE')
    vr = chan(m, m.voronoi(vec, scale=1.0, out='Color'))
    dome = m.mr(ves, 0.6, 0.05)
    seam = m.mr(edge, 0.06, 0.0)
    col = m.ramp(m.add(m.mul(dome, 0.55), m.mul(vr, 0.45)), [(0.0, pulp[0]), (0.5, pulp[1]), (1.0, pulp[2])])
    col = m.mix(m.mul(seam, 0.55), col, pulp[0])
    col = m.mix(m.mul(memb, 0.7), col, membrane)
    corem = m.mr(m.add(rn, m.mul(m.sub(m.noise(scale=12), 0.5), 0.04)), 0.09, 0.05)
    star = m.mul(m.mr(m.absv(la), 0.06, 0.0), m.mr(rn, 0.17, 0.06))
    col = m.mix(m.math('MAXIMUM', corem, star), col, core)
    edge_n = m.mul(m.sub(m.noise(scale=7, detail=4), 0.5), 0.035)
    p0 = 1 - pith_w - peel_w
    pithm = m.mr(m.add(rn, edge_n), p0 - 0.006, p0 + 0.006)
    col = m.mix(pithm, col, pith)
    peelm = m.mr(m.add(rn, m.mul(edge_n, 0.3)), 1 - peel_w - 0.003, 1 - peel_w + 0.003)
    col = m.mix(peelm, col, peel)
    pulpm = m.mul(m.sub(1.0, pithm), m.sub(1.0, m.math('MAXIMUM', memb, corem)))
    rough = m.lerp(pulpm, 0.45, m.add(0.03, m.mul(seam, 0.25)))
    h = m.add(m.mul(m.sub(dome, m.mul(seam, 0.5)), pulpm), m.mul(pithm, 0.45))
    return col, rough, h


def peel_mat(name, cols, pore=130):
    m = Mat(name)
    var = m.noise(scale=4, detail=5)
    pores = m.voronoi(scale=pore)
    pit = m.mr(pores, 0.32, 0.0)
    col = m.ramp(var, [(0.3, cols[0]), (0.6, cols[1]), (0.85, cols[2])])
    col = m.mix(m.mul(pit, 0.25), col, '#000000', 'MULTIPLY')
    h = m.add(m.mul(pit, -0.8), m.mul(m.noise(scale=25, detail=4), 0.4))
    return m.finish(col, m.add(0.3, m.mul(pit, 0.2)), h, bump=0.35, dist=0.004,
                    Subsurface_Weight=0.15, Subsurface_Radius=(1.0, 0.7, 0.3), Subsurface_Scale=0.02, Coat_Weight=0.2,
                    Coat_Roughness=0.25)


def citrus(kind, R, h, nseg, pulp, pith, peel, peel_cols, pith_w=0.09, segs=180, seed=1):
    root = empty(kind)

    def build(n_flat, n_rim, sg, name):
        bm = lathe_bm(disc_profile(R, h, 0.005, flat_mat=1, rim_mat=0, n_flat=n_flat, n_rim=n_rim, bulge=0.01), segs=sg)
        for v in bm.verts:
            r = math.hypot(v.co.x, v.co.y)
            # la pulpa se hincha un poco fuera del corte y la rodaja no tiene el mismo grosor en todas partes
            if abs(v.co.z) > h * 0.45 and r < R * (1 - pith_w):
                v.co.z += math.copysign(0.006, v.co.z) * math.sin(math.pi * r / (R * (1 - pith_w)))
            v.co.z += 0.01 * fbm(Vector((v.co.x * 2, v.co.y * 2, seed)), 2)
        wobble(bm, 0.006, 1.6, seed=seed)
        return obj_from_bm(name, bm, sharp=50)

    ob = build(64, 12, segs, kind + '_slice')
    low = build(14, 8, 72, kind + '_low')
    skin = peel_mat(kind + '_peel', peel_cols)
    mf = Mat(kind + '_flesh')
    col, rough, hgt = citrus_face(mf, R, nseg, pulp, pith, peel, pith_w=pith_w)
    mf.finish(col, rough, hgt, bump=1.0, dist=0.012,
              Subsurface_Weight=0.7, Subsurface_Radius=(1.0, 0.85, 0.35), Subsurface_Scale=0.15,
              Coat_Weight=0.9, Coat_Roughness=0.03, IOR=1.36)
    assign(ob, skin, mf)
    parent(ob, root)
    parent(low, root)
    low.hide_render = True
    root.rotation_euler = (math.radians(62), 0, math.radians(10))
    return root, [dict(name=kind, high=ob, base=low, mats=[skin, mf], ratio=1, size=1024, ao=0.35,
                       bsdf=dict(Coat_Weight=0.8, Coat_Roughness=0.04))]


@fruit('lemon', angles=((0, 0, 0), (-50, 0, 40), (75, 20, 200)))
def lemon():
    return citrus('lemon', 0.5, 0.12, 10, ('#e2b400', '#f5d22a', '#fff08a'), '#f8efc6', '#f0c412',
                  ('#e2b20a', '#f2cb1c', '#d6a10a'), pith_w=0.075, seed=1)


@fruit('lime', angles=((0, 0, 0), (-50, 0, 40), (75, 20, 200)))
def lime():
    return citrus('lime', 0.46, 0.11, 10, ('#8fbf2a', '#b3dc4a', '#dff59a'), '#eef6d2', '#3c8a1c',
                  ('#2c7614', '#3f9026', '#246612'), pith_w=0.06, seed=2)


@fruit('orange', angles=((0, 0, 0), (-50, 0, 40), (75, 20, 200)))
def orange():
    return citrus('orange', 0.52, 0.13, 11, ('#e8640a', '#ff8c1a', '#ffbd5c'), '#fff1d8', '#f07812',
                  ('#e8700a', '#f58a19', '#d6600a'), pith_w=0.09, seed=3)


# ───────────────────────────── kiwi ─────────────────────────────


@fruit('kiwi', angles=((0, 0, 0), (-50, 0, 40), (75, 20, 200)))
def kiwi():
    R, h = 0.46, 0.13
    root = empty('kiwi')
    def build(n_flat, n_rim, sg, name):
        bm = lathe_bm(disc_profile(R, h, 0.008, flat_mat=1, rim_mat=0, n_flat=n_flat, n_rim=n_rim, bulge=0.012), segs=sg)
        for v in bm.verts:
            r = math.hypot(v.co.x, v.co.y)
            if abs(v.co.z) > h * 0.45:
                # la pulpa interior (más blanda) se hincha un poco; el corazón queda algo hundido
                s = math.copysign(1, v.co.z)
                v.co.z += s * (0.005 * math.exp(-((r / R - 0.45) / 0.2) ** 2) - 0.003 * math.exp(-((r / R) / 0.12) ** 2))
            v.co.z += 0.008 * fbm(Vector((v.co.x * 2, v.co.y * 2, 5)), 2)
        wobble(bm, 0.007, 1.8, seed=2)
        return obj_from_bm(name, bm, sharp=50)

    ob = build(64, 14, 180, 'kiwi_slice')
    low = build(14, 8, 72, 'kiwi_low')
    parent(low, root)
    low.hide_render = True

    mf = Mat('kiwi_flesh')
    r, a = mf.polar()
    rn = mf.math('DIVIDE', r, R)
    nz = mf.noise(scale=6, detail=4)
    ring = mf.add(rn, mf.mul(mf.sub(nz, 0.5), 0.07))
    # Rayos finos que salen del corazón hacia la piel.
    rays = mf.noise(mf.comb(mf.mul(rn, 1.5), mf.mul(a, 14.0), 0.0), scale=4, detail=6, rough=0.65)
    rayl = mf.mr(rays, 0.56, 0.68)
    flesh = mf.ramp(ring, [(0.15, '#cfd690'), (0.24, '#a3c94e'), (0.42, '#86ba3a'), (0.55, '#6ba52c'),
                           (0.9, '#5a9422'), (0.965, '#4a821c'), (0.985, '#5a5a1c')])
    flesh = mf.mix(mf.mul(rayl, mf.mr(ring, 0.95, 0.2, 0.2, 0.55)), flesh, '#d3e89a')
    core = mf.mr(ring, 0.15, 0.11)
    corecol = mf.mix(mf.mul(rayl, 0.6), '#dcdca6', '#ecebc6')
    col = mf.mix(core, flesh, corecol)
    # Semillas: lágrimas negras radiales en un anillo irregular, cada una con un halo de pulpa más clara.
    svec = mf.warp(mf.comb(mf.mul(rn, 12.0), mf.mul(mf.mul(a, rn), 40.0), mf.mul(mf.z, 30.0)), 0.12, 3.0)
    sd = mf.voronoi(svec, scale=1.0)
    sr = chan(mf, mf.voronoi(svec, scale=1.0, out='Color'))
    band = mf.mul(mf.mr(ring, 0.17, 0.22), mf.mr(ring, 0.46, 0.36))
    keep = mf.mr(sr, 0.04, 0.1)
    seedm = mf.mul(mf.mul(mf.mr(sd, 0.44, 0.3), band), keep)
    halo = mf.mul(mf.mul(mf.mr(sd, 0.6, 0.3), band), keep)
    col = mf.mix(mf.mul(halo, 0.5), col, '#c9e57a')
    col = mf.mix(seedm, col, '#120b05')
    cells = mf.voronoi(scale=120)
    rough = mf.add(mf.add(0.05, mf.mul(cells, 0.14)), mf.mul(seedm, -0.02))
    hgt = mf.add(mf.add(mf.mul(seedm, 0.7), mf.mul(mf.mr(cells, 0.0, 0.5), 0.3)), mf.mul(rayl, 0.25))
    mf.finish(col, rough, hgt, bump=0.45, dist=0.006, Subsurface_Weight=0.65, Subsurface_Radius=(0.5, 1.0, 0.3),
              Subsurface_Scale=0.12, Coat_Weight=0.8, Coat_Roughness=0.04, IOR=1.36)

    ms = Mat('kiwi_skin')
    var = ms.noise(scale=6, detail=5)
    hair = ms.noise(ms.scaled(260, 260, 18), scale=1, detail=2)
    col = ms.ramp(var, [(0.3, '#5e4422'), (0.7, '#86653a')])
    col = ms.mix(ms.mul(hair, 0.5), col, '#b49466')
    ms.finish(col, 0.85, hair, bump=0.5, dist=0.004, Sheen_Weight=1.0, Sheen_Roughness=0.45,
              Sheen_Tint=(0.85, 0.72, 0.5, 1.0))
    assign(ob, ms, mf)
    parent(ob, root)
    root.rotation_euler = (math.radians(62), 0, math.radians(10))
    return root, [dict(name='kiwi', high=ob, base=low, mats=[ms, mf], ratio=1, size=1024, ao=0.35,
                       bsdf=dict(Coat_Weight=0.7, Coat_Roughness=0.05))]
