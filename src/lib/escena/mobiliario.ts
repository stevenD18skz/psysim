import {
  BufferAttribute,
  BufferGeometry,
  Color,
  type Material,
  Mesh,
  type Object3D,
  Vector3,
} from 'three';

import { type TipoMueble, type VarianteMueble } from '@/schemas/escena.schema';

/*
 * Mobiliario propio, modelado con `scripts/blender/muebles.py`: un solo GLB con una malla por
 * pieza. El nombre de cada material dice qué color lleva, así cada escena pinta sus muebles con el
 * `color` de su JSON sin descargar nada más.
 */

/** Se sirve con la aplicación, como los personajes: no depende de Supabase Storage. */
export const URL_MOBILIARIO = '/models/mobiliario/mobiliario.glb';

const PLANTAS = ['hojas-anchas', 'lengua-de-suegra', 'arbolito'] as const;

/** Color de cada tipo cuando el JSON no trae `color`. */
const COLOR_POR_DEFECTO: Readonly<Partial<Record<TipoMueble, string>>> = {
  sofa: '#7f9a86',
  sillon: '#b5835a',
  silla: '#7f9a86',
  'mesa-centro': '#8a6446',
  'mesa-auxiliar': '#8a6446',
  escritorio: '#9b7355',
  estanteria: '#8a6446',
  'lampara-pie': '#f3d9b1',
  alfombra: '#c47f5e',
  cuadro: '#d9a066',
  aparador: '#8f6a48',
  comoda: '#8f6a48',
  perchero: '#8f6a48',
  mecedora: '#a9684e',
  biombo: '#a9b7c4',
  panel: '#b08a62',
  corcho: '#8f6a48',
  repisa: '#8a6446',
  puf: '#748a62',
  'lampara-colgante': '#ffe2b8',
};

/** Número estable a partir del id del mueble: el mismo mueble siempre se ve igual. */
function semillaDe(texto: string): number {
  return [...texto].reduce((acc, c) => (acc * 31 + c.charCodeAt(0)) % 9973, 17);
}

/** Nombre de la pieza del GLB para un mueble, o `null` si ese objeto no se modeló. */
export function piezaDeMueble(
  tipo: TipoMueble,
  id: string,
  variante?: VarianteMueble
): string | null {
  if (tipo === 'planta') {
    const indice = PLANTAS.findIndex(p => p === variante);
    if (variante && indice < 0) return variante;
    return `planta-${indice >= 0 ? indice : semillaDe(id) % PLANTAS.length}`;
  }
  if (tipo === 'estanteria') return `estanteria-${semillaDe(id) % 2}`;
  if (tipo === 'decoracion') return variante ?? null;
  return variante ?? tipo;
}

interface Pintura {
  color: Color;
  /** Luz propia (0 = ninguna): la pantalla de la lámpara. */
  luz: number;
}

/**
 * Interpreta el nombre de un material: `c:<factor>`, `f:<#hex>` o, con luz propia,
 * `l:<factor>:<luz>` y `b:<#hex>:<luz>`.
 */
export function pinturaDe(nombre: string, colorBase: string): Pintura {
  const [clase, valor = '', luz = '0'] = nombre.split(':');
  const fijo = clase === 'f' || clase === 'b';
  const color = new Color(fijo ? valor : colorBase);
  if (!fijo) color.multiplyScalar(Number(valor) || 1);
  color.r = Math.min(1, color.r);
  color.g = Math.min(1, color.g);
  color.b = Math.min(1, color.b);
  return { color, luz: clase === 'l' || clase === 'b' ? Number(luz) : 0 };
}

export interface ParteMueble {
  geometria: BufferGeometry;
  /** Solo en las partes con luz propia; el resto lleva el color en los vértices. */
  brillo?: { color: Color; intensidad: number };
}

const cache = new WeakMap<Object3D, Map<string, ParteMueble[]>>();

/**
 * Geometría de una pieza con sus colores: todo lo que no brilla queda en una sola malla (una
 * llamada de dibujo por mueble). Se guarda por pieza y color, y la comparten los muebles iguales.
 */
export function partesDeMueble(
  escena: Object3D,
  pieza: string,
  tipo: TipoMueble,
  color?: string
): ParteMueble[] {
  const base = color ?? COLOR_POR_DEFECTO[tipo] ?? '#ffffff';
  let piezas = cache.get(escena);
  if (!piezas) cache.set(escena, (piezas = new Map()));
  const clave = `${pieza}|${base}`;
  let partes = piezas.get(clave);
  if (!partes) piezas.set(clave, (partes = pintar(escena, pieza, base)));
  return partes;
}

function pintar(escena: Object3D, pieza: string, base: string): ParteMueble[] {
  const nodo = escena.getObjectByName(pieza);
  if (!nodo) throw new Error(`El mobiliario no trae la pieza «${pieza}».`);
  const posiciones: number[] = [];
  const colores: number[] = [];
  const partes: ParteMueble[] = [];
  const v = new Vector3();

  nodo.traverse(hijo => {
    if (!(hijo instanceof Mesh)) return;
    const { index, attributes } = hijo.geometry as BufferGeometry;
    const posicion = attributes.position!;
    const { color, luz } = pinturaDe((hijo.material as Material).name, base);
    const destino = luz > 0 ? [] : posiciones;
    const total = index ? index.count : posicion.count;
    for (let i = 0; i < total; i++) {
      v.fromBufferAttribute(posicion, index ? index.getX(i) : i);
      destino.push(v.x, v.y, v.z);
      if (luz === 0) colores.push(color.r, color.g, color.b);
    }
    if (luz > 0) {
      partes.push({ geometria: crearGeometria(destino), brillo: { color, intensidad: luz } });
    }
  });
  if (posiciones.length > 0) partes.unshift({ geometria: crearGeometria(posiciones, colores) });
  return partes;
}

function crearGeometria(posiciones: number[], colores?: number[]): BufferGeometry {
  const geometria = new BufferGeometry();
  geometria.setAttribute('position', new BufferAttribute(new Float32Array(posiciones), 3));
  if (colores) geometria.setAttribute('color', new BufferAttribute(new Float32Array(colores), 3));
  // Sin índices, cada triángulo tiene su normal: las caras planas del estilo.
  geometria.computeVertexNormals();
  return geometria;
}
