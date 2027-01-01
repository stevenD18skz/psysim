"""Mobiliario de PsySim en low poly, modelado por código.

  blender -b --factory-startup -P scripts/blender/muebles.py -- <salida.glb>

Exporta un GLB con una malla por pieza. El nombre de cada material dice qué color lleva, para que
cada escena pinte sus muebles (`src/lib/escena/mobiliario.ts`):
  c:<factor>        color del mueble en el JSON, aclarado u oscurecido
  f:<#hex>          color fijo
  l:<factor>:<luz>  color del mueble, con luz propia
  b:<#hex>:<luz>    color fijo, con luz propia
Frente = -Y, arriba = +Z, metros, origen en el suelo (o en la pared, centrado;
o en el techo, para lo que cuelga).
"""
import bpy, bmesh, math, os, random, sys, types
from mathutils import Matrix as M, Vector as V

SALIDA = sys.argv[sys.argv.index('--') + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)
MATS = {}
E4 = ((-1, -1), (1, -1), (1, 1), (-1, 1))
ARRIBA = V((0, 0, 1))


def c(f=1.0):
    return f'c:{f:.2f}'


def h(x):
    return 'f:' + x


MAD, MAD2, HIERRO = h('#5c4030'), h('#7a5640'), h('#3d3530')


class Pieza:
    def __init__(s, n):
        s.bm, s.mats, s.n = bmesh.new(), [], n

    def _une(s, b, m):
        if m not in s.mats:
            s.mats.append(m)
        k, mp = s.mats.index(m), {}
        for v in b.verts:
            mp[v] = s.bm.verts.new(v.co)
        for f in b.faces:
            s.bm.faces.new([mp[v] for v in f.verts]).material_index = k
        b.free()

    def hexa(s, ab, ar, m, bev=.02, corona=0):
        """Caja de 8 esquinas: 4 abajo y 4 arriba. Un solo bisel da el canto facetado."""
        b = bmesh.new()
        v8 = [b.verts.new(p) for p in list(ab) + list(ar)]
        for q in ((3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
            b.faces.new([v8[i] for i in q])
        bmesh.ops.recalc_face_normals(b, faces=b.faces[:])
        if bev:
            bmesh.ops.bevel(b, geom=b.edges[:], offset=bev, segments=1, profile=.5, affect='EDGES', clamp_overlap=True)
        if corona:
            n = (sum((V(p) for p in ar), V()) - sum((V(p) for p in ab), V())).normalized()
            b.normal_update()
            f = max((f for f in b.faces if f.normal.dot(n) > .9), key=lambda f: f.calc_area())
            bmesh.ops.inset_individual(b, faces=[f], thickness=min(e.calc_length() for e in f.edges) * .24, depth=corona)
        s._une(b, m)

    def caja(s, cen, t, m, bev=.02, arr=(1, 1), corr=(0, 0), rx=0, ry=0, rz=0, **k):
        x, y, z = (q / 2 for q in t)
        R = M.Rotation(rz, 3, 'Z') @ M.Rotation(ry, 3, 'Y') @ M.Rotation(rx, 3, 'X')
        C = V(cen)
        s.hexa([C + R @ V((a * x, b * y, -z)) for a, b in E4],
               [C + R @ V((a * x * arr[0] + corr[0], b * y * arr[1] + corr[1], z)) for a, b in E4], m, bev, **k)

    def poli(s, ps, m):
        b = bmesh.new()
        b.faces.new([b.verts.new(p) for p in ps])
        s._une(b, m)

    def torno(s, perfil, n, m, cen=(0, 0, 0), giro=0, tapas=(True, True), R=None):
        """perfil: [(radio, z)]; m: un material o uno por tramo."""
        R = R or M.Identity(3)
        an = [[V(cen) + R @ V((r * math.cos(giro + i * 2 * math.pi / n), r * math.sin(giro + i * 2 * math.pi / n), z)) for i in range(n)] for r, z in perfil]
        ms = [m] * (len(an) - 1) if isinstance(m, str) else m
        for a, d, mm in zip(an, an[1:], ms):
            for i in range(n):
                s.poli([a[i], a[(i + 1) % n], d[(i + 1) % n], d[i]], mm)
        if tapas[0]:
            s.poli(an[0][::-1], ms[0])
        if tapas[1]:
            s.poli(an[-1], ms[-1])

    def barra(s, p, q, r, m, n=6):
        """Varilla de p a q."""
        p, q = V(p), V(q)
        R = (q - p).to_track_quat('Z', 'Y').to_matrix()
        s.torno([(r, 0), (r, (q - p).length)], n, m, p, R=R)

    def pata(s, x, y, alto, abre, r0=.017, r1=.027, m=MAD):
        sx, sy = (1 if x > 0 else -1), (1 if y > 0 else -1)
        s.hexa([(x + sx * abre + a * r0, y + sy * abre + b * r0, 0) for a, b in E4], [(x + a * r1, y + b * r1, alto) for a, b in E4], m, .005)

    def listo(s):
        me = bpy.data.meshes.new(s.n)
        bmesh.ops.remove_doubles(s.bm, verts=s.bm.verts[:], dist=1e-6)
        bmesh.ops.triangulate(s.bm, faces=s.bm.faces[:])
        s.bm.to_mesh(me)
        s.bm.free()
        for m in s.mats:
            if m not in MATS:
                MATS[m] = bpy.data.materials.new(m)
            me.materials.append(MATS[m])
        o = bpy.data.objects.new(s.n, me)
        bpy.context.scene.collection.objects.link(o)
        return len(me.polygons)


# ---------- asientos: 44 cm de alto y 44 de fondo útil, la medida de los pacientes ----------
def asiento(nom, an, plazas, cojines):
    p, h2 = Pieza(nom), an / 2
    p.caja((0, .02, .195), (an - .16, .70, .15), c(.86), .022)
    for s in (1, -1):
        xi, xe = s * (h2 - .145), s * (h2 - .035)
        q = [(xi, -.315), (xe, -.315), (xe, .37), (xi, .37)]
        p.hexa([(x, y, .125) for x, y in q], [(xi + s * .004, -.360, .545), (xe + s * .032, -.360, .537), (xe + s * .030, .40, .632), (xi + s * .004, .40, .640)], c(), .026)
    a = h2 - .10
    p.hexa([(-a, .235, .17), (a, .235, .17), (a, .395, .17), (-a, .395, .17)], [(-a + .03, .345, .935), (a - .03, .345, .935), (a - .04, .445, .915), (-a + .04, .445, .915)], c(), .030)
    w = (an - .30) / plazas
    for i in range(plazas):
        cx, m = -(an - .30) / 2 + w * (i + .5), w / 2 - .004
        p.hexa([(cx - m, -.300, .265), (cx + m, -.300, .265), (cx + m, .235, .265), (cx - m, .235, .265)],
               [(cx - m, -.312, .428), (cx + m, -.312, .428), (cx + m, .245, .415), (cx - m, .245, .415)], c(1.13), .034, corona=.014)
        p.hexa([(cx - m + .01, .275, .41), (cx + m - .01, .275, .41), (cx + m - .03, .350, .855), (cx - m + .03, .350, .855)],
               [(cx - m + .01, .150, .43), (cx + m - .01, .150, .43), (cx + m - .03, .250, .840), (cx - m + .03, .250, .840)], c(1.13), .032, corona=.014)
    for x, g, col in cojines:
        p.caja((x, .085, .585), (.33, .10, .30), h(col), .038, rx=-.30, ry=g, arr=(.94, 1))
    for x in (h2 - .13, -h2 + .13):
        for y in (-.26, .31):
            p.pata(x, y, .135, .028)
    return p.listo()


def silla():
    p = Pieza('silla')
    for s in (1, -1):
        p.pata(s * .185, -.17, .395, .022, .014, .021, MAD2)
        e = ((-.017, -.02), (.017, -.02), (.017, .02), (-.017, .02))
        p.hexa([(s * .205 + a, .215 + b, 0) for a, b in e], [(s * .195 + a * 1.25, .185 + b * 1.2, .415) for a, b in e], MAD2, .005)
        p.hexa([(s * .195 + a * 1.25, .185 + b * 1.2, .415) for a, b in e], [(s * .185 + a * .9, .265 + b * .8, .895) for a, b in e], MAD2, .005)
        p.caja((s * .19, .01, .36), (.024, .36, .045), MAD2, .005)
    p.caja((0, -.172, .36), (.36, .024, .045), MAD2, .005)
    p.hexa([(-.225, -.235, .385), (.225, -.235, .385), (.200, .195, .385), (-.200, .195, .385)], [(-.235, -.245, .440), (.235, -.245, .440), (.205, .200, .435), (-.205, .200, .435)], c(), .020, corona=.010)
    p.hexa([(-.20, .222, .595), (.20, .222, .595), (.185, .262, .88), (-.185, .262, .88)], [(-.20, .172, .595), (.20, .172, .595), (.185, .215, .88), (-.185, .215, .88)], c(1.1), .016, corona=.010)
    return p.listo()


# ---------- mesas ----------
def taza(p, x, y, z, col, r=.040):
    p.torno([(r * .72, z), (r, z + .085), (r * .86, z + .085), (r * .8, z + .068)], 8, [h(col), h(col), h('#4a2f22')], (x, y, 0))
    for a, b in (((r * .9, .070), (r + .030, .062)), ((r + .030, .062), (r + .026, .030)), ((r + .026, .030), (r * .80, .020))):
        p.barra((x + a[0], y, z + a[1]), (x + b[0], y, z + b[1]), .0065, h(col), 4)


def mesa_centro():
    p = Pieza('mesa-centro')
    p.hexa([(-.46, -.235, .385), (.46, -.235, .385), (.46, .235, .385), (-.46, .235, .385)], [(-.50, -.275, .425), (.50, -.275, .425), (.50, .275, .425), (-.50, .275, .425)], c(), .010)
    p.caja((0, 0, .165), (.80, .38, .022), c(.84), .006)
    for x in (.40, -.40):
        for y in (.18, -.18):
            p.pata(x, y, .39, .035, .014, .024)
    p.caja((-.25, -.03, .472), (.23, .125, .092), h('#f1e6d6'), .010, arr=(.96, .94))
    for g, al in ((.5, .050), (1.9, .038)):  # pañuelo que asoma
        R = M.Rotation(g, 3, 'Z')
        b = V((-.25, -.03, .515))
        p.poli([b + R @ V((-.035, 0, 0)), b + R @ V((.035, 0, 0)), b + R @ V((.050, .016, al)), b + R @ V((0, -.006, al + .018)), b + R @ V((-.045, .010, al - .008))], h('#fbf8f2'))
    taza(p, .27, .05, .425, '#c7775a')
    return p.listo()


def mesa_auxiliar():
    p = Pieza('mesa-auxiliar')
    p.torno([(.195, .512), (.235, .530), (.235, .553), (.222, .560)], 10, c(), giro=.3)
    for i in range(3):
        a = i * 2 * math.pi / 3 + .5
        cs, sn = math.cos(a), math.sin(a)
        p.hexa([(cs * .205 + x * .012, sn * .205 + y * .012, 0) for x, y in E4], [(cs * .095 + x * .020, sn * .095 + y * .020, .52) for x, y in E4], MAD, .005)
    p.torno([(.120, .215), (.132, .222), (.132, .236), (.122, .240)], 6, MAD, giro=.5)
    p.torno([(.028, .560), (.036, .655), (.031, .655), (.026, .600)], 8, h('#cfe0e4'), (.07, -.04, 0))
    return p.listo()


def libro(p, x, y, z, t, col, g=0):
    """Libro acostado: tapas de color y hojas claras."""
    R = M.Rotation(g, 3, 'Z')
    for dz, al in ((0, .005), (t[2] - .005, .005)):
        p.caja((x, y, z + dz + al / 2), (t[0], t[1], al), h(col), 0, rz=g)
    o = R @ V((.004, .004, 0))
    p.caja((x + o.x, y + o.y, z + t[2] / 2), (t[0] - .012, t[1] - .012, t[2] - .010), h('#efe6d4'), 0, rz=g)
    o = R @ V((-t[0] / 2 + .003, 0, 0))
    p.caja((x + o.x, y + o.y, z + t[2] / 2), (.006, t[1], t[2]), h(col), 0, rz=g)


def escritorio():
    p = Pieza('escritorio')
    p.hexa([(-.63, -.305, .705), (.63, -.305, .705), (.63, .305, .705), (-.63, .305, .705)], [(-.65, -.325, .755), (.65, -.325, .755), (.65, .325, .755), (-.65, .325, .755)], c(), .010)
    for y in (-.25, .25):
        p.pata(-.55, y, .71, .030, .018, .030, MAD)
    p.caja((-.55, 0, .62), (.030, .46, .060), MAD, .006)
    p.caja((.36, .01, .385), (.46, .54, .64), c(.92), .014)
    for x in (.18, .54):
        for y in (-.20, .22):
            p.pata(x, y, .075, .010, .015, .022, MAD)
    for i, (z, al) in enumerate(((.605, .145), (.435, .165), (.215, .245))):
        p.hexa([(.155, -.262, z - al / 2), (.565, -.262, z - al / 2), (.565, -.262, z + al / 2), (.155, -.262, z + al / 2)], [(.160, -.282, z - al / 2 + .005), (.560, -.282, z - al / 2 + .005), (.560, -.282, z + al / 2 - .005), (.160, -.282, z + al / 2 - .005)], c(1.08), .005)
        p.caja((.36, -.292, z + al / 2 - .040), (.11, .018, .016), HIERRO, .004)
    p.caja((-.20, -.02, .764), (.36, .25, .016), h('#a6abb0'), .005)
    p.caja((-.20, -.035, .7735), (.31, .12, .003), h('#4b5057'), 0)
    p.caja((-.20, .142, .880), (.36, .012, .235), h('#a6abb0'), .005, rx=-.28)
    b = V((-.20, .134, .880))
    R = M.Rotation(-.28, 3, 'X')
    p.poli([b + R @ V((x, 0, z)) for x, z in ((-.166, -.104), (.166, -.104), (.166, .104), (-.166, .104))], h('#33404c'))
    z = .755
    for t, col, g in (((.17, .24, .036), '#c7775a', 1.45), ((.16, .22, .030), '#7f9a86', 1.72), ((.15, .20, .034), '#e2b98f', 1.50)):
        libro(p, .45, .10, z, t, col, g)
        z += t[2]
    return p.listo()


# ---------- estantería ----------
LIBROS = ['#c7775a', '#7f9a86', '#e2b98f', '#5f6f8c', '#b5835a', '#9c8d80', '#d9a066', '#75617f']


def estanteria(k):
    p, R = Pieza(f'estanteria-{k}'), random.Random(11 + k * 7)
    for s in (1, -1):
        p.caja((s * .445, 0, .965), (.032, .32, 1.85), c(), .006)
        for y in (-.13, .13):
            p.pata(s * .435, y, .045, 0, .013, .016)
    Z = [.060, .440, .820, 1.200, 1.575, 1.880]
    for z in Z:
        p.caja((0, 0, z), (.87, .315, .028), c(1.04), .005)
    p.caja((0, .150, .965), (.87, .012, 1.82), c(.78), 0)

    def maceta(x, z):
        p.torno([(.042, z), (.058, z + .085), (.050, z + .085), (.046, z + .072)], 7, [h('#c98a6b'), h('#b9795c'), h('#4a3a2c')], (x, -.02, 0))
        for i in range(9):
            a = i * 2.4
            hoja(p, V((x, -.02, z + .07)), a, .11 + .03 * (i % 3), .030, .55 + .5 * (i % 2), ('#6f8f5f', '#7f9d68', '#5e7f53')[i % 3])

    def caja_(x, z, col):
        p.caja((x, -.01, z + .075), (.26, .24, .15), h(col), .008)
        p.caja((x, -.134, z + .085), (.07, .008, .030), h('#efe6d4'), .002)

    def florero(x, z, col):
        p.torno([(.030, z), (.052, z + .055), (.046, z + .110), (.020, z + .155), (.026, z + .175)], 7, h(col), (x, -.01, 0))
    planes = [[('l', -.41, .41)], [('l', -.41, .06), ('f', .17, '#c7775a'), ('l', .27, .41)], [('caja', -.26, '#b08d6a'), ('l', -.09, .41)], [('l', -.41, -.02), ('p', .09), ('l', .20, .41)], [('p', -.28), ('l', -.14, .18), ('f', .31, '#7f9a86')]] if k == 0 else \
             [[('caja', -.26, '#8d9a80'), ('caja', .03, '#b08d6a'), ('l', .19, .41)], [('l', -.41, .41)], [('l', -.41, -.10), ('f', .01, '#d9a066'), ('l', .12, .41)], [('p', -.30), ('l', -.18, .41)], [('l', -.41, .02), ('caja', .24, '#c49a6c')]]
    for z0, plan in zip(Z, planes):
        z = z0 + .014
        for q in plan:
            if q[0] == 'p':
                maceta(q[1], z)
            elif q[0] == 'f':
                florero(q[1], z, q[2])
            elif q[0] == 'caja':
                caja_(q[1], z, q[2])
            else:
                x = q[1]
                while x < q[2] - .03:
                    an, al, fo = R.uniform(.030, .058), R.uniform(.215, .300), R.uniform(.17, .21)
                    if x + an > q[2]:
                        break
                    col = R.choice(LIBROS)
                    inc = .16 if R.random() < .06 and x + an + .05 < q[2] else 0
                    p.caja((x + an / 2 + inc * al / 2, .01, z + al / 2), (an, fo, al), h(col), .003, ry=inc)
                    if an > .040:  # etiqueta en el lomo
                        p.caja((x + an / 2 + inc * al / 2, .01 - fo / 2 - .0015, z + al * .68), (an * .62, .002, al * .14), h('#efe6d4'), 0, ry=inc)
                    x += an + .003 + inc * al
    return p.listo()


# ---------- plantas ----------
def hoja(p, base, a, largo, ancho, alza, col, caida=.20):
    """Hoja doblada por el nervio: seis triángulos."""
    D, S = V((math.cos(a), math.sin(a), 0)), V((-math.sin(a), math.cos(a), 0))
    f = lambda l, w, z: base + D * largo * l * math.cos(alza) + S * ancho * w + ARRIBA * largo * (l * math.sin(alza) + z)
    P = [f(0, 0, 0), f(.34, 0, -.03), f(.72, 0, -caida * .4), f(1.02, 0, -caida), f(.30, 1, .06), f(.68, .80, .02 - caida * .3), f(.30, -1, .06), f(.68, -.80, .02 - caida * .3)]
    osc = '#' + ''.join('%02x' % int(int(col[i:i + 2], 16) * .86) for i in (1, 3, 5))
    for q, m in (((0, 4, 1), col), ((1, 4, 5, 2), col), ((2, 5, 3), col), ((0, 1, 6), osc), ((1, 2, 7, 6), osc), ((2, 3, 7), osc)):
        p.poli([P[i] for i in q], h(m))


def maceta(p, col, r=1.0, al=.35):
    o = lambda f: h('#' + ''.join('%02x' % min(255, int(int(col[i:i + 2], 16) * f)) for i in (1, 3, 5)))
    p.torno([(.135 * r, 0), (.180 * r, al * .82), (.200 * r, al * .84), (.205 * r, al), (.180 * r, al), (.172 * r, al - .035)], 8, [o(1), o(.9), o(1.1), o(1.1), h('#4a3a2c')])


def planta(k):
    p, R = Pieza(f'planta-{k}'), random.Random(7 + k)
    V3 = ('#6f8f5f', '#5e7f53', '#7f9d68')
    if k == 0:  # hojas anchas
        maceta(p, '#b9795c')
        for i in range(16):
            a, t = i * 2.399 + R.uniform(-.2, .2), i / 15
            r = .17 * (1 - t) + .05
            B = V((math.cos(a) * .02, math.sin(a) * .02, .31))
            K = V((math.cos(a) * r, math.sin(a) * r, .50 + .60 * t))
            p.barra(B, K, .0055, h('#5a6b42'), 3)
            hoja(p, K, a, .32 - .07 * t, .115 - .025 * t, .40 + .45 * t, V3[i % 3], .30)
    elif k == 1:  # lengua de suegra: láminas altas
        maceta(p, '#d8cbb8', .95, .33)
        for i in range(17):
            a, r = i * 2.399, .028 + .100 * math.sqrt(i / 17)
            al, an = R.uniform(.50, .78) * (1.1 - r * 1.6), R.uniform(.030, .040)
            B, D, S = V((math.cos(a) * r, math.sin(a) * r, .28)), V((math.cos(a), math.sin(a), 0)), V((-math.sin(a + .6), math.cos(a + .6), 0))
            fil = [(0, .55, 0), (.38, 1, .02), (.74, .82, .05)]
            izq, cen, der = ([B + S * an * w * l + D * al * .9 * d + ARRIBA * al * z + (V((-S.y, S.x, 0)) * .010 if not l else V()) for z, w, d in fil] for l in (-1, 0, 1))
            pu = B + D * al * .10 + ARRIBA * al
            cc, co = h(V3[i % 3]), h(('#587750', '#4d6b47', '#66845a')[i % 3])
            for j in (0, 1):
                p.poli([izq[j], cen[j], cen[j + 1], izq[j + 1]], cc)
                p.poli([cen[j], der[j], der[j + 1], cen[j + 1]], co)
            p.poli([izq[2], cen[2], pu], h('#9db07a'))
            p.poli([cen[2], der[2], pu], co)
    else:  # arbolito: tronco y ramas con hojas
        maceta(p, '#8f9a8a', 1.05, .34)
        T = [V((0, 0, .28)), V((.018, .010, .52)), V((-.012, .004, .78)), V((.010, -.010, 1.02))]
        for a, b, r in zip(T, T[1:], (.018, .015, .011)):
            p.barra(a, b, r, h('#6b523c'), 5)
        for i in range(30):
            t = i / 29
            a, z = i * 2.399, .70 + .58 * t
            r = .20 * math.sin(math.pi * (.18 + .72 * t))
            B = T[2].lerp(T[3], min(1, t * 1.1)) if t > .2 else T[1].lerp(T[2], .7 + t)
            K = V((math.cos(a) * r, math.sin(a) * r, z))
            if i % 2 == 0:
                p.barra(B, K, .005, h('#6b523c'), 3)
            hoja(p, K, a + R.uniform(-.4, .4), .185, .062, R.uniform(.05, .75), V3[i % 3], .25)
    return p.listo()


# ---------- luz, alfombra y pared ----------
def lampara():
    p = Pieza('lampara-pie')
    p.torno([(.175, 0), (.180, .018), (.060, .040), (.020, .055)], 8, HIERRO)
    p.torno([(.013, .05), (.011, 1.36)], 6, HIERRO)
    p.torno([(.225, 1.300), (.229, 1.318), (.152, 1.575), (.148, 1.590)], 8, ['l:0.80:0.25', 'l:1.00:0.70', 'l:0.80:0.25'], giro=math.pi / 8, tapas=(False, False))
    p.torno([(.14, 1.58), (.02, 1.585)], 8, 'l:0.90:0.50', giro=math.pi / 8)
    return p.listo()


def alfombra():
    p = Pieza('alfombra')
    p.caja((0, 0, .006), (2.2, 1.6, .012), c(), .004)
    for an, fo, z, m in ((1.96, 1.36, .0135, c(1.20)), (1.84, 1.24, .0150, c()), (1.56, .96, .0165, c(1.10)), (1.50, .90, .0180, c(.92))):
        p.poli([(-an / 2, -fo / 2, z), (an / 2, -fo / 2, z), (an / 2, fo / 2, z), (-an / 2, fo / 2, z)], m)
    for x in (-.45, 0, .45):  # rombos
        for e, z, m in ((1, .0195, c(1.20)), (.58, .0210, c(.92))):
            p.poli([(x - .17 * e, 0, z), (x, -.28 * e, z), (x + .17 * e, 0, z), (x, .28 * e, z)], m)
    for s in (1, -1):  # flecos
        for i in range(26):
            y = -.775 + i * .062
            p.poli([(s * 1.095, y - .016, .008), (s * 1.095, y + .016, .008), (s * 1.155, y + .008, .003), (s * 1.155, y - .010, .003)][::s], c(1.25))
    return p.listo()


def cuadro():
    p = Pieza('cuadro')
    for x, z, t in ((0, .306, (.90, .040, .040)), (0, -.306, (.90, .040, .040)), (.430, 0, (.040, .040, .575)), (-.430, 0, (.040, .040, .575))):
        p.caja((x, 0, z), t, MAD2, .008)
    y = lambda k: -.004 - k * .0016
    q = lambda ps, k, m: p.poli([(a, y(k), b) for a, b in ps], m)
    q([(-.415, -.29), (.415, -.29), (.415, .29), (-.415, .29)], 0, h('#f6efe3'))
    q([(-.345, -.225), (.345, -.225), (.345, .225), (-.345, .225)], 1, c(1.32))
    q([(.145 + .062 * math.cos(i * math.pi / 4), .105 + .062 * math.sin(i * math.pi / 4)) for i in range(8)], 2, h('#d98a62'))
    for (a, b, ci, al), k, m1, m2 in (((-.345, .10, -.13, .115), 3, c(.98), c(1.12)), ((-.06, .345, .17, .050), 4, c(.84), c(.94)), ((-.345, .345, -.02, -.085), 5, c(.66), c(.74))):
        q([(a, -.225), (ci + .03, -.225), (ci, al), (a, -.225 + (al + .225) * .30)], k, m2)
        q([(ci + .03, -.225), (b, -.225), (b, -.225 + (al + .225) * .25), (ci, al)], k, m1)
    return p.listo()


def ventana():
    p, B = Pieza('ventana'), h('#f5efe6')
    for x, z, t in ((0, .575, (1.32, .075, .075)), (0, -.575, (1.32, .075, .075)), (.622, 0, (.075, .075, 1.10)), (-.622, 0, (.075, .075, 1.10)), (0, 0, (.042, .045, 1.10)), (0, .10, (1.19, .045, .042))):
        p.caja((x, -.030, z), t, B, .010)
    p.caja((0, -.085, -.632), (1.46, .19, .045), B, .010)
    p.caja((0, -.030, -.690), (1.30, .05, .060), h('#e6ddd0'), .008)
    p.barra((-1.07, -.125, .80), (1.07, -.125, .80), .016, MAD, 6)
    for s in (1, -1):
        p.torno([(.010, 0), (.030, .020), (.030, .040), (.010, .060)], 6, MAD, (s * 1.06, -.125, .80), R=M.Rotation(s * math.pi / 2, 3, 'Y'))
        p.caja((s * .95, -.062, .80), (.022, .125, .022), MAD, .004)
        n, fs = 11, []  # cortina en pliegues, algo más abierta abajo
        for z, k in ((.815, .86), (.74, .92), (.05, .98), (-.82, 1.08)):
            fs.append([V((s * (.84 + (-.17 + .34 * i / (n - 1)) * k), -.125 + (.030 if i % 2 else -.030) * k, z)) for i in range(n)])
        for a, b in zip(fs, fs[1:]):
            for i in range(n - 1):
                q = [a[i], a[i + 1], b[i + 1], b[i]]
                p.poli(q if s < 0 else q[::-1], h('#e7c9a9' if i % 2 else '#d9b894'))
    return p.listo()


def reloj():
    p, R = Pieza('reloj'), M.Rotation(math.pi / 2, 3, 'X')
    p.torno([(.160, 0), (.178, .012), (.178, .034), (.166, .046), (.150, .046), (.146, .024)], 12, [MAD, MAD2, MAD2, MAD2, MAD], R=R, giro=math.pi / 12, tapas=(True, False))
    p.torno([(.149, .0235), (.001, .0236)], 12, h('#fbf7f0'), R=R, giro=math.pi / 12, tapas=(False, False))
    for i in range(12):
        a, g = i * math.pi / 6, i % 3 == 0
        p.caja((math.sin(a) * .124, -.0250, math.cos(a) * .124), (.010 if g else .006, .002, .026 if g else .014), h('#2b2522'), 0, ry=a)
    return p.listo()


# ---------- objetos pequeños ----------
def objetos():
    n = 0
    p, z = Pieza('libros'), 0
    for t, col, g in (((.17, .24, .036), '#5f6f8c', 1.50), ((.16, .22, .028), '#c7775a', 1.72), ((.15, .20, .032), '#d9a066', 1.42)):
        libro(p, 0, 0, z, t, col, g)
        z += t[2]
    n += p.listo()
    p = Pieza('taza')
    taza(p, 0, 0, 0, '#7f9a86')
    n += p.listo()
    p = Pieza('revista')
    for i, (col, g) in enumerate((('#5f6f8c', 0), ('#e2b98f', .22))):
        p.caja((0, 0, .004 + i * .008), (.20, .27, .007), h(col), .001, rz=g)
    R = M.Rotation(.22, 3, 'Z')
    p.poli([R @ V((x, y, .0162)) for x, y in ((-.075, -.05), (.075, -.05), (.075, .10), (-.075, .10))], h('#c7775a'))
    p.poli([R @ V((x, y, .0162)) for x, y in ((-.075, -.11), (.030, -.11), (.030, -.08), (-.075, -.08))], h('#f6efe3'))
    n += p.listo()
    p, VE = Pieza('lampara-escritorio'), h('#5f7a6c')
    p.torno([(.080, 0), (.084, .014), (.030, .028), (.014, .034)], 8, VE)
    p.barra((0, 0, .03), (.055, 0, .215), .0075, HIERRO)
    p.barra((.055, 0, .215), (-.075, 0, .385), .0075, HIERRO)
    p.torno([(.013, -.012), (.013, .012)], 6, VE, (.055, 0, .215), R=M.Rotation(math.pi / 2, 3, 'X'))
    R = M.Rotation(.55, 3, 'Y')
    p.torno([(.088, -.085), (.040, .010), (.018, .030)], 8, VE, (-.085, 0, .385), R=R, tapas=(False, True))
    p.torno([(.084, -.080), (.002, -.072)], 8, 'f:#ffe3b0', (-.085, 0, .385), R=R, tapas=(False, False))
    n += p.listo()
    return n


# ---------- piezas de casa: madera baja, luz de papel, arte y plantas grandes ----------
LATON, NEGRO, CREMA = h('#b98f4e'), h('#2b2522'), h('#f3eadb')
VERDES = ('#6f8f5f', '#5e7f53', '#7f9d68')


def tono(col, f):
    return '#' + ''.join('%02x' % min(255, int(int(col[i:i + 2], 16) * f)) for i in (1, 3, 5))


def lamina(p, base, a, largo, ancho, alza, col, caida=.3, perfil=(.12, .9, 1, .62, 0), doblez=.28, cortes=False):
    """Hoja grande por tramos, doblada por el nervio. Con `cortes`, hendida como la de la monstera."""
    D, S, n = V((math.cos(a), math.sin(a), 0)), V((-math.sin(a), math.cos(a), 0)), len(perfil) - 1
    nervio = lambda t: base + D * largo * t * math.cos(alza) + ARRIBA * largo * (t * math.sin(alza) - caida * t * t)

    def borde(t, l):
        k = min(t, .999) * n
        i = int(k)
        w = ancho * (perfil[i] + (perfil[i + 1] - perfil[i]) * (k - i))
        return nervio(t) + S * w * l + ARRIBA * w * doblez
    for i in range(n):
        t0, t1 = i / n, (i + 1) / n
        for l in (1, -1):
            m = h(col if l > 0 else tono(col, .84))
            if cortes and i < n - 1:
                q = [nervio(t0), borde(t0 + .46 / n, l), borde(t1 + .04 / n, l), nervio(t1)]
            else:
                q = [nervio(t0), borde(t0, l), borde(t1, l), nervio(t1)]
            if i == n - 1 and perfil[-1] == 0:
                q = [q[0], q[1], q[3]]
            p.poli(q if l < 0 else q[::-1], m)


def guia(p, ini, a, largo, semilla, n=9, hoja_=.075):
    """Tallo que sale de la maceta y cae con hojas a los lados."""
    R = random.Random(semilla)
    D, S = V((math.cos(a), math.sin(a), 0)), V((-math.sin(a), math.cos(a), 0))
    P = [V(ini)]
    for i in range(n):
        fuera = max(0, .055 - i * .022)
        P.append(P[-1] + D * fuera + S * R.uniform(-.014, .014) - ARRIBA * (largo / n) * (0.1 if i == 0 else 1))
    for i, (u, v) in enumerate(zip(P, P[1:])):
        p.barra(u, v, .0035, h('#6a7f4a'), 3)
        lamina(p, v, a + (1.25 if i % 2 else -1.25) + R.uniform(-.4, .4), hoja_ * R.uniform(.85, 1.15), hoja_ * .42, R.uniform(-.5, .15), VERDES[i % 3], .3, (.35, 1, 0))


def tiesto(p, x, y, z, r, al, col, n=8):
    p.torno([(r * .74, z), (r * .98, z + al), (r * .86, z + al), (r * .82, z + al * .84)], n, [h(col), h(tono(col, 1.06)), h('#4a3a2c')], (x, y, 0))


def suculenta(p, x, y, z, col='#d9a066'):
    tiesto(p, x, y, z, .048, .062, col, 7)
    for i in range(13):
        t = i / 12
        hoja(p, V((x, y, z + .050)), i * 2.399, .075 - .030 * t, .017, .15 + 1.05 * t, ('#8fa982', '#7f9d78', '#9db592')[i % 3], .05)


def marco(p, x, z, an, al, col, paspartu=.045, g=.026):
    """Marco colgado, con paspartú. Devuelve el plano donde va el arte y sus medidas."""
    for dx, dz, t in ((0, al / 2, (an + g, .030, g)), (0, -al / 2, (an + g, .030, g)), (an / 2, 0, (g, .030, al - g)), (-an / 2, 0, (g, .030, al - g))):
        p.caja((x + dx, -.015, z + dz), t, col, .005)
    p.poli([(x - an / 2, -.006, z - al / 2), (x + an / 2, -.006, z - al / 2), (x + an / 2, -.006, z + al / 2), (x - an / 2, -.006, z + al / 2)], CREMA)
    return an / 2 - paspartu, al / 2 - paspartu


def plano(p, ps, k, col):
    """Figura del cuadro: puntos (x, z) en la capa k."""
    p.poli([(a, -.0070 - k * .0012, b) for a, b in ps], h(col))


def disco(cx, cz, r, n=14, a0=0, a1=2 * math.pi):
    cerrado = abs(a1 - a0 - 2 * math.pi) < 1e-6
    return [(cx + r * math.cos(a0 + (a1 - a0) * i / n), cz + r * math.sin(a0 + (a1 - a0) * i / n)) for i in range(n if cerrado else n + 1)]


def cuadros():
    """Láminas propias, verticales, de 50 x 70 cm. La escala de la escena les da otros tamaños."""
    def base(nom, col, fondo, an=.50, al=.70):
        p = Pieza(nom)
        w, q = marco(p, 0, 0, an, al, col)
        plano(p, [(-w, -q), (w, -q), (w, q), (-w, q)], 0, fondo)
        return p, w, q
    n = 0
    p, w, q = base('cuadro-sol', MAD2, '#efdcc0')  # sol en franjas sobre el horizonte
    for i, (r, col) in enumerate(((.175, '#c7643c'), (.140, '#dd8a4b'), (.105, '#e8b06a'), (.065, '#c7643c'))):
        plano(p, disco(0, .07, r), 1 + i, col)
    for i, (z, col) in enumerate(((-.07, '#8a4a33'), (-.13, '#b5653f'), (-.19, '#d99a5e'), (-.245, '#8a4a33'))):
        plano(p, [(-w, z - .035), (w, z - .035), (w, z), (-w, z)], 6 + i, col)
    n += p.listo()
    p, w, q = base('cuadro-arcos', NEGRO, '#f0e4cf')  # arcos que se alternan
    for cx, cz, s, cols in ((-.055, -.265, 1, ('#5d7358', '#e0b36a', '#c7643c', '#f0e4cf')), (.075, .265, -1, ('#b5653f', '#f0e4cf', '#3f5a5c', '#e0b36a'))):
        for i, col in enumerate(cols):
            r = .145 - i * .034
            arco = disco(cx, cz + s * .11, r, 10, 0 if s > 0 else math.pi, math.pi if s > 0 else 2 * math.pi)
            plano(p, arco + ([(cx - r, cz), (cx + r, cz)] if s > 0 else [(cx + r, cz), (cx - r, cz)]), 1 + i + (5 if s < 0 else 0), col)
    n += p.listo()
    p, w, q = base('cuadro-hojas', MAD, '#dfe0cd')  # recortes de papel
    for k, (cx, cz, g, e, col) in enumerate(((-.085, .165, .5, 1.0, '#3f5a5c'), (.095, .060, -.6, 1.15, '#c7643c'), (-.070, -.110, .9, 1.1, '#5d7358'), (.100, -.190, -.3, .9, '#d9a04f'))):
        cs, sn = math.cos(g), math.sin(g)
        for s in (1, -1):
            for i in range(4):  # lóbulos a los lados de un tallo
                z0 = (-.085 + i * .046) * e
                f = [(0, z0), (s * .070 * e, z0 + .030 * e), (s * .078 * e, z0 + .056 * e), (0, z0 + .040 * e)]
                plano(p, [(cx + a * cs - b * sn, cz + a * sn + b * cs) for a, b in f][::s], 1 + k, col)
    n += p.listo()
    p, w, q = base('cuadro-formas', NEGRO, '#e9d9bd')  # cuadrícula de cuartos de círculo
    cols, lado = ('#c7643c', '#3f5a5c', '#d9a04f', '#8a4a33', '#5d7358'), .1325
    for f in range(4):
        for k in range(3):
            x0, z0, g = -.19875 + k * lado, -.265 + f * lado, (f * 2 + k) % 4
            cx, cz = x0 + (lado if g in (1, 2) else 0), z0 + (lado if g in (2, 3) else 0)
            if (f + k) % 2 == 0:
                plano(p, [(x0, z0), (x0 + lado, z0), (x0 + lado, z0 + lado), (x0, z0 + lado)], 1, cols[(f + 2 * k) % 5])
            plano(p, [(cx, cz)] + disco(cx, cz, lado, 6, g * math.pi / 2, (g + 1) * math.pi / 2), 2, '#f0e4cf' if (f + k) % 2 == 0 else cols[(f * 2 + k + 1) % 5])
    n += p.listo()
    p, w, q = base('cuadro-rama', MAD2, '#f0e6d4')  # rama botánica
    for i in range(9):
        z, s = -.20 + i * .048, 1 if i % 2 else -1
        x, e = .020 * math.sin(i * .8), 1 - i * .055
        plano(p, [(x, z), (x + s * .055 * e, z + .018), (x + s * .120 * e, z + .078 * e), (x + s * .050 * e, z + .064 * e)][::s], 2, ('#5d7358', '#7f9d68')[i % 2])
        plano(p, [(x - .003, z - .05), (x + .003, z - .05), (x + .003, z + .05), (x - .003, z + .05)], 1, '#6b523c')
    n += p.listo()
    p, w, q = base('cuadro-paisaje', MAD2, '#f0dcb8', 1.20, .72)  # apaisado: lomas en capas, para encima del sofá
    plano(p, disco(.17, .09, .112, 16), 1, '#d9713f')
    for k, (z0, a, f, g, col) in enumerate(((.02, .050, 5.2, .4, '#dfa45e'), (-.07, .060, 4.1, 2.1, '#b5653f'), (-.15, .045, 6.0, 4.0, '#5d7358'), (-.225, .030, 4.8, 1.0, '#3f5a5c'))):
        xs = [-w + 2 * w * i / 18 for i in range(19)]
        cima = lambda x: z0 + a * math.sin(x * f + g) + a * .35 * math.sin(x * f * 2.3 + g)
        for u, v in zip(xs, xs[1:]):
            plano(p, [(u, -q), (v, -q), (v, cima(v)), (u, cima(u))], 2 + k, col)
    n += p.listo()
    p, w, q = base('cuadro-jarrones', NEGRO, '#ecdcc0')  # bodegón de tres vasijas
    plano(p, [(-w, -q), (w, -q), (w, -.155), (-w, -.155)], 1, '#c98a5b')
    for k, (cx, e, col, per) in enumerate(((-.095, 1.0, '#3f5a5c', ((.030, 0), (.062, .07), (.058, .15), (.018, .25), (.018, .33), (.030, .35))), (.095, 1.0, '#c7643c', ((.035, 0), (.075, .05), (.070, .12), (.030, .17), (.036, .19))), (.015, .8, '#e0b36a', ((.032, 0), (.066, .045), (.050, .11), (.050, .125))))):
        z0 = -.215 - .02 * k
        for (r0, a0), (r1, a1) in zip(per, per[1:]):
            plano(p, [(cx - r0 * e, z0 + a0 * e), (cx + r0 * e, z0 + a0 * e), (cx + r1 * e, z0 + a1 * e), (cx - r1 * e, z0 + a1 * e)], 2 + k, col)
    for s, g in ((-1, .55), (1, .35), (1, 1.0)):  # ramas del jarrón alto
        for i in range(3):
            x, z = -.095 + s * g * .045 * i, .135 + .040 * i
            plano(p, [(x, z), (x + s * .020, z + .012), (x + s * .050, z + .050), (x + s * .010, z + .040)][::s], 6, '#5d7358')
    n += p.listo()
    p, w, q = base('cuadro-luna', MAD, '#33474a')  # luna sobre el agua
    plano(p, disco(.03, .12, .085, 14), 1, '#f0dfba')
    plano(p, disco(.065, .14, .072, 14), 2, '#33474a')
    for i, (z, r, col) in enumerate(((-.06, .135, '#d9a04f'), (-.10, .100, '#c7643c'), (-.14, .150, '#d9a04f'), (-.18, .085, '#f0dfba'), (-.22, .120, '#c7643c'))):
        plano(p, [(-r, z), (r, z), (r - .012, z + .016), (-r + .012, z + .016)], 1, col)
    n += p.listo()
    return n


def aparador():
    p, R, an, fo, z0, z1 = Pieza('aparador'), random.Random(4), 1.60, .42, .17, .70
    zc, al = (z0 + z1) / 2, z1 - z0
    p.caja((0, 0, z1 - .015), (an, fo, .034), c(1.08), .007)
    p.caja((0, .004, z0 + .014), (an - .03, fo - .02, .028), c(.95), .005)
    p.caja((0, fo / 2 - .020, zc), (an - .05, .012, al - .04), c(.50), 0)
    for x in (-.780, -.250, .250, .780):
        p.caja((x, .002, zc), (.028, fo - .020, al - .035), c(.98), .005)
    for s in (1, -1):
        p.caja((s * .515, -.160, zc), (.500, .012, al - .070), c(.55), 0)
        for i in range(17):  # puertas de listones
            p.caja((s * .515 - .232 + i * .029, -.178, zc), (.017, .024, al - .068), c((1.0, 1.10, 1.04)[i % 3]), 0)
    x = -.228
    while x < .085:  # discos
        g, hh = R.uniform(.007, .014), R.uniform(.300, .318)
        p.caja((x + g / 2, -.010, z0 + .028 + hh / 2), (g, .30, hh), h(R.choice(LIBROS + ['#f0e4cf', '#8a4a33', '#3f5a5c'])), 0)
        x += g + .0015
    p.caja((.165, -.030, z0 + .158), (.125, .22, .255), h('#3d3530'), .006)  # bafle
    for z, r in ((z0 + .110, .046), (z0 + .222, .024)):
        p.torno([(r, 0), (r * .96, .008), (r * .30, .003)], 8, [h('#1f1b19'), h('#6b625b')], (.165, -.141, z), R=M.Rotation(math.pi / 2, 3, 'X'))
    for x in (-.68, .68):
        for y in (-.13, .13):
            p.pata(x, y, z0, .034, .012, .024)
    return p.listo()


def comoda():
    p, an, fo, z0, z1 = Pieza('comoda'), 1.10, .46, .19, .86
    p.caja((0, 0, z1 - .016), (an, fo, .036), c(1.08), .008)
    p.caja((0, .006, (z0 + z1) / 2 - .012), (an - .03, fo - .030, z1 - z0 - .030), c(.80), .010)
    for s in (1, -1):
        p.caja((s * (an / 2 - .020), .002, (z0 + z1) / 2 - .010), (.030, fo - .012, z1 - z0 - .020), c(.98), .006)
        for i, (z, hh) in enumerate(((.755, .150), (.575, .190), (.350, .235))):
            x = s * .2580
            p.caja((x, -.212, z - .010), (.492, .022, hh), c((1.10, 1.03, 1.07)[i]), .006)
            for dx in (-.13, .13):
                p.torno([(.007, 0), (.007, .012), (.016, .016), (.013, .027)], 6, LATON, (x + dx, -.222, z - .010), R=M.Rotation(math.pi / 2, 3, 'X'))
    for x in (-.45, .45):
        for y in (-.15, .15):
            p.pata(x, y, z0, .040, .013, .026)
    return p.listo()


def repisa():
    """Tres baldas colgadas de correas negras, con sus cosas. Centrada en la pared."""
    p, R, an = Pieza('repisa'), random.Random(21), .88
    Z = (.40, .0, -.40)
    for z in Z:
        p.caja((0, -.108, z), (an, .205, .026), c(), .005)
    for s in (1, -1):
        x = s * .385
        C = [(x, -.008, .66), (x, -.216, .40), (x, -.218, 0), (x, -.216, -.416), (x, -.008, -.416)]
        for a, b in zip(C, C[1:]):
            p.barra(a, b, .0065, NEGRO, 4)
        p.torno([(.016, 0), (.012, .014)], 6, NEGRO, (x, 0, .66), R=M.Rotation(math.pi / 2, 3, 'X'))
    z = Z[0] + .013  # arriba: lámina apoyada, florero y planta que cae
    p.caja((.03, -.055, z + .150), (.235, .016, .300), MAD2, .005, rx=-.10)
    b, G = V((.03, -.066, z + .150)), M.Rotation(-.10, 3, 'X')
    for k, (ps, col) in enumerate((([(-.098, -.130), (.098, -.130), (.098, .130), (-.098, .130)], '#f0e4cf'), (disco(0, .030, .062, 10), '#c7643c'), ([(-.098, -.130), (.098, -.130), (.098, -.050), (-.098, -.015)], '#5d7358'))):
        p.poli([b + G @ V((x, -k * .0015, zz)) for x, zz in ps], h(col))
    p.torno([(.030, z), (.052, z + .050), (.044, z + .100), (.018, z + .145), (.024, z + .165)], 8, h('#d9a04f'), (.235, -.10, 0))
    tiesto(p, -.300, -.115, z, .072, .100, '#efe6d6')
    for i, a in enumerate((-2.6, -2.15, -1.75, -1.35, -3.0, -.9)):
        guia(p, (-.300 + .05 * math.cos(a), -.115 + .05 * math.sin(a), z + .095), a, (.62, .88, .74, .48, .70, .34)[i], i, 10 if i < 3 else 7)
    for i in range(7):
        lamina(p, V((-.300, -.115, z + .09)), i * .9, .10, .034, .75, VERDES[i % 3], .35, (.3, 1, 0))
    z = Z[1] + .013  # en medio: cerámica y libros acostados
    zz = z
    for t, col, g in (((.205, .145, .030), '#3f5a5c', .06), ((.190, .135, .026), '#c7643c', -.08), ((.170, .125, .028), '#e2b98f', .10)):
        libro(p, .235, -.105, zz, t, col, g)
        zz += t[2]
    p.torno([(.018, zz), (.040, zz + .022), (.036, zz + .052), (.020, zz + .060)], 7, h('#f0e4cf'), (.235, -.105, 0))
    p.torno([(.040, z), (.060, z + .045), (.060, z + .090), (.034, z + .125), (.040, z + .140)], 8, h('#c7643c'), (.020, -.105, 0))
    p.torno([(.026, z), (.034, z + .090), (.014, z + .160), (.018, z + .190)], 7, h('#8f9a8a'), (-.085, -.085, 0))
    z, x = Z[2] + .013, -.240  # abajo: libros de pie y una suculenta
    while x < .195:
        g, hh = R.uniform(.022, .042), R.uniform(.185, .245)
        p.caja((x + g / 2, -.085, z + hh / 2), (g, .150, hh), h(R.choice(LIBROS)), .003)
        x += g + .003
    suculenta(p, .305, -.110, z, '#efe6d6')
    return p.listo()


def perchero():
    """Perchero de pie con bufanda, sombrero y paraguas."""
    p = Pieza('perchero')
    p.torno([(.022, .05), (.017, 1.62), (.024, 1.66), (.010, 1.70)], 7, c(1.0))
    for i in range(4):
        a = i * math.pi / 2 + .4
        D = V((math.cos(a), math.sin(a), 0))
        p.barra(D * .235 + ARRIBA * .012, ARRIBA * .30, .013, c(.95), 5)
        p.barra(ARRIBA * 1.50, D * .130 + ARRIBA * 1.56, .010, c(1.05), 5)
        p.barra(D * .130 + ARRIBA * 1.56, D * .150 + ARRIBA * 1.63, .010, c(1.05), 5)
    D = V((math.cos(.4), math.sin(.4), 0))  # sombrero de ala
    o = D * .125 + ARRIBA * 1.555
    p.torno([(.155, 0), (.160, .010), (.090, .018), (.082, .085), (.060, .105)], 12, [h('#c9a877'), h('#d8bb8c'), h('#7a4433'), h('#d8bb8c')], o)
    a = .4 + math.pi  # bufanda doblada sobre el gancho
    D, S = V((math.cos(a), math.sin(a), 0)), V((-math.sin(a), math.cos(a), 0))
    for s, largo in ((1, .60), (-1, .44)):  # dos caídas gruesas a los lados del gancho
        for k in range(6):
            al = largo / 6
            cen = D * (.130 + s * (.030 + .006 * math.sin(k * 1.7))) + S * (.006 * math.sin(k * 2.3)) + ARRIBA * (1.565 - al * (k + .5))
            p.caja(cen, (.034, .125 + .006 * (k % 2), al + .004), h('#efe3cd' if k == 4 else '#c7643c'), .008, rz=a)
    p.caja(D * .130 + ARRIBA * 1.572, (.090, .120, .034), h('#c7643c'), .012, rz=a)
    U = V((.155, -.150, .02))  # paraguas apoyado en el poste
    p.barra(U, U + V((-.100, .100, .72)), .012, NEGRO, 5)
    p.barra(U + V((-.010, .010, .06)), U + V((-.080, .080, .58)), .032, h('#3f5a5c'), 7)
    return p.listo()


def puf():
    p, n = Pieza('puf'), 18
    perfil = [(.25, 0), (.335, .035), (.375, .135), (.360, .235), (.285, .325), (.130, .355), (.030, .322)]
    an = [[V((r * k * math.cos(i * 2 * math.pi / n), r * k * math.sin(i * 2 * math.pi / n), z)) for i in range(n) for k in [1 if i % 2 == 0 or j in (0, 6) else .895]] for j, (r, z) in enumerate(perfil)]
    for j, (a, b) in enumerate(zip(an, an[1:])):
        for i in range(n):
            p.poli([a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]], c((.80, .92, 1.0, 1.08, 1.14, 1.0)[j]))
    p.poli(an[-1], c(.72))
    return p.listo()


def espejo():
    """Espejo de arco, apoyado en la pared. El reflejo son franjas claras: no cuesta un render."""
    p, t = Pieza('espejo'), .135
    P = lambda x, z, d=0: V((x, -.255 + z * math.sin(t) - d * math.cos(t), .004 + z * math.cos(t) + d * math.sin(t)))
    silueta = lambda r, z0: [(-r, z0), (r, z0)] + disco(0, 1.30, r, 10, 0, math.pi)
    fuera, dentro = silueta(.335, 0), silueta(.308, .027)
    for d0, d1, A, C_ in ((.030, .030, fuera, dentro), (0, .030, fuera, fuera), (.030, .012, dentro, dentro)):
        for i in range(len(A)):
            j = (i + 1) % len(A)
            p.poli([P(*A[i], d0), P(*A[j], d0), P(*C_[j], d1), P(*C_[i], d1)], MAD)
    p.poli([P(x, z, .012) for x, z in dentro], h('#b9c4bf'))
    for k, (z0, al, col) in enumerate(((.30, .46, '#d3d9d0'), (.88, .17, '#e3e5da'), (1.16, .07, '#d3d9d0'))):
        p.poli([P(-.300, z0 - .20, .0135), P(.300, z0 + .17, .0135), P(.300, z0 + .17 + al, .0135), P(-.300, z0 - .20 + al, .0135)] if z0 < 1 else
               [P(-.290, z0 - .20, .0135), P(.280, z0 + .15, .0135), P(.270, z0 + .15 + al, .0135), P(-.290, z0 - .20 + al, .0135)], h(col))
    return p.listo()


def farol(p, cen, rx, rz, n=14, m=10):
    """Pantalla de papel: aros que alternan el tono, como las varillas."""
    perfil = [(rx * math.cos(a) + .002, rz * math.sin(a)) for a in [-1.30 + 2.60 * i / m for i in range(m + 1)]]
    p.torno(perfil, n, ['l:1.00:0.62' if i % 2 else 'l:0.93:0.50' for i in range(m)], cen, tapas=(False, False))


def lamparas():
    n = 0
    p = Pieza('lampara-colgante')  # cuelga del techo: el origen está arriba
    p.torno([(.055, -.030), (.060, 0)], 8, CREMA)
    p.barra((0, 0, -.34), (0, 0, -.02), .004, NEGRO, 4)
    farol(p, (0, 0, -.570), .270, .245)
    n += p.listo()
    p = Pieza('lampara-tripode')
    farol(p, (0, 0, 1.085), .215, .265)
    for i in range(3):
        a = i * 2 * math.pi / 3 + .5
        p.barra((.235 * math.cos(a), .235 * math.sin(a), 0), (.050 * math.cos(a), .050 * math.sin(a), .90), .010, MAD, 5)
    p.torno([(.062, .800), (.062, .818)], 8, MAD)
    p.barra((0, 0, .80), (0, 0, .90), .006, NEGRO, 4)
    n += p.listo()
    p = Pieza('lampara-arco')  # el arco sale hacia +X
    p.torno([(.165, 0), (.170, .012), (.170, .055), (.150, .070)], 10, h('#e7e0d4'))
    T = [(0, .07), (0, .70), (.03, 1.15), (.13, 1.50), (.31, 1.77), (.55, 1.91), (.79, 1.91), (.98, 1.80)]
    for a, b in zip(T, T[1:]):
        p.barra((a[0], 0, a[1]), (b[0], 0, b[1]), .011, LATON, 6)
    p.torno([(.215, 1.555), (.212, 1.620), (.175, 1.710), (.100, 1.775), (.022, 1.800)], 12, [c(.92), c(1.0), c(1.08), c(1.14)], (.99, 0, 0), tapas=(False, True))
    p.torno([(.205, 1.560), (.010, 1.580)], 12, 'b:#ffdfae:0.95', (.99, 0, 0), tapas=(False, False))
    n += p.listo()
    p = Pieza('lampara-hongo')
    p.torno([(.078, 0), (.084, .012), (.046, .040), (.032, .110), (.038, .175)], 10, c(.82))
    p.torno([(.145, .150), (.158, .172), (.142, .225), (.095, .270), (.030, .290)], 12, ['l:1.00:0.55', 'l:1.00:0.85', 'l:1.05:0.75', 'l:1.00:0.55'])
    n += p.listo()
    return n


def alfombras():
    n = 0
    p, mx, my, N = Pieza('ondas'), 1.40, 1.00, 26  # franjas que serpentean
    p.caja((0, 0, .006), (2 * mx, 2 * my, .012), h('#ead9bd'), .004)
    xs = [-mx + .03 + (2 * mx - .06) * i / N for i in range(N + 1)]
    y, k, lim = -1.75, 0, my - .03
    gros = ((.20, None), (.13, c(1.0)), (.10, None), (.17, h('#d9a25c')), (.07, None), (.11, h('#7a4433')), (.12, None))
    onda = lambda x, y0: y0 + .26 * math.sin(x * 1.9 + y0 * .9) + .10 * math.sin(x * 3.7 - y0 * 1.6)
    while y < 1.75:
        g, m = gros[k % len(gros)]
        if m:
            for a, b in zip(xs, xs[1:]):
                q = [max(-lim, min(lim, onda(x, v))) for x, v in ((a, y), (b, y), (b, y + g), (a, y + g))]
                if q[3] - q[0] > .002 or q[2] - q[1] > .002:
                    p.poli([(a, q[0], .0135), (b, q[1], .0135), (b, q[2], .0135), (a, q[3], .0135)], m)
        y, k = y + g, k + 1
    n += p.listo()
    p, R, mx, my = Pieza('rayas'), random.Random(3), 1.0, .68
    p.caja((0, 0, .006), (2 * mx, 2 * my, .012), h('#eee3d0'), .004)
    for i in range(9):
        y = -my + .075 + i * .1475
        xs = [-mx + .02 + i_ * (2 * mx - .04) / 8 for i_ in range(9)]
        e0, e1 = [[y + s * .036 + R.uniform(-.008, .008) for _ in xs] for s in (-1, 1)]
        for j in range(8):
            p.poli([(xs[j], e0[j], .0135), (xs[j + 1], e0[j + 1], .0135), (xs[j + 1], e1[j + 1], .0135), (xs[j], e1[j], .0135)], c())
    for s in (1, -1):
        for i in range(21):
            yy = -.645 + i * .0645
            p.poli([(s * .995, yy - .014, .008), (s * .995, yy + .014, .008), (s * 1.045, yy + .007, .003), (s * 1.045, yy - .009, .003)][::s], h('#e0d2b9'))
    n += p.listo()
    return n


def plantas_grandes():
    n = 0
    p, R = Pieza('monstera'), random.Random(5)  # maceta clara en soporte de madera
    for i in range(4):
        a = i * math.pi / 2 + math.pi / 4
        x, y = .182 * math.cos(a), .182 * math.sin(a)
        p.caja((x, y, .17), (.026, .026, .34), MAD2, .004, rz=a)
    for g in (math.pi / 4, 3 * math.pi / 4):
        p.caja((0, 0, .105), (.35, .024, .026), MAD2, .003, rz=g)
    p.torno([(.125, .120), (.165, .175), (.172, .385), (.152, .385), (.146, .345)], 10, [h('#ece3d5'), h('#f3ecdf'), h('#f8f3ea'), h('#4a3a2c')])
    for i in range(13):
        t, a = i / 12, i * 2.399 + R.uniform(-.25, .25)
        r, z = .34 - .20 * t, .62 + .72 * t
        K = V((r * math.cos(a), r * math.sin(a), z))
        medio = V((r * .35 * math.cos(a), r * .35 * math.sin(a), .34 + (z - .34) * .62))
        p.barra((.03 * math.cos(a), .03 * math.sin(a), .34), medio, .0075, h('#5a6b42'), 4)
        p.barra(medio, K, .0065, h('#5a6b42'), 4)
        e = R.uniform(.30, .37) * (1 - .18 * t)
        lamina(p, K, a, e, e * .50, .28 + .30 * t, VERDES[i % 3], .55, (.62, 1, .98, .78, .46, 0), .20, True)
    n += p.listo()
    p, R = Pieza('ave-del-paraiso'), random.Random(9)  # alta, en canasto tejido
    for j in range(6):
        r0, r1 = .150 + .034 * math.sin(j / 6 * 2.6), .150 + .034 * math.sin((j + 1) / 6 * 2.6)
        p.torno([(r0, j * .055), (r1, (j + 1) * .055)], 12, h(('#c49a6a', '#a97f52')[j % 2]), giro=(j % 2) * math.pi / 12, tapas=(j == 0, False))
    p.torno([(.160, .330), (.140, .330), (.136, .290)], 12, [h('#c49a6a'), h('#4a3a2c')], tapas=(False, True))
    for i in range(11):
        t, a = i / 10, i * 2.399
        al, ab = .55 + .72 * t, .30 - .17 * t
        B, K = V((.04 * math.cos(a), .04 * math.sin(a), .29)), V((ab * math.cos(a), ab * math.sin(a), .29 + al))
        p.barra(B, B.lerp(K, .55) + ARRIBA * .05, .011, h('#6a7f4a'), 4)
        p.barra(B.lerp(K, .55) + ARRIBA * .05, K, .008, h('#6a7f4a'), 4)
        lamina(p, K, a + R.uniform(-.3, .3), .56 - .08 * (i % 3), .125, 1.0 + .25 * t, VERDES[(i + 1) % 3], .42, (.35, .92, 1, .86, .5, 0), .34)
    n += p.listo()
    p = Pieza('planta-colgante')  # macramé: el origen está en el techo
    p.torno([(.020, -.020), (.026, 0)], 6, NEGRO)
    for i in range(4):
        a = i * math.pi / 2 + .4
        cs, sn = math.cos(a), math.sin(a)
        for u, v in (((0, 0, -.02), (0, 0, -.24)), ((0, 0, -.24), (.122 * cs, .122 * sn, -.56)), ((.122 * cs, .122 * sn, -.56), (.075 * cs, .075 * sn, -.735)), ((.075 * cs, .075 * sn, -.735), (0, 0, -.80))):
            p.barra(u, v, .005, h('#e8dcc4'), 4)
    p.torno([(.012, -.90), (.022, -.80), (.010, -.79)], 5, h('#e8dcc4'))
    p.torno([(.070, -.735), (.112, -.68), (.118, -.555), (.100, -.555), (.096, -.585)], 9, [h('#b9795c'), h('#c7856a'), h('#d0937a'), h('#4a3a2c')])
    for i in range(9):
        a = i * .698 + .2
        guia(p, (.085 * math.cos(a), .085 * math.sin(a), -.555), a, (.62, .40, .78, .50, .68, .36, .84, .46, .58)[i], 40 + i, 9)
    for i in range(10):
        lamina(p, V((0, 0, -.57)), i * 2.399, .15, .048, .55 + .05 * i, VERDES[i % 3], .4, (.35, 1, 0))
    n += p.listo()
    p = Pieza('cactus')
    maceta(p, '#3f5a5c', .82, .28)

    def columna(x, y, z, r, al):
        perfil, k = [(r * .86, z), (r, z + al * .12), (r, z + al * .84), (r * .74, z + al * .96), (r * .20, z + al)], 14
        an = [[V((x + q * (1 if i % 2 else .82) * math.cos(i * 2 * math.pi / k), y + q * (1 if i % 2 else .82) * math.sin(i * 2 * math.pi / k), zz)) for i in range(k)] for q, zz in perfil]
        for a, b in zip(an, an[1:]):
            for i in range(k):
                p.poli([a[i], a[(i + 1) % k], b[(i + 1) % k], b[i]], h('#6b8a63' if i % 2 else '#557350'))
        p.poli(an[-1], h('#7f9d68'))
    columna(0, 0, .24, .078, .98)
    columna(-.045, .060, .24, .060, .62)
    columna(.070, -.045, .24, .052, .40)
    n += p.listo()
    return n


def decoracion():
    n = 0
    p = Pieza('tocadiscos')
    p.caja((0, 0, .055), (.46, .36, .080), MAD2, .010)
    p.caja((0, 0, .098), (.44, .34, .008), h('#2f2a27'), .002)
    for x in (-.19, .19):
        for y in (-.14, .14):
            p.torno([(.018, 0), (.015, .016)], 6, NEGRO, (x, y, 0))
    p.torno([(.150, .102), (.150, .112), (.144, .114)], 16, [h('#8d8781'), h('#1f1b19')], (-.055, 0, 0))
    p.torno([(.050, .1145), (.050, .1155)], 10, h('#c7643c'), (-.055, 0, 0))
    p.torno([(.022, .100), (.020, .135)], 8, h('#c9c2b8'), (.165, .115, 0))
    p.barra((.165, .115, .130), (.150, -.060, .124), .0045, h('#c9c2b8'), 5)
    p.barra((.150, -.060, .124), (.075, -.095, .118), .0045, h('#c9c2b8'), 5)
    for y in (-.135, -.105):
        p.torno([(.011, .102), (.010, .114)], 6, LATON, (.190, y, 0))
    n += p.listo()

    p = Pieza('florero')
    p.torno([(.050, 0), (.082, .050), (.086, .110), (.058, .175), (.026, .215), (.034, .240)], 9, [c(.84), c(.95), c(1.06), c(1.0), c(1.1)])
    for i in range(7):  # espigas secas
        a, ab = i * 2.399, .05 + .035 * (i % 3)
        B, K = V((0, 0, .22)), V((ab * 1.7 * math.cos(a), ab * 1.7 * math.sin(a), .47 + .045 * (i % 4)))
        p.barra(B, K, .0028, h('#b59a6a'), 3)
        q = (K - B).to_track_quat('Z', 'Y').to_matrix()
        p.torno([(.006, 0), (.024, .045), (.019, .110), (.002, .185)], 5, [h('#d8bd8c'), h('#e6d0a4'), h('#f0dfba')], K, R=q)
    n += p.listo()

    p, G = Pieza('vinilos'), M.Rotation(-.17, 3, 'X')  # tres carátulas apoyadas
    for x, y, e, fondo, arte in ((-.115, -.010, 1, '#3f5a5c', 'sol'), (.100, -.040, 1, '#e0b36a', 'arcos')):
        b = V((x, y - .030, .158))
        p.caja(b, (.312, .007, .312), h(fondo), 0, rx=-.17)
        pon = lambda ps, k, col: p.poli([b + G @ V((u, -.0040 - k * .0012, v)) for u, v in ps], h(col))
        if arte == 'sol':
            pon(disco(0, .02, .095), 1, '#e8b06a')
            pon(disco(0, .02, .060), 2, '#c7643c')
            pon([(-.156, -.156), (.156, -.156), (.156, -.090), (-.156, -.060)], 3, '#f0e4cf')
        else:
            for i, col in enumerate(('#8a4a33', '#f0e4cf', '#c7643c', '#f0e4cf')):
                pon(disco(-.02, -.156, .225 - i * .050, 10, 0, math.pi) if i else [(u, v) for u, v in disco(-.02, -.156, .136, 10, 0, math.pi)], 1 + i, col)
    n += p.listo()

    p = Pieza('ceramica')
    p.torno([(.035, 0), (.054, .060), (.050, .150), (.018, .215), (.014, .290), (.021, .300)], 9, [c(.88), c(1.0), c(1.06), c(1.0), c(1.1)], (-.085, .020, 0))
    p.torno([(.032, 0), (.072, .036), (.080, .066), (.070, .066), (.040, .030)], 10, [h('#c2793a'), h('#d99048'), h('#e8ab62'), h('#9a5a2a')], (.060, -.030, 0))
    p.torno([(.026, 0), (.026, .085)], 8, CREMA, (-.005, -.085, 0))
    p.torno([(.004, .085), (.008, .096), (.001, .116)], 5, 'b:#ffc56b:1.00', (-.005, -.085, 0))
    n += p.listo()

    p = Pieza('portarretratos')
    for x, y, g, an, al, col, k in ((-.085, .010, .22, .165, .215, MAD2, 0), (.085, -.035, -.20, .125, .160, LATON, 1)):
        G = M.Rotation(g, 3, 'Z') @ M.Rotation(-.16, 3, 'X')
        b = V((x, y, al / 2 + .002))
        p.caja(b, (an, .012, al), col, .004, rz=g, rx=-.16)
        u, v = an / 2 - .016, al / 2 - .016
        capa = lambda ps, j, m: p.poli([b + G @ V((a, -.0068 - j * .0010, q)) for a, q in ps], h(m))
        capa([(-u, -v), (u, -v), (u, v), (-u, v)], 0, ('#cfdcd6', '#ecd9ba')[k])
        capa([(-u, -v), (u, -v), (u, -v * .15), (u * .2, v * .18), (-u, -v * .30)], 1, ('#7f9d68', '#c98a5b')[k])
        capa(disco(u * .35, v * .50, u * .24, 8), 2, ('#f0e4cf', '#c7643c')[k])
    n += p.listo()

    p = Pieza('suculenta')
    suculenta(p, 0, 0, 0)
    n += p.listo()

    p = Pieza('manta')  # va en la misma posición que el sofá: cae del espaldar al asiento
    perfil = [(.470, .560), (.462, .800), (.425, .950), (.330, .955), (.222, .868), (.130, .480), (.040, .452), (-.290, .452), (-.346, .405), (-.368, .215)]
    N = 8
    F = [[V((-.34 + .62 * i / N + .018 * math.sin(j * 1.3), y - (.006 if i % 2 else 0) * (1 if y < .3 else -1), z + (.007 if i % 2 else 0))) for i in range(N + 1)] for j, (y, z) in enumerate(perfil)]
    for j, (a, b) in enumerate(zip(F, F[1:])):
        for i in range(N):
            borde = i in (0, N - 1)
            m = h('#efe3cd') if borde or (i + j) % 4 == 1 or (i * 2 + j) % 5 == 0 else c((1.0, .92)[i % 2])
            p.poli([a[i], a[i + 1], b[i + 1], b[i]], m)
    for i in range(16):
        x = F[-1][0].x + .62 * (i + .5) / 16
        p.poli([(x - .012, -.368, .216), (x + .012, -.368, .216), (x + .005, -.372, .165), (x - .007, -.372, .165)], h('#efe3cd'))
    n += p.listo()

    p = Pieza('canasta')  # tejida, con cobijas enrolladas
    for j in range(6):
        r0, r1 = .185 + .030 * math.sin(j / 6 * 3), .185 + .030 * math.sin((j + 1) / 6 * 3)
        p.torno([(r0, j * .050), (r1, (j + 1) * .050)], 12, h(('#c49a6a', '#8f6a45')[j % 2]), giro=(j % 2) * math.pi / 12, tapas=(j == 0, False))
    p.torno([(.190, .300), (.172, .300), (.165, .220)], 12, [h('#c49a6a'), h('#5c4030')], tapas=(False, True))
    for x, y, g, col in ((-.055, .02, .25, c()), (.070, -.03, -.20, h('#efe3cd'))):
        G = M.Rotation(g, 3, 'Y') @ M.Rotation(.12, 3, 'X')
        p.torno([(.066, 0), (.072, .03), (.072, .22), (.060, .245), (.030, .235)], 9, col, (x, y, .20), R=G)
    n += p.listo()
    return n


TRIS = {'sofa': asiento('sofa', 2, 2, [(-.56, .10, '#e2b98f'), (.62, -.08, '#c7775a')]), 'sillon': asiento('sillon', .9, 1, []), 'silla': silla(),
        'mesa-centro': mesa_centro(), 'mesa-auxiliar': mesa_auxiliar(), 'escritorio': escritorio(), 'estanteria-0': estanteria(0), 'estanteria-1': estanteria(1),
        'planta-0': planta(0), 'planta-1': planta(1), 'planta-2': planta(2), 'lampara-pie': lampara(), 'alfombra': alfombra(), 'cuadro': cuadro(), 'ventana': ventana(), 'reloj': reloj(), 'objetos': objetos(),
        'aparador': aparador(), 'comoda': comoda(), 'repisa': repisa(), 'puf': puf(), 'perchero': perchero(), 'espejo': espejo(), 'lamparas': lamparas(), 'alfombras': alfombras(),
        'cuadros': cuadros(), 'plantas-grandes': plantas_grandes(), 'decoracion': decoracion()}
# Las piezas propias de cada consultorio viven en otro archivo, que usa las ayudas de este.
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
ayudas = sys.modules['muebles'] = types.ModuleType('muebles')
ayudas.__dict__.update({k: v for k, v in globals().items() if not k.startswith('__')})
import muebles_consultorios  # noqa: E402

TRIS |= muebles_consultorios.construir()
print('TRIS', TRIS)
bpy.ops.export_scene.gltf(filepath=SALIDA, export_format='GLB', export_yup=True, export_normals=False, export_texcoords=False, export_apply=False)
