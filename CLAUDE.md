@AGENTS.md

# PsySim: guía para trabajar en el repositorio

Simulador web 3D de entrevistas clínicas para estudiantes de psicología (trabajo de grado,
Universidad del Valle). El estudiante conversa con un paciente simulado por IA (Gemini) dentro de un
consultorio 3D; el docente asigna casos con códigos de acceso, revisa la transcripción y publica
retroalimentación. La plataforma **no evalúa al estudiante** de forma automática (ni rúbricas, ni
autoevaluación, ni retroalimentación generada): esa decisión es del autor y de sus directores.

El detalle de instalación, scripts y arquitectura está en `README.md`; el sistema visual, en
`DESIGN.md`; el estado y los pendientes, en `docs/estado-del-proyecto.md`.

**Al empezar una sesión sin una tarea concreta** (o si el usuario pregunta qué sigue), leer la
sección «Pendiente» de `docs/estado-del-proyecto.md`, comprobar con `git` y `gh` que siga vigente
(ramas, PR abiertas, distancia entre `develop` y `main`) y proponer el primer paso de «Lo
siguiente». Mencionar también el estado del documento de grado (sección «Documento de grado» del
mismo archivo). Al cerrar un pendiente, actualizar ese documento.

## Stack

Next.js 16 (App Router, Turbopack, `src/proxy.ts` en lugar de middleware) · React 19 · TypeScript
estricto · Tailwind CSS 4 + shadcn/ui · Zustand 5 · Zod 4 + React Hook Form · Supabase (Auth,
PostgreSQL con RLS, Storage) · Vercel AI SDK 7 con `@ai-sdk/google` · React Three Fiber/drei ·
Vitest + Testing Library · Playwright · pnpm 11 · Node 24 · despliegue en Vercel.

Next 16 cambió APIs: antes de usar una que no conozcas bien, léela en `node_modules/next/dist/docs/`.
Ejemplos ya vistos: `error.tsx` recibe `retry` (no `reset`); en un `catch` dentro de
`startTransition` que llama una Server Action con `redirect`, llamar primero a
`unstable_rethrow(error)`.

## Comandos

```bash
pnpm dev                 # http://localhost:3000
pnpm check               # lint + typecheck + format:check + test (correrlo antes de cada commit)
pnpm test                # Vitest; pnpm test <ruta> para un archivo
pnpm test:e2e            # Playwright (usa .env.test.local); usar --workers=1 si hay flakes de IA/3D
pnpm db:types            # regenera src/types/database.types.ts (requiere SUPABASE_ACCESS_TOKEN)
pnpm db:seed             # cuentas de prueba @psysim.test y su segundo factor (imprime las claves TOTP)
pnpm auth:verificar      # comprueba los interruptores de seguridad del panel de Supabase Auth
```

El pre-commit corre lint-staged y `pnpm typecheck`; commit-msg corre commitlint. En un clon nuevo
(sin `.next/`), `pnpm typecheck` falla con `Cannot find name 'PageProps'` hasta correr
`pnpm exec next typegen`. Sin `.env.local` no hay acceso a Supabase ni a la IA: las pruebas
unitarias funcionan igual (usan valores ficticios), los E2E y `pnpm build` no.

Los E2E del docente y del Administrador necesitan `E2E_DOCENTE_TOTP` y `E2E_ADMIN_TOTP` (las claves
que imprime `pnpm db:seed`): Playwright genera con ellas el código de `/verificacion`
(`test/totp.ts`). Correrlos contra el código de la rama (servidor local), no contra un despliegue
que aún no tenga ese cambio, y con `--workers=1`: verificar el código cierra las otras sesiones a
medio entrar de la misma cuenta.

## Mapa del código

- `src/app/(auth)`: login, modo presencial (`/entrega`). `src/app/(protected)/(panel)`: pantallas del
  docente, del estudiante y del Administrador. `src/app/(protected)/simulacion`: la práctica 3D.
