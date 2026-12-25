/**
 * Fase 6b-3: el aire ("Agua, viento y energía" en docs/diseno.md, reglas 8 y 9; fichas "Fichas de la 6b-3"; decisión
 * "Fase 6b-3" en docs/decisiones.md).
 *
 *  - HUMO POR CUARTO. Bajo tierra, cada hoguera encendida, la fosa de cocción que humea, el horno con fuego y el
 *    ahumadero que humea suman humo por hora al CUARTO donde están: el relleno de su nivel por lo caminable, acotado a
 *    BOLSA_MAX casillas (más grande es una galería abierta: el humo se reparte y no se junta). Lo sacan la roca
 *    (HUMO_FILTRA por hora), las escaleras que suben (más si llegan a la superficie) y las chimeneas; las salidas
 *    tiran más con viento. El humo de cada cuarto es un número 0..HUMO_TOPE guardado por casilla clave (la menor del
 *    cuarto). Con humo (HUMO_MOLESTA), quien está ahí "Respira humo"; cargado (HUMO_TOS), "Tose por el humo"; la
 *    calidad del cuarto resta 1 o 2 (obras.ts, `humoHook`).
 *  - CHIMENEA. Un tiro angosto (no se camina, no cambia el mapa) que se cava nivel por nivel desde el techo de una
 *    casilla hasta la superficie, sin pasar por agua. La pone el jugador (🔨 Hogar → Chimenea) o la colonia sola
 *    cuando un cuarto pasa HUMO_DIAS_PIDE días con humo (con "Preguntan", la pide con carta). Se quita con 🗑 Demoler
 *    (systems/construir.ts); la que quitó el jugador no se repite en ese cuarto.
 *  - VIENTO. El del lugar (`windLevel` de world/site.ts, el mismo número de la tarjeta de elegir lugar) se mueve uno
 *    arriba o abajo cada día (una huella de la semilla y el día, sin azar guardado; más viento en otoño e invierno), y
 *    sopla hacia un rumbo que cambia poco: tuerce las plumas de humo de la superficie.
 *
 * El cuarto de cada casilla es una función del mapa con caché (`bolsaDe`): mirarlo no cambia nada. Lo que cambia la
 * partida (el humo, las chimeneas que la colonia decide) corre solo en sus sistemas (por hora y por día). Bloque de
 * guardado propio "aire" (JSON, FORMAT); una partida sin él empieza sin humo ni chimeneas.
 */
import { Activity } from "../agents";
import { Tile, TILE_INFO, type GameMap } from "../map";
import type { Sim, Command } from "../sim";
import type { SystemsState } from "./state";
import { stoneAgeOf } from "./stoneage";
import { vistaOf, OBJ_FOSA, OBJ_HORNO, OBJ_AHUMADERO } from "./vista";
import { obrasOf } from "./obras";
import { cancelJob } from "./jobs";
import { DAYS_PER_SEASON, TICKS_PER_DAY } from "../calendar";
import { windLevel } from "../world/site";
import { HechoTipo } from "../cronica/api";
import { AIRE, HUMO_PALABRA, VIENTO_HOY } from "../../content/aire";

export const AIRE_BLOB = "aire";
const FORMAT = 1;

/** Trabajo de cavar un nivel de chimenea (número alto: no chocar con otras fases). Minería. */
export const JOB_CHIMENEA = 60;

// ------------------------------------------------------------------ números

/** Humo por hora que echa cada fuente bajo tierra. */
export const HUMO_HOGUERA = 3;
export const HUMO_FOSA = 4;
export const HUMO_HORNO = 2;
export const HUMO_AHUMADERO = 2;
/** Lo que la roca deja pasar por hora en cualquier cuarto. */
export const HUMO_FILTRA = 1;
/** Tiro por hora (a viento 0; × (2 + viento) / 2): chimenea, escalera que sube a la superficie, escalera que sube a otro nivel. */
export const TIRO_CHIMENEA = 6;
export const TIRO_ESCALERA_SUP = 3;
export const TIRO_ESCALERA = 1;
/** Humo de un cuarto: tope y umbrales (ligero se ve, con humo molesta, cargado hace toser). */
export const HUMO_TOPE = 100;
export const HUMO_LIGERO = 10;
export const HUMO_MOLESTA = 30;
export const HUMO_TOS = 60;
/** Un cuarto es lo caminable de su nivel hasta este tamaño; más grande es una galería abierta (no junta humo). */
export const BOLSA_MAX = 240;
/** Chimeneas: niveles como mucho, cuántas, ticks por nivel, días con humo antes de que la colonia abra una. */
export const CHIMENEA_MAX_DEPTH = 8;
export const CHIMENEAS_MAX = 16;
export const CHIMENEA_TICKS = 300;
export const HUMO_DIAS_PIDE = 2;
/** Cuántas chimeneas decide la colonia como mucho por día (reparte el costo y no llena el mapa de golpe). */
export const PLANES_DIA = 2;
/** Ticks por hora del juego. */
const HOUR = TICKS_PER_DAY / 24;
/** Cada cuántas horas pesa el humo en quien lo respira. */
const EFECTO_HORAS = 3;

