'use client';

import { useEffect, useState } from 'react';

import { consultarPlazoSalida } from '@/app/(protected)/simulacion/plazo-salida';
import { formatearHora } from '@/lib/fechas';

/**
 * Hora límite para volver a una práctica que sigue abierta. Se pregunta al servidor al montarse:
 * el reloj del navegador no sabe cuánto de la consulta se gastó, y prometer 10 minutos a quien le
 * queda uno le haría perder la práctica. Si la lectura falla, no se promete ninguna hora.
 */
export function PlazoSalida({ sesionId }: { sesionId: string }) {
  const [plazo, setPlazo] = useState<Awaited<ReturnType<typeof consultarPlazoSalida>>>();
  useEffect(() => {
    let vigente = true;
    void consultarPlazoSalida({ sesionId })
      .catch(() => null)
      .then(resultado => {
        if (vigente) setPlazo(resultado);
      });
    return () => {
      vigente = false;
    };
  }, [sesionId]);

  if (plazo === undefined) return 'Consultando el plazo para volver…';
  if (!plazo) return 'No pudimos comprobar cuánto tiempo queda. Revisa tu conexión antes de salir.';
  return (
    <>
      Vuelve desde Mis prácticas antes de las {formatearHora(plazo.vence)}
      {plazo.motivo === 'consulta'
        ? ' A esa hora termina el margen de cierre de la consulta.'
        : ' Pasado ese plazo sin actividad, la práctica se interrumpe.'}
    </>
  );
}
