"""Piezas con las que cada consultorio se distingue de los demás. Las usa `muebles.py`, que presta
aquí sus ayudas (`Pieza`, `c`, `h`, `lamina`…); no se ejecuta solo."""
import math
import random

from muebles import (ARRIBA, CREMA, LATON, LIBROS, M, MAD, MAD2, NEGRO, V, VERDES, Pieza, c, disco, h,
                     hoja, lamina, libro, maceta, marco, plano, tiesto, tono)

ACOSTADO = M.Rotation(math.pi / 2, 3, 'X')  # un torno que mira al frente


def tinte(p, ps, k, mat):
    """Como `plano`, pero con un material que toma el color de la escena."""
    p.poli([(a, -.0070 - k * .0012, b) for a, b in ps], mat)


def piso(p, ps, k, mat):
    """Figura de alfombra en la capa k, vista desde arriba."""
    p.poli([(x, y, .0125 + k * .0011) for x, y in ps], mat)


def alfombras():
    n = 0
    p, L = Pieza('ajedrez'), .24  # damero de dos tonos
    p.caja((0, 0, .006), (10 * L + .08, 7 * L + .08, .012), h('#efe4d0'), .004)
    for i in range(10):
        for j in range(7):
            if (i + j) % 2 == 0:
                x, y = (i - 5) * L, (j - 3.5) * L
                piso(p, [(x, y), (x + L, y), (x + L, y + L), (x, y + L)], 1, c((1.0, .93, 1.06)[(i * 3 + j) % 3]))
    n += p.listo()

    p, mx, my = Pieza('persa'), 1.30, .92  # medallón y cenefas
    marco_ = lambda g: [(-mx + g, -my + g), (mx - g, -my + g), (mx - g, my - g), (-mx + g, my - g)]
    rombo = lambda x, y, a, b: [(x - a, y), (x, y - b), (x + a, y), (x, y + b)]
    p.caja((0, 0, .006), (2 * mx, 2 * my, .012), c(.62), .004)
    for k, (g, m) in enumerate(((.05, h('#ecdcbf')), (.085, c(.80)), (.225, h('#ecdcbf')), (.255, c(1.0)))):
        piso(p, marco_(g), 1 + k, m)
    for i in range(13):
        for s in (1, -1):
            x = -1.08 + i * .18
            piso(p, rombo(x, s * (my - .155), .060, .045), 5, h(('#ecdcbf', '#d9a25c')[i % 2]))
    for i in range(7):
        for s in (1, -1):
            piso(p, rombo(s * (mx - .155), -.51 + i * .17, .045, .060), 5, h(('#d9a25c', '#ecdcbf')[i % 2]))
    for k, (a, b, m) in enumerate(((.78, .50, h('#ecdcbf')), (.70, .44, c(.62)), (.48, .30, h('#d9a25c')), (.40, .25, c(1.15)), (.16, .10, h('#ecdcbf')))):
        piso(p, rombo(0, 0, a, b), 5 + k, m)
    for x in (-.80, .80):
        for y in (-.46, .46):
            piso(p, rombo(x, y, .135, .115), 5, c(.62))
            piso(p, rombo(x, y, .070, .060), 6, h('#d9a25c'))
    for s in (1, -1):
        for i in range(24):
            y = -.885 + i * .077
            p.poli([(s * 1.295, y - .013, .008), (s * 1.295, y + .013, .008), (s * 1.350, y + .006, .003), (s * 1.350, y - .008, .003)][::s], h('#e0d2b9'))
    n += p.listo()

    p, mx, my, Lx, Ly = Pieza('rombos'), 1.26, .90, .42, .36  # tejido de lana con retícula de rombos
    p.caja((0, 0, .006), (2 * mx, 2 * my, .012), h('#f0e6d4'), .004)
    for i in range(-3, 4):
        for j in range(-3, 4):
            if (i + j) % 2 or abs(i * Lx) + .01 > mx or abs(j * Ly / 1.25) + .01 > my:
                continue
            x, y = i * Lx * .88, j * Ly * .72
            corte = lambda ps: [(max(-mx + .03, min(mx - .03, u)), max(-my + .03, min(my - .03, v))) for u, v in ps]
            piso(p, corte(rombo(x, y, .355, .250)), 1, c(1.0 if j % 2 == 0 else .84))
            piso(p, corte(rombo(x, y, .310, .215)), 2, h('#f0e6d4'))
            piso(p, rombo(x, y, .120, .084), 3, c(1.12) if j % 2 == 0 else h('#d9a25c'))
            piso(p, rombo(x, y, .060, .042), 4, h('#f0e6d4'))
    for s in (1, -1):
        for i in range(22):
            y = -.861 + i * .082
            p.poli([(s * 1.255, y - .016, .008), (s * 1.255, y + .016, .008), (s * 1.325, y + .006, .003), (s * 1.325, y - .010, .003)][::s], h('#e6dac4'))
    n += p.listo()

    p = Pieza('redonda')  # trenzada en anillos
    R = [1.15, 1.02, .90, .78, .66, .54, .42, .30, .16]
    p.torno([(1.15, 0), (1.155, .012)] + [(r, .0135) for r in R], 28, [c(.85), c(.85)] + [(c(1.0), h('#efe6d6'), c(1.12), h('#e2d5bf'))[i % 4] for i in range(8)] + [c(.9)])
    n += p.listo()

    p, k = Pieza('manchas'), 40  # contorno libre, con formas de río
    contorno = lambda e, dx=0, dy=0, f=0: [(dx + e * 1.32 * math.cos(t) * (1 + .09 * math.sin(3 * t + f) + .05 * math.cos(2 * t)), dy + e * .96 * math.sin(t) * (1 + .11 * math.cos(2 * t + f) + .06 * math.sin(5 * t))) for t in [2 * math.pi * i / k for i in range(k)]]

    def mancha(ps, z, m, cx=0, cy=0):
        for a, b in zip(ps, ps[1:] + ps[:1]):
            p.poli([(cx, cy, z), (*a, z), (*b, z)], m)
    borde = contorno(1)
    mancha(borde, .0125, c(1.0))
    for a, b in zip(borde, borde[1:] + borde[:1]):
        p.poli([(*a, 0), (*b, 0), (*b, .0125), (*a, .0125)], c(.8))
    mancha(contorno(.80, .04, -.02, .6), .0140, h('#efe4d0'), .04, -.02)
    mancha(contorno(.40, -.46, .18, 2.0), .0153, c(.78), -.46, .18)
    mancha(contorno(.33, .52, -.16, 4.1), .0153, c(1.18), .52, -.16)
    mancha(contorno(.15, .50, -.14, 1.0), .0166, h('#efe4d0'), .50, -.14)
    mancha(contorno(.17, -.44, .20, 3.0), .0166, h('#d9a25c'), -.44, .20)
    return n + p.listo()


