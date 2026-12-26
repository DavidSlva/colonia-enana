/**
 * Estado propio de los sistemas: tablero de trabajos y datos por colono
 * (caminos, esperas). Todo en arreglos tipados reutilizables.
 */
import { GameMap, TILE_INFO, Mark } from "../map";
import { Agents } from "../agents";
import { STAIR_BUILD_TICKS, STAIR_EXTRA_TICKS, JOB_BACKOFF_TICKS, DEFAULT_PRIORITY, FORAGE_TICKS } from "./tuning";
import { NUM_SKILLS, skillOfMark, JOB_BURY, JOB_FORAGE, isMarkJob, type CustomJob } from "./worktypes";
import { BURY_WORK_TICKS } from "./burial";
import { ENFERMERIA_NULA, type EnfermeriaHook } from "../enfermeria/api";

const growI32 = (a: Int32Array, n: number, fill = 0): Int32Array<ArrayBuffer> => {
  const b = new Int32Array(n);
  b.set(a);
  if (fill) b.fill(fill, a.length);
  return b;
};
const growU8 = (a: Uint8Array, n: number): Uint8Array<ArrayBuffer> => {
  const b = new Uint8Array(n);
  b.set(a);
  return b;
};

/**
 * Tablero de trabajos. Un trabajo existe por cada casilla marcada (Mark.Dig o Mark.Stair) y por cada
 * cadáver por enterrar (JOB_BURY, sin marca: lo crea el sistema de entierros) y por cada casilla de
 * hongos silvestres que se recolecta (JOB_FORAGE, sin marca: lo crea el sistema de recolección).
 * Pool de ids con lista libre; `jobAt` mapea casilla → id (o -1).
 */
export class JobBoard {
  capacity = 256;
  /** Ids usados como máximo + 1 (para recorrer el pool). */
  high = 0;
  /** Trabajos vivos. */
  count = 0;
  /** Cambia cada vez que se crea o termina un trabajo (los colonos en espera vuelven a buscar antes). */
  gen = 0;
  /** Trabajos vivos sin reclamar (incluye los que esperan por back-off). */
  open = 0;
  target = new Int32Array(this.capacity).fill(-1); // casilla, -1 = ranura libre
  kind = new Uint8Array(this.capacity); // Mark.Dig | Mark.Stair | JOB_BURY | JOB_FORAGE
  /** Oficio (índice en SKILLS) del trabajo. */
  skill = new Uint8Array(this.capacity);
  /** Trabajos sin reclamar por oficio (para no buscar oficios sin trabajos). */
  readonly openBySkill = new Int32Array(NUM_SKILLS);
  claim = new Int32Array(this.capacity).fill(-1); // colono, -1 = libre
  retryAt = new Int32Array(this.capacity); // tick desde el que se vuelve a ofrecer
  fails = new Uint8Array(this.capacity);
  private freeIds = new Int32Array(this.capacity);
  private freeTop = 0;
  readonly jobAt: Int32Array;
  /** Tipos de trabajo definidos por módulos (stoneage.ts: cazar, cocinar, tallar), indexados por `kind`. */
  readonly custom: (CustomJob | undefined)[] = [];

  constructor(readonly map: GameMap) {
    this.jobAt = new Int32Array(map.size).fill(-1);
  }

  create(i: number, mark: number): number {
    let id: number;
    if (this.freeTop > 0) id = this.freeIds[--this.freeTop];
    else {
      if (this.high === this.capacity) this.grow();
      id = this.high++;
    }
    this.target[id] = i;
    this.kind[id] = mark;
    const sk = skillOfMark(mark);
    this.skill[id] = sk;
    this.openBySkill[sk]++;
    this.claim[id] = -1;
    this.retryAt[id] = 0;
    this.fails[id] = 0;
    this.jobAt[i] = id;
    this.gen++;
    this.count++;
    this.open++;
    return id;
  }

  /** Borra el trabajo (no toca al colono que lo tenía: eso lo hace quien llama). */
  remove(id: number): void {
    const i = this.target[id];
    if (i < 0) return;
    if (this.claim[id] < 0) {
      this.open--;
      this.openBySkill[this.skill[id]]--;
    }
    this.jobAt[i] = -1;
    this.target[id] = -1;
    this.claim[id] = -1;
    this.count--;
    this.freeIds[this.freeTop++] = id;
  }

