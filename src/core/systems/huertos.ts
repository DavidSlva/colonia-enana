/**
 * Huertos vivos (fase 6f, tramo 1; cimiento 20; "Huertos vivos" en docs/diseno.md, con sus fichas finas; ECON-01).
 *
 * Antes, cada casilla de huerto daba 1 de comida cada 150 ticks (8 por día) sin que nadie trabajara. Ahora la comida
 * sale del trabajo de un granjero sobre un BANCAL que vive:
 *
 *  - EL BANCAL es la unidad: las casillas de huerto juntas (4 vecinas, mismo nivel), hasta BANCAL_MAX; si se dibuja
 *    más, se parte. Todo el estado vive en el bancal (cultivo, etapa, crecimiento, cama, maleza, riego, riesgos y
 *    peste, mano de quien sembró). Se arma de nuevo solo cuando `map.farmSeq` cambia, por relleno sobre las páginas
 *    con huertos (`GameMap.farmPages`), y cada bancal nuevo hereda el estado del viejo con el que más casillas
 *    comparte. Rehacerlo dos veces con las mismas casillas no cambia nada: guardar y cargar lo rehace igual.
 *  - CICLO: vacío → recién sembrado → alfileres → crece → maduro → se pasa (a los PASADO_DIAS sin cosechar rinde la
 *    mitad; a los PERDIDO_DIAS se pudre en la cama y vuelve a ser materia). Cuatro cultivos bajo tierra
 *    (src/content/huertos.ts): bollo, barba, oreja y luz fría.
 *  - LEY DEL MÍNIMO: cinco condiciones (agua, luz, frío y calor, cama, cuidado), de 0 a 100; el bancal crece por día
 *    al porcentaje de la PEOR, y la tarjeta dice solo esa ("Crece al 50 %: le falta agua").
 *  - LA CAMA se gasta: CAMA_COSECHAS cosechas; después "gastada" (75 %) y luego al 50 %, y sube el moho. Rehacerla
 *    gasta materia (lo cosechado deja rastrojo; lo que se pudre en la despensa vuelve a la cama: lugar.ts).
 *  - EL GRANJERO: sembrar y cosechar (por tandas de TANDA casillas), escardar, regar a mano (solo si el bancal está
 *    seco) y rehacer la cama son trabajos del tablero (agricultura) que nadie ordena. La mano de quien sembró cambia lo
 *    que rinde (agricultura 0–2 ×1, 3–5 ×1,25, 6–8 ×1,5, 9+ ×1,75) y el ojo de quien lo cuida, cuántos días antes se
 *    ve la peste (1, 2, 3 o 4).
 *  - LA SEMILLA: al cosechar, la colonia aparta sola la semilla para volver a sembrar sus bancales una vez y media; el
 *    resto es comida. Comerla es una carta (trascendental). Los hongos silvestres dan esporas de a poco.
 *  - PESTES (moho y mosquilla): riesgo diario por bancal con causas del estado; cuando pasa el umbral puede empezar,
 *    siempre en SEÑAL (se ve, no daña) al menos un día entero; si nadie la ataja, BROTA (daña y salta a los vecinos).
 *
 * Costo: la pasada del día va en 24 tajadas (cada bancal una vez por día, según su primera casilla); la revisión de
 * trabajos es O(bancales) por tajada. Todo en enteros, con el flujo de azar "huertos".
 * Estado en el bloque "huertos" (JSON, HUERTOS_FORMAT), que entra en stateHash. Una partida vieja sin bloque convierte
 * sus huertos en bancales que ya crecen, con la cama nueva y semilla para volver a sembrarlos.
 */
import { Activity, Tier } from "../agents";
import { Mark, Tile, TILE_PAGE_SHIFT } from "../map";
import type { Sim, Command } from "../sim";
import type { SystemsState } from "./state";
import type { Rng } from "../rng";
import { TICKS_PER_DAY, dateOf } from "../calendar";
import { climateOf } from "./clima";
import { aguaOf } from "./agua";
import { waterNear } from "./farms";
import { aguaCerca, pctHuerto } from "./sitio-huerto";
import { LIMO_NUM, LIMO_DEN } from "./agua-obras";
import { cancelJob } from "./jobs";
import { JOB_SEMBRAR, JOB_COSECHAR, JOB_ESCARDAR, JOB_CAMA, JOB_REGAR, isFarmJob, SKILL_AGRICULTURA } from "./worktypes";
import { stoneAgeOf, stoneAgeSystemOf } from "./stoneage";
import { vistaOf } from "./vista";
import { HechoTipo } from "../cronica/api";
import { CULTIVOS, PESTES, CAUSAS_PESTE, TEXTOS, ORDEN_EMPATE, nombreBancal, lineaCrece, FALTAS } from "../../content/huertos";
import {
  BANCAL_MAX,
  TANDA,
  SEMBRAR_TICKS,
  COSECHAR_TICKS,
  ESCARDAR_TICKS,
  CAMA_TICKS,
  REGAR_TICKS,
  REGAR_LEJOS,
  REGAR_POR_CASILLA,
  ESCARDA_CADA,
  MALEZA_JUSTA,
  COLD_MAX_Z,
  HELADA_SOMERA_PCT,
  MALEZA_MAL,
  RIEGO_DURA,
  CAMA_COSECHAS,
  PASADO_DIAS,
  PERDIDO_DIAS,
  SEMILLA_CASILLAS,
  SEMILLA_INICIAL,
  SEMILLA_RESERVA_PCT,
  RIESGO_UMBRAL,
  CASILLAS_POR_GRANJERO,
  FARM_WATER_RADIUS,
  DESPENSA_LLENA_DIAS,
} from "./tuning";

export const HUERTOS_BLOB = "huertos";
/** Días con el trabajo esperando tras los que el bancal deja de contar en lo que se espera de los huertos. */
const IDLE_NO_CUENTA = 3;
/** `fetch` de un bancal sin agua viva a REGAR_LEJOS casillas: no se puede regar a mano. */
export const NO_AGUA = 255;

/**
 * Cómo se cuentan las condiciones: false, las de hoy; true, con el cuidado que la colonia da sola (escarda y riego a
 * mano); "agua", además como si tuviera agua cerca y la roca de arriba no helara (la cuenta de quien no leyó la tarjeta
 * del lugar: estrategia simple).
 */
export type Cuidado = boolean | "agua";
const HUERTOS_FORMAT = 1;
/** Cada cuántos ticks corre la tajada (1/24 del día) y la revisión de trabajos. */
export const HUERTOS_PERIOD = TICKS_PER_DAY / 24;
const SLICES = 24;

export const enum Etapa {
  Vacio = 0,
  Sembrado = 1,
  Alfileres = 2,
  Crece = 3,
  Maduro = 4,
  Pasado = 5,
}
export const enum Falta {
  Nada = 0,
  Agua = 1,
  Sol = 2,
  Frio = 3,
  Cama = 4,
  Maleza = 5,
  Moho = 6,
  Hondura = 7,
  /** Fase 6g (G4): sembrado o escardado sin azada (o con la azada por romperse): el cuidado queda en "justo". */
  Azada = 8,
}
export const enum Peste {
  Ninguna = 0,
  Moho = 1,
  Mosquilla = 2,
}
export const enum PesteEtapa {
  Ninguna = 0,
  Senal = 1,
  Brote = 2,
}
/** Cultivos (índices de CULTIVOS). */
export const BOLLO = 0;
export const BARBA = 1;
export const OREJA = 2;
export const LUZ = 3;
const NC = CULTIVOS.length;

/** Causas del riesgo (bits, en el orden de CAUSAS_PESTE). */
const C_CAMA = 1,
  C_MALEZA = 2,
  C_HUMEDO = 4,
  C_VECINO = 8,
  C_HOGUERA = 16,
  C_PUDRE = 32,
  C_OREJA = 64,
  C_MONO = 128;
/** Siembras seguidas del mismo cultivo sin descanso desde las que sube el riesgo (monocultivo), y cuánto por siembra. */
const MONO_DESDE = 4;
const MONO_MOHO = 2,
  MONO_MOSQ = 1,
  MONO_TOPE = 12;

/** Un bancal. Todo en enteros. */
interface Bancal {
  /** Casillas, en orden de armado (la primera es la llave del bancal). */
  tiles: number[];
  z: number;
  /** Caja (x0, y0, x1, y1) para las distancias a vecinos y hogueras. */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  crop: number;
  /** 1 = el jugador fijó el cultivo (la colonia no lo cambia). */
  fixed: number;
  /** 1 = "Dejar vacío": nadie lo siembra hasta que el jugador lo vuelva a tocar. */
  fallow: number;
  stage: number;
  /** Crecimiento acumulado en %·día (maduro con ciclo × 100). */
  growth: number;
  /** Días desde que maduró. */
  ripe: number;
  /** Casillas sembradas y cosechadas de la siembra en curso. */
  sown: number;
  reaped: number;
  /** Mano de quien sembró (% de lo que rinde) y persona (-1). */
  mult: number;
  sower: number;
  /** Persona que lo cuidó por última vez (-1). */
  carer: number;
  /** Cosechas sobre la cama actual. */
  bed: number;
  /** Fase 6g (G4): 1 si la última siembra o escarda fue con azada sana; 0 si fue a mano (cuidado 75 %). */
  azada: number;
  /** Días sin escardar y desde el último riego a mano (255 = nunca). */
  weed: number;
  watered: number;
  /** Casillas hasta el agua viva más cercana de su nivel para regar a mano (NO_AGUA: más allá de REGAR_LEJOS). */
  fetch: number;
  /** Riesgos (0..100) de moho y mosquilla. */
  rMoho: number;
  rMosq: number;
  pest: number;
  pStage: number;
  /** Días que quedan de señal (o días de brote). */
  pDays: number;
  /** Bits de las causas del riesgo de la peste (CAUSAS_PESTE). */
  causes: number;
  /** Lo último que se midió: % y lo que falta (y la segunda, si empata; 0 si no). */
  pct: number;
  lack: number;
  lack2: number;
  /** Días seguidos con su trabajo esperando sin que nadie lo tome (agua que corta el paso, faltan manos). */
  idle: number;
  /** Siembras seguidas del mismo cultivo sin un descanso ("Dejar vacío"): el monocultivo sube las pestes. */
  same: number;
}

/** Lo que la tarjeta de casilla muestra de un bancal (place-ui, protocol.ts). Tres líneas de ≤ 52 letras. */
export interface BancalView {
  /** Línea 1: "Bollo de cueva · crece · madura en ~3 días". */
  line1: string;
  /** Línea 2: "Crece al 50 %: le falta agua" (en el color de la lente). */
  line2: string;
  /** Línea 3: quién lo cuida y la cama, o la peste. */
  line3: string;
  pct: number;
  /** Id de lo que falta (FALTAS) o de la peste ("moho", "mosquilla"), para el ícono. */
  icon: string;
  /** "¿Por qué?": renglones y el pie. */
  why: string[];
  /** Cultivo ▾: cada cultivo con cuánto crecería aquí. */
  crops: { id: number; text: string }[];
  cropId: number;
  fixed: boolean;
  fallow: boolean;
}

export { PLOT_STRIDE, LOOK_STAGE, LOOK_CROP, LOOK_PEST, LOOK_PSTAGE, LOOK_BED, LOOK_WEED, LOOK_SOWN, LOOK_CENTER } from "../protocol";
import { LOOK_STAGE, LOOK_CROP, LOOK_PEST, LOOK_PSTAGE, LOOK_BED, LOOK_WEED, LOOK_SOWN, LOOK_CENTER, PLOT_STRIDE } from "../protocol";
import { tieneForma } from "../eras/forma";
import { EFECTO_FORMA } from "../../content/eras";

export const multOf = (level: number): number => (level >= 9 ? 175 : level >= 6 ? 150 : level >= 3 ? 125 : 100);
/** Días de señal antes del brote según el ojo de quien cuida (regla 8): 1, y 2–4 con buen ojo. */
export const eyeOf = (level: number): number => (level >= 9 ? 4 : level >= 6 ? 3 : level >= 3 ? 2 : 1);

const fresh = (tiles: number[], z: number, x0: number, y0: number, x1: number, y1: number): Bancal => ({
  tiles,
  z,
  x0,
  y0,
  x1,
  y1,
  crop: BOLLO,
  fixed: 0,
  fallow: 0,
  stage: Etapa.Vacio,
  growth: 0,
  ripe: 0,
  sown: 0,
  reaped: 0,
  mult: 100,
  sower: -1,
  carer: -1,
  bed: 0,
  azada: 1,
  weed: 0,
  watered: 255,
  fetch: 0,
  rMoho: 0,
  rMosq: 0,
  pest: Peste.Ninguna,
  pStage: PesteEtapa.Ninguna,
  pDays: 0,
  causes: 0,
  pct: 100,
  lack: Falta.Nada,
  lack2: Falta.Nada,
  idle: 0,
  same: 0,
});

