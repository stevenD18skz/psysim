import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { BotonDictado } from './dictado';

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

it('solicita consentimiento de dictado a cada cuenta aunque el equipo ya hubiera aceptado', () => {
  const empezar = vi.fn();
  vi.stubGlobal(
    'SpeechRecognition',
    class {
      start = empezar;
      stop = vi.fn();
    }
  );
  localStorage.setItem('psysim:dictado-aceptado', '1');
  const pedir = vi.fn();
  const primera = render(
    <BotonDictado
      cuentaId="primera"
      onTexto={vi.fn()}
      deshabilitado={false}
      onPedirAceptacion={pedir}
    />
  );
  fireEvent.click(screen.getByRole('button'));
  expect(pedir).toHaveBeenCalledOnce();
  expect(empezar).not.toHaveBeenCalled();
  const aceptar = pedir.mock.calls[0]![0] as () => void;
  // El panel llama a este callback al confirmar el aviso.
  act(() => aceptar());
  expect(localStorage.getItem('psysim:dictado-aceptado:v1:primera')).toBe('1');
  primera.unmount();

  const pedirOtra = vi.fn();
  render(
    <BotonDictado
      cuentaId="otra"
      onTexto={vi.fn()}
      deshabilitado={false}
      onPedirAceptacion={pedirOtra}
    />
  );
  fireEvent.click(screen.getByRole('button'));
  expect(pedirOtra).toHaveBeenCalledOnce();
  expect(empezar).toHaveBeenCalledTimes(1);
});

it.each([
  ['not-allowed', /permiso/],
  ['audio-capture', /conectado/],
  ['no-speech', /Acércate/],
  ['network', /conexión/],
  ['desconocido', /Inténtalo/],
] as const)('explica %s y conserva solo frases completas', (error, salida) => {
  class Voz {
    static actual: Voz;
    interimResults = true;
    onresult!: (evento: {
      resultIndex: number;
      results: { isFinal: boolean; 0: { transcript: string } }[];
    }) => void;
    onerror!: (evento: { error: string }) => void;
    start() {
      Voz.actual = this;
    }
    stop = vi.fn();
  }
  vi.stubGlobal('SpeechRecognition', Voz);
  localStorage.setItem('psysim:dictado-aceptado:v1:cuenta', '1');
  const onTexto = vi.fn();
  render(
    <BotonDictado
      cuentaId="cuenta"
      deshabilitado={false}
      onTexto={onTexto}
      onPedirAceptacion={vi.fn()}
    />
  );
  fireEvent.click(screen.getByRole('button'));
  const voz = Voz.actual;
  expect(voz.interimResults).toBe(false);
  expect(screen.getByRole('status')).toHaveTextContent('Micrófono activo');
  expect(screen.getByRole('button')).toHaveClass('bg-salvia-suave');
  act(() => {
    voz.onresult({
      resultIndex: 0,
      results: [
        { isFinal: true, 0: { transcript: 'Frase completa' } },
        { isFinal: false, 0: { transcript: 'Texto provisional' } },
      ],
    });
    voz.onerror({ error });
  });
  expect(onTexto.mock.calls).toEqual([['Frase completa']]);
  expect(screen.getByRole('alert')).toHaveTextContent(salida);
  expect(screen.getByRole('button')).toHaveAttribute('aria-pressed', 'false');
});

it('explica un fallo al iniciar el dictado', () => {
  vi.stubGlobal(
    'SpeechRecognition',
    class {
      start() {
        throw new Error();
      }
    }
  );
  localStorage.setItem('psysim:dictado-aceptado:v1:cuenta', '1');
  render(
    <BotonDictado
      cuentaId="cuenta"
      deshabilitado={false}
      onTexto={vi.fn()}
      onPedirAceptacion={vi.fn()}
    />
  );
  fireEvent.click(screen.getByRole('button'));
  expect(screen.getByRole('alert')).toHaveTextContent(/Inténtalo de nuevo/);
});
