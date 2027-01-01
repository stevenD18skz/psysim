'use client';

import { useProgress } from '@react-three/drei';
import {
  AlertTriangle,
  Check,
  Compass,
  Copy,
  Mail,
  MessageCircle,
  Monitor,
  MousePointer2,
  RotateCw,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';

import { ID_BOTON_EXPLORAR } from '@/components/3d/controles-primera-persona';
import {
  iniciarConversacion,
  interaccionStore,
  useInteraccion,
} from '@/components/3d/interaccion-paciente';
import { LoadingScreen } from '@/components/3d/loading-screen';
import { IndicadorFps } from '@/components/3d/monitor-rendimiento';
import { audioEspacialStore } from '@/components/3d/oyente-audio';
import { useEscena } from '@/components/3d/use-escena';
import { esCampoEditable } from '@/components/3d/use-teclado';
import {
  AnuncioPistaPractica,
  PistaPrimeraPractica,
  useAyudaPrimeraPractica,
} from '@/components/simulacion/ayuda-primera-practica';
import { AvisoPantallaCompleta } from '@/components/simulacion/aviso-pantalla-completa';
import { AvisoInactividad } from '@/components/simulacion/aviso-inactividad';
import { BotonFinalizar } from '@/components/simulacion/boton-finalizar';
import {
  BotonAjustes,
  BotonOcultarHud,
  BotonSalir,
  TECLA_OCULTAR_HUD,
} from '@/components/simulacion/controles-hud';
import { ConversationPanel } from '@/components/simulacion/conversation-panel';
import {
  BotonHerramienta,
  type Herramienta,
  HERRAMIENTAS_CERRADAS,
  HojaRemision,
  idBotonHerramienta,
  LibretaNotas,
} from '@/components/simulacion/herramientas-consulta';
import { HudSesion, IndicadorConsulta } from '@/components/simulacion/hud-sesion';
import { InstruccionesCaso } from '@/components/simulacion/instrucciones-caso';
import { PlazoSalida } from '@/components/simulacion/plazo-salida';
import { SesionFinalizada } from '@/components/simulacion/sesion-finalizada';
import { BotonSonido, useSonidoSimulacion } from '@/components/simulacion/sonido-simulacion';
import { useFinalizarSesion } from '@/components/simulacion/use-finalizar-sesion';
import { useInactividad } from '@/components/simulacion/use-inactividad';
import { useFinPorTiempo } from '@/components/simulacion/use-tiempo-consulta';
import { useMuestreoProximidad } from '@/components/simulacion/use-proximidad';
import { VeloEmocional } from '@/components/simulacion/velo-emocional';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useBordeInferior } from '@/hooks/use-borde-inferior';
import { confirmarComputador, useEsComputador } from '@/hooks/use-es-computador';
import { VOZ_POR_DEFECTO } from '@/lib/audio/voz';
import { estaConversando } from '@/lib/conversacion/estados-npc';
import { descartarIntervencionConfirmada } from '@/lib/conversacion/pendiente-local';
import { buscarModeloNpc } from '@/lib/npc/catalogo';
import { leerPrivacidadAceptada, recordarPrivacidadAceptada } from '@/lib/privacidad';
import { cn } from '@/lib/utils';
import { useAppStore, useAppStoreApi } from '@/store/app-store-provider';
import { respuestaEnCamino } from '@/store/conversacion-slice';
import { type MensajeConversacion, type SesionActiva } from '@/types';

// HU-08 · T01: Three.js necesita el DOM, así que la escena no se renderiza en el servidor.
const EscenaSimulacion = dynamic(() => import('@/components/simulacion/escena-simulacion'), {
  ssr: false,
});

interface SimulacionClienteProps {
  cuentaId: string;
  sesion: SesionActiva;
  /** Conversación ya guardada de la sesión (al recargar la página se retoma). */
  historial: MensajeConversacion[];
  turnosGuardados: string[];
  primeraPractica: boolean;
}

/**
 * HU-09 · T05 — Pantalla de simulación. Sincroniza la sesión cargada por el servidor con el
 * store de Zustand y monta la escena a partir del escenario guardado en el store. Ocupa toda la
 * pantalla, sin la navegación del panel, para que la práctica sea inmersiva.
 */
