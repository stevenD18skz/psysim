'use client';

import { Clock, Hourglass, UserRound } from 'lucide-react';
import { useEffect, useState } from 'react';

import { CodigoCaso } from '@/components/casos/codigo-caso';
import { ETIQUETA_ESTADO_HUD } from '@/lib/conversacion/estados-npc';
import { formatearDuracion } from '@/lib/conversacion/resumen';
import { enMinutos, minutosRestantes, TEXTO_TIEMPO } from '@/lib/sesiones/tiempo-consulta';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store/app-store-provider';
import { type SesionActiva } from '@/types';

import { useTiempoConsulta } from './use-tiempo-consulta';

/**
 * Cronómetro de la sesión. Aislado para que el tic de cada segundo no re-renderice el resto.
 * Al finalizar la sesión se detiene y muestra la duración calculada por la base de datos.
 */
function Cronometro({
  inicio,
  comenzada,
  duracionFinal,
}: {
  inicio: string;
  comenzada: boolean;
  duracionFinal?: number;
}) {
  const [ahora, setAhora] = useState<number | null>(null);
  const detenido = duracionFinal !== undefined || !comenzada;

  useEffect(() => {
    if (detenido) return;
    const actualizar = () => setAhora(Date.now());
    const primero = requestAnimationFrame(actualizar);
    const intervalo = setInterval(actualizar, 1000);
    return () => {
      cancelAnimationFrame(primero);
      clearInterval(intervalo);
    };
  }, [detenido]);

  // HU-23: el tiempo empieza cuando el estudiante confirma las instrucciones del caso.
  if (!comenzada) return <span className="tabular-nums">Sin iniciar</span>;
  if (duracionFinal !== undefined) {
    return (
      <time className="tabular-nums" aria-label="Duración total de la práctica">
        {formatearDuracion(duracionFinal)}
      </time>
    );
  }
  if (ahora === null) return <span className="tabular-nums">--:--</span>;
  return (
    <time className="tabular-nums" aria-label="Tiempo de práctica">
      {formatearDuracion((ahora - new Date(inicio).getTime()) / 1000)}
    </time>
  );
}

const restante = (minutos: number) =>
  `${minutos === 1 ? 'Queda' : 'Quedan'} ${enMinutos(minutos)} de consulta`;

/**
 * Tiempo de consulta, discreto: cuántos minutos quedan, el aviso de los 3 minutos finales y, al
 * cumplirse, la invitación a cerrar. Sin rojo, sin segundos y sin parpadeos: el estudiante encuadra
 * el tiempo como en una consulta real, no corre contra un reloj. El lector de pantalla solo
 * anuncia los cambios de fase, no cada minuto.
 */
export function IndicadorConsulta({
  compacto = false,
  soloAvisos = false,
}: {
  compacto?: boolean;
  soloAvisos?: boolean;
}) {
  const tiempo = useTiempoConsulta();
  if (!tiempo || tiempo.fase === 'vencida') return null;

  const { fase } = tiempo;
  const texto =
    fase === 'sin_iniciar'
      ? `Consulta de ${enMinutos(Math.round(tiempo.duracionS / 60))}`
      : fase === 'cumplida'
        ? TEXTO_TIEMPO.cumplida
        : fase === 'por_terminar'
          ? restante(minutosRestantes(tiempo))
          : compacto
            ? `${minutosRestantes(tiempo)} min`
            : restante(minutosRestantes(tiempo));
  const destacado = fase === 'por_terminar' || fase === 'cumplida';
  const anuncio =
    fase === 'por_terminar'
      ? minutosRestantes(tiempo) === 3
        ? TEXTO_TIEMPO.porTerminar
        : 'Quedan menos de 3 minutos de consulta'
      : fase === 'cumplida'
        ? texto
        : '';

  return (
    <span
      data-testid="tiempo-consulta"
      data-fase={fase}
      className={cn(
        'flex items-center gap-1.5 tabular-nums',
        destacado && 'font-medium text-foreground motion-safe:animate-in motion-safe:fade-in-0',
        soloAvisos &&
          (destacado
            ? 'rounded-lg bg-ambar-suave px-3 py-2 text-sm text-ambar shadow-md'
            : 'sr-only')
      )}
    >
      {(!soloAvisos || destacado) && (
        <>
          <Hourglass className="size-3.5 shrink-0" aria-hidden />
          <span aria-hidden={anuncio !== ''}>{texto}</span>
        </>
      )}
      <span role="status" className="sr-only">
        {anuncio}
      </span>
    </span>
  );
}

