import { type BrowserContext, type Page, expect } from '@playwright/test';

import { codigoTotpVigente } from '../test/totp';

/**
 * El docente y el Administrador entran además con el código de su aplicación de autenticación:
 * `totp` es la clave que imprimió `pnpm db:seed` al configurarla.
 */
export const docente = {
  correo: process.env.E2E_DOCENTE_CORREO ?? '',
  contrasena: process.env.E2E_DOCENTE_CONTRASENA ?? '',
  totp: process.env.E2E_DOCENTE_TOTP ?? '',
};

export const sinRol = {
  correo: process.env.E2E_SIN_ROL_CORREO ?? '',
  contrasena: process.env.E2E_SIN_ROL_CONTRASENA ?? '',
};

export const estudiante = {
  correo: process.env.E2E_ESTUDIANTE_CORREO ?? '',
  contrasena: process.env.E2E_ESTUDIANTE_CONTRASENA ?? '',
};

/** Otro estudiante, para comprobar que un código ajeno no sirve. */
export const estudiante2 = {
  correo: process.env.E2E_ESTUDIANTE2_CORREO ?? '',
  contrasena: process.env.E2E_ESTUDIANTE2_CONTRASENA ?? '',
};

/** Administrador de prueba (`pnpm db:seed` crea admin@psysim.test). */
export const administrador = {
  correo: process.env.E2E_ADMIN_CORREO ?? '',
  contrasena: process.env.E2E_ADMIN_CONTRASENA ?? '',
  totp: process.env.E2E_ADMIN_TOTP ?? '',
};

export const hayCredenciales = Boolean(docente.correo && docente.contrasena && docente.totp);

/** Un evento de la respuesta por partes de /api/npc/chat (Server-Sent Events). */
export const eventoChat = (tipo: string, datos: object = {}) =>
  `event: ${tipo}\ndata: ${JSON.stringify(datos)}\n\n`;

/**
 * Respuesta completa del paciente tal como la devuelve /api/npc/chat, llegue como un JSON o por
 * partes (en ese caso viene en el evento `fin`).
 */
export async function respuestaDelChat(respuesta: {
  text(): Promise<string>;
  headers(): Record<string, string>;
}): Promise<{ respuesta_npc: string; tokens_entrada: number | null; cierre: string | null }> {
  const texto = await respuesta.text();
  if (!(respuesta.headers()['content-type'] ?? '').includes('text/event-stream')) {
    return JSON.parse(texto);
  }
  const fin = texto.split('\n\n').find(bloque => bloque.startsWith('event: fin\n'));
  if (!fin) throw new Error('La respuesta por partes terminó sin el evento «fin».');
  return JSON.parse(fin.slice(fin.indexOf('data: ') + 'data: '.length)).respuesta;
}

export const hayCredencialesAdmin = Boolean(
  administrador.correo && administrador.contrasena && administrador.totp
);
export const MOTIVO_SIN_ADMIN =
  'Define E2E_ADMIN_CORREO, E2E_ADMIN_CONTRASENA y E2E_ADMIN_TOTP (pnpm db:seed)';

/**
 * Los flujos del estudiante necesitan su cuenta de prueba (con contraseña: los reales entran con
 * Google, que no se puede automatizar) y la clave secreta para preparar datos.
 */
export const hayCredencialesEstudiante = Boolean(
  hayCredenciales && estudiante.correo && estudiante.contrasena && process.env.SUPABASE_SECRET_KEY
);
export const MOTIVO_SIN_ESTUDIANTE =
  'Define E2E_ESTUDIANTE_CORREO, E2E_ESTUDIANTE_CONTRASENA y SUPABASE_SECRET_KEY (pnpm db:seed)';

export async function iniciarSesion(page: Page, correo: string, contrasena: string) {
  await page.goto('/login?docente=1');
  await page.getByLabel('Correo institucional').fill(correo);
  await page.getByLabel('Contraseña', { exact: true }).fill(contrasena);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
}

/** Segundo paso del docente: el código de su aplicación en /verificacion. */
export async function escribirCodigo(page: Page, clave: string) {
  await expect(page).toHaveURL(/\/verificacion/);
  await page.getByLabel('Código de 6 números').fill(await codigoTotpVigente(clave));
  await page.getByRole('button', { name: 'Verificar', exact: true }).click();
}

export async function iniciarSesionComoDocente(page: Page) {
  await iniciarSesion(page, docente.correo, docente.contrasena);
  await escribirCodigo(page, docente.totp);
  await expect(page).toHaveURL(/\/inicio$/);
}

export async function iniciarSesionComoAdmin(page: Page) {
  await iniciarSesion(page, administrador.correo, administrador.contrasena);
  await escribirCodigo(page, administrador.totp);
  await expect(page).toHaveURL(/\/inicio$/);
}

export async function iniciarSesionComoEstudiante(page: Page, cuenta = estudiante) {
  await iniciarSesion(page, cuenta.correo, cuenta.contrasena);
  await expect(page).toHaveURL(/\/practicas$/);
}

/** Cookies de sesión de Supabase (`sb-<ref>-auth-token`, posiblemente en fragmentos). */
export async function cookiesDeSesion(context: BrowserContext) {
  return (await context.cookies()).filter(c => /^sb-.+-auth-token(\.\d+)?$/.test(c.name));
}

/** Reconstruye y decodifica la sesión guardada en las cookies de Supabase. */
export async function leerSesion(context: BrowserContext): Promise<{ access_token: string }> {
  const fragmentos = (await cookiesDeSesion(context)).sort((a, b) => a.name.localeCompare(b.name));
  const valor = fragmentos.map(c => c.value).join('');
  const json = valor.startsWith('base64-')
    ? Buffer.from(valor.slice('base64-'.length), 'base64url').toString('utf8')
    : decodeURIComponent(valor);
  return JSON.parse(json);
}
