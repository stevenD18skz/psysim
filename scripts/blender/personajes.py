"""Pacientes de PsySim en low poly, modelados por código (un cuerpo base con parámetros).

  blender -b --factory-startup -P scripts/blender/personajes.py -- <carpeta> [ids|todos] [hoja]

Escribe <carpeta>/personajes.json (mallas, colores y pesos), que `scripts/construir-personajes.mjs`
convierte en los GLB con esqueleto. Con `hoja` también renderiza una lámina de revisión.
Frente = -Y, arriba = +Z, metros.
"""
import bpy, bmesh, json, math, os, random, sys
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pacientes import PACIENTES

ARG = sys.argv[sys.argv.index('--') + 1:]
SALIDA, CUALES, HOJA = ARG[0], (ARG[1] if len(ARG) > 1 else 'todos'), 'hoja' in ARG
bpy.ops.wm.read_factory_settings(use_empty=True)

TAGS = ['torso', 'brazo', 'mano', 'pierna', 'pie', 'cabeza', 'pelo', 'trenza', 'ojoL', 'ojoR']
TAG = {n: i for i, n in enumerate(TAGS)}


def lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c)


def sv(a, b, x):
    x = max(0, min(1, (x - a) / (b - a)))
    return x * x * (3 - 2 * x)


def lerp(a, b, t):
    return a + (b - a) * t


def sp(x, p):
    return math.copysign(abs(x) ** p, x)


def pt(a, z, w, f, b, yc=0, p=.88):
    a = math.radians(a)
    c = math.cos(a)
    return V((w * sp(math.sin(a), p), yc - (f if c > 0 else b) * sp(c, p), z))


class Malla:
    """Malla por anillos: vértices con etiqueta (qué parte del cuerpo es) y caras con color."""

    def __init__(s, tag):
        s.tag, s.v, s.t, s.f, s.m = TAG[tag], [], [], [], []

    def add(s, pts, tag=None):
        i = len(s.v)
        s.v += [V(p) for p in pts]
        s.t += [s.tag if tag is None else TAG[tag]] * len(pts)
        return list(range(i, i + len(pts)))

    def cara(s, idx, mat):
        s.f.append(list(idx))
        s.m.append(mat)

    def triangular(s):
        """Parte cada cara por su diagonal corta: simétrico y estable para apoyar los rasgos."""
        f2, m2 = [], []
        for f, m in zip(s.f, s.m):
            if len(f) == 4:
                a, b, c, d = f
                corta = (s.v[a] - s.v[c]).length <= (s.v[b] - s.v[d]).length
                f2 += [[a, b, c], [a, c, d]] if corta else [[b, c, d], [b, d, a]]
                m2 += [m, m]
            else:
                f2.append(f)
                m2.append(m)
        s.f, s.m = f2, m2

    def puente(s, a, b, mat, cerrado=True, saltar=()):
        n = len(a)
        for i in range(n if cerrado else n - 1):
            if i not in saltar:
                j = (i + 1) % n
                s.cara([a[i], a[j], b[j], b[i]], mat)

    def bm(s, normales=True, espejo=False, grosor=0):
        bm = bmesh.new()
        capa = bm.verts.layers.int.new('tag')
        vs = []
        for p, t in zip(s.v, s.t):
            v = bm.verts.new(p)
            v[capa] = t
            vs.append(v)
        mats = []
        for f, m in zip(s.f, s.m):
            if m not in mats:
                mats.append(m)
            try:
                c = bm.faces.new([vs[i] for i in f])
            except ValueError:
                continue
            c.material_index = mats.index(m)
        if espejo:
            g = bmesh.ops.duplicate(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:])['geom']
            for v in (e for e in g if isinstance(e, bmesh.types.BMVert)):
                v.co.x *= -1
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5)
        bmesh.ops.dissolve_degenerate(bm, edges=bm.edges[:], dist=1e-5)
        if normales:
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        if grosor:  # el modificador reparte bien el grosor en bordes abiertos (bmesh.ops hace picos)
            me = bpy.data.meshes.new('tmp')
            bm.to_mesh(me)
            o = bpy.data.objects.new('tmp', me)
            bpy.context.scene.collection.objects.link(o)
            mo = o.modifiers.new('grosor', 'SOLIDIFY')
            mo.thickness, mo.offset = grosor, -1
            bm = bmesh.new()
            bm.from_object(o, bpy.context.evaluated_depsgraph_get())
            bpy.data.objects.remove(o)
        return bm, mats


A16 = [i * 22.5 for i in range(16)]
# Chaqueta o prenda superior: (z, ancho, frente, espalda, apertura°, centro y)
FS = [(.735, .158, .112, .126, 38, .004), (.765, .165, .117, .133, 37, .004), (.87, .158, .112, .126, 35, .002),
      (.985, .136, .101, .103, 33, -.004), (1.065, .133, .103, .102, 32, -.005), (1.13, .138, .114, .104, 32, -.004),
      (1.19, .143, .117, .108, 33, -.003), (1.25, .143, .101, .106, 35, .001), (1.294, .130, .076, .094, 38, .005),
      (1.332, .092, .058, .078, 46, .010), (1.354, .066, .046, .066, 56, .014)]
MA = [30, 47, 68, 90, 112, 135, 158, 180]
MANGA = [((.148, .003, 1.220), (1, 0, -1), .052, .058), ((.169, .004, 1.168), (.42, 0, -1), .046, .054),
         ((.182, .005, 1.090), (.12, 0, -1), .040, .047), ((.187, .006, 1.022), (.05, 0, -1), .039, .044),
         ((.191, -.001, .955), (.04, -.14, -1), .039, .043), ((.194, -.015, .868), (.03, -.18, -1), .037, .040)]
PUNO = [((.194, -.018, .850), (.03, -.18, -1), .029, .032), ((.195, -.026, .806), (.02, -.18, -1), .028, .031),
        ((.195, -.025, .812), (.02, -.18, -1), .021, .024)]
BRAZO = [((.180, .005, 1.110), (.12, 0, -1), .031, .035), ((.186, .006, 1.040), (.05, 0, -1), .030, .033),
         ((.188, .004, .985), (.05, -.06, -1), .029, .031), ((.191, -.004, .930), (.04, -.16, -1), .028, .030),
         ((.194, -.020, .842), (.03, -.18, -1), .020, .019), ((.195, -.024, .818), (.02, -.18, -1), .018, .016)]


def aro(C, T, ru, rv, lado):
    T = V(T).normalized()
    U = V((-T.z, 0, T.x))
    W = T.cross(U)
    W = W if W.y > 0 else -W
    ps = []
    for i in range(10):
        a = i * math.pi / 5
        q = V(C) + U * ru * math.cos(a) + W * rv * math.sin(a)
        ps.append(V((q.x * lado, q.y, q.z)))
    return ps


def filas(desde, hasta=9, inflar=0):
    """Filas de FS desde la altura `desde` (interpola el borde) con una tira de remate."""
    def en(z):
        for a, b in zip(FS, FS[1:]):
            if a[0] <= z <= b[0]:
                t = (z - a[0]) / (b[0] - a[0])
                return (z, *(lerp(p, q, t) for p, q in zip(a[1:], b[1:])))
    r = [en(desde + .0001), en(desde + .030)] + [f for f in FS if f[0] > desde + .05]
    return [(z, w + inflar, f + inflar, b + inflar, a0, yc) for z, w, f, b, a0, yc in r]