/** Tipos de objeto del aire para la foto (siguen a los de AguaObj; de a cuatro: tipo, x, y, estado). */
export const enum AireObj {
  /** Estado 0 en obra, 1 hecha sin humo que sacar, 2 tirando humo. */
  Chimenea = 9,
  /** Velo de humo en la casilla; estado 1 ligero, 2 con humo, 3 cargado. */
  Humo = 11,
  /** Pluma de humo en la superficie; estado = rumbo (0..7) · 4 + fuerza (1..3). */
  Pluma = 12,
}

/** Un cuarto (relleno acotado de su nivel). No se guarda: es una función del mapa. */
export interface Bolsa {
  key: number;
  z: number;
  tiles: Int32Array;
  /** Escaleras que suben a la superficie / a otro nivel. */
  escSup: number;
  esc: number;
}

interface Chimenea {
  pos: number;
  depth: number;
  done: number;
  /** 1 si la abrió la colonia sola (al demolerla, no se repite en ese cuarto). */
  auto: number;
  /** Por qué la abrieron solos ("" si la pidió el jugador). */
  porque: string;
}

interface SavedBlock {
  v: number;
  humo: [number, number][];
  dias: [number, number][];
  chim: Chimenea[];
  veto: number[];
  card: number;
  cardPos: number;
  firsts: number;
}

const FIRST_HUMO = 1;
const FIRST_CHIMENEA = 2;

/** Lo que la tarjeta de una casilla dice del aire. */
export interface AireTileInfo {
  humo?: { nivel: number; palabra: string; text: string; efecto: string };
  chimenea?: { state: "obra" | "hecha"; text: string; porque?: string };
}

const modules = new WeakMap<Sim, Aire>();
export function aireOf(sim: Sim): Aire | undefined {
  return modules.get(sim);
}

const tierOf = (h: number) => (h >= HUMO_TOS ? 3 : h >= HUMO_MOLESTA ? 2 : h >= HUMO_LIGERO ? 1 : 0);
const cap0 = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

export class Aire {
  /** Humo de cada cuarto con humo, por su casilla clave. */
  humo = new Map<number, number>();
  /** Días seguidos con humo que molesta, por casilla clave. */
  dias = new Map<number, number>();
  chim: Chimenea[] = [];
  /** Casillas donde el jugador quitó una chimenea que la colonia abrió sola: no se repite en ese cuarto. */
  veto = new Set<number>();
  /** Fase 10, tramo 10a: más fuentes de humo de esta hora (la carbonera, el horno de fundir, el fuego contra la roca). Sin guardar. */
  fuentesExtra: (() => [number, number][]) | null = null;
  card = -1;
  cardPos = -1;
  firsts = 0;
  /** Sube cuando cambia lo que ve la pantalla (grosor del humo de un cuarto, chimeneas). */
  version = 0;
  /** Caché: casilla → su cuarto (null: galería abierta). Vale mientras no cambie `map.version`. */
  private porCasilla = new Map<number, Bolsa | null>();
  private cacheVer = -1;
  private cacheSize = 0;
  /** Lo que alcanzó el último relleno que dio galería abierta (para la caché). */
  private abierta = new Set<number>();

  constructor(private readonly sim: Sim, private readonly st: SystemsState) {}

  private get m(): GameMap {
    return this.sim.map;
  }

  // ---------------------------------------------------------------- viento

  /** Viento de hoy (0..3): el del lugar, uno arriba o abajo según el día (más en otoño e invierno). */
  vientoHoy(): number {
    const sim = this.sim;
    const day = Math.floor(sim.tick / TICKS_PER_DAY);
    const h = this.huella(day);
    const season = Math.floor(day / DAYS_PER_SEASON) % 4;
    const r = h % 8;
    let w = windLevel(sim.site);
    if (r < 2) w--;
    else if (r >= (season >= 2 ? 5 : 6)) w++;
    return Math.max(0, Math.min(3, w));
  }

