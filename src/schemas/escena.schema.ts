import { z } from 'zod';

import { IDS_MODELO_NPC } from '@/lib/npc/catalogo';

/**
 * HU-09 · T01 — Estructura del archivo JSON que describe la escena 3D de un escenario
 * (public/scenes/e-XX.json). La documentación de cada campo está en public/scenes/README.md.
 *
 * Convenciones: unidades en metros, eje Y hacia arriba, suelo en y = 0, sala centrada en el
 * origen. El estudiante entra por +Z y el paciente se ubica hacia -Z. Rotaciones en grados.
 */

const vector3 = z.tuple([z.number(), z.number(), z.number()]);
const colorHex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Usa un color hexadecimal como #d97757.');
const grados = z.number().min(-360).max(360);
const escala = z.number().positive().max(100);

/** Ruta de un GLB relativa a la raíz de modelos (public/models o el bucket `modelos-3d`). */
export const rutaModeloSchema = z
  .string()
  .regex(
    /^(?!.*\.\.)[a-z0-9][a-z0-9/_-]*\.glb$/,
    'Ruta de modelo inválida: usa minúsculas, guiones y la extensión .glb (p. ej. props/sofa.glb).'
  );

export const TIPOS_MUEBLE = [
  'sofa',
  'sillon',
  'silla',
  'mesa-centro',
  'mesa-auxiliar',
  'escritorio',
  'estanteria',
  'planta',
  'lampara-pie',
  'alfombra',
  'cuadro',
  'ventana',
  'reloj',
  'aparador',
  'comoda',
  'repisa',
  'puf',
  'espejo',
  'perchero',
  'mecedora',
  'biombo',
  /** Listones que revisten la pared, del suelo a 2,36 m. */
  'panel',
  'corcho',
  /** Cuelga del techo: su altura es la de la sala. */
  'lampara-colgante',
  /** Objeto pequeño (taza, libros, lámpara de escritorio…), según su `variante` o `modelo`. */
  'decoracion',
] as const;

/** Piezas que se piden por su nombre en el JSON, según el tipo de mueble. */
export const VARIANTES_POR_TIPO = {
  planta: [
    'hojas-anchas',
    'lengua-de-suegra',
    'arbolito',
    'monstera',
    'ave-del-paraiso',
    'cactus',
    'planta-colgante',
    'ficus-lira',
    'palma',
    'helecho',
  ],
  'lampara-pie': ['lampara-tripode', 'lampara-arco'],
  'lampara-colgante': ['campana', 'sputnik'],
  alfombra: ['ondas', 'rayas', 'ajedrez', 'persa', 'redonda', 'manchas', 'rombos'],
  cuadro: [
    'cuadro-sol',
    'cuadro-arcos',
    'cuadro-hojas',
    'cuadro-formas',
    'cuadro-rama',
    'cuadro-paisaje',
    'cuadro-jarrones',
    'cuadro-luna',
    'cuadro-olas',
    'cuadro-piedras',
    'cuadro-atomico',
    'cuadro-montes',
  ],
  decoracion: [
    'libros',
    'taza',
    'revista',
    'lampara-escritorio',
    'lampara-hongo',
    'tocadiscos',
    'vinilos',
    'florero',
    'ceramica',
    'portarretratos',
    'suculenta',
    'manta',
    'canasta',
    'radio',
    'globo-terraqueo',
    'sol-de-pared',
    'jarron-piso',
    'juego-de-te',
    'cesta-de-lana',
    'cojines-piso',
    'guitarra',
    'mesa-ajedrez',
    'libros-piso',
    'mural-lomas',
    'mural-arcos',
    'banderines',
    'casilleros',
    'estante-cubos',
    'puf-pera',
    'mochila',
    'pizarra',
  ],
} as const satisfies Partial<Record<(typeof TIPOS_MUEBLE)[number], readonly string[]>>;

