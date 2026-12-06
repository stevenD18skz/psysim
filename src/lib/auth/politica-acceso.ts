import { DOMINIO_ESTUDIANTES } from '@/lib/auth/google';
import { type EntradaDeAcceso, esCuentaDePrueba } from '@/lib/auth/metodo-acceso';
import { ROLES_DOCENTE } from '@/lib/auth/routes';
import { googleDuranteLaEntrega } from '@/lib/equipo-compartido/entrega';
import { type RolUsuario } from '@/types';

/*
 * Con qué se puede abrir una sesión en PsySim. La DAL lo aplica en cada página y acción, y las
 * funciones de rol de la base de datos (`es_docente()` y compañía, migración `20261118010000`)
 * repiten las mismas reglas: quien saca un token directamente de Supabase Auth y consulta la API
 * de datos desde la consola no pasa por la DAL. Si cambia una regla aquí, cambia también allá.
 *
 * Se decide con el `amr` del token, que dice con qué métodos se abrió la sesión y cuándo:
 * - El estudiante entra con Google (`oauth`). Las cuentas de prueba también con contraseña.
 * - El docente y el Administrador, con contraseña o con Google, y además verifican el código de
 *   su aplicación de autenticación (eso lo decide `requiereSegundoFactor`).
 * - Cualquier otro método (enlace mágico, código por correo, recuperación…) no abre la sesión:
 *   PsySim no ofrece esas puertas, y una que nadie vigila es la que se usa para entrar.
 */

/**
 * Una sesión dura como máximo una jornada (12 horas desde que se abrió). Supabase solo limita la
 * duración en el plan de pago; sin esto, una sesión olvidada en una sala de cómputo sigue abierta
 * semanas, porque se renueva sola. La hora del `amr` es la del inicio de sesión: renovar el token
 * no la cambia.
 */
export const DURACION_MAXIMA_SESION_S = 12 * 60 * 60;

/** Métodos del `amr` que corresponden al código de la aplicación de autenticación. */
const SEGUNDO_FACTOR = new Set(['totp', 'mfa/totp']);

export type RechazoDeSesion =
  /** Se abrió con un método que esa cuenta no puede usar, o el token no dice con cuál. */
  | 'metodo'
  /** Estudiante con un correo que no es institucional. */
  | 'dominio'
  /** Pasó la duración máxima: hay que volver a entrar. */
  | 'vencida'
  /** Docente con Google después de entregar su equipo (modo presencial, `ventana.ts`). */
  | 'entrega';

interface DatosDeLaSesion {
  rol: RolUsuario;
  correo: string;
  entradas: readonly EntradaDeAcceso[];
  /** `usuario.entrega_hasta` (solo cuenta para los roles de docente). */
  entregaHasta: string | null;
  ahora?: number;
}

/** Métodos con los que puede abrir la sesión cada cuenta (el primer factor). */
function metodosPermitidos(rol: RolUsuario, correo: string): readonly string[] {
  if (rol !== 'estudiante') return ['password', 'oauth'];
  return esCuentaDePrueba(correo) ? ['oauth', 'password'] : ['oauth'];
}

/** Por qué la sesión no vale, o `null` si vale. No mira el segundo factor. */
export function rechazoDeLaSesion({
  rol,
  correo,
  entradas,
  entregaHasta,
  ahora = Date.now(),
}: DatosDeLaSesion): RechazoDeSesion | null {
  const permitidos = metodosPermitidos(rol, correo);
  const primeros = entradas.filter(({ metodo }) => permitidos.includes(metodo));
  const ajenos = entradas.some(
    ({ metodo }) => !permitidos.includes(metodo) && !SEGUNDO_FACTOR.has(metodo)
  );
  if (primeros.length === 0 || ajenos) return 'metodo';

  if (
    rol === 'estudiante' &&
    !esCuentaDePrueba(correo) &&
    !correo.toLowerCase().endsWith(`@${DOMINIO_ESTUDIANTES}`)
  ) {
    return 'dominio';
  }

  // Sin la hora no se sabe cuánto lleva abierta: se pide volver a entrar.
  const momentos = primeros.flatMap(({ momento }) => (momento === null ? [] : [momento]));
  if (momentos.length === 0) return 'vencida';
  if (Math.max(...momentos) < Math.floor(ahora / 1000) - DURACION_MAXIMA_SESION_S) return 'vencida';

  if (rol !== 'estudiante' && googleDuranteLaEntrega(entregaHasta, entradas, ahora)) {
    return 'entrega';
  }
  return null;
}

/**
 * ¿Le falta a la sesión el código de la aplicación de autenticación? El docente y el Administrador
 * leen las conversaciones de sus estudiantes: una contraseña filtrada (o un Gmail sin verificación
 * en dos pasos) no debe bastar para entrar. El estudiante solo ve lo suyo y no lo necesita.
 */
export function requiereSegundoFactor(rol: RolUsuario, nivel: string | null): boolean {
  return ROLES_DOCENTE.includes(rol) && nivel !== 'aal2';
}
