/**
 * Fase 8e, tramo C1: la fauna fantástica (docs/diseno.md, "Criaturas fantásticas", "El bestiario base"; decisión
 * "Fase 8e, tramo C1: la fauna fantástica" en docs/decisiones.md).
 *
 * Las 14 especies de SPECIES (8 a 21) viven en los mismos arreglos de siempre (`Fauna` de stoneage.ts: la caza, la
 * tarjeta del animal y el dibujo las tratan igual), pero llegan, se mueven y hacen lo suyo aquí, con su propio flujo
 * de azar (FLUJO_CRIATURAS), así el azar de la fauna de antes no cambia. Cada una con lo que la atrae, lo que la aleja,
 * lo que deja y cómo avisa (CRIATURA[sp] y los textos de src/content/criaturas.ts):
 *
 *  - bramador: la manada de 12 a 30 es UN GRUPO (bloque: cuántos, ruta y fase) con como mucho BRAMADOR_VISIBLES
 *    animales a la vista en los arreglos: así cabe en FAUNA_CAP (48) sin quitar ranuras a la fauna de antes. Pasa una
 *    vez al año por su ruta: la tierra tiembla 3 días antes (pensamiento), polvo y carta 1 día antes, cruza en un día
 *    pisoteando los huertos de arriba de la ruta y a quien se quede en ella; una hoguera encendida junto a la ruta la
 *    desvía a la vecina. A veces queda un rezagado unos días.
 *  - riscón: en primavera topa piedras sueltas junto a la boca (marcadas 2 días antes); caen como piedra para la
 *    colonia o golpean (leve) a quien esté al lado. La cantera los aleja; la piedra de sal los lleva lejos.
 *  - escarchón: en invierno, bajo la nieve, va hacia el olor de la comida al fuego de arriba (o al cebo); túneles de
 *    nieve y huellas antes; caza como fiera, pero solo después de su aviso.
 *  - zahorillo: al alba se posan en corro sobre el agua honda (2 o 3 niveles abajo: dice la verdad). Si se caza a
 *    uno, la bandada se va una estación.
 *  - bocalodo: en la orilla de la charca de arriba; burbujas y "el corzuelo no volvió" antes; embosca a quien saca
 *    agua siempre del mismo punto. Sin charca a su lado, se va.
 *  - mañoso: la tropa roba lo suelto de afuera (herramientas, mineral); el humo los aleja; el tocón con baratijas los
 *    vuelve tratables y a veces dejan frutos.
 *  - cornamusgo: en verano baja despacio a los huertos de arriba (se lo ve venir 2 días); el humo junto al huerto lo
 *    espanta.
 *  - brasilla: lagartija de luz en la capa alta; huye del fuego (C2 la cría).
 *  - velatriz: tiende velos en los pasillos de la capa alta; quien entra queda enredado medio día (sin herida); el humo
 *    los quema.
 *  - tamborileros: un nido en la roca blanda de la capa media que cava hacia el calor; tamborileo 5 días antes de abrir
 *    paso; la roca dura los frena; el humo en el nido los echa.
 *  - rumiapiedra: come la veta abierta que nadie trabaja (raspaduras un día antes); el pico la aleja.
 *  - oyelejos: el ruido del pico en lo hondo lo trae (eco 2 días antes); el silencio lo aleja.
 *  - ascuana: busca los fuegos de lo hondo (piedra caliente antes); el fuego no se enfría; el agua la aleja.
 *  - albadón: una vez cada 20 a 40 años según el salvajismo de la celda: rumor 10 días antes, carta al llegar (cazar o
 *    dejarlo pasar), se va a los días; se defiende si lo cazan.
 *
 * Nada daña sin su escalera (senales.ts): `aviso[k]` es el tick de la primera señal del animal y no ataca, ni pisotea,
 * ni topa piedras sobre alguien, ni abre paso antes de `diasAviso`. Las heridas pasan por `injure` (events/effects.ts)
 * como las de siempre; no hay muertes nuevas. La crónica lleva el prefijo "criatura:" (`criatura:<especie>:<qué>`).
 *
 * Solo en partidas con mundo (como la historia y el exterior): sin mundo la montaña de siempre queda igual, y la
 * política de caza de stoneage.ts se alarga a NUM_SPECIES solo aquí (después de liveRestore, en `alCargar`).
 *
 * Costo: una pasada cada PERIOD ticks por los animales de este módulo (≤ RANURAS_MAX) y una pasada al día por las
 * listas fijas (rastros 64, velos 32, nidos 16). Bloque "criaturas" (JSON, FORMAT 1, ≤ 2 KB).
 */
import { CRIATURA, SENAL_TEXTO, PORQUE, FAUNA_CRIATURAS as T, CRIANZA_TEXTO } from "../../content/criaturas";
import { dificultadDe, type Dificultad } from "../../content/dificultad";
import { Activity, Tier } from "../agents";
import { TICKS_PER_DAY, TICKS_PER_SEASON, TICKS_PER_YEAR, DAYS_PER_SEASON, dateOf } from "../calendar";
import { HechoTipo } from "../cronica/api";
import { eventsOf } from "../events";
import { injure } from "../events/effects";
import { exteriorOf } from "../exterior";
import { Mark, Tile } from "../map";
import { Geology } from "../world/site";
import { MATERIAL_DEFS } from "../materials";
import type { Rng } from "../rng";
import type { Command, Sim } from "../sim";
import type { SystemsState } from "../systems/state";
import { cancelJob, releaseJob } from "../systems/jobs";
import { JOB_HUNT } from "../systems/worktypes";
import {
  Beast, NO_SPECIES, NUM_SPECIES, NUM_SPECIES_BASE, SPECIES, faunaPlan, type FaunaPlan, BRAMADOR_VISIBLES,
  SP_BRAMADOR, SP_RISCON, SP_ESCARCHON, SP_ZAHORILLO, SP_BOCALODO, SP_MANOSO, SP_CORNAMUSGO, SP_VELATRIZ,
  SP_TAMBORILERO, SP_RUMIAPIEDRA, SP_OYELEJOS, SP_ASCUANA, SP_ALBADON, SP_CORZUELO, CAPA_MEDIA_Z, CAPA_HONDA_Z,
} from "../systems/fauna";
import { stoneAgeOf, stoneAgeSystemOf, type StoneAge } from "../systems/stoneage";
import { huertosOf } from "../systems/huertos";
import {
  FAUNA_ARRIVE_PCT, FAUNA_ATTACK_COOLDOWN, FAUNA_ATTACK_HIT_PCT, FAUNA_GRAVE_PCT, FAUNA_DANGER_FROM_DAY, FAUNA_GROWN_TICKS,
} from "../systems/tuning";
import { worldOf } from "../world";
import { CRIATURAS_BLOB, FLUJO_CRIATURAS, NIDOS_MAX, VELOS_MAX, TAMBORILEROS_FUERA_MAX, NIDO_STRIDE, VELO_STRIDE, PREFIJO_CRIATURA, type EntradaBestiario } from "./api";
import { Rastros, RASTRO_W, listo, diasAviso } from "./senales";

export const CRIATURAS_FORMAT = 1;
/** Cada cuántos ticks se mueven y hacen lo suyo (diseño: "cada 10 ticks"). */
export const PERIOD = 10;
const OFFSET = 6;
/** La pasada del día (llegadas, listas fijas, el paso, los nidos), poco después del alba. */
const DIA_OFFSET = 60;
/** Ranuras de `Fauna` que pueden ocupar las criaturas a la vez: el resto queda para la fauna de antes. */
export const RANURAS_MAX = 16;
/** Nidos de tamborileros a la vez en un mapa (la lista guarda hasta NIDOS_MAX). */
const NIDOS_LOCAL = 2;
/** Casillas del túnel que recuerda cada nido. */
const TUNEL_MAX = 40;
/** Roca dura (dureza %): los tamborileros no la cavan. */
const ROCA_DURA = 120;
/** Ruido del pico en lo hondo (colono-pasadas) que trae al oyelejos. */
const RUIDO_OYE = 60;
/** Usos del mismo punto de la charca que hacen que el bocalodo embosque. */
const BOCA_PUNTO = 12;

const art = (name: string) => (name.endsWith("a") ? "una" : "un");
const Art = (name: string) => (name.endsWith("a") ? "Una" : "Un");
/** Cuántas criaturas puede haber de una especie, por si el plan no la tiene (0). */
const esCriatura = (sp: number) => sp >= NUM_SPECIES_BASE && sp < NUM_SPECIES;

/** Lo guardado (JSON). */
interface CriaturasBlob {
  f: number;
  av: number[];
  ob: number[];
  ra: number[];
  ve: number[];
  ni: number[][];
  ruta: number[];
  paso: number[];
  alb: number[];
  zah: number[];
  toco: number[];
  cebo: number[];
  sal: number;
  boca: number[];
  ri: number[];
  ruido: number;
  pr: number;
  en: number[];
  pis: number[];
}

/** Valida un bloque "criaturas" (lanza Error si está dañado; null si es de otro formato: empieza de cero). */
export function parseCriaturasBlob(buf: ArrayBuffer): CriaturasBlob | null {
  const d = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as CriaturasBlob;
  if (d.f !== CRIATURAS_FORMAT) return null;
  const ints = (v: unknown) => Array.isArray(v) && v.every((x) => Number.isInteger(x));
  if (![d.av, d.ob, d.ra, d.ve, d.ruta, d.paso, d.alb, d.zah, d.toco, d.cebo, d.boca, d.ri, d.en, d.pis].every(ints)) throw new Error("criaturas: bloque dañado");
  if (!Array.isArray(d.ni) || !d.ni.every(ints) || ![d.sal, d.ruido, d.pr].every((x) => Number.isInteger(x))) throw new Error("criaturas: bloque dañado");
  if (d.ra.length % RASTRO_W !== 0 || d.ve.length % 3 !== 0 || d.en.length % 2 !== 0) throw new Error("criaturas: listas dañadas");
  return d;
}