def cuadros():
    """Láminas que toman el color de la escena: la misma lámina sirve en un cuarto frío o en uno cálido."""
    def base(nom, col, fondo, an=.50, al=.70):
        p = Pieza(nom)
        w, q = marco(p, 0, 0, an, al, col)
        plano(p, [(-w, -q), (w, -q), (w, q), (-w, q)], 0, fondo)
        return p, w, q
    n = 0
    p, w, q = base('cuadro-olas', MAD2, '#f3ecdf')  # escamas de agua
    for f in range(7):
        for k in range(-1, 4):
            cx, cz = -.1525 + k * .1017 + (.0508 if f % 2 else 0), .215 - f * .072
            for j, (r, m) in enumerate(((.0508, c((.72, 1.0, .86, 1.16)[(f + k) % 4])), (.034, h('#f3ecdf')), (.021, c((1.0, .72, 1.16, .86)[(f + k) % 4])))):
                arco = [(max(-w, min(w, x)), z) for x, z in disco(cx, cz - .03, r, 8, 0, math.pi)]
                if arco[0][0] - arco[-1][0] > .004:
                    tinte(p, arco, 1 + f * 3 + j, m)
    n += p.listo()
    p, w, q = base('cuadro-piedras', MAD, '#f1eadc')  # piedras en equilibrio
    tinte(p, disco(.075, .165, .062, 14), 1, h('#e6c79a'))
    for k, (x, z, a, b, f) in enumerate(((0, -.200, .135, .052, .62), (.012, -.112, .105, .042, .88), (-.010, -.040, .082, .034, 1.08), (.008, .016, .054, .024, .74), (-.002, .056, .033, .017, 1.2))):
        tinte(p, [(x + a * math.cos(t), z + b * math.sin(t) * (1 if math.sin(t) > 0 else .82)) for t in [2 * math.pi * i / 14 for i in range(14)]], 2 + k, c(f))
    tinte(p, [(-w, -q), (w, -q), (w, -.246), (-w, -.246)], 1, c(1.25))
    n += p.listo()
    p, w, q = base('cuadro-atomico', NEGRO, '#f1e7d3')  # destellos de los cincuenta
    for k, (cx, cz, r, f) in enumerate(((-.045, .130, .165, 1.0), (.070, -.060, .135, .74), (-.075, -.205, .110, 1.16))):
        for i in range(8):
            a, e = i * math.pi / 4 + .2 * k, r * (1 if i % 2 == 0 else .62)
            d, s = (math.cos(a), math.sin(a)), (-math.sin(a), math.cos(a))
            pt = lambda u, v: (max(-w, min(w, cx + d[0] * u + s[0] * v)), cz + d[1] * u + s[1] * v)
            tinte(p, [pt(0, 0), pt(e * .30, -.011), pt(e, 0), pt(e * .30, .011)], 1 + k, c(f) if i % 2 == 0 else h('#d9a04f'))
        tinte(p, disco(cx, cz, .015, 8), 5, h('#2b2522'))
    n += p.listo()
    p, w, q = base('cuadro-montes', MAD2, '#f3ead9', 1.20, .72)  # apaisado, en neblina
    tinte(p, disco(-.21, .12, .080, 16), 1, h('#e9c48d'))
    for k, (z0, a, f, g, m) in enumerate(((.03, .070, 4.4, 2.4, 1.32), (-.05, .065, 5.6, .3, 1.12), (-.13, .050, 4.6, 3.4, .90), (-.215, .030, 6.0, 1.2, .66))):
        xs = [-w + 2 * w * i / 18 for i in range(19)]
        cima = lambda x: z0 + a * math.sin(x * f + g) + a * .4 * math.sin(x * f * 2.1 + g)
        for u, v in zip(xs, xs[1:]):
            tinte(p, [(u, -q), (v, -q), (v, cima(v)), (u, cima(u))], 2 + k, c(m))
    return n + p.listo()


