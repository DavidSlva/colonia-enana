/**
 * Fase 6c-3, el motor del mapa hondo y ancho: "el fondo se abre al bajar" (docs/diseno.md, "Mapas grandes: bloques que
 * duermen", reglas 2 y 8, y "Tamaño por era y lo que cuesta"; decisión "Fase 6c-3, tajada 2: el fondo se abre al bajar"
 * en docs/decisiones.md). Cimientos 7 y 11.
 *
 * Cuando una escalera llega al último nivel abierto del mapa y la era lo permite (`topesDeEra(era).niveles` de
 * `TOPES_POR_ERA`, edades/api.ts), se abren FONDO_PASO niveles más (o los que deje la era). Los niveles nuevos salen del
 * generador por capa de 10f (`generarBloqueHondo`, worldgen-hondo.ts), un bloque de 16 × 16 × 1 tras otro y nunca más
 * de BLOQUES_POR_TICK por tick, en un búfer aparte que la partida no ve; al terminar, el mapa crece de una vez
 * (`GameMap.crecer`: z es lo de afuera del índice, así que ninguna casilla cambia de número), los caminos arman solo
 * los bloques nuevos (`PathFinder.crecer`), el tablero de trabajos se agranda y lo hondo de 10f se despierta.
 *
 * Solo crece un mapa de NIVELES_HOY niveles o más (el de la partida real); los mapas chicos de las pruebas no.
 * `{ marco: false }` lo apaga. Una partida de hoy no cambia en nada hasta que una escalera llega al nivel 10: entonces
 * el mapa crece por diseño (y el guardado lo anota en el alto de la cabecera; los niveles nuevos son vírgenes y se
 * rehacen de la semilla con `mapaBase`, LOCAL_GEN_VERSION 4).
 *
 * Bloque "marco" (JSON, FORMAT 1) solo mientras se abre el fondo: hasta dónde y cuántos bloques van. Al cargar, los
 * bloques ya hechos se rehacen de una vez (salen solo de su posición) y la apertura termina en el mismo tick que sin
 * guardar.
 */
import type { Sim } from "../sim";
import { Tile } from "../map";
import { topesDeEra } from "../edades/api";
import { erasOf } from "../eras";
import { pathfinderOf, systemsState } from "../systems";
import { genHondo, casillaHonda, type GenHondo } from "../worldgen-hondo";
import { GameMap } from "../map";
import { despertarHondo } from "../hondo";
import { capaDe, marDe } from "../hondo/capas";
import { NIVELES_HOY, NOMBRE_CAPA } from "../../content/hondo";
import { BLOQUES_POR_TICK, FONDO_PASO, MARCO_NIVELES, MARCO_TXT as T } from "../../content/marco";

export const MARCO_BLOB = "marco";
export const MARCO_FORMAT = 1;
/** Cada cuánto se mira si una escalera llegó al fondo (una hora del juego). */
const MIRAR_CADA = 50;
const MIRAR_DESFASE = 37;
/** Lado del bloque (el de path/ y el del guardado v6). */
const B = 16;

interface Bloque {
  v: number;
  /** Nivel hasta el que se abre (el alto nuevo del mapa, exclusivo). */
  hasta: number;
  /** Bloques ya generados. */
  k: number;
}

export class Marco {
  /** Alto que tendrá el mapa al terminar de abrir (0 = no se está abriendo nada). */
  hasta = 0;
  /** Bloques generados del búfer. */
  k = 0;
  private buf: GameMap | null = null;
  private gen: GenHondo | null = null;
  /** Veces que se abrió el fondo en esta partida (para las pruebas; no se guarda: sale del alto del mapa). */
  aperturas = 0;

  constructor(private readonly sim: Sim) {}

  /** Niveles que permite la era de la colonia (sin módulo de eras, la primera). */
  tope(): number {
    return Math.min(MARCO_NIVELES, topesDeEra(erasOf(this.sim)?.st.era ?? 0).niveles);
  }

  /** ¿Hay una escalera en el último nivel abierto? (recorre un nivel: 16 384 casillas en 128 × 128, una vez por hora) */
  escaleraAlFondo(): boolean {
    const m = this.sim.map;
    const plane = m.w * m.h;
    const t = m.tiles;
    for (let i = (m.d - 1) * plane, e = m.d * plane; i < e; i++) if (t[i] === Tile.Stair) return true;
    return false;
  }

  /** La pasada de cada hora: si la escalera llegó al fondo y la era da para más, empieza a abrir. */
  mirar(): void {
    if (this.hasta) return;
    const m = this.sim.map;
    const tope = this.tope();
    if (m.d >= tope || !this.escaleraAlFondo()) return;
    this.empezar(Math.min(tope, m.d + FONDO_PASO));
    this.sim.say(T.seAbre);
  }