/** Campos del bancal que se guardan, en orden (el formato del bloque). */
const FIELDS = [
  "crop", "fixed", "fallow", "stage", "growth", "ripe", "sown", "reaped", "mult", "sower", "carer", "bed", "weed",
  "watered", "rMoho", "rMosq", "pest", "pStage", "pDays", "causes", "pct", "lack", "lack2", "idle", "same", "fetch",
  // Fase 6g: al final (un bloque viejo no lo trae y queda en 1).
  "azada",
] as const;

/** Hitos de una vez por partida (bits): primer bancal, primera cosecha, primera semilla, primera peste vista a tiempo. */
const H_BANCAL = 1,
  H_COSECHA = 2,
  H_SEMILLA = 4,
  H_PESTE = 8;

export class Huertos {
  bancales: Bancal[] = [];
  /** Casilla → índice de bancal (solo casillas de huerto). */
  private byTile = new Map<number, number>();
  private seenSeq = -1;
  /** Semilla guardada por cultivo. */
  seeds: number[] = new Array(NC).fill(0);
  /** Materia para camas (rastrojo, lo podrido de la despensa). */
  materia = 0;
  /** Milésimas de comida que sobraron de las cosechas (se suman a la próxima). */
  private resto = 0;
  /** Carta de comer la semilla (id, -1) y si ya salió en esta escasez. */
  private seedCard = -1;
  private seedAsked = false;
  /** Pestes vistas por tipo (métricas de exposición para los remedios del tramo 2). */
  seen: number[] = [0, 0, 0];
  /** Último día de aviso por peste (una carta por peste cada 5 días como mucho). */
  private warnDay: number[] = [-99, -99, -99];
  /** Último día en que se dijo que faltan manos. */
  private handsDay = -99;
  /** Semillero: casilla donde se ve la semilla guardada (-1). */
  semillero = -1;
  /** Hitos de una vez (H_*). */
  private hitos = 0;
  /** Comida que se pudrió hoy en la despensa (sube la mosquilla). */
  spoilingToday = 0;
  /** Cosechas enteras y comida cosechada (pruebas e interfaz). */
  harvests = 0;
  harvested = 0;
  /** Semilla gastada en sembrar (lo que no se come de lo cosechado). */
  seedsUsed = 0;
  /** Señales y brotes (pruebas: la señal siempre antes del daño): [tick de la señal, tick del brote] por peste. */
  readonly log: { pest: number; senal: number; brote: number; tile: number }[] = [];
  /** Sube cuando cambia algo que se dibuja (la pantalla rearma su lista solo entonces). */
  version = 0;
  private readonly rng: Rng;

  constructor(private readonly sim: Sim, private readonly st: SystemsState) {
    this.rng = sim.stream("huertos");
    this.seeds[BOLLO] = SEMILLA_INICIAL;
    // Lugar seco (la humedad no llega a lo que aguanta la barba): la expedición trae también barba de roca, que crece
    // al 75 % sin riego. Sin ella, donde no hay agua viva para regar a mano el bollo crece a la cuarta parte el primer
    // año y la colonia pasa hambre (ECON-01; "Arreglos de la batería lenta tras unir 6f-1" en docs/decisiones.md).
    if (climateOf(sim).dryFarmPct < CULTIVOS[BARBA].aguaMin) this.seeds[BARBA] = SEMILLA_INICIAL;
  }

  // ------------------------------------------------------------------ armado de bancales

  /** Rehace los bancales si cambió algún huerto. Lo llama todo lo que lee los bancales. */
  ensure(): void {
    if (this.seenSeq === this.sim.map.farmSeq) return;
    this.seenSeq = this.sim.map.farmSeq;
    this.rebuild();
  }

  /** Arma los bancales con las casillas de huerto de hoy, heredando el estado de los viejos. */
  private rebuild(): void {
    const m = this.sim.map;
    const W = m.w;
    const H = m.h;
    const plane = W * H;
    const tiles = m.tiles;
    const FARM: number = Tile.Farm;
    const all: number[] = [];
    const pages = m.farmPages();
    const P = 1 << TILE_PAGE_SHIFT;
    for (let p = 0; p < pages.length; p++) {
      if (pages[p] === 0) continue;
      const end = Math.min(tiles.length, (p + 1) * P);
      for (let i = p * P; i < end; i++) if (tiles[i] === FARM) all.push(i);
    }
    const old = this.bancales;
    const oldBy = this.byTile;
    const next: Bancal[] = [];
    const by = new Map<number, number>();
    const queue: number[] = [];
    for (const start of all) {
      if (by.has(start)) continue;
      // Relleno (4 vecinas, mismo nivel) desde la casilla más baja sin bancal.
      queue.length = 0;
      queue.push(start);
      by.set(start, -2);
      for (let q = 0; q < queue.length; q++) {
        const i = queue[q];
        const x = i % W;
        const y = Math.floor((i % plane) / W);
        if (x > 0 && tiles[i - 1] === FARM && !by.has(i - 1)) (by.set(i - 1, -2), queue.push(i - 1));
        if (x < W - 1 && tiles[i + 1] === FARM && !by.has(i + 1)) (by.set(i + 1, -2), queue.push(i + 1));
        if (y > 0 && tiles[i - W] === FARM && !by.has(i - W)) (by.set(i - W, -2), queue.push(i - W));
        if (y < H - 1 && tiles[i + W] === FARM && !by.has(i + W)) (by.set(i + W, -2), queue.push(i + W));
      }
      for (let k = 0; k < queue.length; k += BANCAL_MAX) {
        const part = queue.slice(k, k + BANCAL_MAX);
        const idx = next.length;
        for (const i of part) by.set(i, idx);
        // El primer huerto (decisión "El primer huerto de tierra seca, rápido", 2026-12-25): el primer bancal que nace
        // en una colonia sin bancales ni siembra. Se deduce de lo que se guarda (los bancales y el hito H_BANCAL).
        const primero = !old.length && !next.length && !(this.hitos & H_BANCAL);
        next.push(this.inherit(part, old, oldBy, primero));
      }
    }
    // Trabajos en casillas que ya no son huerto: se cancelan.
    const jobs = this.st.jobs;
    for (const b of old)
      for (const t of b.tiles) {
        const id = jobs.jobAt[t];
        if (id >= 0 && isFarmJob(jobs.kind[id]) && !by.has(t)) cancelJob(this.sim, this.st, id);
      }
    this.bancales = next;
    this.byTile = by;
    this.version++;
    this.recount();
  }

  /**
   * CIE6-05: el único recuento de huertos (`SystemsState.farms`, `farmsSurface`, `farmsDry`, `farmsSurfaceDry`), en
   * casillas de bancal. "Seco" es una sola idea: el bancal cuya condición que falta (la peor, o la que empata con ella)
   * es el agua, medida en su pasada del día con el riego a mano y la barba. Barato: O(bancales).
   */
  private recount(): void {
    let all = 0,
      surf = 0,
      dry = 0,
      surfDry = 0;
    for (const b of this.bancales) {
      const n = b.tiles.length;
      const d = b.pct < 100 && (b.lack === Falta.Agua || b.lack2 === Falta.Agua);
      all += n;
      if (d) dry += n;
      if (b.z === 0) {
        surf += n;
        if (d) surfDry += n;
      }
    }
    const st = this.st;
    st.farms = all;
    st.farmsSurface = surf;
    st.farmsDry = dry;
    st.farmsSurfaceDry = surfDry;
  }

  /** Bancal nuevo con las casillas `part`: el estado del viejo con el que más comparte, o uno vacío. */
  private inherit(part: number[], old: Bancal[], oldBy: Map<number, number>, primero = false): Bancal {
    const m = this.sim.map;
    const plane = m.w * m.h;
    let best = -1;
    let bestN = 0;
    const count = new Map<number, number>();
    for (const t of part) {
      const o = oldBy.get(t);
      if (o === undefined || o < 0) continue;
      const n = (count.get(o) ?? 0) + 1;
      count.set(o, n);
      if (n > bestN || (n === bestN && o < best)) {
        best = o;
        bestN = n;
      }
    }
    let x0 = m.w,
      y0 = m.h,
      x1 = 0,
      y1 = 0;
    for (const t of part) {
      const x = t % m.w;
      const y = Math.floor((t % plane) / m.w);
      if (x < x0) x0 = x;
      if (y < y0) y0 = y;
      if (x > x1) x1 = x;
      if (y > y1) y1 = y;
    }
    const z = Math.floor(part[0] / plane);
    const o = best >= 0 ? old[best] : null;
    if (o) {
      const b = { ...o, tiles: part, z, x0, y0, x1, y1 };
      if (b.sown > part.length) b.sown = part.length;
      if (b.reaped > b.sown) b.reaped = b.sown;
      // Un trozo de un bancal maduro a medio cosechar que hereda lo ya cortado (el bancal se partió al sumarle una
      // casilla o al quitarle otras): no le queda nada que cosechar. Es un bancal cosechado, vacío para volver a
      // sembrar; si quedaba "maduro" nadie lo cosechaba (need pide reaped < sown) y se pudría con "faltaron manos".
      if ((b.stage === Etapa.Maduro || b.stage === Etapa.Pasado) && b.reaped >= b.sown) {
        b.stage = Etapa.Vacio;
        b.growth = 0;
        b.ripe = 0;
        b.sown = 0;
        b.reaped = 0;
      }
      return b;
    }
    const b = fresh(part, z, x0, y0, x1, y1);
    b.crop = primero && this.lugarSeco() ? this.fastCrop(b) : this.bestCrop(b);
    this.measure(b, dateOf(this.sim.tick).season);
    return b;
  }

  /**
   * Batería lenta del 2026-12-24 (decisión "El lugar vuelve a apretar"): en una tierra de helada larga
   * (temperatura media ≤ 0, el ❄ 3 de la tarjeta), la roca de los niveles 1..COLD_MAX_Z hiela con la estación, como
   * hiela para quien duerme ahí sin fuego (stoneage.ts `warmth`). El bancal de esa roca crece a HELADA_SOMERA_PCT: la
   * hoguera abriga a la gente, no la cama helada del bancal. Más hondo, la roca no siente el invierno.
   */
  rocaHelada(b: Bancal, season: number): boolean {
    if (b.z === 0 || b.z > COLD_MAX_Z) return false;
    const clim = climateOf(this.sim);
    return clim.rocaHiela && clim.cold[season];
  }

  /** ¿Lugar seco? La humedad no llega a lo que aguanta la barba (lo mismo que hace traer barba a la expedición). */
  private lugarSeco(): boolean {
    return climateOf(this.sim).dryFarmPct < CULTIVOS[BARBA].aguaMin;
  }

  /**
   * El primer huerto de un lugar seco (decisión "El primer huerto de tierra seca, rápido", 2026-12-25, de David: "Sí,
   * cultivo rápido"): entre los cultivos con semilla, el que madura antes aquí (su ciclo al % al que crecería hoy, con
   * el cuidado que la colonia da sola: riego a mano si hay agua viva a REGAR_LEJOS, escarda), aunque rinda menos. La
   * barba aguanta lo seco pero tarda 14 días: la primera cosecha llegaba después del hambre. Empate o nada que crezca:
   * lo de siempre (`bestCrop`).
   */
  private fastCrop(b: Bancal): number {
    const def = this.bestCrop(b);
    const season = dateOf(this.sim.tick).season;
    b.fetch = this.waterTrip(b);
    let best = def;
    let bestPct = this.conditions(b, season, def, true)[0];
    for (let c = 0; c < NC; c++) {
      if (c === def || this.seeds[c] <= 0) continue;
      const pct = this.conditions(b, season, c, true)[0];
      // Madura antes: ciclo / % menor (en enteros: ciclo_c × pct_best < ciclo_best × pct_c).
      if (pct > 0 && (bestPct <= 0 || CULTIVOS[c].ciclo * bestPct < CULTIVOS[best].ciclo * pct)) {
        best = c;
        bestPct = pct;
      }
    }
    return best;
  }

