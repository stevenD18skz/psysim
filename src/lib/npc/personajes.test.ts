// @vitest-environment node
import { readFileSync } from 'node:fs';

import { type Node, NodeIO } from '@gltf-transform/core';
import { AnimationMixer, PropertyBinding, SkinnedMesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { leerGlb } from '../../../test/leer-glb';

import { ACCIONES_NPC } from './acciones';
import { buscarModeloNpc, urlModeloNpc } from './catalogo';
import { RigNpc } from './rig';

const CASOS = [
  ['rosa', 'e-01'],
  ['tomas', 'e-02'],
  ['lucia', 'e-03'],
  ['julian', 'e-04'],
  ['marina', 'e-05'],
  ['leo', 'e-06'],
  ['hernan', 'e-07'],
  ['yolanda', 'e-08'],
  ['sara', 'e-09'],
  ['daniela', 'e-10'],
  ['paola', 'e-11'],
  ['ernesto', 'e-12'],
] as const;
const ruta = (id: string) => urlModeloNpc(buscarModeloNpc(id));
const jerarquia = async (id: string) => {
  const skin = (await new NodeIO().read(`public${ruta(id)}`)).getRoot().listSkins()[0]!;
  return skin.listJoints().map((n: Node) => ({
    nombre: n.getName(),
    hijos: n.listChildren().map(h => h.getName()),
  }));
};

it('cada caso oficial tiene un personaje distinto', () => {
  expect(new Set(CASOS.map(c => c[0])).size).toBe(12);
});

describe.each(CASOS)('personaje %s', (id, escena) => {
  it('comparte el esqueleto y las 13 animaciones con los demás', async () => {
    expect(await jerarquia(id)).toEqual(await jerarquia('rosa'));
    const glb = await leerGlb(ruta(id));
    expect(glb.animaciones.map(a => a.name)).toEqual([...ACCIONES_NPC]);
  });

  it('cada clip enlaza sus pistas y deforma vértices sin valores inválidos', async () => {
    const glb = await leerGlb(ruta(id));
    const rig = new RigNpc(glb, 'validacion');
    const mixer = new AnimationMixer(rig.copia);
    const meshes = rig.mallas.filter((m): m is SkinnedMesh => m instanceof SkinnedMesh);
    const punto = new Vector3();
    const muestra = () => {
      rig.raiz.updateMatrixWorld(true);
      return meshes.flatMap(mesh => {
        const pos = mesh.geometry.attributes.position!;
        // Incluye cada superficie de ropa, pelo, ojos y piel en la muestra.
        return Array.from({ length: Math.min(24, pos.count) }, (_, i) => {
          const index = Math.floor((i * (pos.count - 1)) / 23);
          mesh.getVertexPosition(index, punto);
          expect(punto.toArray().every(Number.isFinite)).toBe(true);
          expect(punto.length()).toBeLessThan(10);
          return punto.toArray();
        }).flat();
      });
    };
    try {
      for (const clip of glb.animaciones) {
        for (const track of clip.tracks) {
          const parsed = PropertyBinding.parseTrackName(track.name);
          expect(PropertyBinding.findNode(rig.copia, parsed.nodeName), track.name).toBeTruthy();
          expect(Array.from(track.values).every(Number.isFinite)).toBe(true);
        }
        mixer.stopAllAction();
        mixer.clipAction(clip).reset().play();
        mixer.setTime(clip.duration * 0.13);
        const a = muestra();
        mixer.setTime(clip.duration * 0.61);
        const b = muestra();
        expect(
          b.some((v, i) => Math.abs(v - a[i]!) > 0.00001),
          clip.name
        ).toBe(true);
      }
      for (const mesh of meshes) {
        const { position, normal, skinIndex, skinWeight } = mesh.geometry.attributes;
        expect(normal!.count).toBe(position!.count);
        expect(skinIndex!.count).toBe(position!.count);
        expect(skinWeight!.count).toBe(position!.count);
        for (let v = 0; v < position!.count; v++) {
          let sum = 0;
          for (let k = 0; k < 4; k++) {
            const weight = skinWeight!.getComponent(v, k);
            expect(weight).toBeGreaterThanOrEqual(0);
            sum += weight;
            expect(skinIndex!.getComponent(v, k)).toBeLessThan(mesh.skeleton.bones.length);
          }
          expect(sum).toBeCloseTo(1, 5);
        }
      }
    } finally {
      mixer.stopAllAction();
      mixer.uncacheRoot(rig.copia);
      rig.liberar();
    }
  });

  it('tiene geometría propia y está asignado al caso correspondiente', async () => {
    const geometria = async (modelo: string) => {
      const positions: number[] = [];
      (await leerGlb(ruta(modelo))).escena.traverse(n => {
        if (n instanceof SkinnedMesh) positions.push(...n.geometry.attributes.position!.array);
      });
      return positions;
    };
    const otro = id === 'rosa' ? 'lucia' : 'rosa';
    expect(await geometria(id)).not.toEqual(await geometria(otro));
    const json = JSON.parse(readFileSync(`public/scenes/${escena}.json`, 'utf8'));
    expect(json.npc.personaje).toBe(id);
  });
});
