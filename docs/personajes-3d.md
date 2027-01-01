# Personajes y mobiliario 3D

Los doce pacientes y todo el mobiliario se modelan con código en Blender, con un mismo estilo:
low poly facetado, proporciones realistas y colores lisos, sin texturas. No hay modelos de
terceros.

| Archivo                                   | Qué contiene                                                |
| ----------------------------------------- | ----------------------------------------------------------- |
| `scripts/blender/pacientes.py`            | Ficha de cada paciente: edad, pelo, ropa, complexión        |
| `scripts/blender/personajes.py`           | Generador de cuerpo, cabeza, prendas, peinados y pesos      |
| `scripts/construir-personajes.mjs`        | Une la malla con el esqueleto y los 13 clips → GLB          |
| `scripts/blender/muebles.py`              | Mobiliario y objetos pequeños → un solo GLB                 |
| `scripts/blender/muebles_consultorios.py` | Piezas propias de cada consultorio (las llama `muebles.py`) |
| `public/models/personajes/npc_<id>.glb`   | Un GLB por paciente (unos 350–550 KB)                       |
| `public/models/mobiliario/mobiliario.glb` | Todo el mobiliario (cerca de 1 MB)                          |
| `src/lib/escena/mobiliario.ts`            | Elige la pieza y la pinta con el `color` de cada escena     |
| `src/lib/npc/rostro.ts`                   | Cara animada que reemplaza los rasgos fijos del GLB         |

## Regenerar

Hace falta Blender 5. Desde la raíz del repositorio:

```bash
# Pacientes (todos, o solo algunos: tomas,ernesto)
blender -b --factory-startup -P scripts/blender/personajes.py -- <carpeta> todos
pnpm npc:generar <carpeta>/personajes.json

# Mobiliario (ruta absoluta de salida)
blender -b --factory-startup -P scripts/blender/muebles.py -- <ruta>/public/models/mobiliario/mobiliario.glb
```

`construir-personajes.mjs` toma los huesos y los clips del GLB que ya existe, así que ese archivo
debe estar en su sitio. Conserva los nombres de los huesos y sus rotaciones de reposo; por eso los
13 clips siguen sirviendo aunque cambien las medidas. Solo ajusta la altura de la cadera.

Los materiales se llaman `<id>_<parte>`. El rostro busca `skin`, `hair`, `ink`, `lip`, `brow` y
`blush`; la ropa va en `ropa`, con el color en los vértices.

## Comprobar

```bash
pnpm exec vitest run src/lib/npc src/lib/escena src/schemas
pnpm npc:revisar --completo            # láminas en tmp-capturas/npc (usa Microsoft Edge)
```

`personajes.test.ts` comprueba que los doce comparten esqueleto y clips, que los pesos suman 1 y que
cada caso tiene el suyo; `brazos-paciente.test.ts`, que ningún gesto atraviesa el cuerpo;
`mobiliario.test.ts`, que cada mueble de las escenas existe en el GLB. Las pruebas no garantizan que
no haya roces en todos los fotogramas: conviene mirar la escena en `/dev/escena/e-XX`.

Después de cambiar un paciente, regenerar su retrato (`node scripts/capturar-rostros.mjs`) y la foto
de su consultorio.
