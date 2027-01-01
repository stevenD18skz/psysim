import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { requerirEstudiante } from '@/lib/auth/dal';
import { obtenerDetalleSesion, obtenerReflexion } from '@/lib/sesiones/queries';

import { DETALLE_SESION } from '../../../../../../test/fixtures';

import PracticaPage from './page';

vi.mock('@/lib/auth/dal', () => ({ requerirEstudiante: vi.fn() }));
vi.mock('@/lib/sesiones/queries', () => ({
  obtenerDetalleSesion: vi.fn(),
  obtenerReflexion: vi.fn(),
}));
vi.mock('@/lib/reflexion/actions', () => ({ guardarReflexion: vi.fn() }));

describe('página /practicas/[id]', () => {
  beforeEach(() => {
    vi.mocked(requerirEstudiante).mockResolvedValue({
      id: 'est-1',
      nombre: 'Ana Pérez',
      correo: 'ana@correounivalle.edu.co',
      codigoInstitucional: '202012345',
      rol: 'estudiante',
      avatarId: null,
      contrasenaTemporal: false,
    });
    vi.mocked(obtenerDetalleSesion).mockResolvedValue(DETALLE_SESION);
    vi.mocked(obtenerReflexion).mockResolvedValue(null);
  });

  it('enlaza a /resultados sin prometer descarga en PDF', async () => {
    const elemento = await PracticaPage({
      params: Promise.resolve({ id: DETALLE_SESION.id }),
    } as Parameters<typeof PracticaPage>[0]);
    render(elemento);

    expect(screen.queryByText(/PDF/i)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Ver indicadores y resumen/ })).toHaveAttribute(
      'href',
      `/resultados?sesion=${DETALLE_SESION.id}`
    );
  });
});
