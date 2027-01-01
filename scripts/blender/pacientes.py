"""Ficha visual de cada paciente (edad, ropa, pelo y complexión), según su caso."""

PACIENTES = {
    # E-01 · Marta Lucía, 58, docente jubilada en duelo
    'rosa': dict(edad=58, pelo='bob', gafas='montura', cara=dict(mandibula=1.05, pomulo=1.03, nariz=1.05), cabeza=1.17,
                 cuerpo=dict(escala=.965, hombros=1.02, cintura=1.16, cadera=1.10, barriga=1.10, pecho=1.08), pierna=1.14,
                 camiseta=True, prendas=[dict(color='saco', remate='puno', abierta=True, largo=.80)], detalles=dict(collar='collar'),
                 colores=dict(skin='#cf9a78', blush='#c9826a', lip='#b0685a', arruga='#b98362', hair='#a39c97', brow='#7d736d', camiseta='#efe3d2', saco='#5f6f8c',
                              puno='#4d5b75', collar='#c9a45f', montura='#5b3b32', pantalon='#6d5a52', cintura='#5c4b44', zapato='#4f3d37', suela='#35292a', puntera='#4f3d37', media='#8a7468')),
    # E-02 · Andrés Felipe, 34, contador
    'tomas': dict(edad=34, pelo='corto', gafas='montura', barba=.0045, ceja=1.25, cabeza=1.21, cuello=1.16, cara=dict(mandibula=1.13, pomulo=1.02, nariz=1.15, nariz_ancho=1.1, menton=1.03),
                  cuerpo=dict(escala=1.055, hombros=1.17, cintura=1.15, cadera=1.02, pecho=.90, brazo=1.10, mano=1.08, barriga=1.04), pierna=1.06,
                  prendas=[dict(color='camisa', remate='camisa2', largo=.84)], detalles=dict(cuello='camisa2', botones=(5, '#f4efe6'), bolsillo='camisa2'),
                  colores=dict(skin='#d6a07c', blush='#cf8b6c', lip='#b4705c', hair='#33251f', camisa='#a9c0d3', camisa2='#94aec4', montura='#2f2a2c', pantalon='#3f4552',
                               cintura='#2f2a2a', zapato='#4a342a', suela='#2e2422', puntera='#4a342a', media='#3a3f4a')),
    # E-03 · Laura Sofía, 26, diseñadora gráfica (piloto aprobado)
    'lucia': dict(edad=26, pelo='mono', camiseta=True, prendas=[dict(color='saco', remate='puno', abierta=True, largo=.735)],
                  colores=dict(skin='#d79c78', blush='#d08767', lip='#bb735b', hair='#4a2c22', camiseta='#efe6d6', saco='#75617f', puno='#614f6b', pantalon='#3c5266', cintura='#33475a',
                               doblez='#8299a8', zapato='#e9e2d3', suela='#8f5c4a', puntera='#d3c8b4', media='#b08c52')),
    # E-04 · Julián David, 24, estudiante en crisis de pánico
    'julian': dict(edad=24, pelo='ondas', ceja=1.15, cabeza=1.20, cuello=1.10, cara=dict(mandibula=1.06, nariz=1.08, largo=1.02),
                   cuerpo=dict(escala=1.065, hombros=1.12, cintura=1.06, cadera=.97, pecho=.88, brazo=1.04, mano=1.06), camiseta=True,
                   prendas=[dict(color='chaqueta', remate='chaqueta2', abierta=True, largo=.86)],
                   colores=dict(skin='#bd8561', blush='#b57253', lip='#9f5d4b', hair='#2c211d', camiseta='#e9e4da', chaqueta='#416b96', chaqueta2='#335679', pantalon='#3a3f49',
                                cintura='#2c3038', doblez='#565d6a', zapato='#e2e0d7', suela='#b9b3a5', puntera='#cfcabd', media='#e9e4da')),
    # E-05 · Carolina, 35, administradora
    'marina': dict(edad=35, pelo='media', cara=dict(mandibula=1.0, pomulo=1.03), cuerpo=dict(escala=1.0, hombros=1.04, cintura=1.04, cadera=1.05, pecho=1.05), pierna=1.02, camiseta=True,
                   prendas=[dict(color='blazer', remate='blazer2', abierta=True, largo=.80)], detalles=dict(collar='collar'),
                   colores=dict(skin='#dba583', blush='#d68d70', lip='#b5594f', hair='#6a3f2a', camiseta='#f2e9dd', blazer='#b4624a', blazer2='#964e3a', collar='#d3ad62', pantalon='#37454f',
                                cintura='#2c3840', zapato='#3a2c2a', suela='#2a2020', puntera='#3a2c2a', media='#dba583')),
    # E-06 · Santiago, 20, estudiante de ingeniería con beca
    'leo': dict(edad=20, pelo='despeinado', ceja=1.1, cabeza=1.20, cuello=1.06, cara=dict(mandibula=1.03, nariz=.98), cuerpo=dict(escala=1.045, hombros=1.10, cintura=1.08, cadera=.98, pecho=.90, brazo=1.04),
                prendas=[dict(color='buzo', remate='buzo2', largo=.83, ancho_manga=1.06)], detalles=dict(capucha='buzo2', canguro='buzo2', cordones='#efe7d6'),
                colores=dict(skin='#cf9873', blush='#c98364', lip='#ad6a56', hair='#3b2a20', buzo='#6b8a6c', buzo2='#577358', pantalon='#45566b', cintura='#3a495b', doblez='#7f92a6',
                             zapato='#c0714f', suela='#e9e2d3', puntera='#e9e2d3', media='#efe7d6')),
    # E-07 · Hernán, 46, consumo de alcohol
    'hernan': dict(edad=46, pelo='entradas', bigote=True, ceja=1.35, cabeza=1.22, cuello=1.26, cara=dict(mandibula=1.17, pomulo=1.07, nariz=1.25, nariz_ancho=1.25),
                   cuerpo=dict(escala=1.045, hombros=1.19, cintura=1.27, cadera=1.08, barriga=1.25, pecho=.96, brazo=1.15, mano=1.12), pierna=1.10,
                   prendas=[dict(color='polo', remate='polo2', largo=.83, mangas='corta')], detalles=dict(cuello='polo2', botones=(2, '#e9dccb'), tapeta='polo'),
                   colores=dict(skin='#b67f5b', blush='#b26549', lip='#99584a', hair='#4b413b', brow='#3a302a', polo='#80404d', polo2='#69323e', pantalon='#a8947a', cintura='#4a362c',
                                zapato='#4b372d', suela='#2f2522', puntera='#4b372d', media='#6c5d4d')),
    # E-08 · Yolanda, 34, desplazada por el conflicto armado
    'yolanda': dict(edad=34, pelo='trenza', cara=dict(mandibula=1.04, pomulo=1.05, nariz=1.05, nariz_ancho=1.25), cuerpo=dict(escala=.975, hombros=1.03, cintura=1.08, cadera=1.06, pecho=1.05), pierna=1.05,
                    prendas=[dict(color='blusa', remate='blusa2', largo=.82)], detalles=dict(cuello='blusa2', botones=(5, '#d9c79a')),
                    colores=dict(skin='#a06c4b', blush='#a15f46', lip='#8d5045', hair='#231d1c', liga='#c26a4c', blusa='#7d8759', blusa2='#687149', pantalon='#3f4643', cintura='#343a38',
                                 zapato='#6a5444', suela='#3a2f29', puntera='#6a5444', media='#a06c4b')),
    # E-09 · Sara, 15, estudiante de décimo
    'sara': dict(edad=15, pelo='coleta', cabeza=1.17, cara=dict(mandibula=.97, pomulo=1.03, nariz=.85, largo=.95), cuerpo=dict(escala=.935, hombros=.97, cintura=1.04, cadera=.95, pecho=.90), pierna=.97,
                 prendas=[dict(color='buzo', remate='buzo2', largo=.80, ancho_manga=1.12)], detalles=dict(capucha='buzo2', canguro='buzo2', cordones='#f3ecf5'),
                 colores=dict(skin='#dcab8a', blush='#dc957c', lip='#bd7565', hair='#5a3a2a', liga='#e0b25c', buzo='#a08bb8', buzo2='#85719d', pantalon='#4d6684', cintura='#41586f', doblez='#8ea3bb',
                              zapato='#f0eade', suela='#c98a8a', puntera='#dcd3c4', media='#f0eade')),
    # E-10 · Daniela, 20, bailarina
    'daniela': dict(edad=20, pelo='rizos', cara=dict(mandibula=.95, pomulo=1.0, nariz=.95, nariz_ancho=1.15), cuerpo=dict(escala=1.0, hombros=.95, cintura=.93, cadera=.93, pecho=.90, brazo=.90), pierna=.90, cuello=.95,
                    camiseta=True, prendas=[dict(color='chaqueta', remate='chaqueta2', abierta=True, largo=.90)],
                    colores=dict(skin='#96623f', blush='#9c593f', lip='#87483f', hair='#2b1d19', camiseta='#2f3440', chaqueta='#cf7f68', chaqueta2='#b56853', pantalon='#4a4453', cintura='#3d3845',
                                 zapato='#ecd9cf', suela='#c9a897', puntera='#ecd9cf', media='#ecd9cf')),
    # E-11 · Paola, 29, cajera de supermercado
    'paola': dict(edad=29, pelo='larga', cara=dict(mandibula=1.01, pomulo=1.0), cuerpo=dict(escala=.985, hombros=1.0, cintura=1.05, cadera=1.05, pecho=1.05), pierna=1.03,
                  prendas=[dict(color='blusa', remate='blusa2', largo=.83)], detalles=dict(collar='collar', bolsillo='blusa2'),
                  colores=dict(skin='#cb926d', blush='#c67c60', lip='#a95c50', hair='#4f3123', blusa='#3d7a83', blusa2='#30636b', collar='#d9c79a', pantalon='#5a5560', cintura='#4a4650',
                               zapato='#8a6a5a', suela='#4a3a34', puntera='#8a6a5a', media='#cb926d')),
    # E-12 · Gilberto, 74, profesor jubilado
    'ernesto': dict(edad=74, pelo='calvo', gafas='montura', barba=.011, ceja=1.45, cabeza=1.20, cuello=1.02, cara=dict(mandibula=1.06, pomulo=1.0, nariz=1.3, nariz_ancho=1.2),
                    cuerpo=dict(escala=.995, hombros=1.07, cintura=1.17, cadera=1.02, barriga=1.12, pecho=.92, mano=1.04), pierna=1.06,
                    prendas=[dict(color='camisa', remate='camisa2', largo=.87), dict(color='chaleco', remate='chaleco2', largo=.85, mangas='no', escote='v', inflar=.012)],
                    detalles=dict(cuello='camisa2'),
                    colores=dict(skin='#d8a98a', blush='#d08d74', lip='#b47765', arruga='#c08d6e', hair='#e6e1da', brow='#cfc8bf', camisa='#efe7d8', camisa2='#ddd2be', chaleco='#7c5a45', chaleco2='#674937',
                                 montura='#6e5a3c', pantalon='#5d6168', cintura='#3e332d', zapato='#4c392f', suela='#2f2522', puntera='#4c392f', media='#7c7f86')),
}
