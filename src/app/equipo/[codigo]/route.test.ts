import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';

import { COOKIE_EQUIPO_COMPARTIDO } from '@/lib/equipo-compartido/entrega';

import { GET } from './route';

function abrir(codigo: string) {
  const peticion = new NextRequest(new URL(`/equipo/${codigo}`, 'http://localhost:3000'));
  return GET(peticion, { params: Promise.resolve({ codigo }) });
}

describe('GET /equipo/[codigo] (modo presencial en una ventana privada)', () => {
  it('marca el navegador como compartido y sigue al código', async () => {
    const respuesta = await abrir('abc-defg-hij');

    expect(new URL(respuesta.headers.get('location')!).pathname).toBe('/unirse/abc-defg-hij');
    const marca = respuesta.cookies.get(COOKIE_EQUIPO_COMPARTIDO);
    expect(marca?.value).toBe('1');
    // La práctica la lee en el navegador para terminar cerrando la sesión.
    expect(marca?.httpOnly).toBe(false);
  });

  it('con algo que no es un código, va al acceso sin marcar nada', async () => {
    const respuesta = await abrir('..%2Fadmin');

    expect(new URL(respuesta.headers.get('location')!).pathname).toBe('/login');
    expect(respuesta.cookies.get(COOKIE_EQUIPO_COMPARTIDO)).toBeUndefined();
  });
});