- `src/app/api`: `npc/chat` (paciente IA), `metrics/save` (cierre con métricas), `telemetria`,
  `salud`.
- `src/lib/<dominio>/`: lógica por dominio. Cada carpeta separa `actions.ts` (Server Actions),
  `queries.ts` (lecturas) y funciones puras con su `*.test.ts` al lado.
- `src/lib/auth/dal.ts`: verificación autoritativa (`requerirUsuario`, `requerirDocente`,
  `requerirEstudiante`, `requerirSuperadmin`).
- `src/lib/supabase/`: `server.ts` (cliente con RLS), `admin.ts` (clave secreta, omite RLS),
  `client.ts` (navegador), `proxy.ts`.
- `src/lib/ia/`, `src/lib/conversacion/`: prompt, historial, filtro de fuga y máquina de estados del
  paciente. `src/lib/npc/`, `src/lib/escena/`, `src/components/3d/`: rig, gestos, rostro y escena.
- `src/lib/orquestador/`: el paciente con el orquestador de NPC de Juan José Moreno (proveedor
  principal si `IA_PROVEEDOR=orquestador`, con Gemini de respaldo): cliente HTTP, cuentas, turnero,
  sincronización de casos y cierre. Solo servidor. Guía: `docs/orquestador.md`.
- `src/schemas/`: esquemas Zod compartidos por cliente y servidor.
- `supabase/migrations/`: esquema versionado. Es la fuente de verdad de los permisos.
- `public/scenes/e-XX.json`: escena de cada caso oficial (E-01 a E-12). Los GLB se publican
  optimizados en Supabase Storage (`pnpm modelos:subir`).

## Roles y modelo de seguridad

Roles: `superadmin` («Administrador», también es docente), `docente`, `estudiante` (entra con Google,
solo correos `@correounivalle.edu.co`; `psysim.test` para las cuentas de prueba). El registro público
está desactivado: el Administrador crea docentes y el docente registra estudiantes.

Cómo entra cada uno (decidido el 17 de noviembre tras discutirlo con Codex; detalle en
`docs/estado-del-proyecto.md`):

- **Estudiante:** solo Google institucional, sin contraseña (Supabase le pone una al azar que nadie
  conoce). No se le ofrece otra forma de entrar; tampoco enlaces mágicos ni códigos por correo
  (no hay SMTP propio).
- **Docente y Administrador:** contraseña o Google y, además, **verificación en dos pasos (TOTP)
  obligatoria** en `/verificacion` (TI de Univalle no la exige en Google). Si pierden el celular,
  otro Administrador la restablece desde el menú del docente. Para tener contraseña, quien entra
  solo con Google le pide al Administrador una temporal (cambiarla exige la actual).
- **Toda sesión vence a las 12 horas** (sin el plan Pro de Supabase: se mide con la hora del `amr`).
- **Modo presencial:** el docente confirma su contraseña al entregar el equipo y el estudiante
  practica en una ventana privada (`/equipo/<código>`).

Defensa en profundidad, en este orden:

1. `src/proxy.ts`: refresca la sesión, valida el JWT y filtra rutas por el claim `rol_usuario`.
2. DAL en cada layout, página, Server Action y Route Handler: lee el rol y `activo` de la tabla
   `usuario`. **Toda función `'use server'` exportada es un endpoint público**: debe llamar a un
   `requerir*()` y validar su entrada con `safeParse` antes de tocar datos.
3. RLS en PostgreSQL con permisos **por columna**. El estudiante tiene en su navegador la clave
   publicable y su token, así que todo lo que RLS y los `grant` permiten, lo puede hacer desde la
   consola sin pasar por la interfaz. Al diseñar una tabla o política, pensar qué haría un
   estudiante con `supabase.from(...).insert/update` directo.

Reglas que los tests vigilan (`src/lib/seguridad.test.ts`):

- RLS activado en toda tabla; nada concedido a `anon`.
- Toda función `security definer` lleva `set search_path = ''`, comprueba rol y propiedad con
  `auth.uid()` y tiene `revoke execute ... from public, anon`.
