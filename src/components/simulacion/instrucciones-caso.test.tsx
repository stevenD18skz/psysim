import { renderHook, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { consultarPlazoSalida } from '@/app/(protected)/simulacion/plazo-salida';
import { comenzarSesion } from '@/lib/escenarios/actions';
import { formatearHora } from '@/lib/fechas';
import { leerPrivacidadAceptada, recordarPrivacidadAceptada } from '@/lib/privacidad';
import { AppStoreProvider, useAppStoreApi } from '@/store/app-store-provider';

import { SESION_ACTIVA } from '../../../test/fixtures';

import { InstruccionesCaso } from './instrucciones-caso';

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
  unstable_rethrow: vi.fn(),
}));
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));
vi.mock('@/app/(protected)/simulacion/plazo-salida', () => ({ consultarPlazoSalida: vi.fn() }));
vi.mock('@/lib/escenarios/actions', () => ({ comenzarSesion: vi.fn() }));

const SESION = { ...SESION_ACTIVA, comenzada: false };
const INICIO = '2026-10-20T15:00:00.000Z';
const VENCE = new Date('2026-10-20T15:18:00.000Z');
const CUENTA = 'estudiante-de-prueba';

function montar(segundosParaCierre: number | null = null, sesion = SESION) {
  const envoltorio = ({ children }: { children: React.ReactNode }) => (
    <AppStoreProvider estadoInicial={{ sesion: { activa: sesion } }}>
      <InstruccionesCaso
        sesion={sesion}
        segundosParaCierre={segundosParaCierre}
        aceptadaAntes={leerPrivacidadAceptada(CUENTA)}
        onAceptarPrivacidad={() => recordarPrivacidadAceptada(CUENTA)}
      />
      {children}
    </AppStoreProvider>
  );
  return renderHook(() => useAppStoreApi(), { wrapper: envoltorio }).result;
}