export class FaunaFantastica {
  readonly W: number;
  readonly H: number;
  readonly plane: number;
  private planC: FaunaPlan | null = null;
  private planD = -1;
  /** La fauna del lugar según su hondura; se rehace si el mapa creció hacia abajo (6c-3, src/core/marco). Pura. */
  get plan(): FaunaPlan {
    const d = this.sim.map.d;
    if (!this.planC || this.planD !== d) {
      this.planC = faunaPlan(this.sim.site, FAUNA_ARRIVE_PCT, d, this.salvaje);
      this.planD = d;
    }
    return this.planC;
  }
  readonly rng: Rng;
  /** Por ranura de Fauna: tick de la primera señal (−1: nadie avisó) y casilla meta de su conducta (−1). */
  aviso: number[];
  meta: number[];
  readonly rastros = new Rastros();
  /** Velos de a 3: casilla, roto (0/1), tick. */
  velos: number[] = [];
  /** Nidos: [casilla, tamaño 0..2, frente del túnel, tick del primer tamborileo (−1), tick, frenado (0/1), ...túnel]. */
  nidos: number[][] = [];
  /** Ruta del paso de los bramadores: [lado (0: oeste→este, 1: norte→sur), carril]; vacía sin bramadores. */
  ruta: number[] = [];
  /** El paso del año: [año, día del año, fase (0 nada, 1 tembló, 2 polvo y carta, 3 cruza, 4 pasó, 5 no vino), cuántos, desvío, ranura del rezagado, hasta]. */
  paso: number[] = [-1, 0, 0, 0, 0, -1, 0];
  /** Albadón: [tick de la próxima llegada, fase (0 espera, 1 rumor, 2 aquí), hasta, carta]. */
  alb: number[] = [-1, 0, 0, -1];
  /** Zahorillos: [fuera hasta, casilla del corro (−1), estación del corro]. */
  zah: number[] = [0, -1, -1];
  /** El tocón de los mañosos [casilla, tick] y el cebo [casilla, hasta]. */
  toco: number[] = [-1, 0];
  cebo: number[] = [-1, 0];
  /** La piedra de sal para los riscones (−1). */
  sal = -1;
  /** El mismo punto de la charca: [casilla de agua, usos]. */
  boca: number[] = [-1, 0];
  /** Piedras sueltas que van a caer: [casilla, tick]. */
  ri: number[] = [];
  /** Ruido del pico en lo hondo (decae cada día) y la casilla de la última vez. */
  ruido = 0;
  ruidoPos = -1;
  /** Especies ya vistas (bit por especie: el primer hecho de la crónica). */
  pr = 0;
  /** Enredados en un velo: de a 2 [colono, hasta]. */
  en: number[] = [];
  /** Bancales ya pisoteados en este paso. */
  pis: number[] = [];
  /** Colonos N0 vivos de la pasada (posiciones). */
  private dN = 0;
  private dA = new Int32Array(64);
  private dP = new Int32Array(64);
  private dX = new Int32Array(64);
  private dY = new Int32Array(64);
  private dZ = new Int32Array(64);
  /** Los colonos por cubetas de 8 × 8 casillas por nivel (cabeza y siguiente), para no recorrerlos a todos. */
  private cub: Int32Array;
  private sig = new Int32Array(64);
  private readonly CW: number;
  private readonly CH: number;
  /** Algo se cava cerca en esta pasada, por nivel (ruido de cantera y del pico). */
  private picos: number[] = [];
  /** Carta del albadón (no se guarda aparte: va en `alb`). */
  /** 8e (C2, criaturas/crianza.ts): criados (los mueve la crianza), luz viva de las brasillas y guardianes. */
  criadoHook: ((k: number) => boolean) | null = null;
  luzVivaHook: ((i: number) => boolean) | null = null;
  guardaHook: ((i: number) => boolean) | null = null;

  constructor(readonly sim: Sim, readonly st: SystemsState, readonly stone: StoneAge, salvaje: number) {
    this.W = sim.map.w;
    this.H = sim.map.h;
    this.plane = this.W * this.H;
    this.rng = sim.stream(FLUJO_CRIATURAS);
    const cap = stone.fauna.cap;
    this.aviso = new Array<number>(cap).fill(-1);
    this.meta = new Array<number>(cap).fill(-1);
    this.salvaje = salvaje;
    this.CW = (this.W + 7) >> 3;
    this.CH = (this.H + 7) >> 3;
    this.cub = new Int32Array(this.CW * this.CH * sim.map.d).fill(-1);
  }
  readonly salvaje: number;

  get dif(): Dificultad & { avisoExtraDias?: number } {
    const d = exteriorOf(this.sim)?.dif ?? dificultadDe("clasico");
    // 8e (C5, criaturas/oficios.ts): con "Rastreo" toda fiera avisa un día antes (senales.ts, `avisoExtraDias`).
    const extra = this.avisoExtraHook?.() ?? 0;
    if (extra <= 0) return d;
    if (this.difExtra?.[0] !== d || this.difExtra[1] !== extra) this.difExtra = [d, extra, { ...d, avisoExtraDias: extra }];
    return this.difExtra[2];
  }
  /** 8e (C5): días que se suman al aviso de las fieras (Rastreo), y la dificultad con ellos, en caché. */
  avisoExtraHook: (() => number) | null = null;
  private difExtra: [Dificultad, number, Dificultad & { avisoExtraDias: number }] | null = null;
  private era(): number {
    return (eventsOf(this.sim)?.ctx.eraNum() ?? 1) - 1;
  }

  // ---------------------------------------------------------------- geometría

