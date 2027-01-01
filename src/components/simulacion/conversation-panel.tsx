'use client';

import {
  AlertTriangle,
  ArrowLeft,
  ArrowDown,
  ChevronDown,
  ChevronUp,
  Loader2,
  RotateCcw,
  RotateCw,
  SendHorizontal,
  Square,
} from 'lucide-react';
import { Dialog as DialogPrimitive } from 'radix-ui';
import {
  type Dispatch,
  type SetStateAction,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import { BotonDictado } from '@/components/simulacion/dictado';
import {
  registrarActividadConversacion,
  registrarTecleo,
} from '@/components/simulacion/senales-conversacion';
import { useTextoProgresivo } from '@/components/simulacion/use-texto-progresivo';
import { Button } from '@/components/ui/button';
import { Dialog, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { AVISO_CIERRE, type FinDePractica } from '@/lib/conversacion/cierre';
import { emocionActual } from '@/lib/conversacion/emociones';
import { type EstadoNpc } from '@/lib/conversacion/estados-npc';
import { enviarMensaje, MENSAJE_NO_DISPONIBLE } from '@/lib/conversacion/enviar-mensaje';
import { sePuedeReformular } from '@/lib/conversacion/intentos';
import { reformularDesde } from '@/lib/conversacion/reformular';
import { fraseRelleno, RETRASO_RELLENO_MS } from '@/lib/conversacion/relleno';
import { cn } from '@/lib/utils';
import { LIMITES_CHAT } from '@/schemas/npc-chat.schema';
import { useAppStore, useAppStoreApi } from '@/store/app-store-provider';
import { type MensajeConversacion } from '@/types';

/** Texto breve del estado del paciente en la cabecera del panel. */
const ETIQUETA_ESTADO: Partial<Record<EstadoNpc, string>> = {
  esperando_input: 'Escuchando',
  procesando: 'Pensando…',
  respondiendo: 'Respondiendo',
  error_comunicacion: 'Sin conexión',
};

const formatoHora = new Intl.DateTimeFormat('es-CO', {
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'America/Bogota',
});

const AVISO_IA = 'Paciente simulado con IA. Puede equivocarse o salirse del caso.';

/**
 * Mientras el servidor espera cupo con el proveedor de IA, el estudiante solo ve al paciente
 * pensando: en una consulta real también se toma su tiempo. Pasado este rato, se le dice cuánto
 * falta.
 */
const ESPERA_SIN_AVISO_MS = 10_000;

/** Aviso en línea al pie del panel: confirmaciones que no deben tapar la escena con un modal. */
type AvisoPanel =
  { tipo: 'reformular'; mensaje: MensajeConversacion } | { tipo: 'dictado'; aceptar: () => void };

interface ConversationPanelProps {
  modoTexto?: boolean;
  onFinalizar: () => void;
  finalizando: boolean;
  /** El paciente cerró la consulta: lleva al cierre de la práctica. */
  onContinuar: () => void;
}

/** Segundos que faltan de una espera que ya se hizo larga, o `null` si no hay nada que avisar. */
function useEsperaLarga(): number | null {
  const espera = useAppStore(state => state.conversacion.espera);
  const [restantes, setRestantes] = useState<number | null>(null);
  useEffect(() => {
    if (!espera) return;
    const revisar = () => {
      const ahora = Date.now();
      const faltan = Math.ceil((espera.hasta - ahora) / 1000);
      setRestantes(ahora - espera.desde >= ESPERA_SIN_AVISO_MS && faltan > 0 ? faltan : null);
    };
    const intervalo = setInterval(revisar, 500);
    return () => {
      clearInterval(intervalo);
      setRestantes(null);
    };
  }, [espera]);
  return restantes;
}

/** `true` cuando el paciente lleva un rato pensando: es el momento de su relleno («mmm…»). */
function useRelleno(estado: EstadoNpc): boolean {
  const [rellenando, setRellenando] = useState(false);
  useEffect(() => {
    if (estado !== 'procesando') return;
    const temporizador = setTimeout(() => setRellenando(true), RETRASO_RELLENO_MS);
    return () => {
      clearTimeout(temporizador);
      setRellenando(false);
    };
  }, [estado]);
  return rellenando;
}

/**
 * HU-13 — Panel de conversación superpuesto sobre el canvas 3D (parte inferior de la pantalla).
 *
 * El contenedor externo es `pointer-events: none` y solo el panel recibe eventos, para no
 * bloquear el canvas que queda alrededor. Además de conversar, deja volver a una intervención
 * para ensayar otra respuesta y dictar con la voz.
 */
export function ConversationPanel({
  visible = true,
  ...props
}: ConversationPanelProps & { visible?: boolean }) {
  // El borrador solo vive en esta práctica. Explorar desmonta el dictado y el historial.
  const [texto, setTexto] = useState('');
  return visible ? <ConversacionActiva {...props} texto={texto} setTexto={setTexto} /> : null;
}

/** Una respuesta asíncrona nunca toma el foco de otro campo, una herramienta o un diálogo. */
function enfocarSiLibre(elemento: HTMLElement | null) {
  const activo = document.activeElement;
  if (activo === document.body || activo instanceof HTMLCanvasElement) {
    elemento?.focus({ preventScroll: true });
  }
}

function ConversacionActiva({
  texto,
  setTexto,
  modoTexto = false,
  onFinalizar,
  finalizando,
  onContinuar,
}: ConversationPanelProps & { texto: string; setTexto: Dispatch<SetStateAction<string>> }) {
  const store = useAppStoreApi();
  const cuentaId = useAppStore(state => state.sesion.cuentaId ?? null);
  const nombre = useAppStore(state => state.sesion.activa?.npc.nombre ?? 'Paciente');
  const mensajes = useAppStore(state => state.conversacion.mensajes);
  const estado = useAppStore(state => state.npc.estado);
  const error = useAppStore(state => state.conversacion.error);
  const cierre = useAppStore(state => state.conversacion.cierre);
  const esperaRestante = useEsperaLarga();

  const [plegar, setPlegar] = useState(false);
  const [aviso, setAviso] = useState<AvisoPanel | null>(null);
  const [reformulando, setReformulando] = useState(false);
  const [errorAviso, setErrorAviso] = useState<string | null>(null);
  const [anuncio, setAnuncio] = useState('');
  const campo = useRef<HTMLTextAreaElement>(null);
  const historial = useRef<HTMLOListElement>(null);
  const [releyendo, setReleyendo] = useState(false);
  const origenAviso = useRef<HTMLElement | null>(null);
  const rellenando = useRelleno(estado);
  const nombreCorto = nombre.split(' ')[0];

  const ultimo = mensajes.at(-1);
  const escribiendoId = estado === 'respondiendo' && ultimo?.remitente === 'npc' ? ultimo.id : null;
  const bloqueado = estado !== 'esperando_input' || reformulando || cierre !== null;
  // El aviso de cierre aparece cuando la última respuesta del paciente terminó de mostrarse.
  const cierreVisible = cierre !== null && estado !== 'procesando' && estado !== 'respondiendo';
  const sePuedePlegar = !cierre && estado !== 'error_comunicacion' && !aviso;
  const plegado = plegar && sePuedePlegar;

  useEffect(() => {
    if (estado === 'esperando_input' && !cierre && !plegado) enfocarSiLibre(campo.current);
  }, [estado, cierre, plegado]);

  // Tras reformular, el foco vuelve al campo (ya habilitado) con el cursor al final del texto.
  // Va en un efecto: antes del render el campo sigue deshabilitado y el aviso, montado.
  const [pedirFoco, setPedirFoco] = useState(0);
  useEffect(() => {
    const elemento = campo.current;
    if (!pedirFoco || !elemento) return;
    enfocarSiLibre(elemento);
    elemento.setSelectionRange(elemento.value.length, elemento.value.length);
  }, [pedirFoco]);

  const seguirRespuesta = useCallback(() => {
    const lista = historial.current;
    if (lista && !releyendo && !plegado) lista.scrollTop = lista.scrollHeight;
  }, [plegado, releyendo]);
  useLayoutEffect(() => {
    seguirRespuesta();
  }, [mensajes.length, estado, rellenando, seguirRespuesta, esperaRestante]);

  const abrirAviso = (nuevo: AvisoPanel) => {
    origenAviso.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setErrorAviso(null);
    setAviso(nuevo);
  };

  const enviar = () => {
    if (bloqueado || !texto.trim()) return;
    registrarActividadConversacion();
    void enviarMensaje(store, texto);
    // El mensaje queda en el historial en cuanto se acepta el envío: se limpia el campo.
    if (store.getState().npc.estado === 'procesando') {
      setTexto('');
      setAnuncio('');
    }
  };

  const confirmarReformular = async (mensaje: MensajeConversacion) => {
    setReformulando(true);
    setErrorAviso(null);
    const resultado = await reformularDesde(store, mensaje.id);
    setReformulando(false);
    if (!resultado.ok) {
      setErrorAviso(resultado.motivo);
      return;
    }
    registrarActividadConversacion();
    setReleyendo(false);
    setAviso(null);
    setTexto(resultado.texto);
    setAnuncio(`Volviste a ese momento. Reformula tu intervención para ${nombreCorto}.`);
    setPedirFoco(n => n + 1);
  };

  const cerrarAviso = () => {
    setAviso(null);
    setErrorAviso(null);
  };

  const volverAExplorar = () => store.getState().npc.actualizarEstadoNPC('inactivo');

  const excedido = texto.length > LIMITES_CHAT.mensaje;
  const ultimaRespuesta = [...mensajes].reverse().find(m => m.remitente === 'npc');

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-center p-3 sm:p-4">
      <section
        aria-label={`Conversación con ${nombre}`}
        className={cn(
          'pointer-events-auto relative flex w-full max-w-[46rem] flex-col overflow-hidden rounded-2xl border bg-card/95 shadow-[0_20px_50px_-20px_rgb(29_20_14/0.55)] backdrop-blur motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-6',
          !plegado && (modoTexto ? 'h-[min(76dvh,48rem)]' : 'h-[min(44dvh,28rem)]')
        )}
      >
        <header className="flex shrink-0 items-center gap-2 px-3 py-2 sm:gap-3 sm:px-4">
          <span
            aria-hidden
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-terracota-suave text-sm font-semibold text-terracota"
          >
            {nombre
              .split(' ')
              .slice(0, 2)
              .map(p => p[0])
              .join('')}
          </span>
          <div className="flex min-w-0 flex-col">
            <h2 className="flex items-center gap-2 truncate text-base leading-tight font-bold">
              <span className="truncate">{nombre}</span>
              <span
                title={AVISO_IA}
                className="rounded-md border border-input/60 px-1.5 text-[0.75rem] leading-5 font-semibold text-muted-foreground"
              >
                IA<span className="sr-only">: {AVISO_IA}</span>
              </span>
            </h2>
            <p
              className="flex items-center gap-1.5 text-xs text-muted-foreground"
              data-testid="estado-npc"
            >
              <span
                aria-hidden
                className={cn(
                  'size-1.5 rounded-full',
                  estado === 'error_comunicacion' ? 'bg-destructive' : 'bg-salvia',
                  estado === 'procesando' && 'motion-safe:animate-pulse'
                )}
              />
              {ETIQUETA_ESTADO[estado] ?? ''}
            </p>
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-1">
            {!modoTexto && (
              <Button
                variant="ghost"
                size="sm"
                aria-label="Volver a explorar"
                title="Volver a explorar"
                onClick={volverAExplorar}
                disabled={estado !== 'esperando_input' || cierre !== null}
              >
                <ArrowLeft aria-hidden />
                <span className="hidden sm:inline">Volver a explorar</span>
              </Button>
            )}
            {sePuedePlegar && (
              <Button
                variant="outline"
                size="icon"
                aria-expanded={!plegado}
                aria-controls="contenido-conversacion"
                aria-label={plegado ? 'Mostrar conversación' : 'Plegar conversación'}
                title={plegado ? 'Mostrar conversación' : 'Plegar conversación'}
                onClick={() => setPlegar(!plegado)}
              >
                {plegado ? <ChevronUp aria-hidden /> : <ChevronDown aria-hidden />}
              </Button>
            )}
          </div>
        </header>

        <div
          id="contenido-conversacion"
          className={cn('relative flex min-h-0 flex-1 flex-col', !plegado && 'border-t')}
        >
          <ol
            ref={historial}
            tabIndex={0}
            onScroll={evento => {
              const lista = evento.currentTarget;
              if (!plegado)
                setReleyendo(lista.scrollHeight - lista.scrollTop - lista.clientHeight > 40);
            }}
            role="list"
            aria-label="Historial de la conversación"
            className={cn(
              'flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-4 py-4 focus-visible:-outline-offset-2',
              plegado && 'hidden',
              // Con un aviso visible, el último mensaje queda por encima del aviso.
              (estado === 'error_comunicacion' || aviso) && 'pb-44'
            )}
          >
            {mensajes.length === 0 && (
              <li className="m-auto flex max-w-sm flex-col gap-1.5 text-center text-sm text-muted-foreground">
                <span>
                  Saluda a {nombreCorto} y preséntate. Escribe como lo harías en consulta.
                </span>
                <span className="text-xs">
                  Si una intervención no te convence, podrás volver a ella y ensayar otra.
                </span>
              </li>
            )}
            {mensajes.map(mensaje => (
              <Burbuja
                key={mensaje.idLocal ?? mensaje.id}
                mensaje={mensaje}
                nombre={nombre}
                escribiendo={mensaje.id === escribiendoId}
                reformulable={!bloqueado && sePuedeReformular(mensaje)}
                onReformular={() => abrirAviso({ tipo: 'reformular', mensaje })}
                onProgreso={seguirRespuesta}
                onTerminar={() => store.getState().npc.actualizarEstadoNPC('esperando_input')}
              />
            ))}
            {estado === 'procesando' && (
              <li className="flex items-center gap-2 self-start rounded-2xl rounded-bl-md border bg-card px-4 py-3 text-sm text-muted-foreground">
                <span className="sr-only">{nombre} está pensando…</span>
                {rellenando ? (
                  // Relleno del personaje en lugar de un indicador: así se siente la espera.
                  <span aria-hidden className="italic motion-safe:animate-in motion-safe:fade-in-0">
                    {fraseRelleno(emocionActual(mensajes), mensajes.length)}
                  </span>
                ) : (
                  <span aria-hidden className="flex gap-1">
                    {[0, 200, 400].map(retraso => (
                      <span
                        key={retraso}
                        className="size-1.5 rounded-full bg-terracota/60 motion-safe:animate-pulse"
                        style={{ animationDelay: `${retraso}ms` }}
                      />
                    ))}
                  </span>
                )}
              </li>
            )}
            {estado === 'procesando' && esperaRestante !== null && (
              <li className="self-start px-1 text-xs text-muted-foreground motion-safe:animate-in motion-safe:fade-in-0">
                {/* La cuenta regresiva es visual: leída en voz alta, interrumpiría cada segundo. */}
                <span className="sr-only">
                  {nombreCorto} necesita un momento más para responder.
                </span>
                <span aria-hidden data-testid="espera-paciente">
                  {nombreCorto} necesita un momento más. Responderá en unos {esperaRestante} s.
                </span>
              </li>
            )}
          </ol>
          {releyendo && !plegado && !aviso && estado !== 'error_comunicacion' && (
            // Franja propia: flotando sobre el historial tapaba lo que se estaba releyendo.
            <div className="flex shrink-0 justify-center border-t py-1.5">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="rounded-full"
                onClick={() => {
                  setReleyendo(false);
                  historial.current?.focus({ preventScroll: true });
                }}
              >
                <ArrowDown aria-hidden /> Ir al último mensaje
              </Button>
            </div>
          )}

          {/* Anuncia cada respuesta completa una sola vez (el texto progresivo es solo visual). */}
          <p className="sr-only" aria-live="polite">
            {anuncio ||
              (ultimaRespuesta && !ultimaRespuesta.enCurso && estado !== 'procesando'
                ? `${nombre}: ${ultimaRespuesta.contenido}`
                : '')}
          </p>

          {estado === 'error_comunicacion' && !cierre && (
            <ErrorComunicacion
              mensaje={error}
              onReintentar={() => void enviarMensaje(store, { reintentar: true })}
              onFinalizar={onFinalizar}
              finalizando={finalizando}
            />
          )}
        </div>

        {cierre && cierreVisible && (
          <AvisoCierre motivo={cierre} onContinuar={onContinuar} ocupado={finalizando} />
        )}
        <form
          className={cn(
            'flex flex-wrap items-end gap-2',
            plegado ? 'has-[p[role]]:p-3' : 'border-t p-3',
            cierreVisible && 'hidden'
          )}
          onSubmit={evento => {
            evento.preventDefault();
            enviar();
          }}
        >
          <div className={cn('flex min-w-0 flex-1 flex-col gap-1', plegado && 'hidden')}>
            <label htmlFor="mensaje-estudiante" className="sr-only">
              Tu intervención para {nombre}
            </label>
            <Textarea
              ref={campo}
              id="mensaje-estudiante"
              rows={1}
              value={texto}
              onChange={evento => {
                registrarTecleo(Math.abs(evento.target.value.length - texto.length));
                setTexto(evento.target.value);
              }}
              onKeyDown={evento => {
                // Enter envía; Shift+Enter inserta un salto de línea. Se respeta la composición
                // de caracteres (tildes con teclados IME).
                if (evento.key === 'Enter' && !evento.shiftKey && !evento.nativeEvent.isComposing) {
                  evento.preventDefault();
                  enviar();
                }
              }}
              placeholder={
                estado === 'procesando'
                  ? `${nombreCorto} está pensando…`
                  : 'Escribe tu intervención…'
              }
              disabled={
                estado === 'procesando' ||
                estado === 'error_comunicacion' ||
                estado === 'sesion_finalizada' ||
                reformulando ||
                cierre !== null
              }
              aria-invalid={excedido || undefined}
              aria-describedby="ayuda-mensaje"
              className="max-h-32 min-h-10 resize-none text-sm"
            />
            <p
              id="ayuda-mensaje"
              className={cn(
                'flex justify-between text-xs text-muted-foreground',
                excedido && 'text-destructive'
              )}
            >
              <span>
                {excedido
                  ? `Tu mensaje supera los ${LIMITES_CHAT.mensaje} caracteres. Acórtalo para enviarlo.`
                  : 'Enter para enviar · Mayús + Enter para una nueva línea'}
              </span>
              {texto.length > LIMITES_CHAT.mensaje * 0.8 && (
                <span className="tabular-nums">
                  {texto.length}/{LIMITES_CHAT.mensaje}
                </span>
              )}
            </p>
          </div>
          <BotonDictado
            key={cuentaId}
            plegado={plegado}
            cuentaId={cuentaId}
            deshabilitado={bloqueado}
            onTexto={dictado => {
              registrarTecleo(dictado.length);
              setTexto(actual => (actual.trim() ? `${actual.trimEnd()} ${dictado}` : dictado));
            }}
            onPedirAceptacion={aceptar => abrirAviso({ tipo: 'dictado', aceptar })}
          />
          <Button
            type="submit"
            variant="accion"
            size="icon-lg"
            className={cn('mb-5', plegado && 'hidden')}
            disabled={bloqueado || !texto.trim() || excedido}
            aria-label="Enviar"
          >
            {estado === 'procesando' ? (
              <Loader2 className="animate-spin" aria-hidden />
            ) : (
              <SendHorizontal aria-hidden />
            )}
          </Button>
        </form>

        {aviso?.tipo === 'reformular' && !cierre && estado !== 'error_comunicacion' && (
          <AvisoEnLinea
            alCerrar={() => enfocarSiLibre(origenAviso.current)}
            titulo="¿Volver a este momento?"
            descripcion={
              <>
                Tu intervención{' '}
                <span className="rounded bg-salvia-suave/75 px-1.5 py-0.5 font-medium text-salvia-oscuro">
                  {recortar(aviso.mensaje.contenido)}
                </span>{' '}
                y lo que vino después salen de la conversación: {nombreCorto} no lo recordará. Tu
                docente verá este intento junto a la práctica.
              </>
            }
            error={errorAviso}
            cancelar={{ etiqueta: 'Seguir como estaba', onClick: cerrarAviso }}
            confirmar={{
              etiqueta: 'Volver y reformular',
              icono: <RotateCcw aria-hidden />,
              ocupado: reformulando,
              onClick: () => void confirmarReformular(aviso.mensaje),
            }}
          />
        )}

        {aviso?.tipo === 'dictado' && !cierre && (
          <AvisoEnLinea
            alCerrar={() => enfocarSiLibre(origenAviso.current)}
            titulo="¿Dictar con tu voz?"
            descripcion="Tu navegador convierte la voz en texto. En Chrome y Edge el audio lo procesan los servidores de Google o Microsoft. El texto queda en el campo para que lo revises antes de enviarlo."
            cancelar={{ etiqueta: 'Mejor escribo', onClick: cerrarAviso }}
            confirmar={{
              etiqueta: 'Dictar',
              onClick: () => {
                const { aceptar } = aviso;
                setAviso(null);
                aceptar();
              },
            }}
          />
        )}
      </section>
    </div>
  );
}

/** Primeras palabras de una intervención, para citarla en una confirmación. */
function recortar(texto: string, maximo = 70): string {
  const limpio = texto.replace(/\s+/g, ' ').trim();
  return limpio.length > maximo ? `${limpio.slice(0, maximo).trimEnd()}…` : limpio;
}

interface BurbujaProps {
  mensaje: MensajeConversacion;
  nombre: string;
  escribiendo: boolean;
  /** Se puede volver a esta intervención para ensayar otra respuesta. */
  reformulable: boolean;
  onReformular: () => void;
  onProgreso: () => void;
  onTerminar: () => void;
}

function Burbuja({
  mensaje,
  nombre,
  escribiendo,
  reformulable,
  onReformular,
  onProgreso,
  onTerminar,
}: BurbujaProps) {
  // Mientras la respuesta sigue llegando, la escritura espera más texto antes de darla por dicha.
  const texto = useTextoProgresivo(mensaje.contenido, escribiendo, onTerminar, !mensaje.enCurso);
  const esEstudiante = mensaje.remitente === 'estudiante';

  useLayoutEffect(() => {
    if (escribiendo) onProgreso();
  }, [texto, escribiendo, onProgreso]);

  return (
    <li
      data-remitente={mensaje.remitente}
      className={cn(
        'flex max-w-[85%] flex-col gap-1',
        esEstudiante ? 'items-end self-end' : 'self-start'
      )}
    >
      <span className="sr-only">{esEstudiante ? 'Tú' : nombre}:</span>
      <p
        className={cn(
          'rounded-2xl px-4 py-2.5 text-sm leading-relaxed wrap-anywhere whitespace-pre-wrap',
          esEstudiante
            ? 'rounded-br-md bg-salvia-suave text-foreground'
            : 'rounded-bl-md border bg-card text-foreground'
        )}
      >
        {texto}
        {escribiendo && (
          <span
            aria-hidden
            className="ml-0.5 inline-block h-4 w-0.5 translate-y-0.5 bg-current motion-safe:animate-pulse"
          />
        )}
      </p>
      <span className="flex flex-wrap items-center justify-end gap-2 px-1">
        {reformulable && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onReformular}
            className="gap-1 px-2 text-xs text-salvia-oscuro hover:underline"
          >
            <RotateCcw className="size-3.5" aria-hidden />
            Ensayar otra respuesta
          </Button>
        )}
        <time dateTime={mensaje.timestamp} className="text-xs text-muted-foreground">
          {formatoHora.format(new Date(mensaje.timestamp))}
        </time>
      </span>
    </li>
  );
}