export const VARIANTES_MUEBLE = [
  ...VARIANTES_POR_TIPO.planta,
  ...VARIANTES_POR_TIPO['lampara-pie'],
  ...VARIANTES_POR_TIPO['lampara-colgante'],
  ...VARIANTES_POR_TIPO.alfombra,
  ...VARIANTES_POR_TIPO.cuadro,
  ...VARIANTES_POR_TIPO.decoracion,
] as const;
export type VarianteMueble = (typeof VARIANTES_MUEBLE)[number];

export const tipoMuebleSchema = z.enum(TIPOS_MUEBLE);

/**
 * Normalización de un GLB de terceros: los paquetes de modelos mezclan unidades (m, cm, …) y
 * orígenes. Si se define, el modelo se escala de forma uniforme hasta la medida objetivo (en
 * metros), se apoya en el suelo (y = 0) y se centra en X/Z antes de aplicar `escala`.
 */
export const ajusteModeloSchema = z
  .object({
    alto: z.number().positive().max(10).optional(),
    ancho: z.number().positive().max(20).optional(),
    /** Giro previo en grados para corregir modelos que no miran hacia +Z. */
    girar: grados.default(0),
  })
  .refine(a => a.alto === undefined || a.ancho === undefined, {
    message: 'Define `alto` o `ancho`, no ambos.',
  });

export type AjusteModelo = z.output<typeof ajusteModeloSchema>;

const muebleSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/, 'El id del mueble debe ser kebab-case.'),
  tipo: tipoMuebleSchema,
  /** GLB propio de esta escena. Si se omite se usa la pieza del mobiliario de PsySim. */
  modelo: rutaModeloSchema.optional(),
  ajuste: ajusteModeloSchema.optional(),
  /** Cuál de las piezas de ese tipo (`VARIANTES_POR_TIPO`). */
  variante: z.enum(VARIANTES_MUEBLE).optional(),
  posicion: vector3,
  rotacion: grados.default(0),
  escala: escala.default(1),
  /** Color principal del mueble. */
  color: colorHex.optional(),
  /** Si el estudiante choca con él. Las alfombras, cuadros y ventanas no colisionan. */
  colision: z.boolean().default(true),
});

const limitesSchema = z
  .object({ min: vector3, max: vector3 })
  .refine(({ min, max }) => min.every((valor, i) => valor < max[i]!), {
    message: 'Cada componente de `min` debe ser menor que la de `max`.',
  });