  private empezar(hasta: number): void {
    const m = this.sim.map;
    this.hasta = hasta;
    this.k = 0;
    this.buf = new GameMap(m.w, m.h, hasta - m.d);
    this.gen = genHondo(m.w, m.h, MARCO_NIVELES, this.sim.seed, this.sim.site);
    this.sim.saveHooks.set(MARCO_BLOB, () => this.serialize());
  }

  /** Bloques que faltan generar en total. */
  private total(): number {
    const m = this.sim.map;
    return Math.ceil(m.w / B) * Math.ceil(m.h / B) * (this.hasta - m.d);
  }

  /** Genera el bloque número k del búfer (en orden: nivel, fila de bloques, bloque). */
  private generar(k: number): void {
    const m = this.sim.map;
    const bw = Math.ceil(m.w / B), bh = Math.ceil(m.h / B);
    const bx = k % bw, by = Math.floor(k / bw) % bh, dz = Math.floor(k / (bw * bh));
    const x0 = bx * B, y0 = by * B;
    // El búfer es un GameMap de los niveles nuevos: su nivel dz es el nivel m.d + dz del mapa. El generador es
    // posicional (`casillaHonda`): se le da la casilla de verdad y se escribe en la del búfer.
    const buf = this.buf!, g = this.gen!, z = m.d + dz;
    const x1 = Math.min(m.w, x0 + B), y1 = Math.min(m.h, y0 + B);
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++) {
        const i = buf.idx(x, y, dz);
        const [t, mat] = casillaHonda(g, x, y, z);
        buf.tiles[i] = t;
        buf.mats[i] = mat;
      }
  }

  /** Cada tick mientras se abre: BLOQUES_POR_TICK bloques; al terminar, el mapa crece. */
  paso(): void {
    if (!this.hasta) return;
    const total = this.total();
    for (let n = 0; n < BLOQUES_POR_TICK && this.k < total; n++) this.generar(this.k++);
    if (this.k >= total) this.abrir();
  }

  /** El mapa crece con los niveles del búfer y todo lo que va por casilla o por bloque se pone al día. */
  private abrir(): void {
    const sim = this.sim;
    const m = sim.map;
    const antes = m.d;
    const pf = pathfinderOf(sim);
    pf?.componentCount(); // al día justo antes: así los caminos arman solo los bloques nuevos
    m.crecer(this.buf!.tiles, this.buf!.mats);
    pf?.crecer();
    const st = systemsState(sim);
    if (st && st.jobs.jobAt.length < m.size) {
      const j = new Int32Array(m.size).fill(-1);
      j.set(st.jobs.jobAt);
      (st.jobs as { jobAt: Int32Array }).jobAt = j;
    }
    despertarHondo(sim);
    this.aperturas++;
    this.hasta = 0;
    this.k = 0;
    this.buf = null;
    this.gen = null;
    sim.saveHooks.delete(MARCO_BLOB);
    sim.say(T.abierto(m.d - antes, m.d, NOMBRE_CAPA[capaDe(m.d - 1, marDe(sim.site))]));
  }

  serialize(): ArrayBuffer {
    const b: Bloque = { v: MARCO_FORMAT, hasta: this.hasta, k: this.k };
    const u8 = new TextEncoder().encode(JSON.stringify(b));
    return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const o = parseMarcoBlob(buf);
    const m = this.sim.map;
    if (!(o.hasta > m.d && o.hasta <= MARCO_NIVELES)) return;
    this.empezar(o.hasta);
    const k = Math.min(o.k, this.total());
    for (let q = 0; q < k; q++) this.generar(q);
    this.k = k;
  }
}

export function parseMarcoBlob(buf: ArrayBuffer): Bloque {
  const o = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as Partial<Bloque>;
  if (!o || o.v !== MARCO_FORMAT || !Number.isInteger(o.hasta) || !Number.isInteger(o.k) || o.k! < 0) throw new Error("marco: bloque dañado");
  return o as Bloque;
}

const modulos = new WeakMap<Sim, Marco>();

export function marcoOf(sim: Sim): Marco | undefined {
  return modulos.get(sim);
}

/**
 * Instala el marco (en registerSystems, después de los sistemas del mapa y antes de lo que lee el alto del mapa al
 * instalarse). Sin efecto en mapas de menos de NIVELES_HOY niveles.
 */
export function installMarco(sim: Sim): Marco | null {
  const blob = sim.restoreBlobs?.[MARCO_BLOB];
  if (blob) delete sim.restoreBlobs![MARCO_BLOB];
  if (sim.map.d < NIVELES_HOY) return null;
  const mk = new Marco(sim);
  modulos.set(sim, mk);
  if (blob) mk.restore(blob);
  sim.addSystem({ name: "marco-fondo", period: MIRAR_CADA, offset: MIRAR_DESFASE, run: () => mk.mirar() });
  sim.addSystem({ name: "marco-bloques", period: 1, offset: 0, run: () => mk.paso() });
  return mk;
}
