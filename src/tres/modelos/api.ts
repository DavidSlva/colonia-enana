/**
 * Vista 3D, tramo 2: el CONTRATO entre el motor (src/tres/, rama `tres-motor`) y los modelos (src/tres/modelos/,
 * rama `tres-modelos`). El motor no sabe qué es una tina o un corzuelo; los modelos no saben de cámaras, lotes,
 * sombras ni de cuándo llega la foto. Este archivo es del motor: si hace falta algo más, se agrega aquí (campos
 * opcionales, sin romper lo que ya existe) y se avisa.
 *
 * Hay dos clases de modelo:
 *
 * 1. `Modelo3D` (instanciado, hilo principal, con three): cosas que se mueven, se encienden o cambian a menudo
 *    (colonos, animales, hogueras, objetos de vista.ts, obras solas, marcas, piezas de hecho-aparte, señales…). El
 *    motor crea un `THREE.InstancedMesh` por parte (una llamada de dibujo por parte para todas las instancias) y en
 *    cada cuadro le pide al modelo sus instancias con `instancias(foto, emitir)`.
 *
 * 2. `PiezaMalla` (sin three, corre en el worker del mallado): cosas fijas que viven en una casilla y cambian solo
 *    cuando cambia la casilla (árbol, mata, peñasco, planta con frutos, escalera, aro de la hoguera, bancal, ruina…).
 *    Se funden en la malla del terreno: no cuestan llamadas. Reciben la casilla y un `Armador` con `caja`/`quad`.
 *
 * El registro son dos archivos de la rama de modelos:
 *
 *     src/tres/modelos/modelos.ts:  export const MODELOS: Modelo3D[];   // los instanciados (hilo principal, con three)
 *     src/tres/modelos/piezas.ts:   export const PIEZAS: PiezaMalla[];  // las del terreno (worker del mallado, SIN three)
 *
 * El motor los busca con `import.meta.glob` (registro.ts y piezas-registro.ts), así que crearlos basta: no hay que
 * tocar el motor. Mientras no existan, usa los del prototipo (`prototipo.ts`: "colono", "animal", "hoguera") y las
 * formas por defecto de malla.ts. Si `MODELOS` no trae alguna de esas claves, el motor completa con la del
 * prototipo. `piezas.ts` y lo que importe corren en un worker: nada de three ni del DOM.
 *
 * Ejes (los mismos de malla.ts): X = x del mapa, Z = y del mapa, Y = -z (z crece hacia abajo). La casilla (x, y, z)
 * ocupa X∈[x,x+1], Z∈[y,y+1], Y∈[-z,-z+1]; el piso de la casilla está en Y = -z. Una unidad = una casilla; un
 * colono adulto mide ~1. Los colores van en sRGB 0..255 (como el arte 2D); el motor los pasa a lineal.
 */
import type { BufferGeometry, Material } from "three";
import type { Snapshot, TresFoto } from "../../core/protocol";

/** Nivel de detalle. "alto": PC con GPU; "bajo": celular; "minimo": celular justo (sin luces). */
export type Detalle = "alto" | "bajo" | "minimo";

/** El mapa que conoce la pantalla 3D (copia de lo recibido por bloques). Índice i = (z·h + y)·w + x. */
export interface Mapa3 {
  w: number;
  h: number;
  d: number;
  tiles: Uint8Array;
  mats: Uint8Array;
  marks: Uint8Array;
  /**
   * Muros de verdad, parte 1 (2026-12-26): 0, o 1 + el estilo del muro levantado por la colonia (`TresFoto.muros`).
   * Opcional: sin él, la roca de arriba se dibuja como peñasco, como antes.
   */
  muro?: Uint8Array;
  /**
   * Muros, parte 2 (2026-12-26): la pantalla lo sube cada vez que llegan bloques del nivel 0 (los techos de las casas
   * releen las casas solo entonces). Opcional: sin él, se releen en cada cuadro.
   */
  murosVer?: number;
}

/** Un colono ya interpolado por el motor (posición continua, en casillas). */
export interface ColonoVista {
  /** Índice del agente (para la selección: el motor lo usa al tocarlo). */
  id: number;
  person: number;
  x: number;
  y: number;
  z: number;
  /** Hacia dónde mira, en radianes alrededor de Y (0 = +Z, hacia y creciente). */
  yaw: number;
  /** `A_ACT` (actividad), `A_FLAGS` y `A_GEAR` de la foto (protocol.ts). */
  act: number;
  flags: number;
  gear: number;
  mood: number;
  hunger: number;
}

/** Un animal ya interpolado. `flags` son los `FA_*` de protocol.ts. */
export interface AnimalVista {
  id: number;
  sp: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  flags: number;
}

/**
 * Lo que el motor le da a cada modelo en cada cuadro. `snap` es la última foto del worker (las capas `*` de la foto
 * son del nivel `corte`: obras, vista, aguaObj, plots, sociedad, plano, rarezas, pulidas, forage…, como en el 2D).
 * `tres` trae lo que va por todos los niveles visibles (hogueras y animales por nivel). Los modelos NO deben guardar
 * referencias a `snap` entre cuadros (se cambia en cada foto).
 */
