/**
 * Vista 3D, modelos: lo común a todos los modelos instanciados (materiales compartidos, armar partes, el marco de un
 * cuerpo para poner sus partes con giro e inclinación, las capas de la foto que llegan "solo cuando cambian" y la
 * orientación contra la pared).
 */
import * as THREE from "three";
import type { Detalle, Emitir, FotoModelos, Mapa3, ParteModelo } from "./api";
import { Forja } from "./geo";
import { Tile } from "../../core/map";

// ------------------------------------------------------------------ materiales (uno de cada clase para todos)

/**
 * Luz propia de los enanos (2026-12-24, "Dales más luz y color"): x = piso de luz (parte de su color que se ve aunque
 * no les dé ninguna luz: de noche, en sombra y bajo tierra no se apagan contra el suelo) e y = fuerza de su luz de
 * borde cálida (separa la silueta del suelo oscuro). El motor la sube de noche y bajo tierra (`ponerCielo`).
 */
export const LUZ_ENANO = { value: new THREE.Vector2(0.13, 0.32) };

/** Material de los enanos: Lambert con el piso de luz y el borde cálido de `LUZ_ENANO` (sin costo de vértices). */
function matEnano(): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uLuzEnano = LUZ_ENANO;
    sh.fragmentShader = "uniform vec2 uLuzEnano;\n" + sh.fragmentShader.replace("#include <opaque_fragment>",
      "float enanoF = 1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0);\n"
      + "outgoingLight += diffuseColor.rgb * uLuzEnano.x + uLuzEnano.y * (enanoF * enanoF) * (diffuseColor.rgb * 0.7 + vec3(0.16, 0.11, 0.05));\n"
      + "#include <opaque_fragment>");
  };
  m.userData.clave = "enano";
  m.customProgramCacheKey = () => "enano";
  return m;
}

let mats: Record<string, THREE.Material> | null = null;
function crearMats(): Record<string, THREE.Material> {
  const lam = (o: THREE.MeshLambertMaterialParameters) => new THREE.MeshLambertMaterial({ vertexColors: true, ...o });
  return {
    opaca: lam({}),
    enano: matEnano(),
    // Lo que brilla (llama, brasa, chispa, ojos de fiera): sin luz ni niebla de tono, se ve de noche.
    brillo: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    brilloSuave: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending }),
    agua: lam({ transparent: true, opacity: 0.72, depthWrite: false }),
    humo: lam({ transparent: true, opacity: 0.38, depthWrite: false }),
    velo: lam({ transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }),
    // Lo que todavía no está (obras pedidas, muros por levantar): al 40 %, como el fantasma del 2D.
    fantasma: lam({ transparent: true, opacity: 0.4, depthWrite: false }),
    // Capas del suelo (plano, "No aquí", pulido): muy tenues y sin pelear con el piso.
    tenue: lam({ transparent: true, opacity: 0.28, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
  };
}
export type ClaseMat = "opaca" | "enano" | "brillo" | "brilloSuave" | "agua" | "humo" | "velo" | "fantasma" | "tenue";
export function material(c: ClaseMat): THREE.Material {
  if (!mats) mats = crearMats();
  return mats[c];
}

/** Arma una parte con una forja. */
export function parte(detalle: Detalle, semilla: number, max: number, f: (k: Forja) => void, o: { mat?: ClaseMat; sombra?: boolean; colorPorInstancia?: boolean; elegible?: boolean } = {}): ParteModelo {
  const k = new Forja(detalle, semilla);
  f(k);
  return {
    geometria: k.hacer(),
    material: material(o.mat ?? "opaca"),
    max,
    sombra: o.sombra ?? false,
    colorPorInstancia: o.colorPorInstancia ?? true,
    elegible: o.elegible ?? false,
  };
}

// ------------------------------------------------------------------ marco de un cuerpo

/**
 * El marco de un cuerpo: su posición, giro (Y), inclinación (X local) y escala. `poner` emite una parte cuyo origen
 * está en `(ox, oy, oz)` del cuerpo (antes de escalar), con su propia inclinación sumada (las dos giran alrededor del
 * mismo eje X local, así que se suman). Sin crear objetos.
 */
