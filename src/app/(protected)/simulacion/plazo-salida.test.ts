import { expect, it, vi } from 'vitest';

import { requerirEstudiante } from '@/lib/auth/dal';
import { createClient } from '@/lib/supabase/server';

import { crearSupabaseFalso } from '../../../../test/supabase-falso';

import { consultarPlazoSalida } from './plazo-salida';

vi.mock('@/lib/auth/dal', () => ({ requerirEstudiante: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }));

const sesionId = '44444444-4444-4444-8444-444444444444';

it('solo lee los plazos de la práctica en curso sin registrar actividad', async () => {
  const db = crearSupabaseFalso();
  vi.mocked(createClient).mockResolvedValue(db.cliente as never);
  db.responder('sesion', {
    data: {
      ultima_actividad: '2026-11-20T15:00:00Z',
      consulta_inicio: '2026-11-20T14:47:00Z',
      duracion_minutos: 15,
    },
  });
  expect(await consultarPlazoSalida({ sesionId })).toEqual({
    vence: new Date('2026-11-20T15:07:00Z'),
    motivo: 'consulta',
  });
  expect(requerirEstudiante).toHaveBeenCalled();
  expect(db.consultas).toMatchObject([
    {
      tabla: 'sesion',
      operacion: 'select',
      filtros: [
        ['eq', 'id', sesionId],
        ['eq', 'estado', 'en_curso'],
      ],
    },
  ]);
  expect(await consultarPlazoSalida({ sesionId })).toBeNull();
});

it('descarta identificadores inválidos antes de consultar', async () => {
  vi.mocked(createClient).mockClear();
  expect(await consultarPlazoSalida({ sesionId: 'invalido' })).toBeNull();
  expect(createClient).not.toHaveBeenCalled();
});
