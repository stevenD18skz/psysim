'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';

import { type ResultadoAccion } from '@/lib/acciones';
import { requerirUsuario } from '@/lib/auth/dal';
import { esRol, PARAM_SIGUIENTE, RUTA_ACCESO_DENEGADO, rutaTrasEntrar } from '@/lib/auth/routes';
import { publicEnv } from '@/lib/env/public';
import { olvidarEntrega } from '@/lib/equipo-compartido/actions';
import { cerrarVentanaDeEntrega } from '@/lib/equipo-compartido/ventana';
import { esCuentaDePrueba } from '@/lib/auth/metodo-acceso';
import { verificarContrasenaActual } from '@/lib/auth/verificar-contrasena';
import { log } from '@/lib/log';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { cambiarContrasenaSchema, loginSchema } from '@/schemas/auth.schema';

export interface ResultadoLogin {
  error: string;
}

const MENSAJE_CREDENCIALES = 'Correo o contraseña incorrectos.';
const MENSAJE_LIMITE = 'Demasiados intentos de inicio de sesión. Espera unos minutos.';
const MENSAJE_GENERICO = 'No pudimos iniciar sesión. Inténtalo de nuevo.';

/**
 * HU-02: inicia la sesión con correo y contraseña (docentes y cuentas de prueba).
 *
 * Supabase escribe el token de sesión en cookies (vía @supabase/ssr), por lo que la sesión
 * sobrevive a recargas y nuevas pestañas. Si tiene éxito, redirige a la ruta de inicio del rol
 * y no devuelve nada.
 */
export async function iniciarSesion(
  valores: unknown,
  siguiente?: string | null
): Promise<ResultadoLogin> {
  // Los datos del cliente nunca son confiables: se vuelven a validar en el servidor.
  const datos = loginSchema.safeParse(valores);
  if (!datos.success) {
    return { error: 'Revisa los datos del formulario.' };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: datos.data.correo,
    password: datos.data.contrasena,
  });

  if (error) {
    // Mensaje genérico: no se revela si falló el correo o la contraseña.
    if (error.code === 'invalid_credentials' || error.code === 'email_not_confirmed') {
      return { error: MENSAJE_CREDENCIALES };
    }
    if (error.status === 429) {
      return { error: MENSAJE_LIMITE };
    }
    log.error('auth.login_fallo', { codigo: error.code ?? error.status });
    return { error: MENSAJE_GENERICO };
  }

  const { data: perfil, error: errorPerfil } = await supabase
    .from('usuario')
    .select('rol')
    .eq('id', data.user.id)
    .maybeSingle();

  if (errorPerfil) {
    await supabase.auth.signOut({ scope: 'local' });
    log.error('auth.perfil_no_leido', { origen: 'formulario', codigo: errorPerfil.code });
    return { error: MENSAJE_GENERICO };
  }

  if (!esRol(perfil?.rol)) {
    // Credenciales válidas pero sin rol en la plataforma: no se deja una sesión abierta.
    await supabase.auth.signOut({ scope: 'local' });
    redirect(RUTA_ACCESO_DENEGADO);
  }

  // El estudiante entra con Google. Si su cuenta tiene una contraseña es porque alguien se la
  // puso por la API de Auth (la aplicación no lo permite): no abre la sesión. La DAL rechaza
  // igual una sesión así obtenida por fuera de este formulario.
  if (perfil.rol === 'estudiante' && !esCuentaDePrueba(data.user.email)) {
    await supabase.auth.signOut({ scope: 'local' });
    log.warn('auth.estudiante_con_contrasena', { usuario_id: data.user.id });
    return { error: 'Tu cuenta entra con Google. Usa «Continuar con Google».' };
  }

  // El docente vuelve a su equipo después de entregarlo a un estudiante (modo presencial). Si
  // quien entra es el estudiante (una cuenta de prueba, con contraseña), el equipo sigue entregado.
  // Entrar con la contraseña es lo que demuestra que es él: su cuenta vuelve a aceptar Google.
  if (perfil.rol !== 'estudiante') {
    await Promise.all([olvidarEntrega(), cerrarVentanaDeEntrega(data.user.id)]);
  }
  // El docente sigue con el código de su aplicación (/verificacion), que después lo lleva ahí.
  redirect(rutaTrasEntrar(siguiente, perfil.rol));
}

/** Origen de la petición (p. ej. `https://psysim.vercel.app`), para la URL de retorno de OAuth. */
async function origenDePeticion(): Promise<string> {
  const encabezados = await headers();
  const origen = encabezados.get('origin');
  if (origen) return origen;
  const host = encabezados.get('x-forwarded-host') ?? encabezados.get('host') ?? 'localhost:3000';
  const protocolo = encabezados.get('x-forwarded-proto') ?? 'http';
  return `${protocolo}://${host}`;
}

/**
 * ¿Está activado el proveedor de Google en Supabase Auth? Si no lo está, Supabase respondería con
 * un JSON de error en lugar de la pantalla de Google. Ante cualquier duda se asume que sí.
 */