export class Marco {
  X = 0; Y = 0; Z = 0; giro = 0; inclina = 0; s = 1;
  /** Peleas, parte 5 (2026-12-26): de lado (giro alrededor del eje Z del cuerpo, antes de inclinar), sobre un eje a
   *  `pivote` de alto (la presa que cae de costado). 0 por omisión: nada de lo de antes cambia. */
  ladea = 0; pivote = 0;
  private cy = 1; private sy = 0; private ci = 1; private si = 0; private cl = 1; private sl = 0;
  /** Último punto calculado por `punto` (en el mundo). */
  px = 0; py = 0; pz = 0;
  fijar(X: number, Y: number, Z: number, giro: number, inclina: number, s: number, ladea = 0, pivote = 0): this {
    this.X = X; this.Y = Y; this.Z = Z; this.giro = giro; this.inclina = inclina; this.s = s;
    this.cy = Math.cos(giro); this.sy = Math.sin(giro); this.ci = Math.cos(inclina); this.si = Math.sin(inclina);
    this.ladea = ladea; this.pivote = pivote; this.cl = Math.cos(ladea); this.sl = Math.sin(ladea);
    return this;
  }
  /** Punto (ox, oy, oz) del cuerpo en el mundo, en px/py/pz. */
  punto(ox: number, oy: number, oz: number): void {
    const s = this.s;
    if (this.ladea !== 0) {
      // Primero de lado (Z, sobre el eje a `pivote` de alto).
      const y0 = oy - this.pivote;
      const x2 = ox * this.cl - y0 * this.sl;
      oy = ox * this.sl + y0 * this.cl + this.pivote;
      ox = x2;
    }
    // Primero X (inclina), después Y (giro): y' = y·cos − z·sin; z' = y·sin + z·cos; x'' = x·cos + z'·sin; z'' = −x·sin + z'·cos.
    const y1 = (oy * this.ci - oz * this.si) * s, z1 = (oy * this.si + oz * this.ci) * s, x1 = ox * s;
    this.px = this.X + x1 * this.cy + z1 * this.sy;
    this.py = this.Y + y1;
    this.pz = this.Z - x1 * this.sy + z1 * this.cy;
  }
  /** Punto de un brazo: el hombro en (ox, oy, oz) y la mano a `largo` del hombro, colgando e inclinado `a`. */
  extremo(ox: number, oy: number, oz: number, largo: number, a: number): void {
    this.punto(ox, oy - Math.cos(a) * largo, oz - Math.sin(a) * largo);
  }
  poner(emitir: Emitir, p: number, ox: number, oy: number, oz: number, inc = 0, color?: number, id?: number, esc = 1, giroExtra = 0): void {
    this.punto(ox, oy, oz);
    if (this.ladea !== 0) emitir(p, this.px, this.py, this.pz, this.giro + giroExtra, this.s * esc, color, id, this.inclina + inc, this.ladea);
    else emitir(p, this.px, this.py, this.pz, this.giro + giroExtra, this.s * esc, color, id, this.inclina + inc);
  }
  /** Emite en el último punto calculado. */
  aqui(emitir: Emitir, p: number, inc = 0, color?: number, id?: number, esc = 1, giroExtra = 0): void {
    if (this.ladea !== 0) emitir(p, this.px, this.py, this.pz, this.giro + giroExtra, this.s * esc, color, id, this.inclina + inc, this.ladea);
    else emitir(p, this.px, this.py, this.pz, this.giro + giroExtra, this.s * esc, color, id, this.inclina + inc);
  }
}

// ------------------------------------------------------------------ capas de la foto

type Capa = "vista" | "aguaObj" | "pulidas" | "sociedad" | "plano" | "plots" | "semillero" | "obras" | "noObras" | "oficios" | "rarezas" | "waterState" | "hearths";
/**
 * Muchas capas de la foto vienen "solo cuando cambian" (si faltan, vale la anterior). Guarda la última de cada una
 * (el arreglo, no la foto) y la olvida al cambiar de nivel.
 */
