'use client';

import { Loader2 } from 'lucide-react';
import { useState, useTransition } from 'react';

import { sinPerderElPanel } from '@/components/comun/sin-perder-el-panel';
import { Button } from '@/components/ui/button';
import { verificarCodigo } from '@/lib/auth/segundo-factor';

import { CampoCodigo } from './campo-codigo';

/** Cada vez que el docente entra: el código de su aplicación de autenticación. */
export function FormularioCodigo({ siguiente }: { siguiente: string | null }) {
  const [codigo, setCodigo] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [verificando, startTransition] = useTransition();

  const enviar = (evento: React.FormEvent) => {
    evento.preventDefault();
    setError(null);
    startTransition(
      sinPerderElPanel(async () => {
        // Si el código es correcto, la acción redirige y no devuelve nada.
        const resultado = await verificarCodigo({ codigo }, siguiente);
        if (resultado && !resultado.ok) {
          setError(resultado.error);
          setCodigo('');
        }
      })
    );
  };

  return (
    <form
      noValidate
      onSubmit={enviar}
      className="flex flex-col gap-4"
      aria-label="Verificar código"
    >
      <CampoCodigo valor={codigo} onCambio={setCodigo} deshabilitado={verificando} error={error} />
      <Button type="submit" size="lg" disabled={verificando} aria-busy={verificando}>
        {verificando && <Loader2 className="animate-spin" aria-hidden />}
        {verificando ? 'Verificando…' : 'Verificar'}
      </Button>
    </form>
  );
}
