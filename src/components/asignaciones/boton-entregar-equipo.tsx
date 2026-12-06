'use client';

import { AlertCircle, Loader2, MonitorSmartphone } from 'lucide-react';
import { useState, useTransition } from 'react';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useEsComputador } from '@/hooks/use-es-computador';
import { olvidarDatosDeLaCuenta } from '@/lib/datos-locales';
import { entregarEquipo } from '@/lib/equipo-compartido/actions';
import { primerNombre } from '@/lib/equipo-compartido/entrega';
import { sinPerderElPanel } from '@/components/comun/sin-perder-el-panel';

/**
 * Modo presencial: el estudiante hace la práctica en el computador del docente. Antes de entregarlo
 * se cierra la sesión del docente, para que el estudiante no pueda ver el panel ni los datos de
 * otros estudiantes. Solo aparece en un computador: en un celular no se puede practicar.
 *
 * Pide la contraseña de PsySim del docente: mientras dure la entrega su cuenta no entra con Google,
 * y con esa contraseña recupera el equipo. Si no la sabe, mejor enterarse ahora que después.
 */
export function BotonEntregarEquipo({
  asignacionId,
  estudiante,
  size = 'sm',
  variant = 'ghost',
  className,
}: {
  asignacionId: string;
  estudiante: string;
  size?: 'default' | 'sm';
  variant?: 'ghost' | 'outline';
  className?: string;
}) {
  const esComputador = useEsComputador();
  const [abierto, setAbierto] = useState(false);
  const [contrasena, setContrasena] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [entregando, startTransition] = useTransition();
  const nombre = primerNombre(estudiante);

  if (esComputador !== true) return null;

  const cambiarAbierto = (valor: boolean) => {
    if (entregando) return;
    setAbierto(valor);
    if (!valor) {
      setContrasena('');
      setError(null);
    }
  };

  const entregar = (evento: React.FormEvent) => {
    evento.preventDefault();
    setError(null);
    startTransition(
      sinPerderElPanel(async () => {
        // Si todo va bien, la acción cierra la sesión y redirige a la pantalla de entrega: no
        // devuelve nada, y la redirección llega aquí como un error.
        let devolvio = false;
        try {
          const resultado = await entregarEquipo({ id: asignacionId, contrasena });
          devolvio = true;
          if (resultado && !resultado.ok) setError(resultado.error);
        } finally {
          // El estudiante que recibe el equipo no debe encontrar borradores de retroalimentación.
          // Con un error (la contraseña, por ejemplo) se conservan.
          if (!devolvio) olvidarDatosDeLaCuenta();
        }
      })
    );
  };

  return (
    <>
      <Button size={size} variant={variant} onClick={() => setAbierto(true)} className={className}>
        <MonitorSmartphone aria-hidden />
        Practicar en este equipo
      </Button>
      <Dialog open={abierto} onOpenChange={cambiarAbierto}>
        <DialogContent role="alertdialog" className="sm:max-w-md">
          <form noValidate onSubmit={entregar} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>¿{nombre} practica en este computador?</DialogTitle>
              <DialogDescription>
                Se cerrará tu sesión en este navegador para que {nombre} entre con su cuenta
                institucional y haga la práctica aquí. Mientras tanto tu cuenta no entra con Google:
                vuelves con tu correo y tu contraseña.
              </DialogDescription>
            </DialogHeader>
            {error && (
              <Alert variant="destructive" role="alert">
                <AlertCircle aria-hidden />
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            <div className="flex flex-col gap-2">
              <Label htmlFor="contrasena-entrega">Tu contraseña de PsySim</Label>
              <Input
                id="contrasena-entrega"
                type="password"
                autoComplete="current-password"
                value={contrasena}
                onChange={evento => setContrasena(evento.target.value)}
                disabled={entregando}
                aria-invalid={error ? true : undefined}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => cambiarAbierto(false)}
                disabled={entregando}
              >
                Cancelar
              </Button>
              <Button type="submit" variant="accion" disabled={entregando || !contrasena}>
                {entregando && <Loader2 className="animate-spin" aria-hidden />}
                Cerrar mi sesión y entregar
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
