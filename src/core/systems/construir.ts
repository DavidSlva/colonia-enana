/**
 * Menú 🔨 Construir (2026-12-19, decisión "Menú de construcción: Demoler, Pulir y Muro"): tres órdenes nuevas que son
 * marcas del mapa (como Excavar) y las hace un colono.
 *  - Demoler (`Mark.Quitar`): lo construido o puesto. Huerto y hoguera devuelven la mitad de su piedra (redondeando
 *    hacia arriba); escalera y acequia no tienen piedra que devolver; las obras solas (jergones, rincones, nichos)
 *    pasan por el Quitar de obras.ts (veto de un año y sus tallos); los objetos del saber (vasijas, repisa, estantes…)
 *    se llevan a otro lugar junto al fuego (la colonia los pone sola: demolerlos es decir "aquí no"). Un muro hecho se
 *    demuele como se excava (marca de Excavar): devuelve 1 de sus 2 piedras. La roca viva no se demuele (Excavar).
 *    Lo que no empezó (una obra fantasma, una acequia sin cavar) se quita al instante: no hay nada que desarmar.
 *  - Pulir (`Mark.Pulir`): una pared de roca o un suelo de piedra bajo tierra, si alguien sabe Piedra pulida. La
 *    calidad del cuarto (obras.ts, `pulidoHook`) suma uno con la mitad o más de las paredes pulidas y otro con el suelo.
 *  - Muro (`Mark.Muro`): sobre suelo libre, con MURO_COST piedras de un material de la reserva. El material de cada
 *    marca se guarda (`muroMat`); el muro hecho es roca de ese material y se recuerda (`muros`).
 *
 * Tramo 2 (decisión "Menú de construcción, tramo 2"):
 *  - Suelo (`Mark.Suelo`): enlosar suelo libre con SUELO_COST piedra del material elegido (el mismo selector que el
 *    muro; `muroMat` guarda el material de las dos marcas). La losa recuerda el material de antes (`losas`) para
 *    devolverlo al demolerla; un suelo de losas es de piedra: se puede pulir y cuenta para la calidad del cuarto.
 *  - Grabar (`Mark.Grabar`): sobre una pared o un suelo pulidos, quien graba elige un tema de los relatos que sabe (la
 *    tradición) o de la crónica (lo notable), con el flujo "grabar"; si no hay ninguno, vetas y espirales. El grabado
 *    (`grabados`) se lee en la tarjeta y suma a la calidad del cuarto (obras.ts, `grabadoHook`).
 *  - La hoguera demolida devuelve su combustible (lo que le quedaba, en tallos); la losa, su piedra con su material.
 *  - Todas las órdenes del menú las toma también la cuadrilla N1 (`CustomJob.n1`).
 *
 * Columnas que sostienen (autonomía, tramo 2; decisión "Columnas que sostienen" de docs/decisiones.md):
 *  - Columna (`act: "columna"`): un pilar de piedra de una casilla, con MURO_COST piedras del material elegido. Es la
 *    misma marca y el mismo trabajo que el muro (`Mark.Muro`; `colMarca` dice cuáles son columnas) y la columna hecha
 *    es un muro (`muros`) que además se recuerda en `columnas`: roca de su material, que sostiene el techo a 2 pasos
 *    (systems/columnas.ts; la métrica `vano_mayor` la cuenta como cualquier roca). Solo va SUELTA: sus 8 vecinas son
 *    suelo caminable, así se camina alrededor y no corta ningún paso. Un rectángulo arrastrado pone una rejilla cada
 *    5 casillas (lo que sostiene cada una); un toque, una sola. Se demuele como el muro (marca de Excavar) y la
 *    tarjeta avisa cuántas casillas quedarían sin apoyo. La cava (systems/cava.ts) las pone sola por `ponerColumna`.
 *
 * La reserva de piedra por material (`piedras`) reparte `sim.stock.stone`: crece al excavar roca (digHook) y se cuadra
 * en `settleHooks` con lo que gastan o traen los demás (lo que falta sale de la "piedra suelta" y luego del material
 * más abundante; lo que sobra entra como piedra suelta). Bloque "construir" (JSON, FORMAT): reserva, marcas de muro,
 * muros y casillas pulidas. Una partida vieja sin bloque empieza con toda su piedra suelta.
 */
import { Mark, Tile, TILE_INFO } from "../map";
import type { Sim, Command } from "../sim";
import { Tier } from "../agents";
import type { SystemsState } from "./state";
import { MATERIAL_DEFS, NUM_MATERIALS } from "../materials";
import { TICKS_PER_DAY, dateOf } from "../calendar";
import { obrasOf, ObraEstado } from "./obras";
import { vistaOf } from "./vista";
import { huertosOf } from "./huertos";
import { stoneAgeOf } from "./stoneage";
import { aguaOf } from "./agua";
import { aireOf } from "./aire";
import { cancelJob } from "./jobs";
import { isFarmJob, JOB_FUEL } from "./worktypes";
import { FARM_COST, HEARTH_COST, MURO_COST, MURO_TICKS, PULIR_TICKS, DEMOLER_TICKS, SUELO_COST, SUELO_TICKS, GRABAR_TICKS, FUEL_TICKS } from "./tuning";
import { CONSTRUIR as T, COSA } from "../../content/construir";
import { tituloSinDatos } from "../../content/voz";
import { storiesOf } from "../lore";
import { sinApoyo, APOYO_PASOS } from "./columnas";
import { erasOf } from "../eras";

export const CONSTRUIR_BLOB = "construir";
/**
 * 2: losas, grabados y el último aviso de enlosar (tramo 2). 3: columnas (`co`) y marcas de columna (`cm`), solo si
 * las hay. El 1 y el 2 se leen igual (sin ellos). 4 (Muros de verdad, parte 5, 2026-12-26): `er`, la era de cada muro y
 * losa [casilla, era] (solo las de era > 0, y solo si hay: una partida sin eras sigue guardando el 3, igual que antes).
 * Un bloque del 1 al 3 con muros o losas les pone la era de la colonia al cargar (la primera vuelta de `cuadrar`): se
 * ven como se veían (la parte 2 los dibujaba con la era de la colonia).
 */
const FORMAT = 3;
const FORMAT_ERAS = 4;
/** Las órdenes del menú (la escalera, el huerto, la hoguera y la acequia tienen las suyas). */
export type ActConstruir = "demoler" | "pulir" | "muro" | "suelo" | "grabar" | "columna";
export const ACTS_CONSTRUIR: readonly ActConstruir[] = ["demoler", "pulir", "muro", "suelo", "grabar", "columna"];

/** De dónde sale el tema de un grabado. */
export const enum TemaDe {
  Vetas = 0,
  Relato = 1,
  Cronica = 2,
}

/** Un grabado sobre una casilla pulida. */
export interface Grabado {
  /** Tipo de casilla al grabarse (si cambia, el grabado se fue con ella). */
  t: number;
  /** El tema: el título del relato, el hecho de la crónica o "" (vetas). */
  tema: string;
  de: TemaDe;
  /** Quién lo grabó (PersonId) y cuándo (tick). */
  autor: number;
  tick: number;
}

/** Lo que hay para demoler en una casilla. */
export interface Demolible {
  tipo: "huerto" | "hoguera" | "escalera" | "acequia" | "obra" | "objeto" | "muro" | "columna" | "losa" | "chimenea" | "cisterna";
  /** Cómo se nombra ("el huerto", "🏺 Vasijas"). */
  cosa: string;
  /** Piedra que vuelve. */
  piedra: number;
  /** Lo que conviene confirmar antes (cama con dueño, huerto sembrado, la única hoguera, la acequia entera). */
  aviso?: string;
  /** Sin nada que desarmar (obra fantasma, acequia sin cavar): se quita al instante. */
  inmediato?: boolean;
  /** Para no marcar dos veces la misma cosa de varias casillas (una obra, una acequia). */
  clave: number;
}

