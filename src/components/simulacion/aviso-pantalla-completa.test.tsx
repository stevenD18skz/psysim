import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { AvisoPantallaCompleta } from './aviso-pantalla-completa';

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.stubGlobal('screen', { height: 2000 });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('a los 10 s deja de verse sin soltar su hueco, para que los botones no se muevan', () => {
  render(<AvisoPantallaCompleta />);
  const aviso = screen.getByText(/pantalla completa/).closest('p')!;
  expect(aviso).not.toHaveClass('invisible');
  act(() => vi.advanceTimersByTime(10_000));
  expect(aviso).toBeInTheDocument();
  expect(aviso).toHaveClass('invisible');
});

it('no ocupa lugar si la ventana ya está en pantalla completa', () => {
  vi.stubGlobal('screen', { height: window.innerHeight });
  const { container } = render(<AvisoPantallaCompleta />);
  expect(container).toBeEmptyDOMElement();
});