  /**
   * Mueve el trabajo a otra casilla (la presa de una caza se desplaza). No cambia el reclamo. Devuelve false
   * si la casilla nueva ya tiene otro trabajo (el trabajo se queda donde estaba).
   */
  move(id: number, i: number): boolean {
    const old = this.target[id];
    if (old < 0 || old === i) return old === i;
    if (this.jobAt[i] >= 0) return false;
    this.jobAt[old] = -1;
    this.jobAt[i] = id;
    this.target[id] = i;
    return true;
  }

  setClaim(id: number, agent: number): void {
    if (this.claim[id] < 0) {
      this.open--;
      this.openBySkill[this.skill[id]]--;
    }
    this.claim[id] = agent;
  }

  unclaim(id: number): void {
    if (this.target[id] < 0 || this.claim[id] < 0) return;
    this.claim[id] = -1;
    this.open++;
    this.openBySkill[this.skill[id]]++;
  }

  /** Aplaza el trabajo (inalcanzable). Espera exponencial. */
  backoff(id: number, tick: number): void {
    const f = Math.min(this.fails[id], 4);
    this.retryAt[id] = tick + JOB_BACKOFF_TICKS * (1 << f);
    if (this.fails[id] < 255) this.fails[id]++;
  }

  /** ¿Está libre (sin reclamar y con su marca)? Las búsquedas acotadas no miran el back-off. */
  free(id: number): boolean {
    return this.claim[id] < 0 && (!isMarkJob(this.kind[id]) || this.map.marks[this.target[id]] === this.kind[id]);
  }

  /** ¿Está libre y fuera de back-off? (para los sondeos caros). */
  available(id: number, tick: number): boolean {
    return this.retryAt[id] <= tick && this.free(id);
  }

  /** Ticks de trabajo necesarios. */
  workTime(id: number): number {
    if (this.kind[id] === JOB_BURY) return BURY_WORK_TICKS;
    if (this.kind[id] === JOB_FORAGE) return FORAGE_TICKS;
    const c = this.custom[this.kind[id]];
    if (c) return c.time ? c.time(this.target[id]) : c.ticks;
    const t = this.target[id];
    const info = TILE_INFO[this.map.tiles[t]];
    // Dureza del material (fase 4): el granito tarda más que la arenisca.
    const dig = this.map.digTimeAt(t);
    if (this.kind[id] === Mark.Stair) return info.solid ? dig + STAIR_EXTRA_TICKS : STAIR_BUILD_TICKS;
    return dig;
  }

  private grow(): void {
    const n = this.capacity * 2;
    this.target = growI32(this.target, n, -1);
    this.kind = growU8(this.kind, n);
    this.skill = growU8(this.skill, n);
    this.claim = growI32(this.claim, n, -1);
    this.retryAt = growI32(this.retryAt, n);
    this.fails = growU8(this.fails, n);
    this.freeIds = growI32(this.freeIds, n);
    this.capacity = n;
  }
}

/** Datos por colono propios de los sistemas, alineados con `Agents` (misma capacidad). */
class AgentExtra {
  capacity = 0;
  /** Camino actual: buffer propio por colono, reutilizado (crece por potencias de 2). */
  paths: Int32Array[] = [];
  pathLen = new Int32Array(0);
  pathIdx = new Int32Array(0);
  /** Casilla final del camino (para replanificar si se bloquea). */
  pathGoal = new Int32Array(0);
  /** Tick hasta el que está ocupado (comer). */
  busyUntil = new Int32Array(0);
  /** Próximo tick en que puede buscar trabajo (back-off) y número de fallos seguidos. */
  nextSearch = new Int32Array(0);
  searchFails = new Uint8Array(0);
  /** Tick y generación del tablero del último fallo de búsqueda. */
  failTick = new Int32Array(0);
  failGen = new Int32Array(0);
  /**
   * Prioridades de trabajo: matriz colonos × SKILLS (fila de NUM_SKILLS bytes por colono).
   * 0 = desactivado, 1 = máxima … 4 = mínima.
   */
  prio = new Uint8Array(0);
  /** nameId para el que se inicializó la fila de prioridades (-1 = sin inicializar; detecta ranuras reutilizadas). */
  prioName = new Int32Array(0);
  /** 1 = reclutado (no toma trabajos, no deambula, obedece "move"). */
  drafted = new Uint8Array(0);
  /** Velocidad de trabajo en % (caché de people.workSpeed; 100 sin módulo de personas). */
  speed = new Uint16Array(0);

