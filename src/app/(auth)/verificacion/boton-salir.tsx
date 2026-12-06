'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';

import { sinPerderElPanel } from '@/components/comun/sin-perder-el-panel';
import { Button } from '@/components/ui/button';
import { cerrarSesion } from '@/lib/auth/actions';
import { RUTA_LOGIN } from '@/lib/auth/routes';
import { olvidarDatosDeLaCuenta } from '@/lib/datos-locales';

/**
 * La otra salida de /verificacion: cerrar la sesión. Esta página no tiene el store del panel, así
 * que no usa `useCerrarSesion`.
 */
export function BotonSalir() {
  const router = useRouter();
  const [saliendo, startTransition] = useTransition();

  const salir = () =>
    startTransition(
      sinPerderElPanel(async () => {
        olvidarDatosDeLaCuenta();
        await cerrarSesion();
        router.replace(RUTA_LOGIN);
        router.refresh();
      })
    );

  return (
    <Button
      type="button"
      variant="ghost"
      className="w-fit self-center text-muted-foreground"
      onClick={salir}
      disabled={saliendo}
    >
      Cerrar sesión
    </Button>
  );
}
