'use client';

import { use } from 'react';

import { VistaExterior } from '@/components/3d/vista-exterior';
import { partesDeMueble, URL_MOBILIARIO } from '@/lib/escena/mobiliario';
import { cargarGlb } from '@/lib/npc/cargar-glb';
import { type TipoMueble } from '@/schemas/escena.schema';

import { AgujasReloj } from './muebles-procedurales';

interface MuebleModeladoProps {
  pieza: string;
  tipo: TipoMueble;
  color?: string;
  semilla: string;
}

/** Mueble del mobiliario propio. Suspende mientras se descarga el GLB (uno solo para todos). */
export function MuebleModelado({ pieza, tipo, color, semilla }: MuebleModeladoProps) {
  const { escena } = use(cargarGlb(URL_MOBILIARIO));
  // El sol entra por encima del techo: lo que cuelga de él dejaría una sombra suelta en el suelo.
  const proyectaSombra = tipo !== 'lampara-colgante' && tipo !== 'alfombra';
  return (
    // La geometría es compartida y queda en caché: R3F no debe liberarla al desmontar.
    <group dispose={null}>
      {partesDeMueble(escena, pieza, tipo, color).map(({ geometria, brillo }, i) => (
        <mesh key={i} geometry={geometria} castShadow={proyectaSombra && !brillo} receiveShadow>
          {brillo ? (
            <meshStandardMaterial
              color={brillo.color}
              emissive={brillo.color}
              emissiveIntensity={brillo.intensidad}
              roughness={0.95}
              side={2}
            />
          ) : (
            <meshStandardMaterial vertexColors roughness={0.95} side={2} />
          )}
        </mesh>
      ))}
      {tipo === 'ventana' && (
        <group position-z={0.005}>
          <VistaExterior ancho={1.2} alto={1.1} semilla={semilla} />
        </group>
      )}
      {tipo === 'reloj' && <AgujasReloj />}
    </group>
  );
}
