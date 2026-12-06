-- =============================================================================
-- APLICAR SOLO DESPUÉS DE DESPLEGAR en producción (`main`) el código de la verificación en dos
-- pasos (/verificacion) y de que el docente y el Administrador hayan configurado su aplicación.
-- Con el código anterior, ningún docente llega a `aal2` y la base dejaría de entregarle datos.
--
-- Revisión del inicio de sesión del 17 de noviembre de 2026 (con Codex). Completa
-- `public.sesion_permitida` (migración `20261118010000`) con dos reglas que la DAL ya aplica
-- (`src/lib/auth/politica-acceso.ts`):
--
-- 1. Segundo factor: el docente y el Administrador leen las conversaciones de sus estudiantes, y TI
--    de la universidad no exige la verificación en dos pasos en las cuentas de Google. Su sesión
--    tiene que haber verificado el código de la aplicación de autenticación (`aal2`). El
--    estudiante no lo necesita: solo ve lo suyo.
-- 2. Duración máxima: una sesión vale 12 horas desde que se abrió (`DURACION_MAXIMA_SESION_S`).
--    Supabase solo la limita en el plan de pago; sin esto, una sesión olvidada en una sala de
--    cómputo se renueva sola durante semanas. La hora del `amr` es la del inicio de sesión:
--    renovar el token no la cambia. Sin la hora, la sesión no vale.
-- =============================================================================

create or replace function public.sesion_permitida(
  p_rol public.rol_usuario,
  p_correo text,
  p_entrega_hasta timestamptz
)
returns boolean
language sql
stable
set search_path = ''
as $$
  with amr as (
    -- `amr` es una lista de `{ method, timestamp }` (o, en el formato antiguo, de textos).
    select case jsonb_typeof(e) when 'string' then e #>> '{}' else e ->> 'method' end as metodo,
           case when jsonb_typeof(e -> 'timestamp') = 'number'
                then (e ->> 'timestamp')::numeric end as momento
      from jsonb_array_elements(
             case when jsonb_typeof((select auth.jwt()) -> 'amr') = 'array'
                  then (select auth.jwt()) -> 'amr'
                  else '[]'::jsonb end
           ) as e
  ),
  cuenta as (
    select lower(p_correo) like '%@psysim.test' as de_prueba
  ),
  permitidos as (
    select case
             when p_rol <> 'estudiante' then array['password', 'oauth']
             when (select de_prueba from cuenta) then array['oauth', 'password']
             else array['oauth']
           end as metodos
  )
  select
    -- Al menos un método con el que esa cuenta puede abrir la sesión…
    exists (
      select 1 from amr, permitidos where amr.metodo = any (permitidos.metodos)
    )
    -- …y ninguno que PsySim no ofrezca.
    and not exists (
      select 1 from amr, permitidos
       where amr.metodo is null
          or not (amr.metodo = any (permitidos.metodos) or amr.metodo in ('totp', 'mfa/totp'))
    )
    -- El estudiante, con su correo institucional.
    and (
      p_rol <> 'estudiante'
      or (select de_prueba from cuenta)
      or lower(p_correo) like '%@correounivalle.edu.co'
    )
    -- Tras entregar su equipo, el docente no vale con Google abierto durante la entrega. La entrega
    -- dura 4 horas (`DURACION_ENTREGA_S` en `src/lib/equipo-compartido/entrega.ts`): empezó 14 400
    -- segundos antes de `entrega_hasta`. Sin la hora del acceso, se toma como posterior.
    and not (
      p_rol <> 'estudiante'
      and p_entrega_hasta is not null
      and p_entrega_hasta > now()
      and exists (
        select 1 from amr
         where amr.metodo = 'oauth'
           and (amr.momento is null
                or amr.momento >= floor(extract(epoch from p_entrega_hasta)) - 14400)
      )
    )
    -- Nuevo: el docente y el Administrador, con el código de su aplicación (`aal2`).
    and (p_rol = 'estudiante' or coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2')
    -- Nuevo: 12 horas (43 200 segundos) desde el inicio de sesión más reciente.
    and coalesce(
      (select max(amr.momento) from amr, permitidos where amr.metodo = any (permitidos.metodos)),
      0
    ) >= floor(extract(epoch from now())) - 43200;
$$;

comment on function public.sesion_permitida(public.rol_usuario, text, timestamptz) is
  'true si la sesión de la petición (su `amr` y su `aal`) vale para una cuenta con ese rol, correo y entrega: método permitido, correo institucional del estudiante, entrega del equipo, segundo factor del docente y 12 horas como máximo. Repite src/lib/auth/politica-acceso.ts.';

revoke execute on function public.sesion_permitida(public.rol_usuario, text, timestamptz)
  from public, anon, authenticated;