export function SimulacionCliente({
  cuentaId,
  sesion,
  historial,
  turnosGuardados,
  primeraPractica,
}: SimulacionClienteProps) {
  const activa = useAppStore(state => state.sesion.activa);
  const iniciarSesion = useAppStore(state => state.sesion.iniciar);
  const esComputador = useEsComputador();

  // Tras una recarga o al abrir la URL directamente, el store está vacío. En todos los casos se
  // sincroniza con la sesión que verificó el servidor (RLS garantiza que es del estudiante), con la
  // hora de inicio de la base de datos y la conversación guardada.
  useEffect(() => {
    descartarIntervencionConfirmada(cuentaId, sesion.id, turnosGuardados);
    iniciarSesion(sesion, historial, cuentaId);
  }, [sesion, historial, cuentaId, turnosGuardados, iniciarSesion]);

  // En un celular o tableta no se monta la escena (ni corre el latido): se explica dónde abrirla.
  if (esComputador === false) return <AvisoSimulacionMovil sesion={sesion} />;

  return (
    <main className="relative h-dvh w-full overflow-hidden bg-background">
      {activa?.id === sesion.id ? (
        <Escenario
          key={`${cuentaId}:${sesion.id}`}
          cuentaId={cuentaId}
          sesion={activa}
          primeraPractica={primeraPractica}
        />
      ) : (
        <LoadingScreen
          visible
          titulo={sesion.escenario.titulo}
          competencia={sesion.escenario.competenciaCentral}
        />
      )}
    </main>
  );
}

/**
 * HU-13 · T01 — Atajos para iniciar la conversación: tecla E (si el estudiante está cerca) o
 * clic mientras el ratón está capturado y la mira apunta al paciente.
 */
function useAtajosConversacion(activo: boolean) {
  const store = useAppStoreApi();

  useEffect(() => {
    if (!activo) return;
    const alPulsar = (evento: KeyboardEvent) => {
      if (
        evento.code !== 'KeyE' ||
        evento.repeat ||
        esCampoEditable(evento.target) ||
        (evento.target instanceof Element &&
          evento.target.closest('[role="dialog"], [role="alertdialog"]'))
      )
        return;
      if (iniciarConversacion(store)) evento.preventDefault();
    };
    const alHacerClic = () => {
      if (document.pointerLockElement && interaccionStore.getState().apuntando) {
        iniciarConversacion(store);
      }
    };
    window.addEventListener('keydown', alPulsar);
    window.addEventListener('mousedown', alHacerClic);
    return () => {
      window.removeEventListener('keydown', alPulsar);
      window.removeEventListener('mousedown', alHacerClic);
    };
  }, [activo, store]);
}

