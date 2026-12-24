/**
 * Fase 7b, tramo 1: varias ciudades (docs/diseno.md, "Varias ciudades y mapas grandes" y "Fichas de la 7b").
 *
 * El pueblo es una lista de ciudades; el jugador mira una (la Sim despierta) y las demás duermen. Cada ciudad
 * dormida guarda su partida entera tal como estaba al dormirse (el archivo de save.ts, sin su bloque del pueblo)
 * y un resumen (`dormida.ts`) que avanza una vez por día con tasas aprendidas de su propia historia.
 *
 * El estado del pueblo viaja en el bloque "ciudades" de la Sim despierta: al ir a mirar otra ciudad (`irA`), la
 * despierta se guarda dormida dentro del bloque, la otra se carga de su archivo, recibe el bloque del pueblo al día,
 * su reloj salta hasta hoy y se le aplica lo que hizo dormida (obras de sueño: cavar, bancales, nacimientos,
 * muertes, comida), con un hecho en su crónica (`c` = la ciudad) y una carta.
 *
 * Determinismo: el salto de reloj es siempre de días enteros (se va a mirar al alba: `alAlba`), lo dormido no usa
 * azar y lo que sí elige (quién muere, quién da a luz) usa el flujo propio de cada ciudad (`ciudad:<id>`), guardado
 * en su entrada del pueblo. Guardar a mitad y seguir = no guardar: el bloque guarda todo, archivos incluidos.
 *
 * Tramo 1: expedición (quién va, qué lleva, carta Sí/No con causa), aldea hija (hasta 2 en el Asentamiento),
 * ciudad dormida y despertar, y el cambio de ciudad.
 *
 * Tramo 2 (decisión "Fase 7b, tramo 2" en docs/decisiones.md): caravanas con riesgo por celda (`caravanas.ts`),
 * envíos fijos y de una vez, mudanzas (personas con su ficha y su saber), apego con causas, tramos y peticiones
 * (`apego.ts`), gobernador, encargo y tributo, la lengua que deriva hasta un dialecto, saber nuevo mientras duerme,
 * sucesos raros en la dormida (con su noticia y su hecho al despertar), la crónica del pueblo con ids de persona
 * globales, el mundo y la lengua compartidos (viajan con la ciudad despierta), expediciones desde cualquier ciudad con
 * "Marcha larga", y la era del pueblo (DREV-02: lo que suman las otras ciudades, en eras/meters.ts `puebloDe`).
 * El azar del pueblo (caminos, sucesos de las dormidas) sale de un flujo propio guardado en el bloque (`rngP`).
 */
import { Sim, type Command } from "../sim";
import { Tier, Activity } from "../agents";
import { Rng } from "../rng";
import { Tile, TILE_INFO, Mark } from "../map";
import { TICKS_PER_DAY, DAYS_PER_SEASON, SEASONS, dateOf } from "../calendar";
import { HechoTipo } from "../cronica/api";
import { cronicaOf } from "../cronica";
import { People, RelKind, MAX_RELATIONS } from "../people";
import { SAVED_COLUMNS } from "../people/people";
import { F, NUM_FACETS, NUM_VALUES } from "../people/data";
import { ADULT_AGE } from "../people/life";
import { SKILLS } from "../people/api";
import { saberOf } from "../saber";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { erasOf } from "../eras";
import { worldOf, WORLD_BLOB } from "../world";
import { IDIOMA_BLOB } from "../cronica/api";
import { EXTERIOR_BLOB, mezclarExterior } from "../exterior";
import { GRANDES_BLOB } from "../criaturas/api";
import { mezclarGrandes } from "../criaturas/grandes";
import { DIALECTO_BASE } from "../idioma";
import { puebloDe } from "../eras/meters";
import { siteAt, canSettle, cellDistance, dangerAt, aspectLevels } from "../world/eval";
import { saveSim, loadSim, LoadError, NEWER_SAVE, DAMAGED_SAVE } from "../save";
import { historiaOf, conRuinas, HISTORIA_BLOB } from "../historia";
import { RUINAS } from "../../content/historia";
import { MATERIAL_DEFS } from "../materials";
import { releaseJob } from "../systems/jobs";
import type { SystemsState } from "../systems/state";
import type { PathFinder } from "../path";
import { CIUDADES_TXT as T, listaNombres, partesFrase } from "../../content/ciudades";
import { aprender, nuevoResumen, pasoDormido, prestar, comidaDe, piedraDe, HIST_DIAS, type Muestra, type Resumen, type Tasas } from "./dormida";
import { causasApego, metaApego, tramoDe, elegirPeticion, leyesDistintas, apegoExtra, DIALECTO_UMBRAL, type CausaApego, type PeticionTipo, type Tramo } from "./apego";
import { topesDeEra } from "../edades/api";
import { MERCADO_TXT } from "../../content/mercado";
import { celdaDelDia, riesgoCelda, caminoHook, PERDIDA_CARGA, type CausaCamino } from "./caravanas";

export { aprender, pasoDormido, nuevoResumen, prestar, HIST_DIAS, ENCARGO_PCT, type Muestra, type Resumen, type Tasas } from "./dormida";
export { causasApego, metaApego, tramoDe, elegirPeticion, DIALECTO_UMBRAL, FIEL, TIBIA, DISCOLA, type CausaApego, type Tramo } from "./apego";

export const CIUDADES_BLOB = "ciudades";
/** 2: tramo 2 (perillas, apego, caravanas, crónica del pueblo). El 1 se lee con todo eso en cero. */
export const CIUDADES_FORMAT = 2;
const PERIOD = TICKS_PER_DAY;
/** Corre al alba del día siguiente al que mide (tick ≡ 0 mod día): justo después del último tick del día. */
const OFFSET = 0;

/** Ciudades del pueblo por era (índice de ERAS): 1 en la Piedra Viva, 2 en el Asentamiento, 4 en el Bronce… */
export const TOPE_POR_ERA = [1, 2, 4, 6, 8, 10, 12, 12, 12];
/** Adultos que tiene que tener la principal para mandar una expedición (los que se van salen de estos). */
export const EXP_ADULTOS_MIN = 40;
/** Adultos que van (parejas juntas; los hijos niños van con sus padres y no cuentan). */
export const EXP_ADULTOS = 7;
/** Comida que lleva cada uno: para la marcha (1 por día) y para empezar. */
export const EXP_COMIDA_CABEZA = 10;
export const EXP_PIEDRA_CABEZA = 3;
/** Comida por cabeza que tiene que quedar en la principal. */
export const EXP_RESERVA_CABEZA = 5;
/** Edad más alta de quien va (los mayores no aguantan la marcha). */
export const EXP_EDAD_MAX = 55;
export const EXP_MAX_DIAS = 8;
export const EXP_MIN_DIST = 2;
/** Una ciudad que se durmió no despierta antes de un día (histéresis, regla 3). */
export const DESPIERTA_MIN_TICKS = TICKS_PER_DAY;
/** Tope de casillas que se cavan al despertar (lo demás queda como obra pendiente para el próximo). */
const OBRAS_CAV_MAX = 2000;
/** Envíos fijos por ciudad de salida (para no caer en las 20 o 30 rutas de Anno, regla 6). */
export const FIJOS_MAX = 3;
/** Comida por cabeza que una ciudad no manda nunca (ni en envíos fijos ni en tributo). */
export const RESERVA_ENVIO = 8;
/** Parte del excedente de comida que va de tributo cada estación (poco, mucho), en %. */
export const TRIBUTO_PCT = [0, 10, 25];
/** Días entre dos peticiones de la misma ciudad. */
export const PETICION_DIAS = DAYS_PER_SEASON;
/** Nombrados con ficha que se recuerdan de cada ciudad (de ahí sale el gobernador). */
const NOMBRADOS_MAX = 6;
/** Hechos que guarda la crónica del pueblo (los más viejos se van; los de cada ciudad quedan en su crónica). */
const CRON_MAX = 160;
/** Ids de persona globales: ciudad × GID_CIUDAD + id local (salvo los que se mudaron, que llevan el suyo). */
export const GID_CIUDAD = 1_000_000;
/** Partes por millón por día de los sucesos raros de una ciudad dormida (por punto de peligro; por casilla cavada al día). */
const RARO_FIERA_PPM = 40;
const RARO_DERRUMBE_PPM = 150;
const RARO_CRECIDA_PPM = 400;

export type RegisterFn = (sim: Sim) => PathFinder;

/** Una ciudad del pueblo. La despierta tiene `res` y `blob` en null. */
export interface Ciudad {
  id: number;
  nombre: string;
  /** Traducción del nombre en la lengua de la colonia ("" si no hay). */
  glosa: string;
  /** Celda del mundo. */
  x: number;
  y: number;
  /** Semilla de su partida y de su flujo de azar. */
  seed: number;
  fundada: number;
  /** Tick en que se durmió por última vez (−1 si nunca). */
  durmio: number;
  res: Resumen | null;
  /** Estado de su flujo de azar "ciudad:<id>" (4 palabras). */
  rng: number[];
  /** Lo último que aprendió despierta (las tasas con que se durmió). */
  tasas: Tasas | null;
  /** Su historia despierta (se lleva al dormirse y se retoma al despertar). */
  hist: Muestra[] | null;
  /** Su partida guardada mientras duerme. */
  blob: Uint8Array | null;
  // ---- tramo 2
  /** Encargo: 0 libre, 1 granero, 2 cantera, 3 mina, 4 frontera (ENCARGO_PCT). */
  encargo: number;
  /** Tributo a la principal: 0 nada, 1 poco, 2 mucho. */
  tributo: number;
  /** Gobernador: índice en `nombrados` (−1 sin gobernador; la principal no tiene). */
  gob: number;
  nombrados: Nombrado[];
  /** Cultura (valores medios de su gente, NUM_VALUES). */
  vals: number[];
  apego: number;
  /** Lo que sumó o restó responder a sus peticiones; vuelve a 0 de a poco. */
  favor: number;
  /** Cuenta entre ciudades (comida y piedra, misma medida). `recibioRec`: lo recibido hace poco (decae). */
  dio: number;
  recibio: number;
  recibioRec: number;
  /** Muertes de hambre recientes (decae); `hVisto`: las del resumen ya contadas. */
  hambreRec: number;
  hVisto: number;
  /** Lazos de familia con la principal (cada mudanza y la expedición atan familias). */
  parientes: number;
  /** Deriva de la lengua (DIALECTO_UMBRAL: se nombra en su dialecto). */
  deriva: number;
  dialecto: { word: string; gloss: string } | null;
  fijos: EnvioFijo[];
  pet: Peticion | null;
  petUlt: number;
  /** Días seguidos en ruptura. */
  ruptura: number;
  /** Gente que llegó mientras dormía (se pone en el mapa al despertar). */
  llegan: Fundador[];
  /** Saberes que se saben en ella (al dormirse; para la era del pueblo). */
  saberIds: string[];
  /** Sucesos raros que tuvo dormida y todavía no se contaron en su mapa. */
  sucesos: SucesoDormido[];
  /** Fase 7, tramo 3: las leyes que rigen en ella ("ronda:0"; las anota src/core/sociedad/leyes.ts). */
  leyes?: string[];
}

/** Una persona con ficha que se recuerda de una ciudad (para el gobernador). */
export interface Nombrado {
  nombre: string;
  /** Faceta de ambición (0..100). */
  amb: number;
  vals: number[];
  /** Id global. */
  g: number;
}

export interface EnvioFijo {
  a: number;
  comida: number;
  piedra: number;
}

export interface Peticion {
  tipo: PeticionTipo;
  /** 0: el mensajero va en camino (llega en `llega`); 1: la carta está puesta en la ciudad `en` (id `card`). */
  estado: 0 | 1;
  llega: number;
  card: number;
  en: number;
  /** La causa que más pesaba cuando se pidió (para el "¿Por qué?"). */
  causa: string;
}

export interface SucesoDormido {
  t: number;
  /** "asedio": fase 9, tramo 9d (una hueste del mundo, src/core/campana). */
  tipo: "fiera" | "derrumbe" | "crecida" | "asedio";
  muertos: number;
  comida: number;
  texto: string;
}

export type CaravanaTipo = "envio" | "fijo" | "tributo" | "mudanza" | "socorro";

/** Una caravana en el camino (regla 6): carga, gente y días; se pierde por el riesgo de las celdas que cruza. */
export interface Caravana {
  id: number;
  tipo: CaravanaTipo;
  de: number;
  a: number;
  sale: number;
  llega: number;
  dias: number;
  comida: number;
  piedra: number;
  gente: Fundador[];
  /** Lo que le pasó en el camino (frases cortas, para la carta de llegada). */
  percances: string[];
}

/** Un hecho de la crónica del pueblo (de cualquier ciudad), con sus personas por id global. */
export interface HechoPueblo {
  t: number;
  c: number;
  x: string;
  g?: number[];
}

/** Lo que lleva una persona de la expedición a la aldea hija. */
export interface Fundador {
  name: string;
  age: number;
  /** Columnas de People (rasgos, valores, gustos, oficios, necesidades, sexo, generación). */
  cols: Record<string, number[]>;
  /** Ids de los descubrimientos que sabe. */
  saber: string[];
  /** Id global de la persona (se lleva de ciudad en ciudad). */
  g?: number;
  /** Índices dentro de la expedición (−1 si no va). */
  pareja: number;
  madre: number;
  padre: number;
}

export interface Expedicion {
  /** 0 = esperando la carta; 1 = en camino. */
  estado: 0 | 1;
  card: number;
  x: number;
  y: number;
  lugar: string;
  dias: number;
  sale: number;
  llega: number;
  comida: number;
  piedra: number;
  gente: Fundador[];
  /** Tramo 2: ciudad de donde sale (ausente: la principal) y lo que le pasó en el camino. */
  de?: number;
  percances?: string[];
  /** Adultos que dejan parientes en la ciudad de salida (los primeros lazos de la aldea). */
  lazos?: number;
}

