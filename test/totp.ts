import { createHmac } from 'node:crypto';

/*
 * Códigos de una aplicación de autenticación (TOTP, RFC 6238: HMAC-SHA1, 6 cifras, 30 segundos),
 * para las cuentas de prueba del equipo docente: el seed configura su segundo factor y Playwright
 * escribe el código en /verificacion. Solo para pruebas; la aplicación no genera códigos.
 */

const ALFABETO_BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/** La clave que muestra Supabase (base32, como la que se escribe a mano en la aplicación). */
function decodificarBase32(clave: string): Buffer {
  const limpia = clave.replace(/[\s=-]/g, '').toUpperCase();
  let bits = '';
  for (const caracter of limpia) {
    const valor = ALFABETO_BASE32.indexOf(caracter);
    if (valor < 0) throw new Error('La clave del segundo factor no es base32.');
    bits += valor.toString(2).padStart(5, '0');
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8)
    bytes.push(Number.parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

/** El código de 6 cifras de `clave` en el instante `ahora` (milisegundos). */
export function codigoTotp(clave: string, ahora: number = Date.now()): string {
  const contador = Buffer.alloc(8);
  contador.writeBigUInt64BE(BigInt(Math.floor(ahora / 1000 / 30)));
  const resumen = createHmac('sha1', decodificarBase32(clave)).update(contador).digest();
  const desplazamiento = resumen[resumen.length - 1]! & 0x0f;
  const valor = (resumen.readUInt32BE(desplazamiento) & 0x7fffffff) % 1_000_000;
  return valor.toString().padStart(6, '0');
}

/**
 * Un código que no vence en los próximos segundos: si al de ahora le quedan menos de `margen`, se
 * espera al siguiente. Así Playwright no envía un código que caduca en el camino.
 */
export async function codigoTotpVigente(clave: string, margen = 5): Promise<string> {
  const restante = 30 - (Math.floor(Date.now() / 1000) % 30);
  if (restante < margen) await new Promise(listo => setTimeout(listo, restante * 1000 + 200));
  return codigoTotp(clave);
}