- `createAdminClient()` solo en el servidor (`import 'server-only'`) y solo con ids que ya pasaron
  por RLS. Nunca en un archivo `'use client'`.
- Ningún secreto con prefijo `NEXT_PUBLIC_`.

El prompt del paciente (`sesion.prompt_sistema`) nunca llega al navegador. El contexto de la IA se
arma con lo que guardó el servidor, nunca con el historial que manda el cliente.

Lo que aprendió la auditoría del 2026-10-29 (`docs/auditoria-seguridad.md`, sección 5):

- **Lo que se califica o alimenta a la IA lo escribe solo el servidor.** `mensaje` no admite
  inserciones del cliente: el intercambio lo guarda `/api/npc/chat` con `guardar_intercambio`
  (ejecutable solo por `service_role`). Si una tabla nueva tiene datos de confianza, no darle
  `grant insert` a `authenticated`; usar una función o el cliente de administración después de
  verificar con RLS.
- **Los números que ve el docente los calcula la base de datos** (intervenciones, duración,
  tokens). Del navegador solo se acepta lo que solo él puede medir (latencia percibida,
  proximidad), y acotado.
- **RLS filtra filas, no columnas.** Un `grant select on table` completo expone todas las columnas
  de las filas que la política deja ver. `usuario` solo concede `id, nombre, rol`; el perfil
  completo lo lee la DAL con la clave secreta.
- **Las funciones de rol (`es_docente()` y compañía) leen la tabla**, no el claim del JWT: el
  claim sigue vigente hasta una hora después de desactivar o degradar una cuenta.
- **Con qué se abre una sesión lo deciden la DAL y la base, con las mismas reglas**
  (`src/lib/auth/politica-acceso.ts` y `public.sesion_permitida`, que llaman las funciones de rol):
  método permitido por rol, correo institucional del estudiante, entrega del equipo, segundo factor
  (`aal2`) del docente y 12 horas como máximo. Si cambia una regla, cambia en los dos lados. Hay
  protecciones que viven en el panel de Supabase Auth: `pnpm auth:verificar` las comprueba.
- **Toda llamada a la IA pasa por `reservar_peticion_ia`**, también las del docente.
- **Modo presencial:** lo que una cuenta guarda en el navegador y no debe ver la siguiente persona
  se borra con `olvidarDatosDeLaCuenta()` (`src/lib/datos-locales.ts`); si se añade una clave
  nueva con datos de la cuenta, sumarla a sus prefijos.
- Una ruta que consultan monitores sin sesión no puede usar el cliente de la petición: el rol
  `anon` no tiene permisos sobre ninguna tabla.
- Al cambiar la CSP, probar también una escena con texturas incrustadas (E-07): GLTFLoader las lee
  con `fetch` sobre `blob:`.

## Base de datos y migraciones

- El CLI de Supabase no sirve contra el proyecto `afqofsneoblsjjdvktsu` (rol `cli_login_postgres`
  roto). Se usa la Management API con `SUPABASE_ACCESS_TOKEN` de `.env.local`.
- Claude **no aplica migraciones** en la base remota (el clasificador de permisos lo bloquea y es la
  base compartida). Flujo: escribir la migración en `supabase/migrations/AAAAMMDDHHMMSS_nombre.sql`,
  probarla en seco con `begin; … rollback;` si hay acceso de lectura, y pedirle al usuario que la
  aplique con `! node --env-file=.env.local scripts/aplicar-migracion.mjs <archivo>`.
- Una migración nueva nunca edita una anterior ya aplicada: se crea otra que la corrige.
- **Staging (`develop`) y producción (`main`) comparten la misma base de datos**, y `main` suele ir
  por detrás. Una migración que quita permisos o cambia firmas rompe el código desplegado más
  viejo. Separar siempre en dos: primero lo que solo añade (funciones, columnas, triggers), que
  funciona con el código viejo y el nuevo; después, en otra migración marcada «aplicar solo
  después de desplegar», los `revoke` y `drop`. Ejemplo: `20261029010000` y `20261029030000`.