def plantas():
    n = 0
    p, R = Pieza('ficus-lira'), random.Random(12)  # tronco y hojas grandes de violín
    p.torno([(.150, 0), (.205, .030), (.215, .300), (.190, .300), (.182, .262)], 12, [h('#d9cfc0'), h('#e6ddcf'), h('#efe7da'), h('#4a3a2c')])
    T = [V((0, 0, .26)), V((.020, .010, .62)), V((-.015, .020, .98)), V((.020, -.010, 1.34)), V((0, 0, 1.58))]
    for i, (a, b) in enumerate(zip(T, T[1:])):
        p.barra(a, b, .017 - i * .002, h('#7a6248'), 5)
    for i in range(25):
        t, a = i / 24, i * 2.399 + R.uniform(-.2, .2)
        u = (.30 + .70 * t) * 4
        j = min(3, int(u))
        B = T[j].lerp(T[j + 1], u - j)
        K = B + V((math.cos(a), math.sin(a), .55)) * .055
        p.barra(B, K, .005, h('#7a6248'), 3)
        e = R.uniform(.34, .43) * (1 - .20 * t)
        lamina(p, K, a, e, e * .44, .30 + .75 * t, VERDES[i % 3], .55, (.40, .62, .58, 1, .72, 0), .22)
    n += p.listo()
    p, R = Pieza('palma'), random.Random(8)  # palma de sala: frondas finas que se abren
    p.torno([(.135, 0), (.175, .05), (.185, .290), (.162, .290), (.155, .255)], 10, [c(.88), c(1.0), c(1.08), h('#4a3a2c')])
    for i in range(12):
        t, a = i / 11, i * 2.399
        D, S = V((math.cos(a), math.sin(a), 0)), V((-math.sin(a), math.cos(a), 0))
        al, ab = .75 + .65 * t, .72 - .40 * t
        ner = lambda u: V((0, 0, .26)) + D * (.03 + ab * u ** 1.35) + ARRIBA * al * (1.45 * u - .55 * u * u)
        for u in range(5):
            p.barra(ner(u / 5), ner((u + 1) / 5), .006 - u * .0009, h('#7f9553'), 3)
        for q in range(9):
            u = .36 + .64 * q / 8
            o, w = ner(u), .25 * math.sin(.55 + 2.2 * (u - .36) / .64) + .03
            for s in (1, -1):
                punta = o + S * s * w + D * w * .55 - ARRIBA * w * .30
                ps = [o, o + S * s * w * .45 + D * (w * .25 - .036), punta, o + S * s * w * .45 + D * (w * .25 + .038)]
                p.poli(ps if s < 0 else ps[::-1], h(VERDES[(q + i) % 3] if s > 0 else tono(VERDES[(q + i) % 3], .86)))
    n += p.listo()
    p, R = Pieza('helecho'), random.Random(6)  # helecho sobre butaco
    for i in range(3):
        a = i * 2 * math.pi / 3 + .3
        p.barra((.185 * math.cos(a), .185 * math.sin(a), 0), (.120 * math.cos(a), .120 * math.sin(a), .47), .013, MAD2, 5)
    p.torno([(.185, .465), (.192, .475), (.192, .495), (.180, .500)], 12, MAD2)
    p.torno([(.100, .500), (.140, .530), (.148, .665), (.128, .665), (.122, .640)], 10, [c(.9), c(1.0), c(1.08), h('#4a3a2c')])
    for i in range(20):
        t, a = i / 19, i * 2.399 + R.uniform(-.2, .2)
        lamina(p, V((.03 * math.cos(a), .03 * math.sin(a), .65)), a, .50 - .18 * t, .050, .55 + .70 * t, VERDES[i % 3], .95 - .35 * t, (.30, .85, 1, .90, .70, .40, 0), .12)
    return n + p.listo()


def lamparas():
    n = 0
    p = Pieza('campana')  # cuelga del techo: campana de metal
    p.torno([(.050, -.030), (.055, 0)], 8, c(.9))
    p.barra((0, 0, -.44), (0, 0, -.02), .004, NEGRO, 4)
    p.torno([(.245, -.700), (.240, -.655), (.190, -.560), (.105, -.490), (.042, -.460), (.034, -.420)], 14, [c(.90), c(1.0), c(1.08), c(1.14), c(.95)], tapas=(False, True))
    p.torno([(.232, -.690), (.020, -.655)], 14, 'b:#ffe3b4:0.95', tapas=(False, False))
    n += p.listo()
    p, O = Pieza('sputnik'), V((0, 0, -.52))  # araña atómica de latón
    p.torno([(.050, -.025), (.055, 0)], 8, LATON)
    p.barra((0, 0, -.50), (0, 0, -.02), .008, LATON, 6)
    p.torno([(.020, -.575), (.055, -.545), (.055, -.495), (.020, -.465)], 8, LATON)
    for i in range(12):
        z = 1 - 2 * (i + .5) / 12
        r, a = math.sqrt(1 - z * z), i * 2.399
        d = V((r * math.cos(a), r * math.sin(a), z * .62)).normalized()
        K = O + d * (.33 if i % 2 else .27)
        p.barra(O, K, .006, LATON, 4)
        q = d.to_track_quat('Z', 'Y').to_matrix()
        p.torno([(.014, -.020), (.016, .010)], 6, LATON, K, R=q)
        p.torno([(.014, .008), (.034, .040), (.026, .066), (.006, .078)], 7, 'l:1.00:0.90', K, R=q)
    return n + p.listo()


