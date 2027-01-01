import {
  type Bone,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  type Material,
  MathUtils,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  SkinnedMesh,
  Vector3,
} from 'three';

import { type Silaba } from '@/lib/audio/voz';

import { type Expresion, EXPRESION_NEUTRA } from './comportamiento';
import { listaMateriales, type RigNpc } from './rig';

/*
 * Rostro animado del paciente. El GLB trae una cara fija (ojos, cejas y boca en reposo). Para que
 * exprese emociones —lo primero que lee un terapeuta— se oculta y se dibuja encima otra con las
 * mismas piezas facetadas, cuya forma se recalcula en cada fotograma:
 *
 * - cejas: cuñas que suben, bajan, se inclinan y se juntan;
 * - ojos: óvalos de tinta que recorta el párpado, con su pliegue, brillo y, si llora, lágrimas;
 * - boca: una banda de labio de grosor parejo que se curva, se abre y se redondea con las vocales
 *   de la voz inventada;
 * - rubor de las mejillas.
 *
 * Todo se apoya en los triángulos de la piel, en el espacio de la pose de reposo, y cuelga del
 * hueso de la cabeza: así sigue cualquier clip y encaja en la cara de cada personaje.
 */

/** Forma de la boca para cada vocal: apertura (0–1), ancho y redondez (labios en "o"). */
const VOCALES: readonly { formante: number; apertura: number; ancho: number; redondez: number }[] =
  [
    { formante: 900, apertura: 1, ancho: 1.05, redondez: 0 }, // a
    { formante: 1700, apertura: 0.55, ancho: 1.12, redondez: 0 }, // e
    { formante: 2400, apertura: 0.32, ancho: 1.18, redondez: 0 }, // i
    { formante: 650, apertura: 0.75, ancho: 0.78, redondez: 1 }, // o
    { formante: 450, apertura: 0.4, ancho: 0.62, redondez: 1 }, // u
  ];

/** Forma de la boca en un instante del habla. */
export interface FormaHabla {
  apertura: number;
  ancho: number;
  redondez: number;
}

export const BOCA_CERRADA: Readonly<FormaHabla> = { apertura: 0, ancho: 1, redondez: 0 };

/**
 * Forma de la boca `t` segundos después de empezar una frase planificada con `planVoz`: cada
 * sílaba abre la boca con la forma de su vocal y la cierra al terminar.
 */
export function formaHabla(silabas: readonly Silaba[], t: number): FormaHabla {
  const silaba = silabas.find(s => t >= s.inicio && t < s.inicio + s.duracion);
  if (!silaba) return BOCA_CERRADA;
  const vocal = VOCALES.reduce((mejor, v) =>
    Math.abs(v.formante - silaba.formante) < Math.abs(mejor.formante - silaba.formante) ? v : mejor
  );
  const envolvente = Math.sin((Math.PI * (t - silaba.inicio)) / silaba.duracion) ** 0.6;
  const k = envolvente * silaba.volumen;
  return {
    apertura: vocal.apertura * k,
    ancho: 1 + (vocal.ancho - 1) * k,
    redondez: vocal.redondez * k,
  };
}

/** Separación de las piezas respecto de la piel, en medidas de diseño. */
const RELIEVE = {
  ojo: 0.0012,
  pliegue: 0.0024,
  brillo: 0.0019,
  ceja: 0.0028,
  labio: 0.0014,
  boca: 0.003,
};
/**
 * Medidas de diseño de la cara (las del modelo de Blender, `scripts/blender/personajes.py`): X
 * desde el centro e Y desde la altura de los ojos. Cada personaje las escala con la distancia
 * entre sus ojos.
 */