  /** Lo que mejor crece aquí (cuando la colonia elige): la barba si falta el agua; el bollo si no. */
  private bestCrop(b: Bancal): number {
    // Solo entre los que tienen semilla: una barba sin semilla deja el bancal vacío para siempre.
    if (this.seeds[BARBA] > 0 && this.waterPct(b, BOLLO) < CULTIVOS[BARBA].aguaMin) return BARBA;
    return this.seeds[BOLLO] > 0 || this.seeds[BARBA] === 0 ? BOLLO : BARBA;
  }

  // ------------------------------------------------------------------ condiciones (ley del mínimo)

  /** Agua del bancal (%): con agua no seca cerca de la mitad de sus casillas, 100; si no, la humedad del lugar. */
  private waterPct(b: Bancal, crop: number, ignoreWatering = false, cared: Cuidado = false): number {
    const sim = this.sim;
    const c = CULTIVOS[crop];
    if (cared === "agua" && !c.orilla) return 100;
    const m = sim.map;
    if (c.orilla) {
      // La oreja de charca: agua a 1 casilla de alguna casilla del bancal.
      const W = m.w;
      for (const t of b.tiles) {
        const x = t % W;
        for (const d of [-1, 1, -W, W, -W - 1, -W + 1, W - 1, W + 1]) {
          const j = t + d;
          if (j < 0 || j >= m.size || Math.abs((j % W) - x) > 1) continue;
          if (m.tiles[j] === Tile.Water) return 100;
        }
      }
      return 0;
    }
    const aq = aguaOf(sim);
    let wet = 0;
    const half = Math.ceil(b.tiles.length / 2);
    for (const t of b.tiles) {
      if (aq ? aq.farmBasin(t) !== -1 : waterNear(m, t)) wet++;
      if (wet >= half) return 100;
    }
    const clim = climateOf(sim);
    // La acequia (saber) recupera la mitad de lo que pierde lo seco.
    let dry = sim.saber?.unlocked("huerto_riego") ? clim.dryFarmPct + Math.floor((100 - clim.dryFarmPct) / 2) : clim.dryFarmPct;
    if (!ignoreWatering && ((cared && b.fetch !== NO_AGUA) || b.watered < RIEGO_DURA)) dry = Math.max(dry, 75);
    // La barba aguanta lo seco, también lo árido: es la respuesta del lugar sin agua (decisión "La barba vuelve a
    // aguantar lo árido", 2026-12-24; ECON-01 en las semillas sin agua en todo el mapa).
    return Math.max(dry, c.aguaMin);
  }

  /**
   * Casillas hasta el agua viva más cercana del nivel del bancal (distancia de tablero desde su primera casilla), o
   * NO_AGUA si no hay a REGAR_LEJOS o menos. Solo se busca si el bancal es seco y el lugar no da 75 % solo (si no, 0).
   */
  private waterTrip(b: Bancal): number {
    const sim = this.sim;
    if (CULTIVOS[b.crop].orilla || this.waterPct(b, b.crop, true) >= 75) return 0;
    const m = sim.map;
    const aq = aguaOf(sim);
    const t0 = b.tiles[0];
    const W = m.w;
    const plane = W * m.h;
    const z = Math.floor(t0 / plane);
    const x0 = t0 % W;
    const y0 = Math.floor((t0 % plane) / W);
    for (let r = 1; r <= REGAR_LEJOS; r++)
      for (let y = y0 - r; y <= y0 + r; y++) {
        if (y < 0 || y >= m.h) continue;
        const edge = y === y0 - r || y === y0 + r;
        for (let x = x0 - r; x <= x0 + r; x += edge ? 1 : 2 * r) {
          if (x < 0 || x >= W) continue;
          const j = z * plane + y * W + x;
          if (m.tiles[j] === Tile.Water && (!aq || aq.liveWater(j))) return r;
        }
      }
    return NO_AGUA;
  }

  /** ¿Necesita riego a mano? (seco, sin acequia que lo arregle y sin riego reciente) */
  private needsWater(b: Bancal): boolean {
    if (b.watered < RIEGO_DURA - 1 || CULTIVOS[b.crop].orilla || b.fetch === NO_AGUA) return false;
    return this.waterPct(b, b.crop, true) < 75;
  }

  /** Las cinco condiciones del bancal con un cultivo y en una estación: [agua, luz, frío y calor, cama, cuidado]. */
  private factors(b: Bancal, crop: number, season: number, cared: Cuidado = false): { f: number; v: number }[] {
    const out: { f: number; v: number }[] = [];
    out.push({ f: Falta.Agua, v: this.waterPct(b, crop, false, cared) });
    // Luz: los hongos bajo tierra crecen enteros; al sol, a la mitad. La luz fría pide lo hondo.
    out.push(b.z === 0 ? { f: Falta.Sol, v: 50 } : b.z < CULTIVOS[crop].hondo ? { f: Falta.Hondura, v: 50 } : { f: Falta.Sol, v: 100 });
    // Frío y calor: arriba, la estación del lugar (la helada, el verano seco); bajo la roca, bien, salvo la roca somera
    // de una tierra de helada larga en las estaciones que hiela (`rocaHiela`).
    const e = b.z === 0 ? (climateOf(this.sim).farmSurfaceEvery[season] ?? 1) : 1;
    const v = e === 0 ? 0 : Math.floor(100 / e);
    out.push({ f: Falta.Frio, v: cared !== "agua" && this.rocaHelada(b, season) ? Math.min(v, HELADA_SOMERA_PCT) : v });
    out.push({ f: Falta.Cama, v: b.bed < CAMA_COSECHAS ? 100 : b.bed < 2 * CAMA_COSECHAS ? 75 : 50 });
    out.push({ f: Falta.Maleza, v: cared || b.weed < MALEZA_JUSTA ? 100 : b.weed < MALEZA_MAL ? 75 : 50 });
    // Fase 6g (G4): la azada entra en el cuidado: sin ella (o por romperse), justo.
    out.push({ f: Falta.Azada, v: cared || b.azada ? 100 : 75 });
    return out;
  }

  /** [%, falta, segunda falta que empata] con un cultivo y una estación (ley del mínimo). */
  conditions(b: Bancal, season: number, crop = b.crop, cared: Cuidado = false): [number, number, number] {
    if (crop === b.crop && b.pest === Peste.Moho && b.pStage === PesteEtapa.Brote) return [0, Falta.Moho, 0];
    const fs = this.factors(b, crop, season, cared);
    let pct = 100;
    for (const x of fs) if (x.v < pct) pct = x.v;
    if (pct >= 100) return [100, Falta.Nada, Falta.Nada];
    const worst: number[] = [];
    for (const f of ORDEN_EMPATE) if (fs.some((x) => x.f === f && x.v === pct)) worst.push(f);
    return [pct, worst[0] ?? Falta.Nada, worst[1] ?? Falta.Nada];
  }

  private measure(b: Bancal, season: number): void {
    const [pct, lack, lack2] = this.conditions(b, season);
    if (pct !== b.pct || lack !== b.lack || lack2 !== b.lack2) this.version++;
    b.pct = pct;
    b.lack = lack;
    b.lack2 = lack2;
  }

  // ------------------------------------------------------------------ la pasada del día (24 tajadas)

  /** Una tajada (cada HUERTOS_PERIOD ticks): el día de los bancales de esta tajada y la revisión de trabajos. */
  run(): void {
    this.ensure();
    const sim = this.sim;
    const slice = Math.floor((sim.tick % TICKS_PER_DAY) / HUERTOS_PERIOD) % SLICES;
    const season = dateOf(sim.tick).season;
    for (let k = 0; k < this.bancales.length; k++) {
      const b = this.bancales[k];
      if (b.tiles[0] % SLICES === slice) this.day(k, b, season);
    }
    for (let k = 0; k < this.bancales.length; k++) this.plan(k);
    if (slice === SLICES - 1) this.dailyColony();
    this.recount();
  }

  /** Lo podrido de la despensa vuelve a la cama (lugar.ts) y sube la mosquilla. */
  rotted(n: number): void {
    if (n <= 0) return;
    this.materia += n;
    this.spoilingToday += n;
  }

  /** Los hongos silvestres recolectados dan esporas de bollo de a poco (nunca hay callejón sin salida). */
  foraged(): void {
    if (this.seeds[BOLLO] < this.seedTarget(BOLLO)) this.seeds[BOLLO]++;
  }

