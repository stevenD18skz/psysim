'use client';

import {
  BookOpen,
  ChevronDown,
  CircleHelp,
  Eye,
  EyeOff,
  LogOut,
  SlidersHorizontal,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { DialogoManual } from '@/components/manual/dialogo-manual';
import { PlazoSalida } from '@/components/simulacion/plazo-salida';
import { SelectorVoz } from '@/components/simulacion/sonido-simulacion';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { fijarAmbienteEmocional, useAmbienteEmocional } from '@/hooks/use-ambiente-emocional';
import { recordarIntervencionPendiente } from '@/lib/conversacion/pendiente-local';
import { useAppStoreApi } from '@/store/app-store-provider';

/** Tecla (con Ctrl) que esconde o muestra los controles: H de «hud». La nombran el tooltip y la ayuda. */
export const TECLA_OCULTAR_HUD = 'KeyH';

const CLASE_BOTON_HUD = 'pointer-events-auto bg-card/90 backdrop-blur';

/**
 * Esconde o muestra los controles de la pantalla (datos de la práctica y botones) para ver el
 * consultorio despejado. La conversación no se esconde: es la práctica misma.
 */
export function BotonOcultarHud({
  oculto,
  onAlternar,
}: {
  oculto: boolean;
  onAlternar: () => void;
}) {
  const etiqueta = oculto ? 'Mostrar controles' : 'Ocultar controles';
  const conAtajo = `${etiqueta} (Ctrl + H)`;
  return (
    <Button
      type="button"
      variant="outline"
      size={oculto ? 'sm' : 'icon-sm'}
      className={CLASE_BOTON_HUD}
      aria-pressed={oculto}
      aria-label={etiqueta}
      aria-keyshortcuts="Control+H"
      title={conAtajo}
      onClick={onAlternar}
    >
      {oculto ? (
        <>
          <Eye aria-hidden /> Mostrar controles
        </>
      ) : (
        <EyeOff aria-hidden />
      )}
    </Button>
  );
}

/** Libera el ratón capturado: con Pointer Lock no se puede usar un diálogo ni un menú. */
function liberarRaton() {
  document.exitPointerLock?.();
}

/** Un solo acceso a los ajustes y a la ayuda. El sonido se mantiene a un clic. */
export function BotonAjustes({
  modoTexto = false,
  alAbrir,
}: {
  modoTexto?: boolean;
  alAbrir?: (abierto: boolean) => void;
}) {
  const activado = useAmbienteEmocional();
  const [manual, setManual] = useState(false);
  return (
    <Popover
      onOpenChange={abierto => {
        if (abierto) liberarRaton();
        alAbrir?.(abierto);
      }}
    >
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className={CLASE_BOTON_HUD}
          aria-label="Ajustes del consultorio y ayuda"
          title="Ajustes y ayuda"
        >
          <SlidersHorizontal aria-hidden />
          <span className="hidden xl:inline">Ajustes y ayuda</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        aria-label="Ajustes y ayuda"
        onInteractOutside={evento => {
          if (manual) evento.preventDefault();
        }}
        className="flex max-h-(--radix-popover-content-available-height) w-[min(22rem,calc(100vw-1.5rem))] flex-col gap-3 overflow-y-auto p-3 motion-reduce:animate-none"
      >
        <h2 className="px-2 text-sm font-bold">Ajustes</h2>
        {!modoTexto && (
          <section aria-labelledby="ajuste-ambiente">
            <label className="flex cursor-pointer items-start justify-between gap-4 px-2 py-1">
              <span className="flex flex-col gap-1">
                <span id="ajuste-ambiente" className="text-sm font-semibold">
                  Ambiente emocional
                </span>
                <span className="text-sm text-muted-foreground">
                  La luz y el sonido del consultorio cambian con el ánimo del paciente. No mide tu
                  desempeño.
                </span>
              </span>
              <input
                type="checkbox"
                role="switch"
                aria-labelledby="ajuste-ambiente"
                checked={activado}
                onChange={evento => fijarAmbienteEmocional(evento.target.checked)}
                className="mt-1 size-5 shrink-0 accent-nogal"
              />
            </label>
            <p className="sr-only" aria-live="polite">
              {activado ? 'Ambiente emocional activado' : 'Ambiente emocional desactivado'}
            </p>
          </section>
        )}
        <SelectorVoz />
        <div className="border-t pt-1">
          <details>
            <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 rounded-lg px-2 text-sm font-medium hover:bg-muted">
              <CircleHelp className="size-4" aria-hidden /> Controles
              <ChevronDown aria-hidden className="ml-auto size-4 in-open:rotate-180" />
            </summary>
            <dl className="flex flex-col gap-1.5 px-2 py-2 text-sm">
              {(modoTexto
                ? [
                    ['Enter', 'enviar la intervención'],
                    ['Mayús + Enter', 'insertar una nueva línea'],
                  ]
                : [
                    ['W A S D', 'caminar'],
                    ['Ratón o flechas', 'mirar alrededor'],
                    ['E (o clic sobre el paciente)', 'conversar'],
                    ['Ctrl + H', 'ocultar o mostrar los controles'],
                    ['Esc', 'liberar el ratón'],
                  ]
              ).map(([tecla, accion]) => (
                <div key={tecla} className="flex items-baseline justify-between gap-3">
                  <dt className="font-mono text-xs font-medium">{tecla}</dt>
                  <dd className="text-muted-foreground">{accion}</dd>
                </div>
              ))}
            </dl>
          </details>
          <DialogoManual alCambiar={setManual}>
            <Button type="button" variant="ghost" className="h-10 w-full justify-start gap-2 px-2">
              <BookOpen aria-hidden />
              Manual de uso
            </Button>
          </DialogoManual>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function BotonSalir({ sesionId }: { sesionId: string }) {
  const store = useAppStoreApi();
  const [abierto, setAbierto] = useState(false);

  return (
    <Dialog open={abierto} onOpenChange={setAbierto}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className={CLASE_BOTON_HUD}
          onClick={liberarRaton}
        >
          <LogOut aria-hidden />
          Salir
        </Button>
      </DialogTrigger>
      <DialogContent role="alertdialog" className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>¿Salir de la práctica?</DialogTitle>
          <DialogDescription role="status">
            <PlazoSalida sesionId={sesionId} />
          </DialogDescription>
        </DialogHeader>
        <ul className="flex flex-col gap-2 text-sm leading-relaxed">
          <li className="flex gap-2">
            <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-ambar" />
            Si no vuelves a tiempo, tu docente revisará lo que alcanzaste a conversar y el código
            dejará de servir.
          </li>
        </ul>
        <DialogFooter>
          <Button variant="outline" asChild>
            <Link
              href="/practicas"
              onClick={() => {
                const { activa, cuentaId } = store.getState().sesion;
                if (activa) recordarIntervencionPendiente(cuentaId, activa.id, null);
              }}
            >
              Salir a Mis prácticas
            </Link>
          </Button>
          <Button variant="accion" onClick={() => setAbierto(false)} autoFocus>
            Seguir practicando
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