  private x(i: number): number {
    return i % this.W;
  }
  private y(i: number): number {
    return Math.floor(i / this.W) % this.H;
  }
  private z(i: number): number {
    return Math.floor(i / this.plane);
  }
  private dist(i: number, j: number): number {
    if (this.z(i) !== this.z(j)) return 1e9;
    return Math.max(Math.abs(this.x(i) - this.x(j)), Math.abs(this.y(i) - this.y(j)));
  }
  private vecina(i: number, dir: number): number {
    const x = this.x(i), y = this.y(i);
    if (dir === 0) return x > 0 ? i - 1 : -1;
    if (dir === 1) return x < this.W - 1 ? i + 1 : -1;
    if (dir === 2) return y > 0 ? i - this.W : -1;
    return y < this.H - 1 ? i + this.W : -1;
  }
  private lit(i: number): boolean {
    return stoneAgeSystemOf(this.sim)?.lit(i) ?? false;
  }
  private puedePisar(sp: number, j: number): boolean {
    const m = this.sim.map;
    if (!m.walkable(j) || m.tiles[j] === Tile.Hearth) return false;
    if (SPECIES[sp].shy && (this.lit(j) || this.luzVivaHook?.(j))) return false;
    if (sp === SP_BOCALODO && !this.junto(j, Tile.Water, 1)) return false; // no deja la orilla
    return true;
  }
  /** ¿Hay una casilla de ese tipo a `r` o menos (mismo nivel)? */
  private junto(i: number, t: Tile, r: number): boolean {
    const m = this.sim.map;
    const x = this.x(i), y = this.y(i), z = this.z(i);
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        if (!m.inBounds(x + dx, y + dy, z)) continue;
        if (m.tiles[m.idx(x + dx, y + dy, z)] === t) return true;
      }
    return false;
  }
  /** Paso que acerca (sign −1) o aleja (sign 1) del punto (tx, ty); −1 si no hay. */
  private paso1(sp: number, i: number, tx: number, ty: number, sign: number): number {
    const dx0 = Math.abs(this.x(i) - tx), dy0 = Math.abs(this.y(i) - ty);
    let best = -1, bv = Math.max(dx0, dy0), bm = dx0 + dy0;
    for (let dir = 0; dir < 4; dir++) {
      const j = this.vecina(i, dir);
      if (j < 0 || !this.puedePisar(sp, j)) continue;
      const ax = Math.abs(this.x(j) - tx), ay = Math.abs(this.y(j) - ty);
      const d = Math.max(ax, ay), man = ax + ay;
      const mejor = sign > 0 ? d > bv || (d === bv && man > bm) : d < bv || (d === bv && man < bm);
      if (mejor) {
        best = j;
        bv = d;
        bm = man;
      }
    }
    return best;
  }
  /** Texto de dónde queda una casilla respecto del centro del mapa ("al norte", "junto a la boca"). */
  donde(i: number): string {
    const dx = this.x(i) - (this.W >> 1), dy = this.y(i) - (this.H >> 1);
    const z = this.z(i);
    const lado = Math.abs(dx) < 6 && Math.abs(dy) < 6 ? "cerca del campamento" : Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "al este" : "al oeste") : dy > 0 ? "al sur" : "al norte";
    return z > 0 ? `${lado}, en el nivel ${z}` : lado;
  }

  // ---------------------------------------------------------------- colonos

  private juntarColonos(): void {
    const ag = this.sim.agents;
    if (this.dA.length < ag.count) {
      const n = Math.max(ag.count, this.dA.length * 2);
      this.dA = new Int32Array(n);
      this.dP = new Int32Array(n);
      this.dX = new Int32Array(n);
      this.dY = new Int32Array(n);
      this.dZ = new Int32Array(n);
      this.sig = new Int32Array(n);
    }
    // Fase 6c-3: el mapa creció hacia abajo (src/core/marco).
    if (this.cub.length < this.CW * this.CH * this.sim.map.d) this.cub = new Int32Array(this.CW * this.CH * this.sim.map.d);
    this.cub.fill(-1);
    const CW = this.CW, CH = this.CH, cub = this.cub, sig = this.sig;
    const W = this.W, H = this.H, plane = this.plane;
    let n = 0;
    const jobs = this.st.jobs;
    this.picos.length = 0;
    for (let a = 0; a < ag.count; a++) {
      if (ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead) continue;
      const p = ag.pos[a];
      this.dA[n] = a;
      this.dP[n] = p;
      this.dX[n] = p % W;
      this.dY[n] = Math.floor(p / W) % H;
      const z = Math.floor(p / plane);
      this.dZ[n] = z;
      const c = (z * CH + (this.dY[n] >> 3)) * CW + (this.dX[n] >> 3);
      sig[n] = cub[c];
      cub[c] = n;
      n++;
      // Quien cava ahora (excavar o escalera): el ruido de la cantera y del pico.
      const id = ag.job[a];
      if (ag.activity[a] === Activity.Working && id >= 0 && (jobs.kind[id] === Mark.Dig || jobs.kind[id] === Mark.Stair)) this.picos.push(jobs.target[id] >= 0 ? jobs.target[id] : ag.pos[a]);
    }
    this.dN = n;
  }
  /** Índice (en la lista) del colono más cercano a `r` o menos en el mismo nivel; −1 si no hay. */
  private cercano(i: number, r: number, soloAndando = false): number {
    const ag = this.sim.agents;
    const x = this.x(i), y = this.y(i), z = this.z(i);
    const dX = this.dX, dY = this.dY, cub = this.cub, sig = this.sig, CW = this.CW;
    let best = -1, bd = r + 1;
    if (this.dN === 0 || z >= this.sim.map.d) return -1;
    const cx0 = Math.max(0, (x - r) >> 3), cx1 = Math.min(CW - 1, (x + r) >> 3);
    const cy0 = Math.max(0, (y - r) >> 3), cy1 = Math.min(this.CH - 1, (y + r) >> 3);
    for (let cy = cy0; cy <= cy1; cy++)
      for (let cx = cx0; cx <= cx1; cx++)
        for (let k = cub[(z * this.CH + cy) * CW + cx]; k >= 0; k = sig[k]) {
          const ax = dX[k] - x, ay = dY[k] - y;
          const d = Math.max(ax < 0 ? -ax : ax, ay < 0 ? -ay : ay);
          // El más cercano; a igual distancia, el primero de la lista (no depende del orden de las cubetas).
          if (d > bd || (d === bd && (d > r || k > best))) continue;
          if (soloAndando && ag.activity[this.dA[k]] !== Activity.Walking) continue;
          bd = d;
          best = k;
        }
    return best;
  }
  private picoCerca(i: number, r: number): number {
    for (const p of this.picos) if (this.dist(i, p) <= r) return p;
    return -1;
  }
  private nombre(a: number): string {
    return this.sim.names[this.sim.agents.nameId[a]] ?? "Alguien";
  }

  // ---------------------------------------------------------------- señales y crónica

  /** Una señal de la escalera: el rastro en el mapa y la línea de quien lo vio (con su pensamiento). */
  private senal(k: number, sp: number, pos: number, rastro: Parameters<Rastros["poner"]>[1] | null, texto: string, pensamiento = "vio_rastro"): void {
    const t = this.sim.tick;
    if (rastro) this.rastros.poner(pos, rastro, sp, t);
    if (k >= 0 && this.aviso[k] < 0) this.aviso[k] = t;
    const n = this.cercano(pos, 40);
    const quien = n >= 0 ? this.nombre(this.dA[n]) : "Alguien";
    if (n >= 0) this.sim.people?.addThought(this.sim.agents.nameId[this.dA[n]], pensamiento);
    const f = SENAL_TEXTO[texto];
    if (f) this.sim.say(f(quien, this.donde(pos)));
  }
  private hecho(sp: number, que: string, x: string, i: 1 | 2 = 1, a = -1): void {
    this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i, s: `${PREFIJO_CRIATURA}${SPECIES[sp].id}:${que}`, x, ...(a >= 0 ? { a } : {}) });
  }
  /** La primera vez que se ve una especie: a la crónica (y al bestiario). */
  private vista(sp: number, pos: number): void {
    if (this.pr & (1 << sp)) return;
    this.pr |= 1 << sp;
    this.hecho(sp, "vista", T.cronica.vista(SPECIES[sp].plural));
    this.sim.say(T.vista(SPECIES[sp].plural, this.donde(pos)));
  }

  // ---------------------------------------------------------------- daño (siempre después del aviso)

  /** "¿Por qué?" de la criatura: qué la trajo y qué la habría alejado. */
  porque(sp: number): string {
    const p = PORQUE[SPECIES[sp].id];
    return p ? `${p.trae} ${p.aleja}` : "";
  }
  private herir(a: number, grave: boolean, sp: number, como: string): void {
    const sim = this.sim;
    const pid = sim.agents.nameId[a];
    const def = SPECIES[sp];
    const by = `${Art(def.name)} ${def.name}`;
    const cause = `${como} ${this.porque(sp)}`;
    const mod = eventsOf(sim);
    if (mod) injure(mod.ctx, pid, grave, `Fue el ataque de ${by.toLowerCase()}. ${cause}`, "mordida");
    sim.people?.addThought(pid, "ataque_fiera");
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Ataque, i: grave ? 2 : 1, a: pid, s: by, n: grave ? 1 : 0 });
    const s = this.stone;
    const year = dateOf(sim.tick).year;
    if (s.attackYear !== year) {
      s.attackYear = year;
      s.attacksYear = 0;
      s.woundsYear = 0;
    }
    s.attacksYear++;
    s.woundsYear++;
    const name = this.nombre(a);
    if (grave)
      sim.addCard({
        title: `${by} hirió a ${name}`,
        text: `${name} quedó malherido y tendrá que guardar reposo unos días. ${PORQUE[def.id]?.aleja ?? ""}`,
        options: [],
        personId: pid,
        gravity: "mala",
        source: "fauna:ataque",
        cause,
      });
    else sim.say(`${by} hirió levemente a ${name}.`);
  }
  /** La fiera k ataca al colono a (como las de antes: puede errar; enfriamiento entre ataques). */
  private atacar(k: number, a: number, como: string, golpe = FAUNA_ATTACK_HIT_PCT): void {
    const f = this.stone.fauna;
    const sim = this.sim;
    f.cd[k] = sim.tick + FAUNA_ATTACK_COOLDOWN;
    if (f.mark[k] === 0) f.mark[k] = 2; // la que atacó queda marcada para cazar (defensa), como las de antes
    const sp = f.species[k];
    if (this.rng.int(100) >= golpe) {
      sim.say(`${this.nombre(a)} esquivó ${art(SPECIES[sp].name)} ${SPECIES[sp].name}.`);
      return;
    }
    this.herir(a, this.rng.int(100) < FAUNA_GRAVE_PCT, sp, como);
  }

  // ---------------------------------------------------------------- animales

  private cuantas(): number {
    const f = this.stone.fauna;
    let n = 0;
    for (let k = 0; k < f.cap; k++) if (esCriatura(f.species[k])) n++;
    return n;
  }
  private deEspecie(sp: number): number {
    const f = this.stone.fauna;
    let n = 0;
    for (let k = 0; k < f.cap; k++) if (f.species[k] === sp && f.state[k] !== Beast.Leave && !this.criadoHook?.(k)) n++;
    return n;
  }
  /** Agrega un animal de este módulo (−1 si no hay ranura o se llegó al tope propio). */
  private agregar(sp: number, pos: number): number {
    const f = this.stone.fauna;
    if (this.cuantas() >= RANURAS_MAX) return -1;
    const k = f.add(sp, pos, this.sim.tick - FAUNA_GROWN_TICKS);
    if (k >= 0) {
      this.aviso[k] = -1;
      this.meta[k] = -1;
    }
    return k;
  }
  private quitar(k: number): void {
    const f = this.stone.fauna;
    const id = f.job[k];
    const jobs = this.st.jobs;
    if (id >= 0 && jobs.target[id] >= 0 && jobs.kind[id] === JOB_HUNT) cancelJob(this.sim, this.st, id);
    f.remove(k);
    this.aviso[k] = -1;
    this.meta[k] = -1;
  }
  /** Casilla abierta en un borde de la superficie (−1 si no hay en 12 intentos). */
  private borde(sp: number): number {
    const m = this.sim.map;
    for (let t = 0; t < 12; t++) {
      const side = this.rng.int(4);
      const along = this.rng.int(side < 2 ? this.H : this.W);
      const x = side === 0 ? 0 : side === 1 ? this.W - 1 : along;
      const y = side < 2 ? along : side === 2 ? 0 : this.H - 1;
      const i = m.idx(x, y, 0);
      if (m.tiles[i] === Tile.Open && this.puedePisar(sp, i)) return i;
    }
    return -1;
  }
  /** Casilla abierta al azar en el nivel z, lejos de los colonos y de la luz (−1 si no hay). */
  private hueco(sp: number, z: number, tries = 24, cond?: (i: number) => boolean): number {
    const m = this.sim.map;
    if (z < 0 || z >= m.d) return -1;
    for (let t = 0; t < tries; t++) {
      const i = m.idx(this.rng.int(this.W), this.rng.int(this.H), z);
      if (m.tiles[i] !== Tile.Open || !this.puedePisar(sp, i) || this.lit(i)) continue;
      if (this.cercano(i, 8) >= 0) continue;
      if (cond && !cond(i)) continue;
      return i;
    }
    return -1;
  }
  private vecinaLibre(sp: number, i: number): number {
    const s0 = this.rng.int(4);
    for (let t = 0; t < 4; t++) {
      const j = this.vecina(i, (s0 + t) % 4);
      if (j >= 0 && this.puedePisar(sp, j) && this.sim.map.tiles[j] === Tile.Open) return j;
    }
    return i;
  }
  private manada(sp: number, at: number, n: number): number {
    let first = -1;
    let p = at;
    for (let c = 0; c < n; c++) {
      const k = this.agregar(sp, p);
      if (k < 0) break;
      if (first < 0) first = k;
      p = this.vecinaLibre(sp, p);
    }
    return first;
  }

  // ---------------------------------------------------------------- pasada del día

  dia(): void {
    const sim = this.sim;
    const t = sim.tick;
    const d = dateOf(t);
    const day = Math.floor(t / TICKS_PER_DAY);
    this.juntarColonos();
    this.rastros.limpiar(t);
    this.ruido = Math.max(0, (this.ruido * 2) >> 2); // el silencio de un día lo baja a la mitad
    this.llegadas(d.season, day);
    this.pasoDelAnio(d.year, day);
    this.albadonDia();
    this.riscones(d.season);
    this.zahorillos(d.season);
    this.manosos();
    this.velasDia();
    this.nidosDia();
    this.ruidoHondo();
    // Lo que dejó de servir.
    if (this.cebo[0] >= 0 && t >= this.cebo[1]) this.cebo[0] = -1;
  }

  /** Las que llegan solas: superficie por el borde, cavernas en su capa. El paso, el albadón y el nido van aparte. */
  private llegadas(season: number, day: number): void {
    const f = this.stone.fauna;
    const era = this.era();
    for (let sp = NUM_SPECIES_BASE; sp < NUM_SPECIES; sp++) {
      const cap = this.plan.caps[sp];
      const def = SPECIES[sp];
      const c = CRIATURA[sp];
      if (cap <= 0 || !c || era < c.era || !def.seasons[season]) continue;
      if (sp === SP_BRAMADOR || sp === SP_ALBADON || sp === SP_TAMBORILERO || sp === SP_OYELEJOS) continue;
      if (def.dangerous && day < FAUNA_DANGER_FROM_DAY) continue;
      if (sp === SP_ZAHORILLO && this.sim.tick < this.zah[0]) continue;
      const n = this.deEspecie(sp);
      if (n > 0 || f.live >= f.cap) continue; // llega la que falta (una manada o una sola)
      if (this.rng.int(100) >= this.plan.arrivePct) continue;
      const herd = Math.min(cap, def.herd[0] + this.rng.int(def.herd[1] - def.herd[0] + 1));
      let at = -1;
      if (!def.cave) {
        if (sp === SP_BOCALODO) at = this.hueco(sp, 0, 48, (i) => this.junto(i, Tile.Water, 1));
        else at = this.borde(sp);
      } else if (sp === SP_ASCUANA) {
        const h = this.fuegoHondo();
        if (h >= 0) at = this.hueco(sp, this.z(h), 24, (i) => this.dist(i, h) <= 20 && !this.junto(i, Tile.Water, 2));
      } else {
        const z0 = sp === SP_RUMIAPIEDRA ? CAPA_MEDIA_Z : def.minZ;
        const z1 = Math.min(this.sim.map.d - 1, sp === SP_RUMIAPIEDRA ? CAPA_HONDA_Z - 1 : CAPA_MEDIA_Z - 1 + (sp === SP_VELATRIZ ? 3 : 0));
        if (z1 >= z0) at = this.hueco(sp, z0 + this.rng.int(z1 - z0 + 1), 24, sp === SP_VELATRIZ ? (i) => this.junto(i, Tile.Water, 6) || this.sim.site.geology === Geology.Caliza : undefined);
      }
      if (at < 0) continue;
      const k = this.manada(sp, at, herd);
      if (k < 0) continue;
      this.vista(sp, at);
      this.alLlegar(k, sp, at);
    }
  }

  /** Lo que se ve al llegar (la primera señal de las que hieren). */
  private alLlegar(k: number, sp: number, at: number): void {
    const f = this.stone.fauna;
    switch (sp) {
      case SP_ESCARCHON: {
        const meta = this.metaEscarchon();
        this.meta[k] = meta;
        // Túneles de nieve en hilera hacia lo que huele, y huellas.
        let p = at;
        if (meta >= 0) for (let s = 0; s < 3; s++) {
          const j = this.paso1(sp, p, this.x(meta), this.y(meta), -1);
          if (j < 0) break;
          this.rastros.poner(j, "tunel_nieve", sp, this.sim.tick);
          p = j;
        }
        this.senal(k, sp, at, "huellas", "escarchon_huellas");
        break;
      }
      case SP_BOCALODO: {
        this.senal(k, sp, at, "burbujas", "bocalodo_burbujas");
        // "El corzuelo no volvió del agua": se lleva una presa mansa que andaba cerca.
        for (let j = 0; j < f.cap; j++) {
          if (f.species[j] !== SP_CORZUELO || this.dist(f.pos[j], at) > 8) continue;
          this.quitar(j);
          this.senal(k, sp, at, null, "bocalodo_no_volvio");
          break;
        }
        break;
      }
      case SP_MANOSO:
        this.aviso[k] = this.sim.tick;
        this.sim.say(T.chillidos);
        break;
      case SP_VELATRIZ:
      case SP_ASCUANA:
      case SP_CORNAMUSGO:
        break; // avisan cuando van hacia algo (velo, fuego, huerto)
      default:
        break;
    }
  }

  /** Lo que huele el escarchón: la hoguera de la superficie más cercana al centro (la comida al fuego); −1 si no hay. */
  private metaEscarchon(): number {
    if (this.cebo[0] >= 0) return this.cebo[0];
    const s = this.stone;
    let best = -1, bd = 1e9;
    const c = this.sim.map.idx(this.W >> 1, this.H >> 1, 0);
    for (let h = 0; h < s.hearthPos.length; h++) {
      const p = s.hearthPos[h];
      if (this.z(p) !== 0) continue;
      const d = this.dist(p, c);
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    return best >= 0 ? best : this.bocaCercana(c);
  }

  // ---------------------------------------------------------------- pasada de movimiento (cada PERIOD ticks)

  run(): void {
    const f = this.stone.fauna;
    let alguna = false;
    if (f.live > 0) for (let k = 0; k < f.cap && !alguna; k++) if (esCriatura(f.species[k])) alguna = true;
    if (!alguna && this.velos.length === 0 && this.en.length === 0) return;
    this.juntarColonos();
    this.enredados();
    if (!alguna) return;
    this.ruidoPasada();
    const tick = this.sim.tick;
    const dif = this.dif;
    for (let k = 0; k < f.cap; k++) {
      const sp = f.species[k];
      if (!esCriatura(sp) || this.criadoHook?.(k)) continue; // 8e (C2): los criados los mueve la crianza
      const def = SPECIES[sp];
      const i = f.pos[k];
      if (!this.sim.map.walkable(i)) {
        this.quitar(k);
        continue;
      }
      if (f.state[k] === Beast.Leave) {
        this.irse(k, sp, i);
        continue;
      }
      // Lo propio de cada una.
      if (this.conducta(k, sp, i, tick, dif)) continue;
      // Huye de quien camina cerca (el que acecha quieto no la espanta).
      if (def.flee > 0) {
        const n = this.cercano(i, def.flee, true);
        if (n >= 0) {
          f.state[k] = Beast.Flee;
          const j = this.paso1(sp, i, this.x(this.dP[n]), this.y(this.dP[n]), 1);
          if (j >= 0) f.pos[k] = j;
          continue;
        }
      }
      // Las fieras, solo después de su aviso.
      if (def.aggro > 0 && listo(this.aviso[k], tick, sp, dif) && this.cazaFiera(k, sp, i, tick)) continue;
      f.state[k] = Beast.Wander;
      this.vagar(k, sp, i, def.roam);
    }
  }

  private vagar(k: number, sp: number, i: number, roam: number): void {
    if (this.rng.int(100) >= roam) return;
    const j = this.vecina(i, this.rng.int(4));
    if (j >= 0 && this.puedePisar(sp, j)) this.stone.fauna.pos[k] = j;
  }
  private hacia(k: number, sp: number, i: number, meta: number, roam = 100): boolean {
    if (this.rng.int(100) >= roam) return true;
    const j = this.paso1(sp, i, this.x(meta), this.y(meta), -1);
    if (j >= 0) this.stone.fauna.pos[k] = j;
    return j >= 0;
  }
  private irse(k: number, sp: number, i: number): void {
    if (SPECIES[sp].cave) {
      // Las de caverna vuelven a su grieta cuando nadie las ve.
      if (this.cercano(i, 6) < 0) this.quitar(k);
      else this.vagar(k, sp, i, 100);
      return;
    }
    const x = this.x(i), y = this.y(i);
    if (x === 0 || y === 0 || x === this.W - 1 || y === this.H - 1) {
      this.quitar(k);
      return;
    }
    const ex = Math.min(x, this.W - 1 - x) <= Math.min(y, this.H - 1 - y);
    const tx = ex ? (x < this.W - 1 - x ? -1000 : this.W + 1000) : x;
    const ty = ex ? y : y < this.H - 1 - y ? -1000 : this.H + 1000;
    const j = this.paso1(sp, i, tx, ty, -1);
    if (j >= 0) this.stone.fauna.pos[k] = j;
    else this.vagar(k, sp, i, 100);
  }
  /** Acecha y ataca como las fieras de antes (no entra en la luz si es tímida). */
  private cazaFiera(k: number, sp: number, i: number, tick: number): boolean {
    const f = this.stone.fauna;
    const def = SPECIES[sp];
    const n = this.cercano(i, def.aggro);
    if (n < 0 || this.lit(this.dP[n]) || this.guardaHook?.(this.dP[n])) return false;
    f.state[k] = Beast.Stalk;
    if (this.dist(i, this.dP[n]) <= 1) {
      if (f.cd[k] <= tick) this.atacar(k, this.dA[n], this.comoAtaca(sp));
      return true;
    }
    this.hacia(k, sp, i, this.dP[n]);
    return true;
  }
  private comoAtaca(sp: number): string {
    switch (sp) {
      case SP_ESCARCHON: return "Salió de la nieve junto a lo que olía a carne.";
      case SP_BOCALODO: return "Lo emboscó en la charca, donde se sacaba agua siempre del mismo punto.";
      case SP_OYELEJOS: return "Vino por el ruido del pico en lo hondo.";
      case SP_ASCUANA: return "Lo quemó junto al fuego de lo hondo, donde ella buscaba el calor.";
      default: return `Andaba cerca ${art(SPECIES[sp].name)} ${SPECIES[sp].name}.`;
    }
  }

  /** La conducta propia; true si ya se movió (no sigue con lo genérico). */
  private conducta(k: number, sp: number, i: number, tick: number, dif: Dificultad): boolean {
    const f = this.stone.fauna;
    switch (sp) {
      case SP_BRAMADOR:
        return this.bramadorPasa(k, i, tick, dif);
      case SP_ESCARCHON: {
        const meta = this.cebo[0] >= 0 ? this.cebo[0] : this.meta[k];
        if (meta < 0) return false;
        if (this.cebo[0] >= 0 && this.dist(i, meta) <= 1) return true; // al cebo: se queda (fácil de cazar)
        if (listo(this.aviso[k], tick, sp, dif) && this.cazaFiera(k, sp, i, tick)) return true;
        if (this.dist(i, meta) > 3) this.hacia(k, sp, i, meta, 60);
        else this.vagar(k, sp, i, 30);
        return true;
      }
      case SP_ZAHORILLO: {
        const c = this.zah[1];
        if (c < 0) return false;
        const alba = tick % TICKS_PER_DAY < TICKS_PER_DAY / 6;
        if (alba && this.dist(i, c) > 1) return this.hacia(k, sp, i, c, 80);
        return false;
      }
      case SP_BOCALODO: {
        // Sin charca a su lado (se vació o se secó), se va.
        if (!this.junto(i, Tile.Water, 1)) {
          f.state[k] = Beast.Leave;
          return true;
        }
        // Embosca a quien saca agua siempre del mismo punto, después de su aviso.
        if (listo(this.aviso[k], tick, sp, dif) && this.boca[1] >= BOCA_PUNTO && f.cd[k] <= tick) {
          const n = this.cercano(i, 1);
          if (n >= 0 && this.junto(this.dP[n], Tile.Water, 1)) {
            this.atacar(k, this.dA[n], this.comoAtaca(sp), 60);
            return true;
          }
        }
        this.vagar(k, sp, i, SPECIES[sp].roam);
        return true;
      }
      case SP_RISCON:
        if (this.sal >= 0 && this.dist(i, this.sal) > 2) return this.hacia(k, sp, i, this.sal, 50);
        return false;
      case SP_MANOSO:
        // El humo los aleja: no se acercan a una hoguera encendida de la superficie.
        if (this.toco[0] >= 0 && this.dist(i, this.toco[0]) > 3) return this.hacia(k, sp, i, this.toco[0], 40);
        return false;
      case SP_CORNAMUSGO:
        return this.cornamusgo(k, i, tick, dif);
      case SP_VELATRIZ:
        return false;
      case SP_TAMBORILERO: {
        // No se alejan del nido.
        const ni = this.nidos[0];
        if (ni && this.dist(i, ni[2]) > 6) return this.hacia(k, sp, i, ni[2]);
        return false;
      }
      case SP_RUMIAPIEDRA:
        return this.rumiapiedra(k, i, tick, dif);
      case SP_OYELEJOS: {
        if (this.ruido <= 0 && this.ruidoPos < 0) {
          f.state[k] = Beast.Leave;
          this.sim.say(T.ruidoSeVa);
          return true;
        }
        if (listo(this.aviso[k], tick, sp, dif) && this.cazaFiera(k, sp, i, tick)) return true;
        if (this.ruidoPos >= 0 && this.z(this.ruidoPos) === this.z(i) && this.dist(i, this.ruidoPos) > 3) return this.hacia(k, sp, i, this.ruidoPos, 70);
        return false;
      }
      case SP_ASCUANA:
        return this.ascuana(k, i, tick, dif);
      case SP_ALBADON: {
        // Pasta lejos de la colonia: se aparta de cualquiera a menos de 8, sin importar si camina.
        const n = this.cercano(i, SPECIES[sp].flee);
        if (n >= 0) {
          const j = this.paso1(sp, i, this.x(this.dP[n]), this.y(this.dP[n]), 1);
          if (j >= 0) f.pos[k] = j;
          return true;
        }
        if (tick >= this.alb[2]) {
          f.state[k] = Beast.Leave;
          this.sim.say(T.albadonSeVa);
          return true;
        }
        return false;
      }
      default:
        return false;
    }
  }

  // ---------------------------------------------------------------- el paso de los bramadores

  /** Ruta del paso: un carril de borde a borde por la superficie, elegido al empezar (no cambia salvo el desvío). */
  private elegirRuta(): void {
    if (this.plan.caps[SP_BRAMADOR] <= 0 || this.ruta.length) return;
    const lado = this.rng.int(2);
    const largo = lado === 0 ? this.H : this.W;
    const carril = (largo >> 2) + this.rng.int(Math.max(1, largo >> 1));
    this.ruta = [lado, carril];
  }
  /** Casilla de la ruta en el paso `s` (0..largo−1) con el desvío. */
  private enRuta(s: number, carril: number): number {
    const m = this.sim.map;
    return this.ruta[0] === 0 ? m.idx(s, carril, 0) : m.idx(carril, s, 0);
  }
  private carril(): number {
    const largo = this.ruta[0] === 0 ? this.H : this.W;
    return Math.max(1, Math.min(largo - 2, this.ruta[1] + this.paso[4]));
  }
  /** ¿La casilla está en la ruta del paso de los bramadores? (la tarjeta del bancal lo dice: no sembrar ahí). */
  enLaRuta(i: number): boolean {
    if (!this.ruta.length || this.z(i) !== 0) return false;
    const c = this.carril();
    return Math.abs((this.ruta[0] === 0 ? this.y(i) : this.x(i)) - c) <= 1;
  }

  private pasoDelAnio(year: number, day: number): void {
    if (this.plan.caps[SP_BRAMADOR] <= 0 || this.era() < 0) return;
    this.elegirRuta();
    const p = this.paso;
    const diaAnio = day % (4 * DAYS_PER_SEASON);
    if (p[0] !== year) {
      // El paso de este año: en primavera o verano, unos días adelante; a veces no vienen.
      const hoy = diaAnio;
      p[0] = year;
      if (hoy > 36) {
        // Partida que empieza (o carga) tarde en el año: este año ya no pasan, sin hecho.
        p[2] = 4;
        return;
      }
      p[1] = Math.max(hoy + 4, 6 + this.rng.int(22));
      p[2] = this.rng.int(100) < 12 ? 5 : 0;
      p[3] = 12 + this.rng.int(19);
      p[4] = 0;
      p[5] = -1;
      p[6] = 0;
      this.pis = [];
      if (p[2] === 5) {
        this.hecho(SP_BRAMADOR, "no_vino", T.cronica.noVino);
        return;
      }
      // La ruta se ve desde el primer año: pasto aplastado cada pocas casillas.
      const largo = this.ruta[0] === 0 ? this.W : this.H;
      for (let s = 4; s < largo; s += 12) this.rastros.poner(this.enRuta(s, this.carril()), "pasto_aplastado", SP_BRAMADOR, this.sim.tick);
    }
    if (p[2] === 5 || p[2] === 4) return;
    const falta = p[1] - diaAnio;
    if (falta <= 3 && p[2] === 0) {
      p[2] = 1;
      // 3 días antes: la tierra tiembla de lejos (pensamiento de los de arriba).
      for (let n = 0, dados = 0; n < this.dN && dados < 3; n++)
        if (this.z(this.dP[n]) <= 1) {
          this.sim.people?.addThought(this.sim.agents.nameId[this.dA[n]], "tierra_tiembla");
          dados++;
        }
      this.sim.say(SENAL_TEXTO.bramador_tiembla(this.dN > 0 ? this.nombre(this.dA[0]) : "Alguien", ""));
    }
    if (falta <= 1 && p[2] === 1) {
      p[2] = 2;
      const largo = this.ruta[0] === 0 ? this.W : this.H;
      this.rastros.poner(this.enRuta(0, this.carril()), "polvo", SP_BRAMADOR, this.sim.tick);
      for (let s = 4; s < largo; s += 12) this.rastros.poner(this.enRuta(s, this.carril()), "pasto_aplastado", SP_BRAMADOR, this.sim.tick);
      this.sim.say(SENAL_TEXTO.bramador_polvo("", this.ruta[0] === 0 ? "al oeste" : "al norte"));
      this.sim.addCard({
        title: T.pasoCarta.title,
        text: T.pasoCarta.text(p[3], this.ruta[0] === 0 ? "la ladera de oeste a este" : "la ladera de norte a sur"),
        options: [],
        gravity: "neutra",
        source: "criatura:bramador:paso",
        cause: this.porque(SP_BRAMADOR),
        lugar: this.enRuta(largo >> 1, this.carril()),
      });
    }
    if (falta <= 0 && p[2] === 2) this.empiezaPaso();
  }

  private empiezaPaso(): void {
    const p = this.paso;
    p[2] = 3;
    // La línea de fuego: una hoguera encendida junto a la ruta la desvía a la vecina.
    const s = this.stone;
    for (let h = 0; h < s.hearthPos.length; h++) {
      if (s.hearthFuel[h] <= 0 || this.z(s.hearthPos[h]) !== 0) continue;
      const hp = s.hearthPos[h];
      if (Math.abs((this.ruta[0] === 0 ? this.y(hp) : this.x(hp)) - this.carril()) <= 3) {
        const largo = this.ruta[0] === 0 ? this.H : this.W;
        p[4] = this.ruta[1] + 8 < largo - 2 ? 8 : -8;
        this.sim.say(T.pasoDesvio);
        this.hecho(SP_BRAMADOR, "desvio", T.pasoDesvio);
        break;
      }
    }
    const largo = this.ruta[0] === 0 ? this.W : this.H;
    const m = this.sim.map;
    let at = -1;
    for (let st = 0; st < 8 && at < 0; st++) {
      const i = this.enRuta(st, this.carril());
      if (m.tiles[i] === Tile.Open) at = i;
    }
    if (at < 0) {
      p[2] = 4;
      return;
    }
    const k = this.manada(SP_BRAMADOR, at, Math.min(BRAMADOR_VISIBLES, p[3]));
    const f = this.stone.fauna;
    // Todos los de la manada tienen el aviso del tembló (3 días) y van al borde de enfrente.
    const meta = this.enRuta(largo - 1, this.carril());
    for (let j = 0; j < f.cap; j++)
      if (f.species[j] === SP_BRAMADOR) {
        this.aviso[j] = this.sim.tick - 3 * TICKS_PER_DAY;
        this.meta[j] = meta;
      }
    // A veces uno se queda atrás (viejo o herido) unos días: el último.
    if (k >= 0 && this.rng.int(100) < 30) {
      for (let j = f.cap - 1; j >= 0; j--)
        if (f.species[j] === SP_BRAMADOR) {
          p[5] = j;
          p[6] = this.sim.tick + (3 + this.rng.int(3)) * TICKS_PER_DAY;
          this.meta[j] = -1;
          break;
        }
    }
    this.vista(SP_BRAMADOR, at);
    this.sim.say(T.pasoLlega(p[3]));
  }

  private bramadorPasa(k: number, i: number, tick: number, dif: Dificultad): boolean {
    const f = this.stone.fauna;
    const p = this.paso;
    if (k === p[5]) {
      // El rezagado: pace solo junto a la ruta unos días y se va.
      if (tick >= p[6]) {
        f.state[k] = Beast.Leave;
        p[5] = -1;
        return true;
      }
      if (this.meta[k] === -1) {
        this.meta[k] = -2;
        this.sim.say(T.rezagado);
      }
      return false;
    }
    const meta = this.meta[k];
    if (meta < 0) return false;
    if (this.dist(i, meta) <= 1 || this.x(i) === 0 && this.x(meta) === 0) {
      this.quitar(k);
      this.finPaso();
      return true;
    }
    const j = this.paso1(SP_BRAMADOR, i, this.x(meta), this.y(meta), -1);
    if (j >= 0) f.pos[k] = j;
    else this.vagar(k, SP_BRAMADOR, i, 100);
    const at = f.pos[k];
    // Pisotean lo que hay en la ruta: el huerto de arriba (una vez por bancal) y a quien se quedó en ella.
    if (this.sim.map.tiles[at] === Tile.Farm) this.pisotear(at);
    if (listo(this.aviso[k], tick, SP_BRAMADOR, dif) && f.cd[k] <= tick) {
      const n = this.cercano(at, 0);
      if (n >= 0) {
        f.cd[k] = tick + FAUNA_ATTACK_COOLDOWN;
        this.sim.say(T.pisoteo(this.nombre(this.dA[n])));
        this.herir(this.dA[n], false, SP_BRAMADOR, "Se quedó en la ruta del paso cuando cruzaba la manada.");
      }
    }
    // Se quedó atascado mucho: rodeó por otro lado.
    if (tick - this.aviso[k] > 6 * TICKS_PER_DAY) {
      this.quitar(k);
      this.finPaso();
    }
    return true;
  }
  private pisotear(i: number): void {
    const h = huertosOf(this.sim);
    if (!h) return;
    const b = h.bancalAt(i);
    if (b < 0 || this.pis.includes(b)) return;
    this.pis.push(b);
    const ban = h.bancales[b];
    if (ban) ban.growth = Math.floor(ban.growth / 2);
    this.sim.say(T.pisoteoHuerto);
  }
  private finPaso(): void {
    const p = this.paso;
    if (p[2] !== 3) return;
    const f = this.stone.fauna;
    for (let j = 0; j < f.cap; j++) if (f.species[j] === SP_BRAMADOR && j !== p[5]) return; // todavía cruzan
    p[2] = 4;
    this.sim.say(T.pasoFin(p[3]));
    this.hecho(SP_BRAMADOR, "paso", T.cronica.paso(p[3]), 1);
  }

  // ---------------------------------------------------------------- riscones, zahorillos, mañosos

  private riscones(season: number): void {
    const f = this.stone.fauna;
    const t = this.sim.tick;
    // Las piedras marcadas caen después de su aviso: piedra para la colonia, o un golpe leve a quien esté al lado.
    const quedan: number[] = [];
    for (let r = 0; r < this.ri.length; r += 2) {
      const pos = this.ri[r];
      if (t - this.ri[r + 1] < diasAviso(SP_RISCON, this.dif) * TICKS_PER_DAY + 2 * TICKS_PER_DAY) {
        quedan.push(pos, this.ri[r + 1]);
        continue;
      }
      const n = this.cercano(pos, 1);
      if (n >= 0) {
        this.sim.say(T.piedraHiere(this.nombre(this.dA[n])));
        this.herir(this.dA[n], false, SP_RISCON, "La piedra la topó un riscón en celo desde los riscos.");
      } else {
        this.sim.stock.stone += 1;
        this.sim.say(T.piedraCae);
      }
    }
    this.ri = quedan;
    if (season !== 0) return;
    for (let k = 0; k < f.cap; k++) {
      if (f.species[k] !== SP_RISCON || f.state[k] === Beast.Leave || this.rng.int(100) >= 35) continue;
      if (this.ri.length >= 8) break;
      // La cantera los aleja; la piedra de sal los lleva lejos de la boca.
      if (this.picoCerca(f.pos[k], 12) >= 0) continue;
      let boca = this.sal >= 0 ? this.sal : this.bocaCercana(f.pos[k]);
      if (boca < 0) boca = f.pos[k];
      const pos = this.vecinaLibre(SP_RISCON, boca);
      this.ri.push(pos, t);
      if (this.aviso[k] < 0) this.sim.say(SENAL_TEXTO.riscon_celo("", ""));
      this.senal(k, SP_RISCON, pos, "piedras_sueltas", this.sal >= 0 ? "riscon_celo" : "riscon_piedras");
    }
  }
  /** La boca de la colonia más cercana: una escalera de la superficie (−1 si no hay a 30). */
  private bocaCercana(i: number): number {
    const m = this.sim.map;
    let best = -1, bd = 31;
    const x0 = this.x(i), y0 = this.y(i);
    for (let y = Math.max(0, y0 - 30); y <= Math.min(this.H - 1, y0 + 30); y++)
      for (let x = Math.max(0, x0 - 30); x <= Math.min(this.W - 1, x0 + 30); x++) {
        const j = m.idx(x, y, 0);
        if (m.tiles[j] !== Tile.Stair) continue;
        const d = Math.max(Math.abs(x - x0), Math.abs(y - y0));
        if (d < bd) {
          bd = d;
          best = j;
        }
      }
    return best;
  }

  private zahorillos(season: number): void {
    if (this.plan.caps[SP_ZAHORILLO] <= 0 || this.deEspecie(SP_ZAHORILLO) === 0) return;
    if (this.zah[2] === season && this.zah[1] >= 0) return;
    // El corro: una casilla de arriba con agua 2 o 3 niveles abajo (dice la verdad: sin agua honda, no hay corro).
    const m = this.sim.map;
    this.zah[2] = season;
    this.zah[1] = -1;
    if (m.d < 3) return;
    for (let t = 0; t < 64; t++) {
      const x = this.rng.int(this.W), y = this.rng.int(this.H);
      const i = m.idx(x, y, 0);
      if (m.tiles[i] !== Tile.Open) continue;
      let agua = false;
      let hondo = 0;
      for (let z = 2; z <= Math.min(3, m.d - 1) && !agua; z++)
        for (let dy = -1; dy <= 1 && !agua; dy++)
          for (let dx = -1; dx <= 1 && !agua; dx++) if (m.inBounds(x + dx, y + dy, z) && m.tiles[m.idx(x + dx, y + dy, z)] === Tile.Water) (agua = true), (hondo = z);
      if (!agua) continue;
      this.zah[1] = i;
      this.rastros.poner(i, "huellas", SP_ZAHORILLO, this.sim.tick);
      // 8e (C2): con "Seguir al zahorillo" se sabe a cuántos niveles está el agua.
      this.sim.say(this.sim.saber?.unlocked("seguir_zahorillo") ? CRIANZA_TEXTO.corroSabe(this.donde(i), hondo) : T.corro(this.donde(i)));
      if (!(this.pr & (1 << 30))) {
        this.pr |= 1 << 30;
        this.hecho(SP_ZAHORILLO, "corro", T.cronica.corro, 2);
      }
      return;
    }
  }

  private manosos(): void {
    const f = this.stone.fauna;
    let k = -1;
    for (let j = 0; j < f.cap; j++) if (f.species[j] === SP_MANOSO && f.state[j] !== Beast.Leave) k = j;
    if (k < 0) return;
    const t = this.sim.tick;
    if (this.toco[0] >= 0) {
      // El trato mudo: con la ofrenda en el tocón no roban, y a veces dejan frutos y semillas.
      if (this.rng.int(100) < 20) {
        this.sim.stock.food += 3;
        this.sim.say(T.tocoDeja);
        if (!(this.pr & (1 << 29))) {
          this.pr |= 1 << 29;
          this.hecho(SP_MANOSO, "tocon_deja", T.cronica.tocoDeja, 2);
        }
      }
      return;
    }
    // Roban solo después de los chillidos del primer día, y nunca cerca del humo de una hoguera.
    if (this.aviso[k] < 0 || t - this.aviso[k] < TICKS_PER_DAY || this.lit(f.pos[k]) || this.rng.int(100) >= 30) return;
    const s = this.stone;
    let que = "";
    if (s.tools > 0) {
      s.tools--;
      que = "una herramienta de piedra";
    } else if (this.sim.stock.ore > 0) {
      this.sim.stock.ore--;
      que = "un trozo de mena que brillaba";
    } else if (s.bone > 0) {
      s.bone--;
      que = "un hueso tallado";
    }
    if (!que) return;
    this.sim.say(T.robo(que));
    this.hecho(SP_MANOSO, "robo", T.robo(que));
  }

  // ---------------------------------------------------------------- cornamusgo, rumiapiedra, ascuana

  private cornamusgo(k: number, i: number, tick: number, dif: Dificultad): boolean {
    const f = this.stone.fauna;
    const season = dateOf(tick).season;
    if (season !== 1) return false; // baja a los huertos en verano
    let meta = this.meta[k];
    if (meta < 0 || this.sim.map.tiles[meta] !== Tile.Farm) {
      if (tick % (PERIOD * 30) !== OFFSET) return false; // busca huerto de vez en cuando, no en cada pasada
      meta = this.huertoArriba(i);
      this.meta[k] = meta;
      if (meta < 0) return false;
      this.senal(k, SP_CORNAMUSGO, meta, "huellas", "cornamusgo_viene");
    }
    // El humo junto al huerto lo espanta.
    if (this.lit(meta)) {
      this.meta[k] = -1;
      this.sim.say(T.cornamusgoHumo);
      f.state[k] = Beast.Flee;
      return false;
    }
    if (this.dist(i, meta) <= 0 || (this.dist(i, meta) <= 1 && this.sim.map.tiles[i] === Tile.Farm)) {
      if (listo(this.aviso[k], tick, SP_CORNAMUSGO, dif)) {
        const h = huertosOf(this.sim);
        const b = h ? h.bancalAt(meta) : -1;
        if (h && b >= 0) {
          const ban = h.bancales[b];
          if (ban && ban.growth > 0) {
            ban.growth = Math.floor(ban.growth / 2);
            this.sim.say(T.cornamusgoCome);
            this.hecho(SP_CORNAMUSGO, "huerto", T.cornamusgoCome);
          }
        }
        this.meta[k] = -1;
        this.aviso[k] = -1;
      }
      return true;
    }
    return this.hacia(k, SP_CORNAMUSGO, i, meta, 35); // despacio: se lo ve venir
  }
  private huertoArriba(i: number): number {
    const m = this.sim.map;
    if (m.farmSeq === 0) return -1;
    let best = -1, bd = 1e9;
    for (let j = 0; j < this.plane; j++) {
      if (m.tiles[j] !== Tile.Farm) continue;
      const d = this.dist(i, j);
      if (d < bd) {
        bd = d;
        best = j;
      }
    }
    return best;
  }

  private rumiapiedra(k: number, i: number, tick: number, dif: Dificultad): boolean {
    const m = this.sim.map;
    let meta = this.meta[k];
    if (meta < 0 || m.tiles[meta] !== Tile.Ore) {
      meta = this.vetaAbierta(i);
      this.meta[k] = meta;
      if (meta < 0) return false;
    }
    // El ruido del pico la aleja: la veta que se trabaja no la toca.
    if (this.picoCerca(meta, 8) >= 0) {
      this.meta[k] = -1;
      return false;
    }
    if (this.dist(i, meta) > 1) return this.hacia(k, SP_RUMIAPIEDRA, i, meta, 50);
    if (!this.rastros.hay(meta, "raspadura", SP_RUMIAPIEDRA)) {
      this.senal(k, SP_RUMIAPIEDRA, meta, "raspadura", "rumiapiedra_raspa");
      return true;
    }
    // Un día después de las raspaduras se lleva el mineral: la veta queda roca.
    if (this.aviso[k] >= 0 && tick - this.aviso[k] >= Math.max(1, diasAviso(SP_RUMIAPIEDRA, dif)) * TICKS_PER_DAY) {
      let roca = -1;
      for (let dir = 0; dir < 4 && roca < 0; dir++) {
        const j = this.vecina(meta, dir);
        if (j >= 0 && m.tiles[j] === Tile.Rock) roca = m.mats[j];
      }
      m.setTile(meta, Tile.Rock);
      if (roca >= 0) m.setMat(meta, roca);
      this.sim.say(T.vetaComida(this.donde(meta)));
      this.hecho(SP_RUMIAPIEDRA, "veta", T.vetaComida(this.donde(meta)));
      this.meta[k] = -1;
      this.aviso[k] = -1;
    }
    return true;
  }
  /** Mena sólida junto a un hueco del mismo nivel (la veta abierta), a 12 o menos. */
  private vetaAbierta(i: number): number {
    const m = this.sim.map;
    const x0 = this.x(i), y0 = this.y(i), z = this.z(i);
    for (let r = 1; r <= 12; r++)
      for (let y = y0 - r; y <= y0 + r; y++)
        for (let x = x0 - r; x <= x0 + r; x++) {
          if (Math.max(Math.abs(x - x0), Math.abs(y - y0)) !== r || !m.inBounds(x, y, z)) continue;
          const j = m.idx(x, y, z);
          if (m.tiles[j] !== Tile.Ore || m.marks[j] !== 0) continue;
          for (let dir = 0; dir < 4; dir++) {
            const v = this.vecina(j, dir);
            if (v >= 0 && m.walkable(v)) return j;
          }
        }
    return -1;
  }

  /** La hoguera encendida más honda de la capa honda (−1 si no hay). */
  private fuegoHondo(): number {
    const s = this.stone;
    for (let h = 0; h < s.hearthPos.length; h++) if (s.hearthFuel[h] > 0 && this.z(s.hearthPos[h]) >= CAPA_HONDA_Z) return s.hearthPos[h];
    return -1;
  }
  private ascuana(k: number, i: number, tick: number, dif: Dificultad): boolean {
    const f = this.stone.fauna;
    // El agua la aleja.
    if (this.junto(i, Tile.Water, 2)) {
      f.state[k] = Beast.Leave;
      return true;
    }
    const h = this.fuegoHondo();
    if (h < 0 || this.z(h) !== this.z(i)) return false;
    if (this.aviso[k] < 0 && this.dist(i, h) <= 12) this.senal(k, SP_ASCUANA, i, "piedra_caliente", "ascuana_rastro");
    if (listo(this.aviso[k], tick, SP_ASCUANA, dif) && this.cazaFiera(k, SP_ASCUANA, i, tick)) return true;
    if (this.dist(i, h) > 1) return this.hacia(k, SP_ASCUANA, i, h, 60);
    // Junto al fuego: no se enfría (gasta la mitad).
    const s = this.stone;
    const hi = s.hearthPos.indexOf(h);
    if (hi >= 0 && tick % (PERIOD * 2) === OFFSET) {
      s.hearthFuel[hi] += PERIOD;
      if (this.rastros.hay(h, "piedra_caliente") === false) {
        this.rastros.poner(h, "piedra_caliente", SP_ASCUANA, tick);
        this.sim.say(T.hornoCaliente);
      }
    }
    return true;
  }

  // ---------------------------------------------------------------- velos (velatriz)

  private velasDia(): void {
    const f = this.stone.fauna;
    const t = this.sim.tick;
    // El humo y lo seco: un velo en la luz de una hoguera encendida se quema; los rotos se caen a los días.
    const quedan: number[] = [];
    for (let v = 0; v < this.velos.length; v += 3) {
      const p = this.velos[v];
      if (this.lit(p) || !this.sim.map.walkable(p) || (this.velos[v + 1] === 1 && t - this.velos[v + 2] > 3 * TICKS_PER_DAY)) continue;
      quedan.push(p, this.velos[v + 1], this.velos[v + 2]);
    }
    this.velos = quedan;
    for (let k = 0; k < f.cap; k++) {
      if (f.species[k] !== SP_VELATRIZ || f.state[k] === Beast.Leave || this.criadoHook?.(k) || this.rng.int(100) >= 40) continue;
      if (this.velos.length / 3 >= VELOS_MAX) break;
      const p = this.pasillo(f.pos[k]);
      if (p < 0) continue;
      this.velos.push(p, 0, t);
      this.vista(SP_VELATRIZ, p);
      this.senal(k, SP_VELATRIZ, p, "velo", "velatriz_velo");
    }
  }
  /** Un pasillo cerca (casilla abierta entre dos paredes enfrentadas) para tender un velo; −1 si no hay. */
  private pasillo(i: number): number {
    const m = this.sim.map;
    for (let t = 0; t < 12; t++) {
      const x = this.x(i) + this.rng.int(9) - 4, y = this.y(i) + this.rng.int(9) - 4, z = this.z(i);
      if (!m.inBounds(x, y, z)) continue;
      const j = m.idx(x, y, z);
      if (m.tiles[j] !== Tile.Open || this.lit(j)) continue;
      if (this.velos.some((v, n) => n % 3 === 0 && v === j)) continue;
      const solid = (dx: number, dy: number) => !m.inBounds(x + dx, y + dy, z) || !m.walkable(m.idx(x + dx, y + dy, z));
      if ((solid(-1, 0) && solid(1, 0)) || (solid(0, -1) && solid(0, 1))) return j;
    }
    return -1;
  }
  /** Quien entra en un velo queda enredado medio día (sin herida): suelta lo que hacía y no avanza. */
  private enredados(): void {
    const sim = this.sim;
    const ag = sim.agents;
    const t = sim.tick;
    if (this.velos.length) {
      for (let v = 0; v < this.velos.length; v += 3) {
        if (this.velos[v + 1] !== 0) continue;
        const n = this.cercano(this.velos[v], 0, true);
        if (n < 0) continue;
        const a = this.dA[n];
        {
          const p = this.velos[v];
          this.velos[v + 1] = 1;
          this.velos[v + 2] = t;
          this.en.push(a, t + TICKS_PER_DAY / 2);
          const nombre = this.nombre(a);
          sim.people?.addThought(ag.nameId[a], "enredado_velo");
          if (!(this.pr & (1 << 28))) {
            this.pr |= 1 << 28;
            sim.addCard({ title: T.enredadoCarta.title, text: T.enredadoCarta.text(nombre), options: [], gravity: "neutra", source: "criatura:velatriz:enredado", cause: this.porque(SP_VELATRIZ), lugar: p, personId: ag.nameId[a] });
            this.hecho(SP_VELATRIZ, "enredado", T.enredado(nombre), 1, ag.nameId[a]);
          } else sim.say(T.enredado(nombre));
        }
      }
    }
    if (!this.en.length) return;
    const quedan: number[] = [];
    for (let e = 0; e < this.en.length; e += 2) {
      const a = this.en[e];
      if (t >= this.en[e + 1] || a >= ag.count || ag.activity[a] === Activity.Dead) continue;
      quedan.push(a, this.en[e + 1]);
      if (ag.activity[a] === Activity.Walking || ag.activity[a] === Activity.Working) {
        if (ag.job[a] >= 0) releaseJob(sim, this.st, a);
        this.st.extra.clearPath(a);
        ag.activity[a] = Activity.Idle;
      }
    }
    this.en = quedan;
  }

  // ---------------------------------------------------------------- nidos de tamborileros

  private nidosDia(): void {
    const t = this.sim.tick;
    const m = this.sim.map;
    const c = CRIATURA[SP_TAMBORILERO]!;
    if (this.plan.caps[SP_TAMBORILERO] > 0 && this.era() >= c.era && this.nidos.length < NIDOS_LOCAL && this.rng.int(100) < 4) {
      const z0 = CAPA_MEDIA_Z, z1 = Math.min(m.d - 1, CAPA_HONDA_Z - 1);
      if (z1 >= z0) {
        for (let tr = 0; tr < 32; tr++) {
          const z = z0 + this.rng.int(z1 - z0 + 1);
          const i = m.idx(2 + this.rng.int(this.W - 4), 2 + this.rng.int(this.H - 4), z);
          if (!this.cavable(i) || this.cercano(i, 12) >= 0) continue;
          m.setTile(i, Tile.Open); // la cámara del nido
          this.nidos.push([i, 0, i, -1, t, 0]);
          break;
        }
      }
    }
    for (const ni of this.nidos) {
      // Crece: tres tamaños.
      if (ni[1] < 2 && t - ni[4] > (ni[1] + 1) * 10 * TICKS_PER_DAY) ni[1]++;
      this.cavaNido(ni);
      this.salenDelNido(ni);
    }
  }
  /** ¿La casilla se puede cavar por los tamborileros? (roca o tierra blanda, sin marca, sin agua al lado, dentro). */
  private cavable(i: number): boolean {
    const m = this.sim.map;
    const t = m.tiles[i];
    if (t !== Tile.Rock && t !== Tile.Soil) return false;
    if (m.marks[i] !== 0 || (MATERIAL_DEFS[m.mats[i]]?.hardness ?? 100) >= ROCA_DURA) return false;
    const x = this.x(i), y = this.y(i);
    if (x < 1 || y < 1 || x >= this.W - 1 || y >= this.H - 1) return false;
    return !this.junto(i, Tile.Water, 1);
  }
  private cavaNido(ni: number[]): void {
    const m = this.sim.map;
    const t = this.sim.tick;
    const frente = ni[2];
    const z = this.z(frente);
    // Hacia el calor: la hoguera encendida más cercana de su nivel; sin calor, despacio y al azar.
    const s = this.stone;
    let calor = -1, cd = 31;
    for (let h = 0; h < s.hearthPos.length; h++) {
      const d = this.dist(frente, s.hearthPos[h]);
      if (s.hearthFuel[h] > 0 && d < cd) {
        cd = d;
        calor = s.hearthPos[h];
      }
    }
    if (calor < 0 && this.rng.int(3) !== 0) return;
    let best = -1, bv = 1e9, bloqueado = false;
    const s0 = this.rng.int(4);
    for (let n = 0; n < 4; n++) {
      const j = this.vecina(frente, (s0 + n) % 4);
      if (j < 0) continue;
      const v = calor >= 0 ? this.dist(j, calor) : this.rng.int(100);
      if (!this.cavable(j)) {
        if (calor >= 0 && v < this.dist(frente, calor) && (m.tiles[j] === Tile.Rock || m.tiles[j] === Tile.Soil)) bloqueado = true;
        continue;
      }
      if (v < bv) {
        bv = v;
        best = j;
      }
    }
    if (best < 0 || (calor >= 0 && bv >= this.dist(frente, calor) && bloqueado)) {
      // Topó con roca dura (un muro): el muro los frena.
      if (bloqueado && ni[5] === 0 && ni[3] >= 0) {
        ni[5] = 1;
        this.sim.say(T.nidoFrenado);
        this.hecho(SP_TAMBORILERO, "muro", T.cronica.muro, 2);
      }
      return;
    }
    // ¿Abre paso a la colonia? (un hueco vecino que no es de su túnel)
    const tunel = ni.slice(6);
    let abre = false;
    for (let dir = 0; dir < 4; dir++) {
      const v = this.vecina(best, dir);
      if (v >= 0 && v !== frente && m.walkable(v) && v !== ni[0] && !tunel.includes(v)) abre = true;
    }
    // El tamborileo: se oye desde 8 casillas de la colonia, días antes de abrir paso.
    const cerca = this.cercano(best, 8);
    if (cerca >= 0 || abre) {
      if (ni[3] < 0) {
        ni[3] = t;
        this.senal(-1, SP_TAMBORILERO, best, "tamborileo", "tamborilero_golpe", "golpe_pared");
        this.vista(SP_TAMBORILERO, best);
      } else if (this.rng.int(2) === 0) this.rastros.poner(best, "tamborileo", SP_TAMBORILERO, t);
    }
    if (abre && (ni[3] < 0 || t - ni[3] < diasAviso(SP_TAMBORILERO, this.dif) * TICKS_PER_DAY)) return; // todavía no: el aviso manda
    m.setTile(best, Tile.Open);
    ni[2] = best;
    ni.push(best);
    if (ni.length - 6 > TUNEL_MAX) ni.splice(6, 1);
    if (abre) {
      const zz = this.z(best);
      this.rastros.poner(best, "polvo", SP_TAMBORILERO, t);
      this.sim.addCard({ title: T.nidoAbrePaso.title, text: T.nidoAbrePaso.text(zz), options: [], gravity: "neutra", source: "criatura:tamborilero:paso", cause: this.porque(SP_TAMBORILERO), lugar: best });
      this.hecho(SP_TAMBORILERO, "paso", T.cronica.abrePaso(zz), 2);
      for (let n = 0; n < this.dN; n++) if (this.dist(this.dP[n], best) <= 6) this.sim.people?.addThought(this.sim.agents.nameId[this.dA[n]], "susto_bestia");
    }
    void z;
  }
  private salenDelNido(ni: number[]): void {
    const fuera = this.deEspecie(SP_TAMBORILERO);
    if (fuera >= Math.min(TAMBORILEROS_FUERA_MAX, this.plan.caps[SP_TAMBORILERO], 1 + ni[1])) return;
    const p = ni[2];
    if (!this.sim.map.walkable(p)) return;
    const k = this.agregar(SP_TAMBORILERO, p);
    if (k >= 0) this.aviso[k] = ni[3];
  }

  // ---------------------------------------------------------------- lo hondo: el ruido y el oyelejos

  private ruidoPasada(): void {
    let n = 0;
    for (const p of this.picos)
      if (this.z(p) >= CAPA_HONDA_Z) {
        n++;
        this.ruidoPos = p;
      }
    this.ruido += n;
  }
  private ruidoHondo(): void {
    if (this.ruido <= 0) this.ruidoPos = -1;
    const c = CRIATURA[SP_OYELEJOS]!;
    if (this.plan.caps[SP_OYELEJOS] <= 0 || this.era() < c.era || this.ruido < RUIDO_OYE || this.ruidoPos < 0) return;
    if (this.deEspecie(SP_OYELEJOS) > 0) return;
    const z = this.z(this.ruidoPos);
    const at = this.hueco(SP_OYELEJOS, z, 32, (i) => this.dist(i, this.ruidoPos) >= 16);
    if (at < 0) return;
    const k = this.agregar(SP_OYELEJOS, at);
    if (k < 0) return;
    this.vista(SP_OYELEJOS, this.ruidoPos);
    this.senal(k, SP_OYELEJOS, this.ruidoPos, "eco", "oyelejos_eco", "responde_pico");
  }

  // ---------------------------------------------------------------- el albadón

  private albadonDia(): void {
    if (this.plan.caps[SP_ALBADON] <= 0) return;
    const t = this.sim.tick;
    const a = this.alb;
    if (a[0] < 0) {
      // Una vez cada 20 a 40 años, más seguido cuanto más salvaje la celda.
      const anios = 40 - Math.floor((this.salvaje * 20) / 100);
      a[0] = t + Math.floor((anios * TICKS_PER_YEAR * (60 + this.rng.int(81))) / 100);
      a[1] = 0;
      return;
    }
    if (a[1] === 0 && t >= a[0] - 10 * TICKS_PER_DAY) {
      a[1] = 1;
      this.sim.say(T.albadonRumor);
      this.hecho(SP_ALBADON, "rumor", T.albadonRumor);
      return;
    }
    if (a[1] === 1 && t >= a[0]) {
      const at = this.borde(SP_ALBADON);
      if (at < 0) return;
      const k = this.agregar(SP_ALBADON, at);
      if (k < 0) return;
      a[1] = 2;
      a[2] = t + (3 + this.rng.int(3)) * TICKS_PER_DAY;
      this.aviso[k] = a[0] - 10 * TICKS_PER_DAY;
      this.vista(SP_ALBADON, at);
      this.hecho(SP_ALBADON, "llega", T.cronica.albadon, 2);
      a[3] = this.sim.addCard({
        title: T.albadonCarta.title,
        text: T.albadonCarta.text,
        options: [...T.albadonCarta.options],
        auto: 0,
        gravity: "neutra",
        source: "criatura:albadon",
        cause: this.porque(SP_ALBADON),
        lugar: at,
      });
      return;
    }
    if (a[1] === 2 && this.deEspecie(SP_ALBADON) === 0) {
      // Se fue: el próximo, en otra generación.
      a[0] = -1;
      a[3] = -1;
    }
  }
  /** La carta del albadón: "Cazarlo" lo marca para cazar. */
  elegir(card: number, option: number): void {
    if (card !== this.alb[3] || card < 0) return;
    this.alb[3] = -1;
    if (option !== 1) return;
    const f = this.stone.fauna;
    for (let k = 0; k < f.cap; k++) if (f.species[k] === SP_ALBADON) stoneAgeSystemOf(this.sim)?.setHunt(k, true);
  }

  // ---------------------------------------------------------------- caza: cómo se defienden y qué pasa al abatirlas

  /** Responde la presa que se cazó sin abatirla (true: ya respondió). */
  defensa(k: number, a: number): boolean {
    const f = this.stone.fauna;
    const sp = f.species[k];
    if (!esCriatura(sp)) return false;
    let golpe = 0, grave = false, como = "";
    if (sp === SP_ALBADON) {
      golpe = 50;
      grave = true;
      como = "Lo cazaba y el albadón se defendió: es más rápido que nadie.";
    } else if (sp === SP_BRAMADOR && this.paso[2] === 3 && k !== this.paso[5]) {
      golpe = 60;
      grave = true;
      como = "Atacó a la manada que cruzaba: la manada se defiende entera.";
    } else if (sp === SP_CORNAMUSGO) {
      golpe = 30;
      grave = true;
      como = "Lo cazaba y el cornamusgo, lento pero enorme, lo aplastó.";
    } else if (sp === SP_VELATRIZ || sp === SP_TAMBORILERO) {
      golpe = 30;
      como = "La acorraló al cazarla y mordió.";
    } else return false;
    f.state[k] = Beast.Flee;
    if (this.rng.int(100) < golpe) {
      this.sim.say(T.defiende(`${Art(SPECIES[sp].name)} ${SPECIES[sp].name}`, this.nombre(a)));
      this.herir(a, grave, sp, como);
    }
    return true;
  }
  /** Al abatir una criatura: lo que cambia (la bandada que se va, el año del albadón) y la crónica. */
  abatida(k: number, sp: number, a: number): void {
    if (!esCriatura(sp)) return;
    const quien = this.nombre(a);
    const pid = this.sim.agents.nameId[a];
    if (sp === SP_ZAHORILLO) {
      // Si se los caza, se van del mapa por una estación.
      this.zah[0] = this.sim.tick + TICKS_PER_SEASON;
      this.zah[1] = -1;
      const f = this.stone.fauna;
      for (let j = 0; j < f.cap; j++) if (f.species[j] === SP_ZAHORILLO && j !== k) f.state[j] = Beast.Leave;
      this.sim.say(T.zahorillosSeVan);
    }
    if (sp === SP_ALBADON) {
      this.hecho(sp, "cazado", T.cronica.albadonCazado(quien), 2, pid);
      this.alb[2] = this.sim.tick;
    } else if (sp === SP_BRAMADOR || sp === SP_CORNAMUSGO || SPECIES[sp].dangerous) this.hecho(sp, "caza", T.cronica.caza(quien, `${art(SPECIES[sp].name)} ${SPECIES[sp].name}`), 1, pid);
    if (k === this.paso[5]) this.paso[5] = -1;
    this.aviso[k] = -1;
    this.meta[k] = -1;
  }

  // ---------------------------------------------------------------- órdenes del jugador ({ type: "criatura" })

  orden(c: { act: string; pos?: number }): void {
    const sim = this.sim;
    const m = sim.map;
    const pos = c.pos ?? -1;
    if (!Number.isInteger(pos) || pos < 0 || pos >= m.size) return;
    switch (c.act) {
      case "toco":
        // El tocón de las ofrendas: baratijas (una piedra) en un tocón de la superficie.
        if (this.z(pos) !== 0 || !m.walkable(pos) || sim.stock.stone < 1) return;
        sim.stock.stone -= 1;
        this.toco = [pos, sim.tick];
        sim.say(T.tocoPuesto);
        this.hecho(SP_MANOSO, "tocon", T.cronica.tocon, 2);
        break;
      case "sal":
        if (this.z(pos) !== 0 || !m.walkable(pos) || sim.stock.stone < 1) return;
        sim.stock.stone -= 1;
        this.sal = pos;
        sim.say(T.salLleva);
        break;
      case "cebo":
        // Carne vieja lejos: el escarchón sale de la nieve al cebo.
        if (this.z(pos) !== 0 || !m.walkable(pos) || sim.stock.food < 2) return;
        sim.stock.food -= 2;
        this.cebo = [pos, sim.tick + 5 * TICKS_PER_DAY];
        break;
      case "quemar": {
        // Humo: quema los velos cercanos o echa a los tamborileros de su nido.
        const antes = this.velos.length;
        const quedan: number[] = [];
        for (let v = 0; v < this.velos.length; v += 3) if (this.dist(this.velos[v], pos) > 6) quedan.push(this.velos[v], this.velos[v + 1], this.velos[v + 2]);
        this.velos = quedan;
        if (quedan.length < antes) {
          sim.say(T.veloQuema);
          this.echar(SP_VELATRIZ, pos, 8);
        }
        const n = this.nidos.findIndex((ni) => this.dist(ni[0], pos) <= 6 || this.dist(ni[2], pos) <= 6);
        if (n >= 0) {
          this.nidos.splice(n, 1);
          this.echar(SP_TAMBORILERO, pos, 1e8);
          sim.say(T.nidoQuemado);
          this.hecho(SP_TAMBORILERO, "quemado", T.nidoQuemado, 1);
        }
        break;
      }
      case "dejar":
        if (pos === this.toco[0]) this.toco = [-1, 0];
        if (pos === this.sal) this.sal = -1;
        if (pos === this.cebo[0]) this.cebo = [-1, 0];
        break;
    }
  }
  private echar(sp: number, pos: number, r: number): void {
    const f = this.stone.fauna;
    for (let k = 0; k < f.cap; k++) if (f.species[k] === sp && this.dist(f.pos[k], pos) <= r && !this.criadoHook?.(k)) f.state[k] = Beast.Leave;
    if (r >= 1e8) for (let k = 0; k < f.cap; k++) if (f.species[k] === sp && !this.criadoHook?.(k)) f.state[k] = Beast.Leave;
  }

  // ---------------------------------------------------------------- lo que se ve (para la pantalla, C6)

  /** Rastros, nidos y velos del nivel z (formatos de `CriaturasVista`). */
  vistaNivel(z: number): { rastros: Int16Array; nidos: Int16Array; velos: Int16Array } {
    const t = this.sim.tick;
    const ni: number[] = [];
    for (const n of this.nidos) if (this.z(n[0]) === z) ni.push(this.x(n[0]), this.y(n[0]), SP_TAMBORILERO, n[1], 0);
    const ve: number[] = [];
    for (let v = 0; v < this.velos.length; v += 3) {
      const p = this.velos[v];
      if (this.z(p) !== z) continue;
      const x = this.x(p), y = this.y(p), m = this.sim.map;
      const horiz = !m.inBounds(x - 1, y, z) || !m.walkable(m.idx(x - 1, y, z));
      ve.push(horiz ? x - 1 : x, horiz ? y : y - 1, horiz ? x + 1 : x, horiz ? y : y + 1, this.velos[v + 1]);
    }
    const a16 = (a: number[]) => Int16Array.from(a);
    void NIDO_STRIDE;
    void VELO_STRIDE;
    return { rastros: this.rastros.en(z, this.W, this.H, t), nidos: a16(ni), velos: a16(ve) };
  }
  /** Las criaturas de la fauna que la colonia vio (para el Bestiario, V3). */
  bestiario(): EntradaBestiario[] {
    const out: EntradaBestiario[] = [];
    for (let sp = NUM_SPECIES_BASE; sp < NUM_SPECIES; sp++)
      if (this.pr & (1 << sp)) out.push({ sp, grande: -1, nombre: SPECIES[sp].name, sabe: "vista", linea: SPECIES[sp].desc, hecho: -1 });
    return out;
  }

  // ---------------------------------------------------------------- guardado

  serialize(): ArrayBuffer {
    const d: CriaturasBlob = {
      f: CRIATURAS_FORMAT,
      av: this.aviso,
      ob: this.meta,
      ra: this.rastros.d,
      ve: this.velos,
      ni: this.nidos,
      ruta: this.ruta,
      paso: this.paso,
      alb: this.alb,
      zah: this.zah,
      toco: this.toco,
      cebo: this.cebo,
      sal: this.sal,
      boca: [...this.boca, this.ruidoPos],
      ri: this.ri,
      ruido: this.ruido,
      pr: this.pr,
      en: this.en,
      pis: this.pis,
    };
    return new TextEncoder().encode(JSON.stringify(d)).buffer as ArrayBuffer;
  }
  restore(d: CriaturasBlob): void {
    const cap = this.stone.fauna.cap;
    this.aviso = d.av.length === cap ? d.av : new Array<number>(cap).fill(-1);
    this.meta = d.ob.length === cap ? d.ob : new Array<number>(cap).fill(-1);
    this.rastros.d = d.ra;
    this.velos = d.ve;
    this.nidos = d.ni.filter((n) => n.length >= 6).slice(0, NIDOS_MAX);
    this.ruta = d.ruta.length === 2 ? d.ruta : [];
    if (d.paso.length === 7) this.paso = d.paso;
    if (d.alb.length === 4) this.alb = d.alb;
    if (d.zah.length === 3) this.zah = d.zah;
    if (d.toco.length === 2) this.toco = d.toco;
    if (d.cebo.length === 2) this.cebo = d.cebo;
    this.sal = d.sal;
    if (d.boca.length === 3) {
      this.boca = [d.boca[0], d.boca[1]];
      this.ruidoPos = d.boca[2];
    }
    this.ri = d.ri;
    this.ruido = d.ruido;
    this.pr = d.pr;
    this.en = d.en;
    this.pis = d.pis;
  }

  /** El mismo punto de la charca (para el bocalodo): quien está junto al agua de arriba cerca de él. */
  usoCharca(): void {
    const f = this.stone.fauna;
    let k = -1;
    for (let j = 0; j < f.cap; j++) if (f.species[j] === SP_BOCALODO) k = j;
    if (k < 0) return;
    for (let n = 0; n < this.dN; n++) {
      const p = this.dP[n];
      if (this.z(p) !== 0 || this.dist(p, f.pos[k]) > 6 || !this.junto(p, Tile.Water, 1)) continue;
      this.boca[1] = Math.min(1000, this.boca[1] + 1);
      this.boca[0] = p;
      return;
    }
  }
}