/** Vista previa de una orden sobre un rectángulo (la pantalla confirma si hay avisos y dice las causas). */
export interface PreviaConstruir {
  act: ActConstruir;
  /** Casillas que se marcarían (o cosas que se quitarían al instante). */
  n: number;
  avisos: string[];
  no: string[];
  /** Material del muro o del suelo (el elegido o el más abundante). */
  mat?: number;
}

/** Lo que la tarjeta de la casilla dice del menú: si se puede demoler o pulir (o por qué no) y qué marca tiene. */
export interface ConstruirTile {
  marca: ActConstruir | "excavar" | null;
  demoler: string | null;
  demolerAviso?: string;
  pulir: string | null;
  pulida: boolean;
  /** Si es un muro hecho por la colonia: su material. */
  muro?: string;
  /** Si es una columna: su material (y `muro` no va). */
  columna?: string;
  /** Si es un suelo de losas: su material. */
  losa?: string;
  /** Por qué no se puede grabar, o null si se puede. */
  grabar: string | null;
  /** El grabado de la casilla, ya escrito ("Grabado de Hilda, año 3: «…», un relato de la tradición"). */
  grabado?: string;
}

/** Una entrada de la reserva de piedra para el selector de material. */
export interface PiedraView {
  mat: number;
  name: string;
  n: number;
}

/** Muros, parte 6: una casa de arriba (5 × 5): esquina noroeste, lado de la puerta, la puerta y su adentro (3 × 3, por filas). */
export interface CasaSim {
  x0: number;
  y0: number;
  lado: number;
  puerta: number;
  adentro: number[];
}
/** La puerta de una casa, por lado (0 norte, 1 sur, 2 oeste, 3 este), relativa a la esquina noroeste. */
export const CASA_PUERTAS: readonly (readonly [number, number])[] = [[2, 0], [2, 4], [0, 2], [4, 2]];

const modules = new WeakMap<Sim, Construir>();
export function construirOf(sim: Sim): Construir | undefined {
  return modules.get(sim);
}

const firstName = (n: string | undefined) => (n ?? "Alguien").split(" ")[0];
const half = (n: number) => Math.ceil(n / 2);
/** Un hecho de la crónica como tema de grabado: sin el punto final y, si es largo, cortado en una palabra. */
const recortar = (s: string) => {
  const t = s.trim().replace(/[.。]+$/, "");
  if (t.length <= 70) return t;
  const c = t.slice(0, 70);
  return `${c.slice(0, Math.max(40, c.lastIndexOf(" ")))}…`;
};
/** Bits de `acabadosNivel`. */
export const ACABADO_PULIDA = 1, ACABADO_LOSA = 2, ACABADO_GRABADO = 4;
/** Columnas: hecha (8) y marcada para levantar (16). */
export const ACABADO_COLUMNA = 8, ACABADO_COLUMNA_MARCA = 16;
/** Una columna sostiene un cuadro de 5 × 5: en un rectángulo van cada 5 casillas. */
const COLUMNA_PASO = 2 * APOYO_PASOS + 1;
const PIEDRA_KINDS = new Set(["roca", "mineral", "gema"]);
/** Cada cuánto, como mucho, se anota en el registro un pulido o un muro (no llenar el registro de a casilla). */
const DICHO_CADA = TICKS_PER_DAY / 4;

export class Construir {
  /** Piedra en reserva por material (índice de MATERIAL_DEFS; 0 = piedra suelta). Suma `sim.stock.stone`. */
  readonly piedras = new Int32Array(NUM_MATERIALS);
  /** Material de cada marca de muro pendiente. */
  readonly muroMat = new Map<number, number>();
  /** Muros levantados por la colonia (casillas de roca). */
  readonly muros = new Set<number>();
  /** Columnas levantadas (también están en `muros`). */
  readonly columnas = new Set<number>();
  /** Marcas de muro que son columnas (pendientes). */
  readonly colMarca = new Set<number>();
  /** Casillas pulidas → el tipo de casilla que tenía al pulirse (si cambia, deja de estar pulida). */
  readonly pulidas = new Map<number, number>();
  /** Suelos de losas → [material de antes, material de la losa (0 = piedra suelta)]. */
  readonly losas = new Map<number, [number, number]>();
  /** Grabados sobre casillas pulidas. */
  readonly grabados = new Map<number, Grabado>();
  /**
   * Muros de verdad, parte 5: la era con que se levantó (o se renovó) cada muro y cada losa, solo si es mayor que 0
   * (sin dato = Piedra Viva). La dibuja la vista (`TresFoto.muros`); la renueva `renovar.ts`.
   */
  readonly eraDe = new Map<number, number>();
  /** Un bloque de antes de las eras con muros o losas: la primera vuelta de `cuadrar` les pone la era de la colonia. */
  private erasPorPoner = false;
  /** Sube con cada cambio que la pantalla dibuja (pulidas, muros). */
  version = 0;
  private dichoPulir = -1_000_000;
  private dichoMuro = -1_000_000;
  private dichoSuelo = -1_000_000;

  constructor(private readonly sim: Sim, private readonly st: SystemsState) {}

  // ---------------------------------------------------------------- casas (Muros de verdad, parte 6)

  /** Las casas de arriba deducidas de los muros (caché por versión y número de muros; no se guarda). */
  private casasC: CasaSim[] = [];
  private casasV = -1;
  private casasN = -1;
  private casaIdx = new Map<number, number>();

  /**
   * Muros de verdad, parte 6 ("Vivir en las casas"): las casas de arriba, deducidas de los muros con la misma regla que
   * la vista (`casasArriba` de src/tres/modelos/muros.ts): un anillo de 5 × 5 en el nivel 0 con sus 16 casillas de muro
   * menos una, la del medio de un lado (la puerta), y ningún muro adentro. En orden de casilla (la esquina noroeste).
   * Solo lee: es una función de los muros, así que con caché o sin ella da lo mismo.
   */
  casas(): readonly CasaSim[] {
    if (this.version === this.casasV && this.muros.size === this.casasN) return this.casasC;
    this.casasV = this.version;
    this.casasN = this.muros.size;
    const out: CasaSim[] = [];
    this.casaIdx.clear();
    const m = this.sim.map;
    const W = m.w;
    const esquinas: number[] = [];
    for (const i of this.muros) if (i < W * m.h) esquinas.push(i);
    esquinas.sort((a, b) => a - b);
    for (const i of esquinas) {
      const c = this.casaDesde(i);
      if (!c) continue;
      for (const t of c.adentro) this.casaIdx.set(t, out.length);
      out.push(c);
    }
    this.casasC = out;
    return out;
  }

  /** La casa (entera ahora) cuyo adentro (3 × 3) tiene la casilla `i`, o null. */
  casaEn(i: number): CasaSim | null {
    this.casas();
    const k = this.casaIdx.get(i);
    if (k === undefined) return null;
    const c = this.casasC[k];
    return this.casaEntera(c.x0, c.y0) === c.lado ? c : null;
  }

  /** La casa con la esquina noroeste en el muro `i` (nivel 0), o null. */
  private casaDesde(i: number): CasaSim | null {
    const m = this.sim.map;
    const x0 = i % m.w,
      y0 = Math.floor(i / m.w);
    if (x0 + 4 >= m.w || y0 + 4 >= m.h) return null;
    const lado = this.casaEntera(x0, y0);
    if (lado < 0) return null;
    const adentro: number[] = [];
    for (let y = y0 + 1; y <= y0 + 3; y++) for (let x = x0 + 1; x <= x0 + 3; x++) adentro.push(m.idx(x, y, 0));
    const [px, py] = CASA_PUERTAS[lado];
    return { x0, y0, lado, puerta: m.idx(x0 + px, y0 + py, 0), adentro };
  }

