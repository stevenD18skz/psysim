import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { enviarMensaje } from '@/lib/conversacion/enviar-mensaje';
import { AppStoreProvider, useAppStoreApi } from '@/store/app-store-provider';

import { SESION_ACTIVA } from '../../../test/fixtures';

import { ConversationPanel } from './conversation-panel';

vi.mock('@/lib/escenarios/actions', () => ({ reformularIntervencion: vi.fn() }));

const INICIO =
  'La verdad es que llevo varios días sin poder dormir bien y me cuesta concentrarme. ';
const RESTO = 'Siento que tengo muchas cosas pendientes y no sé por dónde empezar.';

let reloj = 0;
let siguienteCuadro = 0;
const cuadros = new Map<number, FrameRequestCallback>();
const scrollOriginal = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollIntoView');

beforeEach(() => {
  reloj = 0;
  siguienteCuadro = 0;
  cuadros.clear();
  vi.spyOn(performance, 'now').mockImplementation(() => reloj);
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    cuadros.set(++siguienteCuadro, callback);
    return siguienteCuadro;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => cuadros.delete(id));
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
    configurable: true,
    value: vi.fn(),
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  if (scrollOriginal)
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', scrollOriginal);
  else Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
});

function avanzar(ms: number) {
  act(() => {
    reloj += ms;
    const pendientes = [...cuadros.values()];
    cuadros.clear();
    for (const callback of pendientes) callback(reloj);
  });
}

function montar() {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <AppStoreProvider>
      <ConversationPanel onFinalizar={vi.fn()} finalizando={false} onContinuar={vi.fn()} />
      {children}
    </AppStoreProvider>
  );
  const { result } = renderHook(() => useAppStoreApi(), { wrapper });
  act(() => {
    result.current.getState().sesion.iniciar(SESION_ACTIVA);
    result.current.getState().npc.actualizarEstadoNPC('esperando_input');
  });
  return result.current;
}

describe('escritura del paciente en el panel', () => {
  it('continúa desde el texto visible cuando el servidor guarda una respuesta por partes', async () => {
    const store = montar();
    let controlador!: ReadableStreamDefaultController<Uint8Array>;
    const cuerpo = new ReadableStream<Uint8Array>({
      start: c => {
        controlador = c;
      },
    });
    const hacerFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(cuerpo, {
        headers: { 'Content-Type': 'text/event-stream' },
      })
    );
    const codificador = new TextEncoder();
    const emitir = async (tipo: string, datos: object) => {
      await act(async () => {
        controlador.enqueue(
          codificador.encode(`event: ${tipo}\ndata: ${JSON.stringify(datos)}\n\n`)
        );
      });
    };
    let envio!: ReturnType<typeof enviarMensaje>;
    await act(async () => {
      envio = enviarMensaje(store, 'Hola', { fetch: hacerFetch });
    });
    await emitir('fragmento', { texto: INICIO });
    avanzar(1000);
    const historial = screen.getByLabelText('Historial de la conversación');
    const burbuja = historial.querySelector('[data-remitente="npc"]')!;
    const parrafo = burbuja.querySelector('p')!;
    const yaVisible = parrafo.textContent!;
    expect(yaVisible.length).toBeGreaterThan(10);
    expect(yaVisible.length).toBeLessThan(INICIO.length);

    await emitir('fragmento', { texto: RESTO });
    avanzar(500);
    const antesDeGuardar = parrafo.textContent!;
    expect(antesDeGuardar.startsWith(yaVisible)).toBe(true);
    const idTemporal = store.getState().conversacion.mensajes.at(-1)!.id;
    await emitir('fin', {
      respuesta: {
        respuesta_npc: INICIO + RESTO,
        timestamp_respuesta: '2026-11-16T15:00:00.000Z',
        tokens_entrada: 100,
        tokens_salida: 30,
        id_mensaje_estudiante: '11111111-1111-4111-8111-111111111111',
        id_mensaje_npc: '22222222-2222-4222-8222-222222222222',
        cierre: null,
      },
    });
    expect(await envio).toEqual({ ok: true });
    expect(store.getState().conversacion.mensajes.at(-1)!.id).not.toBe(idTemporal);
    // Guardar cambia el id de la BD, pero no debe desmontar la burbuja ni borrar su progreso.
    expect(historial.querySelector('[data-remitente="npc"]')).toBe(burbuja);
    expect(parrafo.textContent).toBe(antesDeGuardar);
    avanzar(200);
    expect(parrafo.textContent!.startsWith(antesDeGuardar)).toBe(true);
    avanzar(5000);
    expect(parrafo.textContent).toBe(INICIO + RESTO);
    expect(historial.querySelectorAll('[data-remitente="npc"]')).toHaveLength(1);
    expect(store.getState().npc.estado).toBe('esperando_input');
    expect(hacerFetch).toHaveBeenCalledOnce();
  });
});

