import { type EmocionNpc } from '@/lib/conversacion/emociones';

import { type Expresion } from './comportamiento';

/*
 * Matices del rostro: cambios pequeños que van y vienen (una media sonrisa, una ceja, apretar los
 * labios) para que la cara en calma no se quede fija. Son solo visuales: no cambian la emoción ni
 * llegan a parecerse a otra.
 */

const CLAVES = [
  'sonrisa',
  'cejaAltura',
  'cejaAsimetria',
  'cejaInclinacion',
  'bocaAncho',
  'bocaLado',
] as const satisfies readonly (keyof Expresion)[];
type Matiz = Partial<Record<(typeof CLAVES)[number], number>>;

const MATICES: readonly Matiz[] = [
  {},
  { sonrisa: 0.4, cejaAltura: 0.15 },
  { cejaAltura: 0.25, cejaInclinacion: 0.15 },
  { cejaAsimetria: 0.35, bocaLado: -0.35 },
  { bocaAncho: -0.16, sonrisa: -0.3 },
  { cejaInclinacion: 0.55, sonrisa: -0.35 },
  { bocaLado: 0.5, sonrisa: 0.2 },
];
/** Cada cuánto cambia (s): un mínimo más un tramo al azar. */
const ESPERA = { minima: 2.2, azar: 3.6 };
/** Rapidez con la que la cara llega al matiz (1/s). */
const RAPIDEZ = 2.6;

/** Con una emoción marcada casi no se notan. */
function calma(emocion: EmocionNpc): number {
  if (emocion === 'neutral') return 1;
  return emocion === 'tranquilo' ? 0.7 : 0.25;
}

export class MaticesRostro {
  private readonly actual: Required<Matiz> = {
    sonrisa: 0,
    cejaAltura: 0,
    cejaAsimetria: 0,
    cejaInclinacion: 0,
    bocaAncho: 0,
    bocaLado: 0,
  };
  private objetivo: Matiz = {};
  private restante = 1;

  /** Avanza `dt` segundos y suma el matiz en curso a la expresión. */
  aplicar(e: Expresion, emocion: EmocionNpc, dt: number) {
    this.restante -= dt;
    if (this.restante <= 0) {
      this.objetivo = MATICES[Math.floor(Math.random() * MATICES.length)]!;
      this.restante = ESPERA.minima + Math.random() * ESPERA.azar;
    }
    const t = 1 - Math.exp(-RAPIDEZ * dt);
    for (const clave of CLAVES) {
      this.actual[clave] += ((this.objetivo[clave] ?? 0) - this.actual[clave]) * t;
      e[clave] += this.actual[clave] * calma(emocion);
    }
  }
}