/** Columnas de People que viajan con un fundador (lo que es la persona, no lo que le pasa ahora). */
const COLS_VIAJAN = SAVED_COLUMNS.filter((c) => ["facet", "value", "like", "fear", "goal", "goalDone", "skill", "xp", "passion", "need", "needRate", "moodV", "stress", "sex", "gen"].includes(c));

interface Grupo {
  adultos: number[];
  ninos: number[];
  /** persona → colono. */
  agente: Map<number, number>;
}

export interface CiudadFila {
  id: number;
  nombre: string;
  glosa: string;
  gente: number;
  comida: number;
  /** "aqui" la que miras; "dormida"; "camino" la expedición que va a fundarla. */
  estado: "aqui" | "dormida" | "camino";
  linea: string;
  puedeIr: boolean;
  porQueNo?: string;
  /** Tramo 2 (no la principal): apego, su tramo y sus causas; perillas y envíos fijos. */
  apego?: number;
  tramo?: Tramo;
  causas?: { label: string; v: number }[];
  encargo?: number;
  tributo?: number;
  gobernador?: string;
  nombrados?: string[];
  dialecto?: string;
  fijos?: { a: string; comida: number; piedra: number }[];
  /** ¿Se le puede mandar una familia desde la que miras? */
  mudanza?: { ok: boolean; causa: string };
  /** Fase 7c, tramo 2: ¿se le puede mandar una caravana a tratar desde la que miras? */
  trato?: { ok: boolean; causa: string };
  pide?: string;
  /** Fase 9e: en qué anda su independencia (declarada, lo prometido, guerra civil), si anda en algo. */
  indep?: string;
}

export interface LugarAldea {
  x: number;
  y: number;
  lugar: string;
  dias: number;
  linea: string;
}

export interface CaravanaFila {
  id: number;
  tipo: CaravanaTipo;
  linea: string;
}

export interface PuebloView {
  actual: number;
  tope: number;
  ciudades: CiudadFila[];
  fundar: { ok: boolean; causa: string; lugares: LugarAldea[] };
  /** Tramo 2: caravanas en camino y lo último de la crónica del pueblo (lo más nuevo primero). */
  caravanas?: CaravanaFila[];
  cronica?: string[];
  /** Comida y piedra que tiene la ciudad que miras (para los envíos). */
  aqui?: { comida: number; piedra: number };
  /** Fase 9e: las hijas que se fueron y son clanes (una línea cada una). */
  idas?: string[];
}

export class CiudadesModule {
  actual = 0;
  sig = 1;
  ciudades: Ciudad[] = [];
  hist: Muestra[] = [];
  exped: Expedicion | null = null;
  /** Órdenes "ir a mirar": [tick, de, a]. */
  ordenes: [number, number, number][] = [];
  /** true mientras se guarda dormida (o si se cargó de un archivo dormido): el bloque sale sin el pueblo. */
  durmiendo = false;
  // ---- tramo 2
  caravanas: Caravana[] = [];
  sigCar = 1;
  /** Crónica del pueblo (los hechos de varias ciudades, con ids de persona globales). */
  cron: HechoPueblo[] = [];
  /** Id global de quien se mudó: "ciudad:id local" → id global. */
  alias: Record<string, number> = {};
  /** Nombres por id global (de quien aparece en la crónica del pueblo). */
  nombresG: Record<string, string> = {};
  /** Estado del azar del pueblo (caminos, sucesos de las dormidas). */
  rngP: number[] = [];
  /** La era del pueblo (la de la principal). */
  era = 0;
  /** Instituciones y estabilidad de la principal la última vez que estuvo despierta (DREV-02). */
  instP = -1;
  estabP = -1;
  /** Cultura de la principal (valores medios), medida mientras está despierta. */
  valsP: number[] = [];
  /** Noticias con el retraso del mensajero: [tick en que llegan, título, texto, gravedad]. */
  noticias: [number, string, string, string][] = [];
  /** Fase 7c, tramo 2 (src/core/comercio/caravana.ts): las caravanas de trato a otra ciudad (sin él, no hay botón). */
  tratoHook: { puede(a: number): { ok: boolean; causa: string }; ir(a: number): void } | null = null;
  /**
   * Fase 9, tramo 9e (src/core/ciudades/independencia.ts): causas del apego que no son de la 7b (el rencor de una
   * guerra civil), la línea de la fila del 🏘 Pueblo, lo que se suma a la vista y por qué no se puede ir a mirar.
   */
  indepHook: {
    causas(c: Ciudad): CausaApego[];
    fila(c: Ciudad): string | null;
    vista(v: PuebloView): void;
    noIr(id: number): string | null;
  } | null = null;

  constructor(
    readonly sim: Sim,
    readonly st: SystemsState,
    readonly register: RegisterFn,
  ) {}

  entry(id: number): Ciudad | undefined {
    return this.ciudades.find((c) => c.id === id);
  }

  /** La ciudad principal al empezar una partida (o una partida de antes de la 7b). */
  initPrincipal(): void {
    const s = this.sim.site;
    this.ciudades = [nuevaCiudad({ id: 0, nombre: s.placeName || "la montaña", glosa: "", x: s.worldX ?? -1, y: s.worldY ?? -1, seed: this.sim.seed >>> 0, fundada: 0, durmio: -1, res: null, rng: [...new Rng(this.sim.seed, "ciudad:0").s], tasas: null, hist: null, blob: null })];
    this.actual = 0;
    this.rngP = [...new Rng(this.sim.seed, "pueblo").s];
    this.era = erasOf(this.sim)?.st.era ?? 0;
  }

  /** El azar del pueblo (su estado vive en el bloque: no depende de qué ciudad se mira). */
  private azar<T>(f: (r: Rng) => T): T {
    const r = new Rng(this.sim.seed, "pueblo");
    if (this.rngP.length === 4) r.setState(this.rngP);
    const v = f(r);
    this.rngP = [...r.s];
    return v;
  }

  /** Id global de la persona `p` de la ciudad `c`. */
  gid(c: number, p: number): number {
    return this.alias[`${c}:${p}`] ?? c * GID_CIUDAD + p;
  }