const OJO = { x: 0.032, ancho: 0.0078, alto: 0.0086 };
const LADOS_OJO = 14;
/** Contorno de la ceja, del extremo interno al externo: una cuña, no una barra redondeada. */
const CEJA: readonly (readonly [number, number])[] = [
  [0.0175, 0.045],
  [0.018, 0.0386],
  [0.034, 0.039],
  [0.048, 0.0344],
  [0.0485, 0.038],
  [0.0345, 0.0455],
];
const CENTRO_CEJA = 0.04;
/** Columnas de la boca (-1 a 1): comisuras romas, sin terminar en punta. */
const COLUMNAS_BOCA = [-1, -0.68, -0.34, 0, 0.34, 0.68, 1];
const PERFIL_ABERTURA = [0.5, 0.86, 1, 1, 1, 0.86, 0.5];
const LABIO_SUPERIOR = [0.0016, 0.0026, 0.003, 0.0031, 0.003, 0.0026, 0.0016];
const LABIO_INFERIOR = [0.0018, 0.0034, 0.0041, 0.0043, 0.0041, 0.0034, 0.0018];
const MEDIO_ANCHO_BOCA = 0.015;
const ALTURA_BOCA = -0.0686;
/** Una lágrima baja por la mejilla y, tras una pausa, cae otra (s). */
const LAGRIMA = { caida: 4.5, ciclo: 9 };

/** Triángulo de la piel visto de frente, para apoyar las piezas justo encima. */
interface Faceta {
  a: Vector3;
  b: Vector3;
  c: Vector3;
  area: number;
}

/**
 * Pieza de la cara cuya forma cambia en cada fotograma: vértices y colores en memoria fija (no
 * crea objetos), con sombreado plano como el resto del modelo.
 */
class Pieza {
  readonly malla: Mesh;
  private readonly posiciones: BufferAttribute;
  private readonly colores: BufferAttribute;
  private n = 0;

  constructor(maximo: number, material: Material) {
    const geometria = new BufferGeometry();
    this.posiciones = new BufferAttribute(new Float32Array(maximo * 9), 3);
    this.colores = new BufferAttribute(new Float32Array(maximo * 9), 3);
    geometria.setAttribute('position', this.posiciones);
    geometria.setAttribute('color', this.colores);
    this.malla = new Mesh(geometria, material);
    this.malla.frustumCulled = false;
  }

  empezar() {
    this.n = 0;
  }

  private vertice(p: Vector3, color: Color) {
    this.posiciones.setXYZ(this.n, p.x, p.y, p.z);
    this.colores.setXYZ(this.n, color.r, color.g, color.b);
    this.n++;
  }

  triangulo(a: Vector3, b: Vector3, c: Vector3, color: Color) {
    this.vertice(a, color);
    this.vertice(b, color);
    this.vertice(c, color);
  }

  cuadro(a: Vector3, b: Vector3, c: Vector3, d: Vector3, color: Color) {
    this.triangulo(a, b, c, color);
    this.triangulo(a, c, d, color);
  }

  terminar() {
    // Lo que sobra se pliega en el primer vértice: no se dibuja ni agranda la caja de la pieza.
    const { array } = this.posiciones;
    for (let i = this.n; i < this.posiciones.count; i++) {
      this.posiciones.setXYZ(i, array[0]!, array[1]!, array[2]!);
    }
    this.posiciones.needsUpdate = true;
    this.colores.needsUpdate = true;
  }
}

/**
 * Rostro expresivo montado sobre un `RigNpc`. `aplicar` se llama en cada fotograma, después del
 * mixer y de la capa procedural del cuerpo.
 */
export class RostroNpc {
  private readonly grupo = new Group();
  private readonly cabeza: Bone;
  private readonly mallaTinta: SkinnedMesh;
  /** Ojos, cejas y boca fijos del GLB: se ocultan mientras está montada la cara animada. */
  private readonly originales: Mesh[];
  private readonly facetas: Faceta[] = [];
  private readonly cejas: Pieza[] = [];
  private readonly ojos: { pieza: Pieza; hueso: Bone; reposo: Vector3 }[] = [];
  private readonly boca: Pieza;
  private readonly rubor: { material: MeshStandardMaterial; base: Color } | null;
  /** Tamaño de la cara respecto a las medidas de diseño, y altura de los ojos (pose de reposo). */
  private readonly escala: number;
  private readonly alturaOjos: number;
  private readonly profundidadOjos: number;

