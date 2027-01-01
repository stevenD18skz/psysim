// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';

import { Box3, type Group } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';

import {
  escenaSchema,
  TIPOS_MUEBLE,
  type TipoMueble,
  VARIANTES_POR_TIPO,
} from '@/schemas/escena.schema';

import { leerGlb } from '../../../test/leer-glb';

import { partesDeMueble, piezaDeMueble, pinturaDe, URL_MOBILIARIO } from './mobiliario';

let escena: Group;
beforeAll(async () => {
  escena = (await leerGlb(URL_MOBILIARIO)).escena;
});

function caja(tipo: TipoMueble, pieza: string) {
  const total = new Box3();
  for (const { geometria } of partesDeMueble(escena, pieza, tipo)) {
    geometria.computeBoundingBox();
    total.union(geometria.boundingBox!);
  }
  return total;
}

describe('mobiliario', () => {
  it.each(TIPOS_MUEBLE.filter(t => t !== 'decoracion'))('%s tiene su pieza en el GLB', tipo => {
    for (const id of ['a', 'b', 'c', 'd']) {
      const pieza = piezaDeMueble(tipo, id)!;
      const medidas = caja(tipo, pieza);
      expect(medidas.isEmpty()).toBe(false);
      // Lo que se apoya en el suelo no lo atraviesa; lo de pared está centrado en su altura y lo
      // que cuelga tiene el origen en el techo.
      if (tipo === 'lampara-colgante') {
        expect(medidas.max.y).toBeCloseTo(0, 2);
      } else if (!['cuadro', 'ventana', 'reloj', 'repisa', 'corcho'].includes(tipo)) {
        expect(medidas.min.y).toBeGreaterThan(-0.005);
        expect(medidas.min.y).toBeLessThan(0.02);
      }
    }
  });

  it('cada variante tiene su propia pieza dentro de su tipo', () => {
    for (const [tipo, variantes] of Object.entries(VARIANTES_POR_TIPO)) {
      const piezas = variantes.map(v => piezaDeMueble(tipo as TipoMueble, 'x', v)!);
      expect(new Set(piezas).size, tipo).toBe(variantes.length);
      for (const pieza of piezas) {
        expect(caja(tipo as TipoMueble, pieza).isEmpty(), pieza).toBe(false);
      }
    }
  });

  it('rechaza una variante que no es de ese tipo de mueble', () => {
    const datos = JSON.parse(readFileSync('public/scenes/e-01.json', 'utf8'));
    datos.mobiliario.push({ id: 'mal', tipo: 'planta', variante: 'taza', posicion: [0, 0, 0] });
    expect(escenaSchema.safeParse(datos).success).toBe(false);
  });

  it('pinta con el color de la escena y deja fijos los demás', () => {
    expect(pinturaDe('c:1.00', '#336699').color.getHexString()).toBe('336699');
    expect(pinturaDe('f:#5c4030', '#336699').color.getHexString()).toBe('5c4030');
    expect(pinturaDe('l:1.00:0.70', '#ffffff').luz).toBe(0.7);
    const vela = pinturaDe('b:#ffc56b:1.00', '#336699');
    expect([vela.color.getHexString(), vela.luz]).toEqual(['ffc56b', 1]);
    const clara = pinturaDe('c:3.00', '#eeeeee').color;
    expect(Math.max(clara.r, clara.g, clara.b)).toBeLessThanOrEqual(1);
  });

  it('comparte la geometría entre muebles iguales', () => {
    const a = partesDeMueble(escena, 'sofa', 'sofa', '#7f9a86');
    expect(partesDeMueble(escena, 'sofa', 'sofa', '#7f9a86')).toBe(a);
    expect(partesDeMueble(escena, 'sofa', 'sofa', '#aa0000')).not.toBe(a);
  });

  it('las escenas publicadas solo piden piezas que existen', () => {
    for (const archivo of readdirSync('public/scenes').filter(a => a.endsWith('.json'))) {
      const datos = escenaSchema.parse(
        JSON.parse(readFileSync(`public/scenes/${archivo}`, 'utf8'))
      );
      for (const m of datos.mobiliario.filter(x => !x.modelo)) {
        const pieza = piezaDeMueble(m.tipo, m.id, m.variante);
        expect(pieza && escena.getObjectByName(pieza), `${archivo} ${m.id}`).toBeTruthy();
      }
    }
  });

  // Un objeto inocente en un consultorio puede ser inadecuado en otro (docs/modelos-3d.md).
  it.each([
    ['e-07', ['ceramica', 'repisa', 'cuadro-jarrones']],
    ['e-09', ['espejo', 'cactus']],
    ['e-10', ['espejo', 'ceramica', 'juego-de-te', 'cuadro-jarrones']],
    ['e-11', ['portarretratos']],
  ])('%s no incluye lo que su motivo de consulta pide evitar', (caso, evitar) => {
    const datos = escenaSchema.parse(
      JSON.parse(readFileSync(`public/scenes/${caso}.json`, 'utf8'))
    );
    const piezas: string[] = datos.mobiliario.map(m => m.variante ?? m.tipo);
    expect(piezas.filter(pieza => evitar.includes(pieza))).toEqual([]);
  });
});
