'use client';

import { FileText, NotebookPen, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';

import { CodigoCaso } from '@/components/casos/codigo-caso';
import { AvatarPaciente } from '@/components/pacientes/avatar-paciente';
import { Button } from '@/components/ui/button';
import { CONSULTORIOS } from '@/lib/casos/opciones';
import { CLAVE_CUENTA_ACTIVA } from '@/lib/datos-locales';
import { avatarDeEscena } from '@/lib/pacientes/avatar';
import { cn } from '@/lib/utils';
import { type SesionActiva } from '@/types';

/*
 * Herramientas que un terapeuta tiene a mano en consulta: la hoja de remisión del caso (lo que se
 * sabe antes de entrar) y una libreta para tomar notas mientras escucha. Son paneles flotantes,
 * no modales: se consultan sin salir de la conversación ni tapar al paciente.
 */

export type Herramienta = 'remision' | 'notas';

export const HERRAMIENTAS_CERRADAS: Record<Herramienta, boolean> = {
  remision: false,
  notas: false,
};

export const idBotonHerramienta = (herramienta: Herramienta) => `boton-${herramienta}`;

/** Botón del HUD que abre o cierra una herramienta. */
export function BotonHerramienta({
  herramienta,
  abierta,
  onAlternar,
}: {
  herramienta: Herramienta;
  abierta: boolean;
  onAlternar: () => void;
}) {
  const Icono = herramienta === 'remision' ? FileText : NotebookPen;
  const etiqueta = herramienta === 'remision' ? 'Hoja de remisión' : 'Mis notas';
  return (
    <Button
      id={idBotonHerramienta(herramienta)}
      type="button"
      variant="outline"
      size="sm"
      className={cn(
        'pointer-events-auto bg-card/90 backdrop-blur',
        abierta && 'border-nogal bg-nogal text-lino hover:bg-nogal/90 hover:text-lino'
      )}
      title={etiqueta}
      aria-pressed={abierta}
      onClick={onAlternar}
    >
      <Icono aria-hidden />
      <span className="hidden xl:inline">{etiqueta}</span>
      <span className="sr-only xl:hidden">{etiqueta}</span>
    </Button>
  );
}

interface PanelProps {
  titulo: string;
  lado: 'izquierda' | 'derecha';
  /** Con la conversación abierta, el panel no baja hasta el chat. */
  conversando: boolean;
  /** Borde inferior de los botones de la barra (px): en una ventana estrecha ocupan dos filas. */
  bajoBarra?: number;
  onCerrar: () => void;
  children: React.ReactNode;
}

/** Separación con la barra en escritorio, donde los botones caben en una fila. */
const ARRIBA_MINIMO = 68;

/** Hoja de papel flotante junto al borde de la pantalla. Escape la cierra. */
function PanelFlotante({
  titulo,
  lado,
  conversando,
  bajoBarra = 0,
  onCerrar,
  children,
}: PanelProps) {
  const id = useId();
  const hoja = useRef<HTMLElement>(null);
  const arriba = Math.max(ARRIBA_MINIMO, bajoBarra + 12);

  // Quien la abre sigue en ella con el teclado (y Escape la cierra). La libreta ya enfocó su campo.
  useEffect(() => {
    if (!hoja.current?.contains(document.activeElement)) {
      hoja.current?.focus({ preventScroll: true });
    }
  }, []);

  return (
    <section
      ref={hoja}
      tabIndex={-1}
      aria-labelledby={id}
      style={{
        top: arriba,
        maxHeight: `calc(${conversando ? '56dvh' : '100dvh'} - ${arriba}px - 1.75rem)`,
      }}
      onKeyDown={evento => {
        if (evento.key === 'Escape') {
          evento.stopPropagation();
          onCerrar();
        }
      }}
      className={cn(
        'pointer-events-auto absolute z-30 flex w-[min(20rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-xl border border-nogal/20 bg-lino text-foreground shadow-[0_18px_40px_-18px_rgb(29_20_14/0.6)] outline-hidden motion-safe:animate-in motion-safe:fade-in-0',
        lado === 'izquierda'
          ? 'left-4 motion-safe:slide-in-from-left-4'
          : 'right-4 motion-safe:slide-in-from-right-4'
      )}
    >
      <header className="flex items-center gap-2 border-b border-nogal/15 px-4 py-2.5">
        <h2 id={id} className="text-sm font-bold">
          {titulo}
        </h2>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="ml-auto"
          onClick={onCerrar}
          aria-label={`Cerrar ${titulo.toLowerCase()}`}
        >
          <X aria-hidden />
        </Button>
      </header>
      {children}
    </section>
  );
}

/**
 * Hoja de remisión: el mismo resumen del caso que se leyó en las instrucciones, para releerlo
 * durante la consulta (en la vida real el terapeuta tiene la ficha de admisión a mano).
 */
export function HojaRemision({
  sesion,
  conversando,
  bajoBarra,
  onCerrar,
}: {
  sesion: SesionActiva;
  conversando: boolean;
  bajoBarra?: number;
  onCerrar: () => void;
}) {
  const { escenario, npc } = sesion;
  const consultorio = CONSULTORIOS.find(c => c.ruta === escenario.configuracion3d);
  return (
    <PanelFlotante
      titulo="Hoja de remisión"
      lado="izquierda"
      conversando={conversando}
      bajoBarra={bajoBarra}
      onCerrar={onCerrar}
    >
      <div className="flex flex-col gap-4 overflow-y-auto px-4 py-4 text-sm">
        {/* El vano de la puerta enmarca al paciente, como en las instrucciones. Va al lado de los
            datos para que el motivo de consulta se lea sin desplazarse. */}
        <div className="flex items-start gap-3">
          <span className="flex h-20 w-16 shrink-0 items-end justify-center overflow-hidden rounded-t-full border-[3px] border-laton bg-terracota-suave">
            <AvatarPaciente
              src={avatarDeEscena(escenario.configuracion3d)}
              nombre={npc.nombre}
              className="size-full rounded-none text-xl"
            />
          </span>
          <dl className="grid min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1">
            <dt className="text-muted-foreground">Paciente</dt>
            <dd className="font-semibold text-terracota">{npc.nombre}</dd>
            <dt className="text-muted-foreground">Edad</dt>
            <dd>{npc.edad} años</dd>
            <dt className="text-muted-foreground">Caso</dt>
            <dd>
              <CodigoCaso codigo={escenario.codigo} className="font-mono text-xs" /> ·{' '}
              {escenario.titulo}
            </dd>
            {consultorio && (
              <>
                <dt className="text-muted-foreground">Lugar</dt>
                <dd>{consultorio.nombre}</dd>
              </>
            )}
          </dl>
        </div>
        <div className="flex flex-col gap-1 border-t border-nogal/15 pt-3">
          <p className="text-xs font-semibold tracking-[0.06em] text-muted-foreground uppercase ancho-condensado">
            Motivo de consulta
          </p>
          <p className="leading-relaxed text-pretty">{escenario.descripcion}</p>
        </div>
        <div className="flex flex-col gap-1 border-t border-nogal/15 pt-3">
          <p className="text-xs font-semibold tracking-[0.06em] text-muted-foreground uppercase ancho-condensado">
            Lo que sabes antes de entrar
          </p>
          <p className="leading-relaxed text-pretty">{npc.perfilClinico}</p>
        </div>
        <div className="flex flex-col gap-1 border-t border-nogal/15 pt-3">
          <p className="text-xs font-semibold tracking-[0.06em] text-muted-foreground uppercase ancho-condensado">
            Competencia que practicas
          </p>
          <p className="font-semibold">{escenario.competenciaCentral}</p>
        </div>
      </div>
    </PanelFlotante>
  );
}

function leerNotas(clave: string): string {
  try {
    return localStorage.getItem(clave) ?? '';
  } catch {
    return '';
  }
}

/**
 * Libreta del estudiante: notas privadas mientras escucha (palabras clave, hipótesis, lo que
 * quiere retomar). Se guardan solo en este navegador; el docente no las ve.
 */
export function LibretaNotas({
  cuentaId,
  sesionId,
  conversando,
  bajoBarra,
  onCerrar,
}: {
  cuentaId: string;
  sesionId: string;
  conversando: boolean;
  bajoBarra?: number;
  onCerrar: () => void;
}) {
  const id = useId();
  const clave = `psysim:notas:${cuentaId}:${sesionId}`;
  const [notas, setNotas] = useState(() => leerNotas(clave));
  const campo = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    campo.current?.focus();
  }, []);

  // Guardar en el propio cambio evita perder la última frase al desmontar y evita que
  // una escritura diferida reponga las notas después de olvidarDatosDeLaCuenta().
  const escribir = (texto: string) => {
    setNotas(texto);
    try {
      const cuentaActiva = localStorage.getItem(CLAVE_CUENTA_ACTIVA);
      if (cuentaActiva && cuentaActiva !== cuentaId) return;
      if (texto) localStorage.setItem(clave, texto);
      else localStorage.removeItem(clave);
    } catch {
      // Sin almacenamiento: las notas duran mientras la libreta esté abierta.
    }
  };

  return (
    <PanelFlotante
      titulo="Mis notas"
      lado="derecha"
      conversando={conversando}
      bajoBarra={bajoBarra}
      onCerrar={onCerrar}
    >
      <div className="flex min-h-0 flex-1 flex-col gap-2 p-3">
        <label htmlFor={id} className="sr-only">
          Mis notas de la consulta
        </label>
        <textarea
          ref={campo}
          id={id}
          value={notas}
          onChange={evento => escribir(evento.target.value)}
          placeholder="Palabras clave, lo que quieres retomar, tus hipótesis…"
          className="h-48 min-h-0 flex-auto resize-none rounded-md bg-[repeating-linear-gradient(to_bottom,transparent_0,transparent_1.45rem,rgb(58_36_24/0.12)_1.45rem,rgb(58_36_24/0.12)_1.5rem)] bg-local px-1 text-sm leading-6 outline-hidden placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
        />
        <p className="text-xs text-muted-foreground">
          Solo se guardan en este navegador. Tu docente no las ve.
        </p>
      </div>
    </PanelFlotante>
  );
}
