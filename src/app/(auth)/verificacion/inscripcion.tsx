'use client';

import { AlertCircle, Loader2, Smartphone } from 'lucide-react';
import Image from 'next/image';
import { useState, useTransition } from 'react';

import { sinPerderElPanel } from '@/components/comun/sin-perder-el-panel';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  confirmarInscripcion,
  iniciarInscripcion,
  type InscripcionIniciada,
} from '@/lib/auth/segundo-factor';

import { CampoCodigo } from './campo-codigo';

/** La clave en grupos de cuatro, para copiarla a mano sin perderse. */
function enGrupos(secreto: string): string {
  return secreto.replace(/(.{4})(?=.)/g, '$1 ');
}

/**
 * Primera vez: el docente configura su aplicación de autenticación. Primero pide el QR (crear el
 * factor es un cambio en la cuenta: no se hace solo por abrir la página) y después confirma con el
 * primer código, que es lo que demuestra que la aplicación quedó bien configurada.
 */
export function Inscripcion({ siguiente }: { siguiente: string | null }) {
  const [inscripcion, setInscripcion] = useState<InscripcionIniciada | null>(null);
  const [codigo, setCodigo] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [trabajando, startTransition] = useTransition();

  const preparar = () => {
    setError(null);
    startTransition(
      sinPerderElPanel(async () => {
        const resultado = await iniciarInscripcion();
        if (!resultado.ok) {
          setError(resultado.error);
          return;
        }
        setInscripcion(resultado.datos);
      })
    );
  };

  const confirmar = (evento: React.FormEvent) => {
    evento.preventDefault();
    if (!inscripcion) return;
    setError(null);
    startTransition(
      sinPerderElPanel(async () => {
        // Si el código es correcto, la acción redirige y no devuelve nada.
        const resultado = await confirmarInscripcion(
          { factorId: inscripcion.factorId, codigo },
          siguiente
        );
        if (resultado && !resultado.ok) {
          setError(resultado.error);
          setCodigo('');
        }
      })
    );
  };

  if (!inscripcion) {
    return (
      <div className="flex flex-col gap-4">
        {error && (
          <Alert variant="destructive" role="alert">
            <AlertCircle aria-hidden />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <Button
          type="button"
          size="lg"
          onClick={preparar}
          disabled={trabajando}
          aria-busy={trabajando}
        >
          {trabajando ? (
            <Loader2 className="animate-spin" aria-hidden />
          ) : (
            <Smartphone aria-hidden />
          )}
          Configurar mi aplicación
        </Button>
      </div>
    );
  }

  return (
    <form
      noValidate
      onSubmit={confirmar}
      className="flex flex-col gap-5"
      aria-label="Confirmar aplicación"
    >
      <ol className="flex flex-col gap-5 text-sm leading-relaxed">
        <li className="flex flex-col gap-3">
          <span>
            <span className="font-semibold">1.</span> Abre tu aplicación, elige agregar una cuenta y
            escanea este código.
          </span>
          <Image
            src={inscripcion.qr}
            alt="Código QR para agregar PsySim a tu aplicación de autenticación"
            width={176}
            height={176}
            unoptimized
            className="self-center rounded-lg border bg-white p-2"
          />
          <span className="text-muted-foreground">
            ¿No puedes escanearlo? Escribe esta clave en la aplicación:{' '}
            <code
              aria-label="Clave de la aplicación"
              className="font-mono font-semibold break-all text-foreground select-all"
            >
              {enGrupos(inscripcion.secreto)}
            </code>
          </span>
        </li>
        <li className="flex flex-col gap-3">
          <span>
            <span className="font-semibold">2.</span> Escribe el código de 6 números que muestra la
            aplicación para PsySim.
          </span>
          <CampoCodigo
            valor={codigo}
            onCambio={setCodigo}
            deshabilitado={trabajando}
            error={error}
          />
        </li>
      </ol>
      <Button type="submit" size="lg" disabled={trabajando} aria-busy={trabajando}>
        {trabajando && <Loader2 className="animate-spin" aria-hidden />}
        {trabajando ? 'Confirmando…' : 'Confirmar y entrar'}
      </Button>
    </form>
  );
}