export const escenaSchema = z
  .object({
    version: z.literal(1),
    nombre: z.string().min(1),
    sala: z.object({
      ancho: z.number().min(2).max(40),
      largo: z.number().min(2).max(40),
      alto: z.number().min(2).max(10),
      colores: z.object({
        paredes: colorHex,
        acento: colorHex,
        suelo: colorHex,
        techo: colorHex,
        zocalo: colorHex,
      }),
    }),
    /** Modelo GLB opcional del entorno completo; si existe, reemplaza la sala procedural. */
    entorno: z
      .object({
        modelo: rutaModeloSchema,
        ajuste: ajusteModeloSchema.optional(),
        posicion: vector3.default([0, 0, 0]),
        rotacion: grados.default(0),
        escala: escala.default(1),
      })
      .optional(),
    mobiliario: z.array(muebleSchema).max(80),
    npc: z.object({
      /**
       * Personaje del catálogo (`src/lib/npc/catalogo.ts`): GLB con esqueleto, 13 animaciones y
       * lenguaje no verbal según el estado y la emoción. Tiene prioridad sobre `modelo`; si no
       * carga, se usa el paciente procedural.
       */
      personaje: z.enum(IDS_MODELO_NPC).optional(),
      /** GLB propio con clips `Idle`, `Pensando` y `Hablando` (ver `animaciones`). */
      modelo: rutaModeloSchema.optional(),
      ajuste: ajusteModeloSchema.optional(),
      posicion: vector3,
      rotacion: grados,
      escala: escala.default(1),
      postura: z.enum(['sentado', 'de-pie']).default('sentado'),
      /**
       * Altura (m) del asiento donde se sienta el personaje: 0,48 en el sillón y el
       * sofá, 0,46 en la silla.
       */
      alturaAsiento: z.number().min(0.2).max(1.2).default(0.48),
      /**
       * Piernas del personaje sentado: `estiradas`, con los pies algo adelante (sillones y
       * sofás), o `dobladas` en ángulo recto (sillas). Los pies siempre quedan en el suelo.
       */
      piernas: z.enum(['estiradas', 'dobladas']).default('estiradas'),
      /**
       * Nombres de los clips del GLB para cada fase de la conversación (HU-11 · T03, HU-15).
       * Si falta un clip se usa `idle`; si el GLB no trae ninguno, se anima de forma procedural.
       */
      animaciones: z
        .object({
          idle: z.string().min(1).default('Idle'),
          pensando: z.string().min(1).default('Pensando'),
          hablando: z.string().min(1).default('Hablando'),
        })
        .default({ idle: 'Idle', pensando: 'Pensando', hablando: 'Hablando' }),
      /**
       * Posición de los ojos del estudiante durante la conversación (HU-13). Si se omite, se
       * calcula a 1,6 m frente al paciente, a la altura de una persona sentada.
       */
      puntoConversacion: vector3.optional(),
      colorRopa: colorHex.default('#6f8f7a'),
      colorPiel: colorHex.default('#c99a7b'),
      colorCabello: colorHex.default('#3b2a22'),
    }),
    camara: z.object({
      posicion: vector3,
      mirarA: vector3,
      fov: z.number().min(30).max(100).default(60),
    }),
    navegacion: z.object({
      limites: limitesSchema,
      /** Radio del "cuerpo" del estudiante para las colisiones, en metros. */
      radioJugador: z.number().min(0.1).max(1).default(0.3),
      /** Velocidad al caminar, en metros por segundo. */
      velocidad: z.number().min(0.5).max(6).default(2),
    }),
    iluminacion: z.object({
      fondo: colorHex,
      ambiental: z.object({ intensidad: z.number().min(0).max(5), color: colorHex }),
      hemisferica: z.object({
        intensidad: z.number().min(0).max(5),
        cielo: colorHex,
        suelo: colorHex,
      }),
      direccional: z.object({
        intensidad: z.number().min(0).max(10),
        color: colorHex,
        posicion: vector3,
      }),
      /** Luces cálidas de lámparas; cada una añade coste de render, úsalas con moderación. */
      puntuales: z
        .array(
          z.object({
            posicion: vector3,
            color: colorHex,
            intensidad: z.number().min(0).max(20),
            distancia: z.number().min(0).max(30),
          })
        )
        .max(4)
        .default([]),
    }),
  })
  .superRefine((escena, ctx) => {
    const { min, max } = escena.navegacion.limites;
    const dentro = (p: readonly number[]) => p.every((v, i) => v >= min[i]! && v <= max[i]!);

    if (!dentro(escena.camara.posicion)) {
      ctx.addIssue({
        code: 'custom',
        path: ['camara', 'posicion'],
        message: 'La posición inicial de la cámara debe estar dentro de los límites de navegación.',
      });
    }

    escena.mobiliario.forEach(({ tipo, variante }, i) => {
      const validas: readonly string[] =
        tipo in VARIANTES_POR_TIPO
          ? VARIANTES_POR_TIPO[tipo as keyof typeof VARIANTES_POR_TIPO]
          : [];
      if (variante && !validas.includes(variante)) {
        ctx.addIssue({
          code: 'custom',
          path: ['mobiliario', i, 'variante'],
          message: `«${variante}» no es una variante de «${tipo}».`,
        });
      }
    });

    const ids = escena.mobiliario.map(m => m.id);
    const duplicado = ids.find((id, i) => ids.indexOf(id) !== i);
    if (duplicado) {
      ctx.addIssue({
        code: 'custom',
        path: ['mobiliario'],
        message: `El id de mueble "${duplicado}" está repetido.`,
      });
    }
  });

export type Escena = z.output<typeof escenaSchema>;
export type Mueble = Escena['mobiliario'][number];
export type TipoMueble = z.infer<typeof tipoMuebleSchema>;
export type Vector3Tuple = [number, number, number];