/**
 * HU-17 · T02 — Estado del paciente en palabras («Escuchando», «Pensando…»). Aislado para que los
 * cambios de estado no re-rendericen el resto del HUD. `role="status"` lo anuncia a los lectores
 * de pantalla sin interrumpir.
 */
function EstadoPaciente() {
  const estado = useAppStore(state => state.npc.estado);
  return (
    <span role="status" data-testid="estado-npc-hud" className="flex items-center gap-1.5">
      <span
        aria-hidden
        className={cn(
          'size-2 rounded-full',
          estado === 'error_comunicacion' ? 'bg-destructive' : 'bg-salvia',
          estado === 'procesando' && 'motion-safe:animate-pulse'
        )}
      />
      {ETIQUETA_ESTADO_HUD[estado]}
    </span>
  );
}

/**
 * Tarjeta superpuesta con los datos de la práctica: el caso, el paciente y el tiempo de práctica
 * (pequeño, sin protagonismo). Mientras se conversa se reduce a una píldora para que el paciente
 * sea el centro.
 */
export function HudSesion({
  sesion,
  duracionFinalSegundos,
  compacto = false,
}: {
  sesion: SesionActiva;
  duracionFinalSegundos?: number;
  compacto?: boolean;
}) {
  const cronometro = (
    <Cronometro
      inicio={sesion.inicio}
      comenzada={sesion.comenzada}
      duracionFinal={duracionFinalSegundos}
    />
  );

  if (compacto) {
    return (
      <aside
        aria-label="Datos de la práctica"
        className="pointer-events-auto flex min-w-0 items-center gap-2 rounded-full border bg-card/90 py-1.5 pr-3.5 pl-3 text-sm shadow-md backdrop-blur"
      >
        <CodigoCaso
          codigo={sesion.escenario.codigo}
          className="font-mono text-xs font-medium text-muted-foreground"
        />
        <h1 className="max-w-48 truncate font-semibold" title={sesion.escenario.titulo}>
          {sesion.escenario.titulo}
        </h1>
        <span aria-hidden className="text-muted-foreground">
          ·
        </span>
        <span className="text-xs text-muted-foreground">{cronometro}</span>
        {duracionFinalSegundos === undefined && (
          <span className="shrink-0 text-xs text-muted-foreground">
            <IndicadorConsulta compacto />
          </span>
        )}
      </aside>
    );
  }

  return (
    <aside
      aria-label="Datos de la práctica"
      className="pointer-events-auto flex max-w-xs flex-col gap-2 rounded-2xl border bg-card/90 p-4 text-sm shadow-lg backdrop-blur"
    >
      <div className="flex items-baseline gap-2">
        <CodigoCaso
          codigo={sesion.escenario.codigo}
          className="font-mono text-xs font-medium text-muted-foreground"
        />
        <h1
          className="truncate text-base font-bold tracking-[-0.01em]"
          title={sesion.escenario.titulo}
        >
          {sesion.escenario.titulo}
        </h1>
      </div>
      <dl className="flex flex-col gap-1.5 text-muted-foreground">
        <div className="flex items-center gap-2">
          <dt>
            <UserRound className="size-4" aria-hidden />
            <span className="sr-only">Paciente</span>
          </dt>
          <dd>
            <span className="font-medium text-terracota">{sesion.npc.nombre}</span>,{' '}
            {sesion.npc.edad} años
          </dd>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <dt className="sr-only">Estado del paciente</dt>
          <dd className="pl-6">
            <EstadoPaciente />
          </dd>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <dt>
            <Clock className="size-3.5" aria-hidden />
            <span className="sr-only">Tiempo de práctica</span>
          </dt>
          <dd>{cronometro}</dd>
        </div>
        {duracionFinalSegundos === undefined && (
          <div className="flex items-center gap-2 text-xs">
            <dt className="sr-only">Tiempo de consulta</dt>
            <dd>
              <IndicadorConsulta />
            </dd>
          </div>
        )}
      </dl>
    </aside>
  );
}