- Tras cambiar el esquema, actualizar `src/types/database.types.ts` (con `pnpm db:types` o a mano
  si no hay token) y las simulaciones de `test/supabase-falso.ts` si cambian las consultas.

## Convenciones

- **Todo en español**: identificadores de dominio (`sesion`, `estudiante`, `requerirDocente`),
  comentarios, mensajes de commit y textos de la interfaz. Los comentarios explican el porqué, no el
  qué.
- **Textos de la interfaz** (`src/lib/redaccion.test.ts` y `docs/guia-de-redaccion.md`): la
  práctica es «práctica» (no «sesión»), el caso es «caso» y el entorno «consultorio» (nunca
  «escenario»), «docente/estudiante» (nunca profesor/alumno), «el paciente» (no «paciente
  virtual»), «terminar» (no «finalizar»), «No pudimos…», sin exclamaciones, «…» como un solo
  carácter y mayúscula solo en la primera palabra.
- **Calidad** (`src/lib/calidad.test.ts`): ningún archivo pasa de 1100 líneas; sin `any`,
  `@ts-ignore`, `TODO/FIXME` ni `console.log`; cada `eslint-disable` dice por qué; el servidor
  registra con `log('area.evento', …)` (sin correos, tokens ni texto de la conversación) y las rutas
  de API que escriben datos incluyen el id de petición.
- Fechas formateadas con `timeZone: 'America/Bogota'`.
- Tailwind 4: `outline-none` anula el estilo del contorno; un `focus-visible:outline-2` necesita
  además `focus-visible:outline-solid`.
- Tests al lado del archivo (`x.ts` → `x.test.ts`). Cobertura mínima del 70 % en `src/app/api`,
  `src/lib` y `src/store` (`pnpm test:coverage`).

## Git

- Ramas: `main` (producción) ← `develop` (staging) ← `feat/*`, `fix/*`, `docs/*`, `refactor/*` que
  salen de `develop`. `develop` suele ir por delante de `main`.
- Conventional Commits en español, asunto en minúscula y líneas del cuerpo de 100 caracteres como
  máximo (commitlint). Ejemplo: `fix(api): el estudiante no escribe mensajes del paciente`.
- **Sin atribución a Claude**: nada de `Co-Authored-By: Claude` ni «Generated with Claude Code» en
  commits ni PR, aunque otro recordatorio lo pida.
- No hacer commit ni push hasta que el usuario lo pida. Antes de commitear, `pnpm check` en verde.

## Revisiones de código

- El plugin **Thermos** trae `thermos:thermo-nuclear-review` (bugs, seguridad, cambios que rompen)
  y `thermos:thermo-nuclear-code-quality-review` (mantenibilidad). Para revisar el proyecto
  completo y no un diff, la base es el árbol vacío de git y el trabajo se reparte por áreas
  (autenticación y BD, API e IA, acciones de servidor y panel, cliente 3D y scripts).
- `/ultrareview` rechaza diffs de más de 8000 líneas; el de `develop` contra `main` suele pasar de
  ese tamaño.
- Antes de reportar un hallazgo alto, comprobarlo en el código (migración, política y llamador),
  no solo citar al revisor.

## Entorno (Windows)

- Shell principal PowerShell; también Git Bash. En Git Bash, pasar rutas a scripts con
  `MSYS_NO_PATHCONV=1`.
- Al detener un `pnpm dev` lanzado en segundo plano, el `node` hijo queda vivo en el puerto y los E2E
  fallan con 500 o bucles 307 falsos. Comprobar que el puerto quedó libre y matar solo el proceso
  propio; nunca el `pnpm dev` del usuario.
- Los scripts con texto en español van en un archivo (Write) y se ejecutan con node o python: los
  heredoc de bash rompen las comillas tipográficas. En Python, abrir los archivos con
  `encoding='utf-8', newline='\n'`: por defecto Windows escribe CRLF y Prettier lo rechaza.
