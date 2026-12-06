import { z } from 'zod';

/** Los 6 números que muestra la aplicación de autenticación (se aceptan con espacios). */
export const codigoSegundoFactorSchema = z
  .string()
  .transform(valor => valor.replace(/\s+/g, ''))
  .pipe(z.string().regex(/^\d{6}$/, 'Escribe los 6 números que muestra tu aplicación.'));

export const verificarCodigoSchema = z.object({ codigo: codigoSegundoFactorSchema });

export const confirmarInscripcionSchema = z.object({
  factorId: z.uuid(),
  codigo: codigoSegundoFactorSchema,
});

export type VerificarCodigoInput = z.input<typeof verificarCodigoSchema>;
