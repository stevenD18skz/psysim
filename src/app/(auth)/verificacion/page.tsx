import { ShieldCheck } from 'lucide-react';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { MarcaPsySim } from '@/components/layout/marca-psysim';
import { obtenerSesionUsuario } from '@/lib/auth/dal';
import { PARAM_ERROR_LOGIN } from '@/lib/auth/google';
import {
  PARAM_SIGUIENTE,
  RUTA_ACCESO_DENEGADO,
  RUTA_LOGIN,
  rutaSiguienteSegura,
} from '@/lib/auth/routes';
import { log } from '@/lib/log';
import { createClient } from '@/lib/supabase/server';

import { BotonSalir } from './boton-salir';
import { FormularioCodigo } from './formulario-codigo';
import { Inscripcion } from './inscripcion';

export const metadata: Metadata = {
  title: 'Verificación en dos pasos',
  robots: { index: false, follow: false },
};

/**
 * Segundo paso del acceso del docente y del Administrador: el código de su aplicación de
 * autenticación. La primera vez la configura (QR); después solo escribe el código. Hasta entonces
 * la DAL no le abre el panel (`requerirUsuario` redirige aquí) y la base de datos no le entrega
 * datos (`es_docente()` exige `aal2`).
 *
 * El proxy la trata como pública: aquí decide la DAL. Quien no tiene nada que verificar sigue a su
 * destino.
 */
export default async function VerificacionPage({ searchParams }: PageProps<'/verificacion'>) {
  const valor = (await searchParams)[PARAM_SIGUIENTE];
  const siguiente = typeof valor === 'string' ? valor : null;

  const sesion = await obtenerSesionUsuario();
  if (sesion.estado === 'sin-sesion') redirect(RUTA_LOGIN);
  if (sesion.estado === 'vencida') redirect(`${RUTA_LOGIN}?${PARAM_ERROR_LOGIN}=vencida`);
  if (sesion.estado === 'sin-permiso') redirect(RUTA_ACCESO_DENEGADO);
  if (!sesion.verificacionPendiente) redirect(rutaSiguienteSegura(siguiente, sesion.perfil.rol));

  const supabase = await createClient();
  const { data: factores, error } = await supabase.auth.mfa.listFactors();
  if (error) {
    // Sin la lista no se sabe si toca configurar o verificar: el error.tsx ofrece reintentar.
    log.error('auth.factores_no_leidos', { codigo: error.code ?? error.status });
    throw new Error('No pudimos leer la verificación de la cuenta.');
  }
  const inscrito = factores.totp.length > 0;

  return (
    <main className="flex min-h-svh flex-1 flex-col items-center justify-center gap-8 bg-background px-4 py-12">
      <MarcaPsySim className="h-8" />
      <section className="flex w-full max-w-md flex-col gap-5 rounded-2xl border bg-card p-7">
        <span className="flex size-12 items-center justify-center rounded-full bg-salvia-suave text-salvia-oscuro">
          <ShieldCheck className="size-6" aria-hidden />
        </span>
        {inscrito ? (
          <>
            <div className="flex flex-col gap-2">
              <h1 className="text-2xl leading-tight font-bold tracking-[-0.02em]">
                Escribe tu código
              </h1>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Abre tu aplicación de autenticación y escribe el código de 6 números de PsySim.
                Cambia cada 30 segundos.
              </p>
            </div>
            <FormularioCodigo siguiente={siguiente} />
            <p className="text-sm leading-relaxed text-muted-foreground">
              ¿Perdiste tu celular? Pídele al administrador de PsySim que restablezca tu
              verificación en dos pasos.
            </p>
          </>
        ) : (
          <>
            <div className="flex flex-col gap-2">
              <h1 className="text-2xl leading-tight font-bold tracking-[-0.02em]">
                Protege tu cuenta con un segundo paso
              </h1>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Como docente lees las conversaciones de tus estudiantes. Por eso, además de tu
                contraseña o de Google, PsySim te pide un código de una aplicación de autenticación
                de tu celular, como Google Authenticator o Microsoft Authenticator. Se configura una
                sola vez.
              </p>
            </div>
            <Inscripcion siguiente={siguiente} />
            <p className="text-sm leading-relaxed text-muted-foreground">
              Si cambias o pierdes tu celular, el administrador de PsySim puede restablecer este
              paso.
            </p>
          </>
        )}
        <BotonSalir />
      </section>
    </main>
  );
}
