/**
 * Fase 6a, "Se acomodan solos": lugares para dormir que la colonia pone sola y el reparto diario de esos lugares.
 * Decisión "Construcción: lo hacen ellos, decides tú" (docs/decisiones.md), cimiento 13 y las fichas de la fase 6a en
 * docs/diseno.md. Tajada 1: jergones, rincones de una casilla, el fantasma, Quitar y No aquí. Tajada 2 (este archivo
 * ahora): la vuelta del día por tajadas, el rincón de 1 × 2 y los nichos de 2 × 2 (pareja) y 2 × 3 (con hijos), el
 * corro, "Aquí dormía", las mudanzas con su motivo y el pendiente cuando no hay sitio.
 *
 *  - NECESIDAD MEDIBLE: cada enano N0 lleva cuántas noches seguidas durmió fuera de un lugar suyo (`suelo`) y cuántas
 *    seguidas durmió en el corro (`corro`, un jergón común junto al fuego). Un hogar (una pareja con sus niños, o
 *    alguien solo) con NOCHES_SUELO noches en la piedra pide lugar; una pareja con NOCHES_CORRO noches en el corro pide
 *    un nicho propio. Nada se pone "porque sí".
 *  - DÓNDE: un mapa de interés chico alrededor del ancla (la hoguera encendida más cerca de donde está la colonia; sin
 *    hoguera, el campamento). Se miran las casillas a RADIO o menos del ancla en su nivel, se puntúan con las reglas de
 *    src/content/obras.ts y se guardan las K mejores. Todo en enteros, empates por índice, sin azar y sin caminos (solo
 *    `reachable`, O(1)). En el suelo se tiende un JERGÓN (el corro, a 2 casillas o más de la hoguera). Bajo tierra,
 *    desde una galería, se cava un hueco con una sola boca: RINCÓN de 1 × 2 para quien está solo, NICHO de 2 × 2 para
 *    una pareja y de 2 × 3 si tiene hijos (el jergón chico pegado al de la madre). Las paredes del hueco quedan de roca.
 *  - NO ROMPE NADA (cimiento 13b): nunca sobre una marca, un huerto, una escalera, la hoguera o pegado a ella, ni en
 *    un paso de una casilla, ni cavando junto al agua, ni donde el jugador dijo "No aquí", ni donde quitó una obra hace
 *    menos de un año. Si el jugador marca encima, la obra se desarma sola.
 *  - SE VE ANTES (cimiento 13c): la obra nace como FANTASMA y el trabajo empieza un día después. La tarjeta de la
 *    casilla dice para quién es, por qué se hizo y por qué ahí, con Quitar / No aquí. Si no hay sitio, Pendientes lo
 *    dice con la causa que más pesó (prohibido, paso, agua o nada libre).
 *  - REPARTO DIARIO (cimiento 13d): cada hogar tiene un lugar; nadie se muda sin motivo (unión, nicho nuevo, crecer,
 *    muerte) y cada mudanza se dice en la barra con su motivo. Si muere quien dormía en un lugar y no queda pareja, su
 *    jergón se enrolla y el lugar queda vacío DIAS_VACIO días ("Aquí dormía").
 *  - DORMIR: con sueño, un enano con lugar hecho camina hasta su jergón (en un nicho, cada uno al suyo) y duerme ahí:
 *    en un rincón o nicho, "Durmió en una buena cama"; en el corro, "Durmió en el corro, entre todos". Sin lugar, o si
 *    no llega, duerme donde está ("Durmió sobre la piedra pelada").
 *  - EL FUEGO VA PRIMERO: un jergón lleva TALLOS_JERGON de combustible si sobran por encima de la reserva de las
 *    hogueras; si no, se tiende con musgo del suelo (sin costo) y la tarjeta lo dice.
 *
 * COSTO (cimiento 7): la vuelta del día va en OB_SLICES tajadas (una cada OB_PERIOD ticks, como la del saber): ocho de
 * censo (quién es de qué hogar, un octavo de las ranuras cada una), el reparto (al alba), los deseos y el ancla, diez de
 * búsqueda (unas filas de la ventana cada una) y la que crea los fantasmas. Ninguna pasa de unas décimas de
 * milisegundo con 500 N0 + 10 000 N1 (obras.test.ts). Lo que una tajada deja para la siguiente (`Vuelta`) se guarda en
 * el bloque, así que guardar a mitad del día y seguir es igual a no guardar. La validación de las obras (cada
 * VALIDAR_PERIODO ticks) recorre solo la lista de obras. Los N1 no duermen ni tienen lugar.
 *
 * Estado en el bloque "obras" (JSON, OBRAS_FORMAT 2; el 1 de la tajada 1 carga: sus rincones son de una casilla), que
 * entra en stateHash. Una partida vieja sin bloque empieza sin obras: la colonia se acomoda en los días siguientes.
 */
import { Activity, Tier } from "../agents";
import { Mark, Tile, TILE_INFO, type GameMap } from "../map";
import type { Sim, Command } from "../sim";
import type { PathFinder } from "../path";
import type { SystemsState } from "./state";
import { cancelJob, releaseJob } from "./jobs";
import { JOB_CARVE, JOB_JERGON, JOB_NICHO, JOB_TALLADO } from "./worktypes";
import { TICKS_PER_DAY, dateOf, SEASONS } from "../calendar";
import { MATERIAL_DEFS } from "../materials";
import { VALUES, VALUE_SHOWN } from "../people/data";
import {
  HEARTH_RADIUS,
  FUEL_TARGET_DAYS,
  FUEL_TICKS,
  EMBER_RADIUS,
  NOCHES_SUELO,
  OBRAS_RADIO as RADIO,
  K_CANDIDATAS,
  OBRAS_DIA_BASE,
  OBRAS_DIA_POR,
  FANTASMA_TICKS,
  OBRAS_VALIDAR_PERIOD,
  VETO_TICKS,
  NOAQUI_R,
  DESCANSO_EXTRA,
  CAMA_NODOS,
  CAMA_CAMINOS_TICK,
  TALLADO_PIDE,
  TALLADO_NO_TICKS,
  OB_P_DIST as P_DIST,
  OB_P_FUEGO as P_FUEGO,
  OB_P_ABRIGO as P_ABRIGO,
  OB_P_AGUA as P_AGUA,
  OB_P_BAJO as P_BAJO,
  OB_P_PASO as P_PASO,
} from "./tuning";
import { stoneAgeOf, stoneAgeSystemOf } from "./stoneage";
import { vistaOf } from "./vista";
import { HechoTipo } from "../cronica/api";
import {
  OBRAS,
  ObraTipo,
  Regla,
  REGLAS,
  ZONA_PROHIBIDA,
  TALLOS_JERGON,
  TEXTOS,
  NICHO_NOMBRE,
  NICHO_UN,
  NOCHES_CORRO,
  DIAS_VACIO,
  SinSitio,
  SIN_SITIO,
  Autonomia,
  PROPUESTA_TALLADO,
  PIDEN,
  MOMENTO,
} from "../../content/obras";

export const OBRAS_BLOB = "obras";
const OBRAS_FORMAT = 2;

// ------------------------------------------------------------------ números (los de ajuste, en tuning.ts)

export { NOCHES_SUELO, NOCHES_CORRO, RADIO };
/** Ticks que un lugar queda vacío cuando muere quien dormía ahí. */
export const VACIO_TICKS = DIAS_VACIO * TICKS_PER_DAY;
/** Ticks de trabajo de cada obra (de los datos); el nicho, por casilla cavada. */
const JERGON_TICKS = OBRAS[ObraTipo.Jergon].ticks;
const TALLADO_TICKS = OBRAS[ObraTipo.Tallado].ticks;
const NICHO_TICKS = OBRAS[ObraTipo.Nicho].ticks + TILE_INFO[Tile.Rock].digTime;

// ------------------------------------------------------------------ la vuelta del día por tajadas

/** Tajadas de la vuelta del día y ticks entre una y otra. */
export const OB_SLICES = 24;
export const OB_PERIOD = TICKS_PER_DAY / OB_SLICES;
/**
 * Tajadas: 0..S_CENSO-1 censo de hogares; S_HOGARES los arma y S_MARCAS marca a cada persona del censo; S_REPARTO reparte los lugares (al alba) y S_CAMAS dice a
 * cada uno el suyo (y las mudanzas); S_DESEOS y la siguiente juntan los pedidos (mitad de los hogares cada una); S_ANCLA
 * elige dónde buscar; S_BUSCAR_N tajadas de búsqueda, y S_CREAR y la última crean los fantasmas (mitad cada una).
 */
const S_CENSO = 6;
const S_HOGARES = 6;
const S_MARCAS = 7;
const S_REPARTO = 8;
const S_CAMAS = 9;
const S_DESEOS = 10;
const S_ANCLA = 12;
const S_BUSCAR0 = 13;
const S_BUSCAR_N = 9;
const S_CREAR = S_BUSCAR0 + S_BUSCAR_N;
/** Tick del día del reparto (al alba, como la tajada 1) y de la tajada 0 (la tarde anterior). */
const T_REPARTO = 29;
const OB_T0 = (T_REPARTO - S_REPARTO * OB_PERIOD + TICKS_PER_DAY) % TICKS_PER_DAY;

/** Tajada (0..OB_SLICES-1) que corre en `tick`. */
export function obSliceAt(tick: number): number {
  const d = (((tick - OB_T0) % TICKS_PER_DAY) + TICKS_PER_DAY) % TICKS_PER_DAY;
  return Math.floor(d / OB_PERIOD);
}

/** Primeras veces que ya pasaron (bits): la primera obra sola, la primera noche en un lugar propio, el primer nicho. */
const HITO_OBRA = 1;
const HITO_NOCHE = 2;
const HITO_HECHA = 4;
const HITO_NICHO = 8;
/** Ya salió la primera carta de propuesta (la que lleva al pie el ajuste "¿Cuánto hacen solos?"). */
const HITO_CARTA = 16;
/** Artesanía (índice en VALUES): rechazar el rincón de tallado pesa solo a quien la valora. */
const V_ARTESANIA = VALUES.findIndex((v) => v.id === "artesania");

/** Por qué se pidió la obra. */
export const enum Motivo {
  Suelo = 0,
  Pareja = 1,
}

/** Marcas por persona del censo (Obras.marcar). */
const VIVO = 1;
const CABEZA = 2;
const MAYOR = 4;

/** Direcciones del plano (norte, este, sur, oeste). */
const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];
/** Vecinas de una casilla (las 4 del plano, arriba y abajo): arreglo de trabajo de `valida`, sin crear objetos. */
const NB6 = new Int32Array(6);

export const enum ObraEstado {
  Fantasma = 0,
  EnObra = 1,
  Hecha = 2,
}

export interface Obra {
  /** La casilla del jergón de la cabeza del hogar (la clave de la obra). */
  pos: number;
  tipo: ObraTipo;
  estado: ObraEstado;
  /** Persona dueña (cabeza del hogar) o -1 si está libre. */
  dueno: number;
  /** Quién la hizo (persona) o -1. */
  autor: number;
  /** Tick en que nació (fantasma) y en que empieza el trabajo. */
  dia: number;
  inicio: number;
  /** Las dos reglas que más pesaron (Regla) o -1. */
  r1: number;
  r2: number;
  /** La necesidad: quién la pidió y cuántas noches (para la causa en la tarjeta), y por qué (Motivo). */
  quien: number;
  noches: number;
  motivo: Motivo;
  /** Tallos (combustible) que lleva: se devuelven al quitarla. */
  tallos: number;
  /** Casillas que se cavan, de la boca hacia adentro ([] en un jergón). */
  celdas: number[];
  /** Jergones: [cabeza, pareja, niño] (en un jergón, [pos]). */
  camas: number[];
  /** "Aquí dormía": vacío hasta este tick (0 = no) y quién dormía (persona o -1). */
  vacia: number;
  difunto: number;
  /** Espera el sí del jugador (con "Preguntan todo", o la propuesta de una carta): no empieza sin él. */
  pide: boolean;
}

/** Un hogar que pide lugar hoy (se guarda en la vuelta). */
interface Want {
  head: number;
  quien: number;
  noches: number;
  elder: boolean;
  /** Tamaño que necesita: 1 (solo), 2 (pareja o uno con hijos), 3 (pareja con hijos). */
  size: number;
  motivo: Motivo;
  /** Su hogar (índice en la vuelta). */
  hi: number;
}

/** Una candidata del día: el jergón en `pos`, o un hueco desde la galería `g` hacia `d` (perpendicular `pp`). */
interface Cand {
  pos: number;
  tipo: ObraTipo;
  score: number;
  r1: number;
  r2: number;
  g: number;
  d: number;
  pp: number;
  /** Tamaño más grande que cabe (1..3; 0 en un jergón). */
  max: number;
  /** Ya se usó (o ya no cabe) al crear. */
  u: boolean;
}

/** Lo que una tajada deja a la siguiente (se guarda: guardar a mitad = no guardar). */
class Vuelta {
  /** true si la vuelta empezó en la tajada 0 (si no, se espera a la próxima). */
  ok = false;
  /** Ranuras del censo (ag.count al empezar). */
  n = 0;
  /** Por ranura: cabeza de su hogar (persona) o -1, y su etapa de la vida en el censo (0 niño, 1 adulto, 2 mayor). */
  head = new Int32Array(0);
  stg = new Uint8Array(0);
  /** Hogares, planos (sin objetos por hogar): cabeza de cada uno, dónde empiezan sus ranuras en `hs` y las ranuras. */
  nh = 0;
  hh = new Int32Array(0);
  ho = new Int32Array(1);
  hs = new Int32Array(0);
  want: Want[] = [];
  anchor = -1;
  fuego = false;
  cap = 0;
  cands: Cand[] = [];
  /** Candidatas válidas vistas (no solo las K guardadas) y casillas descartadas por causa (SinSitio). */
  total = 0;
  rz = [0, 0, 0, 0];
  /** Lo que van creando las dos tajadas de crear: próximo pedido, cuántas, los que se quedaron sin y la primera. */
  wi = 0;
  made = 0;
  faltan = 0;
  m0para = "";
  m0tipo: number = ObraTipo.Jergon;
  m0motivo: number = Motivo.Suelo;

  start(n: number): void {
    this.ok = true;
    this.n = n;
    if (this.head.length < n) {
      this.head = new Int32Array(n);
      this.stg = new Uint8Array(n);
    }
    this.head.fill(-1, 0, n);
    this.nh = 0;
    this.hh = new Int32Array(0);
    this.ho = new Int32Array(1);
    this.hs = new Int32Array(0);
    this.want = [];
    this.anchor = -1;
    this.fuego = false;
    this.cap = 0;
    this.cands = [];
    this.total = 0;
    this.rz = [0, 0, 0, 0];
    this.wi = 0;
    this.made = 0;
    this.faltan = 0;
    this.m0para = "";
    this.m0tipo = ObraTipo.Jergon;
    this.m0motivo = Motivo.Suelo;
  }

  clear(): void {
    this.start(0);
    this.ok = false;
  }
}

interface SavedVuelta {
  ok: boolean;
  n: number;
  /** Ternas [ranura, cabeza, etapa] de las ranuras con hogar. */
  head: number[];
  /** Hogares planos: cabezas, comienzos y ranuras. */
  hh?: number[];
  ho?: number[];
  hs?: number[];
  want: number[][];
  anchor: number;
  fuego: boolean;
  cap: number;
  cands: number[][];
  total: number;
  rz: number[];
  /** Crear a medias: [próximo pedido, cuántas, sin lugar, tipo y motivo de la primera] y para quién era la primera. */
  cr?: number[];
  m0?: string;
}