  /** Anota un hecho en la crónica del pueblo y en la de la ciudad despierta (con su ciudad). */
  anotar(c: number, x: string, imp: 1 | 2 | 3 = 2, gente: { g: number; nombre: string }[] = []): void {
    const h: HechoPueblo = { t: this.sim.tick, c, x };
    if (gente.length) {
      h.g = gente.map((p) => p.g);
      for (const p of gente) this.nombresG[String(p.g)] = p.nombre;
    }
    this.cron.push(h);
    if (this.cron.length > CRON_MAX) this.cron.splice(0, this.cron.length - CRON_MAX);
    this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i: imp, x, ...(c !== this.actual ? { c } : {}) });
  }

  // ------------------------------------------------------------------ medir y aprender

  muestra(): Muestra {
    const sim = this.sim;
    let cav = 0;
    for (let k = 0; k < sim.mined.length; k++) cav += sim.mined[k];
    return {
      d: Math.floor(sim.tick / TICKS_PER_DAY),
      pop: sim.agents.alive,
      food: Math.floor(sim.stock.food),
      stone: Math.floor(sim.stock.stone),
      saber: sim.saber?.counts().known ?? 0,
      cav,
      hu: this.st.farms,
      per: sim.people instanceof People ? sim.people.count : sim.names.length,
    };
  }

  /**
   * Una vez por día: la muestra de la despierta, un día de cada dormida (con sus sucesos raros), las caravanas y la
   * expedición en camino, los envíos de cada estación, el apego, la lengua y las peticiones, y las noticias que llegan.
   */
  run(): void {
    const sim = this.sim;
    this.hist.push(this.muestra());
    if (this.hist.length > HIST_DIAS + 1) this.hist.splice(0, this.hist.length - HIST_DIAS - 1);
    const era = erasOf(sim)?.st.era ?? 0;
    if (this.actual === 0 || era > this.era) this.era = era;
    if (this.actual === 0) this.valsP = valsDe(sim);
    for (const c of this.ciudades)
      if (c.res) {
        pasoDormido(c.res, sim.tick - 1, c.encargo);
        this.rarezaDormida(c);
      }
    if (this.ciudades.length > 1 || this.caravanas.length) this.caminar();
    const e = this.exped;
    if (e && e.estado === 1) {
      this.riesgoExpedicion(e);
      if (this.exped && sim.tick >= e.llega) this.fundar();
    }
    if (this.ciudades.length > 1) {
      const dia = Math.floor(sim.tick / TICKS_PER_DAY);
      if (dia % DAYS_PER_SEASON === 0) this.estacion();
      for (const c of this.ciudades) if (c.id !== 0) this.diaHija(c);
    }
    this.entregarNoticias();
    // La colonia que cae (historia/caida.ts): una dormida que se quedó sin nadie queda como ruina y sale del pueblo.
    if (this.caeHook) for (const c of this.ciudades.slice()) if (c.id !== this.actual && c.res && c.res.pop <= 0) this.caeHook(c);
  }

  /** La colonia que cae (historia/caida.ts): lo llama `run` con cada dormida que llegó a 0. */
  caeHook?: (c: Ciudad) => void;

  /** Lo que aprendió la despierta (si su historia es corta, lo de antes o lo prestado de la principal). */
  tasasDe(c: Ciudad): Tasas {
    const t = aprender(this.hist);
    if (t.dias >= 10 || !c.tasas) {
      // REV7B-01: un año sin suerte enseña "nadie nace". Lo que se aprende no baja de lo que esperan las parejas
      // de hoy (embarazos en curso y parejas fértiles, `nacimientosEsperados`), por cabeza y día.
      const sim = this.sim;
      const pop = sim.agents.alive;
      if (t.dias >= 10 && pop > 0 && sim.people instanceof People) {
        const esp = Math.trunc(sim.people.nacimientosEsperados(HIST_DIAS) / (pop * HIST_DIAS));
        if (esp > t.nac) t.nac = esp;
      }
      return t;
    }
    return c.tasas;
  }


  // ------------------------------------------------------------------ tramo 2: lo que tiene cada ciudad

  /** Comida, piedra y gente de una ciudad (la despierta, de su partida; la dormida, de su resumen). */
  tiene(id: number): { comida: number; piedra: number; pop: number } {
    if (id === this.actual) return { comida: Math.floor(this.sim.stock.food), piedra: Math.floor(this.sim.stock.stone), pop: this.sim.agents.alive };
    const r = this.entry(id)?.res;
    return r ? { comida: comidaDe(r), piedra: piedraDe(r), pop: r.pop } : { comida: 0, piedra: 0, pop: 0 };
  }

  private sacar(id: number, comida: number, piedra: number): void {
    if (id === this.actual) {
      this.sim.stock.food -= comida;
      this.sim.stock.stone -= piedra;
      return;
    }
    const r = this.entry(id)?.res;
    if (!r) return;
    r.foodM = Math.max(0, r.foodM - comida * 1000);
    r.stoneM = Math.max(0, r.stoneM - piedra * 1000);
  }

  private poner(id: number, comida: number, piedra: number): void {
    if (id === this.actual) {
      this.sim.stock.food += comida;
      this.sim.stock.stone += piedra;
      return;
    }
    const r = this.entry(id)?.res;
    if (!r) return;
    r.foodM += comida * 1000;
    r.stoneM += piedra * 1000;
  }

  /** Días de marcha entre dos ciudades (1 celda ≈ 1 día). */
  diasEntre(a: number, b: number): number {
    const ca = this.entry(a), cb = this.entry(b);
    if (!ca || !cb || ca.x < 0 || cb.x < 0) return 1;
    const d = Math.max(1, cellDistance(ca.x, ca.y, cb.x, cb.y));
    // Fase 10, tramo 10e: un camino de túnel (src/core/mercado/liga.ts) los deja en la mitad.
    return caminoHook.get(this.sim)?.(a, b, d) ?? d;
  }

  /** Lo que se puede mandar de `id` sin tocar su reserva (RESERVA_ENVIO por cabeza). */
  sobra(id: number): { comida: number; piedra: number } {
    const t = this.tiene(id);
    return { comida: Math.max(0, t.comida - t.pop * RESERVA_ENVIO), piedra: Math.max(0, t.piedra - 10) };
  }

  /**
   * Fase 7c, tramo 2: una caravana de trato de la ciudad que se mira llegó a `a` (dormida): deja `trae` y se lleva
   * `da` (comida y piedra) y la cuenta entre ciudades lo anota (lo dado y lo recibido, en la misma medida: `valor`).
   */
  intercambio(a: number, trae: { comida: number; piedra: number }, da: { comida: number; piedra: number }, valorTrae: number, valorDa: number): void {
    const c = this.entry(a), o = this.entry(this.actual);
    if (!c || !o || a === this.actual) return;
    this.poner(a, trae.comida, trae.piedra);
    this.sacar(a, da.comida, da.piedra);
    c.recibio += valorTrae;
    c.recibioRec += valorTrae;
    c.dio += valorDa;
    o.dio += valorTrae;
    o.recibio += valorDa;
  }

  // ------------------------------------------------------------------ caravanas

  /** Sale una caravana de `de` a `a` (lo que lleva ya se sacó de `de`). */
  private despachar(tipo: CaravanaTipo, de: number, a: number, comida: number, piedra: number, gente: Fundador[] = []): Caravana {
    const dias = this.diasEntre(de, a);
    const car: Caravana = { id: this.sigCar++, tipo, de, a, sale: this.sim.tick, llega: this.sim.tick + dias * TICKS_PER_DAY, dias, comida, piedra, gente, percances: [] };
    this.caravanas.push(car);
    this.entry(de)!.dio += tipo === "mudanza" ? 0 : comida + piedra;
    return car;
  }

  /** Un día de cada caravana: el riesgo de la celda donde está y, si llegó, la entrega. */
  private caminar(): void {
    const w = worldOf(this.sim)?.world;
    const llegan: Caravana[] = [];
    for (const car of this.caravanas) {
      const k = Math.floor((this.sim.tick - car.sale) / TICKS_PER_DAY);
      if (w && k >= 0 && k < car.dias) {
        const de = this.entry(car.de), a = this.entry(car.a);
        if (de && a && de.x >= 0 && a.x >= 0) {
          const cel = celdaDelDia(de.x, de.y, a.x, a.y, k, car.dias);
          const guardia = de.encargo === 4 || a.encargo === 4;
          this.percance(car, riesgoCelda(w, cel.x, cel.y, guardia));
        }
      }
      if (this.sim.tick >= car.llega) llegan.push(car);
    }
    for (const car of llegan) this.entregar(car);
  }

  /** Tira el riesgo del día: muere uno de la caravana (si lleva gente, una vez de cada tres) o se pierde un cuarto de la carga. */
  private percance(car: { gente: Fundador[]; comida: number; piedra: number; percances: string[] }, r: { ppm: number; causa: CausaCamino }): boolean {
    if (r.ppm <= 0) return false;
    const golpe = this.azar((g) => (g.int(1_000_000) < r.ppm ? g.int(3) : -1));
    if (golpe < 0) return false;
    // Fase 8e, tramo C4: una Grande no mata a nadie todavía (regla del 23-12-2026): en su territorio solo se pierde carga.
    if (car.gente.length > 0 && golpe === 0 && r.causa !== "bestia") {
      const k = this.azar((g) => g.int(car.gente.length));
      const f = car.gente.splice(k, 1)[0];
      for (const o of car.gente) {
        if (o.pareja === k) o.pareja = -1;
        else if (o.pareja > k) o.pareja--;
        if (o.madre === k) o.madre = -1;
        else if (o.madre > k) o.madre--;
        if (o.padre === k) o.padre = -1;
        else if (o.padre > k) o.padre--;
      }
      car.percances.push(T.murioCamino(f.name.split(" ")[0], r.causa));
      if (f.g !== undefined) this.nombresG[String(f.g)] = f.name;
      return true;
    }
    const pc = Math.ceil(car.comida / PERDIDA_CARGA), pp = Math.ceil(car.piedra / PERDIDA_CARGA);
    if (pc + pp === 0) return false;
    car.comida -= pc;
    car.piedra -= pp;
    car.percances.push(T.perdioCarga(pc, pp, r.causa));
    return true;
  }

  /** La expedición también corre el riesgo del camino (desde el tramo 2). Si no queda nadie, se pierde. */
  private riesgoExpedicion(e: Expedicion): void {
    const w = worldOf(this.sim)?.world;
    const o = this.entry(e.de ?? 0);
    const k = Math.floor((this.sim.tick - e.sale) / TICKS_PER_DAY);
    if (!w || !o || o.x < 0 || k < 0 || k >= e.dias) return;
    const cel = celdaDelDia(o.x, o.y, e.x, e.y, k, e.dias);
    const pasa = { gente: e.gente, comida: e.comida, piedra: e.piedra, percances: e.percances ?? (e.percances = []) };
    if (!this.percance(pasa, riesgoCelda(w, cel.x, cel.y, o.encargo === 4))) return;
    e.comida = pasa.comida;
    e.piedra = pasa.piedra;
    if (e.gente.length === 0) {
      this.exped = null;
      this.sim.addCard({ title: T.expPerdidaTitulo, text: T.expPerdida(e.lugar, partesFrase(e.percances!)), options: [], gravity: "mala", cause: T.porqueCamino });
      this.anotar(e.de ?? 0, T.cronicaExpPerdida(e.lugar), 3);
    }
  }

  /** Llega una caravana: la carga a su despensa, la gente a su mapa (o a su resumen si duerme), la cuenta y la carta. */
  private entregar(car: Caravana): void {
    this.caravanas = this.caravanas.filter((c) => c !== car);
    const sim = this.sim;
    const a = this.entry(car.a);
    const de = this.entry(car.de);
    if (!a || !de) return;
    this.poner(car.a, car.comida, car.piedra);
    if (car.tipo !== "mudanza") {
      a.recibio += car.comida + car.piedra;
      a.recibioRec += car.comida + car.piedra;
    }
    if (car.gente.length) {
      if (car.a === this.actual) this.recibirGente(car.gente);
      else if (a.res) {
        a.res.pop += car.gente.length;
        a.llegan.push(...car.gente);
      }
      // Lengua y familia: la gente que llega refresca el habla y ata a las dos ciudades.
      const hija = car.a !== 0 ? a : car.de !== 0 ? de : null;
      if (hija) {
        hija.parientes += car.gente.filter((f) => f.age >= ADULT_AGE).length;
        hija.deriva = Math.max(0, hija.deriva - 150 * car.gente.length);
      }
    }
    const carga = T.carga(car.comida, car.piedra, car.gente.length);
    const pasó = car.percances.length ? ` ${partesFrase(car.percances)}.` : "";
    const nada = car.comida + car.piedra + car.gente.length === 0;
    const linea = nada ? T.caravanaVacia(de.nombre, a.nombre, partesFrase(car.percances)) : T.caravanaLlega(T.tipoCaravana[car.tipo], de.nombre, a.nombre, carga) + pasó;
    // La carta solo en la ciudad que se mira y solo si importa (la gente, o un percance): los envíos de rutina son una línea.
    if (car.a === this.actual && (car.gente.length || car.percances.length || nada))
      sim.addCard({ title: nada ? T.caravanaPerdidaTitulo : T.caravanaTitulo(de.nombre), text: linea, options: [], gravity: car.percances.length ? "mala" : "buena", cause: car.percances.length ? T.porqueCamino : T.porqueLlega(car.dias) });
    else sim.say(linea);
    if (car.gente.length || car.percances.length) this.anotar(car.a, linea, car.gente.length ? 2 : 1, car.gente.filter((f) => f.g !== undefined).map((f) => ({ g: f.g!, nombre: f.name })));
  }

  /** Pone en el mapa a la gente que llegó (mudanza o los que esperaban a que la ciudad despertara). */
  recibirGente(gente: Fundador[]): void {
    const sim = this.sim;
    if (!gente.length) return;
    const m = sim.map;
    let spots = sim.freeSpotsNear(1, m.h >> 1, 0, gente.length);
    if (spots.length < gente.length) spots = sim.freeSpotsNear(m.w >> 1, m.h >> 1, 0, gente.length);
    const primero = sim.agents.count;
    const ids: number[] = [];
    for (let k = 0; k < gente.length; k++) {
      const a = sim.spawn(spots[k % Math.max(1, spots.length)], Tier.Detailed, gente[k].name);
      ids.push(sim.agents.nameId[a]);
    }
    void primero;
    ponerFicha(sim, gente, ids);
    for (let k = 0; k < gente.length; k++) if (gente[k].g !== undefined) this.alias[`${this.actual}:${ids[k]}`] = gente[k].g!;
  }

  // ------------------------------------------------------------------ envíos de cada estación y órdenes

  /** Al empezar cada estación: los envíos fijos y el tributo (una ciudad díscola o en ruptura los retiene). */
  private estacion(): void {
    for (const c of this.ciudades) {
      const retiene = c.id !== 0 && tramoDe(c.apego) !== "fiel" && tramoDe(c.apego) !== "tibia";
      for (const f of c.fijos) {
        if (!this.entry(f.a)) continue;
        if (retiene) {
          this.sim.say(T.retiene(c.nombre));
          continue;
        }
        const s = this.sobra(c.id);
        const comida = Math.min(f.comida, s.comida), piedra = Math.min(f.piedra, s.piedra);
        if (comida + piedra <= 0) continue;
        this.sacar(c.id, comida, piedra);
        this.despachar("fijo", c.id, f.a, comida, piedra);
      }
      if (c.id !== 0 && c.tributo > 0) {
        if (retiene) {
          this.sim.say(T.noPaga(c.nombre));
          continue;
        }
        const s = this.sobra(c.id);
        const comida = Math.floor((s.comida * TRIBUTO_PCT[c.tributo]) / 100), piedra = Math.floor((s.piedra * TRIBUTO_PCT[c.tributo]) / 100);
        if (comida + piedra <= 0) continue;
        this.sacar(c.id, comida, piedra);
        this.despachar("tributo", c.id, 0, comida, piedra);
      }
    }
  }

  /** ¿Se puede mandar algo de `de` a `a`? La causa es la primera que falla. */
  puedeEnviar(de: number, a: number, comida: number, piedra: number): { ok: boolean; causa: string } {
    if (!this.entry(de) || !this.entry(a) || de === a) return { ok: false, causa: T.noDestino };
    if (comida < 0 || piedra < 0 || comida + piedra <= 0) return { ok: false, causa: T.nadaQueMandar };
    const s = this.sobra(de);
    if (comida > s.comida || piedra > s.piedra) return { ok: false, causa: T.noAlcanza(s.comida, s.piedra) };
    return { ok: true, causa: "" };
  }

  orden(cmd: Extract<Command, { type: "ciudad" }>): void {
    const sim = this.sim;
    if (cmd.act === "expedicion") return this.proponer(cmd.x | 0, cmd.y | 0);
    const c = this.entry(cmd.id);
    if (!c) return;
    switch (cmd.act) {
      case "envio": {
        const ok = this.puedeEnviar(c.id, cmd.a, cmd.comida | 0, cmd.piedra | 0);
        if (!ok.ok) return sim.say(ok.causa);
        this.sacar(c.id, cmd.comida | 0, cmd.piedra | 0);
        const car = this.despachar("envio", c.id, cmd.a, cmd.comida | 0, cmd.piedra | 0);
        sim.say(T.envioSale(T.carga(car.comida, car.piedra, 0), this.entry(cmd.a)!.nombre, car.dias));
        return;
      }
      case "fijo": {
        if (!this.entry(cmd.a) || cmd.a === c.id) return;
        if (c.fijos.length >= FIJOS_MAX) return sim.say(T.fijosTope(FIJOS_MAX));
        c.fijos.push({ a: cmd.a, comida: Math.max(0, cmd.comida | 0), piedra: Math.max(0, cmd.piedra | 0) });
        sim.say(T.fijoNuevo(c.nombre, this.entry(cmd.a)!.nombre, T.carga(cmd.comida | 0, cmd.piedra | 0, 0)));
        return;
      }
      case "quitar_fijo":
        if (cmd.n >= 0 && cmd.n < c.fijos.length) c.fijos.splice(cmd.n, 1);
        return;
      case "encargo":
        if (c.id !== 0 && cmd.n >= 0 && cmd.n < T.encargos.length && cmd.n !== c.encargo) {
          c.encargo = cmd.n;
          sim.say(T.encargoNuevo(c.nombre, T.encargos[cmd.n]));
        }
        return;
      case "tributo":
        if (c.id !== 0 && cmd.n >= 0 && cmd.n <= 2 && cmd.n !== c.tributo) {
          c.tributo = cmd.n;
          sim.say(T.tributoNuevo(c.nombre, T.tributos[cmd.n]));
        }
        return;
      case "gobernador":
        if (c.id !== 0 && cmd.n >= 0 && cmd.n < c.nombrados.length && cmd.n !== c.gob) {
          c.gob = cmd.n;
          const n = c.nombrados[cmd.n];
          this.anotar(c.id, T.cronicaGobernador(n.nombre, c.nombre), 2, [{ g: n.g, nombre: n.nombre }]);
          sim.say(T.gobNuevo(n.nombre, c.nombre));
        }
        return;
      case "mudanza":
        return this.mudar(cmd.a);
      case "trato":
        return this.tratoHook?.ir(cmd.a);
    }
  }

  /** ¿Puede la ciudad que se mira mandar una familia a `a`? Va una pareja con sus hijos (o un adulto solo). */
  puedeMudar(a: number): { ok: boolean; causa: string; gente?: number[]; agente?: Map<number, number> } {
    const sim = this.sim;
    const pe = sim.people instanceof People ? sim.people : null;
    if (!pe || !this.entry(a) || a === this.actual) return { ok: false, causa: T.noDestino };
    const g = this.elegir();
    if (g.adultosTotal <= EXP_ADULTOS) return { ok: false, causa: T.mudanzaPocos };
    let fam: number[] = [];
    for (const p of g.adultos) {
      const q = pe.livingPartner(p);
      if (q >= 0 && g.adultos.includes(q)) {
        fam = [p, q];
        break;
      }
    }
    if (!fam.length && g.adultos.length) fam = [g.adultos[0]];
    if (!fam.length) return { ok: false, causa: T.sinGente };
    const set = new Set(fam);
    for (const p of g.ninos) if (set.has(pe.mother[p] - 1) || set.has(pe.father[p] - 1)) fam.push(p);
    const dias = this.diasEntre(this.actual, a);
    const need = fam.length * (dias + 2);
    if (Math.floor(sim.stock.food) < need) return { ok: false, causa: T.pocaComida(Math.floor(sim.stock.food), need) };
    return { ok: true, causa: "", gente: fam, agente: g.agente };
  }

  private mudar(a: number): void {
    const sim = this.sim;
    const ok = this.puedeMudar(a);
    if (!ok.ok) return sim.say(ok.causa);
    const dias = this.diasEntre(this.actual, a);
    const comida = ok.gente!.length * (dias + 2);
    const gente = this.sacarGente({ adultos: ok.gente!, ninos: [], agente: ok.agente! });
    sim.stock.food -= comida;
    const car = this.despachar("mudanza", this.actual, a, comida, 0, gente);
    const nombres = listaNombres(gente.map((f) => f.name.split(" ")[0]));
    sim.say(T.mudanzaSale(nombres, this.entry(a)!.nombre, car.dias));
    this.anotar(this.actual, T.cronicaMudanza(nombres, this.entry(a)!.nombre), 2, gente.map((f) => ({ g: f.g!, nombre: f.name })));
  }

  /** Saca de la ciudad despierta a quienes se van (expedición o mudanza): lo que son, lo que saben y sus lazos. */
  private sacarGente(g: Grupo): Fundador[] {
    const sim = this.sim;
    const pe = sim.people as People;
    const sab = saberOf(sim);
    const todos = [...g.adultos, ...g.ninos];
    const idx = new Map(todos.map((p, i) => [p, i]));
    const gente: Fundador[] = todos.map((p) => {
      const saber: string[] = [];
      if (sab) for (let d = 0; d < DESCUBRIMIENTOS.length; d++) if (sab.knows(p, d)) saber.push(DESCUBRIMIENTOS[d].id);
      const q = pe.livingPartner(p);
      return { name: sim.names[p], age: pe.ageOf(p), cols: pe.columnasDe(p, COLS_VIAJAN), saber, g: this.gid(this.actual, p), pareja: idx.get(q) ?? -1, madre: idx.get(pe.mother[p] - 1) ?? -1, padre: idx.get(pe.father[p] - 1) ?? -1 };
    });
    for (const p of todos) {
      const a = g.agente.get(p)!;
      releaseJob(sim, this.st, a);
      this.st.extra.clearPath(a);
      sim.agents.remove(a);
    }
    return gente;
  }

  // ------------------------------------------------------------------ apego, lengua y peticiones

  /** Lo que pesa hoy en el apego de una ciudad hija. */
  causas(c: Ciudad): CausaApego[] {
    const sim = this.sim;
    const aqui = c.id === this.actual;
    const gob = c.gob >= 0 ? c.nombrados[c.gob] : undefined;
    const valsP = this.actual === 0 ? valsDe(sim) : this.valsP;
    return causasApego({
      dias: this.diasEntre(c.id, 0),
      tributo: c.tributo,
      vals: aqui ? valsDe(sim) : c.vals,
      valsP,
      deriva: c.deriva,
      dialecto: !!c.dialecto,
      gob: gob ? { nombre: gob.nombre.split(" ")[0], amb: gob.amb, vals: gob.vals } : null,
      hambre: aqui ? sim.stock.food < sim.agents.alive : !!c.res && c.res.diasHambre > 0,
      hambreRec: c.hambreRec,
      recibioRec: c.recibioRec,
      dio: c.dio,
      recibio: c.recibio,
      parientes: c.parientes,
      favor: c.favor,
      leyes: leyesDistintas(c.leyes, this.entry(0)?.leyes),
    }, [...(this.indepHook?.causas(c) ?? []), ...(apegoExtra.get(this.sim)?.(c.id, this.diasEntre(c.id, 0)) ?? [])]);
  }

  /** Un día de una ciudad hija: el apego se mueve hacia su meta, la lengua deriva, y si está tibia, pide. */
  private diaHija(c: Ciudad): void {
    const sim = this.sim;
    const dia = Math.floor(sim.tick / TICKS_PER_DAY);
    if (dia % 3 === 0 && c.favor !== 0) c.favor += c.favor > 0 ? -1 : 1;
    if (dia % 2 === 0) c.recibioRec = Math.floor((c.recibioRec * 49) / 50);
    if (dia % DAYS_PER_SEASON === 0 && c.hambreRec > 0) c.hambreRec--;
    if (c.res && c.res.obras.hambre > c.hVisto) c.hambreRec += c.res.obras.hambre - c.hVisto;
    if (c.res) c.hVisto = c.res.obras.hambre;
    const antes = tramoDe(c.apego);
    const meta = metaApego(this.causas(c));
    const paso = Math.abs(meta - c.apego) > 10 ? 2 : 1;
    if (meta > c.apego) c.apego = Math.min(meta, c.apego + paso);
    else if (meta < c.apego) c.apego = Math.max(meta, c.apego - paso);
    const ahora = tramoDe(c.apego);
    if (ahora !== antes) this.cambioDeTramo(c, antes, ahora);
    this.derivar(c);
    if (ahora === "ruptura") {
      c.ruptura++;
      if (c.ruptura === DAYS_PER_SEASON) {
        this.noticia(c, T.rupturaTitulo(c.nombre), T.ruptura(c.nombre, this.causas(c)[0]?.label ?? ""), "mala");
        this.anotar(c.id, T.cronicaRuptura(c.nombre), 3);
      }
    } else c.ruptura = 0;
    // Peticiones: tibia o díscola, una por estación, con el retraso del mensajero.
    if (c.pet) {
      if (c.pet.estado === 0 && sim.tick >= c.pet.llega) this.ponerPeticion(c);
    } else if ((ahora === "tibia" || ahora === "discola") && sim.tick - c.petUlt >= PETICION_DIAS * TICKS_PER_DAY) {
      const cs = this.causas(c);
      const tipo = elegirPeticion(cs, c.tributo, this.actual === 0);
      const contra = cs.find((x) => x.v < 0);
      const retraso = Math.max(0, Math.ceil(this.diasEntre(c.id, this.actual) / 2)) * TICKS_PER_DAY;
      c.pet = { tipo, estado: 0, llega: c.id === this.actual ? sim.tick : sim.tick + retraso, card: -1, en: -1, causa: contra?.label ?? "" };
      c.petUlt = sim.tick;
      if (c.pet.llega <= sim.tick) this.ponerPeticion(c);
    }
  }

  private cambioDeTramo(c: Ciudad, antes: Tramo, ahora: Tramo): void {
    const peor = ["fiel", "tibia", "discola", "ruptura"].indexOf(ahora) > ["fiel", "tibia", "discola", "ruptura"].indexOf(antes);
    const causa = this.causas(c).find((x) => (peor ? x.v < 0 : x.v > 0))?.label ?? "";
    this.anotar(c.id, T.cronicaTramo(c.nombre, T.tramos[ahora]), ahora === "ruptura" || antes === "ruptura" ? 3 : 2);
    if (ahora === "discola" || (ahora === "fiel" && antes !== "fiel")) this.noticia(c, T.tramoTitulo(c.nombre, T.tramos[ahora]), T.tramoTexto(c.nombre, ahora, causa), peor ? "mala" : "buena");
  }

  /** La lengua de la hija se aleja con la distancia; pasado el umbral, la ciudad se nombra en su dialecto. */
  private derivar(c: Ciudad): void {
    if (c.dialecto) return;
    c.deriva += this.diasEntre(c.id, 0);
    if (c.deriva < DIALECTO_UMBRAL) return;
    const lengua = this.sim.lengua;
    if (!lengua) return;
    const n = lengua.fresh(DIALECTO_BASE + c.id, "lugar", c.seed);
    c.dialecto = { word: n.word, gloss: n.gloss };
    this.noticia(c, T.dialectoTitulo(c.nombre), T.dialecto(c.nombre, n.word, n.gloss), "neutra");
    this.anotar(c.id, T.cronicaDialecto(c.nombre, n.word), 3);
  }

  /** Una noticia de otra ciudad llega con el retraso del mensajero (la mitad de los días de viaje); de la propia, ya. */
  noticia(c: Ciudad, titulo: string, texto: string, gravedad: string): void {
    const d = c.id === this.actual ? 0 : Math.ceil(this.diasEntre(c.id, this.actual) / 2);
    this.noticias.push([this.sim.tick + d * TICKS_PER_DAY, titulo, texto, gravedad]);
    if (d === 0) this.entregarNoticias();
  }

  private entregarNoticias(): void {
    if (!this.noticias.length) return;
    const ya = this.noticias.filter((n) => n[0] <= this.sim.tick);
    if (!ya.length) return;
    this.noticias = this.noticias.filter((n) => n[0] > this.sim.tick);
    for (const [, title, text, g] of ya) this.sim.addCard({ title, text, options: [], gravity: g as "buena" | "mala" | "neutra", cause: T.porqueNoticia });
  }

  /** La carta de la petición, en la ciudad que se mira. */
  private ponerPeticion(c: Ciudad): void {
    const p = c.pet!;
    const tx = T.pide[p.tipo];
    p.card = this.sim.addCard({
      title: T.pideTitulo(c.nombre, tx.corto),
      text: tx.texto(c.nombre, this.costoPeticion(c, p.tipo)),
      options: [T.conceder, T.negar],
      auto: 1,
      gravity: "neutra",
      cause: T.pidePorque(c.apego, p.causa),
    });
    p.estado = 1;
    p.en = this.actual;
  }

  /** Lo que cuesta conceder (comida de la principal), para decirlo en la carta. */
  costoPeticion(c: Ciudad, tipo: PeticionTipo): number {
    const pop = Math.max(1, this.tiene(c.id).pop);
    if (tipo === "comida") return Math.min(this.sobra(0).comida, 6 * pop);
    if (tipo === "devolver") return Math.min(this.sobra(0).comida, Math.max(0, Math.floor((c.dio - c.recibio) / 3)));
    if (tipo === "fiesta") return Math.min(this.sobra(0).comida, 2 * pop);
    return 0;
  }

  /** Respuesta a una petición: conceder sube mucho el apego (y cuesta); negar lo baja. */
  responder(card: number, option: number): boolean {
    const c = this.ciudades.find((x) => x.pet && x.pet.estado === 1 && x.pet.card === card && x.pet.en === this.actual);
    if (!c) return false;
    const p = c.pet!;
    c.pet = null;
    if (option !== 0) {
      c.favor = Math.max(-20, c.favor - 10);
      this.anotar(c.id, T.cronicaNegado(c.nombre, T.pide[p.tipo].corto), 2);
      return true;
    }
    let hecho = true;
    const costo = this.costoPeticion(c, p.tipo);
    switch (p.tipo) {
      case "menos_tributo":
        c.tributo = Math.max(0, c.tributo - 1);
        break;
      case "comida":
      case "devolver":
      case "fiesta":
        if (costo <= 0 && p.tipo !== "fiesta") hecho = false;
        else if (costo > 0) {
          this.sacar(0, costo, 0);
          this.despachar("socorro", 0, c.id, costo, 0);
        }
        break;
      case "familias":
        if (this.actual === 0 && this.puedeMudar(c.id).ok) this.mudar(c.id);
        else hecho = false;
        break;
      case "gobernador": {
        let best = -1;
        for (let k = 0; k < c.nombrados.length; k++) if (k !== c.gob && (best < 0 || c.nombrados[k].amb < c.nombrados[best].amb)) best = k;
        if (best >= 0) {
          c.gob = best;
          this.anotar(c.id, T.cronicaGobernador(c.nombrados[best].nombre, c.nombre), 2, [{ g: c.nombrados[best].g, nombre: c.nombrados[best].nombre }]);
        } else hecho = false;
        break;
      }
    }
    if (!hecho) {
      this.sim.say(T.noSePudo(c.nombre));
      c.favor = Math.max(-20, c.favor - 4);
      return true;
    }
    c.favor = Math.min(30, c.favor + 25);
    this.anotar(c.id, T.cronicaConcedido(c.nombre, T.pide[p.tipo].corto), 2);
    return true;
  }

  // ------------------------------------------------------------------ sucesos raros de las dormidas (DREV-07)

  /**
   * Una ciudad dormida no tiene sucesos por pieza: su resumen dice si se cumple un detonante (cava mucho, vive en
   * tierra de fieras, tiene río en primavera) y el azar del pueblo decide si pasa. Lo que pasa cambia su resumen ya,
   * llega como noticia con el retraso del mensajero y queda para contarlo en su mapa al despertar.
   */
  private rarezaDormida(c: Ciudad): void {
    const r = c.res!;
    if (r.pop <= 2) return;
    const w = worldOf(this.sim)?.world;
    const site = w && c.x >= 0 ? siteAt(w, c.x, c.y) : null;
    const guardia = c.encargo === 4;
    const peligro = w && c.x >= 0 ? dangerAt(w, c.x, c.y) : 0;
    const estacion = Math.floor((Math.floor(this.sim.tick / TICKS_PER_DAY) % HIST_DIAS) / DAYS_PER_SEASON);
    const cavDia = Math.floor(r.tasas.cav / 1000);
    const opciones: [SucesoDormido["tipo"], number][] = [
      ["fiera", peligro * RARO_FIERA_PPM * (guardia ? 1 : 2) / 2],
      ["derrumbe", cavDia * RARO_DERRUMBE_PPM],
      ["crecida", site?.surfaceWater && estacion === 0 ? RARO_CRECIDA_PPM : 0],
    ];
    const tiro = this.azar((g) => g.int(1_000_000));
    let acc = 0;
    let tipo: SucesoDormido["tipo"] | null = null;
    for (const [t, ppm] of opciones) {
      acc += Math.floor(ppm);
      if (tiro < acc) {
        tipo = t;
        break;
      }
    }
    if (!tipo) return;
    const s: SucesoDormido = { t: this.sim.tick, tipo, muertos: 0, comida: 0, texto: "" };
    if (tipo === "fiera") {
      if (this.azar((g) => g.int(2)) === 0) s.muertos = 1;
      else s.comida = Math.floor(comidaDe(r) / 5);
    } else if (tipo === "derrumbe") s.muertos = 1;
    else s.comida = Math.floor(comidaDe(r) / 4);
    r.pop -= s.muertos;
    r.foodM = Math.max(0, r.foodM - s.comida * 1000);
    s.texto = T.raro[tipo](c.nombre, s.muertos, s.comida);
    c.sucesos.push(s);
    this.noticia(c, T.raroTitulo(c.nombre), s.texto, s.muertos ? "mala" : "neutra");
    this.anotar(c.id, s.texto, s.muertos ? 2 : 1);
  }

  // ------------------------------------------------------------------ expedición

  tope(): number {
    // Fase 10, tramo 10e: el tope sale de la función del contrato con la era real (cómo se pasa de era, en revisión).
    return topesDeEra(erasOf(this.sim)?.st.era ?? 0).ciudades;
  }

  /** ¿Se puede mandar una expedición ahora? (sin mirar el lugar). La causa es la primera que falla. */
  puede(): { ok: boolean; causa: string; grupo?: Grupo; comida?: number; adultos?: number } {
    const sim = this.sim;
    if (!worldOf(sim)) return { ok: false, causa: T.noMundo };
    if ((erasOf(sim)?.st.era ?? 0) < 1) return { ok: false, causa: T.noEra };
    const tope = this.tope();
    const futuras = this.ciudades.length + (this.exped?.estado === 1 ? 1 : 0);
    if (futuras >= tope) {
      const era = erasOf(sim)?.st.era ?? 0;
      const sig = topesDeEra(era + 1).ciudades;
      return { ok: false, causa: MERCADO_TXT.topeCausa(tope, era, sig > tope ? sig : null) };
    }
    // Tramo 2: en el Asentamiento hace falta "Marcha larga" (en eras más altas ya se sabe ir lejos).
    const sab = saberOf(sim);
    if (sab && (erasOf(sim)?.st.era ?? 0) <= 1 && !sab.unlocked("marcha_larga")) return { ok: false, causa: T.noMarcha };
    if (this.exped?.estado === 1) return { ok: false, causa: T.enCamino };
    if (this.exped?.estado === 0) return { ok: false, causa: T.propuesta };
    const g = this.elegir();
    if (g.adultosTotal < EXP_ADULTOS_MIN) return { ok: false, causa: T.pocosAdultos(g.adultosTotal, EXP_ADULTOS_MIN) };
    if (g.adultos.length < EXP_ADULTOS) return { ok: false, causa: T.sinGente };
    const n = g.adultos.length + g.ninos.length;
    const need = n * (EXP_COMIDA_CABEZA + EXP_MAX_DIAS) + (sim.agents.alive - n) * EXP_RESERVA_CABEZA;
    const food = Math.floor(sim.stock.food);
    if (food < need) return { ok: false, causa: T.pocaComida(food, need) };
    return { ok: true, causa: T.puede(g.adultosTotal, food), grupo: g, comida: food, adultos: g.adultosTotal };
  }

  /** Lugares para una aldea: hasta 3, cerca de la principal, con comida y poco peligro. */
  lugares(): LugarAldea[] {
    const w = worldOf(this.sim);
    const p = this.entry(this.actual);
    if (!w || !p || p.x < 0) return [];
    const out: (LugarAldea & { score: number })[] = [];
    const world = w.world;
    for (let y = Math.max(0, p.y - EXP_MAX_DIAS); y <= Math.min(world.h - 1, p.y + EXP_MAX_DIAS); y++)
      for (let x = Math.max(0, p.x - EXP_MAX_DIAS); x <= Math.min(world.w - 1, p.x + EXP_MAX_DIAS); x++) {
        const v = this.lugarValido(x, y);
        if (!v.ok) continue;
        const site = siteAt(world, x, y);
        const a = aspectLevels(site);
        const dias = this.diasA(x, y);
        const score = a.comida * 40 + a.agua * 20 + a.piedra * 10 - Math.floor(dangerAt(world, x, y)) - dias * 6;
        const linea = `${["Poca", "Algo de", "Buena", "Mucha"][a.comida]} comida · ${dias} ${dias === 1 ? "día" : "días"}`;
        out.push({ x, y, lugar: site.placeName || `la celda ${x},${y}`, dias, linea, score });
      }
    out.sort((a, b) => b.score - a.score || a.y - b.y || a.x - b.x);
    const pick: LugarAldea[] = [];
    // Fase 8b: una ruina de los nuestros a alcance sale primero (reclamarla funda la ciudad sobre sus restos).
    const hist = historiaOf(this.sim)?.h;
    if (hist)
      for (const s of hist.sitios) {
        if (!s.reclamable || pick.length >= 1 || !this.lugarValido(s.x, s.y).ok) continue;
        const dias = this.diasA(s.x, s.y);
        pick.push({ x: s.x, y: s.y, lugar: s.nombre, dias, linea: RUINAS.reclamarLinea(s.nombre, dias) });
      }
    for (const o of out) {
      if (pick.some((q) => cellDistance(q.x, q.y, o.x, o.y) < 2 || q.lugar === o.lugar)) continue;
      pick.push({ x: o.x, y: o.y, lugar: o.lugar, dias: o.dias, linea: o.linea });
      if (pick.length === 3) break;
    }
    return pick;
  }

  /** Días de marcha desde la ciudad que se mira (de ahí salen las expediciones). */
  diasA(x: number, y: number): number {
    const p = this.entry(this.actual)!;
    return Math.max(1, cellDistance(p.x, p.y, x, y));
  }

  lugarValido(x: number, y: number): { ok: boolean; causa: string } {
    const w = worldOf(this.sim);
    if (!w) return { ok: false, causa: T.noMundo };
    if (!Number.isInteger(x) || !Number.isInteger(y) || !canSettle(w.world, x, y)) return { ok: false, causa: T.lugarMalo };
    for (const c of this.ciudades) if (c.x >= 0 && cellDistance(c.x, c.y, x, y) < EXP_MIN_DIST) return { ok: false, causa: T.lugarMalo };
    const d = this.diasA(x, y);
    if (d > EXP_MAX_DIAS) return { ok: false, causa: T.lejos(d, EXP_MAX_DIAS) };
    return { ok: true, causa: "" };
  }

  /**
   * Quién va, con reglas fijas y en orden de id: parejas de adultos jóvenes juntas, después solteros, hasta
   * EXP_ADULTOS; si nadie de los elegidos sabe sembrar, el mejor sembrador cambia por el último soltero; los hijos
   * niños van con sus padres. Solo N0 sanos (sin crisis).
   */
  elegir(): Grupo & { adultosTotal: number } {
    const sim = this.sim;
    const ag = sim.agents;
    const pe = sim.people instanceof People ? sim.people : null;
    const agente = new Map<number, number>();
    for (let a = 0; a < ag.count; a++) if (ag.tier[a] !== Tier.Free && ag.activity[a] !== Activity.Dead) agente.set(ag.nameId[a], a);
    if (!pe) return { adultos: [], ninos: [], agente, adultosTotal: 0 };
    const vivos = [...agente.keys()].sort((a, b) => a - b);
    let adultosTotal = 0;
    const cand: number[] = [];
    for (const p of vivos) {
      const age = pe.ageOf(p);
      if (age < ADULT_AGE) continue;
      adultosTotal++;
      if (age <= EXP_EDAD_MAX && ag.tier[agente.get(p)!] === Tier.Detailed && !pe.inBreak(p)) cand.push(p);
    }
    const isCand = new Set(cand);
    const adultos: number[] = [];
    const taken = new Set<number>();
    for (const p of cand) {
      if (adultos.length >= EXP_ADULTOS - 1) break;
      const q = pe.livingPartner(p);
      if (taken.has(p) || q < 0 || !isCand.has(q) || taken.has(q)) continue;
      adultos.push(p, q);
      taken.add(p).add(q);
    }
    const singles: number[] = [];
    for (const p of cand) {
      if (adultos.length >= EXP_ADULTOS) break;
      if (taken.has(p) || pe.livingPartner(p) >= 0) continue;
      adultos.push(p);
      singles.push(p);
      taken.add(p);
    }
    const sab = saberOf(sim);
    const dH = DESCUBRIMIENTOS.findIndex((d) => d.unlocks.includes("huertos"));
    if (sab && dH >= 0 && adultos.length > 0 && !adultos.some((p) => sab.knows(p, dH))) {
      const farm = cand.filter((p) => !taken.has(p) && sab.knows(p, dH)).sort((a, b) => pe.skillLevel(b, 1) - pe.skillLevel(a, 1) || a - b)[0];
      if (farm !== undefined) {
        const out = singles.length ? singles[singles.length - 1] : -1;
        if (out >= 0) adultos.splice(adultos.indexOf(out), 1);
        else if (adultos.length >= EXP_ADULTOS) adultos.pop();
        adultos.push(farm);
      }
    }
    const ninos: number[] = [];
    const set = new Set(adultos);
    for (const p of vivos) if (pe.ageOf(p) < ADULT_AGE && (set.has(pe.mother[p] - 1) || set.has(pe.father[p] - 1))) ninos.push(p);
    return { adultos, ninos, agente, adultosTotal };
  }

  carga(g: Grupo, dias: number): { comida: number; piedra: number } {
    const n = g.adultos.length + g.ninos.length;
    return { comida: n * (EXP_COMIDA_CABEZA + dias), piedra: Math.min(Math.floor(this.sim.stock.stone / 4), n * EXP_PIEDRA_CABEZA) };
  }

  /** Orden "expedicion": arma la carta Sí/No con quién va, qué lleva y por qué se puede (o dice por qué no). */
  proponer(x: number, y: number): void {
    const sim = this.sim;
    const ok = this.puede();
    const v = ok.ok ? this.lugarValido(x, y) : ok;
    if (!ok.ok || !v.ok) {
      sim.addCard({ title: "No hay expedición", text: v.causa, options: [], gravity: "neutra", cause: v.causa });
      return;
    }
    const g = ok.grupo!;
    const dias = this.diasA(x, y);
    const { comida, piedra } = this.carga(g, dias);
    const lugar = siteAt(worldOf(sim)!.world, x, y).placeName || `la celda ${x},${y}`;
    const nombres = g.adultos.map((p) => (sim.names[p] ?? "").split(" ")[0]);
    const quedan = sim.agents.alive - g.adultos.length - g.ninos.length;
    const gente = `${g.adultos.length} adultos${g.ninos.length ? ` y ${g.ninos.length} niños` : ""}`;
    const card = sim.addCard({
      title: T.cartaTitulo(lugar),
      text: T.cartaTexto(listaNombres(nombres), g.ninos.length, lugar, dias, comida, piedra, quedan),
      options: [T.cartaSi, T.cartaNo],
      auto: 1,
      gravity: "neutra",
      cause: T.cartaPorque(ok.adultos!, ok.comida!, gente),
    });
    this.exped = { estado: 0, card, x, y, lugar, dias, sale: -1, llega: -1, comida, piedra, gente: [], de: this.actual };
  }

  /** Respuesta a la carta: Sí → parten (si todavía se puede); No → nada. */
  choose(card: number, option: number): void {
    const e = this.exped;
    if (!e || e.estado !== 0 || e.card !== card) return;
    this.exped = null;
    if (option !== 0) return;
    const sim = this.sim;
    const ok = this.puede();
    const v = ok.ok ? this.lugarValido(e.x, e.y) : ok;
    if (!ok.ok || !v.ok) {
      sim.addCard({ title: "No hay expedición", text: T.noSale(v.causa), options: [], gravity: "neutra", cause: v.causa });
      return;
    }
    const g = ok.grupo!;
    const { comida, piedra } = this.carga(g, e.dias);
    this.partir(g, { ...e, comida, piedra, de: this.actual, percances: [] });
  }

  /** Los de la expedición dejan la ciudad: se guarda lo que son y sus colonos se van del mapa. */
  private partir(g: Grupo, e: Expedicion): void {
    const sim = this.sim;
    const pe = sim.people as People;
    const todos = [...g.adultos, ...g.ninos];
    // Lazos que quedan atrás: cada adulto que deja parientes vivos ata la aldea con la ciudad de donde sale.
    const van = new Set(todos);
    let lazos = 0;
    for (const p of g.adultos) {
      let deja = false;
      for (const [q] of g.agente) if (!van.has(q) && pe.isKin(p, q)) {
        deja = true;
        break;
      }
      if (deja) lazos++;
    }
    const gente = this.sacarGente(g);
    e.lazos = lazos;
    sim.stock.food -= e.comida;
    sim.stock.stone -= e.piedra;
    e.estado = 1;
    e.sale = sim.tick;
    e.llega = sim.tick + e.dias * TICKS_PER_DAY;
    e.gente = gente;
    e.card = -1;
    this.exped = e;
    sim.say(T.sale(todos.length, e.lugar, e.dias));
    this.anotar(this.actual, T.cronicaSale(todos.length, e.lugar), 2, gente.map((f) => ({ g: f.g!, nombre: f.name })));
  }

  /** Llega la expedición: nace la ciudad hija (dormida, con su partida recién hecha) y su carta. */
  fundar(): void {
    const sim = this.sim;
    const e = this.exped!;
    this.exped = null;
    const id = this.sig++;
    const seed = new Rng(sim.seed, `ciudad:${id}`).nextU32();
    let site = siteAt(worldOf(sim)!.world, e.x, e.y);
    const nom = sim.lengua?.fresh(0, "lugar", seed);
    // Fase 8b: las ruinas cercanas entran al mapa de la hija; si es una ruina de los nuestros, la ciudad toma su nombre.
    const hist = historiaOf(sim)?.h;
    if (hist) site = conRuinas(site, hist);
    const rec = hist?.sitios.find((s) => s.reclamable && s.x === e.x && s.y === e.y);
    const nombre = rec?.nombre || nom?.word || site.placeName || `la aldea ${id}`;
    const glosa = rec ? rec.glosa : (nom?.gloss ?? "");
    const era = erasOf(sim)?.st.era ?? 0;
    // La hija lleva la misma historia que la madre (con su largo y las colonias que cayeron en el mundo: historia/caida.ts).
    const historia = sim.saveHooks.get(HISTORIA_BLOB)?.();
    const blob = crearHija(this.register, { id, seed, site, tick: sim.tick, gente: e.gente, comida: e.comida, piedra: e.piedra, era, nombre, w: sim.map.w, h: sim.map.h, d: sim.map.d, historia });
    const madre = this.tasasDe(this.entry(this.actual)!);
    const res = nuevoResumen({ pop: e.gente.length, food: e.comida, stone: e.piedra, saber: new Set(e.gente.flatMap((f) => f.saber)).size }, prestar(madre, e.comida, e.gente.length));
    const c = nuevaCiudad({ id, nombre, glosa, x: e.x, y: e.y, seed, fundada: sim.tick, durmio: sim.tick, res, rng: [...new Rng(seed, `ciudad:${id}`).s], tasas: res.tasas, hist: null, blob });
    // Los fundadores son sus primeros nombrados; gobierna el adulto de más edad (el de menos ambición si empatan).
    const adultos = e.gente.filter((f) => f.age >= ADULT_AGE).sort((a, b) => b.age - a.age || (a.cols.facet?.[F.ambicion] ?? 50) - (b.cols.facet?.[F.ambicion] ?? 50));
    c.nombrados = adultos.slice(0, NOMBRADOS_MAX).map((f) => ({ nombre: f.name, amb: f.cols.facet?.[F.ambicion] ?? 50, vals: (f.cols.value ?? []).slice(0, NUM_VALUES), g: f.g ?? -1 }));
    c.gob = c.nombrados.length ? 0 : -1;
    c.vals = mediaVals(e.gente.map((f) => f.cols.value ?? []));
    c.parientes = e.lazos ?? 0;
    c.apego = metaApego(this.causas(c));
    this.ciudades.push(c);
    const marcha = e.percances?.length ? T.llegoPorqueCamino(e.dias, partesFrase(e.percances)) : T.llegoPorque(e.dias);
    sim.addCard({ title: T.llegoTitulo(nombre), text: T.llegoTexto(e.gente.length, nombre, glosa, e.lugar), options: [], gravity: "buena", cause: marcha });
    this.anotar(id, T.cronicaFunda(e.gente.length, nombre), 3, e.gente.filter((f) => f.g !== undefined).map((f) => ({ g: f.g!, nombre: f.name })));
    if (rec) this.anotar(id, RUINAS.cronicaReclamar(rec.nombre, -(rec.cae ?? 0)), 3);
  }

  /** Lo que suman las otras ciudades a la era del pueblo (DREV-02), o null con una sola ciudad. */
  medidaPueblo(): { ciudades: number; pop: number; food: number; born: number; saber: string[]; inst?: number; estab?: number } | null {
    if (this.ciudades.length <= 1) return null;
    let pop = 0, food = 0, born = 0;
    const saber = new Set<string>();
    for (const c of this.ciudades) {
      if (c.id === this.actual || !c.res) continue;
      pop += c.res.pop;
      food += comidaDe(c.res);
      born += c.res.obras.nac;
      for (const id of c.saberIds ?? []) saber.add(id);
    }
    const out: { ciudades: number; pop: number; food: number; born: number; saber: string[]; inst?: number; estab?: number } = { ciudades: this.ciudades.length - 1, pop, food, born, saber: [...saber].sort() };
    if (this.actual !== 0 && this.instP >= 0) {
      out.inst = this.instP;
      out.estab = this.estabP;
    }
    return out;
  }

  // ------------------------------------------------------------------ vista

  view(): PuebloView {
    const sim = this.sim;
    const filas: CiudadFila[] = this.ciudades.map((c) => {
      let f: CiudadFila;
      if (c.id === this.actual) f = { id: c.id, nombre: c.nombre, glosa: c.glosa, gente: sim.agents.alive, comida: Math.floor(sim.stock.food), estado: "aqui", linea: T.aqui, puedeIr: false };
      else {
        const r = c.res!;
        const pronto = sim.tick - c.durmio < DESPIERTA_MIN_TICKS;
        f = {
          id: c.id, nombre: c.nombre, glosa: c.glosa, gente: r.pop, comida: comidaDe(r), estado: "dormida",
          linea: T.dormida(Math.floor((sim.tick - c.durmio) / TICKS_PER_DAY)), puedeIr: !pronto, ...(pronto ? { porQueNo: T.muyPronto } : {}),
        };
      }
      if (this.ciudades.length > 1) {
        f.fijos = c.fijos.map((x) => ({ a: this.entry(x.a)?.nombre ?? "?", comida: x.comida, piedra: x.piedra }));
        if (c.id !== this.actual) {
          const m = this.puedeMudar(c.id);
          f.mudanza = { ok: m.ok, causa: m.causa };
          if (this.tratoHook) f.trato = this.tratoHook.puede(c.id);
        }
      }
      if (c.id !== 0) {
        f.apego = c.apego;
        f.tramo = tramoDe(c.apego);
        f.causas = this.causas(c).map((x) => ({ label: x.label, v: x.v }));
        f.encargo = c.encargo;
        f.tributo = c.tributo;
        f.nombrados = c.nombrados.map((n) => n.nombre);
        if (c.gob >= 0) f.gobernador = c.nombrados[c.gob]?.nombre;
        if (c.dialecto) f.dialecto = c.dialecto.word;
        if (c.pet) f.pide = T.pide[c.pet.tipo].corto;
        const ind = this.indepHook?.fila(c);
        if (ind) f.indep = ind;
        const no = f.puedeIr ? this.indepHook?.noIr(c.id) : null;
        if (no) {
          f.puedeIr = false;
          f.porQueNo = no;
        }
      }
      return f;
    });
    const e = this.exped;
    if (e && e.estado === 1)
      filas.push({ id: -1, nombre: e.lugar, glosa: "", gente: e.gente.length, comida: e.comida, estado: "camino", linea: T.enCaminoFila(Math.max(1, Math.ceil((e.llega - sim.tick) / TICKS_PER_DAY))), puedeIr: false });
    const ok = this.puede();
    const caravanas: CaravanaFila[] = this.caravanas.map((c) => ({
      id: c.id,
      tipo: c.tipo,
      linea: T.caravanaFila(T.tipoCaravana[c.tipo], this.entry(c.de)?.nombre ?? "?", this.entry(c.a)?.nombre ?? "?", T.carga(c.comida, c.piedra, c.gente.length), Math.max(1, Math.ceil((c.llega - sim.tick) / TICKS_PER_DAY))),
    }));
    const cronica = this.cron.slice(-6).reverse().map((h) => `${fechaCorta(h.t)} · ${h.x}`);
    const v: PuebloView = {
      actual: this.actual, tope: this.tope(), ciudades: filas, fundar: { ok: ok.ok, causa: ok.causa, lugares: ok.ok ? this.lugares() : [] },
      caravanas, cronica, aqui: { comida: Math.floor(sim.stock.food), piedra: Math.floor(sim.stock.stone) },
    };
    this.indepHook?.vista(v);
    return v;
  }

  // ------------------------------------------------------------------ bloque

  serialize(): ArrayBuffer {
    const blobs: Uint8Array[] = [];
    const meta = this.durmiendo
      ? { f: CIUDADES_FORMAT, stub: 1, actual: this.actual }
      : {
          f: CIUDADES_FORMAT,
          actual: this.actual,
          sig: this.sig,
          hist: this.hist,
          exped: this.exped,
          ordenes: this.ordenes,
          caravanas: this.caravanas,
          sigCar: this.sigCar,
          cron: this.cron,
          alias: this.alias,
          nombresG: this.nombresG,
          rngP: this.rngP,
          era: this.era,
          instP: this.instP,
          estabP: this.estabP,
          valsP: this.valsP,
          noticias: this.noticias,
          ciudades: this.ciudades.map((c) => {
            if (c.blob) blobs.push(c.blob);
            return { ...c, blob: c.blob ? blobs.length - 1 : -1 };
          }),
        };
    const json = new TextEncoder().encode(JSON.stringify(meta));
    let total = 8 + json.length;
    for (const b of blobs) total += 4 + b.length;
    const out = new Uint8Array(total);
    const dv = new DataView(out.buffer);
    dv.setUint32(0, CIUDADES_FORMAT, true);
    dv.setUint32(4, json.length, true);
    out.set(json, 8);
    let o = 8 + json.length;
    for (const b of blobs) {
      dv.setUint32(o, b.length, true);
      out.set(b, o + 4);
      o += 4 + b.length;
    }
    return out.buffer;
  }

  restore(d: CiudadesBlob): void {
    this.actual = d.actual;
    if (d.stub) {
      this.durmiendo = true;
      return;
    }
    this.durmiendo = false;
    this.sig = d.sig!;
    this.hist = d.hist!;
    this.exped = d.exped ?? null;
    this.ordenes = d.ordenes ?? [];
    // Formato 1 (tramo 1): lo del tramo 2 empieza en cero (nuevaCiudad pone lo que falta).
    this.ciudades = d.ciudades!.map((c) => nuevaCiudad({ ...c, blob: c.blob >= 0 ? d.blobs[c.blob] : null }));
    this.caravanas = d.caravanas ?? [];
    this.sigCar = d.sigCar ?? 1;
    this.cron = d.cron ?? [];
    this.alias = d.alias ?? {};
    this.nombresG = d.nombresG ?? {};
    this.rngP = d.rngP?.length === 4 ? d.rngP : [...new Rng(this.sim.seed, "pueblo").s];
    this.era = d.era ?? erasOf(this.sim)?.st.era ?? 0;
    this.instP = d.instP ?? -1;
    this.estabP = d.estabP ?? -1;
    this.valsP = d.valsP ?? [];
    this.noticias = d.noticias ?? [];
    for (const c of this.ciudades) if (c.id !== 0 && c.apego === 0 && d.f < 2) c.apego = metaApego(this.causas(c));
  }
}

