'use client';

import { type RefObject, useEffect, useState } from 'react';

/**
 * Borde inferior de un elemento respecto a la ventana, en píxeles, al día con sus cambios de
 * tamaño. Sirve para colocar algo debajo de una barra que puede ocupar una fila o varias.
 */
export function useBordeInferior(elemento: RefObject<HTMLElement | null>): number {
  const [borde, setBorde] = useState(0);
  useEffect(() => {
    const nodo = elemento.current;
    if (!nodo || typeof ResizeObserver === 'undefined') return;
    const medir = () => setBorde(Math.round(nodo.getBoundingClientRect().bottom));
    const observador = new ResizeObserver(medir);
    observador.observe(nodo);
    // Lo que tiene al lado puede moverlo sin cambiarle el tamaño: se vigila también su contenedor.
    if (nodo.parentElement) observador.observe(nodo.parentElement);
    window.addEventListener('resize', medir);
    return () => {
      observador.disconnect();
      window.removeEventListener('resize', medir);
    };
  }, [elemento]);
  return borde;
}