  private day(k: number, b: Bancal, season: number): void {
    if (b.weed < 255) b.weed++;
    if (b.fallow && b.stage === Etapa.Vacio) b.same = 0; // el descanso corta el ciclo de las pestes
    const j = this.jobOf(b);
    b.idle = j >= 0 && this.st.jobs.claim[j] < 0 ? Math.min(255, b.idle + 1) : 0;
    if (b.watered < 255) b.watered++;
    b.fetch = this.waterTrip(b);
    this.measure(b, season);
    const cyc = CULTIVOS[b.crop].ciclo * 100;
    if (b.stage >= Etapa.Sembrado && b.stage <= Etapa.Crece) {
      b.growth = Math.min(cyc, b.growth + b.pct);
      const st = b.growth >= cyc ? Etapa.Maduro : b.growth * 2 >= cyc ? Etapa.Crece : b.growth * 4 >= cyc ? Etapa.Alfileres : Etapa.Sembrado;
      if (st !== b.stage) {
        b.stage = st;
        b.ripe = 0;
        this.version++;
      }
    } else if (b.stage === Etapa.Maduro || b.stage === Etapa.Pasado) {
      b.ripe++;
      if (b.ripe >= PERDIDO_DIAS) {
        // Se pudrió en la cama: vuelve a ser materia.
        this.materia += b.sown - b.reaped;
        this.clearCrop(b);
        this.sim.say(`Se pudrió sin cosechar ${nombreBancal(b.crop, b.z)}: faltaron manos.`);
        this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i: 1, s: "huerto:pasado", x: TEXTOS.cronPasado });
      } else if (b.ripe >= PASADO_DIAS && b.stage !== Etapa.Pasado) {
        b.stage = Etapa.Pasado;
        this.version++;
      }
    }
    this.pests(k, b);
  }

  /** Riesgos, señal y brote de las pestes del bancal (regla 8). */
  private pests(k: number, b: Bancal): void {
    const sim = this.sim;
    const growing = b.stage >= Etapa.Sembrado;
    // --- La peste en curso: la señal dura sus días enteros y después brota.
    if (b.pStage === PesteEtapa.Senal) {
      b.pDays--;
      if (b.pDays <= 0) {
        b.pStage = PesteEtapa.Brote;
        b.pDays = 0;
        this.version++;
        for (let j = this.log.length - 1; j >= 0; j--) {
          const r = this.log[j];
          if (r.tile === b.tiles[0] && r.pest === b.pest && r.brote < 0) {
            r.brote = sim.tick;
            break;
          }
        }
        const name = nombreBancal(b.crop, b.z);
        if (b.pest === Peste.Moho) {
          sim.say(`${TEXTOS.mohoGano(name)}: ${TEXTOS.mohoGanoTexto}`);
          sim.addCard({ title: TEXTOS.mohoGano(name), text: TEXTOS.mohoGanoTexto, options: [], gravity: "neutra", cause: this.whyText(b) || "Nadie llegó a tiempo.", lugar: b.tiles[0] });
        } else {
          sim.say(`Mosquilla en ${name}: ${TEXTOS.mosqBrote.toLowerCase()}.`);
          sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, s: "peste:mosquilla", x: TEXTOS.cronMosquilla });
        }
      }
    } else if (b.pStage === PesteEtapa.Brote) {
      b.pDays = Math.min(255, b.pDays + 1);
      // Salta a los vecinos: sube su riesgo.
      for (const n of this.neighbors(k, b.pest === Peste.Moho ? 2 : 3)) {
        const o = this.bancales[n];
        if (b.pest === Peste.Moho) o.rMoho = Math.min(100, o.rMoho + 20);
        else o.rMosq = Math.min(100, o.rMosq + 20);
        o.causes |= C_VECINO;
      }
    }
    // --- Riesgos: suben con causas que se leen y bajan solos.
    let cm = 0;
    let dm = -8;
    if (b.bed >= CAMA_COSECHAS) {
      dm += b.bed >= 2 * CAMA_COSECHAS ? 30 : 16;
      cm |= C_CAMA;
    }
    if (b.weed >= MALEZA_JUSTA) {
      dm += 6;
      cm |= C_MALEZA;
    }
    if (growing && this.wetAndClosed(b)) {
      dm += 4;
      cm |= C_HUMEDO;
    }
    const mono = b.same >= MONO_DESDE ? b.same - MONO_DESDE + 1 : 0;
    if (mono > 0) {
      dm += Math.min(MONO_TOPE, mono * MONO_MOHO);
      cm |= C_MONO;
    }
    let cq = 0;
    let dq = -8;
    if (b.stage >= Etapa.Crece) {
      if (this.hearthNear(b)) {
        dq += 10;
        cq |= C_HOGUERA;
      }
      if (this.spoilingToday > 0) {
        dq += 4;
        cq |= C_PUDRE;
      }
      if (b.crop === OREJA) {
        dq += 6;
        cq |= C_OREJA;
      }
      if (mono > 0) {
        dq += Math.min(MONO_TOPE, mono * MONO_MOSQ);
        cq |= C_MONO;
      }
      // La luz fría atrae a la mosquilla y la aparta del resto (trampa de luz).
      if (b.crop === LUZ) dq += 6;
      else for (const n of this.neighbors(k, 2)) if (this.bancales[n].crop === LUZ) dq -= 10;
    }
    b.rMoho = Math.max(0, Math.min(100, b.rMoho + dm));
    b.rMosq = Math.max(0, Math.min(100, b.rMosq + dq));
    if (b.pest === Peste.Ninguna) b.causes = (b.causes & C_VECINO) | cm | cq;
    if (b.pest !== Peste.Ninguna || !growing) return;
    // --- Empieza: siempre en señal (se ve y todavía no daña).
    let pest: number = Peste.Ninguna;
    if (b.rMoho >= RIESGO_UMBRAL && this.rng.int(3) === 0) pest = Peste.Moho;
    else if (b.stage >= Etapa.Crece && b.stage <= Etapa.Maduro && b.rMosq >= RIESGO_UMBRAL && this.rng.int(3) === 0) pest = Peste.Mosquilla;
    if (pest === Peste.Ninguna) return;
    b.pest = pest;
    b.pStage = PesteEtapa.Senal;
    b.pDays = eyeOf(this.levelOf(b.carer));
    b.causes = (pest === Peste.Moho ? cm : cq) | (b.causes & C_VECINO);
    this.seen[pest]++;
    this.log.push({ pest, senal: sim.tick, brote: -1, tile: b.tiles[0] });
    if (this.log.length > 200) this.log.shift();
    this.version++;
    this.warn(b);
  }

  /** Aviso de peste en señal (cimiento 16): siempre sale en la barra; como mucho una carta por peste cada 5 días. */
  private warn(b: Bancal): void {
    const sim = this.sim;
    const day = Math.floor(sim.tick / TICKS_PER_DAY);
    const name = nombreBancal(b.crop, b.z);
    const moho = b.pest === Peste.Moho;
    const who = b.carer >= 0 ? firstName(sim.names[b.carer]) : "";
    const n = who || "Un granjero";
    let text = moho ? TEXTOS.mohoTexto(n, b.pDays) : TEXTOS.mosqTexto(n, b.pDays);
    if (this.freeFarmers() === 0) text = `${text.replace(/ [^.]+ va a [^.]+\.$/, "")} ${TEXTOS.nadieLibre}`;
    const title = moho ? TEXTOS.mohoTitulo(name) : TEXTOS.mosqTitulo(name);
    sim.say(`${title}: ${PESTES[b.pest].senal}. ${moho ? TEXTOS.mohoSenal(b.pDays) : TEXTOS.mosqSenal(b.pDays)}.`);
    if (day - this.warnDay[b.pest] < 5) return;
    this.warnDay[b.pest] = day;
    sim.addCard({ title, text, options: [], gravity: "mala", cause: (this.whyText(b) || "El riesgo subió en este bancal.").slice(0, 120), lugar: b.tiles[0] });
  }

  /** Las causas del riesgo, en una frase que no miente. */
  private whyText(b: Bancal): string {
    const out: string[] = [];
    for (let i = 0; i < CAUSAS_PESTE.length; i++) if (b.causes & (1 << i)) out.push(CAUSAS_PESTE[i]);
    if (!out.length) return "";
    const s = out.length === 1 ? out[0] : `${out.slice(0, -1).join(", ")} y ${out[out.length - 1]}`;
    return s[0].toUpperCase() + s.slice(1) + ".";
  }

  /** Bancales del mismo nivel a `r` casillas o menos (cajas). */
  private neighbors(k: number, r: number): number[] {
    const b = this.bancales[k];
    const out: number[] = [];
    for (let n = 0; n < this.bancales.length; n++) {
      if (n === k) continue;
      const o = this.bancales[n];
      if (o.z !== b.z) continue;
      if (o.x0 - b.x1 > r || b.x0 - o.x1 > r || o.y0 - b.y1 > r || b.y0 - o.y1 > r) continue;
      out.push(n);
    }
    return out;
  }

  /** Agua al lado (a 1 casilla) de la caja del bancal: humedad que no corre (el moho). */
  private wetAndClosed(b: Bancal): boolean {
    const m = this.sim.map;
    const plane = m.w * m.h;
    for (let y = Math.max(0, b.y0 - 1); y <= Math.min(m.h - 1, b.y1 + 1); y++)
      for (let x = Math.max(0, b.x0 - 1); x <= Math.min(m.w - 1, b.x1 + 1); x++) if (m.tiles[b.z * plane + y * m.w + x] === Tile.Water) return true;
    return false;
  }

  /** ¿Hay una hoguera a 3 casillas de la caja del bancal, en su nivel? */
  private hearthNear(b: Bancal): boolean {
    const sa = stoneAgeOf(this.sim);
    if (!sa) return false;
    const m = this.sim.map;
    const plane = m.w * m.h;
    for (const h of sa.hearthPos) {
      if (Math.floor(h / plane) !== b.z) continue;
      const x = h % m.w;
      const y = Math.floor((h % plane) / m.w);
      if (x >= b.x0 - 3 && x <= b.x1 + 3 && y >= b.y0 - 3 && y <= b.y1 + 3) return true;
    }
    return false;
  }

  // ------------------------------------------------------------------ trabajos (rutinas del granjero)

  /** ¿Hay un trabajo del huerto en el bancal? Devuelve su id o -1. */
  private jobOf(b: Bancal): number {
    const jobs = this.st.jobs;
    for (const t of b.tiles) {
      const id = jobs.jobAt[t];
      if (id >= 0 && isFarmJob(jobs.kind[id])) return id;
    }
    return -1;
  }

  /** Lo que el bancal necesita ahora, en orden (regla 6): atajar la peste, cosechar, cama, sembrar, escardar, regar. */
  private need(b: Bancal): number {
    const sim = this.sim;
    const knows = !sim.saber || sim.saber.unlocked("huertos");
    if (b.pest === Peste.Moho) return JOB_CAMA;
    if (b.pest === Peste.Mosquilla && b.stage >= Etapa.Crece && b.reaped < b.sown) return JOB_COSECHAR;
    if ((b.stage === Etapa.Maduro || b.stage === Etapa.Pasado) && b.reaped < b.sown) return JOB_COSECHAR;
    if (b.stage === Etapa.Vacio) {
      if (!b.fixed && this.seeds[b.crop] === 0) b.crop = this.bestCrop(b);
      if (knows && b.bed >= CAMA_COSECHAS && this.materia >= b.tiles.length) return JOB_CAMA;
      if (knows && !b.fallow && this.seeds[b.crop] > 0 && !this.despensaLlenara()) return JOB_SEMBRAR;
      return b.weed >= ESCARDA_CADA * 2 && !b.fallow ? JOB_ESCARDAR : 0;
    }
    if (b.stage === Etapa.Sembrado && b.sown < b.tiles.length && knows && this.seeds[b.crop] > 0) return JOB_SEMBRAR;
    if (b.weed >= ESCARDA_CADA && b.stage <= Etapa.Maduro) return JOB_ESCARDAR;
    if (b.stage <= Etapa.Crece && this.needsWater(b)) return JOB_REGAR;
    return 0;
  }

  /**
   * ¿La despensa está llena? Con DESPENSA_LLENA_DIAS días de comida por cabeza o más, lo cosechado no se vuelve a
   * sembrar hasta que baje (ECON-01, decisión "La despensa llena: no se siembra más"): lo que ya crece sigue, la
   * semilla queda guardada y el bancal espera vacío. Un jugador razonable de DF o RimWorld para la siembra igual.
   */
  despensaLlena(): boolean {
    const alive = this.sim.agents.alive;
    return alive > 0 && this.sim.stock.food >= DESPENSA_LLENA_DIAS * alive;
  }

  /**
   * Lo que darán pronto los bancales que ya crecen (sembrados y sin cosechar), en comida: rinde × casillas × mano ×
   * saber, como al cosechar (`harvest`), sin la parte de la semilla, por el % al que crecen hoy. Batería lenta del
   * 2026-12-24 (decisión "La barba vuelve a aguantar lo árido"): la colonia cuenta lo que viene antes de sembrar más.
   */
  enCamino(): number {
    const bonus = surcos(this.sim, this.sim.saber?.unlocked("huerto_rinde") ? 125 : 100);
    const next = (dateOf(this.sim.tick).season + 1) % 4;
    let milli = 0;
    for (const b of this.bancales) {
      if (b.stage < Etapa.Sembrado || b.stage > Etapa.Maduro) continue;
      const n = Math.max(0, b.sown - b.reaped);
      // Al ritmo al que crece (la ley del mínimo), hoy y en la estación que viene, el menor: lo que crecerá a la cuarta
      // parte (la roca que hiela en otoño, lo seco) no llega antes del invierno y cuenta un cuarto. Sin eso, la colonia
      // dejaba de sembrar en verano por una cosecha que el otoño frena, y pasaba el invierno sin nada.
      const pct = Math.min(b.pct, this.conditions(b, next)[0]);
      milli += Math.floor((CULTIVOS[b.crop].rinde * n * b.mult * bonus * pct) / 1000);
    }
    return Math.floor(milli / 1000);
  }

  /**
   * ¿Llenará la despensa lo que ya crece? Con lo guardado más lo que viene de los bancales sembrados (`enCamino`) se
   * llega a DESPENSA_LLENA_DIAS por cabeza: el bancal cosechado espera, como con la despensa llena. Es el "hacer hasta
   * tener X" contando lo que está en camino: sin esto, al bajar la despensa se sembraba todo de golpe, todo maduraba
   * junto y la despensa se pasaba de largo (ECON-01, semilla 2: 62,6 días por cabeza en el año 4).
   */
  despensaLlenara(): boolean {
    const alive = this.sim.agents.alive;
    if (alive <= 0) return false;
    const full = DESPENSA_LLENA_DIAS * alive;
    return this.sim.stock.food >= full || this.sim.stock.food + this.enCamino() >= full;
  }

  /** Crea el trabajo que el bancal necesita (uno por bancal a la vez). */
  private plan(k: number): void {
    const b = this.bancales[k];
    const jobs = this.st.jobs;
    const id = this.jobOf(b);
    const want = this.need(b);
    if (id >= 0) {
      // Un trabajo que ya no hace falta (cambió la etapa, llegó una peste) se suelta si nadie lo empezó.
      if (jobs.kind[id] === want || jobs.claim[id] >= 0) return;
      cancelJob(this.sim, this.st, id);
    }
    if (!want) return;
    const m = this.sim.map;
    for (const t of b.tiles)
      if (jobs.jobAt[t] < 0 && m.walkable(t) && m.marks[t] === Mark.None) {
        jobs.create(t, want);
        return;
      }
  }

  /** Ticks de trabajo de un trabajo del huerto en la casilla `t` (según el tamaño del bancal o la tanda). */
  workTime(kind: number, t: number): number {
    this.ensure();
    const k = this.byTile.get(t);
    const b = k === undefined || k < 0 ? null : this.bancales[k];
    const n = b ? b.tiles.length : 1;
    const half = this.sim.saber?.unlocked("huerto_rinde") ? 2 : 1; // el surco: se escarda en hileras, en la mitad
    if (kind === JOB_SEMBRAR) return SEMBRAR_TICKS * Math.min(TANDA, b ? Math.max(1, n - b.sown) : 1);
    if (kind === JOB_COSECHAR) return COSECHAR_TICKS * Math.min(TANDA, b ? Math.max(1, b.sown - b.reaped) : 1);
    if (kind === JOB_ESCARDAR) return Math.ceil(((b && b.weed >= MALEZA_MAL ? 2 : 1) * ESCARDAR_TICKS * n) / half);
    if (kind === JOB_CAMA) return CAMA_TICKS * n;
    return REGAR_TICKS + (b && b.fetch !== NO_AGUA ? b.fetch * REGAR_POR_CASILLA : 0);
  }

  /** Termina un trabajo del huerto (el trabajo ya se quitó del tablero). */
  complete(kind: number, t: number, a: number): void {
    this.ensure();
    const k = this.byTile.get(t);
    if (k === undefined || k < 0) return;
    const b = this.bancales[k];
    const sim = this.sim;
    const pid = sim.agents.nameId[a];
    b.carer = pid;
    this.version++;
    // Fase 6g (G4): ¿sembró o escardó con azada? (src/core/elaboracion, por el gancho de la piedra).
    if (kind === JOB_SEMBRAR || kind === JOB_ESCARDAR) {
      const herr = stoneAgeSystemOf(sim)?.herr;
      b.azada = !herr || herr.azadaOk(a) ? 1 : 0;
    }
    if (kind === JOB_SEMBRAR) this.sow(b, pid, t);
    else if (kind === JOB_COSECHAR) this.reap(b, pid, t);
    else if (kind === JOB_ESCARDAR) b.weed = 0;
    else if (kind === JOB_CAMA) this.remakeBed(b, pid, t);
    else if (kind === JOB_REGAR) b.watered = 0;
    if (kind !== JOB_REGAR && kind !== JOB_ESCARDAR) sim.people?.addThought(pid, "termino_trabajo");
    this.plan(k);
  }

  private sow(b: Bancal, pid: number, t: number): void {
    const sim = this.sim;
    if (b.stage !== Etapa.Vacio && b.stage !== Etapa.Sembrado) return;
    const want = Math.min(TANDA, b.tiles.length - b.sown);
    // Una de semilla siembra SEMILLA_CASILLAS casillas.
    const can = Math.min(want, this.seeds[b.crop] * SEMILLA_CASILLAS);
    if (can <= 0) return;
    this.seeds[b.crop] -= Math.ceil(can / SEMILLA_CASILLAS);
    this.seedsUsed += Math.ceil(can / SEMILLA_CASILLAS);
    const m = multOf(this.levelOf(pid));
    b.mult = b.sown === 0 ? m : Math.round((b.mult * b.sown + m * can) / (b.sown + can));
    if (b.sown === 0) {
      b.stage = Etapa.Sembrado;
      b.same = Math.min(255, b.same + 1);
      b.growth = 0;
      b.reaped = 0;
      b.weed = 0;
      b.sower = pid;
    }
    b.sown += can;
    if (!(this.hitos & H_BANCAL)) {
      this.hitos |= H_BANCAL;
      const N = sim.names[pid] ?? "Alguien";
      vistaOf(sim)?.momentoOtro("primer_bancal", "Primer bancal", TEXTOS.tiraBancal(firstName(N)), pid, t);
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 3, a: pid, s: "huerto:bancal", x: TEXTOS.cronBancal(N) });
    }
  }

  private reap(b: Bancal, pid: number, t: number): void {
    const sim = this.sim;
    if (b.sown <= b.reaped) return;
    const ripe = b.stage === Etapa.Maduro || b.stage === Etapa.Pasado;
    const green = !ripe && b.pest === Peste.Mosquilla && b.stage >= Etapa.Crece;
    if (!ripe && !green) return;
    const n = Math.min(TANDA, b.sown - b.reaped);
    const c = CULTIVOS[b.crop];
    // Milésimas: rinde × casillas × mano × saber × (pasado, peste, verde).
    let f = 1000;
    if (b.stage === Etapa.Pasado) f = f / 2;
    if (b.pest === Peste.Mosquilla && b.pStage === PesteEtapa.Brote) f = f / 2;
    if (green) f = (f * b.growth) / (2 * c.ciclo * 100);
    const bonus = luzCultivo(sim, b.tiles[0], surcos(sim, sim.saber?.unlocked("huerto_rinde") ? 125 : 100));
    // CIE6-01: el limo de la crecida (agua-obras.ts) no da comida solo: la casilla con limo rinde la mitad más al
    // cosecharla. Solo en la vega (la superficie).
    const limo = this.limoTiles(b, b.reaped, b.reaped + n);
    const milli =
      (limo === 0
        ? Math.floor((c.rinde * n * b.mult * bonus * f) / 10_000)
        : Math.floor((c.rinde * (n * LIMO_DEN + limo * LIMO_NUM) * b.mult * bonus * f) / (10_000 * LIMO_DEN))) + this.resto;
    const got = Math.floor(milli / 1000);
    this.resto = milli - got * 1000;
    this.store(b.crop, got, pid, t);
    b.reaped += n;
    this.materia += n; // el rastrojo y lo gastado de la cama
    this.harvested += got;
    if (b.reaped < b.sown) return;
    this.harvests++;
    b.bed++;
    if (b.pest === Peste.Mosquilla) {
      if (b.pStage === PesteEtapa.Senal) this.seenInTime(b, pid, t, false);
      this.cure(b);
    }
    this.clearCrop(b);
    if (!(this.hitos & H_COSECHA) && got > 0) {
      this.hitos |= H_COSECHA;
      const N = sim.names[pid] ?? "Alguien";
      vistaOf(sim)?.momentoOtro("primera_cosecha", "Primera cosecha", TEXTOS.tiraCosecha(firstName(N)), pid, t);
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 3, a: pid, s: "huerto:cosecha", x: TEXTOS.cronCosecha(N) });
    }
  }

  /** Casillas con limo de la crecida entre las posiciones [from, to) del bancal (0 bajo tierra o sin el agua). */
  private limoTiles(b: Bancal, from = 0, to = b.tiles.length): number {
    const aq = b.z === 0 ? aguaOf(this.sim) : undefined;
    if (!aq) return 0;
    let n = 0;
    for (let j = from; j < to && j < b.tiles.length; j++) if (aq.limo(b.tiles[j])) n++;
    return n;
  }

  private remakeBed(b: Bancal, pid: number, t: number): void {
    const sim = this.sim;
    const moho = b.pest === Peste.Moho;
    if (moho) {
      // Tirar la cama: se pierde lo sembrado y se va la peste.
      const inTime = b.pStage === PesteEtapa.Senal;
      this.materia += b.sown - b.reaped;
      this.clearCrop(b);
      if (inTime) this.seenInTime(b, pid, t, true);
      else sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, a: pid, s: "peste:moho", x: TEXTOS.cronMoho(sim.names[pid] ?? "Alguien") });
      this.cure(b);
      b.rMoho = 0;
      b.same = 0; // la cama nueva corta el ciclo del moho
    }
    const cost = b.tiles.length;
    if (this.materia >= cost) {
      this.materia -= cost;
      b.bed = 0;
      b.rMoho = 0;
    } else if (moho) b.bed = Math.max(b.bed, CAMA_COSECHAS); // limpia, pero sin materia queda gastada
  }

  /** La primera peste vista a tiempo: momento, crónica (★). */
  private seenInTime(_b: Bancal, pid: number, t: number, moho: boolean): void {
    if (this.hitos & H_PESTE) return;
    this.hitos |= H_PESTE;
    const sim = this.sim;
    const N = sim.names[pid] ?? "Alguien";
    vistaOf(sim)?.momentoOtro("peste_a_tiempo", "Peste vista a tiempo", TEXTOS.tiraPeste(firstName(N), moho), pid, t);
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 3, a: pid, s: "huerto:peste", x: TEXTOS.cronPeste(N, moho) });
  }

  private clearCrop(b: Bancal): void {
    b.stage = Etapa.Vacio;
    b.growth = 0;
    b.ripe = 0;
    b.sown = 0;
    b.reaped = 0;
    this.version++;
  }

  private cure(b: Bancal): void {
    b.pest = Peste.Ninguna;
    b.pStage = PesteEtapa.Ninguna;
    b.pDays = 0;
    b.causes = 0;
    b.rMosq = 0;
    this.version++;
  }

  /** Lo cosechado: primero la semilla que falta para la reserva, el resto a la despensa. */
  private store(crop: number, got: number, pid: number, t: number): void {
    const want = Math.max(0, this.seedTarget(crop) - this.seeds[crop]);
    const s = Math.min(want, got);
    this.seeds[crop] += s;
    this.sim.stock.food += got - s;
    if (s > 0 && !(this.hitos & H_SEMILLA)) {
      this.hitos |= H_SEMILLA;
      const sim = this.sim;
      const N = sim.names[pid] ?? "Alguien";
      vistaOf(sim)?.momentoOtro("primera_semilla", "Primera semilla", TEXTOS.tiraSemilla(firstName(N)), pid, this.semillero >= 0 ? this.semillero : t);
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 3, a: pid, s: "huerto:semilla", x: TEXTOS.cronSemilla(N) });
    }
  }

  /** Semilla que la colonia quiere guardar de un cultivo: volver a sembrar sus bancales una vez y media. */
  seedTarget(crop: number): number {
    let need = 0;
    for (const b of this.bancales) if (b.crop === crop) need += Math.ceil(b.tiles.length / SEMILLA_CASILLAS);
    if (crop === BOLLO && need === 0) need = 2;
    return Math.ceil((need * SEMILLA_RESERVA_PCT) / 100);
  }

  private levelOf(pid: number): number {
    return pid >= 0 && this.sim.people ? this.sim.people.skillLevel(pid, SKILL_AGRICULTURA) : 0;
  }

  // ------------------------------------------------------------------ una vez por día: la colonia

  private dailyColony(): void {
    const sim = this.sim;
    this.spoilingToday = 0;
    this.placeSemillero();
    this.seedCardCheck();
    // ¿Faltan manos? (una línea por estación como mucho, solo si se nota: maleza o cosechas que se pasan)
    const day = Math.floor(sim.tick / TICKS_PER_DAY);
    if (day - this.handsDay >= 15) {
      const casillas = this.tiles();
      const farmers = this.farmers();
      const cap = farmers * CASILLAS_POR_GRANJERO;
      if (casillas > cap && this.bancales.some((b) => b.weed >= MALEZA_MAL || b.ripe >= PASADO_DIAS)) {
        this.handsDay = day;
        sim.say(TEXTOS.sinManos(casillas, farmers, casillas - cap));
      }
    }
  }

  /** Casillas de huerto (en bancales). */
  tiles(): number {
    let n = 0;
    for (const b of this.bancales) n += b.tiles.length;
    return n;
  }

  /** Lo que la pantalla dice cuando faltan manos (Pendientes), o null. */
  handsLine(): string | null {
    const casillas = this.tiles();
    const farmers = this.farmers();
    const cap = farmers * CASILLAS_POR_GRANJERO;
    if (casillas <= cap || !this.bancales.some((b) => b.weed >= MALEZA_MAL || b.ripe >= PASADO_DIAS)) return null;
    return TEXTOS.sinManos(casillas, farmers, casillas - cap);
  }

  /** Granjeros: N0 vivos con "Cultivar" activado (prioridad > 0). */
  farmers(): number {
    const ag = this.sim.agents;
    const ex = this.st.extra;
    const stride = ex.capacity > 0 ? ex.prio.length / ex.capacity : 0;
    let n = 0;
    for (let a = 0; a < ag.count; a++) {
      if (ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead) continue;
      if (a < ex.capacity && ex.prio[a * stride + SKILL_AGRICULTURA] === 0) continue;
      n++;
    }
    return n;
  }

  /** Granjeros sin trabajo ahora (para decir si alguien va a atajar la peste). */
  private freeFarmers(): number {
    const ag = this.sim.agents;
    const ex = this.st.extra;
    const stride = ex.capacity > 0 ? ex.prio.length / ex.capacity : 0;
    let n = 0;
    for (let a = 0; a < ag.count; a++) {
      if (ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead || ag.job[a] >= 0) continue;
      if (a < ex.capacity && ex.prio[a * stride + SKILL_AGRICULTURA] === 0) continue;
      n++;
    }
    return n;
  }

  /** La carta de comer la semilla: cuando no queda comida y hay semilla (trascendental: decide el jugador). */
  private seedCardCheck(): void {
    const sim = this.sim;
    const alive = sim.agents.alive;
    const seed = this.seeds.reduce((s, v) => s + v, 0);
    if (this.seedCard >= 0 && !sim.cards.some((c) => c.id === this.seedCard)) this.seedCard = -1;
    if (sim.stock.food >= alive * 3) this.seedAsked = false;
    if (this.seedAsked || alive === 0 || seed <= 0 || sim.stock.food >= 1) return;
    this.seedAsked = true;
    // La que menos se va a echar de menos: la del cultivo con más semilla guardada (del tramo 1 casi siempre el bollo).
    let c = 0;
    for (let j = 1; j < NC; j++) if (this.seeds[j] > this.seeds[c]) c = j;
    this.seedCard = sim.addCard({
      title: TEXTOS.semillaTitulo,
      text: TEXTOS.semilla(seed, CULTIVOS[c].id, Math.max(1, Math.floor(seed / Math.max(1, alive)))),
      options: [...TEXTOS.semillaOpciones],
      gravity: "amenaza",
      cause: TEXTOS.semillaCausa(alive),
      auto: 2,
      source: "huertos_semilla",
    });
  }

  /** Respuesta a la carta de la semilla: comer todo (0), la mitad (1) o guardarla (2). */
  answer(card: number, option: number): void {
    if (card !== this.seedCard) return;
    this.seedCard = -1;
    const sim = this.sim;
    if (option === 2) {
      sim.say(TEXTOS.semillaGuardan);
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 3, s: "huerto:guardaron", x: TEXTOS.cronGuardaron });
      return;
    }
    let eaten = 0;
    for (let c = 0; c < NC; c++) {
      const e = option === 0 ? this.seeds[c] : Math.floor(this.seeds[c] / 2);
      this.seeds[c] -= e;
      eaten += e;
    }
    sim.stock.food += eaten;
    sim.say(option === 0 ? TEXTOS.semillaComen : TEXTOS.semillaMitad);
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 3, s: "huerto:comieron", x: TEXTOS.cronComieron(dateOf(sim.tick).year) });
    this.version++;
  }

  /** El semillero se ve junto al bancal más grande bajo tierra: un cesto en una casilla libre de al lado. */
  private placeSemillero(): void {
    const m = this.sim.map;
    const free = (i: number) => i >= 0 && i < m.size && m.tiles[i] === Tile.Open && m.marks[i] === 0 && this.st.jobs.jobAt[i] < 0;
    if (this.semillero >= 0 && free(this.semillero) && this.bancales.length) return;
    let best: Bancal | null = null;
    for (const b of this.bancales) if (b.z > 0 && (!best || b.tiles.length > best.tiles.length)) best = b;
    if (!best) best = this.bancales[0] ?? null;
    const old = this.semillero;
    this.semillero = -1;
    if (best) {
      const plane = m.w * m.h;
      search: for (let r = 1; r <= 3; r++)
        for (let y = best.y0 - r; y <= best.y1 + r; y++)
          for (let x = best.x0 - r; x <= best.x1 + r; x++) {
            if (x < 1 || y < 1 || x >= m.w - 1 || y >= m.h - 1) continue;
            const i = best.z * plane + y * m.w + x;
            if (free(i)) {
              this.semillero = i;
              break search;
            }
          }
    }
    if (old !== this.semillero) this.version++;
  }

  // ------------------------------------------------------------------ por qué falta la comida (CIE6-03)

  /**
   * % al que crece aquí un bancal de bollo sin agua viva a FARM_WATER_RADIUS casillas (la ley del mínimo, solo el
   * agua): `solo`, sin que nadie lo riegue (la humedad del lugar, más la acequia del saber si se sabe); `cuidado`, con
   * lo que la colonia hace sola (riego a mano, o barba de roca, que aguanta lo seco: 75 % como mínimo).
   */
  secoPct(): { solo: number; cuidado: number } {
    const sim = this.sim;
    const clim = climateOf(sim);
    const solo = sim.saber?.unlocked("huerto_riego") ? clim.dryFarmPct + Math.floor((100 - clim.dryFarmPct) / 2) : clim.dryFarmPct;
    return { solo, cuidado: Math.max(solo, 75, CULTIVOS[BARBA].aguaMin) };
  }

  /**
   * Lo que crece un bancal lejos del agua, en palabras que no mienten (cartas y consejos): "lejos, al 25 % (al 75 %
   * regado a mano o con barba de roca)". "" si aquí lo seco no importa.
   */
  lejosTexto(): string {
    const { solo, cuidado } = this.secoPct();
    if (solo >= 100) return "";
    return cuidado > solo ? `lejos, al ${solo} % (al ${cuidado} % regado a mano o con barba de roca)` : `lejos, al ${solo} %`;
  }

  /** CIE6-03: la fila 🌱 del almacén del lugar: lo que más les falta hoy a los bancales y lo que crecen lejos del agua. */
  lineaLugar(): string {
    const f = this.porQueFalta();
    const l = this.lejosTexto();
    return l ? `${f.texto} Junto al agua crecen enteros; ${l}.` : f.texto;
  }

  /** Bancales secos (su condición que falta es el agua): casillas y el % más bajo al que crecen hoy. */
  secos(): { casillas: number; pct: number } {
    let casillas = 0;
    let pct = 100;
    for (const b of this.bancales)
      if (b.pct < 100 && (b.lack === Falta.Agua || b.lack2 === Falta.Agua)) {
        casillas += b.tiles.length;
        pct = Math.min(pct, b.pct);
      }
    return { casillas, pct };
  }

  /**
   * CIE6-03 (cimiento 16): lo que más le falta hoy a la comida de los bancales, en una frase que no miente. Mira cada
   * bancal (su trabajo esperando, su semilla, su peste, su cosecha pasada y la condición que manda por la ley del
   * mínimo, que se mide en su pasada del día) y nombra la causa que toca más casillas. En el empate, la que antes se
   * arregla: manos, semilla, peste, la condición. Lo usan la causa de una muerte de hambre (needs.ts `hungerWhy`), la
   * carta "Huertos secos" (lugar.ts), la fila 🌱 del almacén y los consejos de estación (seasons.ts).
   */
  porQueFalta(pasado = false): FaltaComida {
    this.ensure();
    // Presente para los avisos ("faltan manos") y pasado para la causa de una muerte ("faltaron manos").
    const v = (hoy: string, antes: string) => (pasado ? antes : hoy);
    const total = this.tiles();
    if (total === 0) return { id: "sin_bancales", casillas: 0, total: 0, texto: `La colonia no ${v("tiene", "tenía")} ni un bancal.` };
    const knows = !this.sim.saber || this.sim.saber.unlocked("huertos");
    const farmers = this.farmers();
    let manos = 0,
      semilla = 0,
      peste = 0,
      vacio = 0,
      bien = 0;
    const seedless: number[] = [];
    const pestes = [0, 0, 0];
    const lack = new Map<number, { n: number; pct: number }>();
    let b0z = 0; // la roca somera que hiela (rocaHelada): el frío de un bancal bajo tierra
    for (const b of this.bancales) {
      const n = b.tiles.length;
      if (b.pest !== Peste.Ninguna && b.pStage === PesteEtapa.Brote) {
        peste += n;
        pestes[b.pest] += n;
      } else if (b.stage === Etapa.Pasado || b.idle >= 2 || (farmers === 0 && !(b.stage === Etapa.Vacio && b.fallow))) manos += n;
      else if (b.stage === Etapa.Vacio && b.fallow) vacio += n;
      else if (b.stage === Etapa.Vacio && (this.seeds[b.crop] <= 0 || !knows)) {
        semilla += n;
        if (!seedless.includes(b.crop)) seedless.push(b.crop);
      } else if (b.stage >= Etapa.Sembrado && b.pct < 100) {
        const e = lack.get(b.lack) ?? { n: 0, pct: 100 };
        if (b.lack === Falta.Frio && b.z > 0) b0z = b.z;
        e.n += n;
        e.pct = Math.min(e.pct, b.pct);
        lack.set(b.lack, e);
      } else bien += n;
    }
    let worstLack: number = Falta.Nada;
    let worst = { n: 0, pct: 100 };
    for (const f of [...ORDEN_EMPATE, Falta.Moho]) {
      const e = lack.get(f);
      if (e && e.n > worst.n) {
        worst = e;
        worstLack = f;
      }
    }
    const best = Math.max(manos, semilla, peste, worst.n, vacio);
    const de = (n: number) => (n === total ? `las ${total} casillas de bancal` : `${n} de ${total} casillas de bancal`);
    const De = (n: number) => de(n).charAt(0).toUpperCase() + de(n).slice(1);
    if (best === 0) return { id: "nada", casillas: bien, total, texto: `${De(total)} ${v("crecen", "crecían")} bien.` };
    if (manos === best) {
      const cap = farmers * CASILLAS_POR_GRANJERO;
      const who = farmers === 0 ? `nadie ${v("tiene", "tenía")} «Cultivar»` : `${farmers} ${farmers === 1 ? "granjero alcanza" : "granjeros alcanzan"} para ${cap}`;
      return { id: "manos", casillas: manos, total, texto: `${v("Faltan", "Faltaron")} manos: ${de(manos)} ${v("esperan", "esperaban")} trabajo o se ${v("pasan", "pasaron")} sin cosechar (${who}).` };
    }
    if (semilla === best) {
      const names = seedless.map((c) => CULTIVOS[c].id).join(" ni de ");
      return {
        id: "semilla",
        casillas: semilla,
        total,
        texto: knows
          ? `No ${v("hay", "había")} semilla de ${names}: ${de(semilla)} ${v("quedan", "quedaron")} sin sembrar.`
          : `Nadie ${v("sabe", "sabía")} sembrar: ${de(semilla)} ${v("están", "quedaron")} vacías.`,
      };
    }
    if (peste === best) {
      const p = pestes[Peste.Moho] >= pestes[Peste.Mosquilla] ? Peste.Moho : Peste.Mosquilla;
      return { id: "peste", casillas: peste, total, texto: `Brotó la peste (${PESTES[p].id}) en ${de(peste)}: ${p === Peste.Moho ? v("no dan", "no daban") : v("se pierde la mitad", "se perdía la mitad")}.` };
    }
    if (worst.n === best) {
      const frase =
        worstLack === Falta.Agua
          ? `${v("les falta", "les faltaba")} agua (sin agua viva a ${FARM_WATER_RADIUS} casillas; ${this.lejosTexto() || "con riego a mano, más"})`
          : worstLack === Falta.Cama
            ? `la cama ${v("está", "estaba")} gastada`
            : worstLack === Falta.Maleza
              ? `la maleza ${v("las tapa", "las tapaba")}`
              : worstLack === Falta.Frio
                ? b0z > 0
                  ? `${v("hiela", "helaba")} la roca de arriba (más hondo, enteros)`
                  : `${v("hace", "hacía")} frío (arriba)`
                : worstLack === Falta.Hondura
                  ? `${v("les falta", "les faltaba")} hondura`
                  : worstLack === Falta.Moho
                    ? "el moho ganó en la cama"
                    : worstLack === Falta.Azada
                      ? `${v("las cuidan", "las cuidaban")} sin azada`
                    : `${v("les sobra", "les sobraba")} sol (arriba)`;
      return { id: FALTAS[worstLack].id, casillas: worst.n, total, texto: `${De(worst.n)} ${v("crecen", "crecían")} al ${worst.pct} %: ${frase}.` };
    }
    return { id: "vacio", casillas: vacio, total, texto: `${De(vacio)} ${v("están", "estaban")} vacías: las dejaste descansar.` };
  }

  // ------------------------------------------------------------------ lo que se espera (cuentas del invierno)

  /** Comida por día que se espera de los bancales en la estación `season` (con su cultivo, condiciones y mano). */
  foodPerDay(season: number, withFallow = false, cared: Cuidado = true): number {
    this.ensure();
    let sum = 0;
    for (const b of this.bancales) {
      // Lo vacío por orden y lo que nadie cuida hace días no cuenta: no va a dar.
      if ((b.fallow && !withFallow) || b.idle >= IDLE_NO_CUENTA) continue;
      sum += this.bancalFood(b, season, cared);
    }
    return sum;
  }

  /**
   * Lo que daría por día una casilla de bollo en `i` en la estación (la tarjeta del suelo libre: "si haces un bancal
   * aquí"), con el cuidado que la colonia da sola, y lo que da una entera (con agua, bajo tierra).
   */
  expectTile(i: number, season: number): { perDay: number; full: number; water: boolean } {
    const c = CULTIVOS[BOLLO];
    const full = (c.rinde - 1 / SEMILLA_CASILLAS) / c.ciclo;
    // Autonomía, tramo 3: el mismo evaluador que la colonia que planta sola y la estrategia de las pruebas
    // (systems/sitio-huerto.ts); además de antes, dice que la roca somera hiela (❄ 3).
    const water = aguaCerca(this.sim, i);
    const pct = pctHuerto(this.sim, i, season, water);
    return { perDay: (full * pct) / 100, full, water };
  }


  /**
   * Comida por día que se espera de un bancal en la estación (rinde menos la semilla, por su % y su ciclo), con el
   * cuidado que la colonia le da sola (escarda y riego a mano): la maleza de hoy y la falta de riego no cuentan.
   */
  bancalFood(b: Bancal, season: number, cared: Cuidado = true): number {
    const bonus = surcos(this.sim, this.sim.saber?.unlocked("huerto_rinde") ? 125 : 100) / 100;
    const c = CULTIVOS[b.crop];
    const [pct] = this.conditions(b, season, b.crop, cared);
    const n = b.tiles.length;
    const perCycle = c.rinde * n * (b.mult / 100) * bonus - Math.ceil(n / SEMILLA_CASILLAS);
    return (Math.max(0, perCycle) * pct) / 100 / c.ciclo;
  }

  // ------------------------------------------------------------------ vistas y órdenes

  /** Índice del bancal de la casilla `i` (o -1). */
  bancalAt(i: number): number {
    this.ensure();
    const k = this.byTile.get(i);
    return k === undefined || k < 0 ? -1 : k;
  }

  /**
   * Fase 6a, tramo 2: ¿la casilla es de un bancal de luz fría que ya alumbra (crece o maduro)? Para la luz de los
   * cuartos. No rehace los bancales (lo hace `settleHooks` al final de cada tick): leer no cambia nada.
   */
  luzFriaEn(i: number): boolean {
    const k = this.byTile.get(i);
    if (k === undefined || k < 0) return false;
    const b = this.bancales[k];
    return !!b && b.crop === LUZ && b.stage >= Etapa.Crece && b.stage <= Etapa.Pasado;
  }

  /**
   * Menú 🔨, Demoler: ¿el bancal de la casilla tiene algo sembrado que todavía no se cosechó? Solo lee (no rehace los
   * bancales: eso lo hace `settleHooks`).
   */
  cosechaEn(i: number): boolean {
    const k = this.byTile.get(i);
    if (k === undefined || k < 0) return false;
    const b = this.bancales[k];
    return !!b && b.stage >= Etapa.Sembrado && b.stage <= Etapa.Pasado && b.reaped < b.sown;
  }

  /** La tarjeta del bancal de la casilla `i` (o null). Tres líneas de ≤ 52 letras (ficha fina §5). */
  view(i: number): BancalView | null {
    const k = this.bancalAt(i);
    if (k < 0) return null;
    const b = this.bancales[k];
    const sim = this.sim;
    const c = CULTIVOS[b.crop];
    const season = dateOf(sim.tick).season;
    // REV6C-05: el renglón, los días y el "¿Por qué?" salen del mismo cálculo, hecho ahora (b.pct es la medida del
    // día, la que hizo crecer; si se escardó o regó después, el renglón decía otra cosa que el "¿Por qué?"). Leer no
    // cambia nada: conditions() no toca el bancal.
    const [pct, lack, lack2] = this.conditions(b, season);
    // Días que faltan al ritmo de hoy (nunca se promete un día que no llegará).
    const left = c.ciclo * 100 - b.growth;
    const faltan = pct > 0 ? Math.max(1, Math.ceil(left / pct)) : null;
    const line1 = b.fallow && b.stage === Etapa.Vacio ? `${c.name} · vacío (lo dejaste descansar)` : TEXTOS.linea1(c.name, b.stage, faltan, this.seeds[b.crop] <= 0);
    const line2 = lineaCrece(pct, lack2 ? [lack, lack2] : lack ? [lack] : [], c.orilla);
    let line3: string;
    if (b.pest === Peste.Moho) line3 = b.pStage === PesteEtapa.Senal ? TEXTOS.mohoSenal(b.pDays) : TEXTOS.mohoBrote;
    else if (b.pest === Peste.Mosquilla) line3 = b.pStage === PesteEtapa.Senal ? TEXTOS.mosqSenal(b.pDays) : TEXTOS.mosqBrote;
    else if (b.stage === Etapa.Vacio && this.seeds[b.crop] <= 0) line3 = TEXTOS.sinSemilla(c.id);
    else if (b.stage === Etapa.Vacio && !b.fallow && this.despensaLlena()) line3 = TEXTOS.despensaLlena(DESPENSA_LLENA_DIAS);
    else if (b.stage === Etapa.Vacio && !b.fallow && this.despensaLlenara()) line3 = TEXTOS.despensaLlenara(DESPENSA_LLENA_DIAS);
    else if (b.carer < 0) line3 = TEXTOS.nadie;
    else if (b.idle >= 2) line3 = TEXTOS.nadieLlega(b.idle);
    else line3 = TEXTOS.cuida(firstName(sim.names[b.carer]), this.levelOf(b.carer), CAMA_COSECHAS - b.bed);
    // CIE6-01: el limo de la crecida se dice en la tarjeta (rinde más al cosechar, no da comida solo).
    const limo = this.limoTiles(b);
    if (limo > 0 && `${line3} · ${TEXTOS.limoCorto}`.length <= 52) line3 = `${line3} · ${TEXTOS.limoCorto}`;
    // ¿Por qué?
    const why: string[] = [];
    const fs = this.factors(b, b.crop, season);
    const word = (v: number) => (v >= 100 ? "bien" : v >= 75 ? "justa" : v > 0 ? "mal" : "nada");
    const icon: Record<number, string> = { [Falta.Agua]: "💧 Agua", [Falta.Sol]: "☀ Luz", [Falta.Hondura]: "☀ Hondura", [Falta.Frio]: "❄ Frío y calor", [Falta.Cama]: "🟫 Cama", [Falta.Maleza]: "🌿 Cuidado", [Falta.Azada]: "🛠 Azada" };
    if (pct < 100) why.push(`Crece al ${pct} % porque lo peor que tiene es ${lack === Falta.Agua ? "el agua" : lack === Falta.Cama ? "la cama" : lack === Falta.Maleza ? "la maleza" : lack === Falta.Frio ? "el frío" : lack === Falta.Moho ? "el moho" : lack === Falta.Azada ? "que lo cuidan sin azada" : "la luz"}.`);
    for (const x of fs) {
      let extra = "";
      if (x.f === Falta.Cama) extra = b.bed > 0 ? ` Ya dio ${b.bed} ${b.bed === 1 ? "cosecha" : "cosechas"}.` : " Es nueva.";
      // REV6C-05: "Escardado hoy" solo si alguien lo escardó (un bancal que nadie cuidó todavía no tiene maleza).
      if (x.f === Falta.Maleza) extra = b.weed === 0 ? (b.carer >= 0 ? " Escardado hoy." : " Todavía sin maleza.") : ` ${b.weed} ${b.weed === 1 ? "día" : "días"} sin escardar.`;
      if (x.f === Falta.Agua && x.v < 100) {
        extra = " Sin agua viva a 3 casillas: aquí la roca da lo suyo.";
        // DREV-05: lo que la Acequia de piedra (saber) le devuelve a lo seco se dice, con sus números.
        const base = climateOf(sim).dryFarmPct;
        const solo = this.secoPct().solo;
        if (solo > base) extra += ` ${TEXTOS.riegoSaber(base, solo)}`;
      }
      if (x.f === Falta.Agua && x.v >= 100) {
        // CIE6-14: de dónde le llega (la cuenca, o por la acequia o el pozo que la colonia hizo).
        const aq = aguaOf(sim);
        extra = ` ${TEXTOS.humedad}`;
        for (const t of aq ? b.tiles : []) {
          const fu = aq!.fuenteAgua(t);
          if (fu) {
            extra = ` ${TEXTOS.fuente(fu.via, fu.nombre)}`;
            break;
          }
        }
      }
      if ((x.f === Falta.Sol || x.f === Falta.Frio) && b.z > 0 && x.v >= 100) extra = " (bajo la roca)";
      if (x.f === Falta.Frio && b.z > 0 && x.v < 100) extra = ` ${TEXTOS.rocaHiela}`;
      why.push(`${icon[x.f]}: ${word(x.v)}.${extra}`);
    }
    if (b.pest !== Peste.Ninguna) {
      const w = this.whyText(b);
      // REV6C-05: la peste que ya está dice por qué llegó (la misma causa que la carta).
      if (w) why.push(TEXTOS.pesteCausa(PESTES[b.pest].id, `${w[0].toLowerCase()}${w.slice(1)}`));
      if (b.carer >= 0) why.push(TEXTOS.ojo(firstName(sim.names[b.carer]), this.levelOf(b.carer), eyeOf(this.levelOf(b.carer))));
    } else {
      const r = Math.max(b.rMoho, b.rMosq);
      if (r >= 30) why.push(`Riesgo de ${b.rMoho >= b.rMosq ? "moho" : "mosquilla"}: ${r >= RIESGO_UMBRAL ? "alto" : "medio"}.${this.whyText(b) ? ` ${this.whyText(b)}` : ""}`);
    }
    if (limo > 0) why.push(TEXTOS.limo(limo, b.tiles.length));
    // VIS6-07: el surco (o la luz fría) se dice en el bancal, con lo que da: un cuarto más al cosechar, escarda en la mitad.
    if (sim.saber?.unlocked("huerto_rinde")) why.push(TEXTOS.rinde(sim.saber.has("surco") ? "del surco" : "de la luz fría"));
    if (tieneForma(sim, "surcos")) why.push(`Rinde un ${EFECTO_FORMA.cosechaPct - 100} % más: cada familia cuida su parcela (los surcos con dueño).`);
    why.push(TEXTOS.pie);
    // Cultivo ▾: cada cultivo con cuánto crecería aquí.
    const crops: { id: number; text: string }[] = [];
    for (let j = 0; j < NC; j++) {
      if (!this.cropAvailable(j)) continue;
      const [p, f] = this.conditions(b, season, j);
      const cj = CULTIVOS[j];
      const guarda = j === BARBA ? "guarda" : "no guarda";
      const txt = p <= 0 ? `${cj.name} · no crece${f === Falta.Agua && cj.orilla ? ": sin agua al lado" : ""}` : `${cj.name} · ${p} %${p < 100 ? ` (${FALTAS[f].id})` : ""} · ${cj.ciclo} días · ${guarda}`;
      crops.push({ id: j, text: j === b.crop ? `${txt} ${b.fixed ? "(lo fijaste tú)" : "(lo eligieron ellos)"}` : txt });
    }
    return {
      line1,
      line2,
      line3,
      pct,
      icon: b.pest ? PESTES[b.pest].id : pct < 75 ? FALTAS[lack].id : "",
      why,
      crops,
      cropId: b.crop,
      fixed: b.fixed === 1,
      fallow: b.fallow === 1,
    };
  }

  /** ¿Se puede sembrar este cultivo? La luz fría pide saber el Hongo de la luz fría. */
  cropAvailable(crop: number): boolean {
    if (crop === LUZ) return !!this.sim.saber?.has("hongo_luz");
    return crop >= 0 && crop < NC;
  }

  /** Orden del jugador: el cultivo de un bancal (se aplica al vaciarse; si está vacío, ya), o dejarlo vacío. */
  command(i: number, crop: number, fallow?: boolean): void {
    const k = this.bancalAt(i);
    if (k < 0) return;
    const b = this.bancales[k];
    if (fallow !== undefined) b.fallow = fallow ? 1 : 0;
    if (crop >= 0 && this.cropAvailable(crop) && crop !== b.crop) {
      b.same = 0; // rotar corta el ciclo de las pestes
      if (b.stage === Etapa.Vacio) b.crop = crop;
      else {
        // Lo sembrado se arranca (vuelve a la cama como materia); el cultivo nuevo entra en la próxima siembra.
        this.materia += b.sown - b.reaped;
        this.clearCrop(b);
        b.crop = crop;
      }
      b.fixed = 1;
      if (crop === LUZ) vistaOf(this.sim)?.usar("hongo_luz", -1, b.tiles[0]);
    }
    this.measure(b, dateOf(this.sim.tick).season);
    this.version++;
    this.plan(k);
    this.recount();
  }

  /** Lo que la pantalla dibuja del nivel z: por casilla de huerto, x, y, aspecto, % y falta (PLOT_STRIDE). */
  plots(z: number): Int32Array {
    this.ensure();
    const m = this.sim.map;
    const plane = m.w * m.h;
    let n = 0;
    for (const b of this.bancales) if (b.z === z) n += b.tiles.length;
    const out = new Int32Array(n * PLOT_STRIDE);
    let o = 0;
    for (const b of this.bancales) {
      if (b.z !== z) continue;
      const weed = b.weed >= MALEZA_MAL ? 2 : b.weed >= MALEZA_JUSTA ? 1 : 0;
      // Cama: 0 fresca, 1 gastada, 2 sin cama (tirada por el moho y sin materia, o nunca hecha: no se distingue hoy).
      const bed = b.bed >= 2 * CAMA_COSECHAS ? 2 : b.bed >= CAMA_COSECHAS ? 1 : 0;
      const base = (b.stage << LOOK_STAGE) | (b.crop << LOOK_CROP) | (b.pest << LOOK_PEST) | (b.pStage << LOOK_PSTAGE) | (bed << LOOK_BED) | (weed << LOOK_WEED);
      // La casilla del centro del bancal lleva el ícono (la más cercana al centro de la caja).
      const cx = (b.x0 + b.x1) / 2;
      const cy = (b.y0 + b.y1) / 2;
      let center = 0;
      let cd = Infinity;
      for (let j = 0; j < b.tiles.length; j++) {
        const t = b.tiles[j];
        const d = Math.abs((t % m.w) - cx) + Math.abs(Math.floor((t % plane) / m.w) - cy);
        if (d < cd) {
          cd = d;
          center = j;
        }
      }
      for (let j = 0; j < b.tiles.length; j++) {
        const t = b.tiles[j];
        const sown = b.stage !== Etapa.Vacio && j < b.sown && j >= b.reaped ? 1 : 0;
        out[o++] = t % m.w;
        out[o++] = Math.floor((t % plane) / m.w);
        out[o++] = base | (sown << LOOK_SOWN) | ((j === center ? 1 : 0) << LOOK_CENTER);
        out[o++] = b.pct;
        out[o++] = b.lack;
      }
    }
    return out;
  }

  /** Semilla guardada (total y por cultivo), materia y semillero con su llenado (0 vacío, 1 la mitad, 2 lleno). */
  seedView(): { total: number; byCrop: { id: string; name: string; n: number }[]; materia: number; semillero: number; fill: number } {
    const byCrop: { id: string; name: string; n: number }[] = [];
    for (let c = 0; c < NC; c++) if (this.seeds[c] > 0) byCrop.push({ id: CULTIVOS[c].id, name: CULTIVOS[c].name, n: this.seeds[c] });
    const total = this.seeds.reduce((s, v) => s + v, 0);
    let target = 0;
    for (let c = 0; c < NC; c++) target += this.seeds[c] > 0 || this.bancales.some((b) => b.crop === c) ? this.seedTarget(c) : 0;
    const fill = total <= 0 ? 0 : total * 2 >= target * 2 ? 2 : 1;
    return { total, byCrop, materia: this.materia, semillero: this.semillero, fill };
  }

  // ------------------------------------------------------------------ guardado

  serialize(): ArrayBuffer {
    this.ensure();
    const b = this.bancales.map((x) => [x.tiles, ...FIELDS.map((f) => x[f])]);
    const o: SavedHuertos = {
      v: HUERTOS_FORMAT,
      b,
      seeds: this.seeds,
      materia: this.materia,
      resto: this.resto,
      seedCard: this.seedCard,
      seedAsked: this.seedAsked ? 1 : 0,
      seen: this.seen,
      warnDay: this.warnDay,
      handsDay: this.handsDay,
      semillero: this.semillero,
      hitos: this.hitos,
      harvests: this.harvests,
      harvested: this.harvested,
      seedsUsed: this.seedsUsed,
      spoiling: this.spoilingToday,
    };
    return new TextEncoder().encode(JSON.stringify(o)).buffer as ArrayBuffer;
  }

  restore(o: SavedHuertos): void {
    const m = this.sim.map;
    const plane = m.w * m.h;
    const num = (v: unknown, d = 0) => (typeof v === "number" && Number.isFinite(v) ? Math.trunc(v) : d);
    const okTile = (t: unknown) => typeof t === "number" && Number.isInteger(t) && t >= 0 && t < m.size;
    this.bancales = [];
    this.byTile = new Map();
    for (const r of o.b) {
      if (!Array.isArray(r) || !Array.isArray(r[0])) continue;
      const tiles = (r[0] as unknown[]).filter(okTile) as number[];
      if (!tiles.length || tiles.some((t) => this.byTile.has(t))) continue;
      let x0 = m.w,
        y0 = m.h,
        x1 = 0,
        y1 = 0;
      for (const t of tiles) {
        const x = t % m.w;
        const y = Math.floor((t % plane) / m.w);
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
      const b = fresh(tiles, Math.floor(tiles[0] / plane), x0, y0, x1, y1);
      FIELDS.forEach((f, j) => {
        (b as unknown as Record<string, number>)[f] = num(r[j + 1], b[f]);
      });
      b.crop = Math.max(0, Math.min(NC - 1, b.crop));
      b.stage = Math.max(0, Math.min(Etapa.Pasado, b.stage));
      b.sown = Math.max(0, Math.min(tiles.length, b.sown));
      b.reaped = Math.max(0, Math.min(b.sown, b.reaped));
      b.pest = Math.max(0, Math.min(2, b.pest));
      b.pStage = Math.max(0, Math.min(2, b.pStage));
      b.mult = b.mult || 100;
      const k = this.bancales.length;
      for (const t of tiles) this.byTile.set(t, k);
      this.bancales.push(b);
    }
    for (let c = 0; c < NC; c++) this.seeds[c] = Math.max(0, num(o.seeds?.[c]));
    this.materia = Math.max(0, num(o.materia));
    this.resto = Math.max(0, num(o.resto));
    this.seedCard = num(o.seedCard, -1);
    this.seedAsked = !!o.seedAsked;
    for (let p = 0; p < 3; p++) {
      this.seen[p] = num(o.seen?.[p]);
      this.warnDay[p] = num(o.warnDay?.[p], -99);
    }
    this.handsDay = num(o.handsDay, -99);
    this.semillero = okTile(o.semillero) ? (o.semillero as number) : -1;
    this.hitos = num(o.hitos);
    this.harvests = num(o.harvests);
    this.harvested = num(o.harvested);
    this.seedsUsed = num(o.seedsUsed);
    this.spoilingToday = num(o.spoiling);
    // El mapa ya está cargado: se rehace con sus casillas (igual que haría la partida sin guardar en su próxima pasada).
    this.seenSeq = -1;
    this.ensure();
  }

  /**
   * Partida vieja sin bloque (huertos de antes de la fase 6f): sus huertos pasan a bancales que ya crecen (a mitad
   * del ciclo), con la cama nueva y semilla para volver a sembrarlos; así nadie pasa hambre el día que carga.
   */
  migrate(): void {
    this.ensure();
    if (!this.bancales.length) return;
    for (const b of this.bancales) {
      b.stage = Etapa.Crece;
      b.sown = b.tiles.length;
      b.growth = Math.floor((CULTIVOS[b.crop].ciclo * 100) / 2);
    }
    for (let c = 0; c < NC; c++) this.seeds[c] = Math.max(this.seeds[c], this.seedTarget(c));
    this.hitos |= H_BANCAL;
    this.sim.say(TEXTOS.migracion);
  }
}

