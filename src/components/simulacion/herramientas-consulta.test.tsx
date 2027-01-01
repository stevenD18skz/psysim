import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { CLAVE_CUENTA_ACTIVA, olvidarDatosDeLaCuenta } from '@/lib/datos-locales';

import { SESION_ACTIVA } from '../../../test/fixtures';

import { HojaRemision, LibretaNotas } from './herramientas-consulta';

const clave = 'psysim:notas:cuenta:practica';

afterEach(() => {
  localStorage.clear();
  vi.useRealTimers();
});

function escribir(texto: string) {
  const vista = render(
    <LibretaNotas cuentaId="cuenta" sesionId="practica" conversando onCerrar={vi.fn()} />
  );
  fireEvent.change(screen.getByRole('textbox'), { target: { value: texto } });
  return vista;
}

it('conserva el último cambio al cerrar enseguida, incluso si se vació la libreta', () => {
  escribir('Última observación').unmount();
  expect(localStorage.getItem(clave)).toBe('Última observación');
  escribir('').unmount();
  expect(localStorage.getItem(clave)).toBeNull();
});

it('no repone las notas al desmontar después de entregar el equipo', () => {
  vi.useFakeTimers();
  localStorage.setItem(CLAVE_CUENTA_ACTIVA, 'cuenta');
  const vista = escribir('Observación privada');
  olvidarDatosDeLaCuenta();
  vista.unmount();
  vi.advanceTimersByTime(500);
  expect(localStorage.getItem(clave)).toBeNull();
});

it('la hoja de remisión recibe el foco al abrirse y Escape la cierra', () => {
  const onCerrar = vi.fn();
  render(<HojaRemision sesion={SESION_ACTIVA} conversando onCerrar={onCerrar} />);
  const hoja = screen.getByRole('region', { name: 'Hoja de remisión' });
  expect(hoja).toHaveFocus();
  fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
  expect(onCerrar).toHaveBeenCalledOnce();
});

it('la libreta enfoca su campo, no la hoja que lo contiene', () => {
  escribir('');
  expect(screen.getByRole('textbox')).toHaveFocus();
});

it('las hojas salen debajo de la barra aunque esta ocupe varias filas', () => {
  const vista = render(
    <HojaRemision sesion={SESION_ACTIVA} conversando bajoBarra={48} onCerrar={vi.fn()} />
  );
  const hoja = screen.getByRole('region', { name: 'Hoja de remisión' });
  expect(hoja).toHaveStyle({ top: '68px' });
  vista.rerender(
    <HojaRemision sesion={SESION_ACTIVA} conversando bajoBarra={150} onCerrar={vi.fn()} />
  );
  expect(hoja).toHaveStyle({ top: '162px' });
});
