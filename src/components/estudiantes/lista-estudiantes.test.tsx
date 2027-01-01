import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { type EstudianteRegistrado } from '@/types';

import { ListaEstudiantes } from './lista-estudiantes';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  unstable_rethrow: vi.fn(),
}));
vi.mock('@/lib/estudiantes/actions', () => ({
  registrarEstudiante: vi.fn(),
  actualizarEstudiante: vi.fn(),
  eliminarEstudiante: vi.fn(),
}));

function estudiante(
  parcial: Partial<EstudianteRegistrado> & { id: string; codigo: string; nombre: string }
): EstudianteRegistrado {
  return {
    correo: `${parcial.codigo}@correounivalle.edu.co`,
    cuentaVinculada: true,
    avatarId: null,
    creadoEn: '2026-10-01T15:00:00Z',
    metricas: {
      sesiones: 3,
      finalizadas: 2,
      enCurso: 0,
      pendientesRetroalimentacion: 1,
      notaPromedio: 4.3,
      codigosPendientes: 0,
      segundosPractica: 1200,
      casos: 2,
      intervenciones: 14,
      ultimaSesion: '2026-11-15T15:00:00Z',
    },
    ...parcial,
  };
}

describe('ListaEstudiantes', () => {
  it('apila las filas como tarjetas en móvil conservando ficha, Asignar, Agregar correo y menú', () => {
    const conCuenta = estudiante({ id: 'e1', codigo: '20201001', nombre: 'Laura Gómez' });
    const sinCuenta = estudiante({
      id: 'e2',
      codigo: '20201002',
      nombre: 'Pedro Ruiz',
      correo: null,
      cuentaVinculada: false,
    });

    render(
      <ListaEstudiantes
        estudiantes={[conCuenta, sinCuenta]}
        ahora={new Date('2026-11-17T15:00:00Z')}
        vacio="Sin estudiantes"
      />
    );

    const filaLaura = screen.getByTestId('fila-20201001');
    expect(filaLaura).toHaveClass('flex-col', 'sm:table-row');
    expect(within(filaLaura).getByRole('link', { name: 'Laura Gómez' })).toHaveAttribute(
      'href',
      '/estudiantes/e1'
    );
    expect(within(filaLaura).getByRole('link', { name: /Ver ficha/ })).toHaveAttribute(
      'href',
      '/estudiantes/e1'
    );
    expect(within(filaLaura).getByRole('link', { name: /Asignar/ })).toHaveAttribute(
      'href',
      '/configuracion?estudiante=20201001'
    );
    expect(
      within(filaLaura).getByRole('button', { name: 'Más acciones para Laura Gómez' })
    ).toBeVisible();

    const filaPedro = screen.getByTestId('fila-20201002');
    expect(within(filaPedro).getByRole('button', { name: /Agregar correo/ })).toBeVisible();
    expect(
      within(filaPedro).getByRole('button', { name: 'Más acciones para Pedro Ruiz' })
    ).toBeVisible();
  });
});
