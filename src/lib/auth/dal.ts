import 'server-only';

import { redirect } from 'next/navigation';
import { cache } from 'react';

import { PARAM_ERROR_LOGIN } from '@/lib/auth/google';
import { entradasDeAcceso, nivelDeAcceso } from '@/lib/auth/metodo-acceso';
import {
  type RechazoDeSesion,
  rechazoDeLaSesion,
  requiereSegundoFactor,
} from '@/lib/auth/politica-acceso';
import {
  esRol,
  ROLES_DOCENTE,
  RUTA_ACCESO_DENEGADO,
  RUTA_CAMBIAR_CONTRASENA,
  RUTA_INICIO,
  RUTA_LOGIN,
  RUTA_VERIFICACION,
} from '@/lib/auth/routes';
import { leerVentanaDeEntrega } from '@/lib/equipo-compartido/ventana';
import { log } from '@/lib/log';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { type PerfilUsuario, type RolUsuario } from '@/types';

export type SesionUsuario =
  | { estado: 'sin-sesion' }
  /** Pasó la duración máxima de una sesión (`DURACION_MAXIMA_SESION_S`): hay que volver a entrar. */
  | { estado: 'vencida' }
  | { estado: 'sin-permiso' }
  | {
      estado: 'autorizado';
      perfil: PerfilUsuario;
      /** Docente o Administrador que todavía no verificó el código de su aplicación. */
      verificacionPendiente: boolean;
    };

/** Evento del registro para cada motivo por el que se rechaza una sesión. */
const EVENTO_RECHAZO: Record<Exclude<RechazoDeSesion, 'vencida'>, string> = {
  metodo: 'auth.metodo_no_permitido',
  dominio: 'auth.estudiante_sin_correo_institucional',
  entrega: 'auth.google_tras_entregar_el_equipo',
};

/**
 * Data Access Layer: verificación autoritativa de la sesión y del rol.
 *
 * A diferencia del proxy (que confía en el JWT firmado), aquí se valida la sesión contra
 * el servidor de Auth con `getUser()` —detecta sesiones cerradas o revocadas— y el rol se
 * lee de la tabla `usuario`. Una cuenta desactivada por el Administrador no tiene permiso aunque
 * su JWT aún no haya caducado. Se memoriza por petición con `cache`.
 *
 * El perfil se lee con la clave secreta, filtrado por el id que confirmó el servidor de Auth: el
 * cliente solo puede leer `id`, `nombre` y `rol` de `usuario` (así el estudiante no ve el correo
 * ni el estado de la cuenta de sus docentes).
 *
 * Además, la sesión tiene que haberse abierto con un método que esa cuenta puede usar, no puede
 * pasar de la duración máxima y, para el docente, no puede ser una de Google abierta después de
 * entregar su equipo (`politica-acceso.ts`, que la base de datos repite en sus funciones de rol).
 * El estudiante entra con Google: la API de Supabase Auth aceptaría una contraseña nueva de
 * cualquiera que tenga un token de sesión, y quien encontrara su sesión abierta podría crearle esa
 * segunda puerta. Por eso una sesión de estudiante abierta con contraseña no tiene permiso (salvo
 * las cuentas de prueba).
 */
