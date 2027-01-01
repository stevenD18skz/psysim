import 'server-only';

import { cache } from 'react';

import { estadoAsignacion } from '@/lib/asignaciones/codigo';
import { log } from '@/lib/log';
import { separarIntentos } from '@/lib/conversacion/intentos';
import { obtenerMensajesSesion } from '@/lib/escenarios/queries';
import {
  type AsignacionVigenteEstudiante,
  CASO_NO_DISPONIBLE,
  leerAsignacionesVigentesDeEstudiante,
  leerEscenarioDeSesion,
  leerResumenesDeEscenarios,
  leerTitulosDeEscenarios,
} from '@/lib/sesiones/datos-privados';
import { type FilaMetrica } from '@/lib/sesiones/resultados';
import { createClient } from '@/lib/supabase/server';
import {
  type Asignacion,
  type CodigoPendiente,
  type DetalleSesion,
  type SesionDocente,
  type SesionHistorial,
  type SesionInforme,
} from '@/types';

/*
 * Consultas del seguimiento: historial de sesiones, códigos de acceso y detalle para revisar o
 * releer una sesión. Las filas se leen con RLS (el docente ve las de sus estudiantes; el
 * estudiante, las suyas y solo la retroalimentación publicada); los títulos de los casos, con la
 * clave secreta, porque el estudiante no puede leer `escenario`.
 */

const COLUMNAS_HISTORIAL = `
  id, estado, comenzada, inicio, fin, escenario_id, ultima_actividad,
  usuario ( nombre ),
  retroalimentacion ( publicada_en, nota ),
  intervenciones:mensaje ( count )
` as const;

interface FilaHistorial {
  id: string;
  estado: SesionHistorial['estado'];
  comenzada: boolean;
  inicio: string;
  fin: string | null;
  escenario_id: string;
  ultima_actividad: string;
  intervenciones: { count: number }[];
  usuario: { nombre: string } | null;
  retroalimentacion: { publicada_en: string | null; nota: number | null } | null;
}

async function aHistorial(filas: FilaHistorial[]): Promise<SesionHistorial[]> {
  const titulos = await leerTitulosDeEscenarios(filas.map(f => f.escenario_id));
  return filas.map(fila => ({
    id: fila.id,
    estado: fila.estado,
    comenzada: fila.comenzada,
    intervenciones: fila.intervenciones?.[0]?.count ?? 0,
    inicio: fila.inicio,
    fin: fila.fin,
    ultimaActividad: fila.ultima_actividad,
    escenario: titulos.get(fila.escenario_id) ?? CASO_NO_DISPONIBLE,
    docente: fila.usuario?.nombre ?? null,
    retroalimentacion: fila.retroalimentacion
      ? {
          publicada: fila.retroalimentacion.publicada_en !== null,
          nota: fila.retroalimentacion.nota,
        }
      : null,
  }));
}

/** Prácticas del estudiante autenticado (de todos sus docentes), de la más reciente a la más antigua. */
export const obtenerPracticas = cache(async (): Promise<SesionHistorial[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('sesion')
    .select(COLUMNAS_HISTORIAL)
    .eq('intervenciones.remitente', 'estudiante')
    .is('intervenciones.descartado_en', null)
    .order('inicio', { ascending: false });

  if (error) {
    throw new Error('No pudimos cargar tus prácticas.', { cause: error });
  }
  return aHistorial(data);
});

export interface PracticaEstudiante extends SesionHistorial {
  escenario: {
    codigo: string;
    titulo: string;
    competenciaCentral: string | null;
    paciente: string | null;
  };
  retroalimentacion: {
    publicada: boolean;
    nota: number | null;
    comentarioGeneral: string | null;
    publicadaEn: string | null;
  } | null;
  totalAnotaciones: number;
  tieneReflexion: boolean;
  /** Con la última actividad dan el plazo real de cierre (`vencimientoEfectivo`). */
  consultaInicio: string | null;
  duracionMinutos: number;
}

export interface ResumenPanelEstudiante {
  practicas: PracticaEstudiante[];
  codigosAsignados: AsignacionVigenteEstudiante[];
  docentesVinculados: string[];
}

/**
 * Datos enriquecidos para el panel del estudiante (`Mis prácticas`): historial con resumen de caso,
 * conteo de intervenciones y anotaciones, reflexión personal, docentes que lo registraron y códigos
 * de acceso vigentes listos para usar.
 */
