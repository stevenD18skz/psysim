import { z } from 'zod';

import { LONGITUD_MAXIMA_CONTRASENA } from '@/schemas/auth.schema';

/**
 * Modo presencial: el código que el docente entrega y su contraseña de PsySim. Durante la entrega
 * su cuenta no entra con Google y vuelve con esa contraseña: pedirla aquí demuestra que la conoce,
 * antes de que el equipo quede en manos del estudiante.
 */
export const entregarEquipoSchema = z.object({
  id: z.uuid(),
  contrasena: z
    .string({ error: 'Escribe tu contraseña de PsySim.' })
    .min(1, 'Escribe tu contraseña de PsySim.')
    .max(LONGITUD_MAXIMA_CONTRASENA, 'Esa contraseña es demasiado larga.'),
});

export type EntregarEquipoInput = z.input<typeof entregarEquipoSchema>;