export interface FotoModelos {
  snap: Snapshot;
  tres: TresFoto | null;
  mapa: Mapa3;
  /** Nivel del corte (el que se mira; los de arriba no se ven). */
  corte: number;
  /** Niveles visibles: corte ≤ z ≤ hasta. */
  hasta: number;
  colonos: readonly ColonoVista[];
  animales: readonly AnimalVista[];
  /** performance.now() del cuadro, para animar (llamas, ondas, parpadeo). */
  ahora: number;
  /** 0 de día, 1 de noche (superficie). */
  noche: number;
  detalle: Detalle;
  /**
   * Muros, parte 2 (2026-12-26): el punto mirado (en casillas, como el mapa: x, y) y la distancia de la cámara a él
   * (casillas). Opcional (las pruebas y la galería no lo traen).
   */
  camara?: { x: number; y: number; dist: number };
  /** El colono elegido (id del agente), o null. Opcional. */
  elegido?: number | null;
}

/** Una parte de un modelo: una geometría y un material; el motor arma con ellas un InstancedMesh. */
export interface ParteModelo {
  geometria: BufferGeometry;
  material: Material;
  /** Instancias como mucho (el motor no dibuja más). */
  max: number;
  /** Echa sombra (solo cerca de la cámara y en calidad alta; el motor decide). Por defecto false. */
  sombra?: boolean;
  /** El color por instancia del `emitir` multiplica el del material (usa material blanco). Por defecto true. */
  colorPorInstancia?: boolean;
  /** Se puede tocar: el motor la usa para elegir con el clic (colonos). Por defecto false. */
  elegible?: boolean;
}

/**
 * Emite una instancia de la parte `parte` (índice en `partes()`). Posición en coordenadas del mundo (ver ejes),
 * giro en radianes alrededor de Y, escala (número o [sx, sy, sz]), color sRGB 0xRRGGBB opcional e `id` opcional
 * (lo que devuelve la selección; para colonos, el id del agente). `inclina` (opcional) gira alrededor de X local
 * antes del giro (acostado = -π/2). `ladea` (opcional, Peleas parte 5, 2026-12-26) gira alrededor de Z local antes de
 * `inclina` (de costado = ±π/2; el orden es el del Euler "YXZ" del motor); sin él, 0.
 */
export type Emitir = (parte: number, X: number, Y: number, Z: number, giro?: number, escala?: number | readonly [number, number, number],
  color?: number, id?: number, inclina?: number, ladea?: number) => void;

export interface Modelo3D {
  /** Nombre corto y único ("colono", "hoguera", "obj:13", "marca:construir"…), para medir y depurar. */
  clave: string;
  /** Las partes, para el detalle pedido. Se llama una vez por calidad (al cambiarla se vuelve a llamar). */
  partes(detalle: Detalle): ParteModelo[];
  /** Las instancias de este cuadro. Barato: se llama cada cuadro (sin crear objetos dentro, si se puede). */
  instancias(f: FotoModelos, emitir: Emitir): void;
  /** Opcional: luces puntuales que pide (hogueras): x, y, z del mundo, radio e intensidad 0..1. El motor elige las más cercanas. */
  luces?(f: FotoModelos, luz: (X: number, Y: number, Z: number, radio: number, fuerza: number) => void): void;
}

/**
 * Armador de la malla del terreno (lo implementa malla.ts). Colores sRGB 0..255.
 * `caja(x0, y0, z0, x1, y1, z1, color, caras = 31, oscuro = 0.8)`: caras con bits 1 arriba, 2 -X, 4 +X, 8 -Z, 16 +Z.
 */
export interface Armador {
  caja(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: readonly [number, number, number], caras?: number, oscuro?: number): void;
  quad(px: number, py: number, pz: number, ux: number, uy: number, uz: number, vx: number, vy: number, vz: number,
    nx: number, ny: number, nz: number, colores12: readonly number[]): void;
  /** Opcional (2026-12-23): cuadrilátero de cuatro puntos cualesquiera (troncos de pirámide). */
  quad4?(p0: readonly number[], p1: readonly number[], p2: readonly number[], p3: readonly number[], nx: number, ny: number, nz: number, colores12: readonly number[]): void;
  /** Opcional (2026-12-26): triángulo a, b, c (antihorario visto desde afuera), un color por vértice (9 números). */
  tri?(ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number, colores9: readonly number[]): void;
}

/** La casilla que se está mallando. `ruido(k)` da un azar fijo 0..1 por casilla y por k (para variar formas). */
export interface CasillaMalla {
  m: Mapa3;
  x: number;
  y: number;
  z: number;
  i: number;
  tile: number;
  mat: number;
  mark: number;
  /** Y del piso de la casilla (-z). */
  piso: number;
  ruido(k: number): number;
  detalle: Detalle;
}

/**
 * Pieza fundida en el terreno. `mallar` devuelve true si dibujó la casilla (entonces el mallador no dibuja su
 * versión por defecto de esa casilla). Pura: sin three, sin DOM, sin estado entre llamadas.
 */
export interface PiezaMalla {
  clave: string;
  /** Tipos de casilla (`Tile` de core/map.ts) que le interesan: el mallador solo la llama para esos. */
  tiles: readonly number[];
  mallar(c: CasillaMalla, a: Armador): boolean;
}
