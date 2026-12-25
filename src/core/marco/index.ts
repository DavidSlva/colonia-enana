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
 *
 * Tajada 3, "tomar tierra" (decisión "Fase 6c-3, tajada 3"): la orden `{type:"tierra", lado}` mide una franja de FRANJA
 * casillas al este o al sur (hasta el ancho de la era, `topesDeEra(era).ancho`), de a BLOQUES_POR_TICK bloques en un
 * búfer, con `casillaAfuera` (afuera.ts). Al alba siguiente a tenerla medida, `debeRenacer()` avisa y quien corre la
 * partida (el worker, las pruebas) la cambia por `renacer(registrar)` (renacer.ts): todo número de casilla pasa por
 * `f(i)`. Si la lista de remapeo-bloques.ts no sabe renumerar algo, se espera al alba siguiente. FORMAT 2 (carga el 1):
 * lo de la franja (`t`) mientras se mide y, una vez crecido, `nace` (el tamaño con que nació, para rehacer lo virgen).
 * Sin tierra tomada el bloque es el de siempre (FORMAT 1, o ninguno).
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
import { BLOQUES_POR_TICK, FONDO_PASO, FRANJA, MARCO_ANCHO, MARCO_NIVELES, MARCO_TXT as T } from "../../content/marco";
import type { Command } from "../sim";
import type { PathFinder } from "../path";
import { TICKS_PER_DAY } from "../calendar";
import { casillaAfuera, genAfuera, naceDe, type GenAfuera } from "./afuera";
import { renacerAncho } from "./renacer";
import { NoSeMide } from "./remapeo";

export const MARCO_BLOB = "marco";
export const MARCO_FORMAT = 1;
/** Con tierra tomada o midiéndose (tajada 3). */
export const MARCO_FORMAT_ANCHO = 2;
export type Lado = "este" | "sur";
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
  /** FORMAT 2: la franja que se mide [lado (0 este, 1 sur), ancho nuevo, alto nuevo, bloques medidos, ¿se dijo que espera?]. */
  t?: number[];
  /** FORMAT 2: ancho y alto con que nació el mapa (solo si creció a lo ancho). */
  nace?: number[];
}

