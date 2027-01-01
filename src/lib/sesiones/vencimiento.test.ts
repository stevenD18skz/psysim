import { expect, it } from 'vitest';

import { vencimientoEfectivo } from './vencimiento';

it.each([
  [null, 'inactividad', '15:10'],
  ['2026-11-20T14:53:00Z', 'inactividad', '15:10'],
  ['2026-11-20T14:47:00Z', 'consulta', '15:07'],
  ['2026-11-20T09:50:00-05:00', 'consulta', '15:10'],
] as const)('con inicio %s vence por %s a las %s UTC', (consultaInicio, motivo, hora) => {
  expect(
    vencimientoEfectivo({
      ultimaActividad: '2026-11-20T15:00:00Z',
      consultaInicio,
      duracionMinutos: 15,
    })
  ).toEqual({ vence: new Date(`2026-11-20T${hora}:00Z`), motivo });
});