export const obtenerPanelEstudiante = cache(async (): Promise<ResumenPanelEstudiante> => {
  const supabase = await createClient();

  const [resSesiones, resEstudiantes] = await Promise.all([
    supabase
      .from('sesion')
      .select(
        `id, estado, comenzada, inicio, fin, escenario_id, ultima_actividad,
         consulta_inicio, duracion_minutos,
         usuario ( nombre ),
         retroalimentacion ( publicada_en, nota, comentario_general, anotacion ( count ) ),
         reflexion ( actualizado_en ),
         intervenciones:mensaje ( count )`
      )
      .eq('intervenciones.remitente', 'estudiante')
      .is('intervenciones.descartado_en', null)
      .order('inicio', { ascending: false }),
    supabase
      .from('estudiante')
      .select('id, usuario!estudiante_docente_id_fkey ( nombre )')
      .order('creado_en', { ascending: false }),
  ]);

  if (resSesiones.error) {
    throw new Error('No pudimos cargar tus prácticas.', { cause: resSesiones.error });
  }

  const filasSesiones = resSesiones.data ?? [];
  const filasEstudiantes = resEstudiantes.data ?? [];

  const docentesPorEstudianteId = new Map<string, string>();
  const docentesSet = new Set<string>();
  for (const reg of filasEstudiantes) {
    const nombreDocente = reg.usuario?.nombre?.trim();
    if (nombreDocente) {
      docentesPorEstudianteId.set(reg.id, nombreDocente);
      docentesSet.add(nombreDocente);
    }
  }

  const [resumenesEscenarios, codigosAsignados] = await Promise.all([
    leerResumenesDeEscenarios(filasSesiones.map(f => f.escenario_id)),
    leerAsignacionesVigentesDeEstudiante(
      filasEstudiantes.map(f => f.id),
      docentesPorEstudianteId
    ),
  ]);

  const practicas: PracticaEstudiante[] = filasSesiones.map(fila => {
    const retro = fila.retroalimentacion;
    const publicada = Boolean(retro?.publicada_en);
    const totalAnotaciones = publicada ? (retro?.anotacion?.[0]?.count ?? 0) : 0;
    const tieneReflexion = Array.isArray(fila.reflexion)
      ? fila.reflexion.length > 0
      : Boolean(fila.reflexion);
    const nombreDocente = fila.usuario?.nombre?.trim() ?? null;
    if (nombreDocente) {
      docentesSet.add(nombreDocente);
    }

    return {
      id: fila.id,
      estado: fila.estado,
      comenzada: fila.comenzada,
      inicio: fila.inicio,
      fin: fila.fin,
      ultimaActividad: fila.ultima_actividad,
      escenario: resumenesEscenarios.get(fila.escenario_id) ?? {
        ...CASO_NO_DISPONIBLE,
        competenciaCentral: null,
        paciente: null,
      },
      docente: nombreDocente,
      retroalimentacion: retro
        ? {
            publicada,
            nota: retro.nota,
            comentarioGeneral:
              publicada && retro.comentario_general?.trim() ? retro.comentario_general : null,
            publicadaEn: retro.publicada_en,
          }
        : null,
      intervenciones: fila.intervenciones?.[0]?.count ?? 0,
      totalAnotaciones,
      tieneReflexion,
      consultaInicio: fila.consulta_inicio,
      duracionMinutos: fila.duracion_minutos,
    };
  });

  return {
    practicas,
    codigosAsignados,
    docentesVinculados: [...docentesSet],
  };
});

/** Sesiones de un estudiante del docente, de la más reciente a la más antigua. */
export const obtenerSesionesDeEstudiante = cache(
  async (estudianteId: string): Promise<SesionHistorial[]> => {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('sesion')
      .select(COLUMNAS_HISTORIAL)
      .eq('estudiante_id', estudianteId)
      .eq('intervenciones.remitente', 'estudiante')
      .is('intervenciones.descartado_en', null)
      .order('inicio', { ascending: false });

    if (error) {
      throw new Error('No pudimos cargar las sesiones del estudiante.', { cause: error });
    }
    return aHistorial(data);
  }
);

/**
 * Sesiones de un estudiante con la observación general de su retroalimentación publicada, de la
 * más antigua a la más reciente (el orden en que se lee un informe de notas).
 */