  /** El lado de la puerta (0 norte, 1 sur, 2 oeste, 3 este) si el anillo de (x0, y0) es una casa entera; −1 si no. */
  private casaEntera(x0: number, y0: number): number {
    const m = this.sim.map;
    let falta = -1;
    for (let k = 0; k <= 4; k++)
      for (let s = 0; s < 4; s++) {
        const x = s === 0 || s === 1 ? x0 + k : s === 2 ? x0 : x0 + 4;
        const y = s === 0 ? y0 : s === 1 ? y0 + 4 : y0 + k;
        if ((s >= 2 && (k === 0 || k === 4)) || this.esMuro(m.idx(x, y, 0))) continue;
        const p = CASA_PUERTAS.findIndex(([px, py]) => x0 + px === x && y0 + py === y);
        if (p < 0 || (falta >= 0 && falta !== p)) return -1;
        falta = p;
      }
    if (falta < 0 || !m.walkable(m.idx(x0 + CASA_PUERTAS[falta][0], y0 + CASA_PUERTAS[falta][1], 0))) return -1;
    for (let y = y0 + 1; y <= y0 + 3; y++) for (let x = x0 + 1; x <= x0 + 3; x++) if (this.muros.has(m.idx(x, y, 0))) return -1;
    return falta;
  }

  // ---------------------------------------------------------------- la reserva de piedra por material

  /** Deja la reserva por material igual a `stock.stone` (settleHooks: después de cada tick y de cada orden). */
  cuadrar(): void {
    if (this.erasPorPoner) this.ponerErasViejas();
    const p = this.piedras;
    const s = Math.max(0, Math.floor(this.sim.stock.stone));
    let sum = 0;
    for (let k = 0; k < p.length; k++) sum += p[k];
    let d = s - sum;
    if (d > 0) p[0] += d;
    while (d < 0) {
      // Primero la piedra suelta; luego el material más abundante (empates: el de menor número).
      let k = p[0] > 0 ? 0 : -1;
      if (k < 0) for (let j = 1; j < p.length; j++) if (p[j] > 0 && (k < 0 || p[j] > p[k])) k = j;
      if (k < 0) break;
      const take = Math.min(p[k], -d);
      p[k] -= take;
      d += take;
    }
  }

  /** La era de la colonia (0 sin el módulo de las eras). */
  eraColonia(): number {
    return erasOf(this.sim)?.st.era ?? 0;
  }

  /** La era de la obra de la casilla (muro o losa): con la que se levantó o se renovó. */
  eraObra(i: number): number {
    return this.eraDe.get(i) ?? 0;
  }

  /** Anota la era de la obra de `i` (0: sin dato). */
  ponerEra(i: number, e: number): void {
    if (e > 0) this.eraDe.set(i, e);
    else this.eraDe.delete(i);
  }

  /** Los muros y losas de un bloque de antes de las eras toman la era de la colonia (se ven como se veían). */
  private ponerErasViejas(): void {
    const er = erasOf(this.sim);
    if (!er) return; // las eras se instalan después: espera a la primera vuelta con ellas
    this.erasPorPoner = false;
    const e = er.st.era;
    if (e <= 0) return;
    for (const i of this.muros) if (!this.eraDe.has(i)) this.eraDe.set(i, e);
    for (const i of this.losas.keys()) if (!this.eraDe.has(i)) this.eraDe.set(i, e);
    this.version++;
  }

  /** El material con más piedra (el que el menú propone primero), o 0. */
  masAbundante(): number {
    const p = this.piedras;
    let k = 0;
    for (let j = 1; j < p.length; j++) if (p[j] > p[k]) k = j;
    return k;
  }

  /** La reserva para el selector: lo que hay, de lo más abundante a lo menos. */
  piedrasView(): PiedraView[] {
    const out: PiedraView[] = [];
    for (let k = 0; k < this.piedras.length; k++) if (this.piedras[k] > 0) out.push({ mat: k, name: this.nombreMat(k), n: this.piedras[k] });
    return out.sort((a, b) => b.n - a.n || a.mat - b.mat);
  }

  nombreMat(k: number): string {
    return k === 0 ? T.piedraSuelta : (MATERIAL_DEFS[k]?.name ?? T.piedraSuelta);
  }

  /** Piedra de `mat` ya prometida a muros y losas marcados. */
  private prometida(mat: number): number {
    const m = this.sim.map;
    let n = 0;
    for (const [i, k] of this.muroMat) if (k === mat) n += m.marks[i] === Mark.Muro ? MURO_COST : m.marks[i] === Mark.Suelo ? SUELO_COST : 0;
    return n;
  }

  // ---------------------------------------------------------------- qué se puede hacer en cada casilla

  /** ¿La casilla está pulida (y sigue siendo lo que se pulió)? */
  pulida(i: number): boolean {
    const t = this.pulidas.get(i);
    return t !== undefined && t === this.sim.map.tiles[i];
  }

  /** ¿Es un muro levantado por la colonia (y sigue en pie)? */
  esMuro(i: number): boolean {
    return this.muros.has(i) && this.sim.map.tiles[i] === Tile.Rock;
  }

  /** ¿Es una columna (y sigue en pie)? */
  esColumna(i: number): boolean {
    return this.columnas.has(i) && this.sim.map.tiles[i] === Tile.Rock;
  }

  /** ¿La casilla tiene una marca de columna pendiente? */
  columnaMarcada(i: number): boolean {
    return this.colMarca.has(i) && this.sim.map.marks[i] === Mark.Muro;
  }

  /**
   * Casillas que quedarían sin apoyo (a 2 pasos) si la columna de `i` no estuviera: el aviso de Demoler. Lee solo el
   * cuadro de 9 × 9 alrededor.
   */
  sostiene(i: number): number {
    const m = this.sim.map;
    const W = m.w, H = m.h, plane = W * H;
    const z = Math.floor(i / plane), base = z * plane, li = i - base;
    const apoyo = (k: number) => k !== li && TILE_INFO[m.tiles[base + k]].solid && m.tiles[base + k] !== Tile.Water;
    const g = { w: W, h: H, apoyo };
    const x = li % W, y = (li - x) / W;
    let n = 0;
    for (let dy = -APOYO_PASOS; dy <= APOYO_PASOS; dy++)
      for (let dx = -APOYO_PASOS; dx <= APOYO_PASOS; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        const k = yy * W + xx;
        const t = m.tiles[base + k];
        if (k !== li && t !== Tile.Open && t !== Tile.Farm) continue;
        if (sinApoyo(g, k)) n++;
      }
    return n;
  }

  /** ¿Es un suelo de losas (y sigue siendo suelo)? */
  losa(i: number): boolean {
    return this.losas.has(i) && this.sim.map.tiles[i] === Tile.Open;
  }

  /** El grabado de la casilla, si sigue (la casilla sigue pulida). */
  grabado(i: number): Grabado | undefined {
    const g = this.grabados.get(i);
    return g && g.t === this.sim.map.tiles[i] && this.pulida(i) ? g : undefined;
  }

  /** El grabado escrito para la tarjeta y la calidad del cuarto. */
  grabadoTexto(i: number, corto = false): string | null {
    const g = this.grabado(i);
    if (!g) return null;
    const tema = g.de === TemaDe.Vetas ? T.grabado.vetas : `«${g.tema}»`;
    if (corto) return tema;
    return T.grabado.tarjeta(firstName(this.sim.names[g.autor]), dateOf(g.tick).year, tema, g.de);
  }

