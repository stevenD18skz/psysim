'use server';

import { redirect } from 'next/navigation';

import { type ResultadoAccion } from '@/lib/acciones';
import { obtenerSesionUsuario } from '@/lib/auth/dal';
import { ROLES_DOCENTE, rutaSiguienteSegura } from '@/lib/auth/routes';
import { log } from '@/lib/log';
import { createClient } from '@/lib/supabase/server';
import { confirmarInscripcionSchema, verificarCodigoSchema } from '@/schemas/segundo-factor.schema';
import { type PerfilUsuario } from '@/types';

/*
 * Segundo factor del docente y del Administrador (HU-02, auditoría del 17 de noviembre): un código
 * de una aplicación de autenticación (TOTP) después de la contraseña o de Google. Supabase guarda
 * el factor y, al verificarlo, sube la sesión a `aal2`; la DAL y las funciones de rol de la base de
 * datos exigen ese nivel a los roles de docente.
 *
 * Estas acciones las llama /verificacion con una sesión que todavía no tiene el código, así que no
 * usan `requerirDocente` (que mandaría de vuelta a esa misma página).
 */

const MENSAJE_GENERICO = 'No pudimos verificar el código. Inténtalo de nuevo.';
const MENSAJE_CODIGO =
  'El código no es correcto o ya cambió. Escribe el que muestra ahora tu aplicación.';
/** La cuenta ya no está en este paso (verificó en otra pestaña, cerró la sesión…). */
const MENSAJE_CAMBIO = 'Algo cambió en tu acceso. Recarga la página.';
const MENSAJE_LIMITE = 'Demasiados intentos. Espera unos minutos antes de volver a probar.';

/** Nombre del factor en Supabase y de la cuenta en la aplicación de autenticación. */
const NOMBRE_FACTOR = 'Aplicación de autenticación';
const EMISOR = 'PsySim';

export interface InscripcionIniciada {
  factorId: string;
  /** Imagen del código QR (`data:image/svg+xml…`) para escanear con la aplicación. */
  qr: string;
  /** La clave, para escribirla a mano si la cámara no lee el QR. */
  secreto: string;
}

/** Docente o Administrador con sesión válida al que aún le falta el código. */
async function cuentaPorVerificar(): Promise<PerfilUsuario | null> {
  const sesion = await obtenerSesionUsuario();
  if (sesion.estado !== 'autorizado' || !ROLES_DOCENTE.includes(sesion.perfil.rol)) return null;
  if (!sesion.verificacionPendiente) return null;
  return sesion.perfil;
}

function mensajeDeError(error: { code?: string; status?: number }): string {
  if (error.status === 429 || error.code === 'over_request_rate_limit') return MENSAJE_LIMITE;
  if (
    error.code === 'mfa_verification_failed' ||
    error.code === 'mfa_challenge_expired' ||
    error.code === 'mfa_verification_rejected'
  ) {
    return MENSAJE_CODIGO;
  }
  return MENSAJE_GENERICO;
}

/**
 * Primera vez: crea el factor (sin verificar) y devuelve el QR. Si quedó uno a medias de un intento
 * anterior, lo borra antes: Supabase limita cuántos puede tener una cuenta.
 */
export async function iniciarInscripcion(): Promise<ResultadoAccion<InscripcionIniciada>> {
  const perfil = await cuentaPorVerificar();
  if (!perfil) return { ok: false, error: MENSAJE_CAMBIO };

  const supabase = await createClient();
  const { data: factores, error: errorLista } = await supabase.auth.mfa.listFactors();
  if (errorLista) {
    log.error('auth.factores_no_leidos', { codigo: errorLista.code ?? errorLista.status });
    return { ok: false, error: MENSAJE_GENERICO };
  }
  if (factores.totp.length > 0) {
    return {
      ok: false,
      error: 'Ya configuraste tu aplicación. Recarga la página y escribe el código.',
    };
  }
  for (const factor of factores.all) {
    if (factor.factor_type === 'totp' && factor.status === 'unverified') {
      await supabase.auth.mfa.unenroll({ factorId: factor.id });
    }
  }

  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: 'totp',
    friendlyName: NOMBRE_FACTOR,
    issuer: EMISOR,
  });
  if (error) {
    log.error('auth.factor_no_creado', { codigo: error.code ?? error.status });
    return { ok: false, error: 'No pudimos preparar tu aplicación. Inténtalo de nuevo.' };
  }

  log.info('auth.factor_creado', { usuario_id: perfil.id });
  return {
    ok: true,
    datos: { factorId: data.id, qr: data.totp.qr_code, secreto: data.totp.secret },
  };
}

/**
 * Primera vez: confirma el factor con el primer código. Supabase sube esta sesión a `aal2` y cierra
 * las demás de la cuenta. Si todo va bien, redirige y no devuelve nada.
 */
export async function confirmarInscripcion(
  valores: unknown,
  siguiente?: string | null
): Promise<ResultadoAccion<null>> {
  const perfil = await cuentaPorVerificar();
  if (!perfil) return { ok: false, error: MENSAJE_CAMBIO };

  const datos = confirmarInscripcionSchema.safeParse(valores);
  if (!datos.success) {
    return { ok: false, error: datos.error.issues[0]?.message ?? MENSAJE_CODIGO };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.mfa.challengeAndVerify({
    factorId: datos.data.factorId,
    code: datos.data.codigo,
  });
  if (error) {
    if (mensajeDeError(error) === MENSAJE_GENERICO) {
      log.error('auth.factor_no_confirmado', { codigo: error.code ?? error.status });
    }
    return { ok: false, error: mensajeDeError(error) };
  }

  log.info('auth.factor_confirmado', { usuario_id: perfil.id });
  redirect(rutaSiguienteSegura(siguiente, perfil.rol));
}

/** Cada vez que entra: verifica el código de su aplicación. Si es correcto, redirige. */
export async function verificarCodigo(
  valores: unknown,
  siguiente?: string | null
): Promise<ResultadoAccion<null>> {
  const perfil = await cuentaPorVerificar();
  if (!perfil) return { ok: false, error: MENSAJE_CAMBIO };

  const datos = verificarCodigoSchema.safeParse(valores);
  if (!datos.success) {
    return { ok: false, error: datos.error.issues[0]?.message ?? MENSAJE_CODIGO };
  }

  const supabase = await createClient();
  const { data: factores, error: errorLista } = await supabase.auth.mfa.listFactors();
  const factor = factores?.totp[0];
  if (errorLista || !factor) {
    if (errorLista)
      log.error('auth.factores_no_leidos', { codigo: errorLista.code ?? errorLista.status });
    return {
      ok: false,
      error: 'Tu cuenta aún no tiene una aplicación configurada. Recarga la página.',
    };
  }

  const { error } = await supabase.auth.mfa.challengeAndVerify({
    factorId: factor.id,
    code: datos.data.codigo,
  });
  if (error) {
    const mensaje = mensajeDeError(error);
    if (mensaje === MENSAJE_GENERICO) {
      log.error('auth.codigo_no_verificado', { codigo: error.code ?? error.status });
    } else {
      log.warn('auth.codigo_incorrecto', { usuario_id: perfil.id });
    }
    return { ok: false, error: mensaje };
  }

  redirect(rutaSiguienteSegura(siguiente, perfil.rol));
}