interface AvisoEnLineaProps {
  alCerrar: () => void;
  titulo: string;
  descripcion: React.ReactNode;
  error?: string | null;
  cancelar: { etiqueta: string; onClick: () => void };
  confirmar: {
    etiqueta: string;
    onClick: () => void;
    icono?: React.ReactNode;
    ocupado?: boolean;
    destructiva?: boolean;
  };
}

/**
 * Confirmación al pie del panel. Cubre el campo de texto, que mientras tanto no se usa, y deja el
 * historial a la vista: dentro del historial no cabía en pantallas bajas y perdía el título.
 */
function AvisoEnLinea({
  titulo,
  descripcion,
  error,
  cancelar,
  confirmar,
  alCerrar,
}: AvisoEnLineaProps) {
  return (
    <Dialog
      open
      onOpenChange={abierto => {
        if (!abierto && !confirmar.ocupado) cancelar.onClick();
      }}
    >
      {/* Sin portal ni velo sobre el consultorio. Radix contiene el foco y permite cancelar con Escape. */}
      <DialogPrimitive.Content
        role="alertdialog"
        onCloseAutoFocus={evento => {
          evento.preventDefault();
          alCerrar();
        }}
        className="absolute inset-x-3 bottom-3 z-10 flex max-h-[calc(100%-1.5rem)] flex-col gap-3 overflow-y-auto rounded-xl border bg-card p-4 shadow-lg motion-safe:animate-in motion-safe:fade-in-0"
      >
        <div className="flex flex-col gap-1">
          <DialogTitle className="text-sm font-bold">{titulo}</DialogTitle>
          <DialogDescription>{descripcion}</DialogDescription>
          {error && (
            <p role="alert" className="text-sm font-medium text-destructive">
              {error}
            </p>
          )}
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={cancelar.onClick} disabled={confirmar.ocupado}>
            {cancelar.etiqueta}
          </Button>
          <Button
            size="sm"
            variant={confirmar.destructiva ? 'destructive' : 'default'}
            onClick={confirmar.onClick}
            disabled={confirmar.ocupado}
          >
            {confirmar.ocupado ? <Loader2 className="animate-spin" aria-hidden /> : confirmar.icono}
            {confirmar.etiqueta}
          </Button>
        </div>
      </DialogPrimitive.Content>
    </Dialog>
  );
}