/** Lo que más le falta a la comida de los bancales (`Huertos.porQueFalta`). `id`: "sin_bancales", "manos",
 * "semilla", "peste", "vacio", "nada" o el id de la condición que manda (FALTAS: "agua", "cama", "maleza"…). */
export interface FaltaComida {
  id: string;
  /** Casillas de bancal a las que les pasa, de `total`. */
  casillas: number;
  total: number;
  texto: string;
}

/** "Orla Piedrafría" → "Orla". */
function firstName(n: string | undefined): string {
  return (n ?? "Alguien").split(" ")[0];
}

interface SavedHuertos {
  v: number;
  b: unknown[][];
  seeds?: number[];
  materia?: number;
  resto?: number;
  seedCard?: number;
  seedAsked?: number;
  seen?: number[];
  warnDay?: number[];
  handsDay?: number;
  semillero?: number;
  hitos?: number;
  harvests?: number;
  harvested?: number;
  seedsUsed?: number;
  spoiling?: number;
}

/** Valida un bloque "huertos" (lanza si está dañado). */
export function parseHuertosBlob(buf: ArrayBuffer): SavedHuertos {
  const o = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as Partial<SavedHuertos>;
  if (!o || typeof o !== "object" || o.v !== HUERTOS_FORMAT || !Array.isArray(o.b)) throw new Error("bloque de huertos inválido");
  return o as SavedHuertos;
}