interface CiudadesBlob {
  f: number;
  stub?: number;
  actual: number;
  sig?: number;
  hist?: Muestra[];
  exped?: Expedicion | null;
  ordenes?: [number, number, number][];
  ciudades?: (Omit<Ciudad, "blob"> & { blob: number })[];
  blobs: Uint8Array[];
  caravanas?: Caravana[];
  sigCar?: number;
  cron?: HechoPueblo[];
  alias?: Record<string, number>;
  nombresG?: Record<string, string>;
  rngP?: number[];
  era?: number;
  instP?: number;
  estabP?: number;
  valsP?: number[];
  noticias?: [number, string, string, string][];
}

/** Lee y valida un bloque "ciudades" (lanza si está dañado). */
export function parseCiudadesBlob(buf: ArrayBuffer): CiudadesBlob {
  const u8 = new Uint8Array(buf);
  const dv = new DataView(buf);
  if (u8.length < 8) throw new Error("ciudades: bloque corto");
  const f = dv.getUint32(0, true);
  if (f > CIUDADES_FORMAT) throw new LoadError(NEWER_SAVE, `ciudades: formato ${f}`);
  if (f !== CIUDADES_FORMAT && f !== 1) throw new Error(`ciudades: formato ${f}`);
  const jl = dv.getUint32(4, true);
  if (8 + jl > u8.length) throw new Error("ciudades: JSON corto");
  const d = JSON.parse(new TextDecoder().decode(u8.subarray(8, 8 + jl))) as CiudadesBlob;
  d.f = f;
  if (!Number.isInteger(d.actual)) throw new Error("ciudades: actual");
  d.blobs = [];
  let o = 8 + jl;
  while (o < u8.length) {
    if (o + 4 > u8.length) throw new Error("ciudades: archivo corto");
    const n = dv.getUint32(o, true);
    if (o + 4 + n > u8.length) throw new Error("ciudades: archivo corto");
    d.blobs.push(u8.slice(o + 4, o + 4 + n));
    o += 4 + n;
  }
  if (!d.stub) {
    if (!Array.isArray(d.ciudades) || !Array.isArray(d.hist) || !Number.isInteger(d.sig)) throw new Error("ciudades: dañado");
    if (!d.ciudades.some((c) => c.id === d.actual)) throw new Error("ciudades: falta la actual");
    for (const c of d.ciudades) if (c.blob >= d.blobs.length || (c.id !== d.actual && (c.blob < 0 || !c.res))) throw new Error("ciudades: ciudad dormida sin archivo");
  }
  return d;
}

