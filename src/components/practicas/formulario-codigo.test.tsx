import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { FormularioCodigo } from './formulario-codigo';

vi.mock('@/hooks/use-es-computador', () => ({
  useEsComputador: () => false,
  confirmarComputador: vi.fn(),
}));
vi.mock('@/lib/asignaciones/actions', () => ({ canjearCodigo: vi.fn() }));

describe('FormularioCodigo en dispositivo táctil (variante unirse)', () => {
  it('con enlace incompleto no promete código sin usar ni ofrece copiar enlace', () => {
    render(
      <FormularioCodigo codigoInicial="abc" correo="ana@correounivalle.edu.co" variante="unirse" />
    );

    expect(screen.getByText(/El enlace está incompleto/)).toBeVisible();
    expect(screen.getByRole('link', { name: 'Ir a Mis prácticas' })).toHaveAttribute(
      'href',
      '/practicas'
    );
    expect(screen.queryByText(/Tu código sigue sin usar/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Copiar enlace/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Enviármelo por correo/ })).not.toBeInTheDocument();
  });

  it('con código válido ofrece copiar enlace y enviarlo por correo', () => {
    render(
      <FormularioCodigo
        codigoInicial="abc-defg-hij"
        correo="ana@correounivalle.edu.co"
        variante="unirse"
      />
    );

    expect(screen.getByText(/Tu código sigue sin usar/)).toBeVisible();
    expect(screen.getByRole('button', { name: /Copiar enlace/ })).toBeVisible();
    expect(screen.getByRole('link', { name: /Enviármelo por correo/ })).toBeVisible();
  });
});