function Escenario({
  cuentaId,
  sesion,
  primeraPractica,
}: {
  cuentaId: string;
  sesion: SesionActiva;
  primeraPractica: boolean;
}) {
  const store = useAppStoreApi();
  const [modoTexto, setModoTexto] = useState(false);
  const { estado, reintentar } = useEscena(sesion.escenario.configuracion3d, !modoTexto);
  const { active: cargandoModelos } = useProgress();
  const [canvasListo, setCanvasListo] = useState(false);
  const [falloLienzo, setFalloLienzo] = useState(false);
  const avisarFalloLienzo = useCallback(() => setFalloLienzo(true), []);
  const [bloqueado, setBloqueado] = useState(false);
  const depuracion = useSearchParams().get('debug') === '1';
  const estadoNpc = useAppStore(state => state.npc.estado);
  const cerca = useInteraccion(interaccion => interaccion.cerca);
  const apuntando = useInteraccion(interaccion => interaccion.apuntando);
  // La práctica termina sola: el paciente cerró la consulta (crisis o trato inapropiado) o se
  // cumplieron el tiempo de la consulta y su margen de cierre.
  const cierre = useAppStore(state => state.conversacion.cierre);
  const enCamino = useAppStore(respuestaEnCamino);
  const {
    finalizar,
    finalizando,
    resumen,
    motivo,
    cerrarPorInactividad,
    terminarPorCierre,
    verResultados,
  } = useFinalizarSesion();

  const [privacidadAceptada, setPrivacidadAceptada] = useState(() =>
    leerPrivacidadAceptada(cuentaId)
  );
  const necesitaInstrucciones = !sesion.comenzada || privacidadAceptada === null;

  const escenaLista =
    !modoTexto && !falloLienzo && estado.estado === 'lista' && canvasListo && !cargandoModelos;
  const lista = modoTexto || escenaLista;
  const continuarEnTexto = () => {
    setModoTexto(true);
    if (!necesitaInstrucciones && !cierre) iniciarConversacion(store, { directo: true });
  };
  // Tras 10 minutos sin interacción la sesión se cierra (con aviso en el último minuto).
  const segundosParaCierre = useInactividad({
    sesionId: sesion.id,
    activo: lista && !resumen && !finalizando && !cierre,
    alVencer: cerrarPorInactividad,
  });
  // Cuando la última respuesta del paciente terminó de mostrarse, la práctica se cierra sola (con
  // sus métricas); el estudiante lee el aviso del panel y sigue a los resultados.
  useEffect(() => {
    if (
      cierre &&
      cierre !== 'cerrada' &&
      lista &&
      (estadoNpc === 'esperando_input' || estadoNpc === 'inactivo')
    ) {
      terminarPorCierre();
    }
  }, [cierre, lista, estadoNpc, terminarPorCierre]);
  // HU-23: hasta que el estudiante confirme las instrucciones, la escena se ve pero no se usa.
  const comenzada = sesion.comenzada;
  const conversando = estaConversando(estadoNpc);
  const explorando = estadoNpc === 'inactivo';
  const nombrePaciente = sesion.npc.nombre;
  const personaje = estado.estado === 'lista' ? estado.escena.npc.personaje : undefined;
  const motorAudio = useSonidoSimulacion({
    comenzada,
    voz: personaje ? buscarModeloNpc(personaje).voz : VOZ_POR_DEFECTO,
  });
  const [herramientas, setHerramientas] = useState(HERRAMIENTAS_CERRADAS);
  // Esconde los controles (no la conversación) para ver el consultorio despejado.
  const [hudOculto, setHudOculto] = useState(false);
  // Atajo Ctrl + H: mismo efecto que el botón. Con el modificador no estorba al escribir (chat,
  // notas), pero no actúa con un diálogo abierto.
  const puedeOcultarHud = escenaLista && !resumen;
  useEffect(() => {
    if (!puedeOcultarHud) return;
    const alPulsar = (evento: KeyboardEvent) => {
      if (evento.code !== TECLA_OCULTAR_HUD || evento.repeat) return;
      if (!(evento.ctrlKey || evento.metaKey) || evento.altKey || evento.shiftKey) return;
      if (
        evento.target instanceof Element &&
        evento.target.closest('[role="dialog"], [role="alertdialog"]')
      ) {
        return;
      }
      // Evita que el navegador abra su historial (Ctrl + H).
      evento.preventDefault();
      setHudOculto(valor => !valor);
    };
    window.addEventListener('keydown', alPulsar);
    return () => window.removeEventListener('keydown', alPulsar);
  }, [puedeOcultarHud]);
  const alternarHerramienta = (herramienta: Herramienta) =>
    setHerramientas(actual => {
      const abrir = !actual[herramienta];
      // En una ventana estrecha las dos hojas no caben lado a lado: abrir una guarda la otra.
      const caben = window.matchMedia('(min-width: 44rem)').matches;
      return { ...(caben ? actual : HERRAMIENTAS_CERRADAS), [herramienta]: abrir };
    });
  const cerrarHerramienta = (herramienta: Herramienta) => {
    setHerramientas(actual => ({ ...actual, [herramienta]: false }));
    document.getElementById(idBotonHerramienta(herramienta))?.focus();
  };
  const barra = useRef<HTMLDivElement>(null);
  const bajoBarra = useBordeInferior(barra);
  const enConsulta = lista && !necesitaInstrucciones && !resumen && !cierre;
  const enEscena = escenaLista && enConsulta;
  const [ajustesAbiertos, setAjustesAbiertos] = useState(false);
  const ayuda = useAyudaPrimeraPractica({
    cuentaId,
    modoTexto,
    activa:
      primeraPractica &&
      enConsulta &&
      !hudOculto &&
      !ajustesAbiertos &&
      !bloqueado &&
      !herramientas.remision &&
      !herramientas.notas &&
      (modoTexto || !conversando),
  });
  useAtajosConversacion(enEscena);
  useFinPorTiempo({ sesionId: sesion.id, activo: enConsulta });
  // HU-18 · T03: la distancia al paciente se mide en silencio mientras la práctica está abierta.
  useMuestreoProximidad(enEscena && estadoNpc !== 'sesion_finalizada');

  // La escena 3D coloca la voz del paciente y los oídos del estudiante (audio espacial).
  useEffect(() => {
    audioEspacialStore.setState({ posicionar: motorAudio.posicionar });
    return () => audioEspacialStore.setState({ posicionar: null });
  }, [motorAudio]);

  return (
    <>
      {!modoTexto && !falloLienzo && estado.estado === 'lista' && (
        <EscenaSimulacion
          escena={estado.escena}
          onListo={() => setCanvasListo(true)}
          onBloqueoCambia={setBloqueado}
          onFallo={avisarFalloLienzo}
        />
      )}

      {/* Ambiente dinámico: el velo de la pantalla sigue el clima emocional del paciente. */}
      {escenaLista && <VeloEmocional />}

      {/* Capa de interfaz: no bloquea los eventos del canvas salvo en sus propios elementos. */}
      <div
        inert={!lista}
        className={cn(
          'pointer-events-none absolute inset-0 flex flex-col p-4',
          // En modo texto y ventana estrecha, la pista llega hasta el panel: pasa por encima.
          ayuda.actual ? 'z-30' : 'z-10'
        )}
      >
        <div className="flex flex-wrap items-start justify-between gap-2 lg:flex-nowrap lg:gap-4">
          {hudOculto ? (
            enConsulta && <IndicadorConsulta soloAvisos />
          ) : (
            <HudSesion
              sesion={sesion}
              duracionFinalSegundos={resumen?.duracionSegundos}
              compacto={conversando || herramientas.remision}
            />
          )}
          <div
            ref={barra}
            data-barra-practica
            className="ml-auto flex flex-wrap items-center justify-end gap-2 lg:shrink-0"
          >
            <AnuncioPistaPractica ayuda={ayuda} />
            {depuracion && <IndicadorFps />}
            {!hudOculto && enConsulta && (
              <div
                role="group"
                aria-label="Herramientas de consulta"
                className="flex gap-1 border-r border-card/80 pr-2"
              >
                {(['remision', 'notas'] as const).map(herramienta => (
                  <PistaPrimeraPractica key={herramienta} control={herramienta} ayuda={ayuda}>
                    <BotonHerramienta
                      herramienta={herramienta}
                      abierta={herramientas[herramienta]}
                      onAlternar={() => alternarHerramienta(herramienta)}
                    />
                  </PistaPrimeraPractica>
                ))}
              </div>
            )}
            {!hudOculto && <BotonSonido motor={motorAudio} />}
            {!hudOculto && enConsulta && (
              <PistaPrimeraPractica control="ajustes" ayuda={ayuda}>
                <BotonAjustes modoTexto={modoTexto} alAbrir={setAjustesAbiertos} />
              </PistaPrimeraPractica>
            )}
            {puedeOcultarHud && (
              <PistaPrimeraPractica control="ocultar" ayuda={ayuda}>
                <BotonOcultarHud
                  oculto={hudOculto}
                  onAlternar={() => setHudOculto(valor => !valor)}
                />
              </PistaPrimeraPractica>
            )}
            {!hudOculto && !resumen && !cierre && (
              <div className="flex items-center gap-4 border-l border-card/80 pl-2">
                <BotonSalir sesionId={sesion.id} />
                {enConsulta && (
                  <BotonFinalizar
                    onFinalizar={finalizar}
                    finalizando={finalizando}
                    deshabilitado={enCamino}
                  />
                )}
              </div>
            )}
          </div>
        </div>

        {enConsulta && modoTexto && explorando && (
          <div className="mt-auto flex min-h-0 justify-center pb-6">
            <Button
              className="pointer-events-auto"
              size="lg"
              variant="accion"
              autoFocus
              onClick={() => iniciarConversacion(store, { directo: true })}
            >
              <MessageCircle aria-hidden />
              Ir directo a la conversación
            </Button>
          </div>
        )}
        {enEscena && explorando && !bloqueado && (
          <InvitacionExplorar nombrePaciente={nombrePaciente} cerca={cerca} />
        )}
        {enEscena && explorando && bloqueado && (
          <>
            <Mira resaltada={cerca && apuntando} />
            {cerca && <PistaConversar nombrePaciente={nombrePaciente} apuntando={apuntando} />}
          </>
        )}
      </div>

      {enConsulta && !hudOculto && herramientas.remision && (
        <HojaRemision
          sesion={sesion}
          conversando={conversando}
          bajoBarra={bajoBarra}
          onCerrar={() => cerrarHerramienta('remision')}
        />
      )}
      {enConsulta && !hudOculto && herramientas.notas && (
        <LibretaNotas
          key={`${cuentaId}:${sesion.id}`}
          cuentaId={cuentaId}
          sesionId={sesion.id}
          conversando={conversando}
          bajoBarra={bajoBarra}
          onCerrar={() => cerrarHerramienta('notas')}
        />
      )}

      {/* Tras un cierre automático el panel sigue a la vista: ahí está el aviso y la conversación. */}
      {!resumen && (
        <ConversationPanel
          visible={lista && (cierre !== null || (!necesitaInstrucciones && conversando))}
          modoTexto={modoTexto}
          onFinalizar={finalizar}
          finalizando={finalizando}
          onContinuar={verResultados}
        />
      )}
      {/* Las instrucciones muestran su propio aviso de inactividad (un diálogo modal taparía otro). */}
      {lista && necesitaInstrucciones && !resumen && !cierre && (
        <InstruccionesCaso
          sesion={sesion}
          modoTexto={modoTexto}
          segundosParaCierre={segundosParaCierre}
          aceptadaAntes={privacidadAceptada}
          onAceptarPrivacidad={() => {
            recordarPrivacidadAceptada(cuentaId);
            setPrivacidadAceptada(new Date().toISOString());
          }}
        />
      )}
      {segundosParaCierre !== null && !necesitaInstrucciones && !resumen && (
        <AvisoInactividad segundosRestantes={segundosParaCierre} comenzada={comenzada} />
      )}
      {resumen && <SesionFinalizada resumen={resumen} sesion={sesion} motivo={motivo} />}

      {!modoTexto && estado.estado === 'error' && (
        <AvisoEscenaNoDisponible
          titulo="No pudimos cargar el consultorio"
          descripcion="Revisa tu conexión o sigue la práctica en modo texto."
          onContinuarEnTexto={continuarEnTexto}
          onReintentar={reintentar}
        />
      )}
      {!modoTexto && falloLienzo && (
        <AvisoEscenaNoDisponible
          titulo="Tu navegador no pudo mostrar el consultorio en 3D"
          descripcion="Puedes seguir la práctica en modo texto."
          onContinuarEnTexto={continuarEnTexto}
        />
      )}

      <LoadingScreen
        visible={!lista && !falloLienzo && estado.estado !== 'error'}
        titulo={sesion.escenario.titulo}
        competencia={sesion.escenario.competenciaCentral}
        onContinuarEnTexto={continuarEnTexto}
      />
    </>
  );
}