/**
 * El paciente dio por terminada la consulta. Ocupa el lugar del campo de texto: la conversación
 * queda a la vista y lo único que se puede hacer es seguir al cierre de la práctica. El tono es
 * sobrio a propósito (ver `AVISO_CIERRE`): no es un error ni una calificación.
 */
function AvisoCierre({
  motivo,
  onContinuar,
  ocupado,
}: {
  motivo: FinDePractica;
  onContinuar: () => void;
  ocupado: boolean;
}) {
  const { titulo, detalle } = AVISO_CIERRE[motivo];
  const continuar = useRef<HTMLButtonElement>(null);
  useEffect(() => enfocarSiLibre(continuar.current), []);
  return (
    <div
      role="status"
      aria-labelledby="aviso-cierre-titulo"
      data-testid="aviso-cierre"
      className="flex flex-col gap-3 border-t bg-muted/50 p-4 motion-safe:animate-in motion-safe:fade-in-0"
    >
      <div className="flex flex-col gap-1">
        <h3 id="aviso-cierre-titulo" className="text-sm font-bold">
          {titulo}
        </h3>
        <p className="text-sm leading-relaxed text-muted-foreground">{detalle}</p>
      </div>
      <div className="flex justify-end">
        <Button variant="accion" size="sm" ref={continuar} onClick={onContinuar} disabled={ocupado}>
          {ocupado && <Loader2 className="animate-spin" aria-hidden />}
          Continuar
        </Button>
      </div>
    </div>
  );
}