export const obtenerInformeDeEstudiante = cache(
  async (estudianteId: string): Promise<SesionInforme[]> => {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('sesion')
      .select(
        `id, estado, comenzada, inicio, fin, escenario_id, ultima_actividad,
         usuario ( nombre ),
         retroalimentacion ( publicada_en, nota, comentario_general ),
         intervenciones:mensaje ( count )`
      )
      .eq('estudiante_id', estudianteId)
      .eq('intervenciones.remitente', 'estudiante')
      .is('intervenciones.descartado_en', null)
      .order('inicio', { ascending: true });

    if (error) {
      throw new Error('No pudimos cargar las notas del estudiante.', { cause: error });
    }

    const historial = await aHistorial(data);
    return historial.map((sesion, indice) => {
      const retro = data[indice]?.retroalimentacion;
      return {
        ...sesion,
        comentarioGeneral:
          retro?.publicada_en && retro.comentario_general.trim() ? retro.comentario_general : null,
      };
    });
  }
);

/**
 * Todas las sesiones del docente autenticado (RLS solo deja ver las suyas) con su estudiante, de la
 * más reciente a la más antigua. Alimenta la bandeja de inicio y la página de revisiones.
 */
export const obtenerSesionesDelDocente = cache(async (): Promise<SesionDocente[]> => {
  const supabase = await createClient();
  // El conteo de intervenciones va embebido (una sola consulta) y solo cuenta las vigentes.
  const { data, error } = await supabase
    .from('sesion')
    .select(`${COLUMNAS_HISTORIAL}, estudiante_id, nombre_estudiante, codigo_estudiante`)
    .eq('intervenciones.remitente', 'estudiante')
    .is('intervenciones.descartado_en', null)
    .order('inicio', { ascending: false });

  if (error) {
    throw new Error('No pudimos cargar las sesiones.', { cause: error });
  }

  const historial = await aHistorial(data);
  return historial.map((sesion, indice) => {
    const fila = data[indice];
    return {
      ...sesion,
      estudiante: {
        id: fila?.estudiante_id ?? '',
        nombre: fila?.nombre_estudiante ?? '',
        codigo: fila?.codigo_estudiante ?? '',
      },
    };
  });
});

/**
 * Códigos del docente que aún se pueden usar (sin canjear, sin anular y vigentes), del que vence
 * primero al último, con el estudiante al que pertenecen.
 */
export const obtenerCodigosPendientes = cache(async (): Promise<CodigoPendiente[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('asignacion')
    .select('id, codigo, expira_en, creado_en, escenario_id, estudiante ( id, nombre, codigo )')
    .is('sesion_id', null)
    .is('anulada_en', null)
    .gt('expira_en', new Date().toISOString())
    .order('expira_en', { ascending: true });

  if (error) {
    throw new Error('No pudimos cargar los códigos de acceso.', { cause: error });
  }

  const titulos = await leerTitulosDeEscenarios(data.map(f => f.escenario_id));
  return data.map(fila => ({
    id: fila.id,
    codigo: fila.codigo,
    expiraEn: fila.expira_en,
    creadoEn: fila.creado_en,
    escenario: titulos.get(fila.escenario_id) ?? CASO_NO_DISPONIBLE,
    estudiante: fila.estudiante
      ? { id: fila.estudiante.id, nombre: fila.estudiante.nombre, codigo: fila.estudiante.codigo }
      : null,
  }));
});

/** Cuántos códigos generó el docente con cada caso (por id del escenario), para la biblioteca. */
export const obtenerAsignacionesPorCaso = cache(async (): Promise<Map<string, number>> => {
  const supabase = await createClient();
  const { data, error } = await supabase.from('asignacion').select('escenario_id');
  if (error) {
    throw new Error('No pudimos cargar el uso de los casos.', { cause: error });
  }
  const conteo = new Map<string, number>();
  for (const { escenario_id } of data)
    conteo.set(escenario_id, (conteo.get(escenario_id) ?? 0) + 1);
  return conteo;
});

/** Códigos de acceso que el docente generó para un estudiante, del más reciente al más antiguo. */
export const obtenerAsignacionesDeEstudiante = cache(
  async (estudianteId: string): Promise<Asignacion[]> => {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('asignacion')
      .select('id, codigo, expira_en, anulada_en, sesion_id, creado_en, escenario_id')
      .eq('estudiante_id', estudianteId)
      .order('creado_en', { ascending: false });

    if (error) {
      throw new Error('No pudimos cargar los códigos de acceso.', { cause: error });
    }

    const titulos = await leerTitulosDeEscenarios(data.map(f => f.escenario_id));
    const ahora = new Date();
    return data.map(fila => ({
      id: fila.id,
      codigo: fila.codigo,
      estado: estadoAsignacion(
        { sesionId: fila.sesion_id, anuladaEn: fila.anulada_en, expiraEn: fila.expira_en },
        ahora
      ),
      expiraEn: fila.expira_en,
      creadoEn: fila.creado_en,
      sesionId: fila.sesion_id,
      escenario: titulos.get(fila.escenario_id) ?? CASO_NO_DISPONIBLE,
    }));
  }
);