  /** Rumbo del viento de hoy (0..7, de a 45°): uno propio del lugar, que se tuerce uno a cada lado. */
  rumboHoy(): number {
    const day = Math.floor(this.sim.tick / TICKS_PER_DAY);
    const base = (Math.imul((this.sim.seed | 0) ^ 0x5bd1e995, 0x27d4eb2d) >>> 9) % 8;
    return (base + ((this.huella(day) >>> 8) % 3) + 7) % 8;
  }

  private huella(day: number): number {
    return (Math.imul((this.sim.seed | 0) + 0x3c6e, 0x9e3779b1) ^ Math.imul(day + 977, 0x85ebca6b)) >>> 0;
  }

  /** Tiro de una salida con el viento de hoy. */
  private tiro(base: number, viento: number): number {
    return Math.floor((base * (2 + viento)) / 2);
  }

  // ---------------------------------------------------------------- cuartos

  /** El cuarto de la casilla `pos` (bajo tierra y caminable), o null si es una galería abierta o no hay cuarto. */
  bolsaDe(pos: number): Bolsa | null {
    const m = this.m;
    if (this.cacheVer !== m.version || this.cacheSize !== m.size) {
      this.porCasilla.clear();
      this.cacheVer = m.version;
      this.cacheSize = m.size;
    }
    const c = this.porCasilla.get(pos);
    if (c !== undefined) return c;
    const b = this.medir(pos);
    // Una galería abierta: todo lo que el relleno alcanzó es de la misma galería (también abierta), así otra casilla
    // de ella no vuelve a rellenar (el sitio ideal mira muchas casillas seguidas).
    if (!b) for (const t of this.abierta.size ? this.abierta : [pos]) this.porCasilla.set(t, null);
    else for (let k = 0; k < b.tiles.length; k++) this.porCasilla.set(b.tiles[k], b);
    if (this.porCasilla.size > 20000) this.porCasilla.clear();
    return b;
  }

  /** Relleno acotado por lo caminable del nivel de `pos` (sin subir ni bajar escaleras). */
  private medir(pos: number): Bolsa | null {
    const m = this.m;
    const W = m.w,
      H = m.h,
      plane = W * H;
    const z = Math.floor(pos / plane);
    this.abierta = new Set();
    const sello = puertasSelladas.get(this); // 11g: la puerta sellada cerrada no deja pasar el humo
    if (z === 0 || pos < 0 || pos >= m.size || !m.walkable(pos) || sello?.(pos)) return null;
    const seen = new Set<number>([pos]);
    const q = [pos];
    for (let h = 0; h < q.length; h++) {
      const t = q[h];
      const x = t % W,
        y = Math.floor((t % plane) / W);
      const nb = [x > 0 ? t - 1 : -1, x < W - 1 ? t + 1 : -1, y > 0 ? t - W : -1, y < H - 1 ? t + W : -1];
      for (const j of nb) {
        if (j < 0 || seen.has(j) || !m.walkable(j) || sello?.(j)) continue;
        seen.add(j);
        q.push(j);
        if (q.length > BOLSA_MAX) {
          this.abierta = seen;
          return null;
        }
      }
    }
    q.sort((a, b) => a - b);
    let escSup = 0,
      esc = 0;
    for (const t of q)
      if (m.tiles[t] === Tile.Stair && m.tiles[t - plane] === Tile.Stair) {
        if (z === 1) escSup++;
        else esc++;
      }
    return { key: q[0], z, tiles: Int32Array.from(q), escSup, esc };
  }

  /** Cuánto humo saca el cuarto por hora con el viento de hoy (sin la roca). */
  salida(b: Bolsa, viento: number): number {
    let s = this.tiro(TIRO_ESCALERA_SUP, viento) * b.escSup + this.tiro(TIRO_ESCALERA, viento) * b.esc;
    for (const c of this.chim) if (c.done >= c.depth && this.enBolsa(b, c.pos)) s += this.tiro(TIRO_CHIMENEA, viento);
    return s;
  }