function AvisoEscenaNoDisponible({
  titulo,
  descripcion,
  onContinuarEnTexto,
  onReintentar,
}: {
  titulo: string;
  descripcion: string;
  onContinuarEnTexto: () => void;
  onReintentar?: () => void;
}) {
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-background p-6">
      <div className="flex max-w-sm flex-col items-center gap-4 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
          <AlertTriangle className="size-6" aria-hidden />
        </span>
        <div role="alert">
          <h2 className="text-xl font-bold">{titulo}</h2>
          <p className="text-sm text-muted-foreground">{descripcion}</p>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <Button variant="accion" onClick={onContinuarEnTexto}>
            <MessageCircle aria-hidden />
            Continuar en modo texto
          </Button>
          {onReintentar && (
            <Button variant="outline" onClick={onReintentar}>
              <RotateCw aria-hidden />
              Reintentar
            </Button>
          )}
          <Button variant="outline" asChild>
            <Link href="/practicas">Ir a Mis prácticas</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

/**
 * Tarjeta que invita a capturar el ratón para explorar (Pointer Lock requiere un clic). Si el
 * estudiante ya está cerca del paciente, ofrece además conversar con él (camino accesible sin
 * ratón: también funciona con la tecla E).
 */
function InvitacionExplorar({ nombrePaciente, cerca }: { nombrePaciente: string; cerca: boolean }) {
  const store = useAppStoreApi();
  const nombreCorto = nombrePaciente.split(' ')[0];
  const botonExplorar = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    // Al salir con Escape, devuelve el foco desde el lienzo sin quitárselo a un control del HUD.
    if (document.activeElement instanceof HTMLCanvasElement) {
      botonExplorar.current?.focus({ preventScroll: true });
    }
  }, []);

  return (
    <div className="mt-auto flex justify-center pb-6">
      <div className="pointer-events-auto flex max-h-full max-w-md flex-col items-center gap-3 overflow-y-auto rounded-2xl border bg-card/95 p-5 text-center shadow-xl backdrop-blur motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-4">
        <div className="flex flex-col gap-1">
          <h2 className="flex items-center justify-center gap-2 text-xl font-bold tracking-[-0.01em]">
            <Compass className="size-5 shrink-0 text-salvia-oscuro" aria-hidden />
            Explora el consultorio
          </h2>
          <p className="text-sm text-muted-foreground">
            {cerca
              ? `Estás frente a ${nombreCorto}. Empieza cuando quieras.`
              : `Acércate a ${nombreCorto} y ubícate frente a su silla para conversar.`}
          </p>
        </div>
        <ul className="flex flex-wrap justify-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
          <li className="flex items-center gap-1.5">
            <Tecla>W</Tecla>
            <Tecla>A</Tecla>
            <Tecla>S</Tecla>
            <Tecla>D</Tecla>
            <span>para caminar</span>
          </li>
          <li className="flex items-center gap-1.5">
            <MousePointer2 className="size-4" aria-hidden />
            <span>ratón o flechas para mirar</span>
          </li>
          <li className="flex items-center gap-1.5">
            <Tecla>E</Tecla>
            <span>para conversar</span>
          </li>
          <li className="flex items-center gap-1.5">
            <Tecla>Esc</Tecla>
            <span>para liberar el ratón</span>
          </li>
        </ul>
        <div className="flex flex-wrap justify-center gap-2">
          <Button
            ref={botonExplorar}
            id={ID_BOTON_EXPLORAR}
            size="lg"
            variant={cerca ? 'outline' : 'accion'}
          >
            Comenzar a explorar
          </Button>
          {cerca && (
            <Button size="lg" variant="accion" onClick={() => iniciarConversacion(store)}>
              <MessageCircle aria-hidden />
              Conversar con {nombreCorto}
            </Button>
          )}
        </div>
        {!cerca && (
          <button
            type="button"
            onClick={() => iniciarConversacion(store, { directo: true })}
            className="text-sm font-medium text-muted-foreground underline underline-offset-4 hover:text-foreground"
          >
            Ir directo a la conversación
          </button>
        )}
        <AvisoPantallaCompleta />
      </div>
    </div>
  );
}

