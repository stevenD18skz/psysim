import { render, screen } from '@testing-library/react';
import { MessageSquareQuote } from 'lucide-react';
import { describe, expect, it } from 'vitest';

import { AyudaContextual } from './ayuda-contextual';
import { EncabezadoPagina } from './encabezado-pagina';
import { Indicadores } from './indicadores';

describe('Indicadores y AyudaContextual', () => {
  it('oculta los íconos decorativos en móvil y permite envolver etiqueta y ayuda sin solapes', () => {
    const { container } = render(
      <Indicadores
        indicadores={[
          {
            icono: MessageSquareQuote,
            etiqueta: 'Retroalimentaciones',
            valor: 4,
            ayuda: 'Comentarios publicados por tu docente.',
          },
        ]}
      />
    );

    const etiqueta = screen.getByText('Retroalimentaciones');
    expect(etiqueta).toHaveClass('min-w-0', 'break-words');
    expect(etiqueta.parentElement).toHaveClass('flex-wrap', 'sm:flex-nowrap', 'min-w-0');

    const cajaIcono = container.querySelector('dt > span[aria-hidden]');
    expect(cajaIcono).toHaveClass('hidden', 'sm:flex');
  });

  it('amplía el área interactiva de AyudaContextual sin agrandar el ícono', () => {
    render(<AyudaContextual etiqueta="Qué es Retroalimentaciones" texto="Ayuda de prueba." />);
    const boton = screen.getByRole('button', { name: 'Qué es Retroalimentaciones' });
    expect(boton).toHaveClass('size-6', 'relative', 'after:-inset-2.5');
    const icono = boton.querySelector('svg');
    expect(icono).toHaveClass('size-3.5');
  });
});

describe('EncabezadoPagina', () => {
  it('oculta la subbarra desde md cuando subbarraSoloMovil está activo', () => {
    render(
      <EncabezadoPagina
        titulo="Estudiantes"
        subbarra={<nav aria-label="Accesos rápidos">Accesos</nav>}
        subbarraSoloMovil
      />
    );
    const nav = screen.getByRole('navigation', { name: 'Accesos rápidos' });
    expect(nav.parentElement).toHaveClass('md:hidden');
  });
});
