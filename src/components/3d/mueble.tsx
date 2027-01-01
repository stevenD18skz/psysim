'use client';

import { Suspense } from 'react';
import { MathUtils } from 'three';

import { LimiteErrorModelo, ModeloGLB } from '@/components/3d/modelo-glb';
import { MuebleModelado } from '@/components/3d/mueble-modelado';
import { MuebleProcedural } from '@/components/3d/muebles-procedurales';
import { Colisionable } from '@/components/3d/registro-colisiones';
import { piezaDeMueble, URL_MOBILIARIO } from '@/lib/escena/mobiliario';
import { type Mueble as MuebleConfig } from '@/schemas/escena.schema';

/**
 * Un mueble de la escena: el GLB que indique el JSON en `modelo` o, si no lo trae, la pieza del
 * mobiliario propio. Si el archivo falla se dibuja la versión procedural del mismo tipo. En todos
 * los casos registra su colisión.
 */
export function Mueble({ mueble }: { mueble: MuebleConfig }) {
  const procedural = (
    <Colisionable id={mueble.id} activo={mueble.colision}>
      <MuebleProcedural tipo={mueble.tipo} color={mueble.color} semilla={mueble.id} />
    </Colisionable>
  );

  const pieza = piezaDeMueble(mueble.tipo, mueble.id, mueble.variante);

  return (
    <group
      position={mueble.posicion}
      rotation-y={MathUtils.degToRad(mueble.rotacion)}
      scale={mueble.escala}
    >
      {mueble.modelo ? (
        <LimiteErrorModelo ruta={mueble.modelo} fallback={procedural}>
          <Suspense fallback={null}>
            <Colisionable id={mueble.id} activo={mueble.colision}>
              <ModeloGLB ruta={mueble.modelo} ajuste={mueble.ajuste} />
            </Colisionable>
          </Suspense>
        </LimiteErrorModelo>
      ) : pieza ? (
        <LimiteErrorModelo ruta={URL_MOBILIARIO} fallback={procedural}>
          <Suspense fallback={null}>
            <Colisionable id={mueble.id} activo={mueble.colision}>
              <MuebleModelado
                pieza={pieza}
                tipo={mueble.tipo}
                color={mueble.color}
                semilla={mueble.id}
              />
            </Colisionable>
          </Suspense>
        </LimiteErrorModelo>
      ) : (
        procedural
      )}
    </group>
  );
}
