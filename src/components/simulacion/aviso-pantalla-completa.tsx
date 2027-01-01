'use client';

import { Maximize } from 'lucide-react';
import { useEffect, useState } from 'react';

import { cn } from '@/lib/utils';

/** Segundos que el aviso permanece a la vista. */
const SEGUNDOS_VISIBLE = 10;

/** `true` si la ventana ya ocupa toda la pantalla (F11 o pantalla completa de la página). */
function enPantallaCompleta(): boolean {
  return (
    Boolean(document.fullscreenElement) ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    window.innerHeight >= screen.height - 1
  );
}

/**
 * Sugerencia al pie de la invitación a explorar, fuera de la barra de herramientas.
 * Aparece al iniciar la simulación, se va sola a los 10 s y no sale si ya está en pantalla
 * completa (ni vuelve a aparecer si el estudiante la activa).
 */
export function AvisoPantallaCompleta() {
  const [hayLugar] = useState(() => !enPantallaCompleta());
  const [visible, setVisible] = useState(hayLugar);

  useEffect(() => {
    if (!visible) return;
    const temporizador = window.setTimeout(() => setVisible(false), SEGUNDOS_VISIBLE * 1000);
    const alCambiarTamano = () => {
      if (enPantallaCompleta()) setVisible(false);
    };
    window.addEventListener('resize', alCambiarTamano);
    return () => {
      window.clearTimeout(temporizador);
      window.removeEventListener('resize', alCambiarTamano);
    };
  }, [visible]);

  if (!hayLugar) return null;

  return (
    <p
      role="status"
      // Al irse conserva su hueco: si se plegara, los botones se moverían justo antes de un clic.
      className={cn(
        'flex items-center justify-center gap-2 text-xs text-muted-foreground motion-safe:animate-in motion-safe:fade-in-0',
        !visible && 'invisible'
      )}
    >
      <Maximize className="size-4 shrink-0" aria-hidden />
      <span>
        Presiona <kbd className="font-mono font-semibold">F11</kbd> para ver el consultorio en
        pantalla completa.
      </span>
    </p>
  );
}