interface SavedBlock {
  v: number;
  obras: unknown[][];
  campo: number;
  cama: number[];
  slot: number[];
  suelo: number[];
  corro?: number[];
  prohibidas: number[];
  vetadas: [number, number][];
  propias: number;
  enSuelo: number;
  dichoDia: number;
  hitos: number;
  sinSitio: number;
  sinCausa?: number;
  sinPos?: number;
  vuelta?: SavedVuelta;
  /** Fase 6a, cierre: el ajuste, el rincón de tallado (como una fila de `obras`), su carta, el veto y las tallas. */
  au?: number;
  tall?: unknown[] | null;
  tallCard?: number;
  tallNo?: number;
  tallas?: number[];
}

/** Lo que la tarjeta de una casilla dice de su obra (lo arma el worker). */
export interface ObraInfo {
  nombre: string;
  estado: "fantasma" | "en obra" | "hecha";
  para: string;
  texto: string;
  porque: string[];
  causa: string;
  cuando: string;
  /** Una nota más (tallos o musgo, el hueco que queda, "Aquí dormía"). */
  nota: string;
  /** Espera tu sí (Sí / No en la tarjeta); `mover`: además se puede mover (la propuesta del rincón de tallado). */
  pide?: boolean;
  mover?: boolean;
  /** Ícono de la tarjeta. */
  icono?: string;
}

/** El pendiente de "no hay sitio" (Pendientes): la causa y dónde mirar. */
export interface ObrasPendiente {
  texto: string;
  x: number;
  y: number;
  z: number;
}

/** Lo que la barra y Pendientes saben de las obras solas (foto lenta). */
export interface ObrasSlow {
  enMarcha: number;
  pendiente: ObrasPendiente | null;
  /** El ajuste "¿Cuánto hacen solos?" (0, 1 o 2). */
  nivel: number;
  /** Obras que esperan tu sí y dónde está la primera. */
  piden: ObrasPendiente | null;
}

const modules = new WeakMap<Sim, Obras>();

/** El módulo de obras de una Sim (undefined sin registerSystems). */
export function obrasOf(sim: Sim): Obras | undefined {
  return modules.get(sim);
}

type PeopleExtra = Sim["people"] & { livingPartner?: (p: number) => number; agentOf?: Int32Array; dead?: Uint8Array };
const firstName = (sim: Sim, pid: number) => (sim.names[pid] ?? "alguien").split(" ")[0];
const joinY = (a: string[]) => (a.length <= 1 ? (a[0] ?? "") : `${a.slice(0, -1).join(", ")} y ${a[a.length - 1]}`);

/** Tamaño de un hueco por su número de casillas (boca y fondo → 1, boca y sala de 2 × 2 → 2, boca y sala de 2 × 3 → 3;
 * el rincón de una casilla de la tajada 1 → 1). */
const sizeOf = (o: Obra) => (o.celdas.length >= 7 ? 3 : o.celdas.length >= 5 ? 2 : 1);

export class Obras {
  obras: Obra[] = [];
  /** Casilla (de cualquier parte de la obra) → obra (derivado de `obras`). */
  private byPos = new Map<number, Obra>();
  /** Campamento: ancla sin hoguera (se elige una vez y se conserva mientras sea caminable). -1 = sin elegir. */
  campo = -1;
  /** Por ranura de colono: casilla (clave de la obra) de su lugar (-1 = ninguno), persona de la ranura, noches en el
   * suelo y noches seguidas en el corro. */
  cama = new Int32Array(0);
  slot = new Int32Array(0);
  suelo = new Uint8Array(0);
  corro = new Uint8Array(0);
  /** Zonas "No aquí" (casillas) y casillas vetadas por Quitar hasta un tick. */
  prohibidas = new Set<number>();
  vetadas = new Map<number, number>();
  /** Cuentas de noches: en el lugar propio y fuera de él (para la prueba y la revisión). */
  propias = 0;
  enSuelo = 0;
  /** Día del último aviso de obras nuevas en el registro (uno por día). */
  dichoDia = -1;
  /** Primeras veces ya contadas (HITO_*). */
  hitos = 0;
  /** Día en que el planificador no encontró sitio para alguien (-1 = encontró), la causa (SinSitio) y el ancla. */
  sinSitio = -1;
  sinCausa: number = SinSitio.Lleno;
  sinPos = -1;
  /** Sube cuando cambia algo que la pantalla dibuja (obras, zonas). */
  version = 0;
  /** El ajuste "¿Cuánto hacen solos?" (cimiento 13e): Autonomia.Preguntan, Basico (de fábrica) o Mucho. */
  autonomia: number = Autonomia.Basico;
  /** El rincón de tallado (la primera obra de carta), propuesto, aceptado o hecho; null si no hay. No está en `obras`
   * (que son solo lugares para dormir), pero sí en `byPos`. */
  tall: Obra | null = null;
  /** Id de su carta mientras espera respuesta (-1 = ninguna) y hasta qué tick no se vuelve a pedir (lo rechazaron). */
  tallCard = -1;
  tallNo = 0;
  /** Herramientas talladas en el borde del fuego por persona (la necesidad medible del rincón de tallado). */
  tallas = new Map<number, number>();
  /** Caminos al lugar propio pedidos en el tick `camTick` (tope CAMA_CAMINOS_TICK: AUD6A-02). No se guarda: vale un tick. */
  private camTick = -1;
  private camN = 0;
  /** Radio de la luz de cada hoguera dormida con corro (caché por `version` de las obras y casilla de la hoguera). */
  private corroVer = -1;
  private corroR = new Map<number, number>();
  /** La vuelta del día en curso. */
  private v = new Vuelta();
  /** Arreglo de trabajo (miembros vivos de un hogar). */
  private tmp = new Int32Array(0);
  /** Marcas por persona sin crear objetos: `pfl[p]` vale si `pm[p] === stamp` (VIVO, CABEZA, MAYOR); `po[p]`: índice
   * en `obras` de su lugar principal (con la marca `pos`). */
  private pm = new Int32Array(0);
  private pfl = new Uint8Array(0);
  private po = new Int32Array(0);
  private pos = new Int32Array(0);
  private stamp = 0;
  private ostamp = 0;
  /** Vuelta cuyas marcas están en `pfl` (se rehacen del censo guardado si no: tras cargar, en las pasadas de prueba). */
  private marcada: Vuelta | null = null;

  /** Las marcas por persona alcanzan a `pid`. */
  private marcas(pid: number): void {
    if (pid < this.pm.length) return;
    const n = Math.max(pid + 1, this.pm.length * 2, 1024);
    const pm = new Int32Array(n);
    pm.set(this.pm);
    this.pm = pm;
    const pf = new Uint8Array(n);
    pf.set(this.pfl);
    this.pfl = pf;
    const po = new Int32Array(n);
    po.set(this.po);
    this.po = po;
    const ps = new Int32Array(n);
    ps.set(this.pos);
    this.pos = ps;
  }

  private flag(p: number, f: number): boolean {
    return p >= 0 && p < this.pm.length && this.pm[p] === this.stamp && (this.pfl[p] & f) !== 0;
  }

  private setFlag(p: number, f: number): void {
    this.marcas(p);
    if (this.pm[p] !== this.stamp) {
      this.pm[p] = this.stamp;
      this.pfl[p] = 0;
    }
    this.pfl[p] |= f;
  }

  constructor(
    private readonly sim: Sim,
    private readonly st: SystemsState,
    private readonly pf: PathFinder,
  ) {
    this.ensure();
  }

  /** Arreglos por ranura del tamaño de los colonos. */
  ensure(): void {
    const n = this.sim.agents.capacity;
    if (this.cama.length >= n) return;
    const c = new Int32Array(n).fill(-1);
    c.set(this.cama);
    this.cama = c;
    const s = new Int32Array(n).fill(-1);
    s.set(this.slot);
    this.slot = s;
    const f = new Uint8Array(n);
    f.set(this.suelo);
    this.suelo = f;
    const r = new Uint8Array(n);
    r.set(this.corro);
    this.corro = r;
    this.tmp = new Int32Array(n);
  }

  /** La ranura `a` es de otra persona que la última vez (nació o llegó alguien en una ranura libre): empieza de cero. */
  private fresh(a: number): void {
    const pid = this.sim.agents.nameId[a];
    if (this.slot[a] !== pid) {
      this.slot[a] = pid;
      this.cama[a] = -1;
      this.suelo[a] = 0;
      this.corro[a] = 0;
    }
  }

  obraAt(pos: number): Obra | undefined {
    return this.byPos.get(pos);
  }

  /** Casillas de la obra (las cavadas y las de los jergones, sin repetir). */
  private tilesOf(o: Obra): number[] {
    if (!o.celdas.length) return o.camas.length ? o.camas : [o.pos];
    const out = o.celdas.slice();
    for (const c of o.camas) if (!out.includes(c)) out.push(c);
    return out;
  }

  private index(o: Obra): void {
    for (const t of this.tilesOf(o)) this.byPos.set(t, o);
  }

  private reindex(): void {
    this.byPos.clear();
    for (const o of this.obras) this.index(o);
    if (this.tall) this.index(this.tall);
    this.version++;
  }

  /** ¿La persona `pid` está viva como N0 (y su ranura)? */
  private n0Of(pid: number): number {
    const people = this.sim.people as PeopleExtra | null;
    const a = people?.agentOf?.[pid] ?? -1;
    const ag = this.sim.agents;
    if (a < 0 || a >= ag.count || ag.nameId[a] !== pid || ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead) return -1;
    return a;
  }

  private stage(pid: number): number {
    return this.sim.people?.lifeStage?.(pid) ?? 1;
  }

  /** Lugar asignado del colono `a` (clave de la obra, hecha o no) o -1. */
  lugarAsignado(a: number): number {
    if (a >= this.cama.length || this.slot[a] !== this.sim.agents.nameId[a]) return -1;
    return this.cama[a];
  }

  /** Lugar hecho del colono `a` (clave de la obra) o -1. Un lugar vacío por una muerte no cuenta. */
  camaDe(a: number): number {
    const p = this.lugarAsignado(a);
    if (p < 0) return -1;
    const o = this.byPos.get(p);
    return o && o.estado === ObraEstado.Hecha && o.pos === p ? p : -1;
  }

  /** El jergón donde duerme el colono `a` dentro de su lugar hecho (en un nicho, cada uno el suyo) o -1. */
  puestoDe(a: number): number {
    const key = this.camaDe(a);
    if (key < 0) return -1;
    const o = this.byPos.get(key)!;
    const c = o.camas;
    if (c.length <= 1) return key;
    const pid = this.sim.agents.nameId[a];
    if (pid === o.dueno) return c[0];
    return this.stage(pid) === 0 ? c[Math.min(2, c.length - 1)] : c[1];
  }

  // ---------------------------------------------------------------- dormir (ganchos de needs.ts)

  /** Con sueño: si tiene lugar hecho y no está en él, camina hasta él (true). false: duerme donde está. */
  irACama(a: number): boolean {
    const sim = this.sim;
    const ag = sim.agents;
    const bed = this.puestoDe(a);
    if (bed < 0) return false;
    const pos = ag.pos[a];
    if (pos === bed) return false;
    if (sim.people?.inBreak(ag.nameId[a])) return false;
    const ex = this.st.extra;
    if (ex.hasPath(a) && ex.pathGoal[a] === bed && ag.job[a] < 0) return true; // ya va
    if (!sim.map.walkable(bed) || !this.pf.reachable(pos, bed)) return false;
    // Tope de caminos por tick (AUD6A-02): si media colonia se cansa a la vez, los demás esperan la pasada siguiente,
    // con sueño pero despiertos (siguen con lo que hacían). En orden de id, así que es igual con o sin guardar.
    if (sim.tick !== this.camTick) {
      this.camTick = sim.tick;
      this.camN = 0;
    }
    if (this.camN >= CAMA_CAMINOS_TICK) return true;
    this.camN++;
    const p = this.pf.path(pos, bed, CAMA_NODOS);
    if (!p || p.length === 0) return false;
    releaseJob(sim, this.st, a);
    ex.setPath(a, p, bed);
    ag.activity[a] = Activity.Walking;
    return true;
  }