describe('InstruccionesCaso (HU-23)', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.mocked(comenzarSesion).mockResolvedValue({ ok: true, datos: { inicio: INICIO } });
    vi.mocked(consultarPlazoSalida).mockResolvedValue({ vence: VENCE, motivo: 'consulta' });
  });

  describe('T01/T02: contenido del caso y del estudiante', () => {
    it('es un diálogo con el título del caso como nombre', () => {
      montar();
      expect(screen.getByRole('dialog', { name: /Duelo y pérdida/ })).toBeInTheDocument();
    });

    it('muestra la competencia, los objetivos, la descripción y el paciente', () => {
      montar();
      expect(screen.getByText('Competencia que practicarás')).toBeInTheDocument();
      expect(screen.getByText('Empatía y validación emocional')).toBeInTheDocument();
      expect(screen.getByText('Objetivos de esta práctica')).toBeInTheDocument();
      expect(screen.getByText('Caso de prueba.')).toBeInTheDocument();
      expect(screen.getByText('Marta Lucía')).toBeInTheDocument();
      expect(screen.getByText('58 años')).toBeInTheDocument();
      expect(screen.getByText('Viuda reciente.')).toBeInTheDocument();
    });

    it('muestra con qué nombre y código practica el estudiante', () => {
      montar();
      expect(screen.getByText('Ana María Pérez')).toBeInTheDocument();
      expect(screen.getByText('202012345')).toBeInTheDocument();
    });

    it('explica las reglas de la práctica, incluido que no se puede reanudar', () => {
      montar();
      const reglas = screen.getByRole('region', { name: 'Contenido de las instrucciones' });
      expect(within(reglas).getByText(/Conversas con una IA/)).toBeInTheDocument();
      expect(within(reglas).getByText(/no se puede reanudar/)).toBeInTheDocument();
      expect(within(reglas).getByText(/10 minutos sin actividad/)).toBeInTheDocument();
    });

    it('muestra el aviso de contenido del caso con la salida «Ahora no»', () => {
      montar();
      expect(screen.getByText('De qué trata este caso')).toBeInTheDocument();
      expect(screen.getByText(/puedes elegir/)).toHaveTextContent(
        'puedes elegir Ahora no y hablarlo con tu docente'
      );
    });

    it('los controles salen desplegados la primera vez', () => {
      montar();
      expect(screen.getByRole('button', { name: /Controles y herramientas/ })).toHaveAttribute(
        'aria-expanded',
        'true'
      );
    });

    it('y plegados después de haber empezado una práctica', () => {
      localStorage.setItem('psysim:guia-sesion-vista', '1');
      montar();
      expect(screen.getByRole('button', { name: /Controles y herramientas/ })).toHaveAttribute(
        'aria-expanded',
        'false'
      );
    });

    it('avisa de la inactividad dentro del diálogo, sin abrir otro modal', () => {
      montar(42);
      expect(screen.getByText(/42 s/)).toBeInTheDocument();
      expect(screen.getAllByRole('dialog')).toHaveLength(1);
    });
  });

  describe('tiempo de consulta (preparación previa, INACSL)', () => {
    it('dice cuánto dura la consulta y que el estudiante la cierra antes de terminar', () => {
      montar(null, { ...SESION, consulta: { duracionS: 20 * 60, transcurridoS: null } });
      const regla = screen.getByText(/La consulta dura 20 minutos desde tu primera intervención/);
      expect(regla).toHaveTextContent('Te avisamos cuando queden 3 minutos');
      expect(regla).toHaveTextContent('Ciérrala tú');
      expect(regla).toHaveTextContent('tienes 5 minutos más para cerrar');
      expect(within(regla).getByText('Terminar práctica')).toBeInTheDocument();
    });

    it('si no se pudo leer el tiempo, no promete una duración', () => {
      montar(null, { ...SESION, consulta: null });
      expect(screen.queryByText(/La consulta dura/)).not.toBeInTheDocument();
    });
  });

  describe('T03: acciones y transición al inicio', () => {
    it('no se puede empezar sin aceptar el aviso de privacidad', async () => {
      montar();
      const empezar = screen.getByRole('button', { name: 'Empezar la práctica' });
      expect(empezar).toBeDisabled();
      expect(empezar).toHaveAttribute('title', 'Marca la casilla de privacidad para empezar.');

      await userEvent.click(screen.getByRole('checkbox', { name: /Leí el aviso de privacidad/ }));
      expect(empezar).toBeEnabled();
      expect(empezar).not.toHaveAttribute('title');
    });

    it('la casilla de privacidad está en el pie, junto al botón, y no dentro del texto que se desplaza', () => {
      montar();
      const casilla = screen.getByRole('checkbox', { name: /Leí el aviso de privacidad/ });
      const texto = screen.getByRole('region', { name: 'Contenido de las instrucciones' });
      expect(texto).not.toContainElement(casilla);
      const empezar = screen.getByRole('button', { name: 'Empezar la práctica' });
      expect(casilla.closest('[data-slot="dialog-footer"]')).toBe(
        empezar.closest('[data-slot="dialog-footer"]')
      );
    });

    it('enlaza el aviso de privacidad en otra pestaña', () => {
      montar();
      const enlace = screen.getByRole('link', { name: /Leer el aviso de privacidad/ });
      expect(enlace).toHaveAttribute('href', '/privacidad');
      expect(enlace).toHaveAttribute('target', '_blank');
      expect(enlace).toHaveAttribute('rel', expect.stringContaining('noopener'));
    });

    it('«Empezar la práctica» comienza la sesión y fija la hora de inicio de la base de datos', async () => {
      const store = montar();
      await userEvent.click(screen.getByRole('checkbox', { name: /Leí el aviso de privacidad/ }));
      await userEvent.click(screen.getByRole('button', { name: 'Empezar la práctica' }));

      expect(comenzarSesion).toHaveBeenCalledWith({ sesionId: SESION.id });
      expect(store.current.getState().sesion.activa).toMatchObject({
        comenzada: true,
        inicio: INICIO,
      });
    });

    it('recuerda la aceptación: la próxima vez ya no pide marcar la casilla', async () => {
      montar();
      await userEvent.click(screen.getByRole('checkbox', { name: /Leí el aviso de privacidad/ }));
      await userEvent.click(screen.getByRole('button', { name: 'Empezar la práctica' }));
      expect(leerPrivacidadAceptada(CUENTA)).not.toBeNull();
      expect(leerPrivacidadAceptada('otra-cuenta')).toBeNull();
    });

    it('con la privacidad ya aceptada se puede empezar directamente', () => {
      recordarPrivacidadAceptada(CUENTA);
      montar();
      expect(screen.queryByRole('checkbox', { name: /Leí el aviso/ })).toBeNull();
      expect(screen.getByText(/Aceptaste el aviso de privacidad/)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Empezar la práctica' })).toBeEnabled();
    });

    it('pide aceptar el aviso vigente para retomar, sin volver a empezar', async () => {
      localStorage.setItem('psysim:privacidad-aceptada', '2026-10-01T10:00:00.000Z');
      montar(null, { ...SESION, comenzada: true });

      const continuar = screen.getByRole('button', { name: 'Continuar la práctica' });
      const aviso = screen.getByRole('checkbox', { name: /orquestador.*Google Gemini/i });
      expect(continuar).toBeDisabled();
      await userEvent.click(aviso);
      await userEvent.click(continuar);

      expect(leerPrivacidadAceptada(CUENTA)).not.toBeNull();
      expect(comenzarSesion).not.toHaveBeenCalled();
    });

    it('si no se puede comenzar avisa y la práctica no empieza', async () => {
      // El motivo lo da el servidor: sin conexión o, con el tope activo, el consultorio ocupado.
      const motivo =
        'El consultorio está ocupado. Hay 4 prácticas en curso; inténtalo en unos minutos.';
      vi.mocked(comenzarSesion).mockResolvedValue({ ok: false, error: motivo });
      const store = montar();
      await userEvent.click(screen.getByRole('checkbox', { name: /Leí el aviso de privacidad/ }));
      await userEvent.click(screen.getByRole('button', { name: 'Empezar la práctica' }));

      expect(toast.error).toHaveBeenCalledWith(motivo);
      expect(store.current.getState().sesion.activa?.comenzada).toBe(false);
    });

    it('«Ahora no» dice el plazo del servidor y lleva a Mis prácticas', async () => {
      montar();
      await userEvent.click(screen.getByRole('button', { name: 'Ahora no' }));

      const confirmacion = screen.getByRole('alertdialog', { name: '¿Dejarla para después?' });
      // A quien retoma con la consulta casi gastada no se le prometen 10 minutos.
      expect(await within(confirmacion).findByText(/Vuelve desde Mis prácticas/)).toHaveTextContent(
        `antes de las ${formatearHora(VENCE).replace(/\s/g, ' ')} A esa hora termina el margen de cierre de la consulta.`
      );
      expect(consultarPlazoSalida).toHaveBeenCalledWith({ sesionId: SESION.id });

      await userEvent.click(
        within(confirmacion).getByRole('button', { name: 'Ir a Mis prácticas' })
      );
      expect(push).toHaveBeenCalledWith('/practicas');
      expect(comenzarSesion).not.toHaveBeenCalled();
    });

    it('«Ahora no» no promete una hora si no se pudo comprobar', async () => {
      vi.mocked(consultarPlazoSalida).mockRejectedValue(new Error('sin red'));
      montar();
      await userEvent.click(screen.getByRole('button', { name: 'Ahora no' }));
      const confirmacion = screen.getByRole('alertdialog', { name: '¿Dejarla para después?' });
      expect(
        await within(confirmacion).findByText(/No pudimos comprobar cuánto tiempo queda/)
      ).toBeInTheDocument();
      expect(confirmacion).not.toHaveTextContent(/antes de las/);
    });

    it('«Seguir leyendo» cierra la confirmación sin salir', async () => {
      montar();
      await userEvent.click(screen.getByRole('button', { name: 'Ahora no' }));
      await userEvent.click(screen.getByRole('button', { name: 'Seguir leyendo' }));

      expect(screen.queryByRole('alertdialog')).toBeNull();
      expect(push).not.toHaveBeenCalled();
    });

    it('Escape no cierra las instrucciones: ofrece la salida con confirmación', async () => {
      montar();
      await userEvent.keyboard('{Escape}');
      expect(screen.getByRole('alertdialog', { name: '¿Dejarla para después?' })).toBeVisible();
      expect(comenzarSesion).not.toHaveBeenCalled();
    });
  });
});
