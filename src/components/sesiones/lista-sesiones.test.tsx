import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { type SesionHistorial } from '@/types';

import { ListaSesiones } from './lista-sesiones';

function sesion(parcial: Partial<SesionHistorial> & { id: string }): SesionHistorial {
  return {
    estado: 'finalizada',
    comenzada: true,
    inicio: '2026-11-15T15:00:00Z',
    fin: '2026-11-15T15:20:00Z',
    ultimaActividad: '2026-11-15T15:20:00Z',
    escenario: { codigo: 'E-01', titulo: 'Duelo y pérdida' },
    docente: 'Docente Uno',
    retroalimentacion: null,
    intervenciones: 6,
    ...parcial,
  };
}

describe('ListaSesiones', () => {
  it('muestra Ver detalle y no Revisar en una práctica interrumpida sin conversación', () => {
    const sinConversacion = sesion({
      id: 's-sin-conv',
      estado: 'interrumpida',
      comenzada: true,
      intervenciones: 0,
    });
    const porRevisar = sesion({
      id: 's-revisar',
      estado: 'interrumpida',
      comenzada: true,
      intervenciones: 1,
    });

    render(
      <ListaSesiones
        sesiones={[sinConversacion, porRevisar]}
        para="docente"
        enlace={s => `/sesiones/${s.id}`}
        vacio="Sin prácticas"
      />
    );

    const filaSin = screen.getByTestId('sesion-s-sin-conv');
    expect(within(filaSin).getByText('Sin conversación')).toBeVisible();
    expect(within(filaSin).getByRole('link', { name: /Ver detalle/ })).toHaveAttribute(
      'href',
      '/sesiones/s-sin-conv'
    );
    expect(within(filaSin).queryByRole('link', { name: /^Revisar/ })).not.toBeInTheDocument();

    const filaRevisar = screen.getByTestId('sesion-s-revisar');
    expect(within(filaRevisar).getByRole('link', { name: /Revisar/ })).toHaveAttribute(
      'href',
      '/sesiones/s-revisar'
    );
  });
});