  ensure(agents: Agents): void {
    const n = agents.capacity;
    if (n <= this.capacity) return;
    this.pathLen = growI32(this.pathLen, n);
    this.pathIdx = growI32(this.pathIdx, n);
    this.pathGoal = growI32(this.pathGoal, n, -1);
    this.busyUntil = growI32(this.busyUntil, n);
    this.nextSearch = growI32(this.nextSearch, n);
    this.searchFails = growU8(this.searchFails, n);
    this.failTick = growI32(this.failTick, n);
    this.failGen = growI32(this.failGen, n);
    const prio = new Uint8Array(n * NUM_SKILLS).fill(DEFAULT_PRIORITY);
    prio.set(this.prio);
    this.prio = prio;
    this.prioName = growI32(this.prioName, n, -1);
    this.drafted = growU8(this.drafted, n);
    const speed = new Uint16Array(n).fill(100);
    speed.set(this.speed);
    this.speed = speed;
    for (let a = this.capacity; a < n; a++) this.paths.push(new Int32Array(16));
    this.capacity = n;
  }

  hasPath(a: number): boolean {
    return this.pathIdx[a] < this.pathLen[a];
  }

  setPath(a: number, p: ArrayLike<number>, goal: number): void {
    let buf = this.paths[a];
    if (buf.length < p.length) {
      let n = buf.length;
      while (n < p.length) n *= 2;
      buf = this.paths[a] = new Int32Array(n);
    }
    for (let k = 0; k < p.length; k++) buf[k] = p[k];
    this.pathLen[a] = p.length;
    this.pathIdx[a] = 0;
    this.pathGoal[a] = goal;
  }

  clearPath(a: number): void {
    this.pathLen[a] = 0;
    this.pathIdx[a] = 0;
    this.pathGoal[a] = -1;
  }
}

