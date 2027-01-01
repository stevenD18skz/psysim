/**
 * Convierte los pacientes modelados con Blender (`scripts/blender/personajes.py`) en los GLB de
 * `public/models/personajes/`: conserva los nombres de huesos y las 13 animaciones de cada
 * personaje, y cambia la malla y las medidas del esqueleto.
 *
 *   node scripts/construir-personajes.mjs <personajes.json>
 */
import { readFileSync, statSync } from 'node:fs';

import { Accessor, NodeIO } from '@gltf-transform/core';
import { prune } from '@gltf-transform/functions';
import { Color, Matrix4, Quaternion, Vector3 } from 'three';

const CARPETA = 'public/models/personajes';
/** Materiales que el código busca por su nombre (`rostro.ts`); el resto va en uno con colores por vértice. */
const PROPIOS = new Set(['skin', 'hair', 'ink', 'lip', 'brow', 'blush']);
/** Altura de la cadera sentado en el suelo (m): el radio de la pelvis. */
const PELVIS = 0.105;

const io = new NodeIO();

/** Reparte los pesos en 255 partes exactas: así siempre suman 1. */
function cuantizarPesos(pesos) {
  const partes = pesos.map(p => Math.floor(p * 255));
  partes[0] += 255 - partes.reduce((a, b) => a + b, 0);
  return partes;
}