  private readonly colores: Record<
    'piel' | 'pliegue' | 'tinta' | 'labio' | 'ceja' | 'blanco' | 'lagrima',
    Color
  >;
  private readonly desechables: { dispose(): void }[] = [];
  private readonly color = new Color();
  /** Puntos de trabajo, para no crear objetos en cada fotograma. */
  private readonly puntos = Array.from({ length: 64 }, () => new Vector3());

  constructor(rig: RigNpc) {
    // GLTFLoader crea una malla por material.
    const mallaDe = (sufijo: string) =>
      rig.mallas.find(m => listaMateriales(m).some(mat => mat.name.endsWith(`_${sufijo}`)));
    const colorDe = (sufijo: string, alterno: string) => {
      const malla = mallaDe(sufijo);
      const material = malla && listaMateriales(malla)[0];
      return material instanceof MeshStandardMaterial ? material.color.clone() : new Color(alterno);
    };
    const tinta = mallaDe('ink');
    const piel = mallaDe('skin');
    const cabeza = rig.hueso('head');
    const ojoL = rig.hueso('eye_L');
    const ojoR = rig.hueso('eye_R');
    if (!(tinta instanceof SkinnedMesh) || !piel || !cabeza || !ojoL || !ojoR) {
      throw new Error('El personaje no tiene la cara esperada (piel, ojos de tinta y cabeza).');
    }
    this.mallaTinta = tinta;
    this.cabeza = cabeza;
    this.originales = [tinta, mallaDe('lip'), mallaDe('brow')].filter(m => m !== undefined);

    const colorPiel = colorDe('skin', '#d79c78');
    this.colores = {
      piel: colorPiel,
      pliegue: colorPiel.clone().multiplyScalar(0.86),
      tinta: colorDe('ink', '#2a1d1a'),
      labio: colorDe('lip', '#bb735b'),
      ceja: colorDe('brow', '#4a2c22'),
      blanco: new Color('#f3e9df'),
      lagrima: new Color('#d6e8f0'),
    };

    const centroL = this.posicionDeReposo(ojoL);
    const centroR = this.posicionDeReposo(ojoR);
    this.escala = (centroL.x - centroR.x) / (2 * OJO.x);
    this.alturaOjos = (centroL.y + centroR.y) / 2;
    this.profundidadOjos = (centroL.z + centroR.z) / 2;
    this.medirCara(piel);

    const material = this.desechable(
      new MeshStandardMaterial({
        vertexColors: true,
        flatShading: true,
        roughness: 0.95,
        side: DoubleSide,
      })
    );
    const pieza = (triangulos: number) => {
      const nueva = new Pieza(triangulos, material);
      this.desechable(nueva.malla.geometry);
      return nueva;
    };
    for (const hueso of [ojoL, ojoR]) {
      this.cejas.push(pieza(20));
      this.ojos.push({ pieza: pieza(60), hueso, reposo: hueso.position.clone() });
    }
    this.boca = pieza(100);

    this.grupo.name = 'rostro';
    this.grupo.matrixAutoUpdate = false;
    this.grupo.matrix.copy(this.inversaDe(cabeza)).multiply(tinta.bindMatrix);
    this.grupo.add(
      ...this.cejas.map(p => p.malla),
      ...this.ojos.map(o => o.pieza.malla),
      this.boca.malla
    );

    const rubor = mallaDe('blush');
    const materialRubor = rubor && listaMateriales(rubor)[0];
    this.rubor =
      materialRubor instanceof MeshStandardMaterial
        ? { material: materialRubor, base: materialRubor.color.clone() }
        : null;
    this.aplicar(EXPRESION_NEUTRA, 0, BOCA_CERRADA);
  }