def biombo():
    """Biombo de tres hojas, en zigzag."""
    p, P = Pieza('biombo'), [(-.80, .11), (-.27, -.11), (.27, .11), (.80, -.11)]
    for (x0, y0), (x1, y1) in zip(P, P[1:]):
        g, an, cx, cy = math.atan2(y1 - y0, x1 - x0), math.hypot(x1 - x0, y1 - y0) - .012, (x0 + x1) / 2, (y0 + y1) / 2
        G = M.Rotation(g, 3, 'Z')
        pon = lambda x, z, t, m, b=.003: p.caja(V((cx, cy, z)) + G @ V((x, 0, 0)), t, m, b, rz=g)
        for s in (1, -1):
            pon(s * (an / 2 - .016), .84, (.032, .030, 1.68), MAD2, .005)
        for z in (.14, 1.16, 1.655):
            pon(0, z, (an - .060, .024, .034), MAD2)
        pon(0, .65, (an - .066, .008, .98), c(1.0), 0)
        for i in range(7):
            pon(-an / 2 + .075 + i * (an - .150) / 6, 1.405, (.013, .014, .46), MAD2, 0)
    return p.listo()


def panel():
    """Revestimiento de listones para la pared. Apoya en el suelo y mira al frente."""
    p, an, al, k = Pieza('panel'), 2.0, 2.36, 30
    p.caja((0, -.022, al / 2), (an, .044, al), c(.52), 0)
    for i in range(k):
        p.caja((-an / 2 + .030 + i * (an - .060) / (k - 1), -.056, al / 2), (.038, .026, al), c((1.0, 1.07, .95, 1.03)[i % 4]), 0)
    return p.listo()


def mecedora():
    p = Pieza('mecedora')
    arco = lambda y: .017 + .95 - math.sqrt(.95 ** 2 - y * y)
    for s in (1, -1):
        x, Y = s * .255, [-.40, -.27, -.13, 0, .13, .27, .40, .50]
        for a, b in zip(Y, Y[1:]):
            p.barra((x, a, arco(a)), (x, b, arco(b)), .016, MAD2, 5)
        p.barra((x, -.235, arco(-.235)), (x, -.245, .600), .017, MAD2, 6)
        p.barra((x, .190, arco(.19)), (x * .96, .205, .415), .017, MAD2, 6)
        p.barra((x * .94, .195, .400), (x * .86, .395, 1.080), .016, MAD2, 6)
        p.caja((x, -.020, .612), (.062, .50, .026), MAD2, .008)
    p.caja((0, -.235, .345), (.48, .024, .040), MAD2, .005)
    p.hexa([(-.250, -.270, .385), (.250, -.270, .385), (.235, .200, .370), (-.235, .200, .370)], [(-.255, -.275, .450), (.255, -.275, .450), (.238, .205, .430), (-.238, .205, .430)], c(1.0), .020, corona=.014)
    p.barra((-.215, .385, 1.050), (.215, .385, 1.050), .019, MAD2, 6)
    for i in range(5):
        p.barra((-.155 + i * .0775, .205, .420), (-.150 + i * .075, .382, 1.040), .009, MAD2, 5)
    p.hexa([(-.190, .175, .500), (.190, .175, .500), (.175, .290, .900), (-.175, .290, .900)], [(-.190, .120, .515), (.190, .120, .515), (.175, .235, .915), (-.175, .235, .915)], c(1.10), .018, corona=.012)
    return p.listo()


def corcho():
    """Tablero de corcho con notas. Centrado en la pared."""
    p, R = Pieza('corcho'), random.Random(17)
    p.caja((0, -.008, 0), (1.16, .016, .76), h('#c79d6b'), 0)
    for dx, dz, t in ((0, .385, (1.20, .030, .030)), (0, -.385, (1.20, .030, .030)), (.585, 0, (.030, .030, .74)), (-.585, 0, (.030, .030, .74))):
        p.caja((dx, -.015, dz), t, c(1.0), .005)
    notas = ((-.44, .20, .15, .20, '#f3ead9'), (-.24, .19, .14, .14, '#e8b06a'), (-.02, .20, .22, .16, '#f3ead9'), (.24, .18, .14, .18, '#9db592'), (.44, .20, .14, .14, '#f0dfba'),
             (-.42, -.13, .20, .26, '#dfe6e2'), (-.16, -.08, .13, .13, '#c7856a'), (.02, -.16, .16, .22, '#f3ead9'), (.24, -.12, .18, .13, '#e6c98f'), (.44, -.14, .15, .20, '#a9bcc4'))
    for k, (x, z, a, b, col) in enumerate(notas):
        g = R.uniform(-.09, .09)
        gira = lambda u, v: (x + u * math.cos(g) - v * math.sin(g), z + u * math.sin(g) + v * math.cos(g))
        y = -.018 - .0006 * (k % 3)
        p.poli([(q[0], y, q[1]) for q in (gira(-a / 2, -b / 2), gira(a / 2, -b / 2), gira(a / 2, b / 2), gira(-a / 2, b / 2))], h(col))
        for i in range(int(b / .045) - 1):  # renglones
            v = b / 2 - .045 - i * .036
            p.poli([(q[0], y - .0008, q[1]) for q in (gira(-a * .36, v - .004), gira(a * (.36 if i % 3 else .15), v - .004), gira(a * (.36 if i % 3 else .15), v + .004), gira(-a * .36, v + .004))], h(tono(col, .62)))
        o = gira(0, b / 2 - .014)
        p.torno([(.008, 0), (.006, .010)], 5, h(('#c7643c', '#3f5a5c', '#d9a04f')[k % 3]), (o[0], y, o[1]), R=ACOSTADO)
    return p.listo()


def esfera(p, cen, r, n, m, mat):
    """Esfera por facetas; `mat(i, j)` da el material de cada una."""
    q = lambda i, j: V(cen) + V((r * math.sin(math.pi * j / m) * math.cos(2 * math.pi * i / n), r * math.sin(math.pi * j / m) * math.sin(2 * math.pi * i / n), -r * math.cos(math.pi * j / m)))
    for i in range(n):
        for j in range(m):
            ps = [q(i, j), q(i + 1, j), q(i + 1, j + 1), q(i, j + 1)]
            p.poli(ps[1:] if j == 0 else ps[:3] if j == m - 1 else ps, mat(i % n, j))


