import { cierrePorInactividad } from '@/lib/fechas';
import { type SesionHistorial } from '@/types';

/** Tono visual del estado (se traduce a colores en la interfaz). */
export type TonoEstado = 'en-curso' | 'pendiente' | 'listo' | 'neutro';

export interface EstadoVisible {
  texto: string;
  tono: TonoEstado;
}

type DatosEstado = Pick<
  SesionHistorial,
  'estado' | 'comenzada' | 'intervenciones' | 'retroalimentacion'
>;

/** Una interrupción sin intervenciones no deja una conversación por revisar. */
export function esInterrupcionSinConversacion(
  sesion: Pick<SesionHistorial, 'estado' | 'intervenciones'>
): boolean {
  return sesion.estado === 'interrumpida' && sesion.intervenciones === 0;
}

interface ContextoEstado {
  /** Última actividad de una práctica en curso: permite saber si ya se está cerrando. */
  ultimaActividad?: string;
  ahora?: Date;
}

/**
 * Qué está pasando con la práctica, con la misma regla para los dos roles y la voz de cada uno
 * (tabla de estados de docs/rediseno/fase-2-flujos-y-copy.md, §2.1). Una práctica en curso cuyo
 * plazo de inactividad ya venció se muestra «cerrándose» hasta que el servidor la cierre.
 */
export function estadoVisibleSesion(
  sesion: DatosEstado,
  para: 'docente' | 'estudiante',
  { ultimaActividad, ahora = new Date() }: ContextoEstado = {}
): EstadoVisible {
  const docente = para === 'docente';

  if (sesion.estado === 'en_curso') {
    if (ultimaActividad && cierrePorInactividad(ultimaActividad) < ahora) {
      return { texto: 'Cerrándose por inactividad', tono: 'neutro' };
    }
    if (!sesion.comenzada) {
      return { texto: docente ? 'Abrió la práctica' : 'Abierta, sin empezar', tono: 'en-curso' };
    }
    return { texto: docente ? 'Practicando ahora' : 'En curso', tono: 'en-curso' };
  }

  if (sesion.retroalimentacion?.publicada) {
    return { texto: docente ? 'Publicada' : 'Retroalimentación lista', tono: 'listo' };
  }

  if (esInterrupcionSinConversacion(sesion)) {
    return { texto: 'Sin conversación', tono: 'neutro' };
  }

  if (!docente) return { texto: 'Esperando retroalimentación', tono: 'pendiente' };
  if (sesion.retroalimentacion) return { texto: 'Borrador guardado', tono: 'pendiente' };
  return {
    texto: sesion.estado === 'interrumpida' ? 'Por revisar · sin terminar' : 'Por revisar',
    tono: 'pendiente',
  };
}

/**
 * ¿Le toca al docente revisarla? Terminó, llegó a comenzar y su retroalimentación aún está
 * pendiente. Si se interrumpió, debe haber dejado al menos una intervención vigente.
 */
export function estaPorRevisar(sesion: DatosEstado): boolean {
  return (
    sesion.estado !== 'en_curso' &&
    sesion.comenzada &&
    !esInterrupcionSinConversacion(sesion) &&
    !(sesion.retroalimentacion?.publicada ?? false)
  );
}

/** Acción principal de una fila de Revisiones o del historial para el docente. */
export function accionRevisionDocente(sesion: DatosEstado): string {
  if (sesion.estado === 'en_curso') return 'Ver estado';
  if (sesion.retroalimentacion?.publicada) return 'Ver revisión';
  if (sesion.retroalimentacion) return 'Continuar revisión';
  if (!estaPorRevisar(sesion)) return 'Ver detalle';
  return 'Revisar';
}

/**
 * Elige la práctica cuya retroalimentación fue publicada más recientemente (`publicadaEn`, con
 * `fin` o `inicio` como respaldo). Conserva intacto el orden cronológico de la lista original.
 */
export function ultimaRetroalimentacionPublicada<
  T extends {
    inicio: string;
    fin: string | null;
    retroalimentacion: { publicada: boolean; publicadaEn?: string | null } | null;
  },
>(practicas: readonly T[]): T | null {
  let elegida: T | null = null;
  let fechaElegida = -Infinity;

  for (const practica of practicas) {
    if (!practica.retroalimentacion?.publicada) continue;
    const marca = Date.parse(
      practica.retroalimentacion.publicadaEn ?? practica.fin ?? practica.inicio
    );
    const valor = Number.isNaN(marca) ? -Infinity : marca;
    if (elegida === null || valor > fechaElegida) {
      elegida = practica;
      fechaElegida = valor;
    }
  }

  return elegida;
}

/** Filtros por estado de una lista de prácticas (ficha del estudiante, Mis prácticas). */
export const FILTROS_PRACTICAS = [
  { valor: 'todas', etiqueta: 'Todas', predicado: () => true },
  { valor: 'por-revisar', etiqueta: 'Por revisar', predicado: estaPorRevisar },
  {
    valor: 'publicadas',
    etiqueta: 'Con retroalimentación',
    predicado: (s: DatosEstado) => s.retroalimentacion?.publicada ?? false,
  },
  {
    valor: 'en-curso',
    etiqueta: 'En curso',
    predicado: (s: DatosEstado) => s.estado === 'en_curso',
  },
] as const;

export type FiltroPracticas = (typeof FILTROS_PRACTICAS)[number]['valor'];
export const IDS_FILTRO_PRACTICAS = FILTROS_PRACTICAS.map(f => f.valor);

/** Estado de la sesión en una palabra, para tablas e informes. */
export function estadoCortoSesion(sesion: Pick<SesionHistorial, 'estado' | 'comenzada'>): string {
  if (sesion.estado === 'finalizada') return 'Finalizada';
  if (sesion.estado === 'interrumpida') return sesion.comenzada ? 'Interrumpida' : 'No comenzada';
  return sesion.comenzada ? 'En curso' : 'Sin comenzar';
}

/** Duración en segundos de una sesión terminada que llegó a comenzar (o `null`). */
export function duracionSesion(sesion: {
  comenzada: boolean;
  inicio: string;
  fin: string | null;
}): number | null {
  if (!sesion.comenzada || !sesion.fin) return null;
  return Math.max(0, (new Date(sesion.fin).getTime() - new Date(sesion.inicio).getTime()) / 1000);
}