const modules = new WeakMap<Sim, CiudadesModule>();

export function ciudadesOf(sim: Sim): CiudadesModule | undefined {
  return modules.get(sim);
}

/** Instala el pueblo (lo llama registerSystems después de la crónica). */
export function installCiudades(sim: Sim, st: SystemsState, register: RegisterFn): CiudadesModule {
  const mod = new CiudadesModule(sim, st, register);
  const blob = sim.restoreBlobs?.[CIUDADES_BLOB];
  if (blob) {
    mod.restore(parseCiudadesBlob(blob));
    delete sim.restoreBlobs![CIUDADES_BLOB];
  } else mod.initPrincipal();
  modules.set(sim, mod);
  const cr = cronicaOf(sim);
  if (cr) cr.ciudad = mod.actual;
  sim.onCommand("ciudad", (_s, cmd) => {
    if (cmd.type === "ciudad" && !mod.durmiendo) mod.orden(cmd);
  });
  sim.onCommand("choose", (_s, cmd) => {
    if (cmd.type !== "choose" || mod.durmiendo) return;
    if (!mod.responder(cmd.card, cmd.option)) mod.choose(cmd.card, cmd.option);
  });
  // DREV-02: la era es del pueblo (eras/meters.ts suma lo de las otras ciudades).
  puebloDe.set(sim, () => (mod.durmiendo ? null : mod.medidaPueblo()));
  sim.addSystem({ name: "ciudades", period: PERIOD, offset: OFFSET, run: () => (mod.durmiendo ? undefined : mod.run()) });
  sim.saveHooks.set(CIUDADES_BLOB, () => mod.serialize());
  return mod;
}

