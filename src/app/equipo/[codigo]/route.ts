import { type NextRequest, NextResponse } from 'next/server';

import { PATRON_CODIGO_ACCESO, rutaUnirse } from '@/lib/asignaciones/codigo';
import { RUTA_LOGIN } from '@/lib/auth/routes';
import { COOKIE_EQUIPO_COMPARTIDO, DURACION_ENTREGA_S } from '@/lib/equipo-compartido/entrega';

/**
 * Modo presencial en una ventana privada (o de invitado). El docente entrega su computador y
 * PsySim le pide abrir esta dirección en una ventana privada: ahí no está su sesión de Google ni
 * su Gmail, y al cerrarla se borra todo lo del estudiante. Las cookies de la entrega no viajan a
 * esa ventana, así que aquí se marca el navegador como compartido (la práctica terminará cerrando
 * la sesión) y se sigue al código, que pide entrar con la cuenta del estudiante.
 *
 * Es pública a propósito: no lee ni escribe datos de nadie. La marca solo cambia cómo termina la
 * práctica, y el código solo sirve con la cuenta de su estudiante.
 */
export async function GET(request: NextRequest, ctx: RouteContext<'/equipo/[codigo]'>) {
  const { codigo } = await ctx.params;
  if (!PATRON_CODIGO_ACCESO.test(codigo)) {
    return NextResponse.redirect(new URL(RUTA_LOGIN, request.url));
  }

  const respuesta = NextResponse.redirect(new URL(rutaUnirse(codigo), request.url));
  respuesta.cookies.set(COOKIE_EQUIPO_COMPARTIDO, '1', {
    path: '/',
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: DURACION_ENTREGA_S,
    // La lee la práctica en el navegador para terminar cerrando la sesión.
    httpOnly: false,
  });
  return respuesta;
}