  /**
   * Qué hay para demoler en la casilla `i`, o la causa de por qué no. `escalera`: mirar si es el único paso entre dos
   * niveles (recorre el nivel: solo al marcar y al terminar, nunca al validar).
   */
  queDemoler(i: number, escalera = true): Demolible | string {
    const sim = this.sim;
    const m = sim.map;
    const t = m.tiles[i];
    const ob = obrasOf(sim);
    const o = t === Tile.Hearth ? undefined : ob?.obraAt(i);
    if (o && ob) {
      const hecha = o.estado === ObraEstado.Hecha;
      return {
        tipo: "obra",
        cosa: ob.info(i)?.nombre ?? "la obra",
        piedra: 0,
        clave: o.pos,
        ...(hecha ? {} : { inmediato: true }),
        ...(hecha && o.dueno >= 0 ? { aviso: T.aviso.cama(firstName(sim.names[o.dueno])) } : {}),
      };
    }
    const vi = vistaOf(sim);
    if (vi && (vi.tabla === i || vi.objetoEn(i))) {
      const no = vi.mudarObjeto(i, true);
      if (no) return no;
      return { tipo: "objeto", cosa: vi.tarjetaEn(i)?.titulo ?? "el objeto", piedra: 0, clave: i };
    }
    const aq = aguaOf(sim)?.obras.acequiaEn(i);
    if (aq) {
      const r: Demolible = { tipo: "acequia", cosa: COSA.acequia, piedra: 0, clave: aq.primera };
      if (aq.cavadas === 0) r.inmediato = true;
      else if (aq.casillas > 1) r.aviso = T.aviso.acequia(aq.casillas);
      return r;
    }
    // Fase 6b-3 (aire.ts, agua-obras.ts): la chimenea y la cisterna (sin empezar, se quitan al instante).
    const ch = aireOf(sim)?.chimeneaEn(i);
    if (ch) return { tipo: "chimenea", cosa: "la chimenea", piedra: 0, clave: i, ...(ch.hecha === 0 ? { inmediato: true } : {}) };
    const ci = aguaOf(sim)?.obras.cisternaEn(i);
    if (ci) return { tipo: "cisterna", cosa: "la cisterna", piedra: 0, clave: i, ...(ci.hecha ? {} : { inmediato: true }) };
    if (t === Tile.Hearth) {
      const sa = stoneAgeOf(sim);
      const r: Demolible = { tipo: "hoguera", cosa: COSA.hoguera, piedra: half(HEARTH_COST), clave: i };
      if (sa && sa.hearthPos.length === 1) r.aviso = T.aviso.unicaHoguera;
      return r;
    }
    if (t === Tile.Farm) {
      const r: Demolible = { tipo: "huerto", cosa: COSA.huerto, piedra: half(FARM_COST), clave: i };
      if (huertosOf(sim)?.cosechaEn(i)) r.aviso = T.aviso.cosecha;
      return r;
    }
    if (t === Tile.Stair) {
      const no = escalera ? this.unicoPaso(i) : null;
      return no ?? { tipo: "escalera", cosa: COSA.escalera, piedra: 0, clave: i };
    }
    if (this.esColumna(i)) {
      const r: Demolible = { tipo: "columna", cosa: COSA.columna, piedra: half(MURO_COST), clave: i };
      const n = this.sostiene(i);
      if (n > 0) r.aviso = T.aviso.columna(n);
      return r;
    }
    if (this.esMuro(i)) return { tipo: "muro", cosa: COSA.muro, piedra: half(MURO_COST), clave: i };
    if (this.losa(i)) {
      const r: Demolible = { tipo: "losa", cosa: COSA.losa, piedra: half(SUELO_COST), clave: i };
      if (this.grabado(i)) r.aviso = T.aviso.grabado;
      return r;
    }
    if (TILE_INFO[t].solid && TILE_INFO[t].digTime > 0) return T.no.roca;
    return T.no.nada;
  }

  /** Si la escalera de `i` es el único paso entre dos niveles (sin contar las marcadas para demoler), la causa. */
  private unicoPaso(i: number): string | null {
    const m = this.sim.map;
    const plane = m.w * m.h;
    const z = Math.floor(i / plane);
    const xy = i - z * plane;
    const tiles = m.tiles,
      marks = m.marks;
    const pares: number[] = [];
    if (z > 0 && tiles[i - plane] === Tile.Stair) pares.push(z - 1);
    if (z + 1 < m.d && tiles[i + plane] === Tile.Stair) pares.push(z);
    for (const a of pares) {
      const base = a * plane;
      let otro = false;
      for (let k = 0; k < plane && !otro; k++) {
        if (k === xy) continue;
        const u = base + k;
        if (tiles[u] === Tile.Stair && tiles[u + plane] === Tile.Stair && marks[u] !== Mark.Quitar && marks[u + plane] !== Mark.Quitar) otro = true;
      }
      if (!otro) return a === 0 ? T.no.escaleraSup(1) : T.no.escalera(a, a + 1);
    }
    return null;
  }

  /** Por qué no se puede pulir la casilla, o null si se puede. */
  quePulir(i: number): string | null {
    const sim = this.sim;
    const m = sim.map;
    if (sim.saber && !sim.saber.has("piedra_pulida")) return T.no.pulirSaber;
    if (m.zOf(i) === 0) return T.no.pulirArriba;
    if (this.pulida(i)) return T.no.pulida;
    const t = m.tiles[i];
    if (t === Tile.Rock || t === Tile.Ore) {
      const W = m.w,
        x = m.xOf(i),
        y = m.yOf(i);
      if ((x > 0 && m.walkable(i - 1)) || (x < W - 1 && m.walkable(i + 1)) || (y > 0 && m.walkable(i - W)) || (y < m.h - 1 && m.walkable(i + W))) return null;
      return T.no.pulirLlegar;
    }
    if (t === Tile.Open && (this.losa(i) || PIEDRA_KINDS.has(MATERIAL_DEFS[m.mats[i]]?.kind ?? ""))) return null;
    return T.no.pulirQue;
  }

  /** Por qué no se puede enlosar la casilla (sin mirar el material), o null. */
  queSuelo(i: number): string | null {
    const sim = this.sim;
    const m = sim.map;
    if (m.tiles[i] !== Tile.Open || obrasOf(sim)?.obraAt(i) || vistaOf(sim)?.ocupa(i) || aguaOf(sim)?.obras.acequiaEn(i)) return T.no.sueloQue;
    if (this.losa(i)) return T.no.enlosado;
    const id = this.st.jobs.jobAt[i];
    if (id >= 0 && this.st.jobs.kind[id] !== Mark.Suelo) return T.no.sueloQue;
    return null;
  }

  /** Por qué no se puede grabar la casilla, o null. */
  queGrabar(i: number): string | null {
    if (!this.pulida(i)) return T.no.grabarPulir;
    if (this.grabado(i)) return T.no.grabado;
    return null;
  }

  /** Por qué no puede ir un muro en la casilla (sin mirar el material), o null. */
  queMuro(i: number): string | null {
    const sim = this.sim;
    const m = sim.map;
    if (m.tiles[i] !== Tile.Open || obrasOf(sim)?.obraAt(i) || vistaOf(sim)?.ocupa(i) || aguaOf(sim)?.obras.acequiaEn(i)) return T.no.muroSuelo;
    const id = this.st.jobs.jobAt[i];
    if (id >= 0 && this.st.jobs.kind[id] !== Mark.Muro) return T.no.muroSuelo;
    return null;
  }