const modules = new WeakMap<Sim, Huertos>();

/** El módulo de huertos de una Sim (o undefined). */
export function huertosOf(sim: Sim): Huertos | undefined {
  return modules.get(sim);
}

/** Instala los huertos vivos: trabajos, sistema de tajadas, órdenes y guardado. */
export function installHuertos(sim: Sim, st: SystemsState): Huertos {
  const h = new Huertos(sim, st);
  modules.set(sim, h);
  const blob = sim.restoreBlobs?.[HUERTOS_BLOB];
  if (blob) {
    h.restore(parseHuertosBlob(blob));
    delete sim.restoreBlobs![HUERTOS_BLOB];
  } else if (sim.tick > 0) h.migrate();
  const labels: Record<number, [string, string]> = {
    [JOB_SEMBRAR]: ["Sembrando el bancal", "Va a sembrar"],
    [JOB_COSECHAR]: ["Cosechando", "Va a cosechar"],
    [JOB_ESCARDAR]: ["Escardando la maleza", "Va a escardar"],
    [JOB_CAMA]: ["Rehaciendo la cama del bancal", "Va a rehacer una cama"],
    [JOB_REGAR]: ["Regando a mano", "Va a buscar agua para el bancal"],
  };
  for (const kind of [JOB_SEMBRAR, JOB_COSECHAR, JOB_ESCARDAR, JOB_CAMA, JOB_REGAR]) {
    st.jobs.custom[kind] = {
      ticks: 100,
      time: (t) => h.workTime(kind, t),
      complete: (_id, t, a) => h.complete(kind, t, a),
      label: (w) => labels[kind][w ? 0 : 1],
    };
  }
  sim.onCommand("choose", (_s, c: Command) => {
    if (c.type === "choose") h.answer(c.card, c.option);
  });
  sim.onCommand("bancal", (_s, c: Command) => {
    if (c.type === "bancal" && Number.isInteger(c.pos)) h.command(c.pos, Number.isInteger(c.crop) ? c.crop : -1, c.fallow);
  });
  // CIE6-05: el agua cuenta con los bancales sembrados cuánto riega cada cuenca (antes, un recuento aparte en farms.ts).
  const aq = aguaOf(sim);
  if (aq)
    aq.farmTiles = (out) => {
      h.ensure();
      for (const b of h.bancales) if (b.stage !== Etapa.Vacio) for (let j = b.reaped; j < b.sown && j < b.tiles.length; j++) out(b.tiles[j]);
    };
  sim.addSystem({ name: "huertos", period: HUERTOS_PERIOD, offset: 13, run: () => h.run() });
  sim.saveHooks.set(HUERTOS_BLOB, () => h.serialize());
  // Los bancales se rearman al final de cada tick (si cambió una casilla de huerto), no cuando alguien los mira.
  sim.settleHooks.push(() => h.ensure());
  return h;
}