  /** Al despertar: el pensamiento que corresponde y la cuenta de noches. */
  despertar(a: number): string {
    this.ensure();
    this.fresh(a);
    const sim = this.sim;
    const bed = this.puestoDe(a);
    if (bed >= 0 && bed === sim.agents.pos[a]) {
      this.suelo[a] = 0;
      this.propias++;
      if (!(this.hitos & HITO_NOCHE)) {
        this.hitos |= HITO_NOCHE;
        const pid = sim.agents.nameId[a];
        const who = firstName(sim, pid);
        sim.say(TEXTOS.primeraNoche(who));
        sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: pid, x: TEXTOS.cronicaNoche(sim.names[pid] ?? who) });
        // El momento de la primera noche propia (V6A-11): tira con Ver, brillo de un día sobre el jergón y sonido.
        const lo = this.byPos.get(this.cama[a]);
        const que = !lo || lo.tipo === ObraTipo.Jergon ? "jergón" : sizeOf(lo) > 1 ? "nicho" : "rincón";
        vistaOf(sim)?.momentoOtro("noche_propia", MOMENTO.noche.nombre, MOMENTO.noche.tira(who, que), pid, bed);
      }
      const o = this.byPos.get(this.cama[a]);
      if (o && o.tipo === ObraTipo.Jergon) {
        // Corro solo junto al fuego (REV6A-06): un jergón lejos de una hoguera encendida es "su jergón", y esas
        // noches no cuentan para que la pareja pida su nicho.
        if (!this.esCorro(o.pos)) {
          this.corro[a] = 0;
          return "durmio_en_su_jergon";
        }
        if (this.corro[a] < 255) this.corro[a]++;
        return "durmio_en_corro";
      }
      this.corro[a] = 0;
      return "durmio_bien";
    }
    this.corro[a] = 0;
    if (this.suelo[a] < 255) this.suelo[a]++;
    this.enSuelo++;
    return "durmio_en_el_suelo";
  }

  /** ¿El jergón en `pos` es del corro: a HEARTH_RADIUS o menos de una hoguera encendida de su nivel? */
  esCorro(pos: number): boolean {
    const sa = stoneAgeOf(this.sim);
    if (!sa) return false;
    const m = this.sim.map;
    const z = m.zOf(pos);
    for (let h = 0; h < sa.hearthPos.length; h++) if (sa.hearthFuel[h] > 0 && m.zOf(sa.hearthPos[h]) === z && dist(m, sa.hearthPos[h], pos) <= HEARTH_RADIUS) return true;
    return false;
  }

  /** Fatiga extra que recupera por pasada el que duerme en su lugar. */
  descanso(a: number): number {
    const bed = this.puestoDe(a);
    return bed >= 0 && bed === this.sim.agents.pos[a] ? DESCANSO_EXTRA : 0;
  }

  // ---------------------------------------------------------------- la vuelta por tajadas

  /** Lo que corre el sistema en `tick`: la tajada de la vuelta que toca. */
  tajada(tick: number): void {
    const k = obSliceAt(tick);
    const v = this.v;
    if (k === 0) {
      this.ensure();
      v.start(this.sim.agents.count);
      this.marcada = null;
      // Los vetos de Quitar vencidos se olvidan (AUD6A-13): se leen con "> tick", así que podarlos no cambia nada.
      for (const [i, t] of this.vetadas) if (t <= tick) this.vetadas.delete(i);
    }
    if (!v.ok) return;
    this.tablaMuescas = vistaOf(this.sim)?.tabla ?? -1;
    if (k < S_CENSO) this.censo(v, Math.floor((k * v.n) / S_CENSO), Math.floor(((k + 1) * v.n) / S_CENSO));
    if (k === S_HOGARES) this.armarHogares(v);
    else if (k === S_MARCAS) this.marcar(v);
    else if (k === S_REPARTO) this.repartir(v);
    else if (k === S_CAMAS) this.camas(v);
    else if (k === S_DESEOS || k === S_DESEOS + 1) this.deseos(v, k - S_DESEOS);
    else if (k === S_ANCLA) {
      this.anclar(v);
      this.proponer();
    }
    else if (k >= S_BUSCAR0 && k < S_CREAR) this.buscar(v, k - S_BUSCAR0);
    else if (k === S_CREAR) this.crear(v, 0);
    else if (k === S_CREAR + 1) {
      this.crear(v, 1);
      v.clear();
    }
  }

  /** Cabeza del hogar de un adulto: la de id menor de la pareja N0 viva, o él mismo. */
  private headAdult(pid: number): number {
    const people = this.sim.people as PeopleExtra | null;
    const q = people?.livingPartner?.(pid) ?? -1;
    return q >= 0 && this.n0Of(q) >= 0 && this.stage(q) !== 0 ? Math.min(pid, q) : pid;
  }

  /** Censo de las ranuras [lo, hi): la cabeza del hogar de cada N0 vivo. */
  private censo(v: Vuelta, lo: number, hi: number): void {
    const ag = this.sim.agents;
    const people = this.sim.people;
    hi = Math.min(hi, v.n, ag.count);
    for (let a = lo; a < hi; a++) {
      if (ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead) {
        v.head[a] = -1;
        this.cama[a] = -1; // sin lugar fuera de N0 (aquí y no en las camas: el censo ya recorre todas las ranuras)
        continue;
      }
      this.fresh(a);
      const pid = ag.nameId[a];
      const sg = this.stage(pid);
      v.stg[a] = sg;
      if (sg !== 0) {
        v.head[a] = this.headAdult(pid);
        continue;
      }
      // Niño: con quien lo cuida (si es N0 y adulto); si no, solo.
      const g = people?.guardianAgent?.(pid) ?? -1;
      const ok = g >= 0 && g < ag.count && ag.tier[g] === Tier.Detailed && ag.activity[g] !== Activity.Dead && this.stage(ag.nameId[g]) !== 0;
      v.head[a] = ok ? this.headAdult(ag.nameId[g]) : pid;
    }
  }

  /** Hogares del censo: los que siguen vivos y N0; si la cabeza ya no está, la cabeza pasa al adulto de id menor. */
  private armarHogares(v: Vuelta): void {
    const ag = this.sim.agents;
    const n = Math.min(v.n, ag.count);
    ag.tierLists();
    const ok = (a: number) => a < n && v.head[a] >= 0 && ag.activity[a] !== Activity.Dead && this.slot[a] === ag.nameId[a];
    let m = 0;
    for (let k = 0; k < ag.n0Count; k++) if (ok(ag.n0[k])) m++;
    const idx = new Int32Array(m);
    m = 0;
    for (let k = 0; k < ag.n0Count; k++) if (ok(ag.n0[k])) idx[m++] = ag.n0[k];
    const hd = v.head;
    // Orden por (cabeza, ranura) con una clave numérica: ordenar números sin comparador es mucho más barato.
    const key = new Float64Array(m);
    const byHead = () => {
      for (let k = 0; k < m; k++) key[k] = hd[idx[k]] * 1048576 + idx[k];
      key.sort();
      for (let k = 0; k < m; k++) idx[k] = key[k] % 1048576;
    };
    byHead();
    // Si la cabeza del censo ya no está en su hogar (murió a mitad del censo), pasa al adulto de id menor.
    let fixed = false;
    for (let s0 = 0; s0 < m; ) {
      const h = hd[idx[s0]];
      let e = s0,
        has = false;
      for (; e < m && hd[idx[e]] === h; e++) if (ag.nameId[idx[e]] === h) has = true;
      if (!has) {
        let adult = -1,
          any = -1;
        for (let k = s0; k < e; k++) {
          const p = ag.nameId[idx[k]];
          if (any < 0 || p < any) any = p;
          if (v.stg[idx[k]] !== 0 && (adult < 0 || p < adult)) adult = p;
        }
        const nh = adult >= 0 ? adult : any;
        for (let k = s0; k < e; k++) hd[idx[k]] = nh;
        fixed = true;
      }
      s0 = e;
    }
    if (fixed) byHead();
    let nh = 0;
    for (let k = 0; k < m; k++) if (k === 0 || hd[idx[k]] !== hd[idx[k - 1]]) nh++;
    v.nh = nh;
    v.hh = new Int32Array(nh);
    v.ho = new Int32Array(nh + 1);
    v.hs = idx;
    let g = -1;
    for (let k = 0; k < m; k++)
      if (k === 0 || hd[idx[k]] !== hd[idx[k - 1]]) {
        g++;
        v.hh[g] = hd[idx[k]];
        v.ho[g] = k;
      }
    v.ho[nh] = m;
  }

  /** Ranuras vivas (N0, la misma persona) del hogar `i` en `this.tmp`; devuelve cuántas. */
  private vivos(v: Vuelta, i: number): number {
    const ag = this.sim.agents;
    this.ensure(); // `tmp` del tamaño de los colonos (quien lo lee lo toma después de esta llamada)
    let k = 0;
    for (let j = v.ho[i]; j < v.ho[i + 1]; j++) {
      const a = v.hs[j];
      if (a < ag.count && ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead && this.slot[a] === ag.nameId[a]) this.tmp[k++] = a;
    }
    return k;
  }

  /** ¿La persona murió de verdad (no pasó a N1)? */
  private murio(pid: number): boolean {
    const people = this.sim.people as PeopleExtra | null;
    if (people?.dead?.[pid] === 1) return true;
    // Murió hace un momento (People todavía no lo anotó): su ranura dice Dead.
    const a = people?.agentOf?.[pid] ?? -1;
    const ag = this.sim.agents;
    return a >= 0 && a < ag.count && ag.nameId[a] === pid && ag.activity[a] === Activity.Dead;
  }

  /** El lugar principal de cada cabeza (con dos, el mejor hecho: el nicho antes que el corro); `owned(p)` lo lee. */
  private principales(): (p: number) => Obra | undefined {
    const st = ++this.ostamp;
    const obras = this.obras;
    for (let k = 0; k < obras.length; k++) {
      const o = obras[k];
      const d = o.dueno;
      if (d < 0) continue;
      this.marcas(d);
      if (this.pos[d] !== st || Obras.mejor(o, obras[this.po[d]])) {
        this.pos[d] = st;
        this.po[d] = k;
      }
    }
    return (p: number) => (p >= 0 && p < this.pos.length && this.pos[p] === st ? obras[this.po[p]] : undefined);
  }

  /** ¿`o` es mejor lugar que `p` para el mismo hogar? Hecho antes que por hacer; un nicho antes que el corro. */
  private static mejor(o: Obra, p: Obra): boolean {
    const r = (x: Obra) => (x.estado === ObraEstado.Hecha ? 2 : 0) + (x.tipo === ObraTipo.Nicho ? 1 : 0);
    return r(o) > r(p);
  }

  /**
   * Marcas del censo por persona (sin crear objetos): quién está en un hogar (VIVO), quién es cabeza y qué hogar tiene
   * un mayor. Salen solo de lo guardado en la vuelta (no del mundo de ahora), así que rehacerlas tras cargar da lo mismo.
   */
  private marcar(v: Vuelta): void {
    const ag = this.sim.agents;
    this.stamp++;
    for (let i = 0; i < v.nh; i++) {
      const h = v.hh[i];
      this.setFlag(h, CABEZA);
      for (let j = v.ho[i]; j < v.ho[i + 1]; j++) {
        const a = v.hs[j];
        if (a < ag.count) this.setFlag(ag.nameId[a], VIVO);
        if (v.stg[a] === 2) this.setFlag(h, MAYOR);
      }
    }
    this.marcada = v;
  }

  /** Reparto del día (al alba): dueños, parejas nuevas, herencias, "Aquí dormía" y lugares libres. */
  private repartir(v: Vuelta): void {
    const sim = this.sim;
    this.ensure();
    const people = sim.people as PeopleExtra | null;
    if (this.marcada !== v) this.marcar(v);
    const heads = v.hh.subarray(0, v.nh);
    const alive = { has: (p: number) => this.flag(p, VIVO) };
    const isHead = (p: number) => this.flag(p, CABEZA);
    const partner = (p: number) => people?.livingPartner?.(p) ?? -1;
    const msgs: string[] = [];
    // 1. Dueños que ya no están: hereda la pareja si está; si murió, su jergón se enrolla y el lugar queda vacío unos
    //    días ("Aquí dormía"); si pasó a N1, el lugar queda libre.
    for (const o of this.obras) {
      if (o.vacia && o.vacia <= sim.tick) {
        o.vacia = 0;
        o.difunto = -1;
        this.version++;
      }
      if (o.dueno < 0 || alive.has(o.dueno)) continue;
      const q = partner(o.dueno);
      if (q >= 0 && alive.has(q)) {
        o.dueno = q;
        continue;
      }
      if (o.estado === ObraEstado.Hecha && this.murio(o.dueno)) {
        o.vacia = sim.tick + VACIO_TICKS;
        o.difunto = o.dueno;
        msgs.push(TEXTOS.enrollan(firstName(sim, o.dueno)));
        this.version++;
      }
      o.dueno = -1;
    }
    // 2. Un dueño que ya no es cabeza (se juntó con alguien de id menor) pasa su lugar a la cabeza. Con dos lugares se
    //    queda el mejor hecho y el otro queda libre, salvo el nicho que todavía cavan para la pareja que duerme en el corro.
    for (const o of this.obras) {
      if (o.dueno < 0 || isHead(o.dueno)) continue;
      const q = partner(o.dueno);
      o.dueno = q >= 0 && isHead(q) ? q : -1;
    }
    const owned = this.principales();
    for (let k = 0; k < this.obras.length; k++) {
      const o = this.obras[k];
      if (o.dueno < 0) continue;
      const p = owned(o.dueno)!;
      if (o === p || (o.tipo === ObraTipo.Nicho && o.estado !== ObraEstado.Hecha && p.tipo !== ObraTipo.Nicho)) continue; // upgrade en curso
      o.dueno = -1;
    }
    // 3. Hogares sin lugar: los mayores primero (el libre más cerca del fuego), luego por id.
    const free = this.obras.filter((o) => o.dueno < 0 && !(o.vacia > sim.tick));
    if (free.length) {
      const order: number[] = [];
      for (const h of heads) if (!owned(h)) order.push(h);
      if (order.length) {
        const eld = (h: number) => (this.flag(h, MAYOR) ? 1 : 0);
        order.sort((x, y) => eld(y) - eld(x) || x - y);
        const anchor = this.ancla().pos;
        let sorted = free;
        if (anchor >= 0) {
          const m = sim.map;
          const d = free.map((o) => dist(m, o.pos, anchor));
          sorted = free.map((_, i) => i).sort((x, y) => d[x] - d[y] || x - y).map((i) => free[i]);
        }
        for (let k = 0; k < order.length && k < sorted.length; k++) sorted[k].dueno = order[k];
      }
    }
    if (msgs.length) sim.say(msgs[0] + (msgs.length > 1 ? TEXTOS.yMas(msgs.length - 1) : ""));
    this.version++;
  }

  /** El lugar de cada colono N0 y las mudanzas, con su motivo (cimiento 13d: nadie se muda sin motivo). */
  private camas(v: Vuelta): void {
    const sim = this.sim;
    const ag = sim.agents;
    this.ensure();
    const people = sim.people as PeopleExtra | null;
    const partner = (p: number) => people?.livingPartner?.(p) ?? -1;
    const owned = this.principales();
    const msgs: string[] = [];
    for (let i = 0; i < v.nh; i++) {
      const head = v.hh[i];
      const nm = this.vivos(v, i);
      const ms = this.tmp;
      const o = owned(head);
      const nw = o ? o.pos : -1;
      let dicho = false;
      for (let j = 0; j < nm; j++) {
        const a = ms[j];
        const prev = this.cama[a];
        this.cama[a] = nw;
        if (prev === nw || prev < 0 || dicho) continue;
        const pid = ag.nameId[a];
        const po = this.byPos.get(prev);
        const adult = v.stg[a] !== 0;
        const q = partner(pid);
        let pareja = false;
        for (let x = 0; x < nm; x++) if (ag.nameId[ms[x]] === q) pareja = true;
        if (o && o.tipo === ObraTipo.Nicho && po?.tipo === ObraTipo.Jergon && pareja) {
          const x = Math.min(pid, q),
            y = Math.max(pid, q);
          msgs.push(TEXTOS.pasanNicho(firstName(sim, x), firstName(sim, y)));
          dicho = true;
          if (!(this.hitos & HITO_NICHO)) {
            this.hitos |= HITO_NICHO;
            sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, a: x, b: y, x: TEXTOS.cronicaNicho(sim.names[x] ?? "", sim.names[y] ?? "") });
          }
        } else if (o && adult && pareja && pid !== head) msgs.push(TEXTOS.pasaAlDe(firstName(sim, pid), firstName(sim, q)));
        else if (!o && adult && po && po.dueno >= 0 && po.dueno !== head) msgs.push(TEXTOS.yaNoNino(firstName(sim, pid)));
        else if (o && !adult) msgs.push(TEXTOS.duermeCon(firstName(sim, pid), firstName(sim, head)));
      }
    }
    if (msgs.length) sim.say(msgs[0] + (msgs.length > 1 ? TEXTOS.yMas(msgs.length - 1) : ""));
    this.version++;
  }

  /** Deseos del día, en dos mitades (`parte` 0 y 1): hogares que piden lugar (o nicho) y, al final, el orden y el tope. */
  private deseos(v: Vuelta, parte: number): void {
    const ag = this.sim.agents;
    if (parte === 0) {
      v.want = [];
      v.cap = 0;
    }
    const owners = new Map<number, Obra[]>();
    for (const o of this.obras) {
      if (o.dueno < 0) continue;
      let l = owners.get(o.dueno);
      if (!l) owners.set(o.dueno, (l = []));
      l.push(o);
    }
    const half = Math.floor(v.nh / 2);
    const lo = parte === 0 ? 0 : half,
      hi = parte === 0 ? half : v.nh;
    const ms = this.tmp;
    for (let i = lo; i < hi; i++) {
      const head = v.hh[i];
      const nm = this.vivos(v, i);
      if (!nm) continue;
      v.cap += nm; // N0 que cuentan para el tope (se convierte al final)
      let adults = 0,
        kids = 0,
        elder = false;
      for (let j = 0; j < nm; j++) {
        const s = v.stg[ms[j]];
        if (s === 0) kids++;
        else adults++;
        if (s === 2) elder = true;
      }
      const size = Math.min(3, Math.max(1, adults + (kids > 0 ? 1 : 0)));
      const l = owners.get(head);
      if (!l) {
        let quien = -1,
          noches = 0;
        for (let j = 0; j < nm; j++)
          if (this.suelo[ms[j]] > noches) {
            noches = this.suelo[ms[j]];
            quien = ag.nameId[ms[j]];
          }
        if (noches >= NOCHES_SUELO) v.want.push({ head, quien, noches, elder, size, motivo: Motivo.Suelo, hi: i });
      } else if (adults >= 2 && l.every((o) => o.tipo === ObraTipo.Jergon && o.estado === ObraEstado.Hecha)) {
        // La pareja que duerme en el corro pide un nicho propio.
        let noches = 0;
        for (let j = 0; j < nm; j++) if (v.stg[ms[j]] !== 0 && this.corro[ms[j]] > noches) noches = this.corro[ms[j]];
        if (noches >= NOCHES_CORRO) v.want.push({ head, quien: head, noches, elder, size, motivo: Motivo.Pareja, hi: i });
      }
    }
    if (parte === 0) return;
    // Primero el suelo (los mayores, luego por id); después las parejas del corro.
    v.want.sort((x, y) => x.motivo - y.motivo || Number(y.elder) - Number(x.elder) || x.head - y.head);
    v.cap = OBRAS_DIA_BASE + Math.floor(v.cap / OBRAS_DIA_POR);
  }

  /** El ancla de la búsqueda de hoy (solo si alguien pidió). */
  private anclar(v: Vuelta): void {
    if (!v.want.length) return;
    const an = this.ancla();
    v.anchor = an.pos;
    v.fuego = an.fuego;
  }

  // ---------------------------------------------------------------- dónde

  /** Ancla del mapa de interés: la hoguera encendida más cerca de la colonia o, sin ella, el campamento. */
  ancla(): { pos: number; fuego: boolean } {
    const sim = this.sim;
    const m = sim.map;
    const ag = sim.agents;
    ag.tierLists();
    // Nivel con más N0 y su centro.
    const plane = m.w * m.h;
    const byZ = new Int32Array(m.d);
    for (let k = 0; k < ag.n0Count; k++) {
      const a = ag.n0[k];
      if (ag.activity[a] !== Activity.Dead) byZ[Math.floor(ag.pos[a] / plane)]++;
    }
    let z = 0;
    for (let k = 1; k < m.d; k++) if (byZ[k] > byZ[z]) z = k;
    let sx = 0,
      sy = 0,
      n = 0;
    for (let k = 0; k < ag.n0Count; k++) {
      const a = ag.n0[k];
      const p = ag.pos[a];
      if (ag.activity[a] === Activity.Dead || Math.floor(p / plane) !== z) continue;
      sx += p % m.w;
      sy += Math.floor((p % plane) / m.w);
      n++;
    }
    if (n === 0) return { pos: this.campo, fuego: false };
    const cx = Math.floor(sx / n),
      cy = Math.floor(sy / n);
    const center = m.idx(cx, cy, z);
    const sa = stoneAgeOf(sim);
    let best = -1;
    let bd = 1 << 30;
    if (sa)
      for (let h = 0; h < sa.hearthPos.length; h++) {
        if (sa.hearthFuel[h] <= 0) continue;
        const d = dist(m, sa.hearthPos[h], center) + Math.abs(m.zOf(sa.hearthPos[h]) - z) * 64;
        if (d < bd) {
          bd = d;
          best = sa.hearthPos[h];
        }
      }
    if (best >= 0) return { pos: best, fuego: true };
    if (this.campo < 0 || !m.walkable(this.campo)) {
      const spot = sim.freeSpotsNear(cx, cy, z, 1);
      this.campo = spot.length ? spot[0] : -1;
    }
    return { pos: this.campo, fuego: false };
  }

  /** ¿Lo puso el jugador (marca, No aquí, veto de Quitar)? */
  private delJugador(i: number): boolean {
    if (this.sim.map.marks[i] !== Mark.None || this.prohibidas.has(i)) return true;
    const v = this.vetadas.get(i);
    return v !== undefined && v > this.sim.tick;
  }

  /** ¿Se puede poner una obra sola en la casilla (no pisa nada del jugador ni otra obra ni un trabajo)? */
  private libre(i: number): boolean {
    return !this.delJugador(i) && !this.byPos.has(i) && this.st.jobs.jobAt[i] < 0 && i !== this.tablaMuescas && !vistaOf(this.sim)?.ocupa(i);
  }

  /** Casilla de la tabla de muescas (fase 6e, solo lectura) al empezar la búsqueda: no se propone obra encima. */
  private tablaMuescas = -1;

  /** Mientras busca: no hay agua en todo el rectángulo que miran sus casillas (se salta `aguaCerca`). */
  private secoTodo = false;

  /** ¿Hay agua a `r` casillas o menos en el plano (o justo arriba o abajo de la casilla)? */
  private aguaCerca(i: number, r: number): boolean {
    if (this.secoTodo) return false;
    const m = this.sim.map;
    const W = m.w,
      H = m.h,
      plane = W * H;
    const tiles = m.tiles;
    if ((i >= plane && tiles[i - plane] === Tile.Water) || (i + plane < m.size && tiles[i + plane] === Tile.Water)) return true;
    const base = i - (i % plane);
    const x = i % W,
      y = Math.floor((i % plane) / W);
    for (let yy = Math.max(0, y - r); yy <= Math.min(H - 1, y + r); yy++)
      for (let xx = Math.max(0, x - r); xx <= Math.min(W - 1, x + r); xx++) if (tiles[base + yy * W + xx] === Tile.Water) return true;
    return false;
  }

  /** ¿Hay una escalera a `r` casillas o menos en el plano? */
  private escaleraCerca(i: number, r: number): boolean {
    const m = this.sim.map;
    const W = m.w,
      H = m.h,
      plane = W * H;
    const base = i - (i % plane);
    const x = i % W,
      y = Math.floor((i % plane) / W);
    for (let yy = Math.max(0, y - r); yy <= Math.min(H - 1, y + r); yy++)
      for (let xx = Math.max(0, x - r); xx <= Math.min(W - 1, x + r); xx++) if (m.tiles[base + yy * W + xx] === Tile.Stair) return true;
    return false;
  }

  /**
   * Forma de un hueco desde la galería `g` hacia `d` (perpendicular `pp` = ±1): tamaño 1, el rincón de 1 × 2 (la boca y
   * el jergón al fondo); 2, el nicho de pareja (la boca y detrás una sala de 2 × 2); 3, el de familia (la boca y una
   * sala de 2 × 3). Devuelve las casillas a cavar de la boca hacia adentro, o el motivo (SinSitio) por el que no cabe.
   * Todas de roca o tierra, libres, sin agua a 2 casillas y con paredes de roca alrededor salvo la galería: una sola
   * entrada, aunque la galería sea recta.
   */
  private forma(g: number, d: number, pp: number, size: number): number[] | SinSitio {
    const m = this.sim.map;
    const W = m.w,
      H = m.h,
      plane = W * H;
    const z = Math.floor(g / plane);
    if (z === 0) return SinSitio.Lleno;
    const gx = g % W,
      gy = Math.floor((g % plane) / W);
    const dx = DX[d],
      dy = DY[d];
    const px = -dy * pp,
      py = dx * pp;
    const base = z * plane;
    const out: number[] = [];
    // (profundidad, lado): la boca en (1, 0); la sala desde la profundidad 2.
    const depth = size === 1 ? 2 : size === 2 ? 3 : 4;
    for (let i = 1; i <= depth; i++)
      for (let j = 0; j < (size === 1 || i === 1 ? 1 : 2); j++) {
        const x = gx + dx * i + px * j,
          y = gy + dy * i + py * j;
        if (x < 0 || y < 0 || x >= W || y >= H) return SinSitio.Lleno;
        const t = base + y * W + x;
        const tt = m.tiles[t];
        if (tt !== Tile.Rock && tt !== Tile.Soil) return SinSitio.Lleno;
        if (this.delJugador(t)) return SinSitio.Prohibido;
        if (this.byPos.has(t) || this.st.jobs.jobAt[t] >= 0) return SinSitio.Lleno;
        if (this.aguaCerca(t, 2)) return SinSitio.Agua;
        out.push(t);
      }
    // Paredes: toda vecina del hueco que no es del hueco ni la galería es sólida y no es de otra obra.
    for (const t of out) {
      const x = t % W,
        y = Math.floor((t % plane) / W);
      for (let k = 0; k < 4; k++) {
        const xx = x + DX[k],
          yy = y + DY[k];
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        const nb = base + yy * W + xx;
        if (nb === g || out.includes(nb)) continue;
        if (!TILE_INFO[m.tiles[nb]].solid || this.byPos.has(nb) || m.marks[nb] !== Mark.None) return SinSitio.Lleno;
      }
    }
    return out;
  }

  /** Los jergones de un hueco: [cabeza, pareja, niño] (en el rincón, el del fondo; el del niño, pegado al de la madre). */
  private static camasDe(celdas: number[], size: number): number[] {
    if (size === 1) return [celdas[celdas.length - 1]];
    if (size === 2) return [celdas[3], celdas[4]];
    return [celdas[5], celdas[6], celdas[4]];
  }

  /** Puntaje y las dos reglas que más pesaron. */
  private puntuar(i: number, dAnc: number, lit: number[], fuego: boolean, nicho: boolean): { score: number; r1: number; r2: number } {
    const m = this.sim.map;
    const W = m.w,
      H = m.h,
      plane = W * H;
    const x = i % W,
      y = Math.floor((i % plane) / W);
    const base = i - (i % plane);
    const w = [0, 0, 0, 0, 0, 0];
    const near = Math.max(0, RADIO - dAnc) * P_DIST;
    if (fuego && lit.some((h) => dist(m, h, i) <= HEARTH_RADIUS)) w[Regla.Fuego] = P_FUEGO + near;
    else w[fuego ? Regla.Fuego : Regla.Campamento] = near;
    let sol = 0;
    for (let yy = y - 1; yy <= y + 1; yy++)
      for (let xx = x - 1; xx <= x + 1; xx++) {
        if (xx === x && yy === y) continue;
        if (xx < 0 || yy < 0 || xx >= W || yy >= H || TILE_INFO[m.tiles[base + yy * W + xx]].solid) sol++;
      }
    w[Regla.Abrigo] = sol * P_ABRIGO;
    if (!this.aguaCerca(i, 3)) w[Regla.Agua] = P_AGUA;
    if (nicho) w[Regla.BajoTierra] = P_BAJO;
    else if (!this.escaleraCerca(i, 2)) w[Regla.Paso] = P_PASO;
    let score = 0;
    let r1 = -1,
      r2 = -1;
    for (let r = 0; r < w.length; r++) {
      score += w[r];
      if (w[r] <= 0) continue;
      if (r1 < 0 || w[r] > w[r1]) {
        r2 = r1;
        r1 = r;
      } else if (r2 < 0 || w[r] > w[r2]) r2 = r;
    }
    return { score, r1, r2 };
  }

  /** Mete la candidata entre las K mejores (puntaje y luego índice); solo las que entran pagan `reachable`. */
  private meter(v: Vuelta, c: Cand, access: number): void {
    v.total++;
    const out = v.cands;
    let k = out.length;
    while (k > 0 && (out[k - 1].score < c.score || (out[k - 1].score === c.score && out[k - 1].pos > c.pos))) k--;
    if (k >= K_CANDIDATAS) return;
    if (!this.pf.reachable(v.anchor, access)) {
      v.total--;
      return;
    }
    out.splice(k, 0, c);
    if (out.length > K_CANDIDATAS) out.pop();
  }

  /** Búsqueda de la tajada `j` (0..S_BUSCAR_N-1): unas filas de la ventana alrededor del ancla. */
  private buscar(v: Vuelta, j: number): void {
    if (!v.want.length || v.anchor < 0) return;
    const sim = this.sim;
    const m = sim.map;
    const W = m.w,
      H = m.h,
      plane = W * H;
    const anchor = v.anchor;
    const z = Math.floor(anchor / plane);
    const ax = anchor % W,
      ay = Math.floor((anchor % plane) / W);
    const rows = 2 * RADIO + 1;
    const ylo = ay - RADIO + Math.floor((j * rows) / S_BUSCAR_N),
      yhi = ay - RADIO + Math.floor(((j + 1) * rows) / S_BUSCAR_N);
    const tiles = m.tiles;
    const base = z * plane;
    const sa = stoneAgeOf(sim);
    const lit: number[] = [];
    if (sa) for (let h = 0; h < sa.hearthPos.length; h++) if (sa.hearthFuel[h] > 0 && m.zOf(sa.hearthPos[h]) === z) lit.push(sa.hearthPos[h]);
    const solidAt = (x: number, y: number) => x < 0 || y < 0 || x >= W || y >= H || TILE_INFO[tiles[base + y * W + x]].solid;
    // Lo que miran estas filas (huecos de hasta 4 de hondo con 2 de agua alrededor, en el nivel y los de al lado): sin
    // una gota de agua, nadie pregunta casilla por casilla.
    const M = 7;
    let agua = false;
    for (let zz = Math.max(0, z - 1); zz <= Math.min(m.d - 1, z + 1) && !agua; zz++)
      for (let y = Math.max(0, ylo - M); y < Math.min(H, yhi + M) && !agua; y++) {
        const row = zz * plane + y * W;
        for (let x = Math.max(0, ax - RADIO - M); x <= Math.min(W - 1, ax + RADIO + M); x++)
          if (tiles[row + x] === Tile.Water) {
            agua = true;
            break;
          }
      }
    this.secoTodo = !agua;
    try {
      this.buscarFilas(v, j, ylo, yhi, lit, solidAt);
    } finally {
      this.secoTodo = false;
    }
  }

  /** Las filas [ylo, yhi) de la búsqueda (buscar ya preparó lo común). */
  private buscarFilas(v: Vuelta, j: number, ylo: number, yhi: number, lit: number[], solidAt: (x: number, y: number) => boolean): void {
    const sim = this.sim;
    const m = sim.map;
    const W = m.w,
      H = m.h,
      plane = W * H;
    const anchor = v.anchor;
    const z = Math.floor(anchor / plane);
    const ax = anchor % W,
      ay = Math.floor((anchor % plane) / W);
    const tiles = m.tiles;
    const base = z * plane;
    const rz = v.rz;
    void j;
    for (let y = Math.max(0, ylo); y < Math.min(H, yhi); y++)
      for (let x = Math.max(0, ax - RADIO); x <= Math.min(W - 1, ax + RADIO); x++) {
        const i = base + y * W + x;
        if (tiles[i] !== Tile.Open) continue;
        const d = Math.max(Math.abs(x - ax), Math.abs(y - ay));
        // Jergón: suelo libre, fuera de un paso de una casilla, no pegado a la hoguera, a una escalera ni al agua.
        if (d >= 2) {
          if (this.delJugador(i)) rz[SinSitio.Prohibido]++;
          else if (this.libre(i)) {
            const n = solidAt(x, y - 1),
              s = solidAt(x, y + 1),
              wv = solidAt(x - 1, y),
              e = solidAt(x + 1, y);
            const walk = Number(!n) + Number(!s) + Number(!wv) + Number(!e);
            let bad = walk <= 1 || (walk === 2 && ((n && s) || (wv && e))) || this.escaleraCerca(i, 1);
            if (!bad)
              for (let yy = y - 1; yy <= y + 1 && !bad; yy++)
                for (let xx = x - 1; xx <= x + 1; xx++) if (xx >= 0 && yy >= 0 && xx < W && yy < H && tiles[base + yy * W + xx] === Tile.Hearth) bad = true;
            if (bad) rz[SinSitio.Paso]++;
            else if (this.aguaCerca(i, 1)) rz[SinSitio.Agua]++;
            else {
              const p = this.puntuar(i, d, lit, v.fuego, false);
              this.meter(v, { pos: i, tipo: ObraTipo.Jergon, score: p.score, r1: p.r1, r2: p.r2, g: i, d: 0, pp: 0, max: 0, u: false }, i);
            }
          }
        }
        // Huecos desde esta galería (bajo tierra): hacia cada roca vecina, el más grande que quepa.
        if (z === 0 || m.marks[i] !== Mark.None) continue;
        for (let dd = 0; dd < 4; dd++) {
          const xa = x + DX[dd],
            ya = y + DY[dd];
          if (xa < 0 || ya < 0 || xa >= W || ya >= H) continue;
          const a1 = base + ya * W + xa;
          if (tiles[a1] !== Tile.Rock && tiles[a1] !== Tile.Soil) continue;
          if (Math.max(Math.abs(xa - ax), Math.abs(ya - ay)) < 2) continue;
          let max = 0,
            pp = 1,
            why: number = SinSitio.Lleno;
          for (let size = 3; size >= 1 && !max; size--)
            for (const p of size === 1 ? [1] : [1, -1]) {
              const f = this.forma(i, dd, p, size);
              if (typeof f !== "number") {
                max = size;
                pp = p;
                break;
              }
              if (f !== SinSitio.Lleno) why = f;
            }
          if (!max) {
            if (why !== SinSitio.Lleno) rz[why]++;
            continue;
          }
          const p = this.puntuar(a1, Math.max(Math.abs(xa - ax), Math.abs(ya - ay)), lit, v.fuego, true);
          this.meter(v, { pos: a1, tipo: ObraTipo.Nicho, score: p.score, r1: p.r1, r2: p.r2, g: i, d: dd, pp, max, u: false }, i);
        }
      }
  }

  /** Crea los fantasmas del día: a cada hogar que pidió, la mejor candidata que le cabe (con tope). */
  private crear(v: Vuelta, parte: number): void {
    const sim = this.sim;
    const ag = sim.agents;
    const day = Math.floor(sim.tick / TICKS_PER_DAY);
    if (!v.want.length) {
      if (parte === 1) this.sinSitio = -1;
      return;
    }
    if (v.anchor < 0) return;
    const cands = v.cands;
    let left = 0;
    for (const c of cands) if (!c.u) left++;
    // La primera mitad crea hasta la mitad del tope; la segunda, el resto y lo dice.
    const tope = parte === 0 ? Math.ceil(v.cap / 2) : v.cap;
    for (; v.wi < v.want.length && v.made < tope; v.wi++) {
      const w = v.want[v.wi];
      if (left <= 0) {
        // Ya no quedan candidatas: los demás que pedían lugar tampoco lo tienen hoy.
        if (w.motivo === Motivo.Suelo) v.faltan++;
        continue;
      }
      // Los miembros que siguen (la vuelta empezó ayer a la tarde).
      if (w.hi < 0 || w.hi >= v.nh) continue;
      const nm = this.vivos(v, w.hi);
      if (!nm) continue;
      const ms = Array.from(this.tmp.subarray(0, nm));
      const soloNicho = w.motivo === Motivo.Pareja;
      // La mejor que sirve; si es un hueco donde no caben todos, uno más abajo donde sí quepan (si lo hay).
      const sirve = (c: Cand) => !c.u && (c.tipo === ObraTipo.Jergon ? !soloNicho : !soloNicho || c.max >= 2);
      let pick = -1;
      for (let k = 0; k < cands.length && pick < 0; k++) if (sirve(cands[k])) pick = k;
      if (pick >= 0 && cands[pick].tipo === ObraTipo.Nicho && cands[pick].max < w.size)
        for (let k = pick + 1; k < cands.length; k++)
          if (!cands[k].u && cands[k].tipo === ObraTipo.Nicho && cands[k].max >= w.size) {
            pick = k;
            break;
          }
      let obra: Obra | null = null;
      while (pick >= 0 && !obra) {
        cands[pick].u = true;
        left--;
        obra = this.armar(cands[pick], w, soloNicho);
        if (!obra) {
          pick = -1;
          for (let k = 0; k < cands.length && pick < 0; k++) if (sirve(cands[k])) pick = k;
        }
      }
      if (!obra) {
        if (!soloNicho) v.faltan++;
        continue;
      }
      // "Preguntan todo" (cimiento 13e): el fantasma queda esperando el sí del jugador.
      obra.pide = this.autonomia === Autonomia.Preguntan;
      this.obras.push(obra);
      this.index(obra);
      this.version++;
      if (w.motivo === Motivo.Suelo) for (const a of ms) this.cama[a] = obra.pos; // el hogar ya tiene su lugar (fantasma) desde hoy
      if (v.made === 0) {
        v.m0para = this.paraQuien(w.head, ms.map((a) => ag.nameId[a]));
        v.m0tipo = obra.tipo;
        v.m0motivo = w.motivo;
      }
      // El momento de la primera obra sola (V6A-10): tira con Ver y brillo sobre el fantasma (uno por día, vista.ts).
      if (!(this.hitos & HITO_OBRA) && !obra.pide) {
        const un = obra.tipo === ObraTipo.Jergon ? "un jergón" : sizeOf(obra) > 1 ? "un nicho" : "un rincón";
        const q = w.quien >= 0 ? w.quien : w.head;
        vistaOf(sim)?.momentoOtro("obra_sola", MOMENTO.obra.nombre, MOMENTO.obra.tira(un, firstName(sim, q)), q, obra.pos);
      }
      v.made++;
    }
    if (parte === 0) return;
    // Sin sitio para alguien (y la búsqueda se quedó corta de verdad, no por el tope de candidatas): Pendientes lo dice
    // con la causa que más pesó (cimiento 16). Lo que puso el jugador pesa doble: es lo que él puede cambiar.
    if (v.faltan > 0 && v.total < K_CANDIDATAS) {
      this.sinSitio = day;
      const rz = v.rz;
      const pesos = [rz[SinSitio.Prohibido] * 2, rz[SinSitio.Paso], rz[SinSitio.Agua]];
      let c: number = SinSitio.Lleno,
        best = 0;
      for (let k = 0; k < pesos.length; k++)
        if (pesos[k] > best) {
          best = pesos[k];
          c = k;
        }
      this.sinCausa = c;
      this.sinPos = v.anchor;
    } else this.sinSitio = -1;
    if (!v.made) {
      if (this.sinSitio >= 0 && this.dichoDia !== this.sinSitio) {
        this.dichoDia = this.sinSitio;
        sim.say(SIN_SITIO[this.sinCausa]);
      }
      return;
    }
    if (this.autonomia === Autonomia.Preguntan) {
      // Nada se empieza sin el sí: la barra lo dice una vez por día y Pendientes lleva a la primera.
      if (this.dichoDia !== day) {
        this.dichoDia = day;
        sim.say(PIDEN.barra(v.m0para));
      }
    } else if (!(this.hitos & HITO_OBRA)) {
      this.hitos |= HITO_OBRA;
      this.dichoDia = day;
      sim.say(TEXTOS.primeraObra(v.m0para));
    } else if (this.dichoDia !== day) {
      // Una línea en el registro por día: qué van a hacer y para quién.
      this.dichoDia = day;
      sim.say(
        v.made > 1
          ? `Mañana hacen ${v.made} lugares para dormir: ${v.made} hogares los necesitan.`
          : v.m0motivo === Motivo.Pareja
            ? TEXTOS.mananaNicho(v.m0para)
            : v.m0tipo === ObraTipo.Nicho
              ? `Mañana cavan un rincón para ${v.m0para}.`
              : `Mañana tienden un jergón${v.fuego ? " junto al fuego" : ""} para ${v.m0para}.`,
      );
    }
  }

  /** La obra (fantasma) de la candidata `c` para el hogar `w`, vuelta a validar con el mapa de ahora; null si ya no cabe. */
  private armar(c: Cand, w: Want, soloNicho: boolean): Obra | null {
    const sim = this.sim;
    let celdas: number[] = [];
    let camas: number[];
    if (c.tipo === ObraTipo.Jergon) {
      if (!this.libre(c.pos) || this.sim.map.tiles[c.pos] !== Tile.Open) return null;
      camas = [c.pos];
    } else {
      let size = 0;
      for (let s = Math.min(w.size, c.max); s >= (soloNicho ? 2 : 1) && !size; s--) {
        const f = this.forma(c.g, c.d, c.pp, s);
        if (typeof f !== "number") {
          celdas = f;
          size = s;
        }
      }
      if (!size) return null;
      camas = Obras.camasDe(celdas, size);
    }
    return {
      pos: camas[0],
      tipo: c.tipo,
      estado: ObraEstado.Fantasma,
      dueno: w.head,
      autor: -1,
      dia: sim.tick,
      inicio: sim.tick + FANTASMA_TICKS,
      r1: c.r1,
      r2: c.r2,
      quien: w.quien,
      noches: Math.min(w.noches, 99),
      motivo: w.motivo,
      tallos: 0,
      celdas,
      camas,
      vacia: 0,
      difunto: -1,
      pide: false,
    };
  }

  /** "Durna y Ovo", "Ruda" o "Ruda y sus hijos". */
  private paraQuien(head: number, pids: number[]): string {
    const people = this.sim.people as PeopleExtra | null;
    const q = people?.livingPartner?.(head) ?? -1;
    const adults = [head];
    if (q >= 0 && pids.includes(q)) adults.push(q);
    const kids = pids.filter((p) => !adults.includes(p)).length;
    const names = adults.map((p) => firstName(this.sim, p));
    return kids > 0 ? `${joinY(names)} ${kids === 1 ? "y su hijo" : "y sus hijos"}` : joinY(names);
  }

  // ---------------------------------------------------------------- pasadas enteras (pruebas)

  /** El reparto de una vez (censo entero, reparto y camas), sin tocar la vuelta en curso. */
  reparto(): void {
    const v = new Vuelta();
    this.ensure();
    v.start(this.sim.agents.count);
    this.censo(v, 0, v.n);
    this.armarHogares(v);
    this.repartir(v);
    this.camas(v);
  }

  /** El planificador de una vez (censo, deseos, búsqueda y crear), sin tocar la vuelta en curso. */
  planificar(): void {
    const v = new Vuelta();
    this.ensure();
    v.start(this.sim.agents.count);
    this.censo(v, 0, v.n);
    this.armarHogares(v);
    this.deseos(v, 0);
    this.deseos(v, 1);
    this.anclar(v);
    for (let j = 0; j < S_BUSCAR_N; j++) this.buscar(v, j);
    this.crear(v, 0);
    this.crear(v, 1);
  }

  // ---------------------------------------------------------------- validación y trabajos

  /** ¿La obra sigue teniendo sentido donde está? (si no, se desarma). */
  private valida(o: Obra): boolean {
    const m = this.sim.map;
    // Sin copiar las casillas ni crear cierres (AUD6A-12): corre cada OBRAS_VALIDAR_PERIOD con cientos de obras.
    if (this.pisada(o) >= 0) return false;
    if (o.tipo !== ObraTipo.Nicho) return m.tiles[o.pos] === Tile.Open;
    if (o.estado === ObraEstado.Hecha) {
      for (let k = 0; k < o.camas.length; k++) if (m.tiles[o.camas[k]] !== Tile.Open) return false;
      return true;
    }
    // Hueco por cavar: cada casilla es suelo (ya cavada) o roca o tierra sin agua al lado; la primera por cavar tiene
    // una vecina caminable (la boca o lo ya cavado).
    const W = m.w,
      plane = W * m.h;
    let first = true;
    const nb = NB6;
    for (let c = 0; c < o.celdas.length; c++) {
      const i = o.celdas[c];
      const t = m.tiles[i];
      if (t === Tile.Open) continue;
      if (t !== Tile.Rock && t !== Tile.Soil) return false;
      const x = i % W,
        y = Math.floor((i % plane) / W);
      nb[0] = x > 0 ? i - 1 : -1;
      nb[1] = x < W - 1 ? i + 1 : -1;
      nb[2] = y > 0 ? i - W : -1;
      nb[3] = y < m.h - 1 ? i + W : -1;
      nb[4] = i >= plane ? i - plane : -1;
      nb[5] = i + plane < m.size ? i + plane : -1;
      let open = false;
      for (let k = 0; k < 6; k++) {
        const j = nb[k];
        if (j < 0) continue;
        if (m.tiles[j] === Tile.Water) return false;
        if (k < 4 && m.walkable(j)) open = true;
      }
      if (first && !open) return false;
      first = false;
    }
    return true;
  }

  /**
   * Primera casilla de la obra pisada por algo del jugador (una marca o "No aquí"), o -1. Sin copiar ni crear objetos.
   */
  private pisada(o: Obra): number {
    const m = this.sim.map;
    for (let k = 0; k < o.celdas.length; k++) {
      const t = o.celdas[k];
      if (m.marks[t] !== Mark.None || this.prohibidas.has(t)) return t;
    }
    for (let k = 0; k < o.camas.length; k++) {
      const t = o.camas[k];
      if (m.marks[t] !== Mark.None || this.prohibidas.has(t)) return t;
    }
    if (!o.celdas.length && !o.camas.length && (m.marks[o.pos] !== Mark.None || this.prohibidas.has(o.pos))) return o.pos;
    return -1;
  }

  /** Quita la obra (cancela sus trabajos; devuelve sus tallos). No toca el mapa: lo cavado queda como hueco. */
  private quitarObra(o: Obra): void {
    const jobs = this.st.jobs;
    for (const t of this.tilesOf(o)) {
      const id = jobs.jobAt[t];
      if (id >= 0 && (jobs.kind[id] === JOB_JERGON || jobs.kind[id] === JOB_NICHO || jobs.kind[id] === JOB_TALLADO)) cancelJob(this.sim, this.st, id);
    }
    if (o === this.tall) {
      // El rincón de tallado: su carta (si esperaba respuesta) se va con él.
      this.tall = null;
      this.cerrarCarta();
      this.reindex();
      return;
    }
    const k = this.obras.indexOf(o);
    if (k >= 0) this.obras.splice(k, 1);
    if (o.tallos) {
      const sa = stoneAgeOf(this.sim);
      if (sa) sa.fuel += o.tallos;
    }
    const ag = this.sim.agents;
    for (let a = 0; a < this.cama.length && a < ag.count; a++) if (this.cama[a] === o.pos) this.cama[a] = -1;
    this.reindex();
  }

  /** La siguiente casilla por cavar de un hueco (-1 si ya está todo cavado). */
  private porCavar(o: Obra): number {
    for (const c of o.celdas) if (TILE_INFO[this.sim.map.tiles[c]].solid) return c;
    return -1;
  }

  /** Cada VALIDAR_PERIODO: desarma lo que ya no vale y empieza (o sigue) lo que cumplió su día de fantasma. */
  validar(): void {
    const sim = this.sim;
    const jobs = this.st.jobs;
    let gone = 0;
    const tall = this.tall;
    if (tall) {
      if (!this.valida(tall)) {
        const p = this.pisada(tall);
        if (p >= 0 && sim.map.marks[p] !== Mark.None) gone++;
        this.quitarObra(tall);
      } else if (tall.estado !== ObraEstado.Hecha && !tall.pide && sim.tick >= tall.inicio && jobs.jobAt[tall.pos] < 0) {
        jobs.create(tall.pos, JOB_TALLADO);
        if (tall.estado !== ObraEstado.EnObra) {
          tall.estado = ObraEstado.EnObra;
          this.version++;
        }
      }
    }
    for (let k = this.obras.length - 1; k >= 0; k--) {
      const o = this.obras[k];
      if (!this.valida(o)) {
        const p = this.pisada(o);
        if (p >= 0 && sim.map.marks[p] !== Mark.None) gone++;
        this.quitarObra(o);
        continue;
      }
      if (o.estado === ObraEstado.Hecha || o.pide) continue;
      if (o.estado === ObraEstado.Fantasma && sim.tick < o.inicio) continue;
      let target = o.pos;
      if (o.tipo === ObraTipo.Nicho) {
        let cavan = false;
        for (let c = 0; c < o.celdas.length && !cavan; c++) {
          const id = jobs.jobAt[o.celdas[c]];
          cavan = id >= 0 && jobs.kind[id] === JOB_NICHO;
        }
        if (cavan) continue; // ya cavan
        target = this.porCavar(o);
        if (target < 0) {
          this.acabar(o, -1); // lo cavó otro (el jugador): queda hecho
          continue;
        }
      }
      if (jobs.jobAt[target] >= 0) continue; // la casilla tiene otro trabajo: espera
      jobs.create(target, o.tipo === ObraTipo.Nicho ? JOB_NICHO : JOB_JERGON);
      if (o.estado !== ObraEstado.EnObra) {
        o.estado = ObraEstado.EnObra;
        this.version++;
      }
    }
    if (gone)
      sim.say(
        gone === 1
          ? "Marcaste encima de una obra que hacían solos: la desarman y la harán en otro lado."
          : `Marcaste encima de ${gone} obras que hacían solos: las desarman y las harán en otro lado.`,
      );
  }

  /** Reserva de combustible de las hogueras (la de stoneage.ts): lo que el fuego necesita antes que un jergón. */
  private reservaFuego(): number {
    const sa = stoneAgeOf(this.sim);
    return sa ? sa.hearthPos.length * FUEL_TARGET_DAYS * Math.ceil(TICKS_PER_DAY / FUEL_TICKS) : 0;
  }

  /** Termina el trabajo de la obra en `t` hecho por el colono `a` (el trabajo ya salió del tablero). */
  terminar(t: number, a: number): void {
    const sim = this.sim;
    const o = this.byPos.get(t);
    if (!o) return;
    const m = sim.map;
    if (o.tipo === ObraTipo.Nicho && TILE_INFO[m.tiles[t]].solid) {
      const tile = m.tiles[t];
      const mat = m.mats[t];
      m.setTile(t, Tile.Open);
      sim.emit({ type: "dig", pos: t, tile });
      if (mat < sim.mined.length && MATERIAL_DEFS[mat]?.kind !== "cubierta") sim.mined[mat]++;
      if (tile === Tile.Rock) sim.stock.stone++;
      this.st.digHook?.(tile, a, t, mat);
    }
    if (o.tipo === ObraTipo.Nicho) {
      // Queda más por cavar: la siguiente casilla, ya.
      const next = this.porCavar(o);
      if (next >= 0) {
        if (this.st.jobs.jobAt[next] < 0) this.st.jobs.create(next, JOB_NICHO);
        this.version++;
        return;
      }
    }
    this.acabar(o, a);
  }

  /** La obra queda hecha (`a` = quien la terminó, o -1). */
  private acabar(o: Obra, a: number): void {
    const sim = this.sim;
    if (o.tipo === ObraTipo.Tallado) {
      // El rincón de tallado: queda hecho; desde ahora se talla en él (stoneage.ts, `carveSpot`).
      o.estado = ObraEstado.Hecha;
      o.autor = a >= 0 ? sim.agents.nameId[a] : -1;
      this.version++;
      if (o.dueno >= 0) {
        sim.say(PROPUESTA_TALLADO.hecho(firstName(sim, o.dueno)));
        sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, a: o.dueno, ...(o.autor >= 0 && o.autor !== o.dueno ? { b: o.autor } : {}), x: PROPUESTA_TALLADO.cronica(sim.names[o.dueno] ?? "alguien") });
      }
      if (o.autor >= 0) sim.people?.addThought(o.autor, "termino_trabajo");
      return;
    }
    // El jergón lleva tallos si sobran por encima de la reserva del fuego; si no, musgo del suelo.
    const sa = stoneAgeOf(sim);
    const tallos = TALLOS_JERGON * Math.max(1, o.camas.length);
    if (sa && sa.fuel >= this.reservaFuego() + tallos) {
      sa.fuel -= tallos;
      o.tallos = tallos;
    }
    o.estado = ObraEstado.Hecha;
    o.autor = a >= 0 ? sim.agents.nameId[a] : -1;
    this.version++;
    if (o.autor < 0) return;
    if (!(this.hitos & HITO_HECHA)) {
      // Primera obra sola terminada: hecho en la crónica (con quién la hizo y para quién).
      this.hitos |= HITO_HECHA;
      const b = o.quien >= 0 ? o.quien : o.dueno;
      sim.cronica?.record({
        t: sim.tick,
        k: HechoTipo.Otro,
        i: 2,
        a: o.autor,
        ...(b >= 0 && b !== o.autor ? { b } : {}),
        x: TEXTOS.cronicaObra(sim.names[o.autor] ?? "alguien", b >= 0 ? (sim.names[b] ?? "alguien") : (sim.names[o.autor] ?? "alguien")),
      });
    }
    sim.people?.addThought(o.autor, "termino_trabajo");
  }

  // ---------------------------------------------------------------- órdenes del jugador

  /** Quitar: deshace la obra y no la vuelve a poner en esas casillas en un año. */
  quitar(pos: number): void {
    const o = this.byPos.get(pos);
    if (!o) return;
    if (o === this.tall) {
      // Quitar el rincón de tallado es decirle que no: no lo pide de nuevo en un año.
      this.tallNo = this.sim.tick + TALLADO_NO_TICKS;
      this.quitarObra(o);
      this.sim.say(`Quitaron el rincón de tallado. No lo pedirán en un año.`);
      return;
    }
    for (const t of this.tilesOf(o)) this.vetadas.set(t, this.sim.tick + VETO_TICKS);
    this.quitarObra(o);
    this.sim.say(`Quitaron ${o.tipo === ObraTipo.Nicho ? NICHO_UN[sizeOf(o)] : OBRAS[o.tipo].un}. ${TEXTOS.otroSitio}`);
  }

  /** No aquí: zona sin obras solas alrededor de la casilla (desarma lo que haya dentro). Permitir: la deshace. */
  zona(pos: number, on: boolean): void {
    const m = this.sim.map;
    const W = m.w,
      plane = W * m.h;
    const z = Math.floor(pos / plane),
      x0 = pos % W,
      y0 = Math.floor((pos % plane) / W);
    let quitadas = 0;
    for (let y = y0 - NOAQUI_R; y <= y0 + NOAQUI_R; y++)
      for (let x = x0 - NOAQUI_R; x <= x0 + NOAQUI_R; x++) {
        if (!m.inBounds(x, y, z)) continue;
        const i = m.idx(x, y, z);
        if (on) {
          this.prohibidas.add(i);
          const o = this.byPos.get(i);
          if (o) {
            this.quitarObra(o);
            quitadas++;
          }
        } else this.prohibidas.delete(i);
      }
    this.version++;
    this.sim.say(
      on
        ? `Aquí no harán obras solas${quitadas ? `: desarman ${quitadas === 1 ? "la que había" : `${quitadas} obras`}` : ""}.`
        : "Aquí pueden volver a hacer obras solas.",
    );
  }

  // ---------------------------------------------------------------- el ajuste, el sí y la carta de propuesta

  /** "¿Cuánto hacen solos?": al dejar "Preguntan todo", lo que esperaba tu sí empieza solo. */
  setAutonomia(n: number): void {
    if (!Number.isInteger(n) || n < Autonomia.Preguntan || n > Autonomia.Mucho || n === this.autonomia) return;
    this.autonomia = n;
    if (n !== Autonomia.Preguntan)
      for (const o of this.obras)
        if (o.pide) {
          o.pide = false;
          o.inicio = Math.max(o.inicio, this.sim.tick);
        }
    this.version++;
  }

  /** Sí a una obra que espera tu sí (o a la propuesta del rincón de tallado): empieza en un rato. */
  si(pos: number): void {
    const o = this.byPos.get(pos);
    if (!o || !o.pide) return;
    if (o === this.tall) return this.aceptar();
    o.pide = false;
    o.inicio = this.sim.tick;
    this.version++;
    this.sim.say(PIDEN.hecho);
  }

  /** No a una obra que espera tu sí: como Quitar (el rincón de tallado, como el No de su carta). */
  no(pos: number): void {
    const o = this.byPos.get(pos);
    if (!o || !o.pide) return;
    if (o === this.tall) return this.rechazar();
    this.quitar(pos);
  }

  /** Respuesta a la carta del rincón de tallado: 0 Sí, 1 Mover (queda esperando dónde), 2 No. */
  responder(card: number, option: number): void {
    if (card !== this.tallCard || card < 0) return;
    this.tallCard = -1;
    if (!this.tall) return;
    if (option === 0) this.aceptar();
    else if (option === 2) this.rechazar();
    else this.sim.say(PROPUESTA_TALLADO.mover);
  }

  private aceptar(): void {
    const o = this.tall;
    if (!o) return;
    this.cerrarCarta();
    o.pide = false;
    o.inicio = this.sim.tick;
    this.version++;
    if (o.dueno >= 0) {
      this.sim.people?.addThought(o.dueno, "le_dieron_rincon");
      this.sim.say(PROPUESTA_TALLADO.si(firstName(this.sim, o.dueno)));
    }
  }

  private rechazar(): void {
    const o = this.tall;
    if (!o) return;
    const sim = this.sim;
    const d = o.dueno;
    this.tallNo = sim.tick + TALLADO_NO_TICKS;
    this.quitarObra(o);
    if (d < 0) return;
    // Pesa solo si tocaba un valor suyo (como las peticiones de Dwarf Fortress): a quien admira la artesanía.
    const val = (sim.people as (Sim["people"] & { value?: Int8Array }) | null)?.value;
    if (val && V_ARTESANIA >= 0 && (val[d * VALUES.length + V_ARTESANIA] ?? 0) >= VALUE_SHOWN) sim.people?.addThought(d, "le_negaron_rincon");
    sim.say(PROPUESTA_TALLADO.no(firstName(sim, d)));
  }

  /** La carta de la propuesta, si sigue abierta, se cierra (se respondió desde la tarjeta o la obra ya no está). */
  private cerrarCarta(): void {
    const id = this.tallCard;
    if (id < 0) return;
    this.tallCard = -1;
    this.sim.cards = this.sim.cards.filter((c) => c.id !== id);
  }

  /** Mover la propuesta a `to` (el gesto de la carta): si el sitio no sirve, la barra dice por qué. */
  mover(pos: number, to: number): void {
    const o = this.byPos.get(pos);
    const sim = this.sim;
    if (!o || o !== this.tall || o.estado === ObraEstado.Hecha || !Number.isInteger(to) || to < 0 || to >= sim.map.size) return;
    const why = this.sitioTallado(to, o);
    if (why) {
      sim.say(why);
      return;
    }
    o.pos = to;
    o.camas = [to];
    const id = this.st.jobs.jobAt[pos];
    if (id >= 0 && this.st.jobs.kind[id] === JOB_TALLADO) cancelJob(sim, this.st, id);
    o.estado = ObraEstado.Fantasma;
    this.reindex();
    sim.say(PROPUESTA_TALLADO.movido);
    if (o.pide) this.aceptar();
    else o.inicio = sim.tick;
  }

  /**
   * ¿Sirve la casilla para el rincón de tallado? null si sí; si no, el porqué (para la barra). Suelo libre, a 2 a
   * HEARTH_RADIUS casillas de una hoguera encendida de su nivel, fuera del paso y lejos del agua.
   */
  private sitioTallado(i: number, propia: Obra | null): string | null {
    const m = this.sim.map;
    const ahi = PROPUESTA_TALLADO.ahiNo;
    if (m.tiles[i] !== Tile.Open) return ahi.suelo;
    if (this.delJugador(i)) return ahi.jugador;
    const o = this.byPos.get(i);
    if ((o && o !== propia) || (this.st.jobs.jobAt[i] >= 0 && !(propia && i === propia.pos)) || i === this.tablaMuescas || vistaOf(this.sim)?.ocupa(i)) return ahi.suelo;
    const sa = stoneAgeOf(this.sim);
    let d = 1 << 30;
    if (sa) for (let h = 0; h < sa.hearthPos.length; h++) if (sa.hearthFuel[h] > 0 && m.zOf(sa.hearthPos[h]) === m.zOf(i)) d = Math.min(d, dist(m, sa.hearthPos[h], i));
    if (d > HEARTH_RADIUS) return ahi.lejos;
    if (d < 2) return ahi.pegado;
    if (this.esPaso(i)) return ahi.paso;
    if (this.aguaCerca(i, 1)) return ahi.agua;
    return null;
  }

  /** ¿La casilla de suelo es paso (un pasillo de una casilla, una punta) o está junto a una escalera o una hoguera? */
  private esPaso(i: number): boolean {
    const m = this.sim.map;
    const W = m.w,
      H = m.h,
      plane = W * H;
    const base = i - (i % plane);
    const x = i % W,
      y = Math.floor((i % plane) / W);
    const solid = (xx: number, yy: number) => xx < 0 || yy < 0 || xx >= W || yy >= H || TILE_INFO[m.tiles[base + yy * W + xx]].solid;
    const n = solid(x, y - 1),
      s = solid(x, y + 1),
      wv = solid(x - 1, y),
      e = solid(x + 1, y);
    const walk = Number(!n) + Number(!s) + Number(!wv) + Number(!e);
    if (walk <= 1 || (walk === 2 && ((n && s) || (wv && e))) || this.escaleraCerca(i, 1)) return true;
    for (let yy = y - 1; yy <= y + 1; yy++)
      for (let xx = x - 1; xx <= x + 1; xx++) if (xx >= 0 && yy >= 0 && xx < W && yy < H && m.tiles[base + yy * W + xx] === Tile.Hearth) return true;
    return false;
  }

  /** Una herramienta tallada por el colono `a` en `t` (stoneage.ts): cuenta para pedir el rincón de tallado. */
  tallo(a: number, t: number): void {
    if (this.tall && this.tall.estado === ObraEstado.Hecha && t === this.tall.pos) return; // ya talla en su rincón
    const ag = this.sim.agents;
    if (a < 0 || a >= ag.count) return;
    const pid = ag.nameId[a];
    this.tallas.set(pid, Math.min(9999, (this.tallas.get(pid) ?? 0) + 1));
  }

  /** Dónde se talla: el rincón de tallado hecho (si sigue en pie y la colonia sabe tallar), o -1 (el borde del fuego). */
  carveSpot(): number {
    const o = this.tall;
    return o && o.estado === ObraEstado.Hecha && this.sim.map.tiles[o.pos] === Tile.Open ? o.pos : -1;
  }

  /**
   * Una vez por día (tajada del ancla): ¿alguien pide el rincón de tallado? Quien más talló en el borde del fuego, si
   * llegó a TALLADO_PIDE, la colonia sabe tallar, hay una hoguera encendida, nadie lo rechazó en el último año y no hay
   * otro. Sale una carta con Sí / Mover / No (la primera lleva al pie el ajuste); con "Hacen mucho", lo hacen solos.
   */
  private proponer(): void {
    const sim = this.sim;
    if (this.tall || this.tallCard >= 0 || sim.tick < this.tallNo || !this.tallas.size) return;
    if (sim.saber && !sim.saber.unlocked("tallar")) return;
    const people = sim.people as PeopleExtra | null;
    let who = -1,
      n = 0;
    for (const [p, k] of this.tallas) {
      if (k < TALLADO_PIDE || this.n0Of(p) < 0 || (people?.dead?.[p] ?? 0) === 1) continue;
      if (k > n || (k === n && p < who)) {
        n = k;
        who = p;
      }
    }
    if (who < 0) return;
    const at = this.lugarTallado(this.n0Of(who));
    if (at < 0) return;
    const o: Obra = {
      pos: at,
      tipo: ObraTipo.Tallado,
      estado: ObraEstado.Fantasma,
      dueno: who,
      autor: -1,
      dia: sim.tick,
      inicio: sim.tick + FANTASMA_TICKS,
      r1: Regla.Fuego,
      r2: Regla.Abrigo,
      quien: who,
      noches: Math.min(n, 99),
      motivo: Motivo.Suelo,
      tallos: 0,
      celdas: [],
      camas: [at],
      vacia: 0,
      difunto: -1,
      pide: this.autonomia !== Autonomia.Mucho,
    };
    this.tall = o;
    this.index(o);
    this.version++;
    const a = firstName(sim, who);
    if (!o.pide) {
      sim.say(PROPUESTA_TALLADO.solos(a));
      return;
    }
    const pie = !(this.hitos & HITO_CARTA);
    this.hitos |= HITO_CARTA;
    this.tallCard = sim.addCard({
      title: PROPUESTA_TALLADO.titulo(a),
      text: PROPUESTA_TALLADO.texto(a),
      options: PROPUESTA_TALLADO.opciones.slice(),
      personId: who,
      gravity: "buena",
      cause: PROPUESTA_TALLADO.causa(a, n),
      source: "obras:tallado",
      auto: 0,
      lugar: at,
      ...(pie ? { pie: "autonomia" as const } : {}),
    });
  }

  /** Casilla para el rincón de tallado junto a la hoguera encendida más cerca del colono `a`: contra la roca, a 2 o 3. */
  private lugarTallado(a: number): number {
    const sim = this.sim;
    const m = sim.map;
    const sa = stoneAgeOf(sim);
    if (!sa || a < 0) return -1;
    const pos = sim.agents.pos[a];
    let hp = -1,
      bd = 1 << 30;
    for (let h = 0; h < sa.hearthPos.length; h++) {
      if (sa.hearthFuel[h] <= 0) continue;
      const d = dist(m, sa.hearthPos[h], pos) + Math.abs(m.zOf(sa.hearthPos[h]) - m.zOf(pos)) * 64;
      if (d < bd) {
        bd = d;
        hp = sa.hearthPos[h];
      }
    }
    if (hp < 0) return -1;
    const z = m.zOf(hp),
      hx = m.xOf(hp),
      hy = m.yOf(hp);
    let best = -1,
      bs = -1;
    for (let dy = -3; dy <= 3; dy++)
      for (let dx = -3; dx <= 3; dx++) {
        const r = Math.max(Math.abs(dx), Math.abs(dy));
        if (r < 2 || !m.inBounds(hx + dx, hy + dy, z)) continue;
        const i = m.idx(hx + dx, hy + dy, z);
        if (this.sitioTallado(i, null)) continue;
        let sol = 0;
        for (let yy = -1; yy <= 1; yy++)
          for (let xx = -1; xx <= 1; xx++)
            if ((xx || yy) && (!m.inBounds(hx + dx + xx, hy + dy + yy, z) || TILE_INFO[m.tiles[m.idx(hx + dx + xx, hy + dy + yy, z)]].solid)) sol++;
        const sc = sol * 10 + (r === 2 ? 5 : 0);
        if (sc > bs) {
          bs = sc;
          best = i;
        }
      }
    return best;
  }

  /**
   * Luz de la brasa dormida de la hoguera `hp` (AUD6A-03): alcanza al corro que duerme a su alrededor. Es el radio del
   * jergón del corro hecho más lejano a HEARTH_RADIUS o menos (nunca menos que EMBER_RADIUS). Caché por `version`.
   */
  luzBrasa(hp: number): number {
    if (this.corroVer !== this.version) {
      this.corroVer = this.version;
      this.corroR.clear();
    }
    const c = this.corroR.get(hp);
    if (c !== undefined) return c;
    const m = this.sim.map;
    const z = m.zOf(hp);
    let r = EMBER_RADIUS;
    for (let k = 0; k < this.obras.length; k++) {
      const o = this.obras[k];
      if (o.tipo !== ObraTipo.Jergon || o.estado !== ObraEstado.Hecha || m.zOf(o.pos) !== z) continue;
      const d = dist(m, o.pos, hp);
      if (d <= HEARTH_RADIUS && d > r) r = d;
    }
    this.corroR.set(hp, r);
    return r;
  }

  /** Obras que esperan tu sí (lugares para dormir con "Preguntan todo"): cuántas y la primera, para Pendientes. */
  piden(): ObrasPendiente | null {
    let n = 0,
      first = -1;
    for (const o of this.obras)
      if (o.pide) {
        n++;
        if (first < 0) first = o.pos;
      }
    if (!n) return null;
    const m = this.sim.map;
    return { texto: PIDEN.pendiente(n), x: m.xOf(first), y: m.yOf(first), z: m.zOf(first) };
  }

  /** Lo que viaja en la foto lenta. */
  slow(): ObrasSlow {
    return { enMarcha: this.enMarcha(), pendiente: this.pendiente(), nivel: this.autonomia, piden: this.piden() };
  }

  // ---------------------------------------------------------------- vistas

  /**
   * Obras y zonas del nivel z para el dibujo: [x, y, forma, estado]… y [x, y]…. Forma: 0 hueco (casilla cavada sin
   * jergón), 1 jergón del corro, 2 jergón de un rincón o nicho, 3 jergón chico; +4 si está enrollado ("Aquí dormía");
   * 8 el rincón de tallado.
   */
  nivel(z: number): { obras: Int16Array; zonas: Int16Array } {
    const m = this.sim.map;
    const out: number[] = [];
    const tick = this.sim.tick;
    const t = this.tall;
    if (t && m.zOf(t.pos) === z) out.push(m.xOf(t.pos), m.yOf(t.pos), 8, t.estado);
    for (const o of this.obras) {
      if (m.zOf(o.pos) !== z) continue;
      const roll = o.vacia > tick ? 4 : 0;
      for (const t of this.tilesOf(o)) {
        const k = o.camas.indexOf(t);
        const f = k < 0 ? 0 : o.tipo === ObraTipo.Jergon ? 1 : k === 2 ? 3 : 2;
        out.push(m.xOf(t), m.yOf(t), f === 0 ? 0 : f + roll, o.estado);
      }
    }
    const zs: number[] = [];
    const plane = m.w * m.h;
    for (const i of this.prohibidas) if (Math.floor(i / plane) === z) zs.push(m.xOf(i), m.yOf(i));
    return { obras: Int16Array.from(out), zonas: Int16Array.from(zs) };
  }

  /** Texto de la zona "No aquí" de la casilla, o null. */
  zonaProhibida(pos: number): string | null {
    return this.prohibidas.has(pos) ? ZONA_PROHIBIDA : null;
  }

  /** Obras solas en marcha (fantasma o en obra), para el contador de la barra. */
  enMarcha(): number {
    let n = this.tall && this.tall.estado !== ObraEstado.Hecha && !this.tall.pide ? 1 : 0;
    for (const o of this.obras) if (o.estado !== ObraEstado.Hecha && !o.pide) n++; // lo que espera tu sí no está en marcha
    return n;
  }

  /** El pendiente "no hay sitio" (hoy o ayer), con su causa y el ancla donde se buscó; null si hubo sitio. */
  pendiente(): ObrasPendiente | null {
    if (this.sinSitio < 0) return null;
    const day = Math.floor(this.sim.tick / TICKS_PER_DAY);
    if (day - this.sinSitio > 1) return null;
    const m = this.sim.map;
    const p = this.sinPos;
    return { texto: SIN_SITIO[this.sinCausa] ?? SIN_SITIO[SinSitio.Lleno], x: p >= 0 ? m.xOf(p) : -1, y: p >= 0 ? m.yOf(p) : -1, z: p >= 0 ? m.zOf(p) : -1 };
  }

  /** Nombre de la obra para la tarjeta y la ficha. */
  private nombre(o: Obra): string {
    return o.tipo === ObraTipo.Nicho ? NICHO_NOMBRE[sizeOf(o)] : OBRAS[o.tipo].nombre;
  }

  /** La tarjeta de la obra en la casilla (null si no hay). */
  info(pos: number): ObraInfo | null {
    const o = this.byPos.get(pos);
    if (!o) return null;
    const sim = this.sim;
    const def = OBRAS[o.tipo];
    if (o === this.tall) return this.infoTallado(o);
    const ag = sim.agents;
    const pids: number[] = [];
    for (let a = 0; a < this.cama.length && a < ag.count; a++)
      if (this.cama[a] === o.pos && ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead && this.slot[a] === ag.nameId[a]) pids.push(ag.nameId[a]);
    const vacia = o.vacia > sim.tick;
    const para = vacia ? "Vacío por ahora" : o.dueno < 0 ? "Libre: será de quien lo necesite" : `Para ${this.paraQuien(o.dueno, pids.length ? pids : [o.dueno])}`;
    const porque = [o.r1, o.r2].filter((r) => r >= 0).map((r) => REGLAS[r]);
    const quien = o.quien >= 0 ? firstName(sim, o.quien) : "alguien";
    let causa: string;
    if (o.motivo === Motivo.Pareja) {
      const q = (sim.people as PeopleExtra | null)?.livingPartner?.(o.quien) ?? -1;
      causa = TEXTOS.causaPareja(quien, q >= 0 ? firstName(sim, q) : "su pareja");
    } else causa = TEXTOS.causaSuelo(quien, o.noches, sim.map.zOf(o.pos) > 0);
    let cuando: string;
    if (o.estado === ObraEstado.Fantasma) cuando = o.inicio - sim.tick > TICKS_PER_DAY / 2 ? "Empiezan mañana." : "Empiezan en un rato.";
    else if (o.estado === ObraEstado.EnObra) cuando = o.tipo === ObraTipo.Nicho ? "Lo están cavando." : "Lo están tendiendo.";
    else {
      const d = dateOf(o.dia);
      cuando = `Lo hizo ${o.autor >= 0 ? firstName(sim, o.autor) : "la colonia"} el día ${d.day} de ${SEASONS[d.season]}, año ${d.year}.`;
    }
    // Sin hoguera no se habla del fuego (REV6A-06): los tallos son "secos" y el musgo, solo musgo.
    const fuego = (stoneAgeOf(sim)?.hearthPos.length ?? 0) > 0;
    let nota =
      o.estado === ObraEstado.Hecha
        ? o.tallos
          ? fuego
            ? TEXTOS.conTallos
            : TEXTOS.conTallosSecos
          : fuego
            ? TEXTOS.conMusgo
            : TEXTOS.conMusgoSolo
        : o.tipo === ObraTipo.Nicho
          ? TEXTOS.hueco
          : "";
    if (vacia) nota = TEXTOS.aquiDormia(o.difunto >= 0 ? firstName(sim, o.difunto) : "alguien");
    if (o.pide) nota = PIDEN.tarjeta;
    return {
      ...(o.pide ? { pide: true } : {}),
      nombre: this.nombre(o),
      estado: o.estado === ObraEstado.Fantasma ? "fantasma" : o.estado === ObraEstado.EnObra ? "en obra" : "hecha",
      para,
      texto: o.tipo === ObraTipo.Nicho && sizeOf(o) > 1 ? "Un hueco de dos jergones picado en la roca, con una sola boca: abrigado y fuera del paso." : def.texto,
      porque,
      causa,
      cuando,
      nota,
    };
  }

  /** La tarjeta del rincón de tallado: quién lo pidió y por qué, con Sí / Mover / No mientras espera. */
  private infoTallado(o: Obra): ObraInfo {
    const sim = this.sim;
    const a = o.dueno >= 0 ? firstName(sim, o.dueno) : "alguien";
    let cuando: string;
    if (o.pide) cuando = "Espera tu respuesta.";
    else if (o.estado === ObraEstado.Fantasma) cuando = "Empiezan en un rato.";
    else if (o.estado === ObraEstado.EnObra) cuando = "Lo están armando.";
    else {
      const d = dateOf(o.dia);
      cuando = `Lo armó ${o.autor >= 0 ? firstName(sim, o.autor) : "la colonia"}; lo pidió el día ${d.day} de ${SEASONS[d.season]}, año ${d.year}.`;
    }
    return {
      nombre: OBRAS[ObraTipo.Tallado].nombre,
      estado: o.estado === ObraEstado.Fantasma ? "fantasma" : o.estado === ObraEstado.EnObra ? "en obra" : "hecha",
      para: `De ${a}`,
      texto: OBRAS[ObraTipo.Tallado].texto,
      porque: [o.r1, o.r2].filter((r) => r >= 0).map((r) => REGLAS[r]),
      causa: PROPUESTA_TALLADO.causa(a, o.noches),
      cuando,
      nota: o.pide ? "Lo pidió con una carta: tú decides." : o.estado === ObraEstado.Hecha ? "Aquí se talla; el borde del fuego queda para cocinar." : "",
      ...(o.pide ? { pide: true, mover: true } : {}),
      icono: "🪨",
    };
  }

  /** "Su lugar" para la ficha de un colono. */
  lugarDe(a: number): string {
    const sim = this.sim;
    const ag = sim.agents;
    if (a < 0 || a >= ag.count || ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead) return "";
    const p = this.lugarAsignado(a);
    const o = p >= 0 ? this.byPos.get(p) : undefined;
    if (!o) return a < this.suelo.length && this.slot[a] === ag.nameId[a] && this.suelo[a] > 0 ? "No tiene lugar: duerme en la piedra." : "Todavía no tiene lugar para dormir.";
    const pid = ag.nameId[a];
    const child = this.stage(pid) === 0;
    const others: string[] = [];
    for (let b = 0; b < this.cama.length && b < ag.count; b++)
      if (b !== a && this.cama[b] === o.pos && ag.tier[b] === Tier.Detailed && ag.activity[b] !== Activity.Dead && this.slot[b] === ag.nameId[b])
        others.push(firstName(sim, ag.nameId[b]));
    const con = others.length ? `, con ${joinY(others)}` : "";
    const donde = o.r1 === Regla.Fuego ? ", junto al fuego" : "";
    if (o.estado !== ObraEstado.Hecha) return `Le están haciendo ${o.tipo === ObraTipo.Nicho ? NICHO_UN[sizeOf(o)] : "un jergón"}${donde}${con}.`;
    if (child) return `Duerme con ${others.length ? joinY(others) : "los suyos"}${donde}.`;
    if (o.tipo === ObraTipo.Jergon) return o.r1 === Regla.Fuego ? `Duerme en el corro del fuego${con}.` : `Duerme en su jergón${con}.`;
    if (o.dueno >= 0 && o.dueno !== pid && sizeOf(o) > 1) return `Duerme en el nicho de ${firstName(sim, o.dueno)}${con}.`;
    return `Duerme en su ${sizeOf(o) > 1 ? "nicho" : "rincón"}${donde}${con}.`;
  }

  // ---------------------------------------------------------------- guardado

  private saveVuelta(): SavedVuelta | undefined {
    const v = this.v;
    if (!v.ok) return undefined;
    const head: number[] = [];
    for (let a = 0; a < v.n; a++) if (v.head[a] >= 0) head.push(a, v.head[a], v.stg[a]);
    return {
      ok: true,
      n: v.n,
      head,
      hh: Array.from(v.hh.subarray(0, v.nh)),
      ho: Array.from(v.ho.subarray(0, v.nh + 1)),
      hs: Array.from(v.hs),
      want: v.want.map((w) => [w.head, w.quien, w.noches, w.elder ? 1 : 0, w.size, w.motivo, w.hi]),
      anchor: v.anchor,
      fuego: v.fuego,
      cap: v.cap,
      cands: v.cands.map((c) => [c.pos, c.tipo, c.score, c.r1, c.r2, c.g, c.d, c.pp, c.max, c.u ? 1 : 0]),
      total: v.total,
      rz: v.rz.slice(),
      cr: [v.wi, v.made, v.faltan, v.m0tipo, v.m0motivo],
      m0: v.m0para,
    };
  }

  private loadVuelta(s: SavedVuelta | undefined): void {
    const v = this.v;
    v.clear();
    this.marcada = null;
    if (!s || !s.ok) return;
    const int = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x | 0 : 0);
    v.start(Math.max(0, int(s.n)));
    const h = Array.isArray(s.head) ? s.head : [];
    for (let k = 0; k + 2 < h.length; k += 3) {
      const a = int(h[k]);
      if (a >= 0 && a < v.n) {
        v.head[a] = int(h[k + 1]);
        v.stg[a] = Math.max(0, Math.min(2, int(h[k + 2])));
      }
    }
    const hh = (Array.isArray(s.hh) ? s.hh : []).map(int),
      ho = (Array.isArray(s.ho) ? s.ho : []).map(int),
      hs = (Array.isArray(s.hs) ? s.hs : []).map(int);
    if (ho.length === hh.length + 1 && ho[hh.length] === hs.length && ho.every((x, k) => x >= 0 && x <= hs.length && (k === 0 || x >= ho[k - 1]))) {
      v.nh = hh.length;
      v.hh = Int32Array.from(hh);
      v.ho = Int32Array.from(ho);
      v.hs = Int32Array.from(hs.map((a) => Math.max(0, a)));
    }
    v.want = (Array.isArray(s.want) ? s.want : [])
      .filter((r) => Array.isArray(r) && r.length >= 7)
      .map((r) => ({ head: int(r[0]), quien: int(r[1]), noches: int(r[2]), elder: r[3] === 1, size: int(r[4]), motivo: int(r[5]) as Motivo, hi: r.length > 6 ? int(r[6]) : -1 }));
    v.anchor = int(s.anchor);
    v.fuego = !!s.fuego;
    v.cap = int(s.cap);
    v.cands = (Array.isArray(s.cands) ? s.cands : [])
      .filter((r) => Array.isArray(r) && r.length >= 9)
      .map((r) => ({ pos: int(r[0]), tipo: int(r[1]) as ObraTipo, score: int(r[2]), r1: int(r[3]), r2: int(r[4]), g: int(r[5]), d: int(r[6]) & 3, pp: Math.sign(int(r[7])), max: int(r[8]), u: r[9] === 1 }));
    v.total = int(s.total);
    v.rz = [0, 1, 2, 3].map((k) => int(s.rz?.[k]));
    const cr = Array.isArray(s.cr) ? s.cr : [];
    v.wi = Math.max(0, int(cr[0]));
    v.made = Math.max(0, int(cr[1]));
    v.faltan = Math.max(0, int(cr[2]));
    v.m0tipo = int(cr[3]) === ObraTipo.Nicho ? ObraTipo.Nicho : ObraTipo.Jergon;
    v.m0motivo = int(cr[4]) === Motivo.Pareja ? Motivo.Pareja : Motivo.Suelo;
    v.m0para = typeof s.m0 === "string" ? s.m0 : "";
  }

  serialize(): ArrayBuffer {
    const ag = this.sim.agents;
    const n = Math.min(ag.count, this.cama.length);
    const fila = (o: Obra) => [
      o.pos, o.tipo, o.estado, o.dueno, o.autor, o.dia, o.inicio, o.r1, o.r2, o.quien, o.noches, o.tallos, o.motivo, o.vacia, o.difunto, o.celdas, o.camas, o.pide ? 1 : 0,
    ];
    const block: SavedBlock = {
      v: OBRAS_FORMAT,
      obras: this.obras.map(fila),
      au: this.autonomia,
      tall: this.tall ? fila(this.tall) : null,
      tallCard: this.tallCard,
      tallNo: this.tallNo,
      tallas: Array.from(this.tallas.entries())
        .sort((x, y) => x[0] - y[0])
        .flat(),
      campo: this.campo,
      cama: Array.from(this.cama.subarray(0, n)),
      slot: Array.from(this.slot.subarray(0, n)),
      suelo: Array.from(this.suelo.subarray(0, n)),
      corro: Array.from(this.corro.subarray(0, n)),
      prohibidas: Array.from(this.prohibidas).sort((x, y) => x - y),
      vetadas: Array.from(this.vetadas.entries())
        .filter(([, t]) => t > this.sim.tick)
        .sort((x, y) => x[0] - y[0]),
      propias: this.propias,
      enSuelo: this.enSuelo,
      dichoDia: this.dichoDia,
      hitos: this.hitos,
      sinSitio: this.sinSitio,
      sinCausa: this.sinCausa,
      sinPos: this.sinPos,
      vuelta: this.saveVuelta(),
    };
    const u8 = new TextEncoder().encode(JSON.stringify(block));
    return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const o = parseObrasBlob(buf);
    const size = this.sim.map.size;
    const ok = (p: unknown): p is number => Number.isInteger(p) && (p as number) >= 0 && (p as number) < size;
    const int = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x | 0 : 0);
    const tiles = (x: unknown) => (Array.isArray(x) ? (x as unknown[]).filter(ok) : []);
    const leer = (r: unknown[]): Obra => {
        const pos = r[0] as number;
        const tipo = r[1] as ObraTipo;
        // Formato 1: el rincón era de una casilla (se cava y se duerme en ella).
        let celdas = tiles(r[15]);
        let camas = tiles(r[16]);
        if (!camas.length) camas = [pos];
        if (tipo === ObraTipo.Nicho && !celdas.length) celdas = [pos];
        if (tipo === ObraTipo.Jergon) celdas = [];
        return {
          pos,
          tipo,
          estado: Math.max(0, Math.min(2, int(r[2]))) as ObraEstado,
          dueno: int(r[3]),
          autor: int(r[4]),
          dia: int(r[5]),
          inicio: int(r[6]),
          r1: int(r[7]),
          r2: int(r[8]),
          quien: int(r[9]),
          noches: int(r[10]),
          tallos: int(r[11]),
          motivo: (int(r[12]) === Motivo.Pareja ? Motivo.Pareja : Motivo.Suelo) as Motivo,
          vacia: Math.max(0, int(r[13])),
          difunto: r[14] === undefined ? -1 : int(r[14]),
          celdas,
          camas,
          pide: r[17] === 1,
        };
    };
    this.obras = o.obras.filter((r) => r.length >= 11 && ok(r[0]) && (r[1] === ObraTipo.Jergon || r[1] === ObraTipo.Nicho)).map(leer);
    const tr = Array.isArray(o.tall) ? o.tall : null;
    this.tall = tr && tr.length >= 11 && ok(tr[0]) && tr[1] === ObraTipo.Tallado ? leer(tr) : null;
    if (this.tall) {
      this.tall.celdas = [];
      this.tall.camas = [this.tall.pos];
    }
    this.autonomia = o.au === Autonomia.Preguntan || o.au === Autonomia.Mucho ? o.au : Autonomia.Basico;
    this.tallCard = Number.isInteger(o.tallCard) && this.tall ? (o.tallCard as number) : -1;
    this.tallNo = int(o.tallNo);
    this.tallas = new Map();
    const tl = Array.isArray(o.tallas) ? o.tallas : [];
    for (let k = 0; k + 1 < tl.length; k += 2) if (Number.isInteger(tl[k]) && tl[k] >= 0) this.tallas.set(tl[k], Math.max(0, int(tl[k + 1])));
    this.campo = ok(o.campo) ? o.campo : -1;
    this.cama = new Int32Array(0);
    this.slot = new Int32Array(0);
    this.suelo = new Uint8Array(0);
    this.corro = new Uint8Array(0);
    this.ensure();
    const n = Math.min(o.cama.length, o.slot.length, o.suelo.length, this.cama.length);
    const corro = o.corro ?? [];
    for (let a = 0; a < n; a++) {
      this.cama[a] = ok(o.cama[a]) ? o.cama[a] : -1;
      this.slot[a] = o.slot[a] | 0;
      this.suelo[a] = Math.max(0, Math.min(255, o.suelo[a] | 0));
      this.corro[a] = Math.max(0, Math.min(255, (corro[a] ?? 0) | 0));
    }
    this.prohibidas = new Set(o.prohibidas.filter(ok));
    this.vetadas = new Map(o.vetadas.filter((p) => Array.isArray(p) && ok(p[0])).map((p) => [p[0], p[1] | 0] as [number, number]));
    this.propias = Math.max(0, o.propias | 0);
    this.enSuelo = Math.max(0, o.enSuelo | 0);
    this.dichoDia = o.dichoDia | 0;
    // Formato 1: el bit 4 (HITO_OBRA << 2) ya era "primera obra hecha".
    this.hitos = o.hitos | 0;
    this.sinSitio = o.sinSitio | 0;
    this.sinCausa = Math.max(0, Math.min(3, (o.sinCausa ?? SinSitio.Lleno) | 0));
    this.sinPos = ok(o.sinPos) ? o.sinPos : -1;
    this.loadVuelta(o.vuelta);
    this.reindex();
  }
}

