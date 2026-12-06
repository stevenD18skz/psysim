'use client';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

/** El campo de los 6 números de la aplicación de autenticación. */
export function CampoCodigo({
  valor,
  onCambio,
  deshabilitado,
  error,
}: {
  valor: string;
  onCambio: (valor: string) => void;
  deshabilitado: boolean;
  error: string | null;
}) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor="codigo-verificacion">Código de 6 números</Label>
      <Input
        id="codigo-verificacion"
        name="codigo"
        // `one-time-code`: el teclado del celular y los gestores de contraseñas lo ofrecen solos.
        autoComplete="one-time-code"
        inputMode="numeric"
        maxLength={7}
        placeholder="123 456"
        value={valor}
        onChange={evento => onCambio(evento.target.value)}
        disabled={deshabilitado}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? 'codigo-verificacion-error' : undefined}
        className="h-12 text-center font-mono text-xl tracking-[0.3em]"
      />
      {error && (
        <p id="codigo-verificacion-error" role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