  // ---------- Fotograma ----------
  /**
   * Aplica la expresión al rostro. `cierre` es cuánto cubren los párpados el ojo (0–1, incluye el
   * parpadeo); `habla`, la forma de la boca de la sílaba en curso; y `tiempo` (s) mueve la lágrima.
   */
  aplicar(e: Expresion, cierre: number, habla: FormaHabla, tiempo = 0) {
    for (const i of [0, 1] as const) {
      const lado = i === 0 ? 1 : -1;
      this.dibujarCeja(this.cejas[i]!, lado, e);
      this.dibujarOjo(this.ojos[i]!, lado, e, MathUtils.clamp(cierre, 0, 1), tiempo);
    }
    this.dibujarBoca(e, habla);

    if (this.rubor) {
      const r = e.rubor;
      this.color.copy(this.rubor.base);
      if (r < 0) this.color.lerp(this.colores.piel, Math.min(1, -r));
      else this.color.lerp(ROJO_RUBOR, r * 0.4);
      this.rubor.material.color.copy(this.color);
    }
  }

  /** Coloca `p` sobre la piel: (x, y) en medidas de diseño y `relieve` por delante de ella. */
  private apoyar(p: Vector3, x: number, y: number, relieve: number): Vector3 {
    const px = x * this.escala;
    const py = this.alturaOjos + y * this.escala;
    return p.set(px, py, this.profundidad(px, py) + relieve * this.escala);
  }

  private dibujarCeja(ceja: Pieza, lado: 1 | -1, e: Expresion) {
    const asimetria = lado === 1 ? 0.007 * e.cejaAsimetria : -0.0015 * e.cejaAsimetria;
    const subida = 0.0075 * e.cejaAltura + asimetria;
    const altura = this.alturaOjos + (CENTRO_CEJA + subida) * this.escala;
    ceja.malla.position.y = altura;
    ceja.empezar();
    const n = CEJA.length;
    CEJA.forEach(([x0, y0], k) => {
      const t = (x0 - 0.0175) / 0.031;
      const x = lado * (x0 - 0.0045 * e.cejaJuntar * (1 - 0.5 * t));
      // Inclinación positiva: el extremo interno (hacia el centro de la cara) sube.
      const y = y0 + subida + 0.0058 * e.cejaInclinacion * (1 - 2 * t);
      const relieve = e.cejaAltura >= 0 ? RELIEVE.ceja : RELIEVE.ceja + 0.0022;
      this.apoyar(this.puntos[k]!, x, y, relieve).y -= altura;
      this.apoyar(this.puntos[n + k]!, x, y, -0.002).y -= altura;
    });
    this.ficha(ceja, 0, n, this.colores.ceja, lado);
    ceja.terminar();
  }

  /** Polígono convexo con canto: el frente está en `puntos[inicio…]` y el fondo, a continuación. */
  private ficha(pieza: Pieza, inicio: number, n: number, color: Color, lado: 1 | -1 = 1) {
    const p = this.puntos;
    for (let k = 1; k < n - 1; k++) {
      pieza.triangulo(p[inicio]!, p[inicio + k]!, p[inicio + k + 1]!, color);
    }
    for (let k = 0; k < n; k++) {
      const s = (k + lado + n) % n;
      pieza.cuadro(p[inicio + k]!, p[inicio + s]!, p[inicio + n + s]!, p[inicio + n + k]!, color);
    }
  }