for (const datos of JSON.parse(readFileSync(process.argv[2], 'utf8'))) {
  const ruta = `${CARPETA}/npc_${datos.id}.glb`;
  const doc = await io.read(ruta);
  const raiz = doc.getRoot();
  const escena = raiz.listScenes()[0];
  const grupo = escena.listChildren()[0];
  const nodoMalla = raiz.listNodes().find(n => n.getMesh());
  const piel = raiz.listSkins()[0];
  const articulaciones = datos.articulaciones;

  // El hueso del pelo solo lo tenía un personaje y ningún clip lo mueve.
  for (const h of piel.listJoints().filter(j => !articulaciones[j.getName()])) {
    piel.removeJoint(h);
    h.dispose();
  }
  const huesos = piel.listJoints();
  const indice = new Map(huesos.map((h, i) => [h.getName(), i]));
  const caderaVieja = huesos[indice.get('hips')].getTranslation();
  grupo.setScale([1, 1, 1]);

  // Posiciones nuevas con las mismas rotaciones de reposo: los clips siguen sirviendo.
  const mundo = new Map();
  const colocar = (hueso, padre) => {
    const giro = new Quaternion().fromArray(hueso.getRotation());
    const destino = new Vector3().fromArray(articulaciones[hueso.getName()]);
    const local = destino.clone().applyMatrix4(padre.clone().invert());
    hueso.setTranslation(local.toArray());
    const m = padre.clone().multiply(new Matrix4().compose(local, giro, new Vector3(1, 1, 1)));
    mundo.set(hueso.getName(), m);
    for (const hijo of hueso.listChildren()) if (indice.has(hijo.getName())) colocar(hijo, m);
  };
  colocar(huesos[indice.get('root')], new Matrix4());
  const buffer = raiz.listBuffers()[0];
  piel.setInverseBindMatrices(
    doc
      .createAccessor()
      .setType(Accessor.Type.MAT4)
      .setArray(
        new Float32Array(huesos.flatMap(h => mundo.get(h.getName()).clone().invert().toArray()))
      )
      .setBuffer(buffer)
  );

  // La altura de la cadera es lo único de los clips que depende de la estatura.
  const caderaNueva = huesos[indice.get('hips')].getTranslation();
  const razon = caderaNueva[1] / caderaVieja[1];
  for (const clip of raiz.listAnimations()) {
    for (const canal of clip.listChannels()) {
      if (canal.getTargetPath() !== 'translation' || canal.getTargetNode().getName() !== 'hips')
        continue;
      const salida = canal.getSampler().getOutput().clone();
      const v = salida.getArray().slice();
      const enElSuelo = clip.getName() === 'sit' || clip.getName() === 'sleep';
      const suelo = v[1];
      for (let i = 0; i < v.length; i += 3) {
        v[i] *= razon;
        v[i + 1] = enElSuelo
          ? PELVIS * (caderaNueva[1] / 0.905) + (v[i + 1] - suelo)
          : v[i + 1] * razon;
        v[i + 2] *= razon;
      }
      canal.getSampler().setOutput(salida.setArray(v));
    }
  }

  // Malla: un grupo por material propio y otro con toda la ropa (colores por vértice).
  const malla = doc.createMesh(`npc_${datos.id}_cuerpo`);
  const grupos = new Map();
  for (const m of datos.mallas) {
    const clave = PROPIOS.has(m.nombre) ? m.nombre : 'ropa';
    if (!grupos.has(clave)) grupos.set(clave, []);
    grupos.get(clave).push(m);
  }
  for (const [clave, partes] of grupos) {
    const vistos = new Map();
    const p = [],
      n = [],
      j = [],
      w = [],
      c = [],
      indices = [];
    for (const parte of partes) {
      const color = new Color(parte.color);
      const rgb = [color.r, color.g, color.b].map(x => Math.round(x * 65535));
      for (let i = 0; i < parte.w.length; i++) {
        const pos = parte.p.slice(i * 3, i * 3 + 3);
        const nor = parte.n.slice(i * 3, i * 3 + 3);
        const k = `${pos}|${nor}|${parte.color}`;
        let v = vistos.get(k);
        if (v === undefined) {
          v = vistos.size;
          vistos.set(k, v);
          const pesos = [...parte.w[i]];
          while (pesos.length < 4) pesos.push([pesos[0][0], 0]);
          const largo = Math.hypot(...nor);
          p.push(...pos);
          n.push(...nor.map(x => x / largo));
          j.push(...pesos.map(([h, peso]) => (peso ? indice.get(h) : 0)));
          w.push(...cuantizarPesos(pesos.map(q => q[1])));
          c.push(...rgb);
        }
        indices.push(v);
      }
    }
    const atributo = (tipo, datosAtributo, normalizado = false) =>
      doc
        .createAccessor()
        .setType(tipo)
        .setArray(datosAtributo)
        .setNormalized(normalizado)
        .setBuffer(buffer);
    const material = doc
      .createMaterial(`${datos.id}_${clave}`)
      .setRoughnessFactor(0.95)
      .setMetallicFactor(0);
    const primitiva = doc
      .createPrimitive()
      .setIndices(atributo('SCALAR', new Uint16Array(indices)))
      .setAttribute('POSITION', atributo('VEC3', new Float32Array(p)))
      .setAttribute('NORMAL', atributo('VEC3', new Float32Array(n)))
      .setAttribute('JOINTS_0', atributo('VEC4', new Uint8Array(j)))
      .setAttribute('WEIGHTS_0', atributo('VEC4', new Uint8Array(w), true))
      .setMaterial(material);
    if (clave === 'ropa')
      primitiva.setAttribute('COLOR_0', atributo('VEC3', new Uint16Array(c), true));
    else {
      const color = new Color(partes[0].color);
      material.setBaseColorFactor([color.r, color.g, color.b, 1]);
    }
    malla.addPrimitive(primitiva);
  }
  const vieja = nodoMalla.getMesh();
  nodoMalla.setMesh(malla).setSkin(piel);
  for (const prim of vieja.listPrimitives()) prim.dispose();
  vieja.dispose();
  raiz.getAsset().generator = 'PsySim: scripts/blender/personajes.py';
  // `keepLeaves`: los ojos y las manos son huesos sin hijos.
  await doc.transform(prune({ keepLeaves: true }));
  await io.write(ruta, doc);
  console.log(
    `${datos.id}: ${datos.triangulos} triángulos, ${Math.round(statSync(ruta).size / 1024)} KB`
  );
}
