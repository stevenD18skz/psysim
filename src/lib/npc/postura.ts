import {
  AnimationClip,
  Euler,
  type KeyframeTrack,
  MathUtils,
  Quaternion,
  QuaternionKeyframeTrack,
  Vector3,
} from 'three';

import { type AccionNpc } from './acciones';
import { type RigNpc } from './rig';

/**
 * Postura sentada de los personajes. Los clips del GLB están pensados de pie (y `sit` es sentado
 * en el suelo), así que para sentarlos en una silla la animación se separa en dos capas que no
 * comparten huesos:
 *
 * - tren inferior (caderas y piernas): un clip fijo de "sentado en silla" (`clipSentado`);
 * - tren superior (torso, cabeza y brazos): los clips de siempre sin sus pistas de piernas
 *   (`adaptarClipSentado`), que se mezclan entre sí sin mover las caderas.
 */

export type Postura = 'sentado' | 'de-pie';
export type Piernas = 'estiradas' | 'dobladas';

export const HUESOS_TREN_INFERIOR: ReadonlySet<string> = new Set([
  'hips',
  'thigh_L',
  'shin_L',
  'foot_L',
  'thigh_R',
  'shin_R',
  'foot_R',
]);

/**
 * Manos apoyadas en los muslos (rotación local de cada hueso). Sentado, reemplaza a los brazos
 * colgando de los clips que no hacen nada especial con ellos, y completa los brazos que un clip
 * no anima (p. ej. el izquierdo al saludar).
 */
const BRAZOS_EN_REGAZO: Readonly<Record<string, Euler>> = {
  // No son un espejo exacto: nadie apoya las dos manos igual.
  upperArm_L: new Euler(-0.2, 0, 0.02),
  foreArm_L: new Euler(-1.05, 0, -0.5),
  hand_L: new Euler(-0.28, 0, 0),
  upperArm_R: new Euler(-0.23, 0, -0.05),
  foreArm_R: new Euler(-1.08, 0, 0.42),
  hand_R: new Euler(-0.32, 0, 0),
};

/** Clips cuyos brazos solo cuelgan: sentado, sus manos quedan en el regazo. */
const CLIPS_CON_MANOS_EN_REGAZO: ReadonlySet<AccionNpc> = new Set(['idle', 'yes']);

/**
 * Cuánto se adelantan las pantorrillas respecto a la vertical (rad): en un sillón se sienta
 * relajado, con los pies algo adelante; en una silla, con las rodillas dobladas.
 */
const ADELANTO_PIERNAS: Readonly<Record<Piernas, number>> = { estiradas: 0.34, dobladas: 0.06 };
/** Separación de los muslos al sentarse (rad). */
const ABERTURA_MUSLOS = 0.1;

function huesoDePista(pista: KeyframeTrack): string {
  return pista.name.slice(0, pista.name.lastIndexOf('.'));
}

function pistaFija(hueso: string, rotacion: Euler, duracion: number): QuaternionKeyframeTrack {
  const q = new Quaternion().setFromEuler(rotacion).toArray();
  return new QuaternionKeyframeTrack(`${hueso}.quaternion`, [0, duracion], [...q, ...q]);
}

/**
 * Clip del tren inferior sentado en una silla cuyo asiento está a `alturaAsiento` metros del
 * suelo (en coordenadas del personaje). Parte del clip `sit` del GLB (sentado en el suelo):
 * conserva su leve balanceo y sube la cadera hasta el asiento. Las piernas se calculan con las
 * medidas de cada personaje para que los pies queden planos en el suelo.
 */
export function clipSentado(
  rig: RigNpc,
  alturaAsiento: number,
  piernas: Piernas = 'estiradas'
): AnimationClip {
  const sit = rig.clips.get('sit');
  const caderas = rig.hueso('hips');
  if (!sit || !caderas?.parent) {
    throw new Error('El personaje no trae el clip "sit" o el hueso "hips".');
  }

  // La posición de la cadera está en el espacio de su padre: convierte metros a sus unidades.
  rig.raiz.updateMatrixWorld(true);
  const escala = caderas.parent.getWorldScale(new Vector3()).y;
  const subida = alturaAsiento / escala;

  const pistas = sit.tracks
    .filter(p => HUESOS_TREN_INFERIOR.has(huesoDePista(p)))
    .map(original => {
      const pista = original.clone();
      if (pista.name === 'hips.position') {
        for (let i = 1; i < pista.values.length; i += 3) pista.values[i]! += subida;
      }
      return pista;
    })
    .filter(p => p.name.startsWith('hips.'));

  const altura = (nombre: string) => rig.hueso(nombre)?.getWorldPosition(new Vector3()).y ?? 0;
  const cadera = pistas.find(p => p.name === 'hips.position');
  const alturaCadera = (cadera?.values[1] ?? subida) * escala;
  const adelanto = ADELANTO_PIERNAS[piernas];
  for (const lado of ['L', 'R'] as const) {
    const muslo = altura(`thigh_${lado}`);
    const rodilla = altura(`shin_${lado}`);
    const tobillo = altura(`foot_${lado}`);
    const alturaMuslo = alturaCadera - (altura('hips') - muslo);
    const alturaRodilla = tobillo + (rodilla - tobillo) * Math.cos(adelanto);
    // Cuánto sube (+) o baja (-) el muslo para que la rodilla quede a la altura de la pantorrilla.
    const seno = MathUtils.clamp((alturaRodilla - alturaMuslo) / (muslo - rodilla), -0.6, 0.6);
    const pliegue = Math.PI / 2 + Math.asin(seno);
    const abertura = (lado === 'L' ? 1 : -1) * ABERTURA_MUSLOS;
    pistas.push(pistaFija(`thigh_${lado}`, new Euler(-pliegue, 0, abertura, 'ZXY'), sit.duration));
    pistas.push(pistaFija(`shin_${lado}`, new Euler(pliegue - adelanto, 0, 0), sit.duration));
    pistas.push(pistaFija(`foot_${lado}`, new Euler(adelanto, 0, 0), sit.duration));
  }

  return new AnimationClip('sentado', sit.duration, pistas);
}

/**
 * Versión sentada de un clip del tren superior: sin pistas de caderas ni piernas (las pone
 * `clipSentado`) y con las manos en el regazo donde el clip original solo dejaba colgar los
 * brazos.
 */
export function adaptarClipSentado(clip: AnimationClip, id: AccionNpc): AnimationClip {
  const manosEnRegazo = CLIPS_CON_MANOS_EN_REGAZO.has(id);
  const pistas = clip.tracks.filter(pista => {
    const hueso = huesoDePista(pista);
    if (HUESOS_TREN_INFERIOR.has(hueso)) return false;
    // Al pensar, la derecha va al mentón; la otra mano descansa en el regazo.
    if (id === 'think' && hueso.endsWith('_L')) return !(hueso in BRAZOS_EN_REGAZO);
    return !(manosEnRegazo && hueso in BRAZOS_EN_REGAZO);
  });

  const animados = new Set(pistas.map(huesoDePista));
  for (const [hueso, rotacion] of Object.entries(BRAZOS_EN_REGAZO)) {
    if (!animados.has(hueso)) pistas.push(pistaFija(hueso, rotacion, clip.duration));
  }

  return new AnimationClip(clip.name, clip.duration, pistas);
}