  enBolsa(b: Bolsa, i: number): boolean {
    const t = b.tiles;
    let lo = 0,
      hi = t.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (t[mid] === i) return true;
      if (t[mid] < i) lo = mid + 1;
      else hi = mid - 1;
    }
    return false;
  }

  /** Humo (0..HUMO_TOPE) del cuarto de la casilla `pos`, sin rehacer nada que no esté en la caché. */
  humoEn(pos: number): number {
    if (this.humo.size === 0) return 0;
    const b = this.bolsaDe(pos);
    return b ? (this.humo.get(b.key) ?? 0) : 0;
  }

  /** Para la calidad de los cuartos (obras.ts): cuánto resta el humo del cuarto de `pos` (0, 1 o 2). */
  restaCalidad(pos: number): number {
    const t = tierOf(this.humoEn(pos));
    return t >= 3 ? 2 : t >= 2 ? 1 : 0;
  }

  /** Las fuentes de humo bajo tierra de esta hora ([casilla, humo]), en orden de casilla. */
  fuentes(): [number, number][] {
    const sim = this.sim;
    const m = this.m;
    const plane = m.w * m.h;
    const out: [number, number][] = [];
    const sa = stoneAgeOf(sim);
    if (sa) for (let h = 0; h < sa.hearthPos.length; h++) if (sa.hearthFuel[h] > 0 && sa.hearthPos[h] >= plane) out.push([sa.hearthPos[h], HUMO_HOGUERA]);
    const vi = vistaOf(sim);
    if (vi)
      for (const o of vi.objs) {
        if (o.pos < plane) continue;
        if (o.t === OBJ_FOSA && o.n > 0) out.push([o.pos, HUMO_FOSA]);
        else if (o.t === OBJ_HORNO && vi.hornoCerca(o.pos)) out.push([o.pos, HUMO_HORNO]);
        else if (o.t === OBJ_AHUMADERO && vi.humea()) out.push([o.pos, HUMO_AHUMADERO]);
      }
    if (this.fuentesExtra) for (const f of this.fuentesExtra()) if (f[0] >= plane) out.push(f);
    return out.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  }

  // ---------------------------------------------------------------- la hora

  /** Una vez por hora: el humo de cada cuarto sube con sus fuentes y baja por sus salidas. */
  hora(): void {
    const src = this.fuentes();
    if (src.length === 0 && this.humo.size === 0) return;
    const viento = this.vientoHoy();
    const add = new Map<number, number>();
    for (const [p, n] of src) {
      const b = this.bolsaDe(p);
      if (b) add.set(b.key, (add.get(b.key) ?? 0) + n);
    }
    // Lo que ya había: si el cuarto cambió (se cavó, se cerró), el humo sigue a su casilla clave vieja; si se abrió a
    // una galería grande, se reparte y se va.
    const now = new Map<number, number>();
    const keys = [...this.humo.keys()].sort((a, b) => a - b);
    for (const k of keys) {
      const b = this.bolsaDe(k);
      if (!b) continue;
      now.set(b.key, Math.max(now.get(b.key) ?? 0, this.humo.get(k)!));
    }
    for (const k of add.keys()) if (!now.has(k)) now.set(k, 0);
    const before = this.humo;
    const next = new Map<number, number>();
    let changed = false;
    for (const k of [...now.keys()].sort((a, b) => a - b)) {
      const b = this.bolsaDe(k)!;
      const h0 = now.get(k)!;
      const h = Math.max(0, Math.min(HUMO_TOPE, h0 + (add.get(k) ?? 0) - this.salida(b, viento) - HUMO_FILTRA));
      if (h > 0) next.set(k, h);
      if (tierOf(h) !== tierOf(before.get(k) ?? 0)) changed = true;
      if (h >= HUMO_MOLESTA && !(this.firsts & FIRST_HUMO)) {
        this.firsts |= FIRST_HUMO;
        const sim = this.sim;
        sim.say(AIRE.dicho.primerHumo(this.nombreCuarto(b)));
        sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, s: "aire:humo", x: AIRE.cronica.primerHumo(b.z) });
      }
    }
    if (next.size !== before.size) changed = true;
    for (const k of this.dias.keys()) if (!next.has(k)) this.dias.delete(k);
    this.humo = next;
    if (changed) this.version++;
    const hour = Math.floor((this.sim.tick % TICKS_PER_DAY) / HOUR);
    if (next.size && hour % EFECTO_HORAS === 0) this.efectos();
  }

  /** Quien está en un cuarto con humo lo respira (pensamiento); cargado, tose. */
  private efectos(): void {
    const sim = this.sim;
    const ag = sim.agents;
    const pp = sim.people;
    if (!pp) return;
    ag.tierLists();
    const plane = this.m.w * this.m.h;
    // Casilla → humo de su cuarto (solo los cuartos con humo que molesta; función del mapa, no de la caché).
    const en = new Map<number, number>();
    for (const [k, h] of this.humo) {
      if (h < HUMO_MOLESTA) continue;
      const b = this.bolsaDe(k);
      if (b) for (let j = 0; j < b.tiles.length; j++) en.set(b.tiles[j], h);
    }
    if (en.size === 0) return;
    for (let k = 0; k < ag.n0Count; k++) {
      const a = ag.n0[k];
      if (ag.activity[a] === Activity.Dead || ag.pos[a] < plane) continue;
      const h = en.get(ag.pos[a]) ?? 0;
      if (h >= HUMO_TOS) pp.addThought(ag.nameId[a], "tos_humo");
      else if (h >= HUMO_MOLESTA) pp.addThought(ag.nameId[a], "humo");
    }
  }

  // ---------------------------------------------------------------- el día: chimeneas que la colonia abre sola

  dia(): void {
    const m = this.m;
    // Chimeneas que el mapa dejó sin sentido (su suelo se tapó) y trabajos que faltan.
    const before = this.chim.length;
    this.chim = this.chim.filter((c) => m.tiles[c.pos] === Tile.Open || m.tiles[c.pos] === Tile.Hearth);
    if (before !== this.chim.length) this.version++;
    for (const c of this.chim) if (c.done < c.depth && this.st.jobs.jobAt[c.pos] < 0) this.st.jobs.create(c.pos, JOB_CHIMENEA);
    // Cuartos que llevan días con humo y sin chimenea: la colonia abre una (o la pide), PLANES_DIA como mucho por día.
    let planes = 0;
    let src: [number, number][] | null = null;
    for (const k of [...this.humo.keys()].sort((a, b) => a - b)) {
      const h = this.humo.get(k)!;
      if (h < HUMO_MOLESTA) {
        this.dias.delete(k);
        continue;
      }
      const d = (this.dias.get(k) ?? 0) + 1;
      this.dias.set(k, d);
      if (d < HUMO_DIAS_PIDE) continue;
      const b = this.bolsaDe(k);
      if (!b || this.chim.some((c) => this.enBolsa(b, c.pos)) || [...this.veto].some((v) => this.enBolsa(b, v))) continue;
      if (this.card >= 0 || planes >= PLANES_DIA || this.chim.length >= CHIMENEAS_MAX) continue;
      planes++;
      src ??= this.fuentes();
      const pos = this.lugarChimenea(b, src);
      if (pos < 0) continue;
      const cuarto = this.nombreCuarto(b);
      const ob = obrasOf(this.sim);
      if (ob && ob.autonomia === 0) {
        this.cardPos = pos;
        this.card = this.sim.addCard({
          title: AIRE.carta.titulo,
          text: AIRE.carta.texto(cuarto, h),
          options: AIRE.carta.opciones.slice(),
          auto: 1,
          gravity: "mala",
          cause: AIRE.carta.causa,
          source: "aire:humo",
          lugar: pos,
        });
      } else {
        this.poner(pos, AIRE.porque(cuarto));
        this.sim.say(AIRE.dicho.sola(cuarto));
      }
    }
  }

  /** Dónde abrir la chimenea de un cuarto: el suelo libre (o la hoguera) más cerca del fuego, con tiro posible. */
  private lugarChimenea(b: Bolsa, todas: [number, number][]): number {
    const m = this.m;
    const src = todas.filter(([p]) => this.enBolsa(b, p));
    const fx = src.length ? m.xOf(src[0][0]) : m.xOf(b.key),
      fy = src.length ? m.yOf(src[0][0]) : m.yOf(b.key);
    const cand = Array.from(b.tiles)
      .map((t) => ({ t, d: Math.abs(m.xOf(t) - fx) + Math.abs(m.yOf(t) - fy) }))
      .sort((p, q) => p.d - q.d || p.t - q.t);
    for (const { t } of cand) if (this.chimeneaWhyNot(t) === "") return t;
    return -1;
  }

  /** "Junto a la hoguera de Hilda" no: el nombre del cuarto deducido (obras.ts) o "El cuarto del nivel −z". */
  nombreCuarto(b: Bolsa): string {
    const ob = obrasOf(this.sim);
    // El cuarto deducido lo dicen sus camas o su taller: se mira en sus obras (pocas), no casilla por casilla.
    if (ob)
      for (const o of ob.obras) {
        if (!this.enBolsa(b, o.pos)) continue;
        const c = ob.cuarto(o.pos);
        if (c?.nombre) return cap0(c.nombre);
      }
    return AIRE.cuartoDe(b.z);
  }

  onChoose(card: number, option: number): boolean {
    if (card !== this.card) return false;
    this.card = -1;
    const pos = this.cardPos;
    this.cardPos = -1;
    if (pos < 0) return true;
    if (option === 0) {
      const b = this.bolsaDe(pos);
      this.poner(pos, AIRE.porque(b ? this.nombreCuarto(b) : AIRE.cuartoDe(this.m.zOf(pos))));
    } else this.veto.add(pos);
    return true;
  }

  // ---------------------------------------------------------------- chimeneas

  /** "" si se puede abrir una chimenea en la casilla i; si no, por qué. */
  chimeneaWhyNot(i: number): string {
    const m = this.m;
    if (i < 0 || i >= m.size) return AIRE.no.suelo;
    const plane = m.w * m.h;
    const z = Math.floor(i / plane);
    if (z === 0) return AIRE.no.superficie;
    if (m.tiles[i] !== Tile.Open && m.tiles[i] !== Tile.Hearth) return AIRE.no.suelo;
    if (this.chim.some((c) => c.pos === i)) return AIRE.no.hay;
    if (z > CHIMENEA_MAX_DEPTH) return AIRE.no.hondo(CHIMENEA_MAX_DEPTH);
    for (let j = i - plane; j >= 0; j -= plane) {
      const t = m.tiles[j];
      if (t === Tile.Water) return AIRE.no.agua;
      if (TILE_INFO[t].solid && TILE_INFO[t].digTime <= 0) return AIRE.no.duro;
    }
    if (this.chim.length >= CHIMENEAS_MAX) return AIRE.no.tope(CHIMENEAS_MAX);
    return "";
  }

  /** La chimenea de la casilla i (para Demoler), o null. */
  chimeneaEn(i: number): { hecha: number; depth: number } | null {
    const c = this.chim.find((k) => k.pos === i);
    return c ? { hecha: c.done, depth: c.depth } : null;
  }

  /** Orden del jugador: abrir una chimenea en i (dice por qué no, si no se puede). */
  pedir(i: number): void {
    const why = this.chimeneaWhyNot(i);
    if (why) {
      this.sim.say(`No se puede abrir una chimenea ahí: ${why.charAt(0).toLowerCase()}${why.slice(1)}`);
      return;
    }
    this.poner(i, "");
    this.sim.say(AIRE.dicho.puesta(this.m.zOf(i)));
  }

  /**
   * El sitio ideal (sitio.ts): la colonia abre una salida de humo junto con una obra que la necesita (la hoguera nueva
   * en un cuarto sin tiro). true si quedó pedida; nunca donde `chimeneaWhyNot` dice que no (agua arriba, roca dura).
   */
  abrirSalida(i: number, porque: string): boolean {
    if (this.chimeneaWhyNot(i) !== "") return false;
    this.poner(i, porque);
    return true;
  }

  private poner(i: number, porque: string): void {
    const z = this.m.zOf(i);
    this.chim.push({ pos: i, depth: z, done: 0, auto: porque ? 1 : 0, porque });
    if (this.st.jobs.jobAt[i] < 0) this.st.jobs.create(i, JOB_CHIMENEA);
    this.version++;
  }

  /** Quita la chimenea de i (Demoler). La que la colonia abrió sola no se repite en ese cuarto. */
  quitar(i: number): void {
    const k = this.chim.findIndex((c) => c.pos === i);
    if (k < 0) return;
    const c = this.chim[k];
    const id = this.st.jobs.jobAt[i];
    if (id >= 0 && this.st.jobs.kind[id] === JOB_CHIMENEA) cancelJob(this.sim, this.st, id);
    if (c.auto) this.veto.add(i);
    this.chim.splice(k, 1);
    this.version++;
    this.sim.say(AIRE.dicho.quitada);
  }

  /** Terminó un nivel de la chimenea de t. */
  completeChimenea(t: number, a: number): void {
    const sim = this.sim;
    const c = this.chim.find((k) => k.pos === t);
    if (!c || c.done >= c.depth) return;
    c.done++;
    if (c.done < c.depth) {
      if (this.st.jobs.jobAt[t] < 0) this.st.jobs.create(t, JOB_CHIMENEA);
    } else {
      const quien = (sim.names[sim.agents.nameId[a]] ?? "Alguien").split(" ")[0];
      sim.say(AIRE.dicho.hecha(quien));
      if (!(this.firsts & FIRST_CHIMENEA)) {
        this.firsts |= FIRST_CHIMENEA;
        sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: sim.agents.nameId[a], s: "aire:chimenea", x: AIRE.cronica.chimenea(quien) });
      }
      sim.people?.addThought(sim.agents.nameId[a], "termino_trabajo");
    }
    this.version++;
  }

  // ---------------------------------------------------------------- pantalla

  /** Objetos del aire del nivel z (de a cuatro: tipo, x, y, estado): chimeneas, velo de humo y plumas de la superficie. */
  objetos(z: number): Int16Array {
    const m = this.m;
    const out: number[] = [];
    const plane = m.w * m.h;
    if (z === 0) {
      // Plumas: las hogueras encendidas de la superficie y la salida de cada chimenea que tira humo.
      const dir = this.rumboHoy();
      const sa = stoneAgeOf(this.sim);
      if (sa) for (let h = 0; h < sa.hearthPos.length; h++) if (sa.hearthFuel[h] > 0 && sa.hearthPos[h] < plane) out.push(AireObj.Pluma, m.xOf(sa.hearthPos[h]), m.yOf(sa.hearthPos[h]), dir * 4 + 1);
      for (const c of this.chim) {
        if (c.done < c.depth) continue;
        const t = tierOf(this.humoEn(c.pos));
        if (t > 0) out.push(AireObj.Pluma, m.xOf(c.pos), m.yOf(c.pos), dir * 4 + t);
      }
      return Int16Array.from(out);
    }
    for (const c of this.chim) if (m.zOf(c.pos) === z) out.push(AireObj.Chimenea, m.xOf(c.pos), m.yOf(c.pos), c.done < c.depth ? 0 : this.humoEn(c.pos) >= HUMO_LIGERO ? 2 : 1);
    for (const [k, h] of [...this.humo].sort((a, b) => a[0] - b[0])) {
      const t = tierOf(h);
      if (t === 0 || m.zOf(k) !== z) continue;
      const b = this.bolsaDe(k);
      if (!b) continue;
      for (let j = 0; j < b.tiles.length; j++) out.push(AireObj.Humo, m.xOf(b.tiles[j]), m.yOf(b.tiles[j]), t);
    }
    return Int16Array.from(out);
  }

  /** Lo que la tarjeta de la casilla i dice del aire (null si nada). */
  tileInfo(i: number): AireTileInfo | null {
    const m = this.m;
    const out: AireTileInfo = {};
    const viento = VIENTO_HOY[this.vientoHoy()];
    const c = this.chim.find((k) => k.pos === i);
    if (c) {
      out.chimenea =
        c.done < c.depth
          ? { state: "obra", text: AIRE.chimeneaObra(c.done, c.depth) }
          : { state: "hecha", text: AIRE.chimeneaHecha(c.depth, this.tiro(TIRO_CHIMENEA, this.vientoHoy()), viento) };
      if (c.porque) out.chimenea.porque = AIRE.chimeneaPor(c.porque);
    }
    if (m.zOf(i) > 0 && m.walkable(i)) {
      const b = this.bolsaDe(i);
      const h = b ? (this.humo.get(b.key) ?? 0) : 0;
      if (b && h > 0) {
        let chim = 0;
        for (const k of this.chim) if (k.done >= k.depth && this.enBolsa(b, k.pos)) chim++;
        const t = tierOf(h);
        out.humo = { nivel: t, palabra: HUMO_PALABRA[t], text: AIRE.humo(HUMO_PALABRA[t], h, AIRE.salidas(chim, b.escSup + b.esc), viento), efecto: AIRE.humoEfecto(t) };
      }
    }
    return Object.keys(out).length ? out : null;
  }

  // ---------------------------------------------------------------- guardado

  serialize(): ArrayBuffer {
    const o: SavedBlock = {
      v: FORMAT,
      humo: [...this.humo].sort((a, b) => a[0] - b[0]),
      dias: [...this.dias].sort((a, b) => a[0] - b[0]),
      chim: this.chim.map((c) => ({ ...c })),
      veto: [...this.veto].sort((a, b) => a - b),
      card: this.card,
      cardPos: this.cardPos,
      firsts: this.firsts,
    };
    const u8 = new TextEncoder().encode(JSON.stringify(o));
    return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const o = parseAireBlob(buf);
    const size = this.m.size;
    const ok = (i: unknown): i is number => Number.isInteger(i) && (i as number) >= 0 && (i as number) < size;
    const par = (p: [number, number]) => ok(p[0]) && Number.isInteger(p[1]);
    this.humo = new Map(o.humo.filter(par).map(([k, h]) => [k, Math.max(0, Math.min(HUMO_TOPE, h))]));
    this.dias = new Map(o.dias.filter(par));
    this.chim = o.chim.filter((c) => ok(c.pos)).map((c) => ({ pos: c.pos, depth: c.depth | 0, done: c.done | 0, auto: c.auto ? 1 : 0, porque: typeof c.porque === "string" ? c.porque : "" }));
    this.veto = new Set(o.veto.filter(ok));
    this.card = o.card;
    this.cardPos = o.cardPos;
    this.firsts = o.firsts | 0;
  }
}

