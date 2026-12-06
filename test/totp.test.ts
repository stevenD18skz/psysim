import { describe, expect, it } from 'vitest';

import { codigoTotp } from './totp';

// Vectores del RFC 6238 (apéndice B) con SHA-1: la clave es «12345678901234567890» en ASCII. El
// RFC da 8 cifras; la aplicación de autenticación muestra las 6 últimas.
const CLAVE = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';

describe('codigoTotp', () => {
  it.each([
    [59, '287082'],
    [1111111109, '081804'],
    [1234567890, '005924'],
    [2000000000, '279037'],
  ])('en el segundo %i da %s', (segundo, codigo) => {
    expect(codigoTotp(CLAVE, segundo * 1000)).toBe(codigo);
  });

  it('acepta la clave con espacios y en minúsculas, como se copia a mano', () => {
    expect(codigoTotp('gezd gnbv gy3t qojq gezd gnbv gy3t qojq', 59_000)).toBe('287082');
  });

  it('rechaza una clave que no es base32', () => {
    expect(() => codigoTotp('no es base32!', 0)).toThrow('base32');
  });
});