/**
 * En un celular o tableta la simulación no se monta: necesita teclado y ratón. La práctica sigue
 * abierta, así que se dice cómo llevarla al computador antes del cierre por inactividad.
 */
function AvisoSimulacionMovil({ sesion }: { sesion: SesionActiva }) {
  const enlace = typeof window === 'undefined' ? '' : window.location.href;
  const [copia, setCopia] = useState<'copiado' | 'fallo' | null>(null);
  const [confirmando, setConfirmando] = useState(false);

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(enlace);
      setCopia('copiado');
    } catch {
      setCopia('fallo');
    }
  };

  return (
    <main className="flex min-h-dvh items-center justify-center vetas-nogal px-4 py-10">
      <section className="flex w-full max-w-md flex-col gap-5 rounded-2xl bg-card p-6 shadow-xl">
        <span className="flex size-12 items-center justify-center rounded-full bg-salvia-suave text-salvia-oscuro">
          <Monitor className="size-6" aria-hidden />
        </span>
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl leading-tight font-bold tracking-[-0.02em]">
            La simulación se abre en tu computador
          </h1>
          <p className="text-muted-foreground">
            Necesitas teclado y ratón. Tu práctica de{' '}
            <strong className="font-medium text-foreground">{sesion.escenario.titulo}</strong> sigue
            abierta: ábrela desde un computador.
          </p>
          <p role="status" className="text-sm text-muted-foreground">
            <PlazoSalida sesionId={sesion.id} />
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <Button variant="accion" size="lg" onClick={() => void copiar()}>
            {copia === 'copiado' ? <Check aria-hidden /> : <Copy aria-hidden />}
            {copia === 'copiado' ? 'Enlace copiado' : 'Copiar enlace'}
          </Button>
          <Button variant="outline" size="lg" asChild>
            <a
              href={`mailto:?subject=${encodeURIComponent('Mi práctica en PsySim')}&body=${encodeURIComponent(enlace)}`}
            >
              <Mail aria-hidden />
              Enviármelo por correo
            </a>
          </Button>
          <Button variant="ghost" size="lg" asChild>
            <Link href="/practicas">Ir a Mis prácticas</Link>
          </Button>
          <p role="status" className="min-h-5 text-center text-sm text-salvia-oscuro">
            {copia === 'copiado' && 'Pégalo en el navegador de tu computador.'}
            {copia === 'fallo' && (
              <span className="break-all">
                No pudimos copiar. Mantén pulsado el enlace: {enlace}
              </span>
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setConfirmando(true)}
          className="mx-auto w-fit text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
        >
          Estoy en un computador con teclado y ratón
        </button>
      </section>
      <Dialog open={confirmando} onOpenChange={setConfirmando}>
        <DialogContent role="alertdialog" className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>¿Estás en un computador?</DialogTitle>
            <DialogDescription>
              La simulación se maneja con teclado y ratón. Si sigues en el celular, no podrás
              moverte por el consultorio.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmando(false)}>
              No, lo abriré después
            </Button>
            <Button
              onClick={() => {
                confirmarComputador();
                setConfirmando(false);
              }}
            >
              Sí, abrir la simulación
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}