const modulos = new WeakMap<Sim, FaunaFantastica>();

/** La fauna fantástica de la partida (undefined sin mundo o antes de instalarla). */
export function faunaFantasticaOf(sim: Sim): FaunaFantastica | undefined {
  return modulos.get(sim);
}

/**
 * Instala la fauna fantástica (registerSystems, al final, con el mundo, el exterior y la Era de la Piedra Viva ya
 * instalados). Sin mundo no hace nada: la montaña de siempre no cambia.
 */
export function installFaunaFantastica(sim: Sim, st: SystemsState): FaunaFantastica | null {
  const blob = sim.restoreBlobs?.[CRIATURAS_BLOB];
  if (blob) delete sim.restoreBlobs![CRIATURAS_BLOB];
  const w = worldOf(sim);
  const stone = stoneAgeOf(sim);
  const sys = stoneAgeSystemOf(sim);
  if (!w || !stone || !sys) return null;
  const site = sim.site;
  const salvaje = site.worldX >= 0 && site.worldY >= 0 && site.worldX < w.world.w && site.worldY < w.world.h ? w.world.savagery[site.worldY * w.world.w + site.worldX] : 50;
  const ff = new FaunaFantastica(sim, st, stone, salvaje);
  const d = blob ? parseCriaturasBlob(blob) : null;
  if (d) ff.restore(d);
  modulos.set(sim, ff);
  sys.defensaHook = (k, a) => ff.defensa(k, a);
  sys.abatidaHook = (k, sp, a) => ff.abatida(k, sp, a);
  sim.onCommand("criatura", (_s, c: Command) => {
    if (c.type === "criatura") ff.orden(c);
  });
  sim.onCommand("choose", (_s, c: Command) => {
    if (c.type === "choose") ff.elegir(c.card, c.option);
  });
  sim.addSystem({
    name: "criaturas",
    period: PERIOD,
    offset: OFFSET,
    run: () => {
      ff.run();
      if (sim.tick % (PERIOD * 6) === OFFSET) ff.usoCharca();
    },
  });
  sim.addSystem({ name: "criaturas-dia", period: TICKS_PER_DAY, offset: DIA_OFFSET, run: () => ff.dia() });
  sim.saveHooks.set(CRIATURAS_BLOB, () => ff.serialize());
  return ff;
}

/** Después de liveRestore (registerSystems, al final): la política de caza llega a las 22 especies. */
export function faunaFantasticaAlCargar(sim: Sim): void {
  if (!modulos.has(sim)) return;
  stoneAgeOf(sim)?.alargarPolitica();
}

export { NO_SPECIES };