export const obtenerSesionUsuario = cache(async (): Promise<SesionUsuario> => {
  const supabase = await createClient();

  const {
    data: { user },
    error: errorUsuario,
  } = await supabase.auth.getUser();

  if (errorUsuario || !user) {
    return { estado: 'sin-sesion' };
  }

  const { data: perfil, error: errorPerfil } = await createAdminClient()
    .from('usuario')
    .select('id, nombre, correo, codigo_institucional, rol, activo, contrasena_temporal')
    .eq('id', user.id)
    .maybeSingle();

  if (errorPerfil) {
    // Un fallo de la base de datos no debe interpretarse como "sin permiso".
    throw new Error('No pudimos cargar el perfil del usuario.', { cause: errorPerfil });
  }

  if (!perfil || !perfil.activo || !esRol(perfil.rol)) {
    return { estado: 'sin-permiso' };
  }

  // El token es el de la sesión que `getUser()` acaba de validar con el servidor de Auth.
  const { data: sesion } = await supabase.auth.getSession();
  const token = sesion.session?.access_token;
  const entradas = entradasDeAcceso(token);

  // La entrega del equipo solo pesa sobre una sesión de Google de un docente: solo a ella le
  // cuesta una lectura más.
  let entregaHasta: string | null = null;
  if (perfil.rol !== 'estudiante' && entradas.some(entrada => entrada.metodo === 'oauth')) {
    const leida = await leerVentanaDeEntrega(perfil.id);
    if (leida === undefined) return { estado: 'sin-permiso' };
    entregaHasta = leida;
  }

  const rechazo = rechazoDeLaSesion({
    rol: perfil.rol,
    correo: perfil.correo,
    entradas,
    entregaHasta,
  });
  if (rechazo === 'vencida') return { estado: 'vencida' };
  if (rechazo) {
    log.warn(EVENTO_RECHAZO[rechazo], { usuario_id: perfil.id });
    return { estado: 'sin-permiso' };
  }

  return {
    estado: 'autorizado',
    perfil: {
      id: perfil.id,
      nombre: perfil.nombre,
      correo: perfil.correo,
      codigoInstitucional: perfil.codigo_institucional,
      rol: perfil.rol,
      contrasenaTemporal: perfil.contrasena_temporal,
    },
    verificacionPendiente: requiereSegundoFactor(perfil.rol, nivelDeAcceso(token)),
  };
});

/**
 * Exige una sesión válida con cualquier rol. Redirige a /login o a /acceso-denegado si no la hay,
 * y a /verificacion si es de un docente que aún no verificó el código de su aplicación.
 */
export async function requerirUsuario(): Promise<PerfilUsuario> {
  const sesion = await obtenerSesionUsuario();

  if (sesion.estado === 'sin-sesion') {
    redirect(RUTA_LOGIN);
  }
  if (sesion.estado === 'vencida') {
    redirect(`${RUTA_LOGIN}?${PARAM_ERROR_LOGIN}=vencida`);
  }
  if (sesion.estado === 'sin-permiso') {
    redirect(RUTA_ACCESO_DENEGADO);
  }
  if (sesion.verificacionPendiente) {
    redirect(RUTA_VERIFICACION);
  }

  return sesion.perfil;
}

/**
 * ¿La cuenta sigue con la contraseña temporal que generó el Administrador? Mientras sea así, el
 * panel del docente no abre nada más que el cambio de contraseña: una temporal suele viajar por
 * un chat o un correo, y quien la haya visto entraría a la cuenta mientras siga sirviendo.
 * El estudiante no entra con contraseña, así que no aplica.
 */
export function debeCambiarContrasena(perfil: Pick<PerfilUsuario, 'rol' | 'contrasenaTemporal'>) {
  return perfil.contrasenaTemporal && ROLES_DOCENTE.includes(perfil.rol);
}

/**
 * Exige uno de los roles indicados. Con otro rol válido, lleva a la ruta de inicio de ese rol; con
 * la contraseña temporal sin cambiar, a cambiarla (también desde una Server Action).
 */
async function requerirRol(roles: readonly RolUsuario[]): Promise<PerfilUsuario> {
  const perfil = await requerirUsuario();
  if (!roles.includes(perfil.rol)) {
    redirect(RUTA_INICIO[perfil.rol]);
  }
  if (debeCambiarContrasena(perfil)) {
    redirect(RUTA_CAMBIAR_CONTRASENA);
  }
  return perfil;
}

/**
 * Exige una sesión de docente (o del Administrador, que también es docente). Úsalo en las
 * páginas, Server Actions y Route Handlers del panel del docente (configurar, asignar, revisar).
 */
export function requerirDocente(): Promise<PerfilUsuario> {
  return requerirRol(ROLES_DOCENTE);
}

/** Exige una sesión de estudiante (canjear códigos, practicar y ver su retroalimentación). */
export function requerirEstudiante(): Promise<PerfilUsuario> {
  return requerirRol(['estudiante']);
}

/** Exige una sesión del Administrador (gestión de docentes y herramientas de desarrollo). */
export function requerirSuperadmin(): Promise<PerfilUsuario> {
  return requerirRol(['superadmin']);
}
