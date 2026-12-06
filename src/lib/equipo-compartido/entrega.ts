import { z } from 'zod';

import { PATRON_CODIGO_ACCESO } from '@/lib/asignaciones/codigo';
import { type EntradaDeAcceso } from '@/lib/auth/metodo-acceso';

/*
 * Modo presencial: el docente asigna la práctica en su computador y se lo entrega al estudiante,
 * que entra con su propia cuenta. Los roles nunca se mezclan: la sesión del docente se cierra antes
 * de la entrega y la práctica queda en la cuenta del estudiante, que después lee ahí la
 * retroalimentación.
 *
 * La entrega también se guarda en el servidor, en la cuenta del docente (`ventana.ts`): mientras
 * dure, esa cuenta no entra con Google, exista o no alguna de estas cookies.
 *
 * Dos cookies acompañan la entrega:
 * - `COOKIE_ENTREGA` (solo servidor): para quién es el equipo y con qué código, para la pantalla
 *   de entrega. No da acceso a nada: el código solo funciona con la cuenta de ese estudiante.
 * - `COOKIE_EQUIPO_COMPARTIDO` (legible en el navegador): marca el equipo como compartido para
 *   que la práctica termine cerrando la sesión del estudiante.
 */

export const COOKIE_ENTREGA = 'psysim-entrega';
export const COOKIE_EQUIPO_COMPARTIDO = 'psysim-equipo-compartido';

/** Una jornada de clase: después el equipo deja de considerarse compartido. */
export const DURACION_ENTREGA_S = 4 * 60 * 60;

export const RUTA_ENTREGA = '/entrega';
export const RUTA_FIN_ENTREGA = '/entrega/fin';

/**
 * Dirección que el docente abre en una ventana privada para el estudiante: marca esa ventana como
 * compartida y sigue al código (`src/app/equipo/[codigo]/route.ts`).
 */
export function rutaEquipo(codigo: string) {
  return `/equipo/${codigo}` as const;
}

/** Parámetro de /entrega: alguien intentó entrar con una cuenta que no es de estudiante. */
export const PARAM_CUENTA_RECHAZADA = 'cuenta-rechazada';

/**
 * Cierra la sesión de todas las cuentas de Google del navegador. Cerrar la sesión de PsySim no lo
 * hace: sin este paso, el siguiente estudiante vería la cuenta anterior en el selector de Google y
 * podría entrar con ella sin contraseña.
 */
export const URL_CERRAR_GOOGLE = 'https://accounts.google.com/Logout';

const datosEntregaSchema = z.object({
  codigo: z.string().regex(PATRON_CODIGO_ACCESO),
  estudiante: z.string().min(1).max(200),
  caso: z.string().min(1).max(200),
  /** El docente tiene Google vinculado: debe cerrar esa sesión antes de entregar el equipo. */
  docenteConGoogle: z.boolean(),
});

export type DatosEntrega = z.infer<typeof datosEntregaSchema>;

export function serializarEntrega(datos: DatosEntrega): string {
  return encodeURIComponent(JSON.stringify(datos));
}

/** Datos de la cookie de entrega, o `null` si no hay entrega o la cookie no es válida. */
export function leerEntrega(valor: string | undefined): DatosEntrega | null {
  if (!valor) return null;
  try {
    const datos = datosEntregaSchema.safeParse(JSON.parse(decodeURIComponent(valor)));
    return datos.success ? datos.data : null;
  } catch {
    return null;
  }
}

/** ¿Tiene el usuario Google entre sus formas de entrar? (`app_metadata` de Supabase Auth). */
export function usaGoogle(appMetadata: Record<string, unknown> | undefined): boolean {
  if (!appMetadata) return false;
  const proveedores = Array.isArray(appMetadata.providers) ? appMetadata.providers : [];
  return appMetadata.provider === 'google' || proveedores.includes('google');
}

/** Primer nombre, para dirigirse al estudiante en la pantalla de entrega. */
export function primerNombre(nombre: string): string {
  return nombre.trim().split(/\s+/)[0] ?? nombre;
}

/** ¿Sigue vigente la entrega? */
export function entregaVigente(entregaHasta: string | null, ahora: number = Date.now()): boolean {
  if (!entregaHasta) return false;
  const hasta = Date.parse(entregaHasta);
  return Number.isFinite(hasta) && hasta > ahora;
}

/**
 * ¿La sesión se abrió con Google después de entregar el equipo? Esas son las que no valen. Una
 * sesión de Google anterior a la entrega (la del teléfono del docente, por ejemplo) sigue
 * sirviendo, igual que cualquier sesión abierta con contraseña. Si el token no dice cuándo se usó
 * Google, se toma como posterior: el docente siempre puede entrar con su contraseña.
 */
export function googleDuranteLaEntrega(
  entregaHasta: string | null,
  entradas: readonly EntradaDeAcceso[],
  ahora: number = Date.now()
): boolean {
  if (!entregaHasta || !entregaVigente(entregaHasta, ahora)) return false;
  // Supabase expresa el momento de acceso en segundos enteros.
  const desde = Math.floor(Date.parse(entregaHasta) / 1000) - DURACION_ENTREGA_S;
  return entradas.some(
    ({ metodo, momento }) => metodo === 'oauth' && (momento === null || momento >= desde)
  );
}