/** Paso de era con sentido (2026-12-24): con "Los surcos con dueño", la cosecha rinde EFECTO_FORMA.cosechaPct %. */
function surcos(sim: Sim, pct: number): number {
  return tieneForma(sim, "surcos") ? Math.floor((pct * EFECTO_FORMA.cosechaPct) / 100) : pct;
}

/**
 * Fase 11, tramo 11g (src/core/sellado): los tanques de cultivo como bancales cerrados. Su comida del día (con la ley
 * del mínimo de su tarjeta) suma a lo que se espera de los huertos, envolviendo `foodPerDay` en la instancia. Sin
 * tanques no se llama.
 */
export function ponerTanques(h: Huertos, comidaDia: () => number): void {
  const antes = h.foodPerDay.bind(h);
  h.foodPerDay = (season: number, withFallow = false, cared: Cuidado = true) => antes(season, withFallow, cared) + comidaDia();
}

/** Fase 11, tramo 11c (src/core/rayo): la lámpara de cultivo encendida junto al bancal (% de la cosecha; sin rayo, 100). */
const luzCultivoHook = new WeakMap<Sim, (i: number) => number>();
export function ponerLuzCultivo(sim: Sim, f: (i: number) => number): void {
  luzCultivoHook.set(sim, f);
}
function luzCultivo(sim: Sim, i: number, pct: number): number {
  const f = luzCultivoHook.get(sim);
  return f && i !== undefined ? Math.floor((pct * f(i)) / 100) : pct;
}
