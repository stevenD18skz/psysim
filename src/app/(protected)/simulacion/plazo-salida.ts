'use server';

import { requerirEstudiante } from '@/lib/auth/dal';
import { vencimientoEfectivo } from '@/lib/sesiones/vencimiento';
import { createClient } from '@/lib/supabase/server';
import { consultarTiempoSchema } from '@/schemas/configuracion.schema';

/** Solo lectura. Abrir la confirmación no debe renovar la actividad ni provocar un cierre. */
export async function consultarPlazoSalida(valores: unknown) {
  await requerirEstudiante();
  const datos = consultarTiempoSchema.safeParse(valores);
  if (!datos.success) return null;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('sesion')
    .select('ultima_actividad, consulta_inicio, duracion_minutos')
    .eq('id', datos.data.sesionId)
    .eq('estado', 'en_curso')
    .maybeSingle();
  if (error || !data) return null;

  return vencimientoEfectivo({
    ultimaActividad: data.ultima_actividad,
    consultaInicio: data.consulta_inicio,
    duracionMinutos: data.duracion_minutos,
  });
}