class Paciente:
    def __init__(s, pid, d):
        s.id, s.d, s.partes = pid, d, []
        s.HS, s.ZC = d.get('cabeza', 1.18), 1.360
        s.col = d['colores']

    # ---------- utilidades ----------
    def H(s, x, y, z):
        c = s.d.get('cara', {})
        j, p = c.get('mandibula', 1), c.get('pomulo', 1)
        fx = lerp(j, p, sv(.01, .075, z)) if z < .09 else lerp(p, 1, sv(.10, .17, z))
        zz = z if z > .07 else .07 - (.07 - z) * c.get('largo', 1)
        return V((x * s.HS * fx, y * s.HS - .004, s.ZC + zz * s.HS))

    def fin(s, m, **k):
        s.partes.append(m.bm(**k))

    # ---------- ropa ----------
    def prenda(s, pr):
        m = Malla('torso')
        abierta, largo = pr.get('abierta', False), pr.get('largo', .80)
        base, rem = pr['color'], pr.get('remate', pr['color'])
        sinm = pr.get('mangas') == 'no'
        fs = filas(largo, inflar=pr.get('inflar', 0))
        if pr.get('escote') == 'v':
            fs = [(z, w, f, b, lerp(.9, a0 + 2, sv(1.04, 1.30, z)), yc) for z, w, f, b, a0, yc in fs]
        if sinm:
            fs = [f for f in fs if f[0] < 1.34]
        g = []
        for z, w, f, b, a0, yc in fs:
            if abierta or pr.get('escote') == 'v':
                an = [a0] + [max(a, a0 + (k + 1) * 6) for k, a in enumerate(MA[1:])]
            else:
                an = [0, 34] + MA[2:]
            h = [pt(a, z, w, f, b, yc) for a in an]
            if z > 1.33:
                for i, e in enumerate((.026, .017, .008, .003)):
                    h[i].z -= e * (1 if z < 1.35 else 1.35) * (1 if abierta else .8)
                h[0].y -= .006
            g.append(m.add(h + [V((-q.x, q.y, q.z)) for q in h[-2::-1]]))
        n = len(fs)
        alto = [k for k, f in enumerate(fs) if f[0] >= 1.12]
        sisa = alto[:-1][:3]
        for k, (a, b) in enumerate(zip(g, g[1:])):
            col = rem if (k == 0 or (k == n - 2 and not sinm)) else base
            m.puente(a, b, col, False, (2, 3, 10, 11) if k in sisa else ())
        if not sinm:
            k0 = sisa[0]
            for lado in (1, -1):
                cc = (lambda i: i) if lado == 1 else (lambda i: 14 - i)
                G = lambda f, c: g[f][cc(c)]
                a3, a2, a1, a0 = k0 + 3, k0 + 2, k0 + 1, k0
                prev = [G(a3, 3), G(a3, 4), G(a2, 4), G(a1, 4), G(a0, 4), G(a0, 3), G(a0, 2), G(a1, 2), G(a2, 2), G(a3, 2)]
                e = pr.get('ancho_manga', 1)
                if pr.get('mangas') == 'corta':
                    tramos = [(*q, base) for q in MANGA[:3]] + [((.184, .006, 1.066), (.1, 0, -1), .043, .050, rem),
                                                                ((.183, .006, 1.072), (.1, 0, -1), .030, .034, rem)]
                else:
                    tramos = [(*q, base) for q in MANGA]
                    tramos += [(*q, rem if i else base) for i, q in enumerate(PUNO)]
                for C, T, ru, rv, c in tramos:
                    r = m.add(aro(C, T, ru * e, rv * e, lado), 'brazo')
                    m.puente(prev, r, c)
                    prev = r
        s.fin(m, grosor=.008 if (abierta or sinm) else 0)

    def cuerpo(s):
        d = s.d
        for pr in d['prendas']:
            s.prenda(pr)
        if d.get('camiseta'):
            t, prev = Malla('torso'), None
            for z, w, f, b in [(.95, .122, .084, .084), (1.03, .114, .08, .08), (1.10, .112, .088, .080),
                               (1.17, .118, .106, .082), (1.225, .120, .098, .084), (1.280, .118, .072, .078),
                               (1.306, .082, .056, .064), (1.318, .056, .048, .054)]:
                ps = [pt(a, z, w, f, b) for a in A16]
                if z > 1.3:
                    for i, k in ((0, 1), (1, .88), (15, .88), (2, .55), (14, .55), (3, .2), (13, .2)):
                        ps[i].z -= (.030 if z > 1.31 else .020) * k
                        ps[i].y -= .01 * k
                r = t.add(ps)
                if prev:
                    t.puente(prev, r, 'camiseta')
                prev = r
            s.fin(t)
        if any(p.get('mangas') == 'corta' for p in d['prendas']):
            b = Malla('brazo')
            for lado in (1, -1):
                prev = None
                for C, T, ru, rv in BRAZO:
                    r = b.add(aro(C, T, ru, rv, lado))
                    if prev:
                        b.puente(prev, r, 'skin')
                    prev = r
            s.fin(b)
        s.manos()
        s.piernas()
        s.detalles()

    def manos(s):
        ma = Malla('mano')
        D, S = V((-.02, -.15, -1)).normalized(), V((-.28, -1, .15)).normalized()
        N = S.cross(D)
        N = N if N.x > 0 else -N
        O = V((.195, -.024, .822))

        def anillo(dd, hw, th):
            c, u = O + D * dd, [1, .5, 0, -.5, -1]
            return [c + S * hw * k + N * th * (1 - .25 * k * k) for k in u] + [c + S * hw * k - N * th * (1 - .25 * k * k) for k in u[::-1]]
        prev = None
        for dd, hw, th in [(0, .020, .015), (.022, .022, .016), (.048, .031, .0175), (.080, .033, .0135)]:
            r = ma.add(anillo(dd, hw, th))
            if prev:
                ma.puente(prev, r, 'skin')
            prev = r
        for i, L in enumerate([.056, .066, .061, .045]):
            q = [prev[i], prev[i + 1], prev[8 - i], prev[9 - i]]
            P = [ma.v[k].copy() for k in q]
            c0, ant, ab = sum(P, V()) / 4, q, S * (1.5 - i) * .0035
            for fr, es, cu in [(.10, .88, .001), (.52, .82, .010 + .002 * i), (.95, .54, .030 + .004 * i)]:
                r = ma.add([c0 + (p - c0) * es + D * L * fr + ab * fr - N * cu for p in P])
                ma.puente(ant, r, 'skin')
                ant = r
            ma.cara(ant, 'skin')
        ant = None
        for dd, sx, nn, r_ in [(.020, .014, 0, .0125), (.040, .033, -.003, .0115), (.062, .044, -.008, .0095), (.084, .047, -.013, .006)]:
            c, e = O + D * dd + S * sx + N * nn, (D * .45 - S * .9).normalized()
            r = ma.add([c + e * r_, c + N * r_ * .85, c - e * r_, c - N * r_ * .85])
            if ant:
                ma.puente(ant, r, 'skin')
            ant = r
        ma.cara(ant, 'skin')
        s.fin(ma, espejo=True)

    def piernas(s):
        an = s.d.get('pierna', 1)
        vuelta = 'doblez' in s.col
        j, prev = Malla('pierna'), None
        for z, w, f, b in [(1.0, .120, .086, .084), (.975, .126, .090, .088), (.915, .138, .094, .106), (.85, .149, .096, .119), (.79, .153, .094, .113)]:
            r = j.add([pt(a, z, w, f, b) for a in A16])
            if prev:
                j.puente(prev, r, 'cintura' if z == .975 else 'pantalon')
            prev = r
        en = j.add([(0, .012, .752)])[0]
        T = [(.69, .083, .008, .073, .091, 0), (.60, .088, .004, .063, .077, 0), (.52, .092, -.004, .055, .063, 0), (.485, .093, -.006, .053, .061, 0),
             (.44, .094, -.004, .051, .057, 0), (.34, .095, .008, .050, .059, 0)]
        T += [(.195, .097, .014, .043, .047, 0), (.195, .097, .014, .050, .054, 1), (.145, .097, .014, .049, .053, 1), (.15, .097, .014, .037, .040, 1)] if vuelta else \
             [(.20, .097, .014, .046, .052, 0), (.088, .097, .012, .048, .056, 0), (.093, .097, .012, .036, .042, 0)]
        for lado in (1, -1):
            ant = [prev[(i * lado) % 16] for i in range(9)] + [en]
            for z, cx, cy, rx, ry, dob in T:
                e = lerp(1, an, sv(.72, .55, z))
                r = j.add([V((lado * (cx + rx * e * sp(math.sin(a), .92)), cy - ry * e * sp(math.cos(a), .92), z))
                           for a in (math.radians(-54 + 36 * i) for i in range(10))])
                j.puente(ant, r, 'doblez' if dob else 'pantalon')
                ant = r
        s.fin(j)
        s.zapatos()

    def zapatos(s):
        z_ = Malla('pie')
        HU = [(0, .070), (.024, .062), (.033, .025), (.034, -.035), (.043, -.095), (.036, -.142), (.010, -.166),
              (-.018, -.158), (-.034, -.120), (-.034, -.060), (-.030, -.005), (-.031, .030), (-.022, .062)]
        gz = math.radians(9)
        pie = lambda x, y, z: V((.097 + x * math.cos(gz) - y * math.sin(gz), y * math.cos(gz) - x * math.sin(gz), z))
        ar = lambda fn: z_.add([pie(*fn(x, y)) for x, y in HU])
        L = lambda y: max(0, min(1, (.02 - y) / .18))
        A = [ar(lambda x, y: (x * .93, y * .97, .004 * L(y) ** 4)), ar(lambda x, y: (x * 1.02, y * 1.01, .012)), ar(lambda x, y: (x * 1.02, y * 1.01, .028)),
             ar(lambda x, y: (x * .93, y * .95, .029)), ar(lambda x, y: (x * .90, y * .93, .062 - .016 * L(y))),
             ar(lambda x, y: (x * .84, y * .92 if y > 0 else y * .60, .092 - .008 * L(y))),
             ar(lambda x, y: (x * 1.16, .018 + y * (.66 if y > 0 else .30), .112 + .006 * (1 - L(y)))), ar(lambda x, y: (x * .85, .018 + y * (.45 if y > 0 else .2), .108))]
        z_.cara(A[0], 'suela')
        for k, (a, b) in enumerate(zip(A, A[1:])):
            for i in range(13):
                q = (i + 1) % 13
                z_.cara([a[i], a[q], b[q], b[i]], 'suela' if k < 3 else 'puntera' if k == 3 and i in (4, 5, 6, 7) else 'zapato')
        ant = None
        for z, r_ in [(.100, .022), (.116, .026), (.165, .031)]:
            r = z_.add([V((.097 + r_ * math.sin(i * math.pi / 4), .016 - r_ * 1.1 * math.cos(i * math.pi / 4), z)) for i in range(8)])
            if ant:
                z_.puente(ant, r, 'media')
            ant = r
        s.fin(z_, espejo=True)

    def detalles(s):
        """Cuello de camisa, capucha, botones, bolsillo, collar… apoyados en la prenda."""
        d, m = s.d, Malla('torso')
        bms = [b for b, _ in s.partes]
        arb = [BVHTree.FromBMesh(b) for b in bms]

        def frente(x, z, off):
            hs = [h for h in (t.ray_cast(V((x, -.5, z)), V((0, 1, 0)))[0] for t in arb) if h]
            return V((x, min(h.y for h in hs) - off, z))

        def placa(ps, mat, off=.003):
            fr = m.add([frente(x, z, off) for x, z in ps])
            at = m.add([frente(x, z, -.004) for x, z in ps])
            m.puente(at, fr, mat)
            m.cara(fr, mat)
        x = d.get('detalles', {})
        if 'cuello' in x:  # cuello de camisa: banda que rodea el cuello y dos puntas
            c = x['cuello']
            ab = [16, 40, 75, 110, 145, 180]
            tira = lambda w, f, b, z, k: [pt(a, z - k * max(0, 1 - a / 80), w, f, b, .016) for a in ab]
            lz = lambda h: m.add(h + [V((-q.x, q.y, q.z)) for q in h[-2::-1]])
            a, b_, c_ = lz(tira(.060, .044, .054, 1.338, .024)), lz(tira(.056, .040, .050, 1.376, .026)), lz(tira(.074, .060, .066, 1.338, .030))
            m.puente(a, b_, c, False)
            m.puente(b_, c_, c, False)
            for l in (1, -1):
                p = [V((l * .012, -.032, 1.345)), V((l * .046, -.040, 1.335)), V((l * .050, -.082, 1.292)), V((l * .020, -.078, 1.300))]
                q = m.add([v + V((0, -.010, .004)) for v in p])
                r = m.add([v + V((0, .004, -.002)) for v in p])
                m.puente(r, q, c)
                m.cara(q, c)
        if 'botones' in x:
            n, c = x['botones']
            placa([(-.010, .84), (.010, .84), (.010, 1.05), (-.010, 1.05)], x.get('tapeta', d['prendas'][0]['color']), .002)
            for i in range(n):
                z = 1.262 - i * .068
                placa([(.0055 * math.cos(k * math.pi / 3), z + .0055 * math.sin(k * math.pi / 3)) for k in range(6)], c, .004)
        if 'bolsillo' in x:
            placa([(.045, 1.135), (.085, 1.135), (.085, 1.185), (.045, 1.185)], x['bolsillo'], .003)
        if 'canguro' in x:
            c, xs = x['canguro'], (-1, -.66, -.33, 0, .33, .66, 1)
            fs = [m.add([frente(u * w, z, o) for u in xs]) for z, w, o in ((.868, .080, -.003), (.870, .080, .007), (.910, .088, .008), (.968, .058, .007), (.970, .058, -.003))]
            for a, b in zip(fs, fs[1:]):
                m.puente(a, b, c, False)
        if 'cordones' in x:
            for l in (1, -1):
                placa([(l * .020, 1.285), (l * .026, 1.285), (l * .027, 1.190), (l * .021, 1.190)], x['cordones'], .004)
        if 'capucha' in x:
            c, prev = x['capucha'], None
            for k, (rr, gr) in enumerate([(0, .0), (.5, .85), (1, 1), (1.5, .8), (2, 0)]):
                pass
            sec = [(.000, .010), (.030, .030), (.052, .010), (.046, -.024), (.016, -.034)]
            an = [22, 45, 75, 110, 145, 180]
            aros = []
            for a in an + [360 - q for q in an[-2::-1]]:
                e = lerp(.45, 1, sv(20, 130, a if a <= 180 else 360 - a))
                u = math.radians(a)
                dd = V((math.sin(u), -math.cos(u), 0))
                ce = V((dd.x * .062, dd.y * .050 + .016, lerp(1.302, 1.336, sv(10, 120, a if a <= 180 else 360 - a))))
                aros.append(m.add([ce + dd * (p * e) + V((0, 0, q * e)) for p, q in sec]))
            for a, b in zip(aros, aros[1:]):
                m.puente(a, b, c)
            m.cara(aros[0], c)
            m.cara(aros[-1], c)
        if 'collar' in x:
            ps = [(-.040, 1.300), (-.022, 1.262), (0, 1.246), (.022, 1.262), (.040, 1.300)]
            a = m.add([frente(px, z, .003) for px, z in ps])
            b = m.add([frente(px, z - .005, .003) for px, z in ps])
            m.puente(a, b, x['collar'], False)
            placa([(0, 1.246), (.007, 1.238), (0, 1.226), (-.007, 1.238)], x['collar'], .005)
        if 'corbata' in x:
            placa([(-.010, 1.300), (.010, 1.300), (.014, 1.284), (-.014, 1.284)], x['corbata'], .010)
            placa([(-.010, 1.284), (.010, 1.284), (.019, 1.04), (0, 1.005), (-.019, 1.04)], x['corbata'], .007)
        if m.f:
            s.fin(m)

    # ---------- cabeza ----------
    def cabeza_(s):
        H, c = s.H, s.d.get('cara', {})
        cab = Malla('cabeza')

        def fila(ps):
            ps = [V(p) for p in ps]
            return cab.add([H(*q) for q in ps + [V((-q.x, q.y, q.z)) for q in ps[-2:0:-1]]])
        me = c.get('menton', 1)
        MAND = fila([(0, -.085 * me, 0), (.021, -.082 * me, .003), (.045, -.069, .018), (.063, -.030, .043), (.067, .012, .062), (.050, .060, .070), (0, .078, .070)])
        BASE = fila([(0, -.0925, .067), (.0160, -.0910, .067), (.047, -.0780, .066), (.0735, -.036, .078), (.076, .014, .088), (.060, .075, .092), (0, .098, .092)])
        OJOS = fila([(0, -.088, .1185), (.0130, -.0845, .1185), (.048, -.0745, .1180), (.0775, -.035, .1170), (.079, .016, .120), (.064, .078, .126), (0, .104, .126)])
        CEJA = fila([(0, -.0960, .1400), (.0190, -.0950, .1405), (.051, -.0825, .1400), (.0790, -.0375, .1290), (.079, .016, .144), (.065, .078, .150), (0, .105, .150)])
        FREN = fila([(0, -.0860, .188), (.0200, -.0850, .188), (.047, -.0710, .186), (.070, -.034, .184), (.070, .014, .188), (.056, .070, .190), (0, .092, .190)])
        ALTO = fila([(0, -.050, .224), (.012, -.049, .224), (.028, -.040, .224), (.038, -.016, .224), (.038, .012, .224), (.030, .040, .224), (0, .052, .224)])
        cab.puente(MAND, BASE, 'skin')
        cab.puente(BASE, OJOS, 'skin', saltar=(0, 11))
        cab.puente(OJOS, CEJA, 'skin', saltar=(0, 1, 10, 11))
        for a, b in ((1, 2), (10, 11)):
            cab.cara([OJOS[a], OJOS[b], CEJA[b], CEJA[a]], 'skin')
        cab.puente(CEJA, FREN, 'skin')
        cab.puente(FREN, ALTO, 'skin')
        cu = cab.add([H(0, .005, .236)])[0]
        for i in range(12):
            cab.cara([ALTO[i], ALTO[(i + 1) % 12], cu], 'skin')
        na, nw = c.get('nariz', 1), c.get('nariz_ancho', 1)
        n0t, n0b = cab.add([H(0, -.0915, .1190), H(0, -.0925 - .0165 * na, .0800)])
        for l, i in ((1, 1), (-1, 11)):
            n1t, n1b = cab.add([H(l * .0068, -.0900, .1190), H(l * .0090 * nw, -.0925 - .0140 * na, .0810)])
            cab.cara([CEJA[0], CEJA[i], n1t, n0t], 'skin')
            cab.cara([CEJA[i], OJOS[i], n1t], 'skin')
            cab.cara([n0t, n1t, n1b, n0b], 'skin')
            cab.cara([n1t, OJOS[i], BASE[i], n1b], 'skin')
            cab.cara([n0b, n1b, BASE[i], BASE[0]], 'skin')
        nk = s.d.get('cuello', 1)
        prev = fila([(0, -.034, .010), (.014 * nk, -.031, .012), (.029 * nk, -.018, .020), (.0365 * nk, .004, .034), (.0365 * nk, .024, .046), (.025 * nk, .048, .058), (0, .056, .060)])
        cab.puente(MAND, prev, 'skin')
        for z, w, f, b, yc in [(1.338, .043 * nk, .040, .045, .020), (1.312, .074, .052, .062, .012), (1.262, .10, .066, .07, 0)]:
            ps = [pt(a, z, w, f, b, yc, .95) for a in (0, 28, 58, 90, 118, 150, 180)]
            r = cab.add(ps + [V((-q.x, q.y, q.z)) for q in ps[-2:0:-1]])
            cab.puente(prev, r, 'skin')
            prev = r
        for l in (1, -1):
            o = [(.070, .000, .068), (.073, -.004, .092), (.074, .002, .110), (.073, .020, .108), (.069, .014, .070)]
            e = [(.082, .003, .071), (.086, -.001, .093), (.089, .006, .109), (.092, .023, .106), (.083, .016, .072)]
            a, b = cab.add([H(l * x, y, z) for x, y, z in o]), cab.add([H(l * x, y, z) for x, y, z in e])
            cab.puente(a, b, 'skin')
            cab.cara(b, 'skin')
        cab.triangular()
        s.fin(cab)
        s.bvh = BVHTree.FromBMesh(s.partes[-1][0])
        s.CEN = H(0, 0, .115)

    def cara_y(s, x, z, off):
        q = s.H(x, -.3, z)
        h = s.bvh.ray_cast(q, V((0, 1, 0)))[0]
        return V((q.x, h.y - off, q.z))

    def rasgos(s):
        """Cara en reposo del GLB (la simulación la reemplaza por la animada, `rostro.ts`)."""
        ras, d = Malla('cabeza'), s.d

        def ficha(ps, mat, off, hondo=.004, tag=None):
            fr = ras.add([s.cara_y(x, z, off) for x, z in ps], tag)
            at = ras.add([s.cara_y(x, z, -hondo) for x, z in ps], tag)
            ras.puente(at, fr, mat)
            ras.cara(fr, mat)
        gc = d.get('ceja', 1)
        for l in (1, -1):
            ficha([(l * (.0320 + .0078 * math.sin(i * math.pi / 6)), .1078 + .0086 * math.cos(i * math.pi / 6)) for i in range(12)], 'ink', .0012, tag='ojoL' if l == 1 else 'ojoR')
            ce = [(.0175, .1528), (.0180, .1464), (.0340, .1468), (.0480, .1422), (.0485, .1458), (.0345, .1533)]
            ficha([(l * x, .1478 + (z - .1478) * gc + .0008) for x, z in ce], 'brow', .0028)
            ficha([(l * x, z) for x, z in ((.0240, .0835), (.0300, .0930), (.0405, .0930), (.0455, .0835), (.0395, .0745), (.0290, .0745))], 'blush', .0005, .002)
            if d['edad'] >= 55:  # surco de la sonrisa y bolsa bajo el ojo
                ficha([(l * .0195, .0690), (l * .0215, .0690), (l * .0275, .0500), (l * .0255, .0500)], 'arruga', .0008, .002)
                ficha([(l * .0240, .0935), (l * .0320, .0905), (l * .0400, .0935), (l * .0395, .0918), (l * .0320, .0888), (l * .0245, .0918)], 'arruga', .0008, .002)
        U, W = [-1, -.68, -.34, 0, .34, .68, 1], .0150
        cen = lambda u: .0392 + .0068 * .22 * (u * u - .35)
        gs, gi = [.0016, .0026, .0030, .0031, .0030, .0026, .0016], [.0018, .0034, .0041, .0043, .0041, .0034, .0018]
        lazo = lambda k, a, b, of: ras.add([s.cara_y(u * W * k, cen(u) + h, of) for u, h in zip(U, a)] + [s.cara_y(u * W * k, cen(u) - h, of) for u, h in zip(U[::-1], b[::-1])])
        fo, fm, fi = lazo(1, gs, gi, -.0015), lazo(1, gs, gi, .0014), lazo(.8, [.0006] * 7, [.0006] * 7, .0030)
        ras.puente(fo, fm, 'lip')
        ras.puente(fm, fi, 'lip')
        ras.cara(fi, 'ink')
        s.fin(ras)
        if d.get('gafas'):
            s.gafas(d['gafas'])
        if d.get('barba') or d.get('bigote'):
            s.barba()

    def gafas(s, mat):
        g = Malla('cabeza')
        y0 = min(s.cara_y(x, z, 0).y for x in (.012, .032, .05) for z in (.095, .1078, .120)) - .007
        h0 = lambda l, x, z, o: V((s.H(l * x, 0, z).x, y0 - o + max(0, x - .035) * .25, s.H(0, 0, z).z))
        for l in (1, -1):
            marco = lambda k: [(.0325 + .0185 * k * sp(math.sin(i * math.pi / 4 + .39), .7), .1070 + .0155 * k * sp(math.cos(i * math.pi / 4 + .39), .7)) for i in range(8)]
            a, b = g.add([h0(l, x, z, .0020) for x, z in marco(1.10)]), g.add([h0(l, x, z, .0020) for x, z in marco(.93)])
            c, e = g.add([h0(l, x, z, -.0015) for x, z in marco(1.10)]), g.add([h0(l, x, z, -.0015) for x, z in marco(.93)])
            g.puente(a, b, mat), g.puente(c, a, mat), g.puente(b, e, mat), g.puente(e, c, mat)
            ini = h0(l, .0525, .1120, 0)
            fin = s.H(l * .083, .010, .1120)
            caja = lambda p: g.add([p + V((0, 0, .003)), p + V((l * .003, 0, .003)), p + V((l * .003, 0, -.003)), p + V((0, 0, -.003))])
            u, v = caja(ini), caja(fin)
            g.puente(u, v, mat), g.cara(u, mat)
        p, q = h0(1, .0140, .1115, .0015), h0(-1, .0140, .1115, .0015)
        u = g.add([p + V((0, 0, .0025)), p + V((0, .003, 0)), p - V((0, 0, .0025)), p - V((0, .003, 0))])
        v = g.add([q + V((0, 0, .0025)), q + V((0, .003, 0)), q - V((0, 0, .0025)), q - V((0, .003, 0))])
        g.puente(u, v, mat)
        s.fin(g)

    # ---------- pelo ----------
    def casco(s, a, z, g):
        r = math.radians(a)
        d = V((math.sin(r), -math.cos(r), 0))
        q = s.H(0, 0, z)
        h = s.bvh.ray_cast(q + d * .5, -d)[0]
        return (h + (h - s.CEN).normalized() * g) if h else q

    def barba(s):
        m = Malla('cabeza')
        if s.d.get('barba'):
            gr = s.d['barba']
            AN = [0, 14, 28, 44, 60, 76, 90]
            arr = [.0265, .0270, .0400, .0560, .0660, .0860, .1060]
            aba = [.0030, .0045, .0120, .0260, .0400, .0560, .0720]
            tiras = []
            for t, g in ((0, -.003), (0, gr * .7), (.5, gr), (1, gr * .8), (1, -.003)):
                h = [s.casco(a, lerp(z1, z0, t), g) for a, z1, z0 in zip(AN, arr, aba)]
                tiras.append(m.add(h[::-1] + [V((-q.x, q.y, q.z)) for q in h[1:]]))
            for a, b in zip(tiras, tiras[1:]):
                m.puente(a, b, 'hair', False)
        for l in (1, -1):  # bigote: dos piezas que se unen bajo la nariz
            ps = [(0, .0605), (.0120, .0598), (.0225, .0550), (.0210, .0502), (.0110, .0510), (0, .0518)]
            fr, at = m.add([s.cara_y(l * x, z, .0055) for x, z in ps]), m.add([s.cara_y(l * x, z, -.004) for x, z in ps])
            m.puente(at, fr, 'hair')
            m.cara(fr, 'hair')
        s.fin(m)

    LINEA = [(14, .197), (33, .171), (55, .144), (75, .127), (97, .117), (113, .088), (132, .056), (156, .033), (180, .026),
             (-156, .033), (-132, .056), (-113, .088), (-97, .117), (-77, .129), (-56, .148), (-32, .166), (-8, .183)]

    def casquete(s, linea=None, g=.022, copete=0, cima=0, ruido=0):
        m, L, rnd = Malla('pelo'), linea or s.LINEA, random.Random(s.id)

        def fila(t, k):
            r = []
            for a, z0 in L:
                p = s.casco(a, lerp(z0, .212, t), k * (1.35 if abs(a) > 105 else .6 if a == 14 and t > 0 and not copete else 1))
                if t > .3 and abs(a) < 70:
                    p += V((0, -.014, .016)) * copete * math.cos(math.radians(a)) * t
                if ruido and t > 0:
                    p += (p - s.CEN).normalized() * rnd.uniform(-ruido, ruido)
                r.append(p)
            return r
        ant = m.add(fila(0, -.004))
        for t, k in ((0, g * .55), (.34, g * .9), (.68, g * 1.05), (1, g)):
            r = m.add(fila(t, k))
            m.puente(ant, r, 'hair')
            ant = r
        for rx, ry, z in ((.040, .050, .2385), (.017, .022, .2475)):
            r = m.add([s.H(.005 + rx * math.sin(math.radians(a)), .010 - ry * math.cos(math.radians(a)) - copete * .012 * (abs(a) < 70),
                           z + cima + copete * .014 * max(0, math.cos(math.radians(a))) - (.003 if a == 14 else 0)) for a, _ in L])
            m.puente(ant, r, 'hair')
            ant = r
        m.cara(ant, 'hair')
        return m

    def mechon(s, m, ps, anchos, gr, mundo=False):
        P, prev = [V(p) if mundo else s.H(*p) for p in ps], None
        for i, p in enumerate(P):
            T = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
            N = p - s.CEN
            N.z *= .2
            N = (N - T * N.dot(T)).normalized()
            W, a, g = T.cross(N), anchos[i] * s.HS, gr * s.HS
            r = m.add([p - W * a, p - W * a * .6 + N * g, p + W * a * .6 + N * g, p + W * a, p - N * g * .5])
            m.puente(prev, r, 'hair') if prev else m.cara(r, 'hair')
            prev = r
        m.cara(prev, 'hair')

    def bola(s, m, c, r, giro=0, mat='hair', lados=8, tag=None, perfil=None):
        R = perfil or [(-1, .30), (-.60, .80), (.05, 1), (.65, .72), (1, .22)]
        prev, gi = None, math.radians(giro)
        for k, (h, e) in enumerate(R):
            ps = []
            for i in range(lados):
                a = (i + .5 * (k % 2)) * 2 * math.pi / lados
                x, y, z = r[0] * e * math.cos(a), r[1] * e * math.sin(a), r[2] * h
                ps.append(c + V((x, y * math.cos(gi) - z * math.sin(gi), y * math.sin(gi) + z * math.cos(gi))))
            q = m.add(ps, tag)
            m.puente(prev, q, mat) if prev else m.cara(q, mat)
            prev = q
        m.cara(prev, mat)

    def melena(s, m, largo, desde=66, vuelo=1.06, punta=.9, g=.022):
        an = [desde, 84, 102, 122, 142, 162, 180]
        an += [-a for a in an[-2::-1]]
        zs = [.168, .110, .055, .010, largo] if largo < 0 else [.168, .110, .055, largo]
        fuera, dentro = [], []
        for k, z in enumerate(zs):
            e = (.95 if k == 0 else lerp(1, vuelo, k / (len(zs) - 1))) * (punta if k == len(zs) - 1 else 1)
            f1, f2 = [], []
            for a in an:
                p = s.casco(a, max(z, .112) if abs(a) < 110 else max(z, .118), g)
                c = V((p.x * e, .012 + (p.y - .012) * e, s.H(0, 0, z).z + (.010 if abs(a) < 90 and k == len(zs) - 1 else 0)))
                f1.append(c)
                f2.append(V((c.x * .80, .012 + (c.y - .012) * .80, c.z + .004)))
            fuera.append(m.add(f1))
            dentro.append(m.add(f2))
        for a, b in zip(fuera, fuera[1:]):
            m.puente(a, b, 'hair', False)
        for a, b in zip(dentro, dentro[1:]):
            m.puente(b, a, 'hair', False)
        m.puente(fuera[-1], dentro[-1], 'hair', False)
        m.puente(dentro[0], fuera[0], 'hair', False)
        for e in (0, -1):
            for k in range(len(zs) - 1):
                m.cara([fuera[k][e], fuera[k + 1][e], dentro[k + 1][e], dentro[k][e]], 'hair')

    def pelo(s):
        t, H = s.d['pelo'], s.H
        flequillo = lambda k: [(a, z - (k if abs(a) < 60 else 0)) for a, z in s.LINEA]
        patilla = [(a, (.092 if 70 < abs(a) < 80 else z)) for a, z in s.LINEA]
        if t == 'mono':
            m = s.casquete()
            s.mechon(m, [(-.062, -.058, .172), (-.0765, -.050, .140), (-.0815, -.046, .100), (-.0780, -.048, .052), (-.0660, -.055, .006)], [.012, .017, .018, .015, .005], .011)
            s.mechon(m, [(.062, -.055, .168), (.0765, -.047, .138), (.0815, -.043, .104), (.0785, -.045, .068), (.0700, -.050, .034)], [.011, .015, .015, .012, .004], .011)
            s.bola(m, H(.004, .130, .100), (.050 * s.HS, .050 * s.HS, .040 * s.HS), -38)
        elif t == 'corto':
            m = s.casquete([(14, .204), (33, .198), (55, .176), (74, .098), (97, .117), (113, .088), (132, .056), (156, .040), (180, .034),
                            (-156, .040), (-132, .056), (-113, .088), (-97, .117), (-76, .098), (-56, .178), (-32, .198), (-8, .203)], .015, copete=.55, cima=-.012)
        elif t == 'ondas':
            m = s.casquete(patilla, .024, copete=.5, cima=.006, ruido=.004)
            for x, y, z, w in ((-.046, -.060, .214, 1), (-.020, -.078, .218, 1.1), (.012, -.080, .219, 1.1), (.042, -.062, .212, 1), (-.060, -.020, .222, 1), (.058, -.022, .220, 1), (0, -.045, .243, 1.2)):
                s.mechon(m, [(x * .7, y * .45, z + .016), (x, y * .9, z + .014), (x * 1.15 + .006, y * 1.16, z - .008), (x * 1.18 + .012, y * 1.20, z - .028)], [.014 * w, .019 * w, .016 * w, .005], .012)
        elif t == 'despeinado':
            m = s.casquete([(a, z - (.010 if abs(a) < 40 else 0)) for a, z in patilla], .024, copete=.35, cima=.004, ruido=.003)
            for x, y, z, dx in ((-.040, -.070, .204, -.012), (-.016, -.082, .206, -.010), (.012, -.084, .206, .004), (.038, -.072, .203, .014)):
                s.mechon(m, [(x * .8, y * .6, z + .022), (x, y * 1.06, z + .004), (x + dx * .6, y * 1.17, z - .022), (x + dx, y * 1.16, z - .046)], [.014, .018, .014, .004], .010)
            for x, y, dy in ((-.030, .020, .02), (.026, .030, .02), (0, .055, .03)):
                s.mechon(m, [(x, y, .236), (x * 1.1, y + dy * .6, .258), (x * 1.3, y + dy * 1.6, .262)], [.016, .013, .004], .010)
        elif t == 'entradas':
            m = s.casquete([(14, .213), (33, .206), (55, .176), (75, .100), (97, .117), (113, .088), (132, .056), (156, .040), (180, .034),
                            (-156, .040), (-132, .056), (-113, .088), (-97, .117), (-77, .100), (-56, .176), (-32, .206), (-8, .213)], .013, cima=-.004)
        elif t == 'calvo':
            m, L = Malla('pelo'), [(64, .128), (75, .100), (97, .117), (113, .088), (132, .060), (156, .044), (180, .040)]
            L += [(-a, z) for a, z in L[-2::-1]]
            fs = []
            for u, k in ((0, -.004), (0, .012), (.5, .019), (1, .012), (1, -.004)):
                fs.append(m.add([s.casco(a, lerp(z0, .150 + .022 * sv(60, 130, abs(a)), u), k) for a, z0 in L]))
            for a, b in zip(fs, fs[1:]):
                m.puente(a, b, 'hair', False)
            for e in (0, -1):
                m.cara([f[e] for f in fs], 'hair')
        elif t == 'bob':
            m = s.casquete(flequillo(.004), .026, cima=.006)
            s.melena(m, .004, 62, 1.10, .93, .026)
        elif t == 'media':
            m = s.casquete(None, .023, cima=.003)
            s.melena(m, -.045, 64, 1.10, .96, .023)
            s.mechon(m, [(.055, -.062, .176), (.077, -.052, .136), (.084, -.048, .090), (.082, -.050, .040), (.074, -.056, -.006)], [.013, .018, .019, .016, .006], .012)
            s.mechon(m, [(-.055, -.064, .176), (-.077, -.054, .136), (-.084, -.050, .090), (-.082, -.052, .040), (-.074, -.058, -.006)], [.013, .018, .019, .016, .006], .012)
        elif t == 'larga':
            m = s.casquete(flequillo(-.002), .024, cima=.004)
            s.melena(m, -.060, 72, 1.05, 1.0, .025)
            s.mechon(m, [(-.030, -.082, .190), (-.066, -.068, .160), (-.083, -.052, .112), (-.086, -.048, .060), (-.078, -.052, .006)], [.014, .020, .020, .018, .007], .013)
        elif t == 'trenza':
            m = s.casquete(None, .021)
            s.mechon(m, [(.060, -.056, .168), (.0770, -.047, .138), (.0815, -.043, .104), (.0770, -.046, .074)], [.011, .014, .012, .004], .010)
            P = [(.040, .088, 1.408), (.074, .052, 1.366), (.098, -.006, 1.342), (.096, -.060, 1.306), (.088, -.096, 1.260), (.083, -.113, 1.212), (.080, -.120, 1.164)]
            for i, p in enumerate(P):
                r = lerp(.033, .021, i / 6)
                s.bola(m, V(p), (r, r * .9, r * 1.35), 0, lados=6, tag=None if i < 2 else 'trenza')
            s.bola(m, V((.079, -.121, 1.136)), (.014, .014, .009), 0, 'liga', 6, 'trenza')
            s.bola(m, V((.078, -.121, 1.106)), (.015, .015, .030), 0, 'hair', 6, 'trenza')
        elif t == 'coleta':
            m = s.casquete(flequillo(.002), .020, cima=.002)
            s.bola(m, H(0, .112, .166), (.022, .022, .016), -50, 'liga', 8)
            for p, r in (((0, .142, .158), .036), ((0, .158, .112), .040), ((0, .152, .062), .036), ((0, .138, .016), .026)):
                s.bola(m, H(*p), (r * 1.05, r * .85, r * 1.15), -12, lados=7)
            s.mechon(m, [(-.050, -.070, .184), (-.074, -.058, .150), (-.083, -.050, .110), (-.080, -.050, .066)], [.011, .015, .014, .004], .010)
            s.mechon(m, [(.050, -.068, .182), (.074, -.056, .150), (.083, -.048, .112), (.080, -.048, .072)], [.011, .015, .014, .004], .010)
        elif t == 'rizos':
            m, rnd = s.casquete(None, .024, cima=.004), random.Random(4)
            for a, z, r in [(a, z, r) for z, n, r, f in ((.205, 8, .032, 0), (.165, 10, .033, 18), (.120, 7, .034, 76), (.078, 6, .032, 84), (.040, 5, .029, 100))
                            for a in ([f + k * 360 / n for k in range(n)] if z > .15 else [f + k * (360 - 2 * f) / (n - 1) for k in range(n)])]:
                b = a if a <= 180 else a - 360
                if z < .18 and abs(b) < 52:
                    continue
                c = s.casco(b, z, .020)
                s.bola(m, c, (r * rnd.uniform(.9, 1.1),) * 2 + (r * .95,), rnd.uniform(-40, 40), lados=6, perfil=[(-.85, .5), (-.1, 1), (.75, .62)])
            for x, y in ((0, -.02), (.03, .03), (-.03, .03)):
                s.bola(m, H(x, y, .246), (.036, .036, .030), 0, lados=6, perfil=[(-.85, .6), (-.1, 1), (.75, .6)])
        s.fin(m)

    # ---------- complexión: se aplica al final, a mallas y articulaciones por igual ----------
    def deforma(s, p, tag):
        c = s.d.get('cuerpo', {})
        ho, ci, ca, ba = (c.get(k, 1) for k in ('hombros', 'cintura', 'cadera', 'barriga'))
        es, pe, br = c.get('escala', 1), c.get('pecho', 1), c.get('brazo', 1)
        p = V(p)
        if tag in ('cabeza', 'pelo', 'ojoL', 'ojoR') and p.z > 1.30:
            pass
        elif tag in ('brazo', 'mano'):
            l = 1 if p.x > 0 else -1
            cx = l * (.148 + .042 * sv(1.22, 1.03, p.z) + .006 * sv(1.03, .85, p.z))
            grueso = br if tag == 'brazo' else c.get('mano', 1)
            k = sv(.09, .15, abs(p.x)) if p.z > 1.15 else 1
            fuera = .146 * (ho - 1) + max(0, ca - 1, ci - 1.06) * .11 * sv(1.20, .95, p.z)
            p = V((cx + (p.x - cx) * lerp(1, grueso, k) + l * fuera, p.y * lerp(1, grueso, k) if tag == 'brazo' else p.y, p.z))
        else:
            z = p.z
            ax = lerp(lerp(ca, ci, sv(.90, 1.02, z)), ho, sv(1.06, 1.21, z))
            ax = lerp(1, ax, sv(.55, .82, z))
            if tag in ('torso', 'trenza') and z > 1.29:
                ax = lerp(ho, 1, sv(1.29, 1.34, z))
            x = p.x * ax
            y = p.y
            if y < 0:
                y *= lerp(1, ba, sv(.84, .96, z) * sv(1.20, 1.08, z)) * lerp(1, pe, sv(1.08, 1.16, z) * sv(1.28, 1.24, z))
            else:
                y *= lerp(1, lerp(ca, 1, .5), sv(.70, .85, z) * sv(1.02, .92, z))
            p = V((x, y, z))
        return p * es

    def pesos(s, p, tag):
        x, y, z = p
        lado = 'L' if x > 0 else 'R'
        w = {}
        if tag == 'ojoL' or tag == 'ojoR':
            w = {'eye_' + tag[-1]: 1}
        elif tag == 'pelo':
            w = {'head': 1}
        elif tag == 'trenza':
            k = sv(1.35, 1.24, z)
            w = {'chest': .25 + .75 * k, 'neck': .75 * (1 - k)}
        elif tag == 'cabeza':
            if z < 1.30:
                w = {'chest': 1}
            elif z < 1.345:
                w = {'neck': .7, 'chest': .3}
            elif abs(x) < .052 and -.050 < y < .067 and z < 1.436:
                w = {'head': .55, 'neck': .45}
            else:
                w = {'head': 1}
        elif tag == 'torso':
            c = sv(1.02, 1.20, z)
            e = sv(.92, 1.04, z) * (1 - c)
            h = 1 - c - e
            if z < .95:
                m = sv(.95, .80, z) * sv(.085, -.005, y)
                l = sv(-.035, .035, x)
                w = {'thigh_L': h * m * l, 'thigh_R': h * m * (1 - l)}
                h *= 1 - m
            cu = sv(1.315, 1.37, z) * .6
            b = sv(.112, .150, abs(x)) * sv(1.12, 1.18, z) * .45
            w.update({'hips': h, 'spine': e, 'chest': c * (1 - cu) * (1 - b), 'neck': c * cu, 'upperArm_' + lado: c * (1 - cu) * b})
        elif tag == 'brazo':
            u = max(sv(.098, .165, abs(x)), sv(1.20, 1.13, z))
            f = sv(1.035, .940, z)
            m = sv(.838, .812, z)
            w = {'chest': 1 - u, 'upperArm_' + lado: u * (1 - f), 'foreArm_' + lado: u * f * (1 - m), 'hand_' + lado: u * f * m}
        elif tag == 'mano':
            m = sv(.838, .812, z)
            w = {'hand_' + lado: m, 'foreArm_' + lado: 1 - m}
        elif tag == 'pierna':
            l = sv(-.03, .03, x)
            t = sv(.95, .80, z) * (1 if z < .76 else sv(.14, -.01, y))
            t = 1 if z < .72 else t
            sh, f = sv(.525, .425, z), sv(.13, .09, z)
            w = {'hips': 1 - t}
            for L, q in (('L', l), ('R', 1 - l)):
                w['thigh_' + L] = t * q * (1 - sh)
                w['shin_' + L] = t * q * sh * (1 - f)
                w['foot_' + L] = t * q * sh * f
        elif tag == 'pie':
            f = sv(.135, .10, z)
            w = {'foot_' + lado: f, 'shin_' + lado: 1 - f}
        w = sorted(((v, k) for k, v in w.items() if v > .004), reverse=True)[:4]
        t = sum(v for v, _ in w)
        return [(k, v / t) for v, k in w]

    def articulaciones(s):
        d = s.deforma
        j = {'root': V(), 'hips': d((0, .005, .905), 'torso'), 'spine': d((0, .005, 1.00), 'torso'), 'chest': d((0, .005, 1.13), 'torso'),
             'neck': V((0, .016, 1.318)), 'head': V((0, .018, 1.385))}
        e = s.d.get('cuerpo', {}).get('escala', 1)
        j['neck'] *= e
        j['head'] *= e
        for l, n in ((1, 'L'), (-1, 'R')):
            o = s.cara_y(l * .0320, .1078, 0) * e
            j['eye_' + n] = o
            j['upperArm_' + n] = d((l * .150, .003, 1.235), 'brazo')
            j['foreArm_' + n] = d((l * .188, .006, .985), 'brazo')
            j['hand_' + n] = d((l * .195, -.022, .826), 'brazo')
            j['thigh_' + n] = V((l * .086, .006, .865)) * e
            j['shin_' + n] = V((l * .0935, .004, .475)) * e
            j['foot_' + n] = V((l * .097, .016, .100)) * e
        return {k: [round(v.x, 5), round(v.z, 5), round(-v.y, 5)] for k, v in j.items()}

    def construir(s):
        s.cabeza_()
        s.cuerpo()
        s.rasgos()
        s.pelo()
        mallas = {}
        for bm, mats in s.partes:
            capa = bm.verts.layers.int['tag']
            nuevas = {}
            for v in bm.verts:
                t = TAGS[v[capa]]
                nuevas[v] = (s.deforma(v.co, t), s.pesos(v.co, t))
            bmesh.ops.triangulate(bm, faces=bm.faces[:])
            for f in bm.faces:
                P = [nuevas[v][0] for v in f.verts]
                n = (P[1] - P[0]).cross(P[2] - P[0])
                if n.length < 1e-10:
                    continue
                n.normalize()
                q = mallas.setdefault(mats[f.material_index], {'p': [], 'n': [], 'w': []})
                for v, p in zip(f.verts, P):
                    q['p'] += [round(p.x, 5), round(p.z, 5), round(-p.y, 5)]
                    q['n'] += [round(n.x, 3), round(n.z, 3), round(-n.y, 3)]
                    q['w'].append(nuevas[v][1])
        col = {**{'ink': '#2a1d1a'}, **s.col}
        col.setdefault('brow', col['hair'])
        mezcla = lambda a, b, t: '#' + ''.join('%02x' % round(lerp(int(a[i:i + 2], 16), int(b[i:i + 2], 16), t)) for i in (1, 3, 5))
        col['blush'] = mezcla(col['skin'], col['blush'], .6)
        for k in mallas:
            assert k.startswith('#') or k in col, (s.id, 'color sin definir', k)
        return {'id': s.id, 'articulaciones': s.articulaciones(), 'triangulos': sum(len(m['p']) // 9 for m in mallas.values()),
                'mallas': [{'nombre': k if not k.startswith('#') else 'c' + k[1:], 'color': col.get(k, k), **m} for k, m in mallas.items()]}


def hoja(datos):
    sc = bpy.context.scene
    w = bpy.data.worlds.new('w')
    sc.world, w.use_nodes = w, True
    bg = w.node_tree.nodes['Background']
    bg.inputs[0].default_value, bg.inputs[1].default_value = (*lin('#efd9cd'), 1), .6
    for rot, en, c, ang in (((50, 0, -34), 2.35, (1, .9, .8), .03), ((65, 0, 115), .55, (1, .66, .5), .5)):
        d = bpy.data.lights.new('s', 'SUN')
        d.energy, d.color, d.angle = en, c, ang
        o = bpy.data.objects.new('s', d)
        o.rotation_euler = [math.radians(x) for x in rot]
        sc.collection.objects.link(o)
    for i, d in enumerate(datos):
        for k, m in enumerate(d['mallas']):
            p = [(m['p'][j], -m['p'][j + 2], m['p'][j + 1]) for j in range(0, len(m['p']), 3)]
            me = bpy.data.meshes.new('m')
            me.from_pydata(p, [], [(j, j + 1, j + 2) for j in range(0, len(p), 3)])
            mt = bpy.data.materials.new('m')
            mt.use_nodes = True
            b = mt.node_tree.nodes['Principled BSDF']
            b.inputs['Base Color'].default_value = (*lin(m['color']), 1)
            b.inputs['Roughness'].default_value, b.inputs['Specular IOR Level'].default_value = .95, .1
            me.materials.append(mt)
            for dx, dz, g, e in ((i % 6 * .72, -(i // 6) * 1.95, -14, 1), (i % 6 * .72, 2.1 - (i // 6) * .0 - (i // 6) * .62 - .62, -16, 1)):
                if dz > 0 or (i // 6 == 1 and e == 1 and dz > -.1 and dz != 0):
                    continue
                o = bpy.data.objects.new('o', me)
                o.location, o.rotation_euler.z = (dx, 0, dz), math.radians(g)
                sc.collection.objects.link(o)
                break
    sc.view_settings.view_transform, sc.render.engine = 'Standard', 'BLENDER_EEVEE'
    sc.eevee.taa_render_samples = 16
    cd = bpy.data.cameras.new('c')
    cam = bpy.data.objects.new('c', cd)
    sc.collection.objects.link(cam)
    sc.camera, cd.type = cam, 'ORTHO'

    def foto(n, pos, esc, res):
        cam.location, cam.rotation_euler, cd.ortho_scale = pos, (math.radians(90), 0, 0), esc
        sc.render.resolution_x, sc.render.resolution_y = res
        sc.render.filepath = os.path.join(SALIDA, n)
        bpy.ops.render.render(write_still=True)
    nc = min(6, len(datos))
    foto('cuerpos.png', ((nc - 1) * .36, -9, -.12 if len(datos) > 6 else .85), max(nc * .72, 2.2), (1800, int(1800 * (3.9 if len(datos) > 6 else 1.9) / max(nc * .72, 2.2))))
    for f in range((len(datos) + 5) // 6):
        foto(f'caras{f + 1}.png', ((nc - 1) * .36, -9, 1.47 - f * 1.95), nc * .72, (2000, int(2000 * .60 / (nc * .72))))


ids = list(PACIENTES) if CUALES == 'todos' else CUALES.split(',')
DATOS = [Paciente(i, PACIENTES[i]).construir() for i in ids]
os.makedirs(SALIDA, exist_ok=True)
with open(os.path.join(SALIDA, 'personajes.json'), 'w') as f:
    json.dump(DATOS, f)
print('TRIS', {d['id']: d['triangulos'] for d in DATOS})
if HOJA:
    hoja(DATOS)
