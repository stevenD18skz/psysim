import { describe, expect, it } from 'vitest';

import { DURACION_ENTREGA_S } from '@/lib/equipo-compartido/entrega';

import { type EntradaDeAcceso } from './metodo-acceso';
import {
  DURACION_MAXIMA_SESION_S,
  rechazoDeLaSesion,
  requiereSegundoFactor,
} from './politica-acceso';

const AHORA = Date.parse('2026-11-18T15:00:00Z');
const HACE_UNA_HORA = Math.floor(AHORA / 1000) - 3600;
const entrada = (metodo: string, momento: number | null = HACE_UNA_HORA): EntradaDeAcceso => ({
  metodo,
  momento,
});

const ESTUDIANTE = { rol: 'estudiante', correo: 'ana@correounivalle.edu.co' } as const;
const ESTUDIANTE_PRUEBA = { rol: 'estudiante', correo: 'estudiante1@psysim.test' } as const;
const DOCENTE = { rol: 'docente', correo: 'luis@gmail.com' } as const;

function rechazo(
  cuenta: { rol: 'estudiante' | 'docente' | 'superadmin'; correo: string },
  entradas: EntradaDeAcceso[],
  entregaHasta: string | null = null
) {
  return rechazoDeLaSesion({ ...cuenta, entradas, entregaHasta, ahora: AHORA });
}

describe('rechazoDeLaSesion', () => {
  it('el estudiante entra con Google', () => {
    expect(rechazo(ESTUDIANTE, [entrada('oauth')])).toBeNull();
  });

  it('el estudiante real no entra con contraseña; el de prueba sí', () => {
    expect(rechazo(ESTUDIANTE, [entrada('password')])).toBe('metodo');
    expect(rechazo(ESTUDIANTE_PRUEBA, [entrada('password')])).toBeNull();
  });

  it('el docente entra con contraseña o con Google, con o sin el segundo factor', () => {
    expect(rechazo(DOCENTE, [entrada('password')])).toBeNull();
    expect(rechazo(DOCENTE, [entrada('oauth')])).toBeNull();
    expect(rechazo(DOCENTE, [entrada('totp'), entrada('password')])).toBeNull();
    expect(
      rechazo({ ...DOCENTE, rol: 'superadmin' }, [entrada('mfa/totp'), entrada('oauth')])
    ).toBeNull();
  });

  it.each(['otp', 'magiclink', 'recovery', 'sso/saml', 'anonymous', 'mfa/recovery_code'])(
    'un método que PsySim no ofrece (%s) no abre la sesión, aunque venga con otro válido',
    metodo => {
      expect(rechazo(DOCENTE, [entrada(metodo)])).toBe('metodo');
      expect(rechazo(DOCENTE, [entrada('password'), entrada(metodo)])).toBe('metodo');
      expect(rechazo(ESTUDIANTE, [entrada('oauth'), entrada(metodo)])).toBe('metodo');
    }
  );

  it('sin métodos (token ilegible o sin amr) no hay sesión válida', () => {
    expect(rechazo(DOCENTE, [])).toBe('metodo');
    // Solo el segundo factor no abre una sesión.
    expect(rechazo(DOCENTE, [entrada('totp')])).toBe('metodo');
  });

  it('el estudiante necesita el correo institucional', () => {
    expect(rechazo({ ...ESTUDIANTE, correo: 'ana@gmail.com' }, [entrada('oauth')])).toBe('dominio');
    expect(
      rechazo({ ...ESTUDIANTE, correo: 'Ana@CorreoUnivalle.edu.co' }, [entrada('oauth')])
    ).toBeNull();
  });

  it('la sesión vence a las 12 horas de abrirse', () => {
    const limite = Math.floor(AHORA / 1000) - DURACION_MAXIMA_SESION_S;
    expect(rechazo(DOCENTE, [entrada('password', limite)])).toBeNull();
    expect(rechazo(DOCENTE, [entrada('password', limite - 1)])).toBe('vencida');
    // Cuenta el inicio de sesión más reciente.
    expect(
      rechazo(DOCENTE, [entrada('password', limite - 999), entrada('oauth', HACE_UNA_HORA)])
    ).toBeNull();
  });

  it('sin la hora del acceso, pide volver a entrar', () => {
    expect(rechazo(ESTUDIANTE, [entrada('oauth', null)])).toBe('vencida');
  });

  it('tras entregar su equipo, el docente no entra con una sesión de Google nueva', () => {
    const entregadoEn = Math.floor(AHORA / 1000) - 1800;
    const hasta = new Date((entregadoEn + DURACION_ENTREGA_S) * 1000).toISOString();
    expect(rechazo(DOCENTE, [entrada('oauth', entregadoEn + 60)], hasta)).toBe('entrega');
    // La contraseña es con lo que recupera el equipo.
    expect(rechazo(DOCENTE, [entrada('password', entregadoEn + 60)], hasta)).toBeNull();
    // La sesión de Google anterior a la entrega (su teléfono) sigue sirviendo.
    expect(rechazo(DOCENTE, [entrada('oauth', entregadoEn - 60)], hasta)).toBeNull();
    // Al estudiante no le aplica.
    expect(rechazo(ESTUDIANTE, [entrada('oauth', entregadoEn + 60)], hasta)).toBeNull();
  });
});

describe('requiereSegundoFactor', () => {
  it('el docente y el Administrador necesitan el código de su aplicación', () => {
    expect(requiereSegundoFactor('docente', 'aal1')).toBe(true);
    expect(requiereSegundoFactor('superadmin', null)).toBe(true);
    expect(requiereSegundoFactor('docente', 'aal2')).toBe(false);
  });

  it('el estudiante no', () => {
    expect(requiereSegundoFactor('estudiante', 'aal1')).toBe(false);
  });
});