export class Capas {
  private snap: unknown = null;
  private z = -1;
  private v: Partial<Record<Capa, ArrayLike<number>>> = {};
  private slowTrato: { x: number; y: number; estado: number } | null = null;
  private visitas: readonly import("../../core/protocol").VisitorCamp[] = [];
  /** Cuántas veces cambió algo (para rehacer lo que se calcula desde las capas). */
  version = 0;
  al(f: FotoModelos): this {
    const s = f.snap;
    if (s === this.snap) return this;
    this.snap = s;
    if (s.z !== this.z) {
      this.z = s.z;
      this.v = {};
      this.version++;
    }
    const r = s as unknown as Record<string, ArrayLike<number> | undefined>;
    for (const k of ["vista", "aguaObj", "pulidas", "sociedad", "plano", "plots", "semillero", "obras", "noObras", "oficios", "rarezas", "waterState", "hearths"] as Capa[]) {
      const a = r[k];
      if (a !== undefined && a !== this.v[k]) {
        this.v[k] = a;
        this.version++;
      }
    }
    if (s.slow) {
      this.slowTrato = s.slow.trato?.piedra ?? null;
      this.visitas = s.slow.visitors ?? [];
    }
    return this;
  }
  get(k: Capa): ArrayLike<number> | null {
    return this.v[k] ?? null;
  }
  get piedra(): { x: number; y: number; estado: number } | null {
    return this.slowTrato;
  }
  get visitantes(): readonly import("../../core/protocol").VisitorCamp[] {
    return this.visitas;
  }
  get nivel(): number {
    return this.z;
  }
}

// ------------------------------------------------------------------ mapa

export const idx = (m: Mapa3, x: number, y: number, z: number): number => (z * m.h + y) * m.w + x;

/** ¿Es pared (lo que tapa) la casilla? Fuera del mapa cuenta como pared. */
export function pared(m: Mapa3, x: number, y: number, z: number): boolean {
  if (x < 0 || y < 0 || z < 0 || x >= m.w || y >= m.h || z >= m.d) return true;
  const t = m.tiles[idx(m, x, y, z)];
  return t === Tile.Rock || t === Tile.Soil || t === Tile.Ore || t === Tile.Fungus;
}

const VEC = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
/**
 * Giro para que un objeto apoyado (repisa, estantes, telar, nicho) dé la espalda a la pared vecina y mire al cuarto.
 * El frente del modelo es +Z; con giro θ el frente queda en (sin θ, cos θ). Sin pared: 0.
 */
export function giroContraPared(m: Mapa3 | null, x: number, y: number, z: number): number {
  if (!m) return 0;
  for (const [dx, dy] of VEC) if (pared(m, x + dx, y + dy, z)) return Math.atan2(-dx, -dy);
  return 0;
}

/** Lados de una pared que dan a lo abierto (para paneles: pulido, grabado): giro de cada cara hacia afuera. */
export function carasAbiertas(m: Mapa3 | null, x: number, y: number, z: number, out: number[]): number {
  out.length = 0;
  if (!m) return 0;
  for (const [dx, dy] of VEC) if (!pared(m, x + dx, y + dy, z)) out.push(Math.atan2(dx, dy));
  return out.length;
}

/** Azar fijo 0..1 por casilla (para variar giros y posiciones sin estado). */
export function ruidoCasilla(x: number, y: number, k: number): number {
  let h = Math.imul(x * 73856093 ^ y * 19349663 ^ k * 83492791, 0x9e3779b1);
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  return ((h >>> 0) & 1023) / 1023;
}

/** Recorre una capa de a `paso` valores. */
export function cadaUno(a: ArrayLike<number> | null, paso: number, f: (k: number) => void): void {
  if (!a) return;
  for (let k = 0; k + paso - 1 < a.length; k += paso) f(k);
}

// ------------------------------------------------------------------ juego de partes con nombre

export type Opciones = { mat?: ClaseMat; sombra?: boolean; colorPorInstancia?: boolean; elegible?: boolean; max?: number };
export type Spec = Record<string, readonly [(k: Forja) => void, Opciones?]>;
/**
 * Un juego de partes con nombre: `I.nombre` es el índice de la parte (el que va en `emitir`) y `partes(d)` las arma.
 * `semilla` separa la variación de tono de un juego de otro.
 */
export function juego<S extends Spec>(semilla: number, maxPorDefecto: number, spec: S): { I: { [K in keyof S]: number }; partes: (d: Detalle) => ParteModelo[]; nombres: string[] } {
  const nombres = Object.keys(spec);
  const I = Object.fromEntries(nombres.map((n, i) => [n, i])) as { [K in keyof S]: number };
  return {
    I,
    nombres,
    partes: (d) => nombres.map((n, i) => {
      const [f, o] = spec[n];
      return parte(d, semilla * 100 + i, o?.max ?? maxPorDefecto, f, { colorPorInstancia: false, sombra: true, ...o });
    }),
  };
}
