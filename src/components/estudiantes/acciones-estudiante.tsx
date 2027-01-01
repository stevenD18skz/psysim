'use client';

import {
  ClipboardPlus,
  Eye,
  MailPlus,
  MoreHorizontal,
  Pencil,
  Printer,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';

import { DialogoConfirmacion } from '@/components/comun/dialogo-confirmacion';
import { DialogoEstudiante } from '@/components/estudiantes/dialogo-estudiante';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { contarPracticas } from '@/lib/estudiantes/estudiantes';
import { eliminarEstudiante } from '@/lib/estudiantes/actions';
import { type EstudianteRegistrado } from '@/types';
import { sinPerderElPanel } from '@/components/comun/sin-perder-el-panel';

type Estudiante = Pick<
  EstudianteRegistrado,
  'id' | 'codigo' | 'nombre' | 'correo' | 'cuentaVinculada' | 'metricas'
>;

/**
 * Menú "⋯" de un estudiante: ver su ficha, asignarle una simulación, imprimir sus notas, editar
 * sus datos y eliminarlo. En la ficha (`enFicha`) no hay menú: queda el botón «Eliminar» a la
 * vista (lo demás ya está a la vista) y, al eliminar, vuelve a la lista.
 */
export function AccionesEstudiante({
  estudiante,
  enFicha = false,
}: {
  estudiante: Estudiante;
  enFicha?: boolean;
}) {
  const router = useRouter();
  const [editando, setEditando] = useState(false);
  const [eliminando, setEliminando] = useState(false);

  if (enFicha) {
    // En la ficha lo demás ya está a la vista: el menú «⋯» guarda solo la acción destructiva, lejos
    // de «Asignar práctica».
    return (
      <>
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size="icon-lg"
              title="Más acciones"
              aria-label={`Más acciones para ${estudiante.nombre}`}
            >
              <MoreHorizontal aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuItem variant="destructive" onSelect={() => setEliminando(true)}>
              <Trash2 aria-hidden />
              Eliminar estudiante
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <EliminarEstudiante
          estudiante={estudiante}
          abierto={eliminando}
          onAbiertoCambia={setEliminando}
          alEliminar={() => router.push('/estudiantes')}
        />
      </>
    );
  }

  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            className="size-9 sm:size-8"
            aria-label={`Más acciones para ${estudiante.nombre}`}
          >
            <MoreHorizontal aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem asChild>
            <Link href={`/estudiantes/${estudiante.id}`}>
              <Eye aria-hidden />
              Ver ficha
            </Link>
          </DropdownMenuItem>
          {estudiante.cuentaVinculada && (
            <DropdownMenuItem asChild>
              <Link href={`/configuracion?estudiante=${estudiante.codigo}`}>
                <ClipboardPlus aria-hidden />
                Asignar práctica
              </Link>
            </DropdownMenuItem>
          )}
          <DropdownMenuItem asChild>
            <Link href={`/estudiantes/${estudiante.id}/notas`} target="_blank">
              <Printer aria-hidden />
              Imprimir notas
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setEditando(true)}>
            {estudiante.correo ? <Pencil aria-hidden /> : <MailPlus aria-hidden />}
            {estudiante.correo ? 'Editar datos' : 'Agregar correo'}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => setEliminando(true)}>
            <Trash2 aria-hidden />
            Eliminar estudiante
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <DialogoEstudiante
        estudiante={estudiante}
        abierto={editando}
        onAbiertoCambia={setEditando}
        onGuardado={() => router.refresh()}
      />
      <EliminarEstudiante
        estudiante={estudiante}
        abierto={eliminando}
        onAbiertoCambia={setEliminando}
        alEliminar={() => router.refresh()}
      />
    </>
  );
}

function EliminarEstudiante({
  estudiante,
  abierto,
  onAbiertoCambia,
  alEliminar,
}: {
  estudiante: Estudiante;
  abierto: boolean;
  onAbiertoCambia: (abierto: boolean) => void;
  alEliminar: () => void;
}) {
  const [pendiente, startTransition] = useTransition();
  const { sesiones, codigosPendientes, enCurso } = estudiante.metricas;
  const conHistorial = sesiones > 0;

  const eliminar = () =>
    startTransition(
      sinPerderElPanel(async () => {
        const resultado = await eliminarEstudiante({ id: estudiante.id });
        if (!resultado.ok) {
          toast.error(resultado.error);
          return;
        }
        toast.success(`${estudiante.nombre} fue eliminado.`);
        onAbiertoCambia(false);
        alEliminar();
      })
    );

  return (
    <DialogoConfirmacion
      abierto={abierto}
      onAbiertoCambia={onAbiertoCambia}
      titulo={`¿Eliminar a ${estudiante.nombre}?`}
      descripcion="Esta acción no se puede deshacer."
      etiquetaConfirmar="Eliminar estudiante"
      destructivo
      pendiente={pendiente}
      textoConfirmacion={conHistorial ? estudiante.codigo : undefined}
      onConfirmar={eliminar}
    >
      <ul className="flex list-disc flex-col gap-1 rounded-lg bg-muted/60 py-3 pr-3 pl-7 text-sm">
        {enCurso > 0 && (
          <li>
            <strong>Tiene una práctica abierta.</strong> Si está practicando ahora, la perderá en el
            acto.
          </li>
        )}
        {conHistorial ? (
          <li>
            Se borrarán sus <strong>{contarPracticas(sesiones)}</strong> con las conversaciones y la
            retroalimentación.
          </li>
        ) : (
          <li>Aún no tiene prácticas: no se pierde ningún historial.</li>
        )}
        {codigosPendientes > 0 && (
          <li>
            Sus {codigosPendientes === 1 ? 'código sin usar dejará' : 'códigos sin usar dejarán'} de
            funcionar.
          </li>
        )}
        {estudiante.cuentaVinculada && (
          <li>Si ningún otro docente lo tiene registrado, también se eliminará su cuenta.</li>
        )}
      </ul>
    </DialogoConfirmacion>
  );
}
