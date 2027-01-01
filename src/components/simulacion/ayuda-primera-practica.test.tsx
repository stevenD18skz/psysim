import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PistaPrimeraPractica, useAyudaPrimeraPractica } from './ayuda-primera-practica';

describe('ayuda de la primera práctica', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
  });

  afterEach(() => vi.useRealTimers());

  it('activa las pistas de una en una cada diez segundos al empezar la práctica', () => {
    const { result, rerender } = renderHook(
      ({ activa }) => useAyudaPrimeraPractica({ cuentaId: 'estudiante', modoTexto: false, activa }),
      { initialProps: { activa: false } }
    );
    expect(result.current.actual).toBeUndefined();
    rerender({ activa: true });
    expect(result.current.actual).toBe('remision');
    act(() => vi.advanceTimersByTime(9_999));
    expect(result.current.actual).toBe('remision');
    act(() => vi.advanceTimersByTime(1));
    expect(result.current.actual).toBe('notas');
    act(() => vi.advanceTimersByTime(10_000));
    expect(result.current.actual).toBe('ajustes');
    act(() => vi.advanceTimersByTime(10_000));
    expect(result.current.actual).toBe('ocultar');
    expect(result.current.contador).toBe('Paso 4 de 4');
  });

  it('permite omitir las pistas y vuelve al control que explicaba', () => {
    function Guia() {
      const ayuda = useAyudaPrimeraPractica({
        cuentaId: 'estudiante',
        modoTexto: false,
        activa: true,
      });
      return (
        <PistaPrimeraPractica ayuda={ayuda} control="remision">
          <button>Hoja de remisión</button>
        </PistaPrimeraPractica>
      );
    }
    render(<Guia />);
    expect(screen.getByText('Paso 1 de 4')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Omitir' }));
    expect(screen.queryByText('Paso 1 de 4')).toBeNull();
    expect(screen.getByRole('button', { name: 'Hoja de remisión' })).toHaveFocus();
  });

  it('solo enseña herramientas disponibles en modo texto y recuerda el cierre por cuenta', () => {
    const opts = { modoTexto: true, activa: true };
    const guia = renderHook(() => useAyudaPrimeraPractica({ ...opts, cuentaId: 'primera' }));
    expect(guia.result.current.actual).toBe('remision');
    act(() => vi.advanceTimersByTime(10_000));
    expect(guia.result.current.actual).toBe('notas');
    act(() => guia.result.current.omitir());
    expect(guia.result.current.actual).toBeUndefined();
    guia.unmount();

    const repetir = renderHook(() => useAyudaPrimeraPractica({ ...opts, cuentaId: 'primera' }));
    const otraCuenta = renderHook(() => useAyudaPrimeraPractica({ ...opts, cuentaId: 'segunda' }));
    expect(repetir.result.current.actual).toBeUndefined();
    expect(otraCuenta.result.current.actual).toBe('remision');
  });
});