/** Distancia de Chebyshev en el plano (sin mirar el nivel). */
function dist(m: GameMap, a: number, b: number): number {
  const plane = m.w * m.h;
  const ax = a % m.w,
    ay = Math.floor((a % plane) / m.w);
  const bx = b % m.w,
    by = Math.floor((b % plane) / m.w);
  return Math.max(Math.abs(ax - bx), Math.abs(ay - by));
}

/** Valida un bloque "obras" (formato 1 o 2; lanza si está dañado). */
export function parseObrasBlob(buf: ArrayBuffer): SavedBlock {
  const o = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as Partial<SavedBlock>;
  if (!o || typeof o !== "object" || (o.v !== 1 && o.v !== OBRAS_FORMAT)) throw new Error("bloque de obras inválido");
  const arr = (v: unknown) => (Array.isArray(v) ? (v as number[]) : []);
  const num = (v: unknown, d: number) => (typeof v === "number" ? v : d);
  return {
    v: OBRAS_FORMAT,
    obras: Array.isArray(o.obras) ? (o.obras as unknown[][]).filter((r) => Array.isArray(r)) : [],
    campo: num(o.campo, -1),
    cama: arr(o.cama),
    slot: arr(o.slot),
    suelo: arr(o.suelo),
    corro: arr(o.corro),
    prohibidas: arr(o.prohibidas),
    vetadas: Array.isArray(o.vetadas) ? (o.vetadas as [number, number][]) : [],
    propias: num(o.propias, 0),
    enSuelo: num(o.enSuelo, 0),
    dichoDia: num(o.dichoDia, -1),
    hitos: num(o.hitos, 0),
    sinSitio: num(o.sinSitio, -1),
    sinCausa: num(o.sinCausa, SinSitio.Lleno),
    sinPos: num(o.sinPos, -1),
    vuelta: o.vuelta && typeof o.vuelta === "object" ? o.vuelta : undefined,
    au: num(o.au, 1),
    tall: Array.isArray(o.tall) ? o.tall : null,
    tallCard: num(o.tallCard, -1),
    tallNo: num(o.tallNo, 0),
    tallas: arr(o.tallas),
  };
}

