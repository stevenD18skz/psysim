'use client';

import { Mic, MicOff } from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/*
 * Dictado de la intervención con el reconocimiento de voz del navegador (Web Speech API). Es
 * opcional: hablar se parece más a la consulta real, pero el reconocimiento se equivoca y, en
 * Chrome y Edge, el audio lo procesan los servidores del proveedor del navegador. Por eso se pide
 * una aceptación explícita la primera vez y el texto dictado siempre queda en el campo para
 * revisarlo antes de enviarlo.
 */

const claveAceptado = (cuentaId: string) => `psysim:dictado-aceptado:v1:${cuentaId}`;

interface ResultadoReconocimiento {
  isFinal: boolean;
  0: { transcript: string };
}

interface EventoReconocimiento {
  resultIndex: number;
  results: ArrayLike<ResultadoReconocimiento>;
}

interface Reconocedor {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((evento: EventoReconocimiento) => void) | null;
  onend: (() => void) | null;
  onerror: ((evento: { error: string }) => void) | null;
}

type ConstructorReconocedor = new () => Reconocedor;

function constructorReconocedor(): ConstructorReconocedor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: ConstructorReconocedor;
    webkitSpeechRecognition?: ConstructorReconocedor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const sinSuscripcion = () => () => {};

function leerAceptado(cuentaId: string | null): boolean {
  try {
    return cuentaId !== null && localStorage.getItem(claveAceptado(cuentaId)) === '1';
  } catch {
    return false;
  }
}

function explicarError(causa: string) {
  switch (causa) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'No pudimos usar el micrófono. Revisa el permiso del navegador o escribe tu intervención.';
    case 'audio-capture':
      return 'No pudimos captar el audio. Revisa que el micrófono esté conectado o escribe tu intervención.';
    case 'no-speech':
      return 'No detectamos tu voz. Acércate al micrófono y vuelve a dictar o escribe tu intervención.';
    case 'network':
      return 'No pudimos transcribir tu voz. Revisa tu conexión o escribe tu intervención.';
    default:
      return 'No pudimos usar el dictado. Inténtalo de nuevo o escribe tu intervención.';
  }
}

interface BotonDictadoProps {
  plegado?: boolean;
  cuentaId: string | null;
  /** Añade el texto reconocido (frases completas) al campo. */
  onTexto: (texto: string) => void;
  deshabilitado: boolean;
  /** Se pide la aceptación en línea (dentro del panel), no en un diálogo encima de la escena. */
  onPedirAceptacion: (aceptar: () => void) => void;
}

/** Botón de micrófono junto a «Enviar». No aparece si el navegador no reconoce voz. */
export function BotonDictado({
  cuentaId,
  plegado = false,
  onTexto,
  deshabilitado,
  onPedirAceptacion,
}: BotonDictadoProps) {
  const disponible = useSyncExternalStore(
    sinSuscripcion,
    () => constructorReconocedor() !== null,
    () => false
  );
  const [error, setError] = useState<string | null>(null);
  const [escuchando, setEscuchando] = useState(false);
  const reconocedor = useRef<Reconocedor | null>(null);
  const alTexto = useRef(onTexto);

  useEffect(() => {
    alTexto.current = onTexto;
  }, [onTexto]);

  useEffect(() => () => reconocedor.current?.stop(), []);

  useEffect(() => {
    if (deshabilitado || plegado) reconocedor.current?.stop();
  }, [deshabilitado, plegado]);

  if (!disponible) return null;

  const empezar = () => {
    const Constructor = constructorReconocedor();
    if (!Constructor) return;
    setError(null);
    try {
      const r = new Constructor();
      r.lang = 'es-CO';
      r.continuous = true;
      r.interimResults = false;
      r.onresult = evento => {
        for (let i = evento.resultIndex; i < evento.results.length; i++) {
          const resultado = evento.results[i]!;
          if (resultado.isFinal) alTexto.current(resultado[0].transcript.trim());
        }
      };
      const terminar = () => {
        if (reconocedor.current !== r) return;
        reconocedor.current = null;
        setEscuchando(false);
      };
      r.onend = terminar;
      r.onerror = evento => {
        if (reconocedor.current !== r) return;
        if (evento.error !== 'aborted') setError(explicarError(evento.error));
        terminar();
      };
      reconocedor.current = r;
      setEscuchando(true);
      r.start();
    } catch (causa) {
      reconocedor.current = null;
      setError(
        explicarError(
          causa instanceof DOMException && causa.name === 'NotAllowedError'
            ? 'not-allowed'
            : 'inicio'
        )
      );
      setEscuchando(false);
    }
  };

  const alternar = () => {
    if (escuchando) {
      reconocedor.current?.stop();
      return;
    }
    if (leerAceptado(cuentaId)) {
      empezar();
      return;
    }
    onPedirAceptacion(() => {
      try {
        if (cuentaId !== null) localStorage.setItem(claveAceptado(cuentaId), '1');
      } catch {
        // Sin almacenamiento: se volverá a preguntar en la próxima visita.
      }
      empezar();
    });
  };

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="icon-lg"
        className={cn(
          'relative mb-5',
          plegado && 'hidden',
          escuchando && 'border-salvia-oscuro bg-salvia-suave text-salvia-oscuro'
        )}
        onClick={alternar}
        disabled={deshabilitado && !escuchando}
        aria-pressed={escuchando}
        aria-label={escuchando ? 'Dejar de dictar' : 'Dictar tu intervención'}
        title={escuchando ? 'Dejar de dictar' : 'Dictar tu intervención'}
      >
        {escuchando ? <MicOff aria-hidden /> : <Mic aria-hidden />}
        {escuchando && (
          <span
            aria-hidden
            className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-salvia-oscuro motion-safe:animate-pulse"
          />
        )}
      </Button>
      {escuchando && (
        <p role="status" className="order-last w-full text-sm font-medium text-salvia-oscuro">
          Micrófono activo
        </p>
      )}
      {error && (
        <p role="alert" className="order-last w-full px-1 text-sm text-destructive">
          {error}
        </p>
      )}
    </>
  );
}