function Tecla({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="inline-flex h-6 min-w-6 items-center justify-center rounded-md border bg-background px-1.5 font-mono text-xs text-foreground shadow-[inset_0_-2px_0_var(--border)]">
      {children}
    </kbd>
  );
}

/** Punto central mientras el ratón está capturado; crece cuando apunta al paciente. */
function Mira({ resaltada }: { resaltada: boolean }) {
  return (
    <div
      aria-hidden
      className={cn(
        'absolute top-1/2 left-1/2 -translate-1/2 rounded-full transition-[width,height,background-color,border-color] duration-200',
        resaltada
          ? 'size-4 border-2 border-white bg-laton/80 shadow-[0_0_0_1.5px_rgba(0,0,0,0.35)]'
          : 'size-1.5 bg-white/90 shadow-[0_0_0_1.5px_rgba(0,0,0,0.35)]'
      )}
    />
  );
}

/** Indicación bajo la mira cuando el estudiante puede iniciar la conversación. */
function PistaConversar({
  nombrePaciente,
  apuntando,
}: {
  nombrePaciente: string;
  apuntando: boolean;
}) {
  const nombreCorto = nombrePaciente.split(' ')[0];
  return (
    <p
      role="status"
      className="absolute top-[calc(50%+1.75rem)] left-1/2 -translate-x-1/2 animate-in rounded-full bg-black/60 px-3 py-1.5 text-sm whitespace-nowrap text-white fade-in-0"
    >
      {apuntando ? 'Haz clic o presiona ' : 'Presiona '}
      <kbd className="rounded bg-white/20 px-1.5 font-mono text-xs">E</kbd> para hablar con{' '}
      {nombreCorto}
    </p>
  );
}