/** Detalle del aviso: el mensaje específico del servidor o una causa probable. */
function detalleError(mensaje: string | null): string {
  if (mensaje && mensaje !== MENSAJE_NO_DISPONIBLE) return mensaje;
  return 'Puede ser la conexión o una saturación momentánea del servicio de IA.';
}

interface ErrorComunicacionProps {
  mensaje: string | null;
  onReintentar: () => void;
  onFinalizar: () => void;
  finalizando: boolean;
}

/**
 * HU-16 · T02 — Aviso de paciente no disponible. El historial sigue visible detrás. "Finalizar
 * sesión" pide una confirmación en línea porque la conversación no podrá reanudarse.
 */
function ErrorComunicacion({
  mensaje,
  onReintentar,
  onFinalizar,
  finalizando,
}: ErrorComunicacionProps) {
  const [confirmando, setConfirmando] = useState(false);
  const terminar = useRef<HTMLButtonElement>(null);
  const reintentar = useRef<HTMLButtonElement>(null);
  useEffect(() => enfocarSiLibre(reintentar.current), []);

  if (confirmando) {
    return (
      <AvisoEnLinea
        titulo="¿Terminar la práctica?"
        descripcion="Si terminas ahora, la práctica no se podrá reanudar. Tu docente revisará lo que alcanzaste a conversar."
        alCerrar={() => enfocarSiLibre(terminar.current)}
        cancelar={{ etiqueta: 'Volver', onClick: () => setConfirmando(false) }}
        confirmar={{
          etiqueta: 'Sí, terminar práctica',
          icono: <Square aria-hidden />,
          destructiva: true,
          ocupado: finalizando,
          onClick: onFinalizar,
        }}
      />
    );
  }

  return (
    <div
      role="alertdialog"
      aria-labelledby="error-comunicacion-titulo"
      aria-describedby="error-comunicacion-detalle"
      className="absolute inset-x-3 bottom-2 flex max-h-[min(60dvh,20rem)] flex-col gap-3 overflow-y-auto rounded-xl border border-destructive/30 bg-card p-4 shadow-lg motion-safe:animate-in motion-safe:fade-in-0"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden />
        <div className="flex flex-col gap-0.5">
          <h3 id="error-comunicacion-titulo" className="text-sm font-bold">
            El paciente no responde por ahora
          </h3>
          <p id="error-comunicacion-detalle" role="alert" className="text-sm text-muted-foreground">
            {detalleError(mensaje)} Tu mensaje sigue aquí para reintentarlo.
          </p>
        </div>
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <Button ref={terminar} variant="outline" size="sm" onClick={() => setConfirmando(true)}>
          Terminar práctica
        </Button>
        <Button ref={reintentar} size="sm" onClick={onReintentar}>
          <RotateCw aria-hidden />
          Reintentar
        </Button>
      </div>
    </div>
  );
}
