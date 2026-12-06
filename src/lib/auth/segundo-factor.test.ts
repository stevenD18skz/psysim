import { beforeEach, describe, expect, it, vi } from 'vitest';

import { obtenerSesionUsuario, type SesionUsuario } from '@/lib/auth/dal';
import { createClient } from '@/lib/supabase/server';

import { crearSupabaseFalso, type SupabaseFalso } from '../../../test/supabase-falso';

import { confirmarInscripcion, iniciarInscripcion, verificarCodigo } from './segundo-factor';

vi.mock('@/lib/auth/dal', () => ({ obtenerSesionUsuario: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }));
vi.mock('@/lib/log', () => ({ log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock('next/navigation', () => ({
  redirect: vi.fn((ruta: string) => {
    throw new Error(`NEXT_REDIRECT:${ruta}`);
  }),
}));

const FACTOR = 'f4c70000-0000-4000-8000-000000000001';
const PERFIL = {
  id: 'd0c3e7e4-0000-4000-8000-000000000001',
  nombre: 'Ana Gómez',
  correo: 'ana@correounivalle.edu.co',
  codigoInstitucional: 'DOC-1',
  rol: 'docente' as const,
  contrasenaTemporal: false,
};

let db: SupabaseFalso;

function conSesion(sesion: SesionUsuario) {
  vi.mocked(obtenerSesionUsuario).mockResolvedValue(sesion);
}

const PENDIENTE: SesionUsuario = {
  estado: 'autorizado',
  perfil: PERFIL,
  verificacionPendiente: true,
};

beforeEach(() => {
  vi.clearAllMocks();
  db = crearSupabaseFalso();
  vi.mocked(createClient).mockResolvedValue(db.cliente as never);
  conSesion(PENDIENTE);
});

describe('quién puede usar estas acciones', () => {
  it.each<[string, SesionUsuario]>([
    ['sin sesión', { estado: 'sin-sesion' }],
    ['con la sesión vencida', { estado: 'vencida' }],
    ['sin permiso', { estado: 'sin-permiso' }],
    [
      'un estudiante',
      {
        estado: 'autorizado',
        perfil: { ...PERFIL, rol: 'estudiante' },
        verificacionPendiente: false,
      },
    ],
    // Ya verificado: no hay nada que hacer aquí (y no debe poder crear otro factor a medias).
    ['un docente que ya verificó', { ...PENDIENTE, verificacionPendiente: false }],
  ])('%s no puede', async (_, sesion) => {
    conSesion(sesion);
    expect(await iniciarInscripcion()).toMatchObject({ ok: false });
    expect(await confirmarInscripcion({ factorId: FACTOR, codigo: '123456' })).toMatchObject({
      ok: false,
    });
    expect(await verificarCodigo({ codigo: '123456' })).toMatchObject({ ok: false });
    expect(db.auth.mfa.enroll).not.toHaveBeenCalled();
    expect(db.auth.mfa.challengeAndVerify).not.toHaveBeenCalled();
  });
});

describe('iniciarInscripcion', () => {
  it('crea el factor y devuelve el QR y la clave', async () => {
    expect(await iniciarInscripcion()).toEqual({
      ok: true,
      datos: { factorId: FACTOR, qr: 'data:image/svg+xml;utf-8,<svg/>', secreto: 'ABCDEFGH' },
    });
    expect(db.auth.mfa.enroll).toHaveBeenCalledWith(
      expect.objectContaining({ factorType: 'totp', issuer: 'PsySim' })
    );
  });

  it('borra antes el factor que quedó a medias en un intento anterior', async () => {
    db.auth.mfa.listFactors.mockResolvedValueOnce({
      data: { all: [{ id: 'viejo', factor_type: 'totp', status: 'unverified' }], totp: [] },
      error: null,
    });
    await iniciarInscripcion();
    expect(db.auth.mfa.unenroll).toHaveBeenCalledWith({ factorId: 'viejo' });
  });

  it('si ya tiene uno verificado, no crea otro', async () => {
    db.auth.mfa.listFactors.mockResolvedValueOnce({
      data: { all: [], totp: [{ id: FACTOR, status: 'verified' }] },
      error: null,
    });
    expect(await iniciarInscripcion()).toMatchObject({ ok: false });
    expect(db.auth.mfa.enroll).not.toHaveBeenCalled();
  });

  it('si Supabase falla, lo dice sin detalles', async () => {
    db.auth.mfa.enroll.mockResolvedValueOnce({ data: null, error: { code: 'unexpected' } });
    expect(await iniciarInscripcion()).toEqual({
      ok: false,
      error: 'No pudimos preparar tu aplicación. Inténtalo de nuevo.',
    });
  });
});

describe('confirmarInscripcion', () => {
  it('con el primer código correcto entra a la ruta pedida', async () => {
    await expect(
      confirmarInscripcion({ factorId: FACTOR, codigo: '123 456' }, '/estudiantes')
    ).rejects.toThrow('NEXT_REDIRECT:/estudiantes');
    expect(db.auth.mfa.challengeAndVerify).toHaveBeenCalledWith({
      factorId: FACTOR,
      code: '123456',
    });
  });

  it('valida la entrada antes de llamar a Supabase', async () => {
    expect(await confirmarInscripcion({ factorId: 'x', codigo: '123456' })).toMatchObject({
      ok: false,
    });
    expect(await confirmarInscripcion({ factorId: FACTOR, codigo: '12' })).toEqual({
      ok: false,
      error: 'Escribe los 6 números que muestra tu aplicación.',
    });
    expect(db.auth.mfa.challengeAndVerify).not.toHaveBeenCalled();
  });

  it('con un código equivocado, pide el de ahora', async () => {
    db.auth.mfa.challengeAndVerify.mockResolvedValueOnce({
      data: null,
      error: { code: 'mfa_verification_failed', status: 422 },
    });
    expect(await confirmarInscripcion({ factorId: FACTOR, codigo: '123456' })).toEqual({
      ok: false,
      error: expect.stringContaining('El código no es correcto'),
    });
  });
});

describe('verificarCodigo', () => {
  beforeEach(() => {
    db.auth.mfa.listFactors.mockResolvedValue({
      data: { all: [], totp: [{ id: FACTOR, status: 'verified' }] },
      error: null,
    });
  });

  it('con el código correcto entra (y no acepta un destino externo)', async () => {
    await expect(verificarCodigo({ codigo: '654321' }, '//sitio-malicioso.com')).rejects.toThrow(
      'NEXT_REDIRECT:/inicio'
    );
    expect(db.auth.mfa.challengeAndVerify).toHaveBeenCalledWith({
      factorId: FACTOR,
      code: '654321',
    });
  });

  it('demasiados intentos: pide esperar', async () => {
    db.auth.mfa.challengeAndVerify.mockResolvedValueOnce({
      data: null,
      error: { code: 'over_request_rate_limit', status: 429 },
    });
    expect(await verificarCodigo({ codigo: '654321' })).toEqual({
      ok: false,
      error: expect.stringContaining('Demasiados intentos'),
    });
  });

  it('sin una aplicación configurada, no verifica nada', async () => {
    db.auth.mfa.listFactors.mockResolvedValueOnce({ data: { all: [], totp: [] }, error: null });
    expect(await verificarCodigo({ codigo: '654321' })).toMatchObject({ ok: false });
    expect(db.auth.mfa.challengeAndVerify).not.toHaveBeenCalled();
  });
});