describe('lectura, borrador y foco de la conversación', () => {
  it.each(['libreta', 'ajustes', 'diálogo'])(
    'al terminar una respuesta respeta el foco de %s',
    lugar => {
      const store = montar();
      expect(screen.getByRole('textbox')).toHaveFocus();
      const { getByLabelText } = render(
        <div role={lugar === 'diálogo' ? 'dialog' : undefined}>
          {lugar === 'libreta' ? <textarea aria-label={lugar} /> : <button aria-label={lugar} />}
        </div>
      );
      const externo = getByLabelText(lugar);
      act(() => {
        store.getState().npc.actualizarEstadoNPC('procesando');
      });
      externo.focus();
      act(() => {
        store.getState().npc.actualizarEstadoNPC('respondiendo');
      });
      act(() => {
        store.getState().npc.actualizarEstadoNPC('esperando_input');
      });
      expect(externo).toHaveFocus();
    }
  );

  it('conserva el borrador en memoria al explorar y volver', () => {
    const panel = (visible: boolean) => (
      <AppStoreProvider>
        <ConversationPanel
          visible={visible}
          onFinalizar={vi.fn()}
          finalizando={false}
          onContinuar={vi.fn()}
        />
      </AppStoreProvider>
    );
    const vista = render(panel(true));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Borrador sin enviar' } });
    vista.rerender(panel(false));
    expect(screen.queryByRole('textbox')).toBeNull();
    vista.rerender(panel(true));
    expect(screen.getByRole('textbox')).toHaveValue('Borrador sin enviar');
  });

  it('respeta la relectura durante la respuesta progresiva hasta solicitar el último mensaje', () => {
    const store = montar();
    const lista = screen.getByRole('list');
    Object.defineProperties(lista, { scrollHeight: { value: 800 }, clientHeight: { value: 200 } });
    act(() => {
      store.getState().npc.actualizarEstadoNPC('procesando');
      store.getState().conversacion.agregarMensaje({
        id: 'respuesta',
        remitente: 'npc',
        contenido: INICIO,
        timestamp: SESION_ACTIVA.inicio,
      });
      store.getState().npc.actualizarEstadoNPC('respondiendo');
    });
    lista.scrollTop = 120;
    fireEvent.scroll(lista);
    avanzar(500);
    expect(lista.scrollTop).toBe(120);
    avanzar(5000);
    expect(lista.scrollTop).toBe(120);
    fireEvent.click(screen.getByRole('button', { name: 'Ir al último mensaje' }));
    expect(lista.scrollTop).toBe(800);
    expect(lista).toHaveFocus();
  });

  it('contiene el foco en la confirmación y lo devuelve al cancelar con Escape', async () => {
    const store = montar();
    const usuario = userEvent.setup();
    act(() => {
      store.getState().conversacion.agregarMensaje({
        id: 'origen',
        remitente: 'estudiante',
        contenido: 'Ejemplo',
        timestamp: SESION_ACTIVA.inicio,
      });
    });
    const origen = screen.getByRole('button', { name: 'Ensayar otra respuesta' });
    await usuario.click(origen);
    const seguir = screen.getByRole('button', { name: 'Seguir como estaba' });
    expect(seguir).toHaveFocus();
    await usuario.tab({ shift: true });
    expect(screen.getByRole('button', { name: 'Volver y reformular' })).toHaveFocus();
    await usuario.tab();
    expect(seguir).toHaveFocus();
    await usuario.keyboard('{Escape}');
    await waitFor(() => expect(origen).toHaveFocus());
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('un cierre vuelve a mostrar la conversación plegada', () => {
    const store = montar();
    fireEvent.click(screen.getByRole('button', { name: 'Plegar conversación' }));
    expect(screen.getByRole('button', { name: 'Mostrar conversación' })).toHaveAttribute(
      'aria-expanded',
      'false'
    );
    act(() => store.getState().conversacion.establecerCierre('tiempo'));
    expect(screen.getByTestId('aviso-cierre')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Plegar conversación' })).toBeNull();
  });

  it('al fallar una respuesta se abre el panel y la confirmación de terminar permite volver', async () => {
    const store = montar();
    const usuario = userEvent.setup();
    act(() => {
      store.getState().npc.actualizarEstadoNPC('procesando');
    });
    await usuario.click(screen.getByRole('button', { name: 'Plegar conversación' }));
    act(() => {
      store.getState().npc.actualizarEstadoNPC('error_comunicacion');
    });
    expect(screen.getByRole('button', { name: 'Reintentar' })).toHaveFocus();
    await usuario.click(screen.getByRole('button', { name: 'Terminar práctica' }));
    expect(screen.getByRole('button', { name: 'Volver' })).toHaveFocus();
    await usuario.keyboard('{Escape}');
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Terminar práctica' })).toHaveFocus()
    );
  });
});