  private dibujarOjo(
    { pieza, hueso, reposo }: (typeof this.ojos)[number],
    lado: 1 | -1,
    e: Expresion,
    cierre: number,
    tiempo: number
  ) {
    const p = this.puntos;
    const grande = 1 + Math.max(0, e.apertura - 1) * 0.55;
    const ancho = OJO.ancho * grande;
    const alto = OJO.alto * grande;
    // La mirada desplaza el hueso del ojo; aquí mueve el ojo sobre la cara.
    const mx = (hueso.position.x - reposo.x) / this.escala;
    const my = (hueso.position.y - reposo.y) / this.escala;
    // Línea del párpado: baja con el cierre y se inclina con la emoción (positivo: cae por fuera).
    const abierto = 1 - cierre;
    const techo = -alto + (2 * alto + 0.0016) * abierto;
    const pendiente = (0.16 + 0.42 * e.parpadoInclinacion) * Math.min(1, cierre * 3);
    const tapa = (x: number) => techo - pendiente * x;
    // Con la sonrisa, la mejilla sube y redondea el ojo por debajo.
    const mejilla = MathUtils.clamp((e.sonrisa - 0.3) * 0.6, 0, 0.7);
    const suelo = (x: number) =>
      mejilla > 0 ? -alto + 0.0095 * mejilla - 0.28 * Math.abs(x) : -alto;

    pieza.empezar();
    for (let k = 0; k < LADOS_OJO; k++) {
      const a = (k / LADOS_OJO) * Math.PI * 2;
      const x = ancho * Math.sin(a);
      let y = alto * Math.cos(a);
      y = Math.max(y, suelo(x));
      // Cerrado queda una línea fina: las pestañas.
      y = Math.min(y, Math.max(tapa(x), suelo(x) + (k % (LADOS_OJO / 2) === 0 ? 0 : 0.0011)));
      const ex = lado * (OJO.x + x) + mx;
      this.apoyar(p[k]!, ex, y + my, RELIEVE.ojo);
      this.apoyar(p[LADOS_OJO + k]!, ex, y + my, -0.002);
    }
    this.ficha(pieza, 0, LADOS_OJO, this.colores.tinta, lado);

    if (cierre > 0.06) {
      const i = LADOS_OJO * 2;
      const borde = (x: number) => Math.max(tapa(x), suelo(x));
      [-0.0088, 0, 0.009].forEach((x0, k) => {
        const x = x0 * grande;
        const ex = lado * (OJO.x + x) + mx;
        this.apoyar(p[i + k]!, ex, borde(x) + my, RELIEVE.pliegue);
        this.apoyar(p[i + 3 + k]!, ex, borde(x) + 0.0026 + my, RELIEVE.pliegue);
      });
      pieza.cuadro(p[i]!, p[i + 1]!, p[i + 4]!, p[i + 3]!, this.colores.pliegue);
      pieza.cuadro(p[i + 1]!, p[i + 2]!, p[i + 5]!, p[i + 4]!, this.colores.pliegue);
    }

    // Brillo: crece con los ojos húmedos. La luz llega del mismo lado en ambos ojos.
    const humedo = MathUtils.clamp(e.ojosHumedos, 0, 1);
    const radio = (0.0009 + 0.0009 * humedo) * grande;
    const by = Math.min(0.003, tapa(lado * 0.0022) - radio - 0.0008);
    if (abierto > 0.35) {
      const i = LADOS_OJO * 2 + 6;
      const x = lado * OJO.x + 0.0022 + mx;
      this.apoyar(p[i]!, x, by + radio + my, RELIEVE.brillo);
      this.apoyar(p[i + 1]!, x + radio, by + my, RELIEVE.brillo);
      this.apoyar(p[i + 2]!, x, by - radio + my, RELIEVE.brillo);
      this.apoyar(p[i + 3]!, x - radio, by + my, RELIEVE.brillo);
      pieza.cuadro(p[i]!, p[i + 1]!, p[i + 2]!, p[i + 3]!, this.colores.blanco);
    }
    if (e.lagrimas > 0.05) this.dibujarLagrima(pieza, lado, e.lagrimas, tiempo);
    pieza.terminar();
  }

  private dibujarLagrima(pieza: Pieza, lado: 1 | -1, cantidad: number, tiempo: number) {
    // Cada ojo lleva su ritmo: las dos lágrimas no caen a la vez.
    const t = ((tiempo + (lado === 1 ? 0 : LAGRIMA.ciclo * 0.45)) % LAGRIMA.ciclo) / LAGRIMA.caida;
    if (t >= 1) return;
    const tamano = cantidad * Math.min(1, t * 5, (1 - t) * 5);
    const y = -0.0105 - 0.034 * t * t;
    const x = OJO.x + 0.0025 + 0.003 * t;
    const i = LADOS_OJO * 2 + 10;
    const gota = [
      [0, 0.006],
      [0.0022, -0.001],
      [0, -0.0045],
      [-0.0022, -0.001],
    ] as const;
    gota.forEach(([dx, dy], k) =>
      this.apoyar(this.puntos[i + k]!, lado * (x + dx * tamano), y + dy * tamano, 0.0016)
    );
    const p = this.puntos;
    pieza.cuadro(p[i]!, p[i + 1]!, p[i + 2]!, p[i + 3]!, this.colores.lagrima);
  }