async function googleHabilitado(): Promise<boolean> {
  try {
    const respuesta = await fetch(`${publicEnv.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY },
      signal: AbortSignal.timeout(4000),
      cache: 'no-store',
    });
    if (!respuesta.ok) return true;
    const ajustes = (await respuesta.json()) as { external?: { google?: boolean } };
    return ajustes.external?.google !== false;
  } catch {
    return true;
  }
}

/**
 * Inicio de sesión con Google: estudiantes con su correo institucional y docentes cuya cuenta
 * creó el Administrador con su correo de Google.
 *
 * Supabase guarda el verificador PKCE en una cookie y devuelve la URL de Google; al volver, la
 * ruta /auth/callback canjea el código por la sesión. Solo entran los correos registrados: la
 * plataforma no admite registros abiertos.
 */
export async function iniciarSesionConGoogle(siguiente?: string | null): Promise<ResultadoLogin> {
  if (!(await googleHabilitado())) {
    return {
      error:
        'El acceso con Google aún no está habilitado. Entra con correo y contraseña o avisa al administrador de PsySim.',
    };
  }

  const supabase = await createClient();
  const retorno = new URL('/auth/callback', await origenDePeticion());
  if (siguiente) retorno.searchParams.set(PARAM_SIGUIENTE, siguiente);

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: retorno.toString(),
      queryParams: { prompt: 'select_account' },
    },
  });

  if (error || !data.url) {
    log.error('auth.google_no_iniciado', { codigo: error?.code ?? error?.status });
    return { error: 'No pudimos conectar con Google. Inténtalo de nuevo.' };
  }

  redirect(data.url as never);
}

/**
 * El usuario cambia su contraseña (con la sesión abierta y, si es docente, con el código de su
 * aplicación ya verificado: `requerirUsuario` lo exige). Si usaba la temporal que le generó el
 * Administrador, deja de pedírsele el cambio.
 *
 * Cambiarla exige la actual. Quien entra solo con Google no la conoce: Supabase le puso una al azar
 * al crear la cuenta. Para tener una, el Administrador le genera una temporal.
 */
export async function cambiarContrasena(valores: unknown): Promise<ResultadoAccion<null>> {
  const perfil = await requerirUsuario();

  const datos = cambiarContrasenaSchema.safeParse(valores);
  if (!datos.success) {
    return { ok: false, error: datos.error.issues[0]?.message ?? 'Revisa la nueva contraseña.' };
  }
  // El estudiante entra con Google: una contraseña sería una segunda puerta a su cuenta que otra
  // persona podría abrir desde un equipo compartido.
  if (perfil.rol === 'estudiante') {
    return { ok: false, error: 'Tu cuenta entra con Google: no usa contraseña.' };
  }

  const fallo = await verificarContrasenaActual(perfil.correo, datos.data.actual);
  if (fallo) {
    if (fallo === 'invalid_credentials') {
      return {
        ok: false,
        error:
          'Tu contraseña actual no es correcta. Si entras solo con Google y nunca tuviste una, pídele al administrador una contraseña temporal.',
      };
    }
    if (fallo === 'over_request_rate_limit' || fallo === '429') {
      return { ok: false, error: 'Demasiados intentos. Espera unos minutos.' };
    }
    log.error('auth.contrasena_actual_no_verificada', { codigo: fallo });
    return { ok: false, error: 'No pudimos cambiar la contraseña. Inténtalo de nuevo.' };
  }

  // La comprobación de arriba vive solo en esta acción: la API de Auth aceptaría la contraseña
  // nueva de cualquiera con un token de sesión. Para cerrarlo hay que activar en Supabase Auth
  // «Require current password when updating» y «Secure password change»; con el primero, Auth
  // exige `current_password` (se envía siempre: si el ajuste está apagado, lo ignora) y, con el
  // segundo, una sesión de más de 24 horas debe volver a entrar antes de cambiarla.
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({
    password: datos.data.nueva,
    current_password: datos.data.actual,
  });
  if (error) {
    if (error.code === 'same_password') {
      return { ok: false, error: 'La nueva contraseña debe ser distinta de la actual.' };
    }
    if (error.code === 'reauthentication_needed') {
      return {
        ok: false,
        error: 'Por seguridad, cierra la sesión, vuelve a entrar y cambia la contraseña enseguida.',
      };
    }
    if (error.code === 'weak_password') {
      return { ok: false, error: 'Esa contraseña es muy débil. Elige una más larga o variada.' };
    }
    log.error('auth.contrasena_no_cambiada', { codigo: error.code ?? error.status });
    return { ok: false, error: 'No pudimos cambiar la contraseña. Inténtalo de nuevo.' };
  }

  if (perfil.contrasenaTemporal) {
    const { error: errorMarca } = await createAdminClient()
      .from('usuario')
      .update({ contrasena_temporal: false })
      .eq('id', perfil.id);
    if (errorMarca) log.error('auth.marca_temporal_no_quitada', { codigo: errorMarca.code });
  }

  return { ok: true, datos: null };
}

/**
 * HU-04: cierra la sesión en este dispositivo. Invalida el refresh token en Supabase y
 * elimina las cookies de sesión. La limpieza del store y la navegación las hace el cliente.
 */
export async function cerrarSesion(): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut({ scope: 'local' });

  if (error) {
    // signOut elimina las cookies locales aunque falle la revocación remota.
    log.warn('auth.cierre_no_revocado', { codigo: error.code ?? error.status });
  }
}