  /**
   * Por qué no puede ir una columna en la casilla (sin mirar el material), o null: lo del muro y además suelta (sus 8
   * vecinas, suelo caminable sin otra columna hecha ni marcada).
   */
  queColumna(i: number): string | null {
    const no = this.queMuro(i);
    if (no) return T.no.columnaSuelo;
    const m = this.sim.map;
    const W = m.w, H = m.h;
    const x = m.xOf(i), y = m.yOf(i);
    if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) return T.no.columnaSuelta;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const j = i + dy * W + dx;
        if (!m.walkable(j) || m.tiles[j] === Tile.Stair || this.columnaMarcada(j)) return T.no.columnaSuelta;
      }
    return null;
  }

  /**
   * La colonia pone una columna sola (systems/cava.ts): marca de muro con el material más abundante que alcance,
   * anotada como columna. Devuelve false si no va ahí o no hay piedra (sin prometer la de otras marcas).
   */
  ponerColumna(i: number): boolean {
    if (this.sim.map.marks[i] !== Mark.None || this.queColumna(i)) return false;
    let k = -1;
    for (let j = 0; j < this.piedras.length; j++) if (this.piedras[j] - this.prometida(j) >= MURO_COST && (k < 0 || this.piedras[j] > this.piedras[k])) k = j;
    if (k < 0) return false;
    this.sim.map.setMark(i, Mark.Muro);
    this.muroMat.set(i, k);
    this.colMarca.add(i);
    this.version++;
    return true;
  }

  /** Piedra que alcanza para columnas sin tocar lo prometido (la cava no marca lo que no puede pagar). */
  piedraParaColumnas(): number {
    let n = 0;
    for (let j = 0; j < this.piedras.length; j++) n += Math.max(0, Math.floor((this.piedras[j] - this.prometida(j)) / MURO_COST));
    return n;
  }

  /** Validación barata de las marcas del menú (validMark): ¿sigue habiendo algo que hacer? */
  markOk(i: number, mark: number): boolean {
    const sim = this.sim;
    const m = sim.map;
    const t = m.tiles[i];
    if (mark === Mark.Quitar) {
      if (t === Tile.Hearth || t === Tile.Farm || t === Tile.Stair) return true;
      if (obrasOf(sim)?.obraAt(i)) return true;
      const vi = vistaOf(sim);
      if (vi && (vi.tabla === i || vi.objetoEn(i))) return true;
      return this.losa(i) || !!aguaOf(sim)?.obras.acequiaEn(i) || !!aireOf(sim)?.chimeneaEn(i) || !!aguaOf(sim)?.obras.cisternaEn(i);
    }
    if (mark === Mark.Pulir) return !this.pulida(i) && (t === Tile.Rock || t === Tile.Ore || t === Tile.Open);
    if (mark === Mark.Muro) return t === Tile.Open && this.muroMat.has(i);
    if (mark === Mark.Suelo) return t === Tile.Open && this.muroMat.has(i) && !this.losa(i);
    if (mark === Mark.Grabar) return this.pulida(i) && !this.grabado(i);
    return false;
  }

  /** Lo que la tarjeta de la casilla dice del menú. */
  tile(i: number): ConstruirTile {
    const m = this.sim.map;
    const mk = m.marks[i];
    const marca =
      mk === Mark.Quitar ? "demoler"
      : mk === Mark.Pulir ? "pulir"
      : mk === Mark.Muro ? (this.colMarca.has(i) ? "columna" : "muro")
      : mk === Mark.Suelo ? "suelo"
      : mk === Mark.Grabar ? "grabar"
      : mk === Mark.Dig && this.esMuro(i) ? "excavar"
      : null;
    const d = this.queDemoler(i);
    const out: ConstruirTile = { marca, demoler: typeof d === "string" ? d : null, pulir: this.quePulir(i), pulida: this.pulida(i), grabar: this.queGrabar(i) };
    if (typeof d !== "string" && d.aviso) out.demolerAviso = d.aviso;
    if (this.esColumna(i)) out.columna = this.nombreMat(m.mats[i]);
    else if (this.esMuro(i)) out.muro = this.nombreMat(m.mats[i]);
    if (this.losa(i)) out.losa = this.nombreMat(this.losas.get(i)![1]);
    const g = this.grabadoTexto(i);
    if (g) out.grabado = g;
    return out;
  }

  // ---------------------------------------------------------------- órdenes

  /**
   * Una orden sobre el rectángulo (o su vista previa, con `aplicar` en false: no cambia nada). Demoler marca cada cosa
   * una vez (una obra o una acequia de varias casillas, en una); Pulir y Grabar, cada casilla que se puede; Muro y
   * Suelo, las que alcance el material (`mat`, o el más abundante).
   */
  orden(act: ActConstruir, x0: number, y0: number, x1: number, y1: number, z: number, mat: number | undefined, aplicar: boolean): PreviaConstruir {
    const sim = this.sim;
    const m = sim.map;
    const out: PreviaConstruir = { act, n: 0, avisos: [], no: [] };
    const di = (arr: string[], s: string) => {
      if (arr.length < 3 && !arr.includes(s)) arr.push(s);
    };
    if (!Number.isInteger(z) || z < 0 || z >= m.d) return out;
    const xa = Math.max(0, Math.min(x0, x1)),
      xb = Math.min(m.w - 1, Math.max(x0, x1)),
      ya = Math.max(0, Math.min(y0, y1)),
      yb = Math.min(m.h - 1, Math.max(y0, y1));
    let alcanza = 0;
    const conMat = act === "muro" || act === "suelo" || act === "columna";
    const costo = act === "suelo" ? SUELO_COST : MURO_COST;
    const sinMat = (k: number) => (act === "suelo" ? T.no.sueloMaterial(this.nombreMat(k)) : T.no.muroMaterial(this.nombreMat(k), MURO_COST));
    if (conMat) {
      const k = mat !== undefined && Number.isInteger(mat) && mat >= 0 && mat < NUM_MATERIALS ? mat : this.masAbundante();
      out.mat = k;
      alcanza = Math.floor((this.piedras[k] - this.prometida(k)) / costo);
      if (alcanza <= 0) {
        di(out.no, this.piedras[k] <= 0 && sim.stock.stone <= 0 ? (act === "suelo" ? T.no.sueloPiedra : T.no.muroPiedra) : sinMat(k));
        return out;
      }
    }
    if (act === "columna") {
      // Un toque: una columna. Un rectángulo: una rejilla cada COLUMNA_PASO (cada una sostiene 5 × 5), centrada.
      const rejilla = (a: number, b: number): number[] => {
        if (b - a < COLUMNA_PASO) return [(a + b) >> 1];
        const out: number[] = [];
        for (let p = a + APOYO_PASOS; p <= b; p += COLUMNA_PASO) {
          const q = Math.min(p, b - APOYO_PASOS);
          if (!out.includes(q)) out.push(q);
        }
        return out;
      };
      for (const y of rejilla(ya, yb))
        for (const x of rejilla(xa, xb)) {
          const i = m.idx(x, y, z);
          if (m.marks[i] === Mark.Muro && this.colMarca.has(i)) continue;
          const no = m.marks[i] !== Mark.None ? T.no.otraMarca : this.queColumna(i);
          if (no) {
            di(out.no, no);
            continue;
          }
          if (alcanza <= 0) {
            di(out.no, sinMat(out.mat!));
            continue;
          }
          alcanza--;
          out.n++;
          if (aplicar) {
            m.setMark(i, Mark.Muro);
            this.muroMat.set(i, out.mat!);
            this.colMarca.add(i);
            this.version++;
          }
        }
      return out;
    }
    const vistas = new Set<number>();
    for (let y = ya; y <= yb; y++)
      for (let x = xa; x <= xb; x++) {
        const i = m.idx(x, y, z);
        const mk = m.marks[i];
        if (act === "demoler") {
          if (mk === Mark.Quitar) continue;
          const r = this.queDemoler(i);
          if (typeof r === "string") {
            if (r !== T.no.nada) di(out.no, r);
            continue;
          }
          if (vistas.has(r.clave)) continue;
          vistas.add(r.clave);
          const deMuro = r.tipo === "muro" || r.tipo === "columna";
          if (deMuro && mk === Mark.Dig) continue;
          if (mk !== Mark.None && !deMuro) {
            di(out.no, T.no.otraMarca);
            continue;
          }
          out.n++;
          if (r.aviso) di(out.avisos, r.aviso);
          if (!aplicar) continue;
          if (deMuro) m.setMark(i, Mark.Dig);
          else if (r.inmediato) {
            if (r.tipo === "obra") obrasOf(sim)?.quitar(i);
            else if (r.tipo === "acequia") aguaOf(sim)?.obras.quitarAcequia(i);
            else if (r.tipo === "chimenea") aireOf(sim)?.quitar(i);
            else if (r.tipo === "cisterna") aguaOf(sim)?.obras.quitarCisterna(i);
          } else {
            m.setMark(i, Mark.Quitar);
            // Lo que se hacía encima (sembrar, juntar tallos) se suelta: la casilla se va.
            const id = this.st.jobs.jobAt[i];
            if (id >= 0 && (isFarmJob(this.st.jobs.kind[id]) || this.st.jobs.kind[id] === JOB_FUEL)) cancelJob(sim, this.st, id);
          }
        } else if (act === "grabar") {
          if (mk === Mark.Grabar) continue;
          const no = this.queGrabar(i);
          if (no) {
            // En un arrastre grande, lo que no está pulido no merece aviso salvo que nada lo esté.
            if (no !== T.no.grabarPulir || xa === xb) di(out.no, no);
            continue;
          }
          if (mk !== Mark.None) {
            di(out.no, T.no.otraMarca);
            continue;
          }
          out.n++;
          if (aplicar) m.setMark(i, Mark.Grabar);
        } else if (act === "pulir") {
          if (mk === Mark.Pulir) continue;
          const no = this.quePulir(i);
          if (no) {
            // Lo que no es piedra (agua, tierra) no merece aviso en un arrastre grande: solo las causas de peso.
            if (no !== T.no.pulirQue || xa === xb) di(out.no, no);
            if (no === T.no.pulirSaber) return out;
            continue;
          }
          if (mk !== Mark.None) {
            di(out.no, T.no.otraMarca);
            continue;
          }
          out.n++;
          if (aplicar) m.setMark(i, Mark.Pulir);
        } else {
          const marca = act === "muro" ? Mark.Muro : Mark.Suelo;
          if (mk === marca) continue;
          const no = mk !== Mark.None ? T.no.otraMarca : act === "muro" ? this.queMuro(i) : this.queSuelo(i);
          if (no) {
            // Suelo en un arrastre grande: lo ya enlosado o con algo encima no merece aviso.
            if (act === "muro" || xa === xb || no === T.no.otraMarca) di(out.no, no);
            continue;
          }
          if (alcanza <= 0) {
            di(out.no, sinMat(out.mat!));
            continue;
          }
          alcanza--;
          out.n++;
          if (aplicar) {
            m.setMark(i, marca);
            this.muroMat.set(i, out.mat!);
          }
        }
      }
    if (act === "grabar" && out.n === 0 && out.no.length === 0) out.no.push(T.no.grabarPulir);
    if (act === "suelo" && out.n === 0 && out.no.length === 0) out.no.push(T.no.sueloQue);
    return out;
  }

  // ---------------------------------------------------------------- trabajos terminados

  private nombre(a: number): string {
    return firstName(this.sim.names[this.sim.agents.nameId[a]]);
  }

  /** Demoler terminado en `i` por el colono `a` (el trabajo ya salió del tablero). */
  demolido(i: number, a: number): void {
    const sim = this.sim;
    const m = sim.map;
    if (m.marks[i] === Mark.Quitar) m.clearMark(i);
    const r = this.queDemoler(i);
    if (typeof r === "string") {
      if (m.tiles[i] === Tile.Stair) sim.say(T.hecho.escaleraNo);
      return;
    }
    const quien = this.nombre(a);
    switch (r.tipo) {
      case "obra":
        obrasOf(sim)?.quitar(i); // dice lo suyo ("Quitaron el jergón…") y devuelve sus tallos
        break;
      case "objeto":
        if (vistaOf(sim)?.mudarObjeto(i, false) === null) sim.say(T.hecho.mudo(quien, r.cosa));
        break;
      case "acequia":
        aguaOf(sim)?.obras.quitarAcequia(i);
        break;
      case "chimenea":
        aireOf(sim)?.quitar(i);
        break;
      case "cisterna":
        aguaOf(sim)?.obras.quitarCisterna(i);
        break;
      case "hoguera": {
        const sa = stoneAgeOf(sim);
        m.setTile(i, Tile.Open);
        const h = sa ? sa.hearthPos.indexOf(i) : -1;
        // Lo que le quedaba de fuego vuelve al almacén como tallos a medio quemar (cada uno, FUEL_TICKS de fuego).
        let tallos = 0;
        if (sa && h >= 0) {
          tallos = Math.ceil(Math.max(0, sa.hearthFuel[h]) / FUEL_TICKS);
          sa.fuel += tallos;
          sa.hearthPos.splice(h, 1);
          sa.hearthFuel.splice(h, 1);
        }
        sim.stock.stone += r.piedra;
        sim.say(T.hecho.demolio(quien, r.cosa, r.piedra, tallos));
        break;
      }
      case "losa": {
        const [antes, mat] = this.losas.get(i)!;
        this.losas.delete(i);
        this.eraDe.delete(i);
        this.pulidas.delete(i);
        this.grabados.delete(i);
        m.setMat(i, antes);
        // La piedra vuelve con su material (y la reserva por material sigue cuadrando con stock.stone).
        this.piedras[mat] += r.piedra;
        sim.stock.stone += r.piedra;
        this.version++;
        sim.say(T.hecho.demolio(quien, r.cosa, r.piedra));
        break;
      }
      case "huerto":
      case "escalera":
        m.setTile(i, Tile.Open);
        sim.stock.stone += r.piedra;
        sim.say(T.hecho.demolio(quien, r.cosa, r.piedra));
        break;
      case "muro":
      case "columna":
        break; // un muro (o una columna) se demuele con la marca de Excavar (completeJob)
    }
    sim.people?.addThought(sim.agents.nameId[a], "termino_trabajo");
  }

  /** Pulido terminado en `i`. */
  pulido(i: number, a: number): void {
    const sim = this.sim;
    const m = sim.map;
    if (m.marks[i] === Mark.Pulir) m.clearMark(i);
    if (this.quePulir(i)) return;
    this.pulidas.set(i, m.tiles[i]);
    this.version++;
    if (sim.tick - this.dichoPulir >= DICHO_CADA) {
      this.dichoPulir = sim.tick;
      sim.say(T.hecho.pulio(this.nombre(a), TILE_INFO[m.tiles[i]].solid ? "una pared" : "el suelo"));
    }
    sim.people?.addThought(sim.agents.nameId[a], "termino_trabajo");
  }

  /** Losa terminada en `i` por `a`. */
  enlosado(i: number, a: number): void {
    const sim = this.sim;
    const m = sim.map;
    if (m.marks[i] === Mark.Suelo) m.clearMark(i);
    const mat = this.muroMat.get(i) ?? this.masAbundante();
    this.muroMat.delete(i);
    if (this.queSuelo(i)) return;
    if (this.piedras[mat] < SUELO_COST || sim.stock.stone < SUELO_COST) {
      sim.say(T.hecho.faltoSuelo(this.nombreMat(mat)));
      return;
    }
    this.piedras[mat] -= SUELO_COST;
    sim.stock.stone -= SUELO_COST;
    this.losas.set(i, [m.mats[i], mat]);
    this.ponerEra(i, this.eraColonia());
    if (mat > 0) m.setMat(i, mat);
    // La losa nueva tapa lo que había: si el suelo estaba pulido o grabado, ya no.
    this.pulidas.delete(i);
    this.grabados.delete(i);
    this.version++;
    if (sim.tick - this.dichoSuelo >= DICHO_CADA) {
      this.dichoSuelo = sim.tick;
      sim.say(T.hecho.suelo(this.nombre(a), this.nombreMat(mat)));
    }
    sim.people?.addThought(sim.agents.nameId[a], "termino_trabajo");
  }

  /**
   * El tema de un grabado: uno de los tres relatos que `a` sabe con más fidelidad (la tradición) o uno de los tres
   * hechos notables más nuevos de la crónica, sorteado con el flujo "grabar". Sin ninguno, vetas y espirales.
   */
  private tema(a: number): { tema: string; de: TemaDe } {
    const sim = this.sim;
    const rel = storiesOf(sim, sim.agents.nameId[a]).slice(0, 3);
    const cr = sim.cronica?.facts({ minImportance: 2, limit: 3, city: 0 }) ?? [];
    const n = rel.length + cr.length;
    if (n === 0) return { tema: "", de: TemaDe.Vetas };
    const k = sim.stream("grabar").int(n);
    if (k < rel.length) return { tema: rel[k].titulo, de: TemaDe.Relato };
    return { tema: recortar(cr[k - rel.length].text.text), de: TemaDe.Cronica };
  }

  /** Grabado terminado en `i` por `a`. */
  grabadoHecho(i: number, a: number): void {
    const sim = this.sim;
    const m = sim.map;
    if (m.marks[i] === Mark.Grabar) m.clearMark(i);
    if (this.queGrabar(i)) return;
    const { tema, de } = this.tema(a);
    this.grabados.set(i, { t: m.tiles[i], tema, de, autor: sim.agents.nameId[a], tick: sim.tick });
    this.version++;
    sim.say(T.hecho.grabo(this.nombre(a), TILE_INFO[m.tiles[i]].solid ? "la pared" : "el suelo", de === TemaDe.Vetas ? T.grabado.vetas : `«${tituloSinDatos(tema)}»`));
    sim.people?.addThought(sim.agents.nameId[a], "termino_trabajo");
  }

  /** Muro terminado en `i` por `a` (parado en una vecina). */
  levantado(i: number, a: number): void {
    const sim = this.sim;
    const m = sim.map;
    if (m.marks[i] === Mark.Muro) m.clearMark(i);
    const mat = this.muroMat.get(i) ?? this.masAbundante();
    this.muroMat.delete(i);
    const col = this.colMarca.delete(i);
    if (this.queMuro(i)) return;
    // La columna va suelta: si mientras tanto quedó pegada a otra o a la pared, no se levanta (cortaría un paso).
    if (col && this.queColumna(i)) {
      sim.say(T.hecho.columnaNo);
      return;
    }
    if (this.piedras[mat] < MURO_COST || sim.stock.stone < MURO_COST) {
      sim.say(T.hecho.faltoMaterial(this.nombreMat(mat)));
      return;
    }
    // Quien esté parado ahí se corre a donde está el que levanta el muro (nadie queda adentro de la piedra).
    const ag = sim.agents;
    const ex = this.st.extra;
    for (let b = 0; b < ag.count; b++)
      if (ag.pos[b] === i && ag.tier[b] !== Tier.Free) {
        ag.pos[b] = ag.pos[a];
        if (b < ex.capacity) ex.clearPath(b);
      }
    this.piedras[mat] -= MURO_COST;
    sim.stock.stone -= MURO_COST;
    m.setTile(i, Tile.Rock);
    m.setMat(i, mat);
    this.muros.add(i);
    this.ponerEra(i, this.eraColonia());
    if (col) this.columnas.add(i);
    this.pulidas.delete(i);
    this.grabados.delete(i);
    this.losas.delete(i);
    this.version++;
    if (sim.tick - this.dichoMuro >= DICHO_CADA) {
      this.dichoMuro = sim.tick;
      sim.say(col ? T.hecho.columna(this.nombre(a), this.nombreMat(mat)) : T.hecho.muro(this.nombre(a), this.nombreMat(mat)));
    }
    sim.people?.addThought(ag.nameId[a], "termino_trabajo");
  }

  /** Se excavó la casilla `i` (sólida, de tipo `tile` y material `mat`): la roca entra en la reserva con su material. */
  excavado(tile: number, i: number, mat: number): void {
    if (tile === Tile.Rock) this.piedras[mat > 0 && mat < NUM_MATERIALS && MATERIAL_DEFS[mat].kind === "roca" ? mat : 0]++;
    this.columnas.delete(i);
    this.eraDe.delete(i);
    const a = this.muros.delete(i),
      b = this.pulidas.delete(i),
      c = this.grabados.delete(i);
    if (a || b || c) this.version++;
  }

  /** La guerra, parte 4: un muro que rompió una hueste (ya es suelo): se olvida como muro, sin piedra para la reserva. */
  derribado(i: number): void {
    this.columnas.delete(i);
    this.eraDe.delete(i);
    if (this.muros.delete(i)) this.version++;
  }

  /** Una vez por día: olvida los muros y pulidos que ya no están (un derrumbe, el agua) y las marcas de muro canceladas. */
  podar(): void {
    const m = this.sim.map;
    let cambio = false;
    for (const i of [...this.muros]) if (m.tiles[i] !== Tile.Rock) cambio = this.muros.delete(i) || cambio;
    for (const i of [...this.columnas]) if (!this.muros.has(i)) cambio = this.columnas.delete(i) || cambio;
    for (const i of [...this.colMarca]) if (m.marks[i] !== Mark.Muro) cambio = this.colMarca.delete(i) || cambio;
    for (const [i, t] of [...this.pulidas]) if (m.tiles[i] !== t) cambio = this.pulidas.delete(i) || cambio;
    for (const i of [...this.losas.keys()]) if (m.tiles[i] !== Tile.Open) cambio = this.losas.delete(i) || cambio;
    for (const i of [...this.grabados.keys()]) if (!this.grabado(i)) cambio = this.grabados.delete(i) || cambio;
    for (const i of [...this.eraDe.keys()]) if (!this.muros.has(i) && !this.losas.has(i)) cambio = this.eraDe.delete(i) || cambio;
    for (const i of [...this.muroMat.keys()]) if (m.marks[i] !== Mark.Muro && m.marks[i] !== Mark.Suelo) this.muroMat.delete(i);
    if (cambio) this.version++;
  }

  /**
   * Los acabados del nivel z para la foto, de a cuatro: x, y, qué tiene (ACABADO_PULIDA | ACABADO_LOSA |
   * ACABADO_GRABADO) y el material de la losa (0 si no hay).
   */
  acabadosNivel(z: number): Int16Array {
    const m = this.sim.map;
    const f = new Map<number, number>();
    const add = (i: number, b: number) => {
      if (m.zOf(i) === z) f.set(i, (f.get(i) ?? 0) | b);
    };
    for (const [i, t] of this.pulidas) if (m.tiles[i] === t) add(i, ACABADO_PULIDA);
    for (const i of this.losas.keys()) if (this.losa(i)) add(i, ACABADO_LOSA);
    for (const i of this.grabados.keys()) if (this.grabado(i)) add(i, ACABADO_GRABADO);
    for (const i of this.columnas) if (this.esColumna(i)) add(i, ACABADO_COLUMNA);
    for (const i of this.colMarca) if (this.columnaMarcada(i)) add(i, ACABADO_COLUMNA_MARCA);
    const out = new Int16Array(f.size * 4);
    let k = 0;
    for (const [i, b] of f) {
      out[k++] = m.xOf(i);
      out[k++] = m.yOf(i);
      out[k++] = b;
      out[k++] = b & ACABADO_LOSA ? this.losas.get(i)![1] : b & ACABADO_COLUMNA ? m.mats[i] : 0;
    }
    return out;
  }

  // ---------------------------------------------------------------- guardado

  serialize(): ArrayBuffer {
    const p: number[][] = [];
    for (let k = 0; k < this.piedras.length; k++) if (this.piedras[k] > 0) p.push([k, this.piedras[k]]);
    const o = {
      v: FORMAT,
      p,
      mm: [...this.muroMat],
      mu: [...this.muros],
      pu: [...this.pulidas],
      lo: [...this.losas].map(([i, [o, k]]) => [i, o, k]),
      gr: [...this.grabados].map(([i, g]) => [i, g.t, g.tema, g.de, g.autor, g.tick]),
      dp: this.dichoPulir,
      dm: this.dichoMuro,
      ds: this.dichoSuelo,
      // FORMAT 3: solo si hay (una partida sin columnas guarda lo mismo que antes, salvo el número de formato).
      ...(this.columnas.size ? { co: [...this.columnas] } : {}),
      ...(this.colMarca.size ? { cm: [...this.colMarca] } : {}),
      // FORMAT 4: solo si hay eras (el número va en su lugar, el primero).
      ...(this.eraDe.size ? { v: FORMAT_ERAS, er: [...this.eraDe] } : {}),
    };
    return new TextEncoder().encode(JSON.stringify(o)).buffer as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const o = parseConstruirBlob(buf);
    if (!o) return;
    const size = this.sim.map.size;
    const okI = (i: unknown): i is number => Number.isInteger(i) && (i as number) >= 0 && (i as number) < size;
    for (const [k, n] of o.p ?? []) if (Number.isInteger(k) && k >= 0 && k < NUM_MATERIALS && Number.isInteger(n) && n > 0) this.piedras[k] = n;
    for (const [i, k] of o.mm ?? []) if (okI(i) && Number.isInteger(k) && k >= 0 && k < NUM_MATERIALS) this.muroMat.set(i, k);
    for (const i of o.mu ?? []) if (okI(i)) this.muros.add(i);
    for (const i of o.co ?? []) if (okI(i)) this.columnas.add(i);
    for (const i of o.cm ?? []) if (okI(i)) this.colMarca.add(i);
    for (const [i, t] of o.pu ?? []) if (okI(i) && Number.isInteger(t)) this.pulidas.set(i, t);
    const okM = (k: unknown) => Number.isInteger(k) && (k as number) >= 0 && (k as number) < NUM_MATERIALS;
    for (const [i, a, k] of o.lo ?? []) if (okI(i) && okM(a) && okM(k)) this.losas.set(i, [a, k]);
    for (const [i, t, tema, de, autor, tick] of o.gr ?? [])
      if (okI(i) && Number.isInteger(t) && typeof tema === "string" && (de === 0 || de === 1 || de === 2) && Number.isInteger(autor) && Number.isInteger(tick))
        this.grabados.set(i, { t, tema, de, autor, tick });
    for (const [i, e] of o.er ?? []) if (okI(i) && Number.isInteger(e) && e > 0 && e < 64) this.eraDe.set(i, e);
    // Antes de las eras (FORMAT 1 a 3): los muros y losas toman la era de la colonia en la primera vuelta de `cuadrar`.
    if (o.v < FORMAT_ERAS && (this.muros.size || this.losas.size)) this.erasPorPoner = true;
    if (Number.isInteger(o.dp)) this.dichoPulir = o.dp!;
    if (Number.isInteger(o.dm)) this.dichoMuro = o.dm!;
    if (Number.isInteger(o.ds)) this.dichoSuelo = o.ds!;
  }
}

