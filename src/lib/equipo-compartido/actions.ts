'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

import { type ResultadoAccion } from '@/lib/acciones';
import { estadoAsignacion } from '@/lib/asignaciones/codigo';
import { requerirDocente, requerirEstudiante } from '@/lib/auth/dal';
import { RUTA_LOGIN } from '@/lib/auth/routes';
import {
  COOKIE_ENTREGA,
  COOKIE_EQUIPO_COMPARTIDO,
  DURACION_ENTREGA_S,
  RUTA_ENTREGA,
  RUTA_FIN_ENTREGA,
  serializarEntrega,
  usaGoogle,
} from '@/lib/equipo-compartido/entrega';
import { verificarContrasenaActual } from '@/lib/auth/verificar-contrasena';
import { abrirVentanaDeEntrega } from '@/lib/equipo-compartido/ventana';
import { log } from '@/lib/log';
import { createClient } from '@/lib/supabase/server';
import { entregarEquipoSchema } from '@/schemas/entrega.schema';

const OPCIONES_COOKIE = {
  path: '/',
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  maxAge: DURACION_ENTREGA_S,
} as const;

/** Quita las marcas de la entrega (al cancelarla, al terminar o cuando el docente vuelve a entrar). */
export async function olvidarEntrega(): Promise<void> {
  const almacen = await cookies();
  almacen.delete(COOKIE_ENTREGA);
  almacen.delete(COOKIE_EQUIPO_COMPARTIDO);
}

/**
 * Modo presencial: el docente entrega su computador al estudiante de un código sin usar.
 *
 * Comprueba que el código sea del docente (RLS) y siga vigente y que el docente sepa su
 * contraseña, guarda para quién es el equipo, anota la entrega en la cuenta del docente (desde ahí
 * no entra con Google hasta que vuelva con su contraseña), cierra su sesión en este navegador y
 * lleva a la pantalla de entrega. Si todo va bien redirige y no devuelve nada.
 */
export async function entregarEquipo(valores: unknown): Promise<ResultadoAccion<null>> {
  const docente = await requerirDocente();

  const datos = entregarEquipoSchema.safeParse(valores);
  if (!datos.success) {
    return { ok: false, error: datos.error.issues[0]?.message ?? 'Revisa los datos del código.' };
  }

  const supabase = await createClient();
  const { data: asignacion, error } = await supabase
    .from('asignacion')
    .select('codigo, expira_en, anulada_en, sesion_id, estudiante ( nombre ), escenario ( titulo )')
    .eq('id', datos.data.id)
    .maybeSingle();

  if (error) {
    log.error('entrega.asignacion_no_leida', { codigo: error.code });
    return { ok: false, error: 'No pudimos preparar el equipo. Inténtalo de nuevo.' };
  }
  const estado =
    asignacion &&
    estadoAsignacion({
      sesionId: asignacion.sesion_id,
      anuladaEn: asignacion.anulada_en,
      expiraEn: asignacion.expira_en,
    });
  if (!asignacion?.estudiante || !asignacion.escenario || estado !== 'pendiente') {
    return {
      ok: false,
      error: 'Ese código ya se usó, se anuló o venció. Genera uno nuevo para practicar aquí.',
    };
  }

  // Durante la entrega la cuenta del docente no entra con Google (su sesión de Google puede seguir
  // abierta en este navegador, que queda en manos del estudiante): recupera el equipo con su
  // contraseña. Se comprueba que la sepa. Mirar si la cuenta «tiene contraseña» no sirve: Supabase
  // le pone una al azar a la que se crea solo para Google, y nadie la conoce.
  const fallo = await verificarContrasenaActual(docente.correo, datos.data.contrasena);
  if (fallo === 'invalid_credentials') {
    return {
      ok: false,
      error:
        'Tu contraseña no es correcta. Si entras solo con Google y no tienes una, pídele al administrador una temporal: con ella recuperas tu equipo después.',
    };
  }
  if (fallo === 'over_request_rate_limit' || fallo === '429') {
    return { ok: false, error: 'Demasiados intentos. Espera unos minutos.' };
  }
  if (fallo) {
    log.error('entrega.contrasena_no_verificada', { codigo: fallo });
    return { ok: false, error: 'No pudimos preparar el equipo. Inténtalo de nuevo.' };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!(await abrirVentanaDeEntrega(docente.id))) {
    return { ok: false, error: 'No pudimos preparar el equipo. Inténtalo de nuevo.' };
  }

  const almacen = await cookies();
  almacen.set(
    COOKIE_ENTREGA,
    serializarEntrega({
      codigo: asignacion.codigo,
      estudiante: asignacion.estudiante.nombre,
      caso: asignacion.escenario.titulo,
      docenteConGoogle: usaGoogle(user?.app_metadata),
    }),
    { ...OPCIONES_COOKIE, httpOnly: true }
  );
  // Legible en el navegador: la práctica la usa para terminar cerrando la sesión.
  almacen.set(COOKIE_EQUIPO_COMPARTIDO, '1', { ...OPCIONES_COOKIE, httpOnly: false });

  const { error: errorSalida } = await supabase.auth.signOut({ scope: 'local' });
  if (errorSalida) {
    // signOut elimina las cookies locales aunque falle la revocación remota.
    log.error('entrega.sesion_docente_no_revocada', { codigo: errorSalida.code });
  }

  redirect(RUTA_ENTREGA);
}

/** El docente se arrepiente antes de que el estudiante entre: vuelve al acceso. */
export async function cancelarEntrega(): Promise<void> {
  await olvidarEntrega();
  redirect(`${RUTA_LOGIN}?docente=1`);
}

/**
 * Fin de la práctica en un equipo compartido: cierra la sesión del estudiante, quita las marcas
 * de la entrega y lleva a la pantalla que pide cerrar también la sesión de Google.
 */
export async function cerrarSesionEquipoCompartido(): Promise<void> {
  await requerirEstudiante();

  const supabase = await createClient();
  const { error } = await supabase.auth.signOut({ scope: 'local' });
  if (error) log.error('entrega.sesion_estudiante_no_revocada', { codigo: error.code });

  await olvidarEntrega();
  redirect(RUTA_FIN_ENTREGA);
}
