'use client';

import { AppWindow, ChevronDown, Link2, LogOut } from 'lucide-react';
import { useState, useSyncExternalStore } from 'react';

import { BotonCopiar } from '@/components/asignaciones/boton-copiar';
import { Desplegable } from '@/components/comun/desplegable';
import { Button } from '@/components/ui/button';

const sinSuscripcion = () => () => {};

/** Origen del sitio en el navegador (en el servidor no se conoce: se muestra la ruta). */
function useOrigen() {
  return useSyncExternalStore(
    sinSuscripcion,
    () => window.location.origin,
    () => ''
  );
}

/**
 * El camino recomendado del modo presencial: el estudiante practica en una ventana privada. Ahí
 * no están la sesión de Google ni el correo del docente, y al cerrarla se borra todo lo del
 * estudiante, sin depender de que alguien recuerde cerrar Google. La dirección (`/equipo/…`) lleva
 * el código y marca esa ventana como compartida.
 *
 * `children` es el camino anterior (en esta misma ventana), para cuando no se puede abrir una
 * privada: queda plegado detrás del enlace.
 */
export function VentanaPrivada({
  ruta,
  estudiante,
  children,
}: {
  ruta: string;
  estudiante: string;
  children: React.ReactNode;
}) {
  const origen = useOrigen();
  const enlace = `${origen}${ruta}`;
  const [respaldo, setRespaldo] = useState(false);

  return (
    <div className="flex flex-col gap-6">
      <ol className="flex flex-col gap-4 text-sm leading-relaxed">
        <li className="flex gap-3">
          <AppWindow className="mt-0.5 size-4 shrink-0 text-salvia" aria-hidden />
          <span>
            Abre una ventana privada: <span className="font-semibold">Ctrl + Mayús + N</span> en
            Chrome y Edge, o <span className="font-semibold">Ctrl + Mayús + P</span> en Firefox.
          </span>
        </li>
        <li className="flex gap-3">
          <Link2 className="mt-0.5 size-4 shrink-0 text-salvia" aria-hidden />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <span>Pega ahí esta dirección y entrégale el computador a {estudiante}:</span>
            <p className="rounded-lg border bg-muted px-3 py-2 font-mono text-sm break-all select-all">
              {enlace}
            </p>
            <BotonCopiar
              texto={() => `${window.location.origin}${ruta}`}
              etiqueta="Copiar dirección"
              className="w-fit"
            />
          </div>
        </li>
        <li className="flex gap-3">
          <LogOut className="mt-0.5 size-4 shrink-0 text-salvia" aria-hidden />
          <span>
            Al terminar, {estudiante} cierra todas las ventanas privadas: así se borra su sesión.
          </span>
        </li>
      </ol>

      <div className="flex flex-col">
        <Button
          type="button"
          variant="link"
          className="h-auto w-fit px-0 text-muted-foreground"
          aria-expanded={respaldo}
          aria-controls="entrega-en-esta-ventana"
          onClick={() => setRespaldo(abierto => !abierto)}
        >
          ¿No puedes abrir una ventana privada?
          <ChevronDown
            className={respaldo ? 'rotate-180 transition-transform' : 'transition-transform'}
            aria-hidden
          />
        </Button>
        <Desplegable id="entrega-en-esta-ventana" abierto={respaldo}>
          <div className="flex flex-col gap-8 pt-4">{children}</div>
        </Desplegable>
      </div>
    </div>
  );
}