/** Valida un bloque "aire" (lanza si está dañado). */
export function parseAireBlob(buf: ArrayBuffer): SavedBlock {
  const o = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as Partial<SavedBlock>;
  if (!o || typeof o !== "object" || o.v !== FORMAT) throw new Error("bloque del aire inválido");
  const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
  const pares = (v: unknown) => arr<[number, number]>(v).filter((p) => Array.isArray(p) && p.length === 2);
  return {
    v: FORMAT,
    humo: pares(o.humo),
    dias: pares(o.dias),
    chim: arr<Chimenea>(o.chim).filter((c) => c && typeof c === "object"),
    veto: arr<number>(o.veto),
    card: typeof o.card === "number" ? o.card : -1,
    cardPos: typeof o.cardPos === "number" ? o.cardPos : -1,
    firsts: typeof o.firsts === "number" ? o.firsts : 0,
  };
}

/** Instala el aire: sistemas por hora y por día, el trabajo de la chimenea, la orden y el bloque de guardado. */
export function installAire(sim: Sim, st: SystemsState): Aire {
  const ai = new Aire(sim, st);
  modules.set(sim, ai);
  const blob = sim.restoreBlobs?.[AIRE_BLOB];
  if (blob) {
    ai.restore(blob);
    delete sim.restoreBlobs![AIRE_BLOB];
  }
  st.jobs.custom[JOB_CHIMENEA] = { ticks: CHIMENEA_TICKS, complete: (_id, t, a) => ai.completeChimenea(t, a), label: (w) => (w ? "Cavando la chimenea" : "Yendo a la chimenea"), n1: true };
  sim.onCommand("aire", (_s, c: Command) => {
    if (c.type !== "aire" || ![c.x, c.y, c.z].every(Number.isInteger) || !sim.map.inBounds(c.x, c.y, c.z)) return;
    const i = sim.map.idx(c.x, c.y, c.z);
    if (c.act === "chimenea") {
      if (c.on === false) ai.quitar(i);
      else ai.pedir(i);
    }
  });
  sim.onCommand("choose", (_s, c: Command) => {
    if (c.type === "choose") ai.onChoose(c.card, c.option);
  });
  const ob = obrasOf(sim);
  if (ob) ob.humoHook = (i) => ai.restaCalidad(i);
  sim.addSystem({ name: "humo", period: HOUR, offset: 23, run: () => ai.hora() });
  sim.addSystem({ name: "aire", period: TICKS_PER_DAY, offset: 611, run: () => ai.dia() });
  sim.saveHooks.set(AIRE_BLOB, () => ai.serialize());
  return ai;
}

// Fase 11, tramo 11g (src/core/sellado): el cuarto sellado como bolsa que no se mezcla. Las puertas selladas cerradas
// cortan el relleno del cuarto (el humo no sale por ellas); sin el tramo no hay puertas y todo es como antes.
const puertasSelladas = new WeakMap<Aire, (i: number) => boolean>();
export function sellarBolsas(ai: Aire, esPuerta: (i: number) => boolean): void {
  puertasSelladas.set(ai, esPuerta);
  olvidarBolsas(ai);
}
/** Las puertas cambiaron sin que cambie el mapa: los cuartos se rehacen en la próxima mirada. */
export function olvidarBolsas(ai: Aire): void {
  (ai as unknown as { cacheVer: number }).cacheVer = -1;
}