// ------------------------------------------------------------------ la aldea hija

interface Hija {
  id: number;
  seed: number;
  site: ReturnType<typeof siteAt>;
  tick: number;
  gente: Fundador[];
  comida: number;
  piedra: number;
  era: number;
  nombre: string;
  w: number;
  h: number;
  d: number;
  /** El bloque "historia" de la madre (la misma historia previa; historia/caida.ts). */
  historia?: ArrayBuffer;
}

/** El bloque "ciudades" de una partida dormida: solo quién es. */
function stubBlob(id: number): ArrayBuffer {
  const m = { f: CIUDADES_FORMAT, stub: 1, actual: id };
  const json = new TextEncoder().encode(JSON.stringify(m));
  const out = new Uint8Array(8 + json.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, CIUDADES_FORMAT, true);
  dv.setUint32(4, json.length, true);
  out.set(json, 8);
  return out.buffer;
}

/**
 * Hace la partida de la aldea hija (mapa del lugar, los fundadores con lo que son y lo que saben, la comida que
 * llevaron, la era de la madre) y la devuelve guardada: nace dormida.
 */
function crearHija(register: RegisterFn, h: Hija): Uint8Array {
  const b = new Sim({ w: h.w, h: h.h, d: h.d, seed: h.seed, site: h.site, colonists: 0 });
  b.tick = h.tick;
  const spots = b.freeSpotsNear(h.w >> 1, h.h >> 1, 0, h.gente.length);
  for (let k = 0; k < h.gente.length; k++) b.spawn(spots[k % Math.max(1, spots.length)], Tier.Detailed, h.gente[k].name);
  b.restoreBlobs = { [CIUDADES_BLOB]: stubBlob(h.id), ...(h.historia ? { [HISTORIA_BLOB]: h.historia } : {}) };
  register(b);
  const sab = saberOf(b);
  if (sab) sab.known.fill(0);
  ponerFicha(b, h.gente, h.gente.map((_, k) => b.agents.nameId[k]));
  sab?.adoptarPortadores();
  const er = erasOf(b);
  if (er) er.st.era = h.era;
  b.stock.food = h.comida;
  b.stock.stone = h.piedra;
  b.stock.ore = 0;
  b.cards = [];
  b.cronica?.record({ t: b.tick, k: HechoTipo.Fundacion, i: 3, n: h.gente.length });
  b.cronica?.record({ t: b.tick, k: HechoTipo.Otro, i: 3, x: T.cronicaFunda(h.gente.length, h.nombre) });
  for (const f of b.settleHooks) f();
  return new Uint8Array(saveSim(b));
}