/** Estado de sistemas de una Sim. */
export class SystemsState {
  readonly jobs: JobBoard;
  readonly extra = new AgentExtra();
  /**
   * Casillas de bancal (huertos.ts, CIE6-05: un solo recuento, al rearmar los bancales y en cada tajada de su pasada):
   * todas, las de la superficie (z = 0) y las secas (su condición que falta es el agua), y de estas, las de arriba.
   */
  farms = 0;
  farmsSurface = 0;
  farmsDry = 0;
  farmsSurfaceDry = 0;
  markSlice = 0;
  assignCursor = 0;
  /** Versión de los niveles de detalle (Agents.tierVersion) y arreglo de niveles vistos por syncAgents (-1 = rehacer). */
  syncedTierVersion = -1;
  syncedTier: Uint8Array | null = null;
  /** Recolección (forage.ts): trabajos de recolección vivos, si es urgente y último aviso en el registro. */
  forageJobs = 0;
  forageUrgent = false;
  forageSaidTick = -1_000_000;
  /**
   * Ganchos de la Era de la Piedra Viva (stoneage.ts). Null sin ese módulo.
   *  - speedHook: ajusta la velocidad de trabajo (herramientas de piedra) al refrescarla.
   *  - eatHook: el colono `a` acaba de comer una ración; true si era comida cocinada.
   *  - digHook: se excavó la casilla `i`, sólida de tipo `tile` y de material `mat` (el de antes de excavar: tierra
   *    y hongos dan combustible; el material de la tierra o la mena puede dar más: árbol, turba, hulla).
   */
  speedHook: ((a: number, skill: number, v: number) => number) | null = null;
  eatHook: ((a: number) => boolean) | null = null;
  digHook: ((tile: number, a: number, i: number, mat: number) => void) | null = null;
  /** Fase 6b (agua.ts): el colono `a` trajo comida con agua (raíces, tunas, sangre): `n` sorbos para la sed. */
  juiceHook: ((a: number, n: number) => void) | null = null;
  /**
   * Fase 6a (obras.ts): dormir en su lugar. sleepHook: el colono `a` tiene sueño; true si se fue caminando a su lugar
   * (todavía no duerme). wakeHook: despertó; devuelve el pensamiento ("durmio_bien" o "durmio_en_el_suelo").
   * restHook: fatiga extra que recupera por pasada (más en su lugar).
   */
  sleepHook: ((a: number) => boolean) | null = null;
  wakeHook: ((a: number) => string) | null = null;
  restHook: ((a: number) => number) | null = null;
  /** Fase 6g, tramo 2 (src/core/elaboracion): ración de más al recolectar (el cesto grande de mimbre, E4). */
  forageExtra: ((a: number) => number) | null = null;
  /** Fase 6g, tramo 2: % de más que rinde la cuadrilla N1 por la dotación de herramientas de la repisa (0..10). */
  n1Extra: (() => number) | null = null;
  /** Menú 🔨 (construir.ts): ¿la marca de Demoler, Pulir o Muro sigue teniendo sentido en la casilla? (barato) */
  markOk: ((i: number, mark: number) => boolean) | null = null;
  /**
   * El plano de la colonia (plano.ts, ficha 15 de Construcción) y el sitio ideal (sitio.ts): bono o castigo en puntos
   * por poner algo de tipo `tipo` ("jergon", "nicho", "hoguera", "tallado", "estantes"…) en la casilla `i` según la
   * zona del plano (+ en su zona, − en una que choca o en un eje de pasillo; 0 sin plano). Opcional.
   */
  planoHook?: (tipo: string, i: number) => number;
  /** El sitio ideal (sitio.ts): la causa del plano para esa casilla ("Según el plano: zona de cocina"); "" si no opina. */
  planoCausaHook?: (tipo: string, i: number) => string;
  /** El sitio ideal (sitio.ts, tumbas apartadas): la etiqueta de quien lleva un difunto a las tumbas (undefined si no lleva). */
  llevaLabel?: (a: number) => string | undefined;
  /**
   * Enfermería (contrato EZ0, src/core/enfermeria/api.ts): la atención, el desenlace de la herida de muerte (lo pide la
   * 9b) y la secuela. `ENFERMERIA_NULA` hasta que E1 instale la suya: nadie atendido y la herida de muerte no mata. No
   * se guarda (es un gancho; el estado vive en el bloque "enfermeria").
   */
  enfermeria: EnfermeriaHook = ENFERMERIA_NULA;
  /**
   * CAVA-03 (cava.ts, ficha 16b): comerHook: el colono `a` tiene hambre; true si se fue caminando al comedor (todavía
   * no come). comioHook: acaba de comer (el pensamiento del comedor y la cuenta de comidas al raso).
   */
  comerHook: ((a: number) => boolean) | null = null;
  /**
   * Sequías, parte 2 (src/core/sequia/irse.ts): hambre de más que se aguanta antes de comer con media ración (0 = como
   * siempre). No se guarda: lo pone el bloque "sequia" al cargar.
   */
  comerExtra = 0;
  /**
   * Sequías, parte 5 (enfermeria/males.ts, `hambriento`): tick en que empezó la media ración en curso (vale solo con `comerExtra` > 0; −1 sin ración).
   * No se guarda: lo pone el bloque "sequia" al cargar, como `comerExtra`.
   */
  racionDesde = -1;
  comioHook: ((a: number) => void) | null = null;
  /**
   * El fuego (src/core/caos/esquivar.ts): ¿puede el colono `a` dar el paso de `desde` a `hacia`? false = espera donde
   * está (no se mete al fuego). null sin fuego: el paso de siempre. No se guarda (lo rehace caos desde su bloque).
   */
  pasoHook: ((a: number, desde: number, hacia: number) => boolean) | null = null;
  /**
   * Autonomía, tramo 5 (puestos.ts): el oficio del puesto de hoy del colono `a` (−1 sin puesto); ¿está en su rato libre?
   * (true: no toma trabajo; si está lejos del lugar de reunión, ya le puso el camino); lo que dice la ficha en su rato
   * libre; el nombre de su puesto. No se guardan (son ganchos; el estado va en el bloque "puestos").
   */
  puestoHook: ((a: number) => number) | null = null;
  libreHook: ((a: number) => boolean) | null = null;
  libreLabelHook: ((a: number, caminando: boolean) => string | null) | null = null;
  puestoNombreHook: ((a: number) => string | null) | null = null;

  constructor(map: GameMap, agents: Agents) {
    this.jobs = new JobBoard(map);
    this.extra.ensure(agents);
  }
}