/**
 * Sesión completa: datos, conversación y retroalimentación con sus anotaciones. Sirve al docente
 * (revisión) y al estudiante (relectura). `null` si no existe o RLS la oculta.
 */
export const obtenerDetalleSesion = cache(async (id: string): Promise<DetalleSesion | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('sesion')
    .select(
      `id, estado, comenzada, inicio, fin, escenario_id, estudiante_id, codigo_estudiante,
       nombre_estudiante,
       usuario ( nombre ),
       retroalimentacion (
         comentario_general, nota, publicada_en, actualizado_en,
         anotacion ( id, mensaje_id, inicio, fin, fragmento, comentario )
       )`
    )
    .eq('id', id)
    .maybeSingle();

  if (error) {
    throw new Error('No pudimos cargar la sesión.', { cause: error });
  }
  if (!data) return null;

  const [escenario, todos] = await Promise.all([
    leerEscenarioDeSesion(data.escenario_id),
    obtenerMensajesSesion(data.id),
  ]);
  const { vigentes: mensajes, intentos } = separarIntentos(todos);
  const retro = data.retroalimentacion;

  return {
    id: data.id,
    estado: data.estado,
    comenzada: data.comenzada,
    inicio: data.inicio,
    fin: data.fin,
    estudiante: {
      id: data.estudiante_id,
      codigo: data.codigo_estudiante,
      nombre: data.nombre_estudiante,
    },
    docente: data.usuario?.nombre ?? null,
    escenario: escenario
      ? {
          codigo: escenario.codigo,
          titulo: escenario.titulo,
          competenciaCentral: escenario.competenciaCentral,
          configuracion3d: escenario.configuracion3d,
        }
      : { ...CASO_NO_DISPONIBLE, competenciaCentral: '—', configuracion3d: '' },
    npc: escenario
      ? { nombre: escenario.npc.nombre, edad: escenario.npc.edad }
      : { nombre: 'Paciente', edad: 0 },
    mensajes,
    intentos,
    retroalimentacion: retro
      ? {
          comentarioGeneral: retro.comentario_general,
          nota: retro.nota,
          publicadaEn: retro.publicada_en,
          actualizadoEn: retro.actualizado_en,
          anotaciones: retro.anotacion.map(a => ({
            id: a.id,
            mensajeId: a.mensaje_id,
            inicio: a.inicio,
            fin: a.fin,
            fragmento: a.fragmento,
            comentario: a.comentario,
          })),
        }
      : null,
  };
});

/**
 * Métricas que el navegador guardó al terminar la práctica (HU-19), o `null` si no hay (cierre por
 * inactividad, error al guardar o práctica anterior a las métricas). RLS las entrega con la sesión.
 */
export const obtenerMetricasGuardadas = cache(
  async (sesionId: string): Promise<FilaMetrica | null> => {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('metrica')
      .select(
        'total_mensajes, latencia_promedio_ms, latencia_maxima_ms, duracion_segundos, indicadores'
      )
      .eq('sesion_id', sesionId)
      .maybeSingle();

    if (error) {
      // Las métricas son un complemento: sin ellas, los resultados se reconstruyen con la
      // conversación. Un fallo aquí (p. ej. la migración sin aplicar) no debe romper la pantalla.
      log.error('resultados.metricas_no_leidas', { codigo: error.code, sesion_id: sesionId });
      return null;
    }
    return data;
  }
);

/**
 * Reflexión que el estudiante escribió al terminar la práctica (o `null`). RLS la entrega al
 * estudiante dueño y a su docente; un fallo al leerla no rompe la pantalla.
 */
export const obtenerReflexion = cache(
  async (sesionId: string): Promise<{ contenido: string; actualizadoEn: string } | null> => {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('reflexion')
      .select('contenido, actualizado_en')
      .eq('sesion_id', sesionId)
      .maybeSingle();

    if (error) {
      log.error('reflexion.no_leida', { codigo: error.code, sesion_id: sesionId });
      return null;
    }
    return data ? { contenido: data.contenido, actualizadoEn: data.actualizado_en } : null;
  }
);