/**
 * Pone la ficha de quienes llegan de otra ciudad en las personas `ids` de `b` (ya creadas con su colono): lo que son,
 * su edad, sus lazos entre ellos (sin los lazos al azar que da crear a alguien) y lo que saben (DREV-02: el saber
 * viaja con su portador).
 */
function ponerFicha(b: Sim, gente: Fundador[], ids: number[]): void {
  const pe = b.people instanceof People ? b.people : null;
  if (pe) {
    for (let k = 0; k < gente.length; k++) {
      const f = gente[k];
      const p = ids[k];
      pe.ponerColumnas(p, f.cols);
      pe.age0[p] = Math.min(255, f.age);
      pe.born[p] = b.tick;
      for (let i = 0; i < MAX_RELATIONS; i++) pe.relO[p * MAX_RELATIONS + i] = 0;
    }
    for (let k = 0; k < gente.length; k++) {
      const f = gente[k];
      const p = ids[k];
      if (f.pareja >= 0) pe.setRelation(p, ids[f.pareja], RelKind.Pareja, 80);
      for (const par of [f.madre, f.padre]) {
        if (par < 0) continue;
        const q = ids[par];
        pe.setRelation(p, q, RelKind.Familia, 70);
        pe.setRelation(q, p, RelKind.Familia, 90);
        if (par === f.madre) pe.mother[p] = q + 1;
        else pe.father[p] = q + 1;
      }
    }
  }
  const sab = saberOf(b);
  if (sab)
    for (let k = 0; k < gente.length; k++)
      for (const id of gente[k].saber) {
        const d = DESCUBRIMIENTOS.findIndex((x) => x.id === id);
        if (d >= 0) sab.darSaber(ids[k], d);
      }
}

/** Una ciudad con lo del tramo 2 en cero (lo que falte en `c`). */
function nuevaCiudad(c: Partial<Ciudad> & Pick<Ciudad, "id" | "nombre" | "glosa" | "x" | "y" | "seed" | "fundada" | "durmio" | "res" | "rng" | "tasas" | "hist" | "blob">): Ciudad {
  return {
    encargo: 0, tributo: 0, gob: -1, nombrados: [], vals: [], apego: 0, favor: 0, dio: 0, recibio: 0, recibioRec: 0, hambreRec: 0, hVisto: 0,
    parientes: 0, deriva: 0, dialecto: null, fijos: [], pet: null, petUlt: 0, ruptura: 0, llegan: [], saberIds: [], sucesos: [],
    ...c,
  };
}

/** Valores medios (cultura) de los vivos de una ciudad despierta. */
function valsDe(sim: Sim): number[] {
  const pe = sim.people instanceof People ? sim.people : null;
  if (!pe) return [];
  const ag = sim.agents;
  const filas: ArrayLike<number>[] = [];
  for (let a = 0; a < ag.count; a++) {
    if (ag.tier[a] === Tier.Free || ag.activity[a] === Activity.Dead) continue;
    const p = ag.nameId[a];
    filas.push(pe.value.subarray(p * NUM_VALUES, p * NUM_VALUES + NUM_VALUES));
  }
  return mediaVals(filas);
}

function mediaVals(filas: ArrayLike<number>[]): number[] {
  const out = new Array<number>(NUM_VALUES).fill(0);
  let n = 0;
  for (const v of filas) {
    if (v.length < NUM_VALUES) continue;
    for (let i = 0; i < NUM_VALUES; i++) out[i] += v[i];
    n++;
  }
  return n ? out.map((x) => Math.round(x / n)) : [];
}

/** Los adultos de más edad de la ciudad despierta, con su ficha (de ahí sale el gobernador). */
function nombradosDe(m: CiudadesModule): Nombrado[] {
  const sim = m.sim;
  const pe = sim.people instanceof People ? sim.people : null;
  if (!pe) return [];
  const ag = sim.agents;
  const ps: number[] = [];
  for (let a = 0; a < ag.count; a++) if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead && pe.ageOf(ag.nameId[a]) >= ADULT_AGE) ps.push(ag.nameId[a]);
  ps.sort((a, b) => pe.ageOf(b) - pe.ageOf(a) || a - b);
  return ps.slice(0, NOMBRADOS_MAX).map((p) => ({ nombre: sim.names[p], amb: pe.facet[p * NUM_FACETS + F.ambicion], vals: Array.from(pe.value.subarray(p * NUM_VALUES, p * NUM_VALUES + NUM_VALUES)), g: m.gid(m.actual, p) }));
}

/** "Año 2, verano". */
function fechaCorta(t: number): string {
  const d = dateOf(t);
  return `Año ${d.year}, ${SEASONS[d.season]}`;
}

// ------------------------------------------------------------------ ir a mirar otra ciudad

/** Corre la ciudad despierta hasta el alba (se va a mirar otra al empezar un día: el reloj salta días enteros). */
export function alAlba(sim: Sim): void {
  while (sim.tick % TICKS_PER_DAY !== 0) sim.step();
}

/** ¿Se puede ir a mirar la ciudad `id` ahora? */
export function puedeIr(sim: Sim, id: number): { ok: boolean; causa: string } {
  const m = ciudadesOf(sim);
  const c = m?.entry(id);
  if (!m || !c || m.durmiendo) return { ok: false, causa: "No hay tal ciudad." };
  if (id === m.actual) return { ok: false, causa: "Ya estás ahí." };
  if (!c.blob || !c.res) return { ok: false, causa: DAMAGED_SAVE };
  if (sim.tick - c.durmio < DESPIERTA_MIN_TICKS) return { ok: false, causa: T.muyPronto };
  const no = m.indepHook?.noIr(id);
  if (no) return { ok: false, causa: no };
  return { ok: true, causa: "" };
}

/** Duerme la ciudad despierta `dias` días y la despierta (sin otra ciudad): la prueba de fidelidad y la medida del despertar. */
export function ensayoSueno(sim: Sim, dias: number, cadaDia?: (r: Resumen) => void): Sim {
  const m = ciudadesOf(sim);
  if (!m || m.durmiendo) throw new Error("ensayoSueno: sin pueblo");
  if (sim.tick % TICKS_PER_DAY !== 0) throw new Error("ensayoSueno: solo al alba");
  for (const f of sim.settleHooks) f();
  const e = m.entry(m.actual)!;
  const tasas = m.tasasDe(e);
  const res = nuevoResumen({ pop: sim.agents.alive, food: sim.stock.food, stone: sim.stock.stone, saber: sim.saber?.counts().known ?? 0 }, tasas);
  const viajan = bloquesDelPueblo(sim);
  m.durmiendo = true;
  const blob = saveSim(sim);
  m.durmiendo = false;
  for (let d = 0; d < dias; d++) {
    pasoDormido(res, sim.tick + d * TICKS_PER_DAY);
    cadaDia?.(res);
  }
  const pueblo = m.serialize();
  const b = loadSim(blob);
  b.tick = sim.tick + dias * TICKS_PER_DAY;
  b.restoreBlobs = { ...(b.restoreBlobs ?? {}), [CIUDADES_BLOB]: pueblo, ...viajan };
  m.register(b);
  aplicarSueno(b, res);
  return b;
}

/**
 * Va a mirar la ciudad `id`: la despierta se duerme (se guarda dentro del pueblo con su resumen), la otra se carga,
 * su reloj salta hasta hoy y se le aplica lo que hizo dormida. Pide estar al alba (ver `alAlba`). Devuelve la Sim
 * nueva ya con sus sistemas (y su buscador de caminos), o lanza sin tocar la ciudad de partida si algo falla.
 */
export function irA(simA: Sim, id: number): { sim: Sim; pf: PathFinder } {
  const mA = ciudadesOf(simA);
  const ok = puedeIr(simA, id);
  if (!mA || !ok.ok) throw new Error(ok.causa);
  if (simA.tick % TICKS_PER_DAY !== 0) throw new Error("irA: solo al alba");
  for (const f of simA.settleHooks) f();
  const antes = mA.serialize();
  try {
    const tick = simA.tick;
    const eA = mA.entry(mA.actual)!;
    const tasas = mA.tasasDe(eA);
    dormirse(mA, eA);
    eA.res = nuevoResumen({ pop: simA.agents.alive, food: simA.stock.food, stone: simA.stock.stone, saber: simA.saber?.counts().known ?? 0 }, tasas);
    eA.tasas = tasas;
    eA.durmio = tick;
    eA.hist = mA.hist;
    const mundoA = simA.saveHooks.get(WORLD_BLOB)?.();
    const idiomaA = simA.saveHooks.get(IDIOMA_BLOB)?.();
    const exteriorA = simA.saveHooks.get(EXTERIOR_BLOB)?.();
    const grandesA = simA.saveHooks.get(GRANDES_BLOB)?.();
    const viajan = bloquesDelPueblo(simA);
    mA.durmiendo = true;
    eA.blob = new Uint8Array(saveSim(simA));
    mA.durmiendo = false;
    const eB = mA.entry(id)!;
    const blobB = eB.blob!;
    const res = eB.res!;
    eB.blob = null;
    eB.res = null;
    mA.ordenes.push([tick, mA.actual, id]);
    mA.actual = id;
    mA.hist = eB.hist ?? [];
    eB.hist = null;
    const pueblo = mA.serialize();
    const b = loadSim(blobB.slice().buffer);
    b.tick = tick;
    b.restoreBlobs = { ...(b.restoreBlobs ?? {}), [CIUDADES_BLOB]: pueblo };
    // El mundo y la lengua son del pueblo: viajan con la ciudad despierta (los clanes, sus relaciones y los nombres dados).
    const rb = b.restoreBlobs;
    if (mundoA && rb[WORLD_BLOB]) rb[WORLD_BLOB] = mezclarMundo(mundoA, rb[WORLD_BLOB]);
    if (idiomaA && rb[IDIOMA_BLOB] && mismaLengua(idiomaA, rb[IDIOMA_BLOB])) rb[IDIOMA_BLOB] = idiomaA;
    // Fase 8: lo que se sabe de fuera también es del pueblo (src/core/exterior).
    const ext = exteriorA ? mezclarExterior(exteriorA, rb[EXTERIOR_BLOB]) : undefined;
    if (ext) rb[EXTERIOR_BLOB] = ext;
    // Fase 8e, C4: las Grandes son del mundo (su vida, sus muertes, las nuevas); la escalera es de cada ciudad.
    const gra = grandesA ? mezclarGrandes(grandesA, rb[GRANDES_BLOB]) : undefined;
    if (gra) rb[GRANDES_BLOB] = gra;
    Object.assign(rb, viajan);
    const pf = mA.register(b);
    aplicarSueno(b, res);
    return { sim: b, pf };
  } catch (err) {
    mA.durmiendo = false;
    mA.restore(parseCiudadesBlob(antes));
    throw err;
  }
}

/**
 * Lo que la ciudad despierta deja anotado al dormirse: su cultura, sus nombrados (y el gobernador si murió), lo que
 * sabe, las medidas de la principal (DREV-02) y las peticiones con la carta puesta aquí (vuelven a salir donde se mire).
 */
function dormirse(m: CiudadesModule, e: Ciudad): void {
  const sim = m.sim;
  e.vals = valsDe(sim);
  const sab = saberOf(sim);
  e.saberIds = sab ? DESCUBRIMIENTOS.filter((d) => sab.has(d.id)).map((d) => d.id) : [];
  e.hVisto = 0;
  if (e.id === 0) {
    m.era = erasOf(sim)?.st.era ?? m.era;
    m.valsP = e.vals;
    const ms = erasOf(sim)?.meters();
    m.instP = ms?.find((x) => x.id === "instituciones")?.value ?? -1;
    m.estabP = ms?.find((x) => x.id === "estabilidad")?.value ?? -1;
  } else {
    const gob = e.gob >= 0 ? e.nombrados[e.gob] : undefined;
    e.nombrados = nombradosDe(m);
    const k = gob ? e.nombrados.findIndex((n) => n.g === gob.g) : -1;
    e.gob = k >= 0 ? k : e.nombrados.length ? 0 : -1;
  }
  for (const c of m.ciudades)
    if (c.pet && c.pet.estado === 1 && c.pet.en === m.actual) {
      const card = c.pet.card;
      sim.cards = sim.cards.filter((k) => k.id !== card);
      c.pet = { ...c.pet, estado: 0, llega: sim.tick, card: -1, en: -1 };
    }
}