  /**
   * Boca: una banda de labio de grosor parejo alrededor de la abertura. Las comisuras son romas y
   * la curva es suave también con las emociones fuertes.
   */
  private dibujarBoca(e: Expresion, habla: FormaHabla) {
    const p = this.puntos;
    const apertura = MathUtils.clamp(e.bocaApertura + habla.apertura * (1 - e.bocaApertura), 0, 1);
    const anchura = e.bocaAncho * habla.ancho * (1 + 0.14 * Math.max(0, e.sonrisa));
    const ancho = MEDIO_ANCHO_BOCA * anchura;
    const corrida = 0.0045 * e.bocaLado;
    const media = (u: number, k: number) =>
      ALTURA_BOCA + 0.0086 * e.sonrisa * k * (u * u - 0.35) + 0.0022 * e.bocaLado * u;
    // Abierta, un borde queda casi recto y el otro lleva la curva.
    const recto = 1 - 0.45 * Math.min(1, apertura * 2);
    const arriba = e.sonrisa > 0 ? recto : 1;
    const abajo = e.sonrisa > 0 ? 1 : recto;
    const fino = anchura < 0.85 ? 0.8 : 1;
    const n = COLUMNAS_BOCA.length;

    COLUMNAS_BOCA.forEach((u, k) => {
      const q = PERFIL_ABERTURA[k]!;
      const sube = 0.0006 + 0.0045 * apertura * q;
      const baja = 0.0006 + (0.0125 + 0.002 * habla.redondez) * apertura * q;
      const xFuera = u * ancho + corrida;
      const xDentro = xFuera - u * ancho * 0.2;
      const ySup = media(u, arriba) + sube + LABIO_SUPERIOR[k]! * fino;
      const yInf = media(u, abajo) - baja - LABIO_INFERIOR[k]! * fino;
      const ySupDentro = media(u * 0.8, arriba) + sube;
      const yInfDentro = media(u * 0.8, abajo) - baja;
      this.apoyar(p[k]!, xFuera, ySup, -0.0015);
      this.apoyar(p[n + k]!, xFuera, ySup, RELIEVE.labio);
      this.apoyar(p[2 * n + k]!, xDentro, ySupDentro, RELIEVE.boca);
      this.apoyar(p[3 * n + k]!, xDentro, yInfDentro, RELIEVE.boca);
      this.apoyar(p[4 * n + k]!, xFuera, yInf, RELIEVE.labio);
      this.apoyar(p[5 * n + k]!, xFuera, yInf, -0.0015);
      this.apoyar(p[6 * n + k]!, xDentro * 0.96, ySupDentro, RELIEVE.boca + 0.0002);
    });

    const { labio, tinta, blanco } = this.colores;
    const pieza = this.boca;
    pieza.empezar();
    for (let k = 0; k < n - 1; k++) {
      for (const fila of [0, 1, 2, 3, 4]) {
        pieza.cuadro(
          p[fila * n + k]!,
          p[(fila + 1) * n + k]!,
          p[(fila + 1) * n + k + 1]!,
          p[fila * n + k + 1]!,
          fila === 2 ? tinta : labio
        );
      }
    }
    // Comisuras: cierran la banda del labio en los dos extremos.
    for (const k of [0, n - 1]) {
      pieza.cuadro(p[n + k]!, p[2 * n + k]!, p[3 * n + k]!, p[4 * n + k]!, labio);
    }

    // Dientes: asoman al estirar los labios (ansiedad, «e», «i») o al sonreír con la boca abierta.
    const estirada = MathUtils.clamp((e.bocaAncho * habla.ancho - 1) * 4, 0, 0.75);
    const sonriente = MathUtils.clamp(e.sonrisa - 0.4, 0, 0.5);
    const dientes = Math.max(estirada, sonriente) * (1 - habla.redondez);
    if (dientes > 0.05 && apertura > 0.07) {
      for (let k = 1; k < n - 2; k++) {
        const a = p[6 * n + k]!;
        const b = p[6 * n + k + 1]!;
        const c = p[7 * n + 1]!.lerpVectors(b, p[3 * n + k + 1]!, dientes);
        const d = p[7 * n]!.lerpVectors(a, p[3 * n + k]!, dientes);
        c.z = b.z;
        d.z = a.z;
        pieza.cuadro(a, d, c, b, blanco);
      }
    }
    pieza.terminar();
  }