def decoracion():
    n = 0
    p = Pieza('radio')  # radio de mesa de los cincuenta
    p.caja((0, 0, .145), (.44, .17, .25), MAD2, .030)
    p.caja((-.075, -.086, .150), (.235, .010, .185), h('#e6d3ad'), .006)
    for i in range(9):
        p.caja((-.175 + i * .025, -.093, .150), (.008, .006, .170), h('#b08d5c'), 0)
    p.torno([(.058, 0), (.058, .010), (.050, .013)], 14, [LATON, CREMA], (.130, -.084, .175), R=ACOSTADO)
    p.barra((.130, -.099, .175), (.158, -.099, .205), .003, h('#c7643c'), 4)
    for x in (.095, .165):
        p.torno([(.018, 0), (.015, .018)], 8, NEGRO, (x, -.084, .075), R=ACOSTADO)
    for x in (-.17, .17):
        for y in (-.05, .05):
            p.torno([(.010, 0), (.013, .024)], 5, NEGRO, (x, y, 0))
    n += p.listo()

    p = Pieza('globo-terraqueo')
    tierra = lambda i, j: math.sin(i * 1.15 + j * .7) + math.sin(i * .55 - j * 1.35 + 1.2) + (-.9 if j in (0, 8) else 0) > .45
    esfera(p, (0, 0, .245), .125, 16, 9, lambda i, j: h('#f3ead9' if j in (0, 8) else ('#8fa36c', '#c9a25e')[(i + j) % 2] if tierra(i, j) else ('#5f8a94', '#6a96a0')[(i + j) % 2]))
    A = [V((0, .142 * math.sin(t), .245 - .142 * math.cos(t))) for t in [-.25 + 3.6 * i / 9 for i in range(10)]]
    for a, b in zip(A, A[1:]):
        p.barra(a, b, .006, LATON, 5)
    p.torno([(.090, 0), (.088, .014), (.022, .030), (.014, .104)], 12, [MAD2, MAD2, LATON])
    n += p.listo()

    p = Pieza('sol-de-pared')  # rayos de madera y latón, centrado en la pared
    for i in range(24):
        a, e = i * math.pi / 12, (.40, .29, .34)[i % 3]
        p.caja((math.cos(a) * (.09 + e / 2), -.018, math.sin(a) * (.09 + e / 2)), (e, .010, (.020, .013, .013)[i % 3]), (MAD2, LATON, LATON)[i % 3], .002, ry=-a)
    p.torno([(.115, 0), (.115, .030), (.085, .040)], 16, MAD2, (0, 0, 0), R=ACOSTADO)
    p.torno([(.082, .040), (.076, .046), (.030, .054)], 16, [LATON, h('#d2aa68')], (0, 0, 0), R=ACOSTADO)
    n += p.listo()

    p, R = Pieza('jarron-piso'), random.Random(2)  # jarrón alto con cola de zorro
    p.torno([(.085, 0), (.150, .120), (.165, .270), (.120, .430), (.062, .520), (.080, .570)], 11, [c(.86), c(.96), c(1.06), c(1.0), c(1.12)])
    for i in range(8):
        a, ab = i * 2.399, .07 + .05 * (i % 3)
        B, K = V((0, 0, .54)), V((ab * 1.5 * math.cos(a), ab * 1.5 * math.sin(a), 1.02 + .07 * (i % 4)))
        p.barra(B, K, .004, h('#b59a6a'), 3)
        q = (K - B + V((math.cos(a), math.sin(a), 0)) * .08).to_track_quat('Z', 'Y').to_matrix()
        p.torno([(.010, 0), (.046, .090), (.040, .220), (.020, .330), (.002, .390)], 6, [h('#d2b583'), h('#e2cb9c'), h('#eedcb8'), h('#f5e9cd')], K, R=q)
    n += p.listo()

    p = Pieza('juego-de-te')
    p.torno([(.185, 0), (.200, .018), (.188, .018), (.180, .008)], 16, MAD2)
    p.torno([(.050, .010), (.078, .050), (.074, .100), (.040, .130)], 10, [c(.9), c(1.0), c(1.08)], (-.050, .030, 0))
    p.torno([(.042, .130), (.034, .144), (.010, .150), (.012, .166), (.004, .172)], 8, c(1.12), (-.050, .030, 0))
    for a, b in (((.020, .030, .060), (.062, .030, .108)), ((-.122, .030, .100), (-.152, .030, .082)), ((-.152, .030, .082), (-.118, .030, .046))):
        p.barra(a, b, .009, c(1.0), 5)
    for x, y in ((.085, -.065), (-.030, -.105)):
        p.torno([(.022, .010), (.036, .052), (.030, .052), (.026, .040)], 9, [c(1.05), c(1.1), h('#a8683a')], (x, y, 0))
    n += p.listo()

    p = Pieza('cesta-de-lana')
    for j in range(5):
        r0, r1 = .165 + .030 * math.sin(j / 5 * 3), .165 + .030 * math.sin((j + 1) / 5 * 3)
        p.torno([(r0, j * .044), (r1, (j + 1) * .044)], 12, h(('#c49a6a', '#a97f52')[j % 2]), giro=(j % 2) * math.pi / 12, tapas=(j == 0, False))
    p.torno([(.166, .220), (.150, .220), (.145, .160)], 12, [h('#c49a6a'), h('#5c4030')], tapas=(False, True))
    for x, y, z, r, col in ((-.065, .030, .225, .080, None), (.072, .045, .220, .072, '#e0b36a'), (.005, -.070, .215, .074, '#efe3cd')):
        esfera(p, (x, y, z), r, 9, 6, lambda i, j: (h(tono(col, (1, .92)[(i + j) % 2])) if col else c((1, .90)[(i + j) % 2])))
    n += p.listo()

    p = Pieza('cojines-piso')  # dos cojines grandes, uno sobre otro
    for z, g, m0, m1 in ((0, .10, c(.92), c(1.05)), (.150, -.16, h('#e2cba6'), h('#efdcbc'))):
        G = M.Rotation(g, 3, 'Z')
        q = lambda e, zz: [G @ V((x * .30 * e, y * .30 * e, z + zz)) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        p.hexa(q(.90, .003), q(1.0, .080), m0, .030)
        p.hexa(q(1.0, .078), q(.84, .150), m1, .030, corona=.016)
    n += p.listo()

    p = Pieza('guitarra')  # recostada en su soporte
    t = .20
    F = lambda x, z, d=0: V((x, .155 - z * math.sin(-t) - .14 - d * math.cos(t), .06 + z * math.cos(t) - d * math.sin(-t) * -1))
    an = ((0, .060), (.03, .130), (.09, .172), (.16, .165), (.23, .122), (.29, .112), (.36, .132), (.42, .120), (.455, .050))
    for (z0, a0), (z1, a1) in zip(an, an[1:]):
        p.poli([F(-a0, z0, .09), F(a0, z0, .09), F(a1, z1, .09), F(-a1, z1, .09)], h('#d79a55'))
        p.poli([F(a0, z0), F(-a0, z0), F(-a1, z1), F(a1, z1)], MAD)
        for s in (1, -1):
            lado = [F(s * a0, z0, .09), F(s * a0, z0), F(s * a1, z1), F(s * a1, z1, .09)]
            p.poli(lado if s > 0 else lado[::-1], MAD)
    p.poli([F(-.060, 0), F(.060, 0), F(.060, 0, .09), F(-.060, 0, .09)], MAD)
    p.poli([F(.045 * math.cos(a), .285 + .045 * math.sin(a), .0915) for a in [2 * math.pi * i / 12 for i in range(12)]], h('#3a2a20'))
    p.poli([F(-.055, .110, .094), F(.055, .110, .094), F(.055, .130, .094), F(-.055, .130, .094)], h('#3a2a20'))
    for x0, x1, z0, z1, d, m in ((.024, .021, .330, .820, .102, h('#4a3323')), (.034, .040, .820, .950, .098, MAD2)):
        p.hexa([F(-x0, z0, d - .022), F(x0, z0, d - .022), F(x0, z0, d), F(-x0, z0, d)], [F(-x1, z1, d - .022), F(x1, z1, d - .022), F(x1, z1, d), F(-x1, z1, d)], m, .003)
    for s in (1, -1):
        p.barra((s * .115, -.150, .008), (s * .055, .040, .165), .008, NEGRO, 5)
        p.barra((s * .055, .040, .165), (0, .150, .330), .008, NEGRO, 5)
    p.barra((0, .150, .330), (0, .260, .008), .008, NEGRO, 5)
    n += p.listo()

    p, L, z = Pieza('mesa-ajedrez'), .058, .600  # mesa con la partida a medias
    p.caja((0, 0, z - .020), (.62, .62, .040), c(1.0), .008)
    p.caja((0, 0, z - .075), (.50, .50, .070), c(.86), .005)
    for x in (-.22, .22):
        for y in (-.22, .22):
            p.pata(x, y, z - .040, .035, .014, .026)
    p.caja((0, 0, z + .002), (8 * L + .030, 8 * L + .030, .004), MAD, 0)
    for i in range(8):
        for j in range(8):
            x, y = (i - 4) * L, (j - 4) * L
            p.poli([(x, y, z + .005), (x + L, y, z + .005), (x + L, y + L, z + .005), (x, y + L, z + .005)], h('#8a5f3f' if (i + j) % 2 else '#ecd9b4'))
    fichas = [(i, 0 if i % 3 else 2, 0) for i in range(0, 8, 1) if i != 5] + [(i, 7 if i % 2 else 5, 1) for i in range(8) if i != 2] + [(3, 3, 0), (4, 4, 1)]
    for i, j, lado in fichas:
        al = .034 + .010 * ((i * 5 + j) % 3)
        al *= 1.3
        p.torno([(.019, z + .005), (.011, z + .016), (.009, z + .008 + al * .8), (.014, z + .012 + al), (.005, z + .026 + al)], 6, h(('#f0e0bf', '#4a3026')[lado]), ((i - 3.5) * L, (j - 3.5) * L, 0))
    n += p.listo()

    p, R, z = Pieza('libros-piso'), random.Random(31), 0  # pila alta, con una planta encima
    for i in range(11):
        t = (R.uniform(.20, .27), R.uniform(.15, .19), R.uniform(.026, .044))
        libro(p, R.uniform(-.012, .012), R.uniform(-.012, .012), z, t, LIBROS[(i * 3) % 8], R.uniform(-.16, .16))
        z += t[2]
    tiesto(p, 0, 0, z, .060, .080, '#efe6d6')
    for i in range(12):
        a = i * 2.399
        hoja(p, V((0, 0, z + .070)), a, .15 - .004 * i, .030, .45 + .07 * i, VERDES[i % 3], .25)
    return n + p.listo()


def murales():
    """Pintura sobre la pared, por encima del friso. Va en la pared, con el origen en el suelo."""
    n, z0 = 0, .972
    pinta = lambda p, ps, k, mat: p.poli([(x, -k * .0016, z) for x, z in ps], mat)
    p, an = Pieza('mural-lomas'), 2.97  # cordillera en neblina, de esquina a esquina
    pinta(p, disco(-1.12, 1.98, .30, 24), 1, h('#f2d7a2'))
    pinta(p, disco(-1.12, 1.98, .22, 24), 2, h('#f7e5bf'))
    for k, (zc, a, f, g, m) in enumerate(((1.80, .17, 1.35, 2.6, 1.34), (1.55, .15, 1.75, .5, 1.17), (1.32, .11, 1.50, 3.9, 1.0), (1.12, .07, 2.10, 1.4, .82))):
        xs = [-an + 2 * an * i / 36 for i in range(37)]
        cima = lambda x: zc + a * math.sin(x * f + g) + a * .35 * math.sin(x * f * 2.3 + g * 2)
        for u, v in zip(xs, xs[1:]):
            pinta(p, [(u, z0), (v, z0), (v, cima(v)), (u, cima(u))], 3 + k, c(m))
    n += p.listo()
    p = Pieza('mural-arcos')  # arcoíris de los setenta
    anillo = lambda cx, r0, r1, k, mat: [pinta(p, [(cx + r1 * math.cos(a), z0 + r1 * math.sin(a)), (cx + r0 * math.cos(a), z0 + r0 * math.sin(a)), (cx + r0 * math.cos(b), z0 + r0 * math.sin(b)), (cx + r1 * math.cos(b), z0 + r1 * math.sin(b))], k, mat) for a, b in [(math.pi * i / 22, math.pi * (i + 1) / 22) for i in range(22)]]
    R = (1.28, 1.08, .90, .73, .57, .42)
    for (r1, r0), mat in zip(zip(R, R[1:]), (c(1.0), h('#f6ead2'), h('#e6ac4a'), h('#4f9490'), h('#f6ead2'))):
        anillo(0, r0, r1, 1, mat)
    pinta(p, disco(0, z0, .42, 14, 0, math.pi), 1, c(1.0))
    return n + p.listo()


def banderines():
    """Guirnalda de banderines de 5,6 m. Centrada, con el origen en la línea de donde cuelga."""
    p, cols = Pieza('banderines'), ('#d9814f', '#f3e6cc', '#4f9490', '#e6ac4a', '#8fae7f')
    for s in (-1.4, 1.4):
        y = lambda x: -.24 * (1 - ((x - s) / 1.4) ** 2)
        xs = [s - 1.4 + 2.8 * i / 13 for i in range(14)]
        for i, (a, b) in enumerate(zip(xs, xs[1:])):
            A, Z = V((a, -.020, y(a))), V((b, -.020, y(b)))
            p.barra(A, Z, .0045, h('#efe3cd'), 4)
            u, v = A.lerp(Z, .10), A.lerp(Z, .90)
            p.poli([u, (u + v) / 2 - ARRIBA * .205, v], h(cols[i % 5]))
    return p.listo()


def casilleros():
    """Casilleros de colegio: tres puertas de colores."""
    p = Pieza('casilleros')
    p.caja((0, 0, .80), (.96, .40, 1.44), h('#e9dcc4'), .010)
    for i, m in enumerate((c(1.0), h('#e6ac4a'), c(1.0))):
        for k, (z, al) in enumerate(((1.165, .66), (.455, .70))):
            x, mat = -.312 + i * .312, m if k == 0 else (h('#e6ac4a'), c(1.0), h('#d9814f'))[i]
            p.caja((x, -.205, z), (.290, .020, al), mat, .006)
            for j in range(4):
                p.caja((x, -.217, z + al / 2 - .070 - j * .030), (.150, .006, .010), h('#3d3530'), 0)
            p.caja((x + .105, -.224, z - .02), (.018, .022, .090), LATON, .004)
    for x in (-.42, .42):
        for y in (-.14, .14):
            p.pata(x, y, .085, .010, .016, .022, MAD)
    return p.listo()


def estante_cubos():
    """Estante bajo de ocho cubos con cajas, libros y una planta."""
    p, R, an, L = Pieza('estante-cubos'), random.Random(14), 1.56, .36
    for i in range(3):
        p.caja((0, 0, .09 + i * (L + .012)), (an, .38, .024), c(1.05), .004)
    for i in range(5):
        p.caja((-.768 + i * .384, 0, .462), (.024, .372, .744), c(.95), .003)
    p.caja((0, .182, .462), (an - .02, .010, .740), c(.62), 0)
    for x in (-.68, .68):
        for y in (-.13, .13):
            p.pata(x, y, .085, .012, .014, .022, MAD)
    for f, fila in enumerate((('caja', 'libros', 'caja', 'libros'), ('libros', 'caja', 'globo', 'caja'))):
        for i, que in enumerate(fila):
            x, z = -.576 + i * .384, .102 + f * (L + .012)
            if que == 'caja':
                col = ('#d9814f', '#4f9490', '#e6ac4a', '#8fae7f')[(i + f * 2) % 4]
                p.caja((x, -.020, z + .150), (.330, .320, .296), h(col), .012)
                p.caja((x, -.184, z + .210), (.100, .008, .030), h('#f6ead2'), .002)
            elif que == 'libros':
                u = x - .165
                while u < x + .125:
                    g, hh = R.uniform(.022, .040), R.uniform(.215, .300)
                    p.caja((u + g / 2, -.020, z + hh / 2), (g, .215, hh), h(R.choice(LIBROS + ['#4f9490', '#e6ac4a'])), .003)
                    u += g + .003
            else:  # pelota de colores
                esfera(p, (x, -.040, z + .118), .115, 12, 7, lambda i_, j: h(('#d9814f', '#f6ead2', '#4f9490', '#e6ac4a')[i_ // 3 % 4]))
    return p.listo()


def puf_pera():
    """Puf blando con espaldar, hundido donde uno se sienta."""
    p, n = Pieza('puf-pera'), 16
    A = ((.30, 0, 0), (.43, .05, 0), (.475, .16, 0), (.46, .29, .02), (.40, .41, .08), (.335, .52, .14), (.285, .62, .175), (.215, .70, .19), (.115, .745, .195))
    an = [[V((r * math.cos(t) * (1.02 if i % 2 else .97), r * .96 * math.sin(t) * (1.02 if i % 2 else .97) + dy, z - ((.05, .11, .09)[k - 3] * max(0, -math.sin(t)) if 3 <= k <= 5 else 0))) for i, t in enumerate([2 * math.pi * i / n for i in range(n)])] for k, (r, z, dy) in enumerate(A)]
    for k, (a, b) in enumerate(zip(an, an[1:])):
        for i in range(n):
            p.poli([a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]], c((.82, .93, 1.0, 1.08, 1.12, 1.06, 1.0, .94)[k] * (1 if i // 2 % 2 else .95)))
    p.poli(an[-1], c(.8))
    p.poli(an[0][::-1], c(.7))
    return p.listo()


def mochila():
    p = Pieza('mochila')
    p.hexa([(-.155, -.085, .004), (.155, -.085, .004), (.155, .085, .004), (-.155, .085, .004)], [(-.150, -.070, .300), (.150, -.070, .300), (.150, .085, .300), (-.150, .085, .300)], c(1.0), .030)
    p.hexa([(-.150, -.070, .290), (.150, -.070, .290), (.150, .085, .290), (-.150, .085, .290)], [(-.100, -.030, .420), (.100, -.030, .420), (.100, .075, .420), (-.100, .075, .420)], c(1.08), .030)
    p.caja((0, -.100, .120), (.230, .060, .170), c(.82), .020)
    p.caja((0, -.133, .165), (.150, .006, .012), h('#e6ac4a'), 0)
    for a, b in zip([(-.03, .03, .42), (-.03, .03, .465), (.03, .03, .465)], [(-.03, .03, .465), (.03, .03, .465), (.03, .03, .42)]):
        p.barra(a, b, .008, c(.7), 5)
    for s in (1, -1):
        p.barra((s * .085, .085, .36), (s * .100, .135, .22), .014, c(.7), 5)
        p.barra((s * .100, .135, .22), (s * .115, .090, .05), .014, c(.7), 5)
    return p.listo()


def pizarra():
    """Pizarra verde con dibujos de tiza. Centrada en la pared."""
    p, tiza = Pieza('pizarra'), ('#f3ecdc', '#f0cd82', '#eba98a', '#a9d0c4')
    p.caja((0, -.010, 0), (1.44, .020, .84), h('#3f5f55'), 0)
    for dx, dz, t in ((0, .430, (1.50, .034, .034)), (0, -.430, (1.50, .034, .034)), (.735, 0, (.034, .034, .83)), (-.735, 0, (.034, .034, .83))):
        p.caja((dx, -.017, dz), t, c(1.0), .005)
    p.caja((0, -.050, -.435), (1.10, .070, .016), c(1.06), .004)
    for i, x in enumerate((-.30, -.20, .22)):
        p.caja((x, -.055, -.421), (.065, .012, .012), h(tiza[i]), 0)

    def trazo(ps, col, g=.008):
        for (a, b), (d, e) in zip(ps, ps[1:]):
            L = math.hypot(d - a, e - b) or 1
            u, v = -(e - b) / L * g / 2, (d - a) / L * g / 2
            p.poli([(a - u, -.0215, b - v), (d - u, -.0215, e - v), (d + u, -.0215, e + v), (a + u, -.0215, b + v)], h(col))
    trazo(disco(-.47, .17, .085, 14) + [(-.385, .17)], tiza[1])
    for i in range(8):
        a = i * math.pi / 4
        trazo([(-.47 + .110 * math.cos(a), .17 + .110 * math.sin(a)), (-.47 + .155 * math.cos(a), .17 + .155 * math.sin(a))], tiza[1])
    trazo([(-.66, -.25), (-.50, -.03), (-.40, -.16), (-.26, .04), (-.06, -.25)], tiza[3])
    trazo([(.14 + .05 * i, .20 + .045 * math.sin(i * 1.25)) for i in range(11)], tiza[2])
    for k, an in enumerate((.50, .42, .47, .26)):
        trazo([(.14, .075 - k * .072), (.14 + an, .075 - k * .072)], tiza[0], .007)
    corazon = [(.055 * 1.0 * math.sin(t) ** 3 + .55, -.27 + .0042 * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t))) for t in [2 * math.pi * i / 16 for i in range(17)]]
    trazo(corazon, tiza[2])
    return p.listo()


def construir():
    return {'alfombras-2': alfombras(), 'cuadros-2': cuadros(), 'plantas-2': plantas(), 'lamparas-2': lamparas(), 'biombo': biombo(),
            'panel': panel(), 'mecedora': mecedora(), 'corcho': corcho(), 'decoracion-2': decoracion(), 'murales': murales(), 'banderines': banderines(),
            'casilleros': casilleros(), 'estante-cubos': estante_cubos(), 'puf-pera': puf_pera(), 'mochila': mochila(), 'pizarra': pizarra()}
