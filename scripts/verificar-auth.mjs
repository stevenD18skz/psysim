/**
 * Comprueba que la configuración de Supabase Auth del proyecto siga como PsySim la necesita. Varias
 * protecciones viven en interruptores del panel de Supabase, no en el código ni en las migraciones:
 * si alguien los apaga, nada falla a la vista, pero se abre una puerta. Este script los lee (solo
 * lectura, con la Management API) y termina con error si alguno cambió.
 *
 *   pnpm auth:verificar
 *
 * Requiere SUPABASE_ACCESS_TOKEN en .env.local. No imprime el token ni ningún secreto de la
 * configuración. No va en /api/salud: esa ruta es pública y no debe tener esta credencial.
 */

const PROYECTO = 'afqofsneoblsjjdvktsu';

/** Ajuste, valor esperado y por qué importa. */
const ESPERADOS = [
  ['disable_signup', true, 'nadie crea su propia cuenta: el docente registra a sus estudiantes'],
  [
    'security_update_password_require_current_password',
    true,
    'el estudiante (que no conoce su contraseña al azar) no puede ponerse una desde la consola',
  ],
  [
    'security_update_password_require_reauthentication',
    true,
    'una sesión vieja no cambia la contraseña sin volver a entrar',
  ],
  ['mfa_totp_enroll_enabled', true, 'el docente configura su aplicación de autenticación'],
  ['mfa_totp_verify_enabled', true, 'el docente verifica el código de su aplicación'],
  ['external_google_enabled', true, 'los estudiantes entran con Google'],
  ['external_email_enabled', true, 'el docente entra con correo y contraseña'],
  ['external_anonymous_users_enabled', false, 'no hay sesiones anónimas'],
  ['external_phone_enabled', false, 'no se entra con el teléfono'],
  [
    'refresh_token_rotation_enabled',
    true,
    'un token de renovación robado deja de servir al usarse',
  ],
];

const token = process.env.SUPABASE_ACCESS_TOKEN;
if (!token) {
  console.error('✖ Falta SUPABASE_ACCESS_TOKEN en .env.local.');
  process.exit(1);
}

const respuesta = await fetch(`https://api.supabase.com/v1/projects/${PROYECTO}/config/auth`, {
  headers: { Authorization: `Bearer ${token}` },
});
if (!respuesta.ok) {
  console.error(`✖ Supabase respondió ${respuesta.status} al leer la configuración de Auth.`);
  process.exit(1);
}
const configuracion = await respuesta.json();

let cambiados = 0;
for (const [ajuste, esperado, motivo] of ESPERADOS) {
  const valor = configuracion[ajuste];
  const bien = valor === esperado;
  if (!bien) cambiados++;
  console.log(
    `${bien ? '✔' : '✖'} ${ajuste} = ${valor}${bien ? '' : ` (debe ser ${esperado}: ${motivo})`}`
  );
}

// Sin SMTP propio, Supabase solo envía correos a los miembros del proyecto: PsySim no depende del
// correo (no hay enlaces mágicos ni recuperación por correo), así que solo se informa.
console.log(
  `· SMTP propio: ${configuracion.smtp_host ? 'configurado' : 'no (no se envían correos)'}`
);

if (cambiados > 0) {
  console.error(`✖ ${cambiados} ajustes de Auth no están como PsySim los necesita.`);
  process.exit(1);
}
console.log('✔ La configuración de Auth está como PsySim la necesita.');