/** Instala las obras solas: ganchos del sueño, trabajos, sistemas, órdenes y guardado. */
export function installObras(sim: Sim, st: SystemsState, pf: PathFinder): Obras {
  const ob = new Obras(sim, st, pf);
  modules.set(sim, ob);
  const blob = sim.restoreBlobs?.[OBRAS_BLOB];
  if (blob) {
    ob.restore(blob);
    delete sim.restoreBlobs![OBRAS_BLOB];
  }
  st.jobs.custom[JOB_JERGON] = {
    ticks: JERGON_TICKS,
    complete: (_id, t, a) => ob.terminar(t, a),
    label: (w) => (w ? OBRAS[ObraTipo.Jergon].trabajando : OBRAS[ObraTipo.Jergon].yendo),
  };
  st.jobs.custom[JOB_NICHO] = {
    ticks: NICHO_TICKS,
    complete: (_id, t, a) => ob.terminar(t, a),
    label: (w) => (w ? OBRAS[ObraTipo.Nicho].trabajando : OBRAS[ObraTipo.Nicho].yendo),
  };
  st.jobs.custom[JOB_TALLADO] = {
    ticks: TALLADO_TICKS,
    complete: (_id, t, a) => ob.terminar(t, a),
    label: (w) => (w ? OBRAS[ObraTipo.Tallado].trabajando : OBRAS[ObraTipo.Tallado].yendo),
  };
  // La necesidad del rincón de tallado: quién talla (y dónde), y desde dónde se talla cuando el rincón está hecho.
  const carve = st.jobs.custom[JOB_CARVE];
  if (carve) {
    const done = carve.complete;
    carve.complete = (id, t, a) => {
      const sa = stoneAgeOf(sim);
      const before = sa ? sa.tools : 0;
      done(id, t, a);
      if (sa && sa.tools > before) ob.tallo(a, t);
    };
  }
  const sys = stoneAgeSystemOf(sim);
  if (sys) {
    sys.carveSpot = () => ob.carveSpot();
    sys.emberLight = (hp) => ob.luzBrasa(hp);
  }
  sim.onCommand("choose", (_s, c: Command) => {
    if (c.type === "choose") ob.responder(c.card, c.option);
  });
  sim.onCommand("autonomia", (_s, c: Command) => {
    if (c.type === "autonomia") ob.setAutonomia(c.nivel);
  });
  st.sleepHook = (a) => ob.irACama(a);
  st.wakeHook = (a) => ob.despertar(a);
  st.restHook = (a) => ob.descanso(a);
  sim.onCommand("obra", (_s, c: Command) => {
    if (c.type !== "obra" || !Number.isInteger(c.pos) || c.pos < 0 || c.pos >= sim.map.size) return;
    if (c.act === "quitar") ob.quitar(c.pos);
    else if (c.act === "noaqui") ob.zona(c.pos, true);
    else if (c.act === "permitir") ob.zona(c.pos, false);
    else if (c.act === "si") ob.si(c.pos);
    else if (c.act === "no") ob.no(c.pos);
    else if (c.act === "mover" && typeof c.to === "number") ob.mover(c.pos, c.to);
  });
  // La vuelta del día en OB_SLICES tajadas (censo, reparto al alba, deseos, búsqueda y crear) y la validación.
  sim.addSystem({ name: "obras", period: OB_PERIOD, offset: OB_T0 % OB_PERIOD, run: () => ob.tajada(sim.tick) });
  sim.addSystem({ name: "obras-validar", period: OBRAS_VALIDAR_PERIOD, offset: 21, run: () => ob.validar() });
  sim.saveHooks.set(OBRAS_BLOB, () => ob.serialize());
  return ob;
}