  /**
   * Cuelga el rostro del hueso de la cabeza y oculta los rasgos fijos del GLB. Devuelve la
   * limpieza, que lo quita y libera la GPU (si se vuelve a montar, Three.js lo sube de nuevo).
   */
  montar = () => {
    this.cabeza.add(this.grupo);
    for (const malla of this.originales) malla.visible = false;
    return () => {
      this.grupo.removeFromParent();
      for (const malla of this.originales) malla.visible = true;
      for (const d of this.desechables) d.dispose();
    };
  };

  // ---------- Medición ----------
  private desechable<T extends { dispose(): void }>(objeto: T): T {
    this.desechables.push(objeto);
    return objeto;
  }

  /** Matriz inversa de enlace de un hueso. */
  private inversaDe(hueso: Bone): Matrix4 {
    const { skeleton } = this.mallaTinta;
    return new Matrix4().copy(skeleton.boneInverses[skeleton.bones.indexOf(hueso)]!);
  }

  /** Posición de un hueso en la pose de reposo, en el espacio de la geometría. */
  private posicionDeReposo(hueso: Bone): Vector3 {
    return new Vector3()
      .setFromMatrixPosition(this.inversaDe(hueso).invert())
      .applyMatrix4(new Matrix4().copy(this.mallaTinta.bindMatrix).invert());
  }

  /**
   * Guarda los triángulos de la piel que miran al frente en la zona de los rasgos (unas decenas):
   * con ellos la profundidad de la cara es exacta y se calcula en cada fotograma sin lanzar rayos.
   */
  private medirCara(piel: Mesh) {
    const { index } = piel.geometry;
    const { position } = piel.geometry.attributes;
    if (!position) return;
    const total = index ? index.count : position.count;
    const ancho = 0.06 * this.escala;
    const techo = this.alturaOjos + 0.075 * this.escala;
    const suelo = this.alturaOjos - 0.1 * this.escala;
    const vertice = (i: number) =>
      new Vector3().fromBufferAttribute(position as BufferAttribute, index ? index.getX(i) : i);
    for (let i = 0; i < total; i += 3) {
      const [a, b, c] = [vertice(i), vertice(i + 1), vertice(i + 2)];
      const area = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
      if (area <= 1e-9 || Math.max(a.z, b.z, c.z) < 0) continue;
      if (Math.min(a.x, b.x, c.x) > ancho || Math.max(a.x, b.x, c.x) < -ancho) continue;
      if (Math.min(a.y, b.y, c.y) > techo || Math.max(a.y, b.y, c.y) < suelo) continue;
      this.facetas.push({ a, b, c, area });
    }
  }

  /** La z más adelantada de la piel en (x, y); fuera de la cara, la de los ojos. */
  private profundidad(x: number, y: number): number {
    let z = -Infinity;
    for (const { a, b, c, area } of this.facetas) {
      const u = ((b.x - x) * (c.y - y) - (c.x - x) * (b.y - y)) / area;
      if (u < -1e-4) continue;
      const v = ((c.x - x) * (a.y - y) - (a.x - x) * (c.y - y)) / area;
      if (v < -1e-4 || u + v > 1.0001) continue;
      z = Math.max(z, u * a.z + v * b.z + (1 - u - v) * c.z);
    }
    return z === -Infinity ? this.profundidadOjos : z;
  }
}

const ROJO_RUBOR = new Color('#d8584a');
