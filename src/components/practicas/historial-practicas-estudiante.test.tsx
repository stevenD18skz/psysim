import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  HistorialPracticasEstudiante,
  type PracticaEstudianteVista,
} from './historial-practicas-estudiante';

function practica(
  parcial: Partial<PracticaEstudianteVista> & { id: string }
): PracticaEstudianteVista {
  return {
    estado: 'finalizada',
    comenzada: true,
    inicio: '2026-11-10T15:00:00Z',
    fin: '2026-11-10T15:20:00Z',
    ultimaActividad: '2026-11-10T15:20:00Z',
    escenario: {
      codigo: 'E-01',
      titulo: 'Duelo y pérdida',
      competenciaCentral: 'Escucha empática',
      paciente: 'Marta Lucía',
    },
    docente: 'Docente Uno',
    retroalimentacion: null,
    intervenciones: 8,
    totalAnotaciones: 0,
    tieneReflexion: false,
    ...parcial,
  };
}

const DESTACADA = practica({
  id: 'p-destacada',
  escenario: {
    codigo: 'E-01',
    titulo: 'Duelo y pérdida',
    competenciaCentral: 'Escucha',
    paciente: 'Marta Lucía',
  },
  retroalimentacion: {
    publicada: true,
    nota: 4.5,
    comentarioGeneral: 'Buen cierre.',
    publicadaEn: '2026-11-18T12:00:00Z',
  },
  tieneReflexion: true,
});

const OTRA_RETRO = practica({
  id: 'p-otra-retro',
  escenario: {
    codigo: 'E-02',
    titulo: 'Ansiedad generalizada',
    competenciaCentral: 'Contención',
    paciente: 'Andrés Felipe',
  },
  retroalimentacion: {
    publicada: true,
    nota: 4.0,
    comentarioGeneral: 'Buena escucha.',
    publicadaEn: '2026-11-12T12:00:00Z',
  },
  tieneReflexion: false,
});

const SIN_CONVERSACION = practica({
  id: 'p-sin-conv',
  estado: 'interrumpida',
  comenzada: true,
  intervenciones: 0,
  escenario: {
    codigo: 'E-04',
    titulo: 'Episodio depresivo',
    competenciaCentral: 'Validación',
    paciente: 'Camilo',
  },
});

describe('HistorialPracticasEstudiante', () => {
  it('en Todas no repite la práctica destacada y pliega Sin conversación, pero la muestra al filtrar o buscar', () => {
    const { container } = render(
      <HistorialPracticasEstudiante
        practicas={[DESTACADA, OTRA_RETRO, SIN_CONVERSACION]}
        promedio={4.25}
        destacadaId={DESTACADA.id}
      />
    );

    expect(screen.queryByText('Duelo y pérdida')).not.toBeInTheDocument();
    expect(screen.getByText('Ansiedad generalizada')).toBeVisible();

    const detallesSinConv = container.querySelector('details');
    expect(detallesSinConv).toBeInTheDocument();
    expect(detallesSinConv).not.toHaveAttribute('open');
    expect(within(detallesSinConv!).getByText('Cerradas antes de conversar')).toBeVisible();

    // Al elegir el filtro «Con retroalimentación» vuelve a aparecer la destacada.
    fireEvent.click(screen.getByRole('button', { name: /Con retroalimentación/ }));
    expect(screen.getByText('Duelo y pérdida')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Ver mi reflexión' })).toHaveAttribute(
      'href',
      `/resultados?sesion=${DESTACADA.id}#reflexion`
    );
    expect(screen.getByRole('link', { name: 'Escribir reflexión' })).toHaveAttribute(
      'href',
      `/resultados?sesion=${OTRA_RETRO.id}#reflexion`
    );

    // En «Todas» con búsqueda también aparece la destacada y se despliega Sin conversación.
    fireEvent.click(screen.getByRole('button', { name: /Todas/ }));
    fireEvent.change(screen.getByLabelText('Buscar por caso, paciente o docente'), {
      target: { value: 'Duelo' },
    });
    expect(screen.getByText('Duelo y pérdida')).toBeVisible();
  });

  it('omite el historial cuando la única práctica terminada ya está destacada arriba', () => {
    const { container } = render(
      <HistorialPracticasEstudiante
        practicas={[DESTACADA]}
        promedio={4.5}
        destacadaId={DESTACADA.id}
      />
    );
    expect(container).toBeEmptyDOMElement();
  });
});
