import { cierrePorInactividad } from '@/lib/fechas';

import { GRACIA_CONSULTA_S } from './tiempo-consulta';

/** Misma regla que resolver_vencimiento_sesion. En empate prevalece la consulta. */
export function vencimientoEfectivo({
  ultimaActividad,
  consultaInicio,
  duracionMinutos,
}: {
  ultimaActividad: string;
  consultaInicio: string | null;
  duracionMinutos: number;
}): { vence: Date; motivo: 'consulta' | 'inactividad' } {
  const inactividad = cierrePorInactividad(ultimaActividad);
  if (consultaInicio !== null) {
    const consulta = new Date(
      Date.parse(consultaInicio) + (duracionMinutos * 60 + GRACIA_CONSULTA_S) * 1000
    );
    if (consulta <= inactividad) return { vence: consulta, motivo: 'consulta' };
  }
  return { vence: inactividad, motivo: 'inactividad' };
}
