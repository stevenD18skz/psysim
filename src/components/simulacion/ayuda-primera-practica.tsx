'use client';

import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';

const CONSEJOS = {
  ocultar: 'Oculta o muestra los controles con el botón del ojo o con Ctrl + H.',
  remision: 'Abre la hoja de remisión para conocer el motivo de consulta.',
  notas: 'Anota tus observaciones aquí. Tus notas son privadas.',
  ajustes: 'Aquí puedes cambiar los ajustes, consultar los controles y abrir el manual de uso.',
} as const;

type Control = keyof typeof CONSEJOS;

const ORDEN_3D: readonly Control[] = ['remision', 'notas', 'ajustes', 'ocultar'];
const ORDEN_TEXTO: readonly Control[] = ['remision', 'notas', 'ajustes'];
const DURACION_PISTA = 10_000;

export function useAyudaPrimeraPractica({
  cuentaId,
  activa,
  modoTexto,
}: {
  cuentaId: string;
  activa: boolean;
  modoTexto: boolean;
}) {
  const clave = `psysim:pistas-primera-practica:v1:${cuentaId}`;
  const [indice, setIndice] = useState(() => {
    try {
      return localStorage.getItem(clave) === '1' ? Infinity : 0;
    } catch {
      return 0;
    }
  });
  const [pausada, setPausada] = useState(false);
  const pistas = modoTexto ? ORDEN_TEXTO : ORDEN_3D;
  const actual = activa ? pistas[indice] : undefined;
  const omitir = () => setIndice(Infinity);

  useEffect(() => {
    if (indice < pistas.length) return;
    try {
      localStorage.setItem(clave, '1');
    } catch {
      // El recorrido también se puede cerrar con el almacenamiento bloqueado.
    }
  }, [clave, indice, pistas.length]);

  useEffect(() => {
    if (!actual || pausada) return;
    const reloj = window.setTimeout(() => setIndice(valor => valor + 1), DURACION_PISTA);
    return () => window.clearTimeout(reloj);
  }, [actual, pausada]);

  const contador = actual ? `Paso ${indice + 1} de ${pistas.length}` : '';
  return { actual, contador, omitir, setPausada };
}

export function PistaPrimeraPractica({
  control,
  ayuda,
  children,
}: {
  control: Control;
  ayuda: ReturnType<typeof useAyudaPrimeraPractica>;
  children: ReactNode;
}) {
  const { actual, setPausada, omitir } = ayuda;
  const visible = actual === control;
  const ancla = useRef<HTMLSpanElement>(null);
  // En una ventana estrecha la barra ocupa varias filas: la pista sale debajo de la última, para no
  // tapar «Salir» ni «Terminar práctica».
  const [separacion, setSeparacion] = useState(4);
  useLayoutEffect(() => {
    if (!visible) return;
    const medir = () => {
      const barra = ancla.current?.closest('[data-barra-practica]');
      if (!ancla.current || !barra) return;
      const sobra =
        barra.getBoundingClientRect().bottom - ancla.current.getBoundingClientRect().bottom;
      setSeparacion(Math.max(0, Math.round(sobra)) + 4);
    };
    medir();
    window.addEventListener('resize', medir);
    return () => window.removeEventListener('resize', medir);
  }, [visible]);
  const cerrar = () => {
    omitir();
    ancla.current?.querySelector('button')?.focus();
  };
  useEffect(() => {
    if (visible) return () => setPausada(false);
  }, [visible, setPausada]);

  return (
    <Popover open={visible}>
      <PopoverAnchor asChild>
        <span ref={ancla} className="inline-flex">
          {children}
        </span>
      </PopoverAnchor>
      {visible && (
        <PopoverContent
          portal={false}
          side="bottom"
          sideOffset={separacion}
          align="end"
          aria-label={ayuda.contador}
          className="pointer-events-auto w-[min(17rem,calc(100vw-1.5rem))] vetas-nogal text-sm text-sidebar-foreground motion-reduce:animate-none"
          onOpenAutoFocus={evento => evento.preventDefault()}
          onCloseAutoFocus={evento => evento.preventDefault()}
          onPointerEnter={() => setPausada(true)}
          onPointerLeave={evento =>
            setPausada(evento.currentTarget.contains(document.activeElement))
          }
          onFocus={() => setPausada(true)}
          onBlur={() => setPausada(false)}
          onEscapeKeyDown={evento => {
            if (
              evento.currentTarget instanceof Element &&
              evento.currentTarget.contains(document.activeElement)
            )
              cerrar();
            else omitir();
          }}
        >
          <p>{CONSEJOS[control]}</p>
          <div className="mt-1 flex items-center justify-between">
            <span className="text-xs text-laton-texto">{ayuda.contador}</span>
            <Button
              size="sm"
              variant="ghost"
              className="hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
              onClick={cerrar}
            >
              Omitir
            </Button>
          </div>
        </PopoverContent>
      )}
    </Popover>
  );
}

export function AnuncioPistaPractica({
  ayuda,
}: {
  ayuda: ReturnType<typeof useAyudaPrimeraPractica>;
}) {
  return (
    <span className="sr-only" role="status">
      {ayuda.actual ? `${ayuda.contador}. ${CONSEJOS[ayuda.actual]}` : ''}
    </span>
  );
}