/** El mundo de B con lo que es del pueblo tomado de A (clanes, relaciones, migrantes, tratos); sus visitas, las de B. */
function mezclarMundo(a: ArrayBuffer, b: ArrayBuffer): ArrayBuffer {
  try {
    const da = JSON.parse(new TextDecoder().decode(new Uint8Array(a)));
    const db = JSON.parse(new TextDecoder().decode(new Uint8Array(b)));
    if (da.seed !== db.seed || da.g !== db.g || da.w !== db.w || da.h !== db.h) return b;
    const out = { ...db, names: da.names, pop: da.pop, rel: da.rel, mig: da.mig, tr: da.tr, gone: da.gone };
    // Fase 9e: los clanes nuevos (hijas que se fueron) también son del pueblo.
    if (da.extra) out.extra = da.extra;
    else delete out.extra;
    return new TextEncoder().encode(JSON.stringify(out)).buffer as ArrayBuffer;
  } catch {
    return b;
  }
}

/** ¿Las dos partidas usan el mismo generador de lengua? (si no, cada una sigue con su registro). */
function mismaLengua(a: ArrayBuffer, b: ArrayBuffer): boolean {
  try {
    return JSON.parse(new TextDecoder().decode(new Uint8Array(a))).v === JSON.parse(new TextDecoder().decode(new Uint8Array(b))).v;
  } catch {
    return false;
  }
}

/** Lo que hizo dormida, aplicado al despertar: comida y piedra, muertes, nacimientos, cavar y bancales. */
export function aplicarSueno(b: Sim, res: Resumen): void {
  const m = ciudadesOf(b)!;
  const c = m.entry(m.actual)!;
  const rng = new Rng(c.seed, `ciudad:${c.id}`);
  rng.setState(c.rng);
  const o = res.obras;
  const firstCard = b.nextCardId;
  b.stock.food = comidaDe(res);
  b.stock.stone = piedraDe(res);
  const pe = b.people instanceof People ? b.people : null;
  const ag = b.agents;
  const vivos = (): number[] => {
    const out: number[] = [];
    for (let a = 0; a < ag.count; a++) if (ag.tier[a] !== Tier.Free && ag.activity[a] !== Activity.Dead) out.push(a);
    return out;
  };
  const partes: string[] = [];
  // La era es del pueblo: la ciudad que despierta sube a la de la principal si quedó atrás.
  const er = erasOf(b);
  if (er && m.era > er.st.era) er.st.era = m.era;
  // Quienes llegaron mientras dormía (mudanzas, envíos con gente) entran ahora con su ficha y su saber.
  const llegaron = c.llegan.length;
  if (llegaron) {
    m.recibirGente(c.llegan);
    c.llegan = [];
    partes.push(T.suenoLlegaron(llegaron));
  }
  // Sucesos raros que tuvo dormida: sus muertos (un adulto al azar de la ciudad) y su hecho en la crónica de aquí.
  let raros = 0;
  for (const su of c.sucesos) {
    for (let k = 0; k < su.muertos && pe?.killHook; k++) {
      const vs = vivos().filter((a) => pe.ageOf(ag.nameId[a]) >= ADULT_AGE);
      if (vs.length <= 1) break;
      pe.killHook(vs[rng.int(vs.length)], su.tipo === "derrumbe" ? "un accidente" : "sus heridas", su.texto);
    }
    b.cronica?.record({ t: b.tick, k: HechoTipo.Otro, i: su.muertos ? 2 : 1, x: `${fechaCorta(su.t)}: ${su.texto}` });
    raros++;
  }
  c.sucesos = [];
  if (raros) partes.push(T.suenoRaros(raros));
  // Muertes: los más viejos primero (a igual edad, el de id menor); las de hambre, después.
  let muertos = 0, hambre = 0;
  if (pe && pe.killHook) {
    for (const [n, cause] of [[o.muer, "vejez"], [o.hambre, "hambre"]] as const)
      for (let k = 0; k < n; k++) {
        const vs = vivos();
        if (vs.length <= 1) break;
        vs.sort((x, y) => pe.ageOf(ag.nameId[y]) - pe.ageOf(ag.nameId[x]) || x - y);
        pe.killHook(vs[0], cause, cause === "hambre" ? "Mientras nadie miraba la ciudad, la comida se acabó." : undefined);
        if (cause === "vejez") muertos++;
        else hambre++;
      }
  }
  // Nacimientos: una mujer adulta con pareja viva, elegida con el azar de la ciudad; sin ninguna, nadie nace.
  let nacidos = 0;
  if (pe && o.nac > 0) {
    for (let k = 0; k < o.nac; k++) {
      const madres = vivos().filter((a) => {
        const p = ag.nameId[a];
        const age = pe.ageOf(p);
        return pe.sex[p] === 0 && age >= ADULT_AGE && age <= 60 && pe.pregUntil[p] === 0 && pe.livingPartner(p) >= 0;
      });
      if (madres.length === 0) break;
      const ma = madres[rng.int(madres.length)];
      const mp = ag.nameId[ma];
      const before = pe.count;
      pe.darALuz(mp, pe.livingPartner(mp), ma, rng);
      if (pe.count > before) {
        // Nació en algún día del sueño, no hoy: así crece como corresponde.
        const span = Math.max(1, res.dias * TICKS_PER_DAY);
        pe.born[before] = Math.max(0, b.tick - rng.int(span));
        nacidos++;
      }
    }
  }
  // Saber nuevo mientras dormía: lo que dio su ritmo de descubrir (hasta 2), entre lo que se podía indagar, para el
  // adulto con más oficio en ello (como una línea que nadie vio cerrar).
  const sab = saberOf(b);
  if (sab && pe && o.saber > 0) {
    for (let k = 0; k < Math.min(2, o.saber); k++) {
      const pos = sab.posibles();
      if (!pos.length) break;
      const id = pos[rng.int(pos.length)];
      const d = DESCUBRIMIENTOS.findIndex((x) => x.id === id);
      const sk = Math.max(0, (SKILLS as readonly string[]).indexOf(DESCUBRIMIENTOS[d].skill));
      const vs = vivos().filter((a) => pe.ageOf(ag.nameId[a]) >= ADULT_AGE).map((a) => ag.nameId[a]);
      if (!vs.length) break;
      vs.sort((x, y) => pe.skillLevel(y, sk) - pe.skillLevel(x, sk) || x - y);
      sab.darSaber(vs[0], d);
      b.cronica?.record({ t: b.tick, k: HechoTipo.Descubrimiento, i: 2, a: vs[0], s: id });
      partes.push(T.suenoSaber(DESCUBRIMIENTOS[d].name.toLowerCase(), (b.names[vs[0]] ?? "").split(" ")[0]));
    }
  }
  // Obras: cavar junto a lo ya cavado (sin abrir agua) y bancales junto a los que hay.
  const cav = cavarSueno(b, Math.min(o.cav, OBRAS_CAV_MAX));
  const hu = b.saber && !b.saber.unlocked("huertos") ? 0 : bancalesSueno(b, o.hu);
  if (cav > 0) partes.push(T.suenoCavo(cav));
  if (hu > 0) partes.push(T.suenoHuertos(hu));
  if (nacidos > 0) partes.push(T.suenoNacio(nacidos));
  if (muertos > 0) partes.push(T.suenoMurio(muertos));
  if (hambre > 0) partes.push(T.suenoHambre(hambre));
  c.rng = [...rng.s];
  // Una sola carta para el despertar: las de cada muerte y nacimiento de recién no se muestran (quedan en la crónica).
  // Las informativas de antes de dormirse ya no dicen nada de hoy; las que esperaban respuesta se resuelven solas con
  // su opción prudente, como siempre.
  b.cards = b.cards.filter((k) => k.id < firstCard && k.options.length > 0);
  const frase = partesFrase(partes);
  b.addCard({
    title: T.suenoTitulo(c.nombre),
    text: partes.length ? T.suenoTexto(res.dias, frase) : T.suenoNada(res.dias),
    options: [],
    gravity: hambre > 0 ? "mala" : "buena",
    cause: T.suenoPorque,
  });
  if (partes.length) b.cronica?.record({ t: b.tick, k: HechoTipo.Otro, i: 2, x: T.cronicaSueno(c.nombre, frase) });
  for (const f of b.settleHooks) f();
}

/** ¿Hay agua junto a la casilla (6 vecinas)? Las obras de sueño nunca cavan hacia el agua (cimiento 13b). */
function junto(b: Sim, i: number, t: Tile): boolean {
  const m = b.map;
  const n = m.w * m.h;
  const x = i % m.w, y = Math.floor(i / m.w) % m.h, z = Math.floor(i / n);
  return (
    (x > 0 && m.tiles[i - 1] === t) || (x < m.w - 1 && m.tiles[i + 1] === t) || (y > 0 && m.tiles[i - m.w] === t) ||
    (y < m.h - 1 && m.tiles[i + m.w] === t) || (z > 0 && m.tiles[i - n] === t) || (z < m.d - 1 && m.tiles[i + n] === t)
  );
}

/** Centro de la gente (en casillas), para crecer desde ahí. */
function centro(b: Sim): { x: number; y: number } {
  const ag = b.agents;
  const m = b.map;
  let sx = 0, sy = 0, n = 0;
  for (let a = 0; a < ag.count; a++) {
    if (ag.tier[a] === Tier.Free || ag.activity[a] === Activity.Dead) continue;
    sx += ag.pos[a] % m.w;
    sy += Math.floor(ag.pos[a] / m.w) % m.h;
    n++;
  }
  return n ? { x: Math.round(sx / n), y: Math.round(sy / n) } : { x: m.w >> 1, y: m.h >> 1 };
}

/**
 * Cava `n` casillas de roca o tierra con reglas fijas: desde el borde de lo ya cavado bajo tierra (o en la
 * superficie si no hay nada abajo), primero lo más cerca de la gente, creciendo como una mancha; sin marcas del
 * jugador encima y sin agua al lado. Devuelve cuántas cavó.
 */
function cavarSueno(b: Sim, n: number): number {
  if (n <= 0) return 0;
  const m = b.map;
  const area = m.w * m.h;
  const c = centro(b);
  const dig = (i: number) => {
    const t = m.tiles[i];
    return (t === Tile.Rock || t === Tile.Soil) && m.marks[i] === Mark.None && !junto(b, i, Tile.Water);
  };
  const open = (i: number) => !TILE_INFO[m.tiles[i]].solid;
  const cand: number[] = [];
  for (let i = area; i < m.size; i++) {
    if (!dig(i)) continue;
    const x = i % m.w, y = Math.floor(i / m.w) % m.h;
    if ((x > 0 && open(i - 1)) || (x < m.w - 1 && open(i + 1)) || (y > 0 && open(i - m.w)) || (y < m.h - 1 && open(i + m.w))) cand.push(i);
  }
  const dist = (i: number) => Math.abs((i % m.w) - c.x) + Math.abs((Math.floor(i / m.w) % m.h) - c.y);
  cand.sort((p, q) => dist(p) - dist(q) || p - q);
  let done = 0;
  const queue = cand;
  for (let k = 0; k < queue.length && done < n; k++) {
    const i = queue[k];
    if (!dig(i)) continue;
    const mat = m.mats[i];
    m.setTile(i, Tile.Open);
    if (mat < b.mined.length && MATERIAL_DEFS[mat]?.kind !== "cubierta") b.mined[mat]++;
    done++;
    const x = i % m.w, y = Math.floor(i / m.w) % m.h;
    for (const j of [x > 0 ? i - 1 : -1, x < m.w - 1 ? i + 1 : -1, y > 0 ? i - m.w : -1, y < m.h - 1 ? i + m.w : -1]) if (j >= 0 && dig(j)) queue.push(j);
  }
  return done;
}

/** Pone `n` bancales en suelo libre junto a los que ya hay (mismo nivel), lo más cerca de la gente primero. */
function bancalesSueno(b: Sim, n: number): number {
  if (n <= 0) return 0;
  const m = b.map;
  const c = centro(b);
  const cand: number[] = [];
  for (let i = 0; i < m.size; i++) {
    if (m.tiles[i] !== Tile.Open || m.marks[i] !== Mark.None) continue;
    if (junto(b, i, Tile.Farm)) cand.push(i);
  }
  const dist = (i: number) => Math.abs((i % m.w) - c.x) + Math.abs((Math.floor(i / m.w) % m.h) - c.y);
  cand.sort((p, q) => dist(p) - dist(q) || p - q);
  let done = 0;
  for (const i of cand) {
    if (done >= n) break;
    if (m.tiles[i] !== Tile.Open) continue;
    m.setTile(i, Tile.Farm);
    done++;
  }
  return done;
}

/** Orden del jugador de la 7b (tipo "ciudad"). */
export type CiudadCommand = Extract<Command, { type: "ciudad" }>;

// ─── Fase 9, tramo 9e: bloques que son del pueblo y viajan con la ciudad despierta ─────────────────────────────────

/**
 * Bloques de otros módulos que son del pueblo entero (como el de las ciudades): al dormirse una ciudad se guardan como
 * un esbozo, y al despertar otra se le pasan los de la que miraba. Hoy: "independencia" (9e).
 */
export const BLOQUES_DEL_PUEBLO = new Set<string>();

function bloquesDelPueblo(sim: Sim): Record<string, ArrayBuffer> {
  const out: Record<string, ArrayBuffer> = {};
  for (const k of BLOQUES_DEL_PUEBLO) {
    const h = sim.saveHooks.get(k);
    if (h) out[k] = h();
  }
  return out;
}