interface SavedConstruir {
  v: number;
  p?: [number, number][];
  mm?: [number, number][];
  mu?: number[];
  pu?: [number, number][];
  lo?: [number, number, number][];
  gr?: [number, number, string, number, number, number][];
  dp?: number;
  dm?: number;
  ds?: number;
  co?: number[];
  cm?: number[];
  er?: [number, number][];
}

/** Lee el bloque (lanza si está dañado); null si es de un formato que no se conoce (empieza de cero). */
export function parseConstruirBlob(buf: ArrayBuffer): SavedConstruir | null {
  const o = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as SavedConstruir;
  if (!o || typeof o !== "object") throw new Error("bloque construir dañado");
  return o.v === FORMAT_ERAS || o.v === FORMAT || o.v === 2 || o.v === 1 ? o : null;
}

/** Instala el menú 🔨: después de obras, vista, huertos, agua y la elaboración (encadena el digHook al final). */
export function installConstruir(sim: Sim, st: SystemsState): Construir {
  const c = new Construir(sim, st);
  modules.set(sim, c);
  const blob = sim.restoreBlobs?.[CONSTRUIR_BLOB];
  if (blob) {
    c.restore(blob);
    delete sim.restoreBlobs![CONSTRUIR_BLOB];
  }
  st.markOk = (i, mk) => c.markOk(i, mk);
  // Todas las órdenes del menú las toma también la cuadrilla N1 (n1: true).
  st.jobs.custom[Mark.Quitar] = { ticks: DEMOLER_TICKS, complete: (_id, t, a) => c.demolido(t, a), label: T.label.demoler, n1: true };
  st.jobs.custom[Mark.Pulir] = { ticks: PULIR_TICKS, complete: (_id, t, a) => c.pulido(t, a), label: T.label.pulir, n1: true };
  st.jobs.custom[Mark.Muro] = { ticks: MURO_TICKS, complete: (_id, t, a) => c.levantado(t, a), label: T.label.muro, n1: true };
  st.jobs.custom[Mark.Suelo] = { ticks: SUELO_TICKS, complete: (_id, t, a) => c.enlosado(t, a), label: T.label.suelo, n1: true };
  st.jobs.custom[Mark.Grabar] = { ticks: GRABAR_TICKS, complete: (_id, t, a) => c.grabadoHecho(t, a), label: T.label.grabar, n1: true };
  const prev = st.digHook;
  st.digHook = (t, a, i, mat) => {
    prev?.(t, a, i, mat);
    c.excavado(t, i, mat);
  };
  const ob = obrasOf(sim);
  if (ob) {
    ob.pulidoHook = (i) => c.pulida(i);
    ob.losaHook = (i) => c.losa(i);
    ob.grabadoHook = (i) => c.grabadoTexto(i, true);
    // Muros, parte 6: las casas de arriba (una familia duerme en cada una).
    ob.casaHook = (i) => c.casaEn(i);
    ob.casasHook = () => c.casas();
  }
  sim.onCommand("construir", (_s, cmd: Command) => {
    if (cmd.type !== "construir" || !ACTS_CONSTRUIR.includes(cmd.act)) return;
    c.orden(cmd.act, cmd.x0, cmd.y0, cmd.x1, cmd.y1, cmd.z, cmd.mat, true);
  });
  sim.settleHooks.push(() => c.cuadrar());
  sim.addSystem({ name: "construir", period: TICKS_PER_DAY, offset: 13, run: () => c.podar() });
  sim.saveHooks.set(CONSTRUIR_BLOB, () => c.serialize());
  c.cuadrar();
  return c;
}
