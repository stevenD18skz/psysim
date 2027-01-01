import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { requerirEstudiante } from '@/lib/auth/dal';

import UnirsePage from './page';

vi.mock('@/lib/auth/dal', () => ({ requerirEstudiante: vi.fn() }));
vi.mock('@/hooks/use-es-computador', () => ({
  useEsComputador: () => false,
  confirmarComputador: vi.fn(),
}));
vi.mock('@/lib/asignaciones/actions', () => ({ canjearCodigo: vi.fn() }));

describe('página /unirse/[codigo]', () => {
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
  });

  it('muestra recuperación clara cuando el código del enlace está incompleto', async () => {
    const elemento = await UnirsePage({
      params: Promise.resolve({ codigo: 'abc' }),
    } as Parameters<typeof UnirsePage>[0]);
    render(elemento);

    expect(screen.getByRole('heading', { name: 'El enlace está incompleto' })).toBeVisible();
    expect(screen.getByText('abc-defg-hij')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Ir a Mis prácticas' })).toHaveAttribute(
      'href',
      '/practicas'
    );
    expect(screen.queryByText(/Tu docente te asignó una práctica/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Tu código sigue sin usar/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Copiar enlace/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Enviármelo por correo/ })).not.toBeInTheDocument();
  });

  it('muestra la confirmación y el traslado al computador cuando el formato del código es válido', async () => {
    const elemento = await UnirsePage({
      params: Promise.resolve({ codigo: 'ABC-DEFG-HIJ' }),
    } as Parameters<typeof UnirsePage>[0]);
    render(elemento);

    expect(
      screen.getByRole('heading', { name: 'Tu docente te asignó una práctica' })
    ).toBeVisible();
    expect(screen.getByText(/\/unirse\/abc-defg-hij$/)).toBeVisible();
    expect(screen.getByRole('button', { name: /Copiar enlace/ })).toBeVisible();
    expect(screen.getByRole('link', { name: /Enviármelo por correo/ })).toBeVisible();
  });
});