/** La franja que se mide. */
interface Franja {
  lado: Lado;
  W: number;
  H: number;
  /** Bloques medidos. */
  k: number;
  /** Ancho, alto y niveles del búfer (la franja sola) y su origen en el mapa ancho. */
  sw: number;
  sh: number;
  x0: number;
  y0: number;
  tiles: Uint8Array;
  mats: Uint8Array;
  g: GenAfuera;
  /** ¿Ya se dijo que la tierra espera (la lista no sabe renumerar algo)? */
  dicho: boolean;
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
  /** La franja que se mide (tajada 3) o null. */
  franja: Franja | null = null;
  /** Generadores de lo hondo para un mapa crecido a lo ancho: lo nacido y lo de afuera. */
  private genNacido: GenHondo | null = null;
  private genFuera: GenAfuera | null = null;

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
    if (this.hasta || this.franja) return;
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
    const [w0, h0] = naceDe(this.sim);
    if (w0 !== m.w || h0 !== m.h) {
      this.genNacido = genHondo(w0, h0, MARCO_NIVELES, this.sim.seed, this.sim.site);
      this.genFuera = genAfuera(w0, h0, this.sim.seed, this.sim.site);
    }
    this.guardar();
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
    // Tajada 3: en un mapa crecido a lo ancho, lo nacido sale de su generador y lo de afuera del de afuera (lo mismo
    // que `mapaBaseAncho`, así lo virgen se rehace igual al cargar).
    const [w0, h0] = naceDe(this.sim);
    const ancho = w0 !== m.w || h0 !== m.h;
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++) {
        const i = buf.idx(x, y, dz);
        const [t, mat] = !ancho ? casillaHonda(g, x, y, z) : x < w0 && y < h0 ? casillaHonda(this.genNacido!, x, y, z) : casillaAfuera(this.genFuera!, x, y, z);
        buf.tiles[i] = t;
        buf.mats[i] = mat;
      }
  }

  /** Cada tick mientras se abre: BLOQUES_POR_TICK bloques; al terminar, el mapa crece. Lo mismo con la franja. */
  paso(): void {
    const f = this.franja;
    if (f) {
      const total = this.totalFranja();
      for (let n = 0; n < BLOQUES_POR_TICK && f.k < total; n++) this.medirBloque(f.k++);
    }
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
    this.genNacido = null;
    this.genFuera = null;
    this.guardar();
    sim.say(T.abierto(m.d - antes, m.d, NOMBRE_CAPA[capaDe(m.d - 1, marDe(sim.site))]));
  }

  // ---------------------------------------------------------------- tajada 3: tomar tierra

  /** Ancho que permite la era (sin módulo de eras, la primera). */
  anchoEra(): number {
    return Math.min(MARCO_ANCHO, topesDeEra(erasOf(this.sim)?.st.era ?? 0).ancho);
  }

  /** Por qué no se puede tomar tierra de ese lado ahora ("" = se puede). */
  porQueNo(lado: Lado): string {
    const m = this.sim.map;
    if (this.franja) return T.tierraYa;
    if (this.hasta) return T.tierraFondo;
    const tope = this.anchoEra();
    if ((lado === "este" ? m.w : m.h) >= tope) return T.tierraTope(tope);
    return "";
  }

  /** La orden: empieza a medir la franja (si se puede). Devuelve por qué no, o "". */
  tomar(lado: Lado): string {
    const no = this.porQueNo(lado);
    if (no) return no;
    const m = this.sim.map;
    const tope = this.anchoEra();
    const W = lado === "este" ? Math.min(tope, m.w + FRANJA) : m.w;
    const H = lado === "sur" ? Math.min(tope, m.h + FRANJA) : m.h;
    this.medir(lado, W, H);
    this.sim.say(T.tierraSeMide(lado, lado === "este" ? W - m.w : H - m.h));
    return "";
  }

  private medir(lado: Lado, W: number, H: number): void {
    const m = this.sim.map;
    const [w0, h0] = naceDe(this.sim);
    const sw = lado === "este" ? W - m.w : W;
    const sh = lado === "este" ? m.h : H - m.h;
    const n = sw * sh * m.d;
    this.franja = {
      lado, W, H, k: 0, sw, sh, x0: lado === "este" ? m.w : 0, y0: lado === "este" ? 0 : m.h,
      tiles: new Uint8Array(n), mats: new Uint8Array(n), g: genAfuera(w0, h0, this.sim.seed, this.sim.site), dicho: false,
    };
    this.guardar();
  }

  /** Bloques de la franja (en orden: nivel, fila de bloques, bloque). */
  private totalFranja(): number {
    const f = this.franja!;
    return Math.ceil(f.sw / B) * Math.ceil(f.sh / B) * this.sim.map.d;
  }

  private medirBloque(k: number): void {
    const f = this.franja!;
    const bw = Math.ceil(f.sw / B), bh = Math.ceil(f.sh / B);
    const bx = k % bw, by = Math.floor(k / bw) % bh, z = Math.floor(k / (bw * bh));
    const lx1 = Math.min(f.sw, bx * B + B), ly1 = Math.min(f.sh, by * B + B);
    for (let ly = by * B; ly < ly1; ly++)
      for (let lx = bx * B; lx < lx1; lx++) {
        const i = (z * f.sh + ly) * f.sw + lx;
        const [t, mat] = casillaAfuera(f.g, f.x0 + lx, f.y0 + ly, z);
        f.tiles[i] = t;
        f.mats[i] = mat;
      }
  }

  /** Cuánto va de la franja (0 a 100). */
  avance(): number {
    return this.franja ? Math.floor((100 * this.franja.k) / Math.max(1, this.totalFranja())) : 0;
  }

  /** ¿La franja ya está medida entera? */
  medida(): boolean {
    return !!this.franja && this.franja.k >= this.totalFranja();
  }

  /** ¿Toca renacer? (al alba, con la franja medida). Lo pregunta quien corre la partida después de cada tick. */
  debeRenacer(): boolean {
    return this.medida() && this.sim.tick % TICKS_PER_DAY === 0;
  }

  /**
   * La partida renace en el mapa ancho (renacer.ts). Si algo de lo guardado no se sabe renumerar, se queda como está,
   * lo dice una vez y espera al alba siguiente: devuelve null.
   */
  renacer(registrar: (s: Sim) => PathFinder): { sim: Sim; pf: PathFinder } | null {
    const f = this.franja;
    if (!f || !this.medida()) return null;
    const afuera = (x: number, y: number, z: number): [number, number] => {
      const i = (z * f.sh + (y - f.y0)) * f.sw + (x - f.x0);
      return [f.tiles[i], f.mats[i]];
    };
    try {
      const r = renacerAncho(this.sim, f.W, f.H, afuera, registrar);
      r.sim.say(T.tierraTomada(f.lado, r.sim.map.w, r.sim.map.h));
      return r;
    } catch (err) {
      if (!(err instanceof NoSeMide)) throw err;
      if (!f.dicho) {
        f.dicho = true;
        this.sim.say(T.tierraNoMide);
      }
      return null;
    }
  }

  // ---------------------------------------------------------------- guardado

  /** Registra o quita el bloque según haya algo que guardar. */
  private guardar(): void {
    const [w0, h0] = naceDe(this.sim);
    const m = this.sim.map;
    if (this.hasta || this.franja || w0 !== m.w || h0 !== m.h) this.sim.saveHooks.set(MARCO_BLOB, () => this.serialize());
    else this.sim.saveHooks.delete(MARCO_BLOB);
  }

  serialize(): ArrayBuffer {
    const [w0, h0] = naceDe(this.sim);
    const m = this.sim.map;
    const ancho = w0 !== m.w || h0 !== m.h;
    const f = this.franja;
    // Sin tierra, el bloque de siempre (FORMAT 1): la partida de hoy no cambia.
    const b: Bloque =
      !f && !ancho
        ? { v: MARCO_FORMAT, hasta: this.hasta, k: this.k }
        : {
            v: MARCO_FORMAT_ANCHO,
            hasta: this.hasta,
            k: this.k,
            ...(f ? { t: [f.lado === "este" ? 0 : 1, f.W, f.H, f.k, f.dicho ? 1 : 0] } : {}),
            ...(ancho ? { nace: [w0, h0] } : {}),
          };
    const u8 = new TextEncoder().encode(JSON.stringify(b));
    return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const o = parseMarcoBlob(buf);
    const m = this.sim.map;
    if (o.hasta > m.d && o.hasta <= MARCO_NIVELES) {
      this.empezar(o.hasta);
      const k = Math.min(o.k, this.total());
      for (let q = 0; q < k; q++) this.generar(q);
      this.k = k;
    }
    const t = o.t;
    if (t && t.length >= 4 && t.every((v) => Number.isInteger(v))) {
      const lado: Lado = t[0] === 1 ? "sur" : "este";
      const W = t[1], H = t[2];
      const ok = lado === "este" ? W > m.w && H === m.h : H > m.h && W === m.w;
      if (ok && W <= MARCO_ANCHO && H <= MARCO_ANCHO) {
        this.medir(lado, W, H);
        const k = Math.max(0, Math.min(t[3], this.totalFranja()));
        for (let q = 0; q < k; q++) this.medirBloque(q);
        this.franja!.k = k;
        this.franja!.dicho = t[4] === 1;
      }
    }
    this.guardar();
  }
}

export function parseMarcoBlob(buf: ArrayBuffer): Bloque {
  const o = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as Partial<Bloque>;
  if (!o || (o.v !== MARCO_FORMAT && o.v !== MARCO_FORMAT_ANCHO) || !Number.isInteger(o.hasta) || !Number.isInteger(o.k) || o.k! < 0) throw new Error("marco: bloque dañado");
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
  else if (naceDe(sim)[0] !== sim.map.w || naceDe(sim)[1] !== sim.map.h) sim.saveHooks.set(MARCO_BLOB, () => mk.serialize());
  sim.onCommand("tierra", (_s, c: Command) => {
    if (c.type === "tierra" && (c.lado === "este" || c.lado === "sur")) {
      const no = mk.tomar(c.lado);
      if (no) sim.say(no);
    }
  });
  sim.addSystem({ name: "marco-fondo", period: MIRAR_CADA, offset: MIRAR_DESFASE, run: () => mk.mirar() });
  sim.addSystem({ name: "marco-bloques", period: 1, offset: 0, run: () => mk.paso() });
  return mk;
}
