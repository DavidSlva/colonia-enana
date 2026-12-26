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
import { Mark, Tile, TILE_INFO, TILE_LOG_SIZE, type GameMap } from "../map";
import type { Sim, Command } from "../sim";
import type { PathFinder } from "../path";
import type { SystemsState } from "./state";
import { cancelJob, releaseJob } from "./jobs";
import { JOB_CARVE, JOB_JERGON, JOB_NICHO, JOB_TALLADO, NUM_SKILLS, skillOfMark } from "./worktypes";
import { refreshSpeed } from "./control";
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
  MAX_HEARTHS,
  HEARTH_COST,
  TOOL_STONE,
  COOK_RAW,
  GRABADOS_TOPE,
} from "./tuning";
import { stoneAgeOf, stoneAgeSystemOf } from "./stoneage";
import { vistaOf, OBJ_ESTANTES, OBJ_VASIJAS, OBJ_HORNO, OBJ_PIEDRA, OBJ_TABLA, OBJ_TINA } from "./vista";
import { HechoTipo } from "../cronica/api";
import { AIRE_CALIDAD } from "../../content/aire";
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
  Autonomia,
  PROPUESTA_TALLADO,
  PIDEN,
  MOMENTO,
  CuartoFn,
  CUARTO,
  CUARTO_MAX,
  CUARTO_BOCAS,
  MOVER,
  ASI_NO,
  LLEGADA,
  LEJOS,
  DESEO,
  PROPUESTA_HOGUERA,
  DORMIA,
  sinSitio,
  Tramo,
  TRAMO_DESDE,
  CALIDAD,
  OBJETO_EN_CUARTO,
  TallerTipo,
  TallerGrado,
  TallerCosa,
  LUGAR_PUNTOS,
  TALLERES,
  TALLER,
  CUARTO_Z1,
  CASA,
} from "../../content/obras";
import type { CasaSim } from "./construir";
import { CUARTO_CURAR } from "../../content/enfermeria";
import { CUARTO_COMEDOR } from "../../content/salas";
import { huertosOf } from "./huertos";
import { sitioCama, mejorSitioHoguera, porqueHoguera, evaluarSitio, salidaParaHoguera, abrirSalidaHoguera } from "./sitio";
import type { Destino } from "../zonas/api";

export const OBRAS_BLOB = "obras";
/**
 * 4 (Muros de verdad, parte 6, 2026-12-26): las camas de las casas (`Motivo.Casa`), su piel de abrigo (`cp`, claves de
 * lugar), sus camas de madera (`cm`, [casilla, escalón]) y los arreglos pendientes (`cj`). Solo si hay algo de eso: una
 * partida sin casas sigue guardando el 3, igual que antes (mismo `stateHash`). El 1 al 3 cargan igual (sin casas).
 */
const OBRAS_FORMAT = 3;
const OBRAS_FORMAT_CASAS = 4;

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
/** REV6A-07: la vuelta de la llegada corre en la pasada del sistema "obras" que cae en [LLEGADA_TICK, +OB_PERIOD). */
export const LLEGADA_TICK = 200;
/** Hasta cuántos N0 corre la vuelta de la llegada de una vez (la expedición; una partida de prueba grande no). */
const LLEGADA_MAX_N0 = 40;
/** Muros, parte 6: pieles que se guardan (además de una por mayor) antes de llevar una a una casa. */
const CASA_PIELES_RESERVA = 3;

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
/** VIS6-10: ya se armó un rincón de tallado alguna vez (el siguiente "vuelve a armar" en la crónica). */
const HITO_TALLADO = 32;
/** Artesanía (índice en VALUES): rechazar el rincón de tallado pesa solo a quien la valora. */
const V_ARTESANIA = VALUES.findIndex((v) => v.id === "artesania");

/** Por qué se pidió la obra. */
export const enum Motivo {
  Suelo = 0,
  Pareja = 1,
  /** REV6A-07: los fundadores llegaron sin lugar (los primeros LLEGADA.dias días). */
  Llegada = 2,
  /** Muros, parte 6: una familia sin casa y una casa vacía (una familia en cada casa). */
  Casa = 3,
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
/**
 * ¿La marca pisa una obra sola (la desarma)? Excavar, escalera o muro sí; Demoler y Pulir no: Demoler la quita un
 * colono (systems/construir.ts, con el Quitar de siempre) y pulir no estorba.
 */
const pisa = (mk: number): boolean => mk !== Mark.None && mk !== Mark.Quitar && mk !== Mark.Pulir && mk !== Mark.Grabar;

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
  /** Fase 6a-2, "Aquí dormía" en un lugar compartido: ternas [cama (índice en `camas`), hasta el tick, quién dormía]. */
  rollo: number[];
  /** Quién durmió la última vez en cada cama (persona o -1): de ahí sale qué jergón se enrolla al morir alguien. */
  ocup: number[];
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
  /** Fase 6a-2 (formato 3): "Así no", quien no llega, la sala pedida, la hoguera propuesta y la primera obra. */
  asiNo?: number[];
  lejos?: number[];
  lejosF?: number[];
  sala?: number[];
  salaQuien?: number[];
  salaHoy?: number[];
  hog?: unknown[] | null;
  hogCard?: number;
  hogNo?: number;
  hogNoches?: number[];
  hogDia?: number;
  primera?: number;
  /** Formato 4 (Muros, parte 6): pieles de las casas, camas de madera [casilla, escalón] y arreglos pendientes. */
  cp?: number[];
  cm?: number[];
  cj?: number[];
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
  /** Tipo de obra (ObraTipo). */
  tipo?: number;
  /** Fase 6a-2: el cuarto donde está (la habitación deducida), si es una cama hecha. */
  cuarto?: CuartoInfo;
  /** Se puede mover (Mover): qué tocar. */
  moverTxt?: string;
  /** "Así no" (poner: deja de hacerse solo) o "Que lo hagan solos" (quitar), según el tipo de obra. */
  asiNo?: "poner" | "quitar";
  /** La colonia cava (cava.ts): una sala que abren solos (la tarjeta lleva ✕ Quitar en vez de Demoler). */
  cava?: boolean;
  /** Salas equipadas (systems/salas.ts): el tramo de la sala, lo que tiene, lo que le falta para digno y lo que da. */
  sala?: { tramo: number; nombre: string; tiene: string[]; falta: string[]; da: string; titulo?: string };
  /** Salas equipadas, parte 2: la tarjeta de una sala que la cava no deja quitar (dormitorio, taller, curar, despensa). */
  sinQuitar?: true;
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
  /** Fase 6a-2: deseos y avisos (quien no llega a su lugar) para Pendientes. */
  avisos?: ObrasPendiente[];
  /** Tipos de obra pasados a pedido con "Así no" (ObraTipo). */
  asiNo?: number[];
  /** Lo último que dijo la barra de las obras y dónde está (tocar la línea lleva ahí: REV6A-10). */
  anuncio?: ObrasPendiente;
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

/**
 * Geometría de un cuarto (caché por casilla clave; no se guarda). Vale mientras ninguna casilla de su caja (más un
 * borde) cambie: se mira en `map.tileLog`. `cerrado`: suelo de CUARTO_MAX casillas o menos con CUARTO_BOCAS bocas o
 * menos (una boca es un paso de una casilla de ancho hacia afuera). `tiles`: el suelo de adentro.
 */
interface Geo {
  seq: number;
  ver: number;
  cseq: number;
  cerrado: boolean;
  tiles: Int32Array;
  bocas: number;
  fuego: boolean;
  z: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Lo que es un cuarto (la habitación deducida): su función, su nombre, por qué y qué efecto tiene. */
export interface CuartoInfo {
  fn: CuartoFn;
  nombre: string;
  porque: string;
  efecto: string;
  /** Fase 6a, tramo 2: la calidad del cuarto (solo los cerrados). */
  calidad?: CalidadInfo;
  /** Fase 6a, tramo 2: el suelo del cuarto (para teñirlo en la pantalla mientras la tarjeta está abierta). */
  tiles?: number[];
}

/**
 * Fase 6a, tramo 2: la calidad de un cuarto cerrado (regla 6 de "Construcción"). Se deduce, no se guarda. `puntos` es
 * la suma; `causas`, lo que sumó o restó ("+1 holgado: 8 casillas para 2"); `sube`, lo que más falta para el tramo
 * siguiente ("" en digno); `efecto`, lo que da al despertar ("" si nada).
 */
export interface CalidadInfo {
  tramo: Tramo;
  nombre: string;
  puntos: number;
  causas: string[];
  sube: string;
  efecto: string;
}

/**
 * Fase 6a, tramo 2: un taller deducido (el contrato con la 6g, "Elaboración", regla 5). Un PUESTO de un oficio y lo
 * que el lugar le da a lo que se hace ahí:
 *  - `grado`: Aire (donde se pueda, −2), Rincon (su puesto, 0), Taller (cuarto cerrado de su oficio, +1) o Completo
 *    (además su pieza, luz y el material a mano, +2). `lugar` son esos puntos (LUGAR_PUNTOS).
 *  - `falta`: lo que le falta para el grado siguiente y para ser completo (TallerCosa), en orden; vacío si completo.
 *  - `luz`, `material`, `pieza`: las entradas de calidad por separado, por si la 6g las quiere nombrar.
 * Se deduce cada vez (mapa, obras, objetos, almacén): no se guarda ni tiene efectos.
 */
export interface TallerInfo {
  tipo: TallerTipo;
  pos: number;
  grado: TallerGrado;
  lugar: number;
  falta: TallerCosa[];
  luz: boolean;
  material: boolean;
  pieza: boolean;
  /** Tallado: si la pieza es el banco de la elaboración (sin él, `pieza` puede ser el tajo de la sala cavada). */
  banco: boolean;
  /** Quién es su dueño (el rincón de tallado es de quien lo pidió) o -1. */
  dueno: number;
  cuarto: CuartoFn;
  /** Para la tarjeta: "Taller de tallado de Bruni", la línea del lugar y la de lo que falta. */
  nombre: string;
  texto: string;
  faltaTxt: string;
  lugarTxt: string;
}

/** Cola del relleno de los cuartos y si cada casilla es boca (arreglos fijos del módulo: sin crear objetos). */
const CQ = new Int32Array(CUARTO_MAX * 3);
const CB = new Uint8Array(CUARTO_MAX * 3);
const SIN_CASILLAS = new Int32Array(0);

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
  /** Fase 6a-2, "Así no": tipos de obra (ObraTipo) que dejaron de hacerse solos y se piden. */
  asiNo = new Set<number>();
  /** AUD6A-08, por ranura: noches seguidas en que tenía lugar pero no llegó (el camino era muy largo), y si esta vez no
   * llegó (lo pone `irACama`, lo lee `despertar`). */
  lejos = new Uint8Array(0);
  lejosF = new Uint8Array(0);
  /** Deseo de una sala nueva (regla 8): días seguidos sin sitio, desde qué tick se pide, cuándo pesó por última vez y
   * quiénes lo piden (personas). */
  salaDias = 0;
  salaDesde = -1;
  salaPeso = -1;
  salaQuien: number[] = [];
  /** La carta de la hoguera para un nivel sin fuego: la propuesta (fantasma), su carta, el veto y las noches por nivel. */
  hog: Obra | null = null;
  hogCard = -1;
  hogNo = 0;
  /** Noches seguidas con al menos PROPUESTA_HOGUERA.minimo adultos durmiendo en el nivel z sin fuego (z → noches) y el
   * día de la última cuenta. */
  hogNoches = new Map<number, number>();
  hogDia = -1;
  /** Día de la última cuenta del deseo de sala y quiénes se quedaron sin lugar en la vuelta de hoy (vale una vuelta). */
  salaDia = -1;
  private salaHoy: number[] = [];
  /** La primera obra sola (casilla clave): la crónica cuenta esa misma cuando la terminen (REV6A-12). -1 = ninguna. */
  primera = -1;
  /** Lo último que la barra dijo de las obras y adónde lleva tocarlo (REV6A-10). */
  anuncio = "";
  anuncioPos = -1;
  /** Geometría de los cuartos por casilla clave (no se guarda: es una caché de lo que hay en el mapa). */
  private geo = new Map<number, Geo>();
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
    const l = new Uint8Array(n);
    l.set(this.lejos);
    this.lejos = l;
    const lf = new Uint8Array(n);
    lf.set(this.lejosF);
    this.lejosF = lf;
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
      this.lejos[a] = 0;
      this.lejosF[a] = 0;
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
    const k = pid === o.dueno ? 0 : this.stage(pid) === 0 ? Math.min(2, c.length - 1) : 1;
    if (!o.rollo.length || !this.enrollada(o, k)) return c[k];
    // Su cama es la de quien murió y está enrollada ("Aquí dormía"): duerme en otra del nicho.
    for (const j of [1, 0, 2]) if (j < c.length && !this.enrollada(o, j)) return c[j];
    return c[k];
  }

  /** ¿La cama `k` de la obra está enrollada (murió quien dormía ahí y todavía no pasan los días)? */
  private enrollada(o: Obra, k: number): boolean {
    for (let j = 0; j + 2 < o.rollo.length; j += 3) if (o.rollo[j] === k && o.rollo[j + 1] > this.sim.tick) return true;
    return false;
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
    if (!p || p.length === 0) {
      // Se llega, pero el camino es más largo de lo que alcanza a buscar (AUD6A-08): esta noche duerme donde está, y
      // se cuenta para decirlo en Pendientes.
      this.ensure();
      this.lejosF[a] = 1;
      return false;
    }
    releaseJob(sim, this.st, a);
    ex.setPath(a, p, bed);
    ag.activity[a] = Activity.Walking;
    return true;
  }

  /** Al despertar: el pensamiento que corresponde (lo dice el cuarto donde durmió) y la cuenta de noches. */
  despertar(a: number): string {
    this.ensure();
    this.fresh(a);
    const sim = this.sim;
    const bed = this.puestoDe(a);
    const lejos = this.lejosF[a] === 1;
    this.lejosF[a] = 0;
    if (bed >= 0 && bed === sim.agents.pos[a]) {
      this.suelo[a] = 0;
      this.lejos[a] = 0;
      this.propias++;
      const o = this.byPos.get(this.cama[a]);
      const pid = sim.agents.nameId[a];
      if (o) {
        const k = o.camas.indexOf(bed);
        if (k >= 0) {
          while (o.ocup.length < o.camas.length) o.ocup.push(-1);
          o.ocup[k] = pid;
        }
      }
      if (!(this.hitos & HITO_NOCHE)) {
        this.hitos |= HITO_NOCHE;
        const who = firstName(sim, pid);
        sim.say(TEXTOS.primeraNoche(who));
        sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: pid, x: TEXTOS.cronicaNoche(sim.names[pid] ?? who) });
        // El momento de la primera noche propia (V6A-11): tira con Ver, brillo de un día sobre el jergón y sonido.
        const que = !o || o.tipo === ObraTipo.Jergon ? "jergón" : sizeOf(o) > 1 ? "nicho" : "rincón";
        vistaOf(sim)?.momentoOtro("noche_propia", MOMENTO.noche.nombre, MOMENTO.noche.tira(who, que), pid, bed);
      }
      // El efecto lo da el cuarto deducido (cimiento 13d), no el tipo de obra: un jergón en un cuarto cerrado de su
      // hogar es un dormitorio; un cuarto con varios hogares o con el fuego adentro, común; el corro, al raso junto al
      // fuego (REV6A-06: un jergón lejos del fuego es "su jergón" y no cuenta para que la pareja pida nicho).
      const fn = o ? this.funcion(bed) : CuartoFn.Familia;
      // Salas equipadas, parte 2: la cama de un dormitorio cavado despierta con el confort de su sala (+2 cuidado, +5
      // digno, la mejor sala del día; lo vacío no castiga). Se mira por la sala de la cama, no por el cuarto deducido.
      const enSala = !!o && !!this.despertarHook?.(pid, bed);
      // Fase 6a, tramo 2: la calidad del cuarto pesa al despertar (solo los tramos de las puntas, y moderado).
      if (o && !enSala && fn !== CuartoFn.Corro && fn !== CuartoFn.Ninguno) {
        const g = this.geometria(bed);
        if (g.cerrado) {
          const tr = this.calidadDe(g, false).tramo;
          if (tr === Tramo.Digno) sim.people?.addThought(pid, "lugar_hermoso");
          else if (tr === Tramo.Pelado) sim.people?.addThought(pid, "lugar_feo");
          // Muros, parte 6: la casa cuidada también se agradece al despertar (como el dormitorio cuidado de las salas).
          else if (tr === Tramo.Cuidado && g.z === 0 && this.esCasa(o)) sim.people?.addThought(pid, "desperto_en_su_casa");
        }
      }
      if (fn === CuartoFn.Corro || fn === CuartoFn.Comun || fn === CuartoFn.Revuelto) {
        if (this.corro[a] < 255) this.corro[a]++;
        return fn === CuartoFn.Corro ? "durmio_en_corro" : "durmio_en_comun";
      }
      this.corro[a] = 0;
      return fn === CuartoFn.Familia ? "durmio_bien" : "durmio_en_su_jergon";
    }
    this.corro[a] = 0;
    if (bed >= 0 && lejos) {
      // Tenía lugar pero no llegó: no es "sin lugar propio" (AUD6A-08). Pendientes lo dice a las LEJOS.noches.
      if (this.lejos[a] < 255) this.lejos[a]++;
      this.enSuelo++;
      return "durmio_lejos";
    }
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

  // ---------------------------------------------------------------- la habitación deducida (cimiento 13d)

  /**
   * Geometría del cuarto de la casilla `pos` (caché por casilla). Se rehace solo si cambió una casilla de su caja (o
   * el mapa se escribió a mano): es una función del mapa, así que con caché o sin ella da lo mismo.
   */
  private geometria(pos: number): Geo {
    // Salas equipadas (systems/salas.ts): una sala cavada sin camas es su rectángulo (sus celdas sin la puerta), no lo
    // que dé el relleno (una columna o un pasillo pegado no la parten ni la abren). Sin el gancho, como siempre.
    const sh = this.salaHook;
    if (sh) {
      const sg = this.geoSala(pos, sh);
      if (sg) return sg;
    }
    const g0 = this.geo.get(pos);
    if (g0 && this.geoVale(g0)) return g0;
    const g = this.medir(pos);
    if (this.geo.size > 4 * (this.obras.length + 16)) this.geo.clear();
    this.geo.set(pos, g);
    return g;
  }

  /** La geometría de la sala cavada de la casilla `pos` (null si no es de una sala de las que se reconocen). */
  private geoSala(pos: number, sh: (pos: number) => { t: number; celdas: readonly number[] } | null): Geo | null {
    const s = sh(pos);
    if (!s) return null;
    const m = this.sim.map;
    const W = m.w,
      plane = W * m.h;
    const z = Math.floor(pos / plane);
    const tiles: number[] = [];
    let fuego = false;
    let x0 = W,
      y0 = m.h,
      x1 = -1,
      y1 = -1;
    for (let k = 1; k < s.celdas.length; k++) {
      const c = s.celdas[k];
      if (!m.walkable(c)) continue;
      tiles.push(c);
      if (m.tiles[c] === Tile.Hearth) fuego = true;
      const x = c % W,
        y = Math.floor((c % plane) / W);
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    if (!tiles.length) return null;
    return { seq: m.tileSeq, ver: m.version, cseq: m.changeSeq, cerrado: true, tiles: Int32Array.from(tiles), bocas: 1, fuego, z, x0, y0, x1, y1 };
  }

  private geoVale(g: Geo): boolean {
    const m = this.sim.map;
    if (g.seq === m.tileSeq && g.ver === m.version) return true;
    if (m.version - g.ver !== m.changeSeq - g.cseq || m.tileSeq - g.seq > TILE_LOG_SIZE) return false;
    const W = m.w,
      plane = W * m.h;
    for (let q = g.seq; q < m.tileSeq; q++) {
      const i = m.tileLog[q & (TILE_LOG_SIZE - 1)];
      if (Math.floor(i / plane) !== g.z) continue;
      const x = i % W,
        y = Math.floor((i % plane) / W);
      if (x >= g.x0 - 1 && x <= g.x1 + 1 && y >= g.y0 - 1 && y <= g.y1 + 1) return false;
    }
    g.seq = m.tileSeq;
    g.ver = m.version;
    g.cseq = m.changeSeq;
    return true;
  }

  /** ¿La casilla caminable `i` es una boca: un paso de una casilla de ancho (dos vecinas caminables enfrentadas) o una escalera? */
  private angosta(i: number): boolean {
    const m = this.sim.map;
    if (m.tiles[i] === Tile.Stair) return true;
    const W = m.w,
      H = m.h,
      plane = W * H;
    const x = i % W,
      y = Math.floor((i % plane) / W);
    // Salas equipadas: una columna dentro de un cuarto no hace bocas a su lado (se pasa alrededor de ella).
    const col = this.columnaHook;
    const pasa = col ? (j: number) => m.walkable(j) || col(j) : (j: number) => m.walkable(j);
    const n = y > 0 && pasa(i - W),
      s = y < H - 1 && pasa(i + W),
      w = x > 0 && pasa(i - 1),
      e = x < W - 1 && pasa(i + 1);
    return (n && s && !w && !e) || (w && e && !n && !s);
  }

  /**
   * Relleno acotado desde `pos` por el suelo de su nivel: se cuenta el suelo de adentro hasta CUARTO_MAX casillas y no
   * se pasa por las bocas. En la superficie no hay techo: nada es cuarto.
   */
  private medir(pos: number): Geo {
    const m = this.sim.map;
    const W = m.w,
      H = m.h,
      plane = W * H;
    const z = Math.floor(pos / plane);
    const px = pos % W,
      py = Math.floor((pos % plane) / W);
    const g: Geo = { seq: m.tileSeq, ver: m.version, cseq: m.changeSeq, cerrado: false, tiles: SIN_CASILLAS, bocas: 0, fuego: false, z, x0: px, y0: py, x1: px, y1: py };
    // Muros, parte 6: arriba, solo el adentro de una casa (techo y puerta) es un cuarto. Lo demás no, y su caja se agranda
    // dos casillas: así el muro que cierra una casa alrededor invalida la caché (los muros quedan a 3 o menos).
    if (z === 0 && !this.casaHook?.(pos)) {
      g.x0 -= 2;
      g.y0 -= 2;
      g.x1 += 2;
      g.y1 += 2;
      return g;
    }
    if (!m.walkable(pos)) return g;
    const cap = CQ.length;
    let tot = 1,
      head = 0,
      n = 0,
      bocas = 0,
      abierto = false;
    CQ[0] = pos;
    CB[0] = 0;
    while (head < tot && !abierto) {
      const t = CQ[head];
      const boca = CB[head];
      head++;
      if (boca) continue;
      if (++n > CUARTO_MAX) {
        abierto = true;
        break;
      }
      const x = t % W,
        y = Math.floor((t % plane) / W);
      for (let k = 0; k < 4; k++) {
        const xx = x + DX[k],
          yy = y + DY[k];
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        const nb = t + DX[k] + DY[k] * W;
        if (!m.walkable(nb)) continue;
        let seen = false;
        for (let j = 0; j < tot && !seen; j++) seen = CQ[j] === nb;
        if (seen) continue;
        if (tot >= cap) {
          abierto = true;
          break;
        }
        const b = this.angosta(nb) ? 1 : 0;
        CQ[tot] = nb;
        CB[tot] = b;
        tot++;
        bocas += b;
        if (xx < g.x0) g.x0 = xx;
        if (xx > g.x1) g.x1 = xx;
        if (yy < g.y0) g.y0 = yy;
        if (yy > g.y1) g.y1 = yy;
      }
    }
    g.bocas = bocas;
    g.cerrado = !abierto && bocas <= CUARTO_BOCAS;
    if (!g.cerrado) return g;
    g.tiles = new Int32Array(n);
    let k = 0;
    for (let j = 0; j < tot; j++)
      if (!CB[j]) {
        g.tiles[k++] = CQ[j];
        if (m.tiles[CQ[j]] === Tile.Hearth) g.fuego = true;
      }
    return g;
  }

  /**
   * Función del cuarto donde está la cama `pos` (sin crear objetos: corre al despertar). Cerrado: con las camas de un
   * solo hogar, dormitorio de ese hogar; de varios, o con el fuego adentro, común; con el rincón de tallado y camas sin
   * fuego, revuelto; con el rincón y sin camas, taller. Abierto: el corro si está en la luz de una hoguera encendida.
   */
  funcionDeducida(pos: number): CuartoFn {
    const g = this.geometria(pos);
    if (!g.cerrado) {
      const o = this.byPos.get(pos);
      return o && o.camas.includes(pos) && o !== this.tall && o !== this.hog && this.esCorro(pos) ? CuartoFn.Corro : CuartoFn.Ninguno;
    }
    let first: Obra | undefined;
    let varios = false,
      camas = 0,
      tall = false;
    const t = g.tiles;
    for (let k = 0; k < t.length; k++) {
      const o = this.byPos.get(t[k]);
      if (!o || o === this.hog) continue;
      if (o === this.tall) {
        tall = true;
        continue;
      }
      if (!o.camas.includes(t[k])) continue;
      camas++;
      if (!first) first = o;
      else if (o !== first) varios = true;
    }
    if (!camas) {
      if (tall) return CuartoFn.Taller;
      if (g.fuego) return CuartoFn.Cocina;
      // Salas equipadas: la sala que cavó la colonia dice para qué es (comedor, despensa, taller, curar).
      const sf = this.salaHook?.(pos)?.fn;
      if (sf !== undefined && sf !== CuartoFn.Ninguno) return sf as CuartoFn;
      // Enfermería (E1): con una cama de curar adentro, cuarto de curar.
      const cura = this.curaHook;
      if (cura) for (let k = 0; k < t.length; k++) if (cura(t[k])) return CuartoFn.Curar;
      const vi = vistaOf(this.sim);
      if (vi)
        for (let k = 0; k < t.length; k++) {
          const ob = vi.objetoEn(t[k]);
          if (ob && (ob.t === OBJ_ESTANTES || ob.t === OBJ_VASIJAS)) return CuartoFn.Despensa;
        }
      return CuartoFn.Ninguno;
    }
    if (g.fuego) return CuartoFn.Comun;
    if (tall) return CuartoFn.Revuelto;
    return varios ? CuartoFn.Comun : CuartoFn.Familia;
  }

  /**
   * El cuarto de la casilla `pos` para la tarjeta y la ficha: función, nombre, por qué y efecto. null si no hay nada
   * que decir (al raso sin cama, o un cuarto sin camas ni taller).
   */
  cuarto(pos: number): CuartoInfo | null {
    const m = this.sim.map;
    if (pos < 0 || pos >= m.size) return null;
    const own = this.byPos.get(pos);
    const key = own && own !== this.tall && own !== this.hog && own.camas.length ? own.camas[0] : pos;
    if (!m.walkable(key)) return null;
    const fn = this.funcion(key);
    const g = this.geometria(key);
    const sim = this.sim;
    if (fn === CuartoFn.Ninguno) {
      if (!own || own === this.hog || own === this.tall || !own.camas.includes(pos) || own.estado !== ObraEstado.Hecha) return null;
      return { fn, nombre: "Al raso", porque: CUARTO.porNinguno, efecto: CUARTO.efNinguno };
    }
    if (fn === CuartoFn.Corro) return { fn, nombre: CUARTO.corro, porque: CUARTO.porCorro, efecto: CUARTO.efCorro };
    // Fase 6a, tramo 2: los cuartos cerrados dicen su calidad y su suelo (para teñirlo mientras se mira).
    const mas = (c: CuartoInfo): CuartoInfo => (g.cerrado ? { ...c, calidad: this.calidadDe(g, true), tiles: Array.from(g.tiles) } : c);
    if (fn === CuartoFn.Taller) {
      const d = this.tall && this.tall.dueno >= 0 ? firstName(sim, this.tall.dueno) : "la colonia";
      return mas({ fn, nombre: CUARTO.taller(d), porque: CUARTO.porTaller, efecto: CUARTO.efTaller });
    }
    if (fn === CuartoFn.Comedor) return mas({ fn, nombre: CUARTO_COMEDOR.nombre, porque: CUARTO_COMEDOR.porque, efecto: CUARTO_COMEDOR.efecto });
    if (fn === CuartoFn.Cocina) return mas({ fn, nombre: CUARTO.cocina, porque: CUARTO.porCocina, efecto: CUARTO.efCocina });
    if (fn === CuartoFn.Despensa) return mas({ fn, nombre: CUARTO.despensa, porque: CUARTO.porDespensa(this.objetosEn(g.tiles) || "estantes"), efecto: CUARTO.efDespensa });
    if (fn === CuartoFn.Revuelto) return mas({ fn, nombre: CUARTO.revuelto, porque: CUARTO.porRevuelto, efecto: CUARTO.efComun });
    // Z1: los cuartos que solo existen por el destino del jugador (el aislado llega con E4). E1: el de curar también se
    // deduce de sus camas de curar (`curaHook`); con el destino "curar" del jugador, manda el suyo.
    if (fn === CuartoFn.Curar && (this.sinDestino || this.zonasHook?.destino(pos) !== "curar"))
      return mas({ fn, nombre: CUARTO_CURAR.nombre, porque: CUARTO_CURAR.porque, efecto: CUARTO_CURAR.efecto });
    if (fn === CuartoFn.Curar) return mas({ fn, nombre: CUARTO_Z1.curar, porque: CUARTO_Z1.porTuyo, efecto: CUARTO_Z1.efCurar });
    if (fn === CuartoFn.Aislar) return mas({ fn, nombre: CUARTO_Z1.aislar, porque: CUARTO_Z1.porTuyo, efecto: CUARTO_Z1.efAislar });
    // Los hogares con cama adentro.
    const hs: Obra[] = [];
    for (let k = 0; k < g.tiles.length; k++) {
      const o = this.byPos.get(g.tiles[k]);
      if (o && o !== this.tall && o !== this.hog && o.camas.includes(g.tiles[k]) && !hs.includes(o)) hs.push(o);
    }
    // Z1: un cuarto para dormir que el jugador marcó y todavía no tiene camas.
    if (!hs.length) return mas({ fn, nombre: CUARTO.comun, porque: CUARTO_Z1.porTuyo, efecto: CUARTO.efComun });
    if (fn === CuartoFn.Comun)
      return mas({ fn, nombre: g.fuego ? CUARTO.comunFuego : CUARTO.comun, porque: g.fuego ? CUARTO.porComunFuego : CUARTO.porComun(hs.length), efecto: CUARTO.efComun });
    const o = hs[0];
    let nombre: string;
    // Muros, parte 6: el cuarto de una casa es la casa de su familia.
    const casa = g.z === 0 && this.esCasa(o);
    if (o.vacia > sim.tick) nombre = o.difunto >= 0 ? CUARTO.aquiDormia(firstName(sim, o.difunto)) : casa ? CASA.vacia : CUARTO.vacio;
    else if (o.dueno < 0) nombre = casa ? CASA.vacia : CUARTO.vacio;
    else nombre = casa ? CASA.cuarto(this.hogarDe(o)) : CUARTO.familia(this.hogarDe(o));
    if (casa) return mas({ fn, nombre, porque: CASA.porque, efecto: CASA.efecto });
    return mas({ fn, nombre, porque: CUARTO.porFamilia(g.tiles.length, g.bocas), efecto: CUARTO.efFamilia });
  }

  // ---------------------------------------------------------------- fase 6a, tramo 2: calidad de los cuartos

  /**
   * El tramo de calidad del cuarto cerrado donde está la casilla `pos` (null si no es un cuarto cerrado). Función pura
   * del mapa, las obras, los objetos, las hogueras y los bancales: no se guarda y leerla no cambia nada.
   */
  calidad(pos: number): CalidadInfo | null {
    const m = this.sim.map;
    if (pos < 0 || pos >= m.size || !m.walkable(pos)) return null;
    const g = this.geometria(pos);
    return g.cerrado ? this.calidadDe(g, true) : null;
  }

  /** Lo que hay adentro (objetos del saber), dicho en una frase corta: "los estantes y las vasijas". */
  private objetosEn(tiles: Int32Array): string {
    const vi = vistaOf(this.sim);
    if (!vi) return "";
    const que: string[] = [];
    for (let k = 0; k < tiles.length; k++) {
      const t = tiles[k] === vi.tabla ? OBJ_TABLA : (vi.objetoEn(tiles[k])?.t ?? -1);
      const n = OBJETO_EN_CUARTO[t];
      if (n && !que.includes(n)) que.push(n);
    }
    return joinY(que);
  }

  /**
   * La luz de un cuarto: 2 si tiene una hoguera encendida adentro, 1 si le llega la de una a HEARTH_RADIUS o menos de
   * su caja, 3 si tiene (o toca) un bancal de luz fría que alumbra, 0 si está a oscuras.
   */
  private luzDe(g: Geo): number {
    const sim = this.sim;
    const m = sim.map;
    const sa = stoneAgeOf(sim);
    let cerca = false;
    if (sa)
      for (let h = 0; h < sa.hearthPos.length; h++) {
        const p = sa.hearthPos[h];
        if (sa.hearthFuel[h] <= 0 || m.zOf(p) !== g.z) continue;
        const x = m.xOf(p),
          y = m.yOf(p);
        if (x >= g.x0 && x <= g.x1 && y >= g.y0 && y <= g.y1 && g.tiles.includes(p)) return 2;
        const dx = x < g.x0 ? g.x0 - x : x > g.x1 ? x - g.x1 : 0,
          dy = y < g.y0 ? g.y0 - y : y > g.y1 ? y - g.y1 : 0;
        if (Math.max(dx, dy) <= HEARTH_RADIUS) cerca = true;
      }
    if (cerca) return 1;
    // Salas equipadas, parte 2: la lámpara de la sala cuenta como luz (la del taller y la del cuarto de curar).
    if (this.luzHook?.(g.tiles)) return 1;
    const hu = huertosOf(sim);
    if (hu) for (let k = 0; k < g.tiles.length; k++) if (m.tiles[g.tiles[k]] === Tile.Farm && hu.luzFriaEn(g.tiles[k])) return 3;
    return 0;
  }

  /**
   * Suma la calidad (regla 6): espacio por cabeza, paredes, luz, lo que hay adentro y lo que estorba. `texto`: arma
   * las causas y lo que falta (la tarjeta); sin él, solo el tramo (al despertar). Sin crear objetos sin texto.
   */
  private calidadDe(g: Geo, texto: boolean): CalidadInfo {
    // Salas equipadas (systems/salas.ts): en las salas que se equipan, el confort (equipo, belleza y molestias) reemplaza
    // a esta suma, con los mismos cuatro nombres. Sin el gancho (o en otro cuarto), como siempre.
    const cf = this.confortHook?.(g.tiles, texto);
    if (cf) return cf;
    const sim = this.sim;
    const m = sim.map;
    const W = m.w,
      plane = W * m.h;
    const t = g.tiles;
    const n = t.length;
    const causas: string[] = [];
    const sig = (v: number, s: string) => {
      if (texto) causas.push(`${v > 0 ? "+" : "−"}${Math.abs(v)} ${s}`);
      return v;
    };
    let pts = 0;
    // Espacio por cabeza: las camas del cuarto (sin camas, el suelo).
    let camas = 0;
    for (let k = 0; k < n; k++) {
      const o = this.byPos.get(t[k]);
      if (o && o !== this.tall && o !== this.hog && o.camas.includes(t[k])) camas++;
    }
    let per = 0;
    if (camas > 0) {
      per = Math.floor(n / camas);
      if (per <= 1 && camas >= 3) pts += sig(-1, CALIDAD.estrecho(n, camas));
      else if (per >= 8) pts += sig(2, CALIDAD.amplio(n, camas));
      else if (per >= 4) pts += sig(1, CALIDAD.holgado(n, camas));
    } else if (n < 4) pts += sig(-1, CALIDAD.chico);
    // Paredes: de tierra se desgranan; con agua, rezuma.
    let roca = 0,
      tierra = 0,
      agua = false;
    for (let k = 0; k < n; k++) {
      const i = t[k];
      const x = i % W,
        y = Math.floor((i % plane) / W);
      for (let d = 0; d < 4; d++) {
        const xx = x + DX[d],
          yy = y + DY[d];
        if (xx < 0 || yy < 0 || xx >= W || yy >= m.h) continue;
        const nb = i + DX[d] + DY[d] * W;
        const tt = m.tiles[nb];
        if (tt === Tile.Water) agua = true;
        else if (tt === Tile.Soil || tt === Tile.Fungus) tierra++;
        else if (tt === Tile.Rock || tt === Tile.Ore) roca++;
      }
    }
    if (agua) pts += sig(-2, CALIDAD.agua);
    else if (tierra * 2 > tierra + roca) pts += sig(-1, CALIDAD.tierra);
    // Fase 6b-3: el humo de un cuarto sin tiro resta (1 con humo, 2 cargado).
    const humo = n > 0 && this.humoHook ? this.humoHook(t[0]) : 0;
    if (humo > 0) pts += sig(-humo, humo >= 2 ? AIRE_CALIDAD.cargado : AIRE_CALIDAD.humo);
    // Menú 🔨 (construir.ts): paredes y suelo pulidos (la mitad o más de cada uno) suman uno cada uno. Tramo 2: un
    // suelo de losas cuenta como pulido (un punto, no dos), y cada grabado suma uno (hasta GRABADOS_TOPE) con su
    // tema. Se graba solo sobre lo pulido: el grabado se busca solo en las casillas pulidas (casi nunca hay).
    const pul = this.pulidoHook;
    const losa = this.losaHook;
    const gra = this.grabadoHook;
    let pulPared = 0,
      pulSuelo = 0,
      losas = 0,
      paredes = 0,
      grabados = 0,
      tema = "";
    let vistos: number[] | null = null;
    const mira = (i: number) => {
      if (!gra) return;
      const g = gra(i);
      if (g === null) return;
      if (!vistos) vistos = [];
      if (vistos.includes(i)) return;
      vistos.push(i);
      grabados++;
      if (!tema) tema = g;
    };
    if (pul) {
      for (let k = 0; k < n; k++) {
        const i = t[k];
        if (pul(i)) {
          pulSuelo++;
          mira(i);
        } else if (losa && losa(i)) losas++;
        const x = i % W,
          y = Math.floor((i % plane) / W);
        for (let d = 0; d < 4; d++) {
          const xx = x + DX[d],
            yy = y + DY[d];
          if (xx < 0 || yy < 0 || xx >= W || yy >= m.h) continue;
          const nb = i + DX[d] + DY[d] * W;
          const tt = m.tiles[nb];
          if (tt !== Tile.Rock && tt !== Tile.Ore) continue;
          paredes++;
          if (pul(nb)) {
            pulPared++;
            mira(nb);
          }
        }
      }
      if (paredes > 0 && pulPared * 2 >= paredes) pts += sig(1, CALIDAD.paredesPulidas);
      if ((pulSuelo + losas) * 2 >= n) pts += sig(1, losas > pulSuelo ? CALIDAD.sueloLosas : CALIDAD.sueloPulido);
      if (grabados > 0) pts += sig(Math.min(GRABADOS_TOPE, grabados), CALIDAD.grabados(grabados, texto ? tema : ""));
    }
    // Luz.
    const luz = this.luzDe(g);
    if (luz === 2) pts += sig(1, CALIDAD.fuegoAdentro);
    else if (luz === 1) pts += sig(1, CALIDAD.fuegoCerca);
    else if (luz === 3) pts += sig(1, CALIDAD.luzFria);
    else pts += sig(-1, CALIDAD.oscuro);
    // Lo que hay adentro: cada cosa distinta del saber suma (dos como mucho); una tumba resta.
    const vi = vistaOf(sim);
    let tipos = 0,
      tumba = false;
    if (vi)
      for (let k = 0; k < n; k++) {
        const ty = t[k] === vi.tabla ? OBJ_TABLA : (vi.objetoEn(t[k])?.t ?? -1);
        if (ty < 0) continue;
        if (ty === OBJ_PIEDRA) tumba = true;
        else if (ty < OBJ_TINA) tipos |= 1 << ty; // lo de la 6g tramo 3 (muebles, tina, telar) va por mueblesHook
      }
    let nt = 0;
    for (let b = tipos; b; b &= b - 1) nt++;
    if (nt > 0) pts += sig(Math.min(2, nt), CALIDAD.objetos(texto ? this.objetosEn(t) : ""));
    if (tumba) pts += sig(-1, CALIDAD.tumba);
    // Fase 6g, tramo 3: muebles de madera y mantas en las camas (la elaboración los cuenta y los nombra).
    const mu = this.mueblesHook?.(t, camas);
    if (mu) for (const [v, txt] of mu) pts += sig(v, txt);
    // Muros, parte 6: en una casa, su piel de abrigo y sus camas de madera suman uno cada una.
    const cs = g.z === 0 && n > 0 ? this.casaHook?.(t[0]) : null;
    const lc = cs ? this.lugarDeCasa(cs) : undefined;
    if (lc && lc.estado === ObraEstado.Hecha) {
      if (this.casaPiel.has(lc.pos)) pts += sig(1, CASA.calidadPiel);
      let mad = 0;
      for (const c of lc.camas) if (this.casaMadera.has(c)) mad++;
      if (mad > 0 && mad >= lc.camas.length) pts += sig(1, CASA.calidadMadera);
    }
    const tramo = pts >= TRAMO_DESDE[2] ? Tramo.Digno : pts >= TRAMO_DESDE[1] ? Tramo.Cuidado : pts >= TRAMO_DESDE[0] ? Tramo.Sencillo : Tramo.Pelado;
    let sube = "";
    if (texto && tramo !== Tramo.Digno) {
      const puedePulir = !!pul && (!sim.saber || sim.saber.has("piedra_pulida"));
      const que =
        agua ? CALIDAD.subeSeco
        : humo > 0 ? AIRE_CALIDAD.sube
        : luz === 0 ? CALIDAD.subeLuz
        : camas > 0 && per < 8 ? CALIDAD.subeEspacio
        : nt < 2 ? CALIDAD.subeObjetos
        : puedePulir && pulPared * 2 < paredes ? CALIDAD.subePulir
        : gra && pulPared > 0 && grabados < GRABADOS_TOPE ? CALIDAD.subeGrabar
        : "";
      if (que) sube = CALIDAD.sube(que);
    }
    return { tramo, nombre: CALIDAD.tramo[tramo], puntos: pts, causas, sube, efecto: CALIDAD.efecto[tramo] };
  }

  // ---------------------------------------------------------------- fase 6a, tramo 2: talleres deducidos (contrato 6g)

  /** Fase 6g: ¿hay un banco de trabajo en el cuarto de estas casillas? (la 6g lo pone; hasta entonces no hay bancos). */
  bancoHook: ((tiles: Int32Array) => boolean) | null = null;
  /**
   * Fase 6g, tramo 3: lo que suman los muebles de madera y las mantas del cuarto de estas casillas (con sus camas), como
   * pares [puntos, causa]. Sin él (o sin la carpintería ni el telar), nada.
   */
  mueblesHook: ((tiles: Int32Array, camas: number) => [number, string][] | null) | null = null;
  /** Menú 🔨 (construir.ts): ¿la pared o el suelo de la casilla están pulidos? Sin él, nada lo está. */
  pulidoHook: ((i: number) => boolean) | null = null;
  /** Menú 🔨, tramo 2: ¿el suelo de la casilla es de losas? */
  losaHook: ((i: number) => boolean) | null = null;
  /** Menú 🔨, tramo 2: el tema del grabado de la casilla (corto), o null si no tiene. */
  grabadoHook: ((i: number) => string | null) | null = null;
  /** Fase 6b-3 (aire.ts): cuánto resta el humo del cuarto de la casilla (0, 1 o 2). Sin él, no hay humo. */
  humoHook: ((i: number) => number) | null = null;
  /**
   * Salas equipadas, parte 1 (systems/salas.ts, 2026-12-25): la sala cavada sin camas de la casilla (su tipo de la cava,
   * sus celdas con la puerta primero y la función que da), el confort que reemplaza a la calidad en las salas que se
   * equipan, y si la casilla es una columna (no hace bocas). Sin el módulo, null: todo como antes.
   */
  salaHook: ((pos: number) => { t: number; celdas: readonly number[]; fn: number } | null) | null = null;
  confortHook: ((tiles: Int32Array, texto: boolean) => CalidadInfo | null) | null = null;
  /** Salas equipadas, parte 2: el despertar en un dormitorio cavado (true si la sala lo resolvió). */
  despertarHook: ((pid: number, bed: number) => boolean) | null = null;
  /** Salas equipadas, parte 2: ¿hay una lámpara de sala en estas casillas? (cuenta como luz). */
  luzHook: ((tiles: Int32Array) => boolean) | null = null;
  /** Taller y despensa completos (2026-12-25): ¿hay un tajo de sala en estas casillas? (es la pieza del taller). */
  tajoHook: ((tiles: Int32Array) => boolean) | null = null;
  /** Salas equipadas, parte 3 (systems/salas.ts): ¿el jergón de la casilla tiene debajo su cama de madera? (+16 en `nivel`) */
  camaMaderaHook: ((i: number) => boolean) | null = null;
  /** Salas, parte 5: el escalón de esa cama (2 la torneada: +32 en `nivel`, además del +16). */
  camaEscHook: ((i: number) => number) | null = null;
  /** Salas equipadas, parte 2: dónde va un rincón de tallado nuevo en el taller cavado con su lámpara (−1: lo de siempre). */
  rinconSalaHook: (() => number) | null = null;
  /** Salas equipadas, parte 2: la tarjeta de la sala equipada que contiene la casilla (la cama de un dormitorio). */
  salaTarjetaHook: ((pos: number) => ObraInfo["sala"] | null) | null = null;
  columnaHook: ((i: number) => boolean) | null = null;
  /**
   * Fase 7, tramo 2 (src/core/sociedad): rango de una persona en el reparto del alba (mayor, antes). Sin gancho, todos 0.
   * Y deseos de otros módulos para Pendientes (el lugar del rito que piden los creyentes).
   */
  rangoHook: ((p: number) => number) | null = null;
  avisosHook: (() => ObrasPendiente[]) | null = null;
  /**
   * Muros de verdad, parte 6 (construir.ts): la casa de arriba cuyo adentro tiene la casilla (null si ninguna) y todas
   * las casas, en orden de casilla. Sin ellos no hay casas: todo como antes.
   */
  casaHook: ((i: number) => CasaSim | null) | null = null;
  casasHook: (() => readonly CasaSim[]) | null = null;
  /** Muros, parte 6 (salas.ts): la cama de madera que se puede armar hoy con la leña que sobra (escalón y leña), o null. */
  camaCasaHook: (() => { esc: number; lena: number } | null) | null = null;
  /** Muros, parte 6: las casas con su piel de abrigo (clave de su lugar), las camas de madera de las casas (casilla →
   * escalón) y los lugares de casa que esperan su arreglo (piel o camas). Se guardan (`cp`, `cm`, `cj`). */
  casaPiel = new Set<number>();
  casaMadera = new Map<number, number>();
  casaMejora = new Set<number>();

  /** Muros, parte 6: ¿el lugar `o` son las camas de una casa (un jergón con sus camas dentro del 3 × 3 de una casa)? */
  esCasa(o: Obra): boolean {
    return o.tipo === ObraTipo.Jergon && o !== this.tall && o !== this.hog && this.casaHook !== null && this.casaHook(o.pos) !== null;
  }

  /** Muros, parte 6: el lugar (las camas) de la casa `c`, o undefined. */
  lugarDeCasa(c: CasaSim): Obra | undefined {
    for (const t of c.adentro) {
      const o = this.byPos.get(t);
      if (o && o !== this.tall && o !== this.hog && o.camas.includes(t)) return o;
    }
    return undefined;
  }

  /**
   * Muros, parte 6, el frío (stoneage.ts): 0 si la casilla no está adentro de una casa; 1 bajo techo (no pasa el frío de
   * la intemperie); 2 bajo techo y con la piel de abrigo de la casa (abriga como una piel suelta, sin gastarla).
   */
  abrigoEn(i: number): number {
    const c = this.casaHook?.(i);
    if (!c) return 0;
    const o = this.lugarDeCasa(c);
    return o && o.estado === ObraEstado.Hecha && this.casaPiel.has(o.pos) ? 2 : 1;
  }

  /** ¿Hay piedra (o piedra y hueso) para tallar una herramienta? */
  private piedraAMano(): boolean {
    const st = stoneAgeOf(this.sim);
    const stone = this.sim.stock.stone;
    return stone >= TOOL_STONE || (stone >= 1 && (st?.bone ?? 0) >= 1);
  }

  /** ¿Hay comida cruda para cocinar una tanda? */
  private crudoAMano(): boolean {
    const st = stoneAgeOf(this.sim);
    return this.sim.stock.food - (st?.cooked ?? 0) >= COOK_RAW;
  }

  /**
   * El taller de la casilla `pos` (contrato con la 6g): el puesto que hay ahí (el rincón de tallado o una hoguera) o,
   * si es el suelo de un cuarto cerrado, el puesto que hay adentro. Con `tipo`, solo ese oficio (en una hoguera sin
   * rincón de tallado, `TallerTipo.Tallado` da el borde del fuego). null si no hay puesto.
   */
  tallerDe(pos: number, tipo?: TallerTipo): TallerInfo | null {
    const m = this.sim.map;
    if (pos < 0 || pos >= m.size) return null;
    const p = this.puestoEn(pos, tipo);
    if (p >= 0) return this.tallerEn(p, tipo);
    if (!m.walkable(pos)) return null;
    const g = this.geometria(pos);
    if (!g.cerrado) return null;
    for (let k = 0; k < g.tiles.length; k++) {
      const q = this.puestoEn(g.tiles[k], tipo);
      if (q >= 0) return this.tallerEn(q, tipo);
    }
    return null;
  }

  /** `pos` si es un puesto (del oficio `tipo`, si se da), o -1. */
  private puestoEn(pos: number, tipo?: TallerTipo): number {
    const o = this.tall;
    if (o && o.pos === pos && o.estado === ObraEstado.Hecha && (tipo === undefined || tipo === TallerTipo.Tallado)) return pos;
    if (this.sim.map.tiles[pos] !== Tile.Hearth) return -1;
    if (tipo === TallerTipo.Tallado) return this.tallado() ? -1 : pos;
    const sa = stoneAgeOf(this.sim);
    const h = sa ? sa.hearthPos.indexOf(pos) : -1;
    return h >= 0 && sa!.hearthFuel[h] > 0 ? pos : -1;
  }

  /** Salas equipadas, parte 2: la casilla del rincón de tallado hecho (−1 si no hay). */
  rinconPos(): number {
    return this.tallado() ? this.tall!.pos : -1;
  }

  /**
   * Salas equipadas, parte 2: el rincón de tallado hecho se muda a `to` (el taller cavado con su lámpara), si nadie
   * talla en él ahora. El dueño y lo hecho siguen igual. ¿Se mudó?
   */
  mudarRincon(to: number): boolean {
    const o = this.tall;
    const m = this.sim.map;
    if (!o || !this.tallado() || to < 0 || to >= m.size || m.tiles[to] !== Tile.Open || this.st.jobs.jobAt[o.pos] >= 0 || this.st.jobs.jobAt[to] >= 0) return false;
    const x = this.byPos.get(to);
    if (x && x !== o) return false;
    this.unindex(o);
    o.pos = to;
    o.camas = [to];
    this.index(o);
    this.geo.clear();
    this.version++;
    return true;
  }

  /** ¿El rincón de tallado está hecho (y es suelo)? */
  private tallado(): boolean {
    const o = this.tall;
    return !!o && o.estado === ObraEstado.Hecha && this.sim.map.tiles[o.pos] === Tile.Open;
  }

  /**
   * Dónde se trabaja hoy el oficio `tipo` (contrato con la 6g): tallado, en el rincón si está hecho o en el borde de la
   * primera hoguera encendida (o de la primera, si ninguna arde); cocina, en la hoguera encendida de mejor grado. null
   * si no hay dónde (sin hoguera). La 6g suma `lugar` a los puntos de mano de lo que se hace.
   */
  tallerDeOficio(tipo: TallerTipo): TallerInfo | null {
    if (tipo === TallerTipo.Tallado && this.tallado()) return this.tallerEn(this.tall!.pos, tipo);
    const sa = stoneAgeOf(this.sim);
    if (!sa || !sa.hearthPos.length) return null;
    let best: TallerInfo | null = null;
    for (let h = 0; h < sa.hearthPos.length; h++) {
      if (sa.hearthFuel[h] <= 0) continue;
      const t = this.tallerEn(sa.hearthPos[h], tipo);
      if (tipo === TallerTipo.Tallado) return t;
      if (!best || t.grado > best.grado) best = t;
    }
    if (!best && tipo === TallerTipo.Tallado) return this.tallerEn(sa.hearthPos[0], tipo);
    return best;
  }

  /** Todos los puestos de hoy (el rincón de tallado y las hogueras encendidas como cocina), para la lente de oficios. */
  talleres(): TallerInfo[] {
    const out: TallerInfo[] = [];
    const t = this.tallerDeOficio(TallerTipo.Tallado);
    if (t) out.push(t);
    const sa = stoneAgeOf(this.sim);
    if (sa) for (let h = 0; h < sa.hearthPos.length; h++) if (sa.hearthFuel[h] > 0) out.push(this.tallerEn(sa.hearthPos[h], TallerTipo.Cocina));
    return out;
  }

  /** El taller del puesto `p` (el rincón de tallado o una hoguera): grado, lugar y lo que le falta. */
  private tallerEn(p: number, tipo0?: TallerTipo): TallerInfo {
    const sim = this.sim;
    const m = sim.map;
    const esRincon = !!this.tall && this.tall.pos === p && this.tallado();
    const tipo = tipo0 ?? (esRincon ? TallerTipo.Tallado : TallerTipo.Cocina);
    const def = TALLERES[tipo];
    const borde = tipo === TallerTipo.Tallado && !esRincon;
    const g = m.walkable(p) ? this.geometria(p) : null;
    const fn = g && g.cerrado ? this.funcion(p) : CuartoFn.Ninguno;
    const propio = tipo === TallerTipo.Tallado ? fn === CuartoFn.Taller : fn === CuartoFn.Cocina;
    const luz = m.zOf(p) === 0 || tipo === TallerTipo.Cocina || (g !== null && (g.cerrado ? this.luzDe(g) > 0 : this.esCorro(p) || this.luzCerca(p)));
    const material = tipo === TallerTipo.Tallado ? this.piedraAMano() : this.crudoAMano();
    let pieza = false,
      banco = false;
    if (g && g.cerrado) {
      if (tipo === TallerTipo.Tallado) {
        banco = this.bancoHook?.(g.tiles) ?? false;
        pieza = banco || (this.tajoHook?.(g.tiles) ?? false);
      } else {
        const vi = vistaOf(sim);
        if (vi) for (let k = 0; k < g.tiles.length && !pieza; k++) pieza = vi.objetoEn(g.tiles[k])?.t === OBJ_HORNO;
      }
    }
    const falta: TallerCosa[] = [];
    if (borde) falta.push(TallerCosa.Puesto);
    if (!propio) falta.push(TallerCosa.Cuarto);
    if (!pieza) falta.push(TallerCosa.Pieza);
    if (!luz) falta.push(TallerCosa.Luz);
    if (!material) falta.push(TallerCosa.Material);
    const grado = borde ? TallerGrado.Aire : !propio ? TallerGrado.Rincon : pieza && luz && material ? TallerGrado.Completo : TallerGrado.Taller;
    const lugar = LUGAR_PUNTOS[grado];
    const dueno = esRincon ? this.tall!.dueno : -1;
    let nombre = def.grados[grado];
    if (dueno >= 0 && grado !== TallerGrado.Aire) nombre += ` ${TALLER.de(firstName(sim, dueno))}`;
    const texto = borde ? TALLER.borde : fn === CuartoFn.Revuelto || fn === CuartoFn.Comun || fn === CuartoFn.Familia ? TALLER.revuelto : "";
    const faltaTxt = falta.length ? TALLER.falta(joinY(falta.map((c) => def.cosas[c]))) : TALLER.completo;
    return { tipo, pos: p, grado, lugar, falta, luz, material, pieza, banco, dueno, cuarto: fn, nombre, texto, faltaTxt, lugarTxt: TALLER.lugar(lugar) };
  }

  /** ¿Le llega a la casilla la luz de una hoguera encendida (HEARTH_RADIUS, mismo nivel)? */
  private luzCerca(i: number): boolean {
    const sa = stoneAgeOf(this.sim);
    if (!sa) return false;
    const m = this.sim.map;
    for (let h = 0; h < sa.hearthPos.length; h++)
      if (sa.hearthFuel[h] > 0 && m.zOf(sa.hearthPos[h]) === m.zOf(i) && dist(m, sa.hearthPos[h], i) <= HEARTH_RADIUS) return true;
    return false;
  }

  /** "Durna y Ovo", "Ruda y su hijo", "Durna, Ovo y sus hijos": el hogar que duerme en la obra. */
  private hogarDe(o: Obra): string {
    const sim = this.sim;
    const ag = sim.agents;
    const pids: number[] = [];
    for (let a = 0; a < this.cama.length && a < ag.count; a++)
      if (this.cama[a] === o.pos && ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead && this.slot[a] === ag.nameId[a]) pids.push(ag.nameId[a]);
    const head = o.dueno;
    const q = (sim.people as PeopleExtra | null)?.livingPartner?.(head) ?? -1;
    const adults = [head];
    if (q >= 0 && pids.includes(q)) adults.push(q);
    const kids = pids.filter((p) => !adults.includes(p)).length;
    const names = adults.map((p) => firstName(sim, p));
    if (!kids) return joinY(names);
    return `${names.join(", ")} y ${kids === 1 ? "su hijo" : "sus hijos"}`;
  }

  /** La vida de quien murió cuenta dónde dormía ("Dormía en el nicho que cavó su padre"): un hecho menor en la crónica. */
  private dormia(o: Obra, p: number): void {
    const sim = this.sim;
    const que = o.tipo === ObraTipo.Jergon ? "jergón" : sizeOf(o) > 1 ? "nicho" : "rincón";
    const b = o.autor >= 0 && o.autor !== p ? o.autor : -1;
    sim.cronica?.record({
      t: sim.tick,
      k: HechoTipo.Otro,
      i: 1,
      a: p,
      ...(b >= 0 ? { b } : {}),
      x: DORMIA.bio(sim.names[p] ?? firstName(sim, p), que, b >= 0 ? (sim.names[b] ?? firstName(sim, b)) : null, o.tipo === ObraTipo.Nicho),
    });
  }

  /** Fatiga extra que recupera por pasada el que duerme en su lugar. */
  descanso(a: number): number {
    const bed = this.puestoDe(a);
    return bed >= 0 && bed === this.sim.agents.pos[a] ? DESCANSO_EXTRA : 0;
  }

  // ---------------------------------------------------------------- la vuelta por tajadas

  /** Lo que corre el sistema en `tick`: la tajada de la vuelta que toca. */
  tajada(tick: number): void {
    // REV6A-07: los fundadores no esperan a la primera vuelta del día. En el tick de la llegada, con la colonia recién
    // hecha (chica, sin obras ni hitos), la vuelta entera corre de una vez: el fantasma de "lo de la llegada" sale en la
    // primera mañana y el jergón está tendido antes del primer sueño. Es un solo tick: guardar a mitad no lo parte.
    if (tick >= LLEGADA_TICK && tick < LLEGADA_TICK + OB_PERIOD && !this.obras.length && !this.hitos && this.sim.agents.count <= LLEGADA_MAX_N0) {
      for (let k = 0; k < OB_SLICES; k++) this.tajadaK(k, tick);
      return;
    }
    this.tajadaK(obSliceAt(tick), tick);
  }

  private tajadaK(k: number, tick: number): void {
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
      // Como mucho una carta de propuesta por día: la del rincón de tallado va primero.
      if (!this.proponer()) this.proponerHoguera();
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
      if (this.pos[d] !== st || this.mejor(o, obras[this.po[d]])) {
        this.pos[d] = st;
        this.po[d] = k;
      }
    }
    return (p: number) => (p >= 0 && p < this.pos.length && this.pos[p] === st ? obras[this.po[p]] : undefined);
  }

  /** ¿`o` es mejor lugar que `p` para el mismo hogar? Hecho antes que por hacer; un nicho antes que el corro. */
  private mejor(o: Obra, p: Obra): boolean {
    // Muros, parte 6: las camas de una casa, hechas, antes que cualquier otro lugar (una familia en cada casa).
    const r = (x: Obra) => (x.estado === ObraEstado.Hecha ? 2 : 0) + (x.tipo === ObraTipo.Nicho ? 1 : 0) + (x.estado === ObraEstado.Hecha && this.esCasa(x) ? 2 : 0);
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
      if (o.rollo.length) {
        // Los jergones enrollados de un lugar compartido se vuelven a tender pasados los días.
        const keep: number[] = [];
        for (let j = 0; j + 2 < o.rollo.length; j += 3) if (o.rollo[j + 1] > sim.tick) keep.push(o.rollo[j], o.rollo[j + 1], o.rollo[j + 2]);
        if (keep.length !== o.rollo.length) {
          o.rollo = keep;
          this.version++;
        }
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
        this.dormia(o, o.dueno);
        const k = o.ocup.indexOf(o.dueno);
        if (k >= 0) o.ocup[k] = -1;
        this.version++;
      }
      o.dueno = -1;
    }
    // "Aquí dormía" en un lugar que sigue habitado (la pareja, el niño de un nicho): se enrolla solo su jergón.
    for (const o of this.obras) {
      if (o.estado !== ObraEstado.Hecha || o.camas.length < 2 || o.vacia > sim.tick) continue;
      for (let k = 0; k < o.ocup.length && k < o.camas.length; k++) {
        const p = o.ocup[k];
        if (p < 0 || alive.has(p)) continue;
        o.ocup[k] = -1; // ya no duerme aquí: murió, se fue o pasó a la cuadrilla
        if (!this.murio(p) || o.dueno < 0 || this.enrollada(o, k)) continue;
        o.rollo.push(k, sim.tick + VACIO_TICKS, p);
        msgs.push(DORMIA.enrollan(firstName(sim, p), firstName(sim, o.dueno)));
        this.dormia(o, p);
        this.version++;
      }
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
      if (o.estado !== ObraEstado.Hecha && o.motivo === Motivo.Casa && this.esCasa(o)) continue; // la casa que tienden para ellos
      o.dueno = -1;
    }
    // 3. Hogares sin lugar: los mayores primero (el libre más cerca del fuego), luego por id.
    // Muros, parte 6: las camas de una casa libre no se reparten aquí: van a una familia (paso 4).
    const free = this.obras.filter((o) => o.dueno < 0 && !(o.vacia > sim.tick) && !this.esCasa(o));
    if (free.length) {
      const order: number[] = [];
      for (const h of heads) if (!owned(h)) order.push(h);
      if (order.length) {
        const eld = (h: number) => (this.flag(h, MAYOR) ? 1 : 0);
        const rk = this.rangoHook; // fase 7, tramo 2: el rango pesa antes que los años
        order.sort((x, y) => (rk ? rk(y) - rk(x) : 0) || eld(y) - eld(x) || x - y);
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
    this.casas(v);
    this.version++;
  }

  /**
   * Muros de verdad, parte 6 (decisión 3 de David: una familia duerme en cada casa). Al alba, cada casa entera sin
   * camas recibe las de una familia (pareja, o alguien con sus hijos) que no vive en casa: primero la que duerme peor
   * (sin lugar, en el corro o al raso, antes que en un nicho o una sala), después la más grande, el rango, los mayores y
   * el id. Las camas nacen como fantasma (un día antes, con su causa) y la familia se muda cuando están hechas: su lugar
   * de antes queda libre (la mudanza se dice en la barra). Las camas de una casa que quedaron libres van igual a la
   * familia que sigue. Y la casa hecha pide su arreglo: la piel de abrigo si sobran pieles, las camas de madera si saben
   * hacerlas y sobra leña. Sin azar, en orden de casilla; nada recorre el mapa.
   */
  private casas(v: Vuelta, demo = false): void {
    const lista = this.casasHook?.();
    if (!lista || !lista.length || this.paradoHook?.()) return;
    const sim = this.sim;
    const m = sim.map;
    const owned = this.principales();
    const enCasa = (h: number) => {
      for (const o of this.obras) if (o.dueno === h && this.esCasa(o)) return true;
      return false;
    };
    // Las familias sin casa, con lo mal que duermen (0 sin lugar, 1 corro o al raso, 2 un cuarto) y su tamaño.
    const fams: { h: number; hi: number; peor: number; size: number; kids: number; adults: number }[] = [];
    let pedidas = -1;
    const familias = () => {
      if (pedidas >= 0) return;
      pedidas = 0;
      for (let i = 0; i < v.nh; i++) {
        const h = v.hh[i];
        const nm = this.vivos(v, i);
        let adults = 0,
          kids = 0;
        for (let j = 0; j < nm; j++) if (v.stg[this.tmp[j]] === 0) kids++;
        else adults++;
        if (!adults || (adults < 2 && !kids && !demo) || enCasa(h)) continue;
        const o = owned(h);
        const fn = o && o.estado === ObraEstado.Hecha ? this.funcion(o.camas[0] ?? o.pos) : CuartoFn.Ninguno;
        const peor = !o || o.estado !== ObraEstado.Hecha ? 0 : fn === CuartoFn.Corro || fn === CuartoFn.Comun || fn === CuartoFn.Revuelto || fn === CuartoFn.Ninguno ? 1 : 2;
        // (En la demo, siempre tres camas: que se vea la casa de una familia aunque la partida recién empiece.)
        fams.push({ h, hi: i, peor, size: demo ? 3 : Math.min(3, Math.min(2, adults) + (kids > 0 ? 1 : 0)), kids, adults });
      }
      const rk = this.rangoHook;
      const eld = (h: number) => (this.flag(h, MAYOR) ? 1 : 0);
      fams.sort((x, y) => x.peor - y.peor || y.size - x.size || (rk ? rk(y.h) - rk(x.h) : 0) || eld(y.h) - eld(x.h) || x.h - y.h);
    };
    let dicho = "";
    let dichoPos = -1;
    for (const c of lista) {
      if (!this.casaHook?.(c.adentro[4])) continue; // ya no está entera
      const o = this.lugarDeCasa(c);
      if (o && o.dueno >= 0) continue;
      if (o && o.vacia > sim.tick) continue; // "Aquí dormía": la casa queda unos días vacía
      familias();
      const f = fams.shift();
      if (!f) break;
      if (o) {
        // Las camas de una casa libre: a la familia que sigue (la mudanza se dice al alba siguiente, en `camas`).
        o.dueno = f.h;
        o.motivo = Motivo.Casa;
        continue;
      }
      // Las camas nuevas: dos al fondo (lejos de la puerta) y la chica en el medio, pegada a la de la madre.
      const camas = this.camasDeCasa(c, f.size);
      let ok = camas.length > 0;
      for (const t of camas) if (!this.libre(t) || m.tiles[t] !== Tile.Open || this.byPos.has(t) || this.vedaDestino(ObraTipo.Jergon, t)) ok = false;
      if (!ok) {
        fams.unshift(f);
        continue;
      }
      const obra: Obra = {
        pos: camas[0], tipo: ObraTipo.Jergon, estado: ObraEstado.Fantasma, dueno: f.h, autor: -1, dia: sim.tick, inicio: sim.tick + FANTASMA_TICKS,
        r1: -1, r2: -1, quien: f.h, noches: 0, motivo: Motivo.Casa, tallos: 0, celdas: [], camas, vacia: 0, difunto: -1, pide: false, rollo: [], ocup: [],
      };
      obra.pide = this.autonomia === Autonomia.Preguntan || this.asiNo.has(obra.tipo);
      this.obras.push(obra);
      this.index(obra);
      if (!dicho) {
        const nm = this.vivos(v, f.hi);
        const pids: number[] = [];
        for (let j = 0; j < nm; j++) pids.push(sim.agents.nameId[this.tmp[j]]);
        dicho = this.paraQuien(f.h, pids);
        dichoPos = obra.pos;
      }
    }
    if (dicho) this.anunciar(CASA.manana(dicho), dichoPos);
    // El arreglo de las casas hechas: la piel de abrigo y las camas de madera (un trabajo por casa, en `validar`).
    const sa = stoneAgeOf(sim);
    for (const c of lista) {
      const o = this.lugarDeCasa(c);
      if (!o || o.estado !== ObraEstado.Hecha || o.dueno < 0 || this.casaMejora.has(o.pos)) continue;
      if ((!this.casaPiel.has(o.pos) && this.pielSobra(sa)) || (this.faltaMadera(o) && this.camaCasaHook?.())) this.casaMejora.add(o.pos);
    }
  }

  /** Muros, parte 6: las casillas de las camas de una casa para `size` (1 a 3): al fondo, lejos de la puerta. */
  private camasDeCasa(c: CasaSim, size: number): number[] {
    // `adentro` va por filas (3 × 3). El fondo es la fila (o columna) opuesta a la puerta.
    const a = c.adentro;
    const fondo = c.lado === 0 ? [a[6], a[8], a[7]] : c.lado === 1 ? [a[0], a[2], a[1]] : c.lado === 2 ? [a[2], a[8], a[5]] : [a[0], a[6], a[3]];
    return fondo.slice(0, Math.max(1, Math.min(3, size)));
  }

  /** Muros, parte 6: ¿sobra una piel para la casa? (pasada la reserva: una por mayor y tres más, como la elaboración). */
  private pielSobra(sa: ReturnType<typeof stoneAgeOf>): boolean {
    if (!sa) return false;
    let mayores = 0;
    const ag = this.sim.agents;
    for (let a = 0; a < ag.count; a++) if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead && this.stage(ag.nameId[a]) === 2) mayores++;
    return sa.hide > mayores + CASA_PIELES_RESERVA;
  }

  /** Muros, parte 6: ¿a alguna cama de la casa le falta su cama de madera (o una mejor que la que se sabe hacer)? */
  private faltaMadera(o: Obra): boolean {
    const h = this.camaCasaHook?.();
    if (!h) return false;
    for (const t of o.camas) if ((this.casaMadera.get(t) ?? 0) < h.esc) return true;
    return false;
  }

  /** Muros, parte 6: el arreglo de la casa, hecho por `a`: la piel y las camas de madera que alcancen ahora. */
  private mejorarCasa(o: Obra, a: number): void {
    const sim = this.sim;
    this.casaMejora.delete(o.pos);
    const sa = stoneAgeOf(sim);
    const quien = o.dueno >= 0 ? this.paraQuien(o.dueno, [o.dueno]) : "la colonia";
    const dichos: string[] = [];
    if (!this.casaPiel.has(o.pos) && sa && this.pielSobra(sa)) {
      sa.hide--;
      this.casaPiel.add(o.pos);
      dichos.push(CASA.piel(quien));
    }
    if (sa) {
      let hechas = 0;
      for (const t of o.camas) {
        const h = this.camaCasaHook?.();
        if (!h || (this.casaMadera.get(t) ?? 0) >= h.esc) continue;
        sa.fuel -= h.lena;
        this.casaMadera.set(t, h.esc);
        hechas++;
      }
      if (hechas) dichos.push(CASA.madera(quien));
    }
    if (!dichos.length) return;
    this.version++;
    sim.say(dichos[0]);
    if (a >= 0) sim.people?.addThought(sim.agents.nameId[a], "termino_trabajo");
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
    let casaPos = 0,
      casaN = 0;
    for (let i = 0; i < v.nh; i++) {
      const head = v.hh[i];
      const nm = this.vivos(v, i);
      const ms = this.tmp;
      const o = owned(head);
      const nw = o ? o.pos : -1;
      let dicho = false;
      // Muros, parte 6: la familia que se muda a sus camas hechas de una casa lo dice una vez, con su causa.
      const casa = !!o && o.estado === ObraEstado.Hecha && this.esCasa(o);
      for (let j = 0; j < nm; j++) {
        const a = ms[j];
        const prev = this.cama[a];
        this.cama[a] = nw;
        if (casa && prev !== nw && !dicho) {
          const pids: number[] = [];
          for (let x = 0; x < nm; x++) pids.push(ag.nameId[ms[x]]);
          msgs.splice(casaN++, 0, CASA.seMudan(this.paraQuien(head, pids), nm === 1));
          if (!casaPos) casaPos = o!.pos + 1;
          dicho = true;
          continue;
        }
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
    if (casaPos) this.anunciar(msgs[0] + (msgs.length > 1 ? TEXTOS.yMas(msgs.length - 1) : ""), casaPos - 1);
    else if (msgs.length) sim.say(msgs[0] + (msgs.length > 1 ? TEXTOS.yMas(msgs.length - 1) : ""));
    this.version++;
    this.contarFrio(v);
  }

  /**
   * La necesidad de la carta de la hoguera: cuántos adultos duermen en cada nivel (en su lugar o, sin él, donde están)
   * y, en los niveles sin hoguera encendida, cuántos días seguidos van así (una cuenta por día, al alba). Caos en tres
   * (David, 2026-12-25, "Vamos con las 3"): también sin ninguna hoguera en la colonia, así la primera la pide la colonia
   * por la misma carta (antes solo "otra hoguera"; la primera era siempre del jugador). Con hogueras armadas pero todas
   * apagadas no se pide otra: lo que falta es leña ("El fuego se apagó").
   */
  private contarFrio(v: Vuelta): void {
    const sim = this.sim;
    const day = Math.floor(sim.tick / TICKS_PER_DAY);
    if (this.hogDia === day) return;
    this.hogDia = day;
    const sa = stoneAgeOf(sim);
    const m = sim.map;
    const ag = sim.agents;
    const lit = new Set<number>();
    if (sa) for (let h = 0; h < sa.hearthPos.length; h++) if (sa.hearthFuel[h] > 0) lit.add(m.zOf(sa.hearthPos[h]));
    const porZ = new Map<number, number>();
    if (lit.size || !sa || sa.hearthPos.length === 0)
      for (let i = 0; i < v.nh; i++) {
        const nm = this.vivos(v, i);
        for (let j = 0; j < nm; j++) {
          const a = this.tmp[j];
          if (v.stg[a] === 0) continue;
          const c = this.camaDe(a);
          const z = m.zOf(c >= 0 ? c : ag.pos[a]);
          porZ.set(z, (porZ.get(z) ?? 0) + 1);
        }
      }
    const next = new Map<number, number>();
    for (const [z, n] of [...porZ].sort((x, y) => x[0] - y[0]))
      if (n >= PROPUESTA_HOGUERA.minimo && !lit.has(z)) next.set(z, Math.min(255, (this.hogNoches.get(z) ?? 0) + 1));
    this.hogNoches = next;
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
        // Los fundadores llegaron sin lugar (REV6A-07): la primera tarde la colonia les tiende el corro, sin esperar a
        // que duerman dos noches en la piedra. La necesidad se mide igual: no tienen lugar y cae la noche.
        else if (this.sim.tick < LLEGADA.dias * TICKS_PER_DAY) v.want.push({ head, quien: head, noches: nm, elder, size, motivo: Motivo.Llegada, hi: i });
      } else if (adults >= 2 && l.every((o) => o.tipo === ObraTipo.Jergon && o.estado === ObraEstado.Hecha)) {
        // La pareja que duerme en el corro pide un nicho propio.
        let noches = 0;
        for (let j = 0; j < nm; j++) if (v.stg[ms[j]] !== 0 && this.corro[ms[j]] > noches) noches = this.corro[ms[j]];
        if (noches >= NOCHES_CORRO) v.want.push({ head, quien: head, noches, elder, size, motivo: Motivo.Pareja, hi: i });
      }
    }
    if (parte === 0) return;
    // Primero quien no tiene lugar (el suelo y los recién llegados; los mayores, luego por id); después las parejas del corro.
    const ord = (m: Motivo) => (m === Motivo.Pareja ? 1 : 0);
    v.want.sort((x, y) => ord(x.motivo) - ord(y.motivo) || Number(y.elder) - Number(x.elder) || x.head - y.head);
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
    if (this.zonasHook !== null && this.zonasHook.veda(i)) return true; // Z1: Aquí no, No pasar y Huerto del jugador
    const v = this.vetadas.get(i);
    return v !== undefined && v > this.sim.tick;
  }

  /** ¿Se puede poner una obra sola en la casilla (no pisa nada del jugador ni otra obra ni un trabajo)? */
  private libre(i: number): boolean {
    return !this.delJugador(i) && !this.byPos.has(i) && this.st.jobs.jobAt[i] < 0 && i !== this.tablaMuescas && !vistaOf(this.sim)?.ocupa(i) && !this.vedaDestino(ObraTipo.Jergon, i) && !this.curaHook?.(i);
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
    if (this.vedaDestino(ObraTipo.Nicho, g)) return SinSitio.Prohibido; // Z1: la galería es un cuarto con otro destino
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
    // El hueco no agranda una sala de la colonia por encima de las 24 casillas juntas (cava.ts, CONEXA_MAX).
    if (this.cavaHook?.juntaDeMas?.(g, out)) return SinSitio.Lleno;
    return out;
  }

  /** Los jergones de un hueco: [cabeza, pareja, niño] (en el rincón, el del fondo; el del niño, pegado al de la madre). */
  private static camasDe(celdas: number[], size: number): number[] {
    if (size === 1) return [celdas[celdas.length - 1]];
    if (size === 2) return [celdas[3], celdas[4]];
    return [celdas[5], celdas[6], celdas[4]];
  }

  /** Puntaje y las dos reglas que más pesaron. */
  private puntuar(i: number, dAnc: number, lit: number[], fuego: boolean, nicho: boolean, g = i): { score: number; r1: number; r2: number } {
    const m = this.sim.map;
    const W = m.w,
      H = m.h,
      plane = W * H;
    const x = i % W,
      y = Math.floor((i % plane) / W);
    const base = i - (i % plane);
    const w = [0, 0, 0, 0, 0, 0, 0, 0];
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
    // El sitio ideal (sitio.ts): el humo del cuarto resta; el plano de la colonia suma (y es su "por qué" si pesa).
    const sit = sitioCama(this.sim, nicho ? "nicho" : "jergon", i, g);
    if (sit.plano > 0) w[Regla.Plano] = sit.plano;
    let score = sit.puntos - Math.max(0, sit.plano);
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
          else if (this.libre(i) && !(z === 0 && this.casaHook !== null && this.casaHook(i))) {
            // (Muros, parte 6: el adentro de una casa es para las camas de su familia, no para el corro.)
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
          const p = this.puntuar(a1, Math.max(Math.abs(xa - ax), Math.abs(ya - ay)), lit, v.fuego, true, i);
          this.meter(v, { pos: a1, tipo: ObraTipo.Nicho, score: p.score, r1: p.r1, r2: p.r2, g: i, d: dd, pp, max, u: false }, i);
        }
      }
  }

  /** Crea los fantasmas del día: a cada hogar que pidió, la mejor candidata que le cabe (con tope). */
  private crear(v: Vuelta, parte: number): void {
    if (this.paradoHook?.()) return; // tramo 4: Dormir parada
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
        if (w.motivo !== Motivo.Pareja) this.falta(v, w);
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
        if (!soloNicho) this.falta(v, w);
        continue;
      }
      // "Preguntan todo" (cimiento 13e) o "Así no" para ese tipo: el fantasma queda esperando el sí del jugador.
      obra.pide = this.autonomia === Autonomia.Preguntan || this.asiNo.has(obra.tipo);
      // Los que llegaron sin lugar no esperan un día: se tiende esta tarde (REV6A-07).
      if (w.motivo === Motivo.Llegada) obra.inicio = sim.tick + Math.floor(FANTASMA_TICKS / 4);
      this.obras.push(obra);
      this.index(obra);
      this.version++;
      if (w.motivo !== Motivo.Pareja) for (const a of ms) this.cama[a] = obra.pos; // el hogar ya tiene su lugar (fantasma) desde hoy
      const para = this.paraQuien(w.head, ms.map((a) => ag.nameId[a]));
      if (v.made === 0) {
        v.m0para = para;
        v.m0tipo = obra.tipo;
        v.m0motivo = w.motivo;
      }
      if (!(this.hitos & HITO_OBRA) && !obra.pide) {
        // La primera obra sola: la barra lo dice en la misma tajada que nace el fantasma (REV6A-12), y la crónica
        // contará esa misma cuando la terminen. El momento (V6A-10): tira con Ver y brillo (uno por día, vista.ts).
        this.hitos |= HITO_OBRA;
        this.primera = obra.pos;
        this.dichoDia = day;
        const un = obra.tipo === ObraTipo.Jergon ? "un jergón" : sizeOf(obra) > 1 ? "un nicho" : "un rincón";
        const q = w.quien >= 0 ? w.quien : w.head;
        this.anunciar(TEXTOS.primeraObra(para), obra.pos);
        vistaOf(sim)?.momentoOtro("obra_sola", MOMENTO.obra.nombre, MOMENTO.obra.tira(un, firstName(sim, q)), q, obra.pos);
      }
      v.made++;
    }
    if (parte === 0) return;
    // Sin sitio para alguien (y la búsqueda se quedó corta de verdad, no por el tope de candidatas): Pendientes lo dice
    // con la causa que más pesó (cimiento 16). Lo que puso el jugador pesa doble: es lo que él puede cambiar.
    const sinHoy = v.faltan > 0 && v.total < K_CANDIDATAS;
    this.deseoSala(sinHoy, day);
    if (sinHoy) {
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
        sim.say(this.textoSinSitio());
      }
      return;
    }
    const first = this.obras[this.obras.length - v.made]?.pos ?? -1;
    if (this.autonomia === Autonomia.Preguntan || (this.asiNo.size && this.obras[this.obras.length - 1]?.pide)) {
      // Nada se empieza sin el sí: la barra lo dice una vez por día y Pendientes lleva a la primera.
      if (this.dichoDia !== day) {
        this.dichoDia = day;
        this.anunciar(PIDEN.barra(v.m0para), first);
      }
    } else if (this.dichoDia !== day) {
      // Una línea en el registro por día: qué van a hacer y para quién (tocarla lleva al fantasma: REV6A-10).
      this.dichoDia = day;
      this.anunciar(
        v.m0motivo === Motivo.Llegada
          ? LLEGADA.barra
          : v.made > 1
            ? `Mañana hacen ${v.made} lugares para dormir: ${v.made} hogares los necesitan.`
            : v.m0motivo === Motivo.Pareja
              ? TEXTOS.mananaNicho(v.m0para)
              : v.m0tipo === ObraTipo.Nicho
                ? `Mañana cavan un rincón para ${v.m0para}.`
                : `Mañana tienden un jergón${v.fuego ? " junto al fuego" : ""} para ${v.m0para}.`,
        first,
      );
    }
  }

  /** Un hogar que pedía lugar se quedó sin él hoy (para Pendientes y el deseo de una sala nueva). */
  private falta(v: Vuelta, w: Want): void {
    v.faltan++;
    const q = w.quien >= 0 ? w.quien : w.head;
    if (v.faltan <= 8 && !this.salaHoy.includes(q)) this.salaHoy.push(q);
  }

  /** Lo que la barra dice de las obras, con la casilla a la que lleva tocarla (REV6A-10). */
  private anunciar(texto: string, pos: number): void {
    this.sim.say(texto);
    this.anuncio = texto;
    this.anuncioPos = pos;
  }

  /** "No hay dónde…", según se buscara en la superficie o bajo tierra (REV6A-12). */
  private textoSinSitio(): string {
    return sinSitio(this.sinCausa, this.sinPos >= 0 && this.sim.map.zOf(this.sinPos) > 0);
  }

  /**
   * Deseo de una sala nueva (regla 8 de "Construcción", cimiento 13: lo trascendental lo decide el jugador). Tras
   * DESEO.diasSala días seguidos sin sitio, los que no tienen lugar lo piden en Pendientes; si en DESEO.pesa días nadie
   * cava, les pesa en el ánimo (y vuelve a pesar cada tanto). Se cumple solo cuando vuelve a haber sitio.
   */
  private deseoSala(sinHoy: boolean, day: number): void {
    const sim = this.sim;
    const quien = this.salaHoy;
    this.salaHoy = [];
    if (!sinHoy) {
      this.salaDias = 0;
      if (this.salaDesde >= 0) {
        this.salaDesde = -1;
        this.salaPeso = -1;
        this.salaQuien = [];
        sim.say(DESEO.cumplido);
      }
      return;
    }
    if (this.salaDia === day) return;
    this.salaDia = day;
    this.salaDias = Math.min(255, this.salaDias + 1);
    if (quien.length) this.salaQuien = quien.sort((x, y) => x - y);
    if (this.salaDesde < 0) {
      if (this.salaDias >= DESEO.diasSala) this.salaDesde = sim.tick;
      return;
    }
    const pesa = DESEO.pesa * TICKS_PER_DAY;
    if (sim.tick - this.salaDesde >= pesa && (this.salaPeso < 0 || sim.tick - this.salaPeso >= pesa)) {
      this.salaPeso = sim.tick;
      for (const p of this.salaQuien) if (this.n0Of(p) >= 0) sim.people?.addThought(p, "pidio_sala_nadie");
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
      rollo: [],
      ocup: [],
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

  /**
   * Muros, parte 6, solo para la demo (`?demo=casas&familias=1`): cada casa recibe sus camas hechas (si faltan familias,
   * un hogar cualquiera), todas con su piel de abrigo y una sí y otra no con camas de madera, y los hogares se mudan.
   * Devuelve las casas habitadas. No es parte del juego.
   */
  amueblarCasasDemo(): number {
    const v = new Vuelta();
    this.ensure();
    v.start(this.sim.agents.count);
    this.censo(v, 0, v.n);
    this.armarHogares(v);
    this.repartir(v);
    this.casas(v, true);
    let n = 0;
    for (const c of this.casasHook?.() ?? []) {
      const o = this.lugarDeCasa(c);
      if (!o || o.dueno < 0) continue;
      o.estado = ObraEstado.Hecha;
      o.pide = false;
      this.casaPiel.add(o.pos);
      if (n % 2 === 0) for (const t of o.camas) this.casaMadera.set(t, n % 4 === 0 ? 1 : 2);
      n++;
    }
    this.repartir(v);
    this.camas(v);
    return n;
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
    if (this.zonasHook !== null) {
      const p = this.pisadaZonas(o);
      if (p >= 0) return p;
    }
    for (let k = 0; k < o.celdas.length; k++) {
      const t = o.celdas[k];
      if (pisa(m.marks[t]) || this.prohibidas.has(t)) return t;
    }
    for (let k = 0; k < o.camas.length; k++) {
      const t = o.camas[k];
      if (pisa(m.marks[t]) || this.prohibidas.has(t)) return t;
    }
    if (!o.celdas.length && !o.camas.length && (pisa(m.marks[o.pos]) || this.prohibidas.has(o.pos))) return o.pos;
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
    if (o === this.hog) {
      this.hog = null;
      this.cerrarCartaHoguera();
      this.reindex();
      return;
    }
    const k = this.obras.indexOf(o);
    if (k >= 0) this.obras.splice(k, 1);
    // Muros, parte 6: la piel de la casa vuelve al almacén; las camas de madera quedan como leña perdida.
    if (this.casaPiel.delete(o.pos)) {
      const sa = stoneAgeOf(this.sim);
      if (sa) sa.hide++;
    }
    this.casaMejora.delete(o.pos);
    for (const c of o.camas) this.casaMadera.delete(c);
    if (o.tallos) {
      const sa = stoneAgeOf(this.sim);
      if (sa) sa.fuel += o.tallos;
    }
    const ag = this.sim.agents;
    for (let a = 0; a < this.cama.length && a < ag.count; a++) if (this.cama[a] === o.pos) this.cama[a] = -1;
    this.reindex();
  }

  /** ¿Ya cavaron alguna casilla del hueco? (entonces no se mueve: lo cavado no se tapa). */
  private empezado(o: Obra): boolean {
    const m = this.sim.map;
    for (const c of o.celdas) if (!TILE_INFO[m.tiles[c]].solid) return true;
    return false;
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
        if (p >= 0 && pisa(sim.map.marks[p])) gone++;
        this.quitarObra(tall);
      } else if (tall.estado !== ObraEstado.Hecha && !tall.pide && sim.tick >= tall.inicio && jobs.jobAt[tall.pos] < 0) {
        jobs.create(tall.pos, JOB_TALLADO);
        if (tall.estado !== ObraEstado.EnObra) {
          tall.estado = ObraEstado.EnObra;
          this.version++;
        }
      }
    }
    const hog = this.hog;
    if (hog) {
      // La hoguera aceptada se arma en cuanto hay piedra; la que alguien pisó (una marca, "No aquí") se va.
      if (this.pisada(hog) >= 0 || sim.map.tiles[hog.pos] !== Tile.Open) this.quitarObra(hog);
      else if (!hog.pide && sim.tick >= hog.inicio) this.armarHoguera();
    }
    const parado = this.paradoHook?.() ?? false;
    if (parado) this.soltarCamas();
    for (let k = this.obras.length - 1; k >= 0; k--) {
      const o = this.obras[k];
      if (!this.valida(o)) {
        const p = this.pisada(o);
        if (p >= 0 && pisa(sim.map.marks[p])) gone++;
        this.quitarObra(o);
        continue;
      }
      if (o.estado === ObraEstado.Hecha && !parado && this.casaMejora.size && this.casaMejora.has(o.pos) && jobs.jobAt[o.pos] < 0) {
        // Muros, parte 6: el arreglo de la casa (la piel, las camas de madera), un trabajo sobre su primera cama.
        jobs.create(o.pos, JOB_JERGON);
        continue;
      }
      if (o.estado === ObraEstado.Hecha || o.pide) continue;
      if (o.estado === ObraEstado.Fantasma && sim.tick < o.inicio) continue;
      if (parado) continue; // tramo 4: Dormir parada (sus trabajos ya se cancelaron al pararla)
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
    if (o.estado === ObraEstado.Hecha) {
      if (this.casaMejora.has(o.pos)) this.mejorarCasa(o, a);
      return;
    }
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
        const otra = (this.hitos & HITO_TALLADO) !== 0;
        this.hitos |= HITO_TALLADO;
        const nm = sim.names[o.dueno] ?? "alguien";
        sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, a: o.dueno, ...(o.autor >= 0 && o.autor !== o.dueno ? { b: o.autor } : {}), s: "obra:tallado", x: otra ? PROPUESTA_TALLADO.cronicaOtra(nm) : PROPUESTA_TALLADO.cronica(nm) });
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
    // Primera obra sola terminada: hecho en la crónica, con quién la hizo y para quién. Es la misma que anunció la barra
    // (REV6A-12); si esa se quitó, la primera que terminen.
    if (!(this.hitos & HITO_HECHA) && (this.primera < 0 || o.pos === this.primera || !this.byPos.has(this.primera))) {
      this.hitos |= HITO_HECHA;
      const b = o.quien >= 0 ? o.quien : o.dueno;
      const an = sim.names[o.autor] ?? "alguien";
      sim.cronica?.record({
        t: sim.tick,
        k: HechoTipo.Otro,
        i: 2,
        a: o.autor,
        ...(b >= 0 && b !== o.autor ? { b } : {}),
        x: o.motivo === Motivo.Llegada ? TEXTOS.cronicaLlegada(an) : TEXTOS.cronicaObra(an, b >= 0 ? (sim.names[b] ?? "alguien") : an),
      });
    }
    sim.people?.addThought(o.autor, "termino_trabajo");
  }

  // ---------------------------------------------------------------- órdenes del jugador

  /** Quitar: deshace la obra y no la vuelve a poner en esas casillas en un año. */
  quitar(pos: number): void {
    const o = this.byPos.get(pos);
    if (!o) return void this.cavaHook?.quitar(pos);
    if (o === this.hog) return this.rechazarHoguera();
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
    // Z1 (decisión "Zonas del jugador, tramo Z1"): con las zonas instaladas, "No aquí" es la zona Aquí no del jugador
    // (la misma que la del plano y la de la tira 🗺 Zonas); solo si no cabe (otra zona tuya encima, el tope) queda en
    // `prohibidas`, como antes. Permitir saca el cuadrado de las dos.
    const enZona = this.zonasHook !== null && this.zonasHook.noAqui(z, x0 - NOAQUI_R, y0 - NOAQUI_R, x0 + NOAQUI_R, y0 + NOAQUI_R, on) && on;
    for (let y = y0 - NOAQUI_R; y <= y0 + NOAQUI_R; y++)
      for (let x = x0 - NOAQUI_R; x <= x0 + NOAQUI_R; x++) {
        if (!m.inBounds(x, y, z)) continue;
        const i = m.idx(x, y, z);
        if (on) {
          if (!enZona) this.prohibidas.add(i);
          const o = this.byPos.get(i);
          if (o) {
            this.quitarObra(o);
            quitadas++;
          }
        } else this.prohibidas.delete(i);
      }
    if (on && this.cavaHook?.noAqui(pos)) quitadas++;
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
    if (!Number.isInteger(n) || n < Autonomia.Preguntan || n > Autonomia.Libertad || n === this.autonomia) return;
    this.autonomia = n;
    if (n !== Autonomia.Preguntan)
      for (const o of this.obras)
        if (o.pide && !this.asiNo.has(o.tipo)) {
          o.pide = false;
          o.inicio = Math.max(o.inicio, this.sim.tick);
        }
    this.version++;
  }

  /**
   * "Así no" (cimiento 13c): ese tipo de obra sola deja de hacerse solo y pasa a pedirse (espera tu sí, como con
   * "Preguntan todo", pero solo ese tipo). Lo que todavía no empezaron de ese tipo queda esperando; lo hecho, queda.
   */
  asiNoPoner(pos: number): void {
    const o = this.byPos.get(pos);
    if (!o) return void this.cavaHook?.asiNo(pos, true);
    if ( (o.tipo !== ObraTipo.Jergon && o.tipo !== ObraTipo.Nicho) || this.asiNo.has(o.tipo)) return;
    this.asiNo.add(o.tipo);
    for (const x of this.obras)
      if (x.tipo === o.tipo && x.estado === ObraEstado.Fantasma && !x.pide) {
        x.pide = true;
        this.cancelarTrabajos(x);
      }
    this.version++;
    this.sim.say(ASI_NO.hecho(ASI_NO.plural[o.tipo]));
  }

  /** "Que lo hagan solos": el tipo vuelve a hacerse solo (salvo con "Preguntan todo"); lo que esperaba, empieza. */
  asiNoQuitar(tipo: number): void {
    if (!this.asiNo.delete(tipo)) return;
    if (this.autonomia !== Autonomia.Preguntan)
      for (const o of this.obras)
        if (o.pide && o.tipo === tipo) {
          o.pide = false;
          o.inicio = Math.max(o.inicio, this.sim.tick);
        }
    this.version++;
    this.sim.say(ASI_NO.vuelve(ASI_NO.plural[tipo] ?? "obras"));
  }

  /** Sí a una obra que espera tu sí (o a la propuesta del rincón de tallado): empieza en un rato. */
  si(pos: number): void {
    const o = this.byPos.get(pos);
    if (!o) return void this.cavaHook?.si(pos);
    if (!o.pide) return;
    if (o === this.tall) return this.aceptar();
    if (o === this.hog) return this.aceptarHoguera();
    o.pide = false;
    o.inicio = this.sim.tick;
    this.version++;
    this.sim.say(PIDEN.hecho);
  }

  /** No a una obra que espera tu sí: como Quitar (el rincón de tallado, como el No de su carta). */
  no(pos: number): void {
    const o = this.byPos.get(pos);
    if (!o) return void this.cavaHook?.quitar(pos);
    if (!o.pide) return;
    if (o === this.tall) return this.rechazar();
    if (o === this.hog) return this.rechazarHoguera();
    this.quitar(pos);
  }

  /** Respuesta a la carta del rincón de tallado: 0 Sí, 1 Mover (queda esperando dónde), 2 No. */
  responder(card: number, option: number): void {
    if (card >= 0 && card === this.hogCard) {
      this.hogCard = -1;
      if (!this.hog) return;
      if (option === 0) this.aceptarHoguera();
      else if (option === 2) this.rechazarHoguera();
      else this.sim.say(PROPUESTA_HOGUERA.mover);
      return;
    }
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

  /**
   * Mover (cimiento 13c) la obra de `pos` a `to`: la propuesta de una carta (rincón de tallado, hoguera) o lo que hacen
   * solos (un jergón, hecho o no; un hueco que todavía no empezaron a cavar). Si el sitio no sirve, la barra dice por
   * qué. Mover es decidir: lo que esperaba tu sí empieza.
   */
  mover(pos: number, to: number): void {
    const o = this.byPos.get(pos);
    const sim = this.sim;
    if (!o && Number.isInteger(to) && to >= 0 && to < sim.map.size) return void this.cavaHook?.mover(pos, to); // CAVA-02: una sala
    if (!o || !Number.isInteger(to) || to < 0 || to >= sim.map.size) return;
    if (o === this.tall || o === this.hog) return this.moverPropuesta(o, pos, to);
    if (o.vacia > sim.tick || this.esCasa(o)) return; // las camas de una casa no se mueven (son de la casa)
    if (o.tipo === ObraTipo.Jergon) {
      const why = this.sitioJergon(to, o);
      if (why) return sim.say(why);
      this.unindex(o);
      if (o.tallos) {
        // Se vuelve a tender allá: los tallos vuelven al montón y se toman de nuevo al terminar (el fuego va primero).
        const sa = stoneAgeOf(sim);
        if (sa) sa.fuel += o.tallos;
        o.tallos = 0;
      }
      this.cancelarTrabajos(o);
      this.recolocar(o, to, [], [to]);
    } else {
      if (o.estado === ObraEstado.Hecha || this.empezado(o)) return sim.say(MOVER.ahiNo.cavando);
      this.cancelarTrabajos(o);
      this.unindex(o);
      const f = this.formaEn(to, o.motivo === Motivo.Pareja ? 2 : 1, sizeOf(o));
      if (typeof f === "string") {
        this.index(o);
        return sim.say(f);
      }
      this.recolocar(o, f[0], f, Obras.camasDe(f, f.length >= 7 ? 3 : f.length >= 5 ? 2 : 1));
    }
    o.r1 = Regla.Jugador;
    o.r2 = -1;
    o.pide = false;
    o.inicio = sim.tick;
    sim.say(MOVER.movido);
  }

  /** Mover la propuesta de una carta (rincón de tallado u hoguera): eso cuenta como sí. */
  private moverPropuesta(o: Obra, pos: number, to: number): void {
    const sim = this.sim;
    if (o.estado === ObraEstado.Hecha) return;
    const why = o === this.hog ? this.sitioHoguera(to, o) : this.sitioTallado(to, o);
    if (why) {
      sim.say(why);
      return;
    }
    o.pos = to;
    o.camas = [to];
    if (o === this.hog) {
      o.r1 = Regla.Jugador;
      o.r2 = -1;
    }
    const id = this.st.jobs.jobAt[pos];
    if (id >= 0 && this.st.jobs.kind[id] === JOB_TALLADO) cancelJob(sim, this.st, id);
    o.estado = ObraEstado.Fantasma;
    this.reindex();
    sim.say(o === this.hog ? MOVER.movido : PROPUESTA_TALLADO.movido);
    if (o.pide) {
      if (o === this.hog) this.aceptarHoguera();
      else this.aceptar();
    } else o.inicio = sim.tick;
  }

  /** La obra pasa a `key` (la casilla clave) con esas casillas: los que dormían ahí siguen teniéndola como su lugar. */
  private recolocar(o: Obra, key: number, celdas: number[], camas: number[]): void {
    const old = o.pos;
    o.pos = key;
    o.celdas = celdas;
    o.camas = camas;
    o.ocup = [];
    o.estado = ObraEstado.Fantasma;
    for (let a = 0; a < this.cama.length; a++) if (this.cama[a] === old) this.cama[a] = key;
    this.reindex();
  }

  /** Saca la obra del índice de casillas (para probar otro sitio sin chocar consigo misma). */
  private unindex(o: Obra): void {
    for (const [t, x] of this.byPos) if (x === o) this.byPos.delete(t);
  }

  /** Cancela los trabajos de la obra (los de jergón, hueco o tallado en sus casillas). */
  private cancelarTrabajos(o: Obra): void {
    const jobs = this.st.jobs;
    for (const t of this.tilesOf(o)) {
      const id = jobs.jobAt[t];
      if (id >= 0 && (jobs.kind[id] === JOB_JERGON || jobs.kind[id] === JOB_NICHO || jobs.kind[id] === JOB_TALLADO)) cancelJob(this.sim, this.st, id);
    }
  }

  /** ¿Sirve la casilla para un jergón? null si sí; si no, el porqué (las mismas reglas que la búsqueda). */
  private sitioJergon(i: number, propia: Obra | null): string | null {
    const m = this.sim.map;
    const ahi = MOVER.ahiNo;
    if (m.tiles[i] !== Tile.Open) return ahi.suelo;
    if (this.delJugador(i) || this.vedaDestino(ObraTipo.Jergon, i)) return ahi.jugador;
    const o = this.byPos.get(i);
    if ((o && o !== propia) || (this.st.jobs.jobAt[i] >= 0 && !(propia && propia.camas.includes(i))) || i === this.tablaMuescas) return ahi.suelo;
    if (this.esPaso(i)) return ahi.paso;
    if (this.aguaCerca(i, 1)) return ahi.agua;
    if (propia && propia.dueno >= 0) {
      const a = this.n0Of(propia.dueno);
      if (a >= 0 && !this.pf.reachable(this.sim.agents.pos[a], i)) return ahi.lejos;
    }
    return null;
  }

  /**
   * Un hueco en la roca `to`, desde una galería vecina (la boca es `to`): el más grande que quepa entre `max` y `min`
   * casillas de tamaño. Las casillas, o el porqué si no sirve.
   */
  private formaEn(to: number, min: number, max: number): number[] | string {
    const m = this.sim.map;
    const ahi = MOVER.ahiNo;
    if (m.zOf(to) === 0 || (m.tiles[to] !== Tile.Rock && m.tiles[to] !== Tile.Soil)) return ahi.roca;
    if (this.delJugador(to)) return ahi.jugador;
    const W = m.w;
    let galeria = false,
      agua = false;
    for (let size = max; size >= min; size--)
      for (let d = 0; d < 4; d++) {
        // La galería queda del lado opuesto a d: g + d = to.
        const gx = m.xOf(to) - DX[d],
          gy = m.yOf(to) - DY[d];
        if (!m.inBounds(gx, gy, m.zOf(to))) continue;
        const g = to - DX[d] - DY[d] * W;
        if (m.tiles[g] !== Tile.Open) continue;
        galeria = true;
        for (const pp of size === 1 ? [1] : [1, -1]) {
          const f = this.forma(g, d, pp, size);
          if (typeof f !== "number") return f;
          if (f === SinSitio.Agua) agua = true;
        }
      }
    return !galeria ? ahi.roca : agua ? ahi.agua : ahi.cabe;
  }

  /**
   * ¿Sirve la casilla para el rincón de tallado? null si sí; si no, el porqué (para la barra). Suelo libre, a 2 a
   * HEARTH_RADIUS casillas de una hoguera encendida de su nivel, fuera del paso y lejos del agua.
   */
  private sitioTallado(i: number, propia: Obra | null): string | null {
    const m = this.sim.map;
    const ahi = PROPUESTA_TALLADO.ahiNo;
    if (m.tiles[i] !== Tile.Open) return ahi.suelo;
    if (this.delJugador(i) || this.vedaDestino(ObraTipo.Tallado, i)) return ahi.jugador;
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

  /**
   * Dónde se talla: el rincón de tallado mientras su dueño tiene ahí el trabajo de tallar (lo lleva `tallar`), o -1 (el
   * borde del fuego, para todos). Así el rincón es de quien lo pidió (fase 6a-2).
   */
  carveSpot(): number {
    const o = this.tall;
    if (!o || o.estado !== ObraEstado.Hecha || this.sim.map.tiles[o.pos] !== Tile.Open) return -1;
    const jobs = this.st.jobs;
    const id = jobs.jobAt[o.pos];
    return id >= 0 && jobs.kind[id] === JOB_CARVE && jobs.claim[id] >= 0 && jobs.claim[id] === this.n0Of(o.dueno) ? o.pos : -1;
  }

  /**
   * Una vez por día (tajada del ancla): ¿alguien pide el rincón de tallado? Quien más talló en el borde del fuego, si
   * llegó a TALLADO_PIDE, la colonia sabe tallar, hay una hoguera encendida, nadie lo rechazó en el último año y no hay
   * otro. Sale una carta con Sí / Mover / No (la primera lleva al pie el ajuste); con "Hacen mucho", lo hacen solos.
   */
  private proponer(): boolean {
    const sim = this.sim;
    if (this.tall || this.tallCard >= 0 || sim.tick < this.tallNo || !this.tallas.size) return false;
    if (sim.saber && !sim.saber.unlocked("tallar")) return false;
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
    if (who < 0) return false;
    const at = this.lugarTallado(this.n0Of(who));
    if (at < 0) return false;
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
      pide: this.autonomia < Autonomia.Mucho,
      rollo: [],
      ocup: [],
    };
    this.tall = o;
    this.index(o);
    this.version++;
    const a = firstName(sim, who);
    if (!o.pide) {
      sim.say(PROPUESTA_TALLADO.solos(a));
      return false;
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
    return true;
  }

  /**
   * La carta de la hoguera (lo intermedio con carta, como el rincón de tallado): en un nivel donde duermen
   * PROPUESTA_HOGUERA.minimo adultos o más sin hoguera encendida, PROPUESTA_HOGUERA.noches días seguidos, pide fuego el
   * mayor de ellos (o el de id menor). El fantasma va en suelo libre cerca de donde duermen. Sí la arma (si hay piedra);
   * Mover elige otro sitio; No: no la piden en un año.
   *
   * Caos en tres (2026-12-25): también la PRIMERA (sin ninguna hoguera en la colonia), con su causa propia. Las dos
   * respetan "¿Cuánto hacen solos?" como dice la tabla "Qué hacen solos" ("otra hoguera": tú o carta hasta Hacen mucho;
   * solos en Máxima libertad): carta sin pausa (buena, con Sí por defecto) en Preguntan todo, Lo básico y Hacen mucho;
   * en Máxima libertad, sin carta, una línea en la barra y un día de fantasma antes de armarla.
   */
  private proponerHoguera(): boolean {
    const sim = this.sim;
    if (this.hog || this.hogCard >= 0 || this.tallCard >= 0 || sim.tick < this.hogNo || !this.hogNoches.size) return false;
    if (sim.saber && !sim.saber.unlocked("hogueras")) return false;
    const sa = stoneAgeOf(sim);
    if (!sa || sa.hearthPos.length >= MAX_HEARTHS) return false;
    let z = -1,
      noches = 0;
    for (const [zz, n] of this.hogNoches) if (n >= PROPUESTA_HOGUERA.noches && n > noches) (z = zz), (noches = n);
    if (z < 0) return false;
    // Quiénes duermen ahí: el que pide (el mayor, luego el de id menor) y el centro de sus lugares.
    const m = sim.map;
    const ag = sim.agents;
    ag.tierLists();
    let who = -1,
      eld = false,
      n = 0,
      sx = 0,
      sy = 0;
    for (let k = 0; k < ag.n0Count; k++) {
      const a = ag.n0[k];
      if (ag.activity[a] === Activity.Dead) continue;
      const pid = ag.nameId[a];
      const sg = this.stage(pid);
      if (sg === 0) continue;
      const c = this.camaDe(a);
      const p = c >= 0 ? c : ag.pos[a];
      if (m.zOf(p) !== z) continue;
      n++;
      sx += m.xOf(p);
      sy += m.yOf(p);
      const e = sg === 2;
      if (who < 0 || (e && !eld) || (e === eld && pid < who)) (who = pid), (eld = e);
    }
    if (who < 0 || n < PROPUESTA_HOGUERA.minimo) return false;
    const cx = Math.floor(sx / n),
      cy = Math.floor(sy / n);
    let primera = true;
    for (let h = 0; h < sa.hearthPos.length; h++) if (sa.hearthFuel[h] > 0) primera = false;
    const solos = this.autonomia === Autonomia.Libertad;
    // El sitio ideal (sitio.ts, Ficha 14): el mejor del cuadrado de 13 × 13 alrededor de sus camas, con el humo, las
    // chispas, el dormitorio, la luz sobre las camas, el abrigo y el plano; aquí solo lo que obras.ts sabe (vetos, alcance).
    const desde = ag.pos[this.n0Of(who)];
    const elegido = mejorSitioHoguera(sim, cx, cy, z, 6, (i) => !this.sitioHoguera(i, null) && !this.byPos.has(i) && this.pf.reachable(i, desde));
    const at = elegido.pos;
    if (at < 0) return false;
    const o: Obra = {
      pos: at,
      tipo: ObraTipo.Hoguera,
      estado: ObraEstado.Fantasma,
      dueno: who,
      autor: -1,
      dia: sim.tick,
      inicio: solos ? sim.tick + FANTASMA_TICKS : sim.tick,
      r1: Regla.Abrigo,
      r2: Regla.Agua,
      quien: who,
      noches: Math.min(n, 99) * 1000 + Math.min(noches, 99),
      motivo: Motivo.Suelo,
      tallos: 0,
      celdas: [],
      camas: [at],
      vacia: 0,
      difunto: -1,
      pide: !solos,
      rollo: [],
      ocup: [],
    };
    this.hog = o;
    this.index(o);
    this.version++;
    const a = firstName(sim, who);
    const nivel = PROPUESTA_HOGUERA.nivel(z);
    const causa = primera ? PROPUESTA_HOGUERA.causaPrimera(n, noches) : PROPUESTA_HOGUERA.causa(n, nivel, noches);
    if (solos) {
      this.anunciar(PROPUESTA_HOGUERA.solos(a, nivel, causa), at);
      return true;
    }
    const pie = !(this.hitos & HITO_CARTA);
    this.hitos |= HITO_CARTA;
    this.hogCard = sim.addCard({
      title: primera ? PROPUESTA_HOGUERA.tituloPrimera(a) : PROPUESTA_HOGUERA.titulo(a),
      text: primera ? PROPUESTA_HOGUERA.textoPrimera(a, nivel, n) : PROPUESTA_HOGUERA.texto(a, nivel, n),
      options: PROPUESTA_HOGUERA.opciones.slice(),
      personId: who,
      gravity: "buena",
      cause: causa,
      porque: [causa, ...porqueHoguera(elegido.sitio)],
      source: "obras:hoguera",
      auto: 0,
      lugar: at,
      ...(pie ? { pie: "autonomia" as const } : {}),
    });
    return true;
  }

  /** ¿Sirve la casilla para la hoguera propuesta? null si sí; si no, el porqué (para la barra). */
  private sitioHoguera(i: number, propia: Obra | null): string | null {
    const m = this.sim.map;
    const ahi = PROPUESTA_HOGUERA.ahiNo;
    if (m.tiles[i] !== Tile.Open) return ahi.suelo;
    if (propia && m.zOf(i) !== m.zOf(propia.pos)) return ahi.nivel;
    if (this.delJugador(i) || this.vedaDestino(ObraTipo.Hoguera, i)) return ahi.jugador;
    const o = this.byPos.get(i);
    if ((o && o !== propia) || this.st.jobs.jobAt[i] >= 0 || i === this.tablaMuescas) return ahi.suelo;
    if (this.esPaso(i)) return ahi.paso;
    if (this.aguaCerca(i, 1)) return ahi.agua;
    return null;
  }

  /** Sí a la hoguera: se arma ya si hay piedra; si no, espera la piedra (validar la arma cuando la haya). */
  private aceptarHoguera(): void {
    const o = this.hog;
    if (!o) return;
    this.cerrarCartaHoguera();
    o.pide = false;
    o.inicio = this.sim.tick;
    this.version++;
    if (o.dueno >= 0) this.sim.people?.addThought(o.dueno, "le_dieron_lo_pedido");
    if (!this.armarHoguera() && this.sim.stock.stone < HEARTH_COST) this.sim.say(PROPUESTA_HOGUERA.sinPiedra(HEARTH_COST));
  }

  /** Arma la hoguera aceptada (true si quedó armada). */
  private armarHoguera(): boolean {
    const o = this.hog;
    const sim = this.sim;
    const sys = stoneAgeSystemOf(sim);
    const sa = stoneAgeOf(sim);
    if (!o || o.pide || !sys || !sa || sim.stock.stone < HEARTH_COST) return false;
    const m = sim.map;
    const n0 = sa.hearthPos.length;
    this.unindex(o);
    // El sitio ideal: si el humo se quedaría en el cuarto, la salida se abre en la misma obra (antes de armarla, que el
    // cálculo cuenta la hoguera como nueva).
    const salida = salidaParaHoguera(sim, o.pos);
    sys.buildHearth(m.xOf(o.pos), m.yOf(o.pos), m.zOf(o.pos), false);
    if (sa.hearthPos.length === n0) {
      this.index(o);
      return false;
    }
    if (salida) abrirSalidaHoguera(sim, o.pos);
    this.hog = null;
    this.reindex();
    if (o.dueno >= 0) {
      sim.say(PROPUESTA_HOGUERA.si(firstName(sim, o.dueno)));
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, a: o.dueno, x: PROPUESTA_HOGUERA.cronica(sim.names[o.dueno] ?? "alguien", PROPUESTA_HOGUERA.nivel(m.zOf(o.pos))) });
    }
    return true;
  }

  private rechazarHoguera(): void {
    const o = this.hog;
    if (!o) return;
    this.hogNo = this.sim.tick + TALLADO_NO_TICKS;
    this.hogNoches.clear();
    this.quitarObra(o);
    if (o.dueno >= 0) this.sim.say(PROPUESTA_HOGUERA.no(firstName(this.sim, o.dueno)));
  }

  private cerrarCartaHoguera(): void {
    const id = this.hogCard;
    if (id < 0) return;
    this.hogCard = -1;
    this.sim.cards = this.sim.cards.filter((c) => c.id !== id);
  }

  /**
   * El rincón de tallado es de quien lo pidió (fase 6a-2): cuando la colonia quiere tallar y su dueño está libre, el
   * trabajo de tallar va al rincón y es suyo; los demás tallan en el borde del fuego. Corre cada pocos ticks y no crea
   * objetos salvo el camino.
   */
  tallar(): void {
    const o = this.tall;
    const sim = this.sim;
    if (!o || o.estado !== ObraEstado.Hecha || o.dueno < 0) return;
    const jobs = this.st.jobs;
    const spot = o.pos;
    const a = this.n0Of(o.dueno);
    const id0 = jobs.jobAt[spot];
    if (id0 >= 0 && jobs.kind[id0] === JOB_CARVE) {
      // Otro tomó el trabajo del rincón (se soltó un momento): se cancela antes de que talle.
      if (jobs.claim[id0] >= 0 && jobs.claim[id0] !== a) cancelJob(sim, this.st, id0);
      return;
    }
    if (a < 0 || id0 >= 0 || sim.map.tiles[spot] !== Tile.Open) return;
    const ag = sim.agents;
    if (ag.job[a] >= 0 || ag.activity[a] !== Activity.Idle || this.st.extra.drafted[a] === 1 || sim.people?.inBreak(o.dueno) || sim.people?.resting?.(o.dueno)) return; // fase 6g: quien descansa suelta el trabajo (needs.ts); no se lo volvemos a dar
    if (!stoneAgeSystemOf(sim)?.quiereTallar()) return;
    const sk = skillOfMark(JOB_CARVE);
    if (this.st.extra.prio[a * NUM_SKILLS + sk] === 0 || (sim.people?.canWork && !sim.people.canWork(o.dueno, sk))) return;
    // Si ya hay un trabajo de tallar sin dueño en el borde del fuego, se lo lleva al rincón; si alguien ya talla, espera.
    // Fase 6g: con las piezas hay trabajo para dos: el del borde del fuego queda para otro y el dueño talla en su rincón.
    const dos = !!stoneAgeSystemOf(sim)?.herr;
    let libre = -1;
    for (let id = 0; id < jobs.high && !dos; id++) {
      if (jobs.target[id] < 0 || jobs.kind[id] !== JOB_CARVE) continue;
      if (jobs.claim[id] >= 0) return;
      libre = id;
    }
    const pos = ag.pos[a];
    if (!this.pf.reachable(pos, spot)) return;
    const p = pos === spot ? new Int32Array(0) : this.pf.path(pos, spot, CAMA_NODOS);
    if (!p) return;
    if (libre >= 0) cancelJob(sim, this.st, libre);
    const id = jobs.create(spot, JOB_CARVE);
    jobs.setClaim(id, a);
    ag.job[a] = id;
    ag.progress[a] = 0;
    this.st.extra.setPath(a, p, spot);
    this.st.extra.searchFails[a] = 0;
    ag.activity[a] = p.length > 0 ? Activity.Walking : Activity.Idle;
    refreshSpeed(sim, this.st, a);
  }

  /** Casilla para el rincón de tallado junto a la hoguera encendida más cerca del colono `a`: contra la roca, a 2 o 3. */
  private lugarTallado(a: number): number {
    const sim = this.sim;
    const m = sim.map;
    const sa = stoneAgeOf(sim);
    if (!sa || a < 0) return -1;
    // Salas equipadas, parte 2: con un taller cavado y su lámpara, el rincón va adentro (la lámpara le da la luz).
    const enSala = this.rinconSalaHook?.() ?? -1;
    if (enSala >= 0) return enSala;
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
      bs = -(1 << 30);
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
        const sc = sol * 10 + (r === 2 ? 5 : 0) + (this.st.planoHook?.("tallado", i) ?? 0); // ficha 15: el plano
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
    const m = this.sim.map;
    const ap = this.anuncioPos;
    return {
      enMarcha: this.enMarcha(),
      pendiente: this.pendiente(),
      nivel: this.autonomia,
      piden: this.piden(),
      avisos: this.avisos(),
      asiNo: [...this.asiNo].sort((x, y) => x - y),
      ...(this.anuncio && ap >= 0 && (this.byPos.has(ap) || !!this.cavaHook?.info(ap)) ? { anuncio: { texto: this.anuncio, x: m.xOf(ap), y: m.yOf(ap), z: m.zOf(ap) } } : {}),
    };
  }

  // ---------------------------------------------------------------- vistas

  /**
   * Obras y zonas del nivel z para el dibujo: [x, y, forma, estado]… y [x, y]…. Forma: 0 hueco (casilla cavada sin
   * jergón), 1 jergón del corro, 2 jergón de un rincón o nicho, 3 jergón chico; +4 si está enrollado ("Aquí dormía");
   * 8 el rincón de tallado; 9 la hoguera propuesta; 10 una columna que la cava va a levantar (cava.ts); +16 si el jergón
   * tiene su cama de madera (salas equipadas, parte 3).
   */
  nivel(z: number): { obras: Int16Array; zonas: Int16Array } {
    const m = this.sim.map;
    const out: number[] = [];
    const tick = this.sim.tick;
    const t = this.tall;
    if (t && m.zOf(t.pos) === z) out.push(m.xOf(t.pos), m.yOf(t.pos), 8, t.estado);
    const hg = this.hog;
    if (hg && m.zOf(hg.pos) === z) out.push(m.xOf(hg.pos), m.yOf(hg.pos), 9, ObraEstado.Fantasma);
    for (const o of this.obras) {
      if (m.zOf(o.pos) !== z) continue;
      const all = o.vacia > tick;
      for (const t of this.tilesOf(o)) {
        const k = o.camas.indexOf(t);
        const f = k < 0 ? 0 : o.tipo === ObraTipo.Jergon ? 1 : k === 2 ? 3 : 2;
        const roll = all || (k >= 0 && o.rollo.length && this.enrollada(o, k)) ? 4 : 0;
        let madera = f === 1 && this.camaMaderaHook?.(t) ? (16 + ((this.camaEscHook?.(t) ?? 0) >= 2 ? 32 : 0)) : 0;
        // Muros, parte 6: las camas de una casa, con su madera (+16, torneada +32) y su piel de abrigo (+64).
        const cm = f === 1 && z === 0 && this.casaMadera.size ? this.casaMadera.get(t) : undefined;
        if (cm !== undefined) madera = 16 + (cm >= 2 ? 32 : 0);
        if (f === 1 && z === 0 && this.casaPiel.has(o.pos) && o.estado === ObraEstado.Hecha) madera += 64;
        out.push(m.xOf(t), m.yOf(t), f === 0 ? 0 : f + roll + madera, o.estado);
      }
    }
    this.cavaHook?.nivel(z, out);
    const zs: number[] = [];
    const plane = m.w * m.h;
    for (const i of this.prohibidas) if (Math.floor(i / plane) === z) zs.push(m.xOf(i), m.yOf(i));
    return { obras: Int16Array.from(out), zonas: Int16Array.from(zs) };
  }

  /** Texto de la zona "No aquí" de la casilla, o null. */
  zonaProhibida(pos: number): string | null {
    return this.prohibidas.has(pos) || (this.zonasHook !== null && this.zonasHook.noAquiEn(pos)) ? ZONA_PROHIBIDA : null;
  }

  /**
   * REV6C-11: lugares de dormir hechos (jergones, también los del corro, y nichos). Lo que dice "Lugar para" en el
   * almacén: camas de verdad, no el espacio cavado (ese es el cupo de familias de people/life.ts).
   */
  lugaresDormir(): number {
    let n = 0;
    for (const o of this.obras) if (o.estado === ObraEstado.Hecha && (o.tipo === ObraTipo.Jergon || o.tipo === ObraTipo.Nicho)) n++;
    return n;
  }

  /** Obras solas en marcha (fantasma o en obra), para el contador de la barra. */
  enMarcha(): number {
    let n = (this.tall && this.tall.estado !== ObraEstado.Hecha && !this.tall.pide ? 1 : 0) + (this.hog && !this.hog.pide ? 1 : 0);
    for (const o of this.obras) if (o.estado !== ObraEstado.Hecha && !o.pide) n++; // lo que espera tu sí no está en marcha
    return n + (this.cavaHook?.enMarcha() ?? 0);
  }

  /** El pendiente "no hay sitio" (hoy o ayer), con su causa y el ancla donde se buscó; null si hubo sitio. */
  pendiente(): ObrasPendiente | null {
    if (this.sinSitio < 0 || this.salaDesde >= 0) return null; // con el deseo de una sala, lo dice el deseo
    const day = Math.floor(this.sim.tick / TICKS_PER_DAY);
    if (day - this.sinSitio > 1) return null;
    const m = this.sim.map;
    const p = this.sinPos;
    return { texto: this.textoSinSitio(), x: p >= 0 ? m.xOf(p) : -1, y: p >= 0 ? m.yOf(p) : -1, z: p >= 0 ? m.zOf(p) : -1 };
  }

  /** Nombre de la obra para la tarjeta y la ficha. */
  private nombre(o: Obra): string {
    return o.tipo === ObraTipo.Nicho ? NICHO_NOMBRE[sizeOf(o)] : OBRAS[o.tipo].nombre;
  }

  /** La tarjeta de la obra en la casilla (null si no hay). */
  info(pos: number): ObraInfo | null {
    const o = this.byPos.get(pos);
    if (!o) return this.cavaHook?.info(pos) ?? null;
    const sim = this.sim;
    const def = OBRAS[o.tipo];
    if (o === this.tall) return this.infoTallado(o);
    if (o === this.hog) return this.infoHoguera(o);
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
    } else if (o.motivo === Motivo.Llegada) causa = LLEGADA.causa(o.noches);
    else if (o.motivo === Motivo.Casa) causa = CASA.causa(o.dueno >= 0 ? this.paraQuien(o.dueno, pids.length ? pids : [o.dueno]) : quien);
    else causa = TEXTOS.causaSuelo(quien, o.noches, sim.map.zOf(o.pos) > 0);
    let cuando: string;
    // REV6C-09: lo que espera tu sí no promete un día (la tarjeta ya dice "no lo empiezan sin tu sí").
    if (o.estado === ObraEstado.Fantasma && o.pide) cuando = PIDEN.cuando;
    else if (o.estado === ObraEstado.Fantasma) cuando = o.inicio - sim.tick > TICKS_PER_DAY / 2 ? "Empiezan mañana." : "Empiezan en un rato.";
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
    else {
      const k = o.camas.indexOf(pos);
      // En la cama enrollada, o en otra casilla de la obra (la boca), la primera cama enrollada.
      for (let j = 0; j + 2 < o.rollo.length; j += 3)
        if ((o.rollo[j] === k || k < 0) && o.rollo[j + 1] > sim.tick) {
          nota = DORMIA.cama(firstName(sim, o.rollo[j + 2]));
          break;
        }
    }
    const casa = this.esCasa(o);
    if (casa && o.estado === ObraEstado.Hecha && !vacia) nota = this.casaPiel.has(o.pos) ? CASA.notaPiel : CASA.notaSinPiel;
    const asi = ASI_NO.plural[o.tipo] ?? "";
    if (o.pide) nota = this.asiNo.has(o.tipo) ? ASI_NO.tarjeta(asi) : PIDEN.tarjeta;
    const cuarto = o.estado === ObraEstado.Hecha ? this.cuarto(pos) : null;
    // Salas equipadas, parte 2: la cama dentro de un dormitorio (o de un cuarto de curar) cavado muestra su sala.
    const salaEq = o.estado === ObraEstado.Hecha ? (this.salaTarjetaHook?.(pos) ?? null) : null;
    const movible = !vacia && !casa && (o.tipo === ObraTipo.Jergon || (o.estado !== ObraEstado.Hecha && !this.empezado(o)));
    return {
      ...(o.pide ? { pide: true } : {}),
      ...(cuarto ? { cuarto } : {}),
      ...(salaEq ? { sala: salaEq } : {}),
      ...(movible ? { moverTxt: o.tipo === ObraTipo.Jergon ? MOVER.ayudaJergon : MOVER.ayudaNicho } : {}),
      asiNo: this.asiNo.has(o.tipo) ? "quitar" : "poner",
      tipo: o.tipo,
      nombre: casa ? CASA.nombre : this.nombre(o),
      estado: o.estado === ObraEstado.Fantasma ? "fantasma" : o.estado === ObraEstado.EnObra ? "en obra" : "hecha",
      para,
      texto: casa ? CASA.texto : o.tipo === ObraTipo.Nicho && sizeOf(o) > 1 ? "Un hueco de dos jergones picado en la roca, con una sola boca: abrigado y fuera del paso." : def.texto,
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
      ...(o.pide ? { pide: true, mover: true, moverTxt: PROPUESTA_TALLADO.mover } : {}),
      icono: "🪨",
    };
  }

  /** La tarjeta de la hoguera propuesta: quién la pidió y por qué, con Sí / Mover / No mientras espera. */
  private infoHoguera(o: Obra): ObraInfo {
    const sim = this.sim;
    const a = o.dueno >= 0 ? firstName(sim, o.dueno) : "alguien";
    const nivel = PROPUESTA_HOGUERA.nivel(sim.map.zOf(o.pos));
    return {
      nombre: OBRAS[ObraTipo.Hoguera].nombre,
      estado: "fantasma",
      para: `La pide ${a}`,
      texto: OBRAS[ObraTipo.Hoguera].texto,
      // El sitio ideal: por qué aquí, dicho por el evaluador (lo que movió el jugador dice "Donde lo pusiste tú").
      porque: o.r1 === Regla.Jugador ? [REGLAS[Regla.Jugador], ...evaluarSitio(sim, "hoguera", o.pos, true).malas.slice(0, 1)] : evaluarSitio(sim, "hoguera", o.pos, true).causas,
      causa: PROPUESTA_HOGUERA.causa(Math.floor(o.noches / 1000), nivel, o.noches % 1000),
      cuando: o.pide ? "Espera tu respuesta." : PROPUESTA_HOGUERA.sinPiedra(HEARTH_COST),
      nota: o.pide ? "La pidió con una carta: tú decides." : "",
      ...(o.pide ? { pide: true, mover: true, moverTxt: PROPUESTA_HOGUERA.mover } : {}),
      icono: "🔥",
    };
  }

  /**
   * Avisos de las obras para Pendientes (además de "no hay sitio" y "esperan tu sí"): el deseo de una sala nueva y
   * quien no llega a su lugar (AUD6A-08). Se arma en la foto lenta.
   */
  avisos(): ObrasPendiente[] {
    const sim = this.sim;
    const m = sim.map;
    const out: ObrasPendiente[] = [];
    if (this.salaDesde >= 0 && this.salaQuien.length) {
      const p = this.sinPos;
      out.push({ texto: `${DESEO.sala(firstName(sim, this.salaQuien[0]), this.salaQuien.length)} ${DESEO.salaCausa}`, x: p >= 0 ? m.xOf(p) : -1, y: p >= 0 ? m.yOf(p) : -1, z: p >= 0 ? m.zOf(p) : -1 });
    }
    const ag = sim.agents;
    let n = 0,
      first = -1;
    for (let a = 0; a < this.lejos.length && a < ag.count; a++)
      if (this.lejos[a] >= LEJOS.noches && this.slot[a] === ag.nameId[a] && ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead && this.camaDe(a) >= 0) {
        if (first < 0) first = a;
        n++;
      }
    if (first >= 0) {
      const c = this.camaDe(first);
      const o = this.byPos.get(c);
      const que = !o || o.tipo === ObraTipo.Jergon ? "jergón" : sizeOf(o) > 1 ? "nicho" : "rincón";
      out.push({ texto: LEJOS.pendiente(firstName(sim, ag.nameId[first]), que) + (n > 1 ? ` (Y ${n - 1} más.)` : ""), x: m.xOf(c), y: m.yOf(c), z: m.zOf(c) });
    }
    if (this.avisosHook) out.push(...this.avisosHook());
    return out;
  }

  /** "Su lugar" para la ficha de un colono. */
  /**
   * Enfermería (E1): ¿hay una cama de curar en la casilla? (lo pone src/core/enfermeria; null sin enfermería). Con ella,
   * un cuarto cerrado sin camas de dormir, taller ni fuego es un cuarto de curar (`funcion`).
   */
  curaHook: ((i: number) => boolean) | null = null;

  /** Enfermería (E1): el suelo del cuarto cerrado de `pos` (la misma geometría de los cuartos), o null si no es uno. */
  cuartoCerrado(pos: number): Int32Array | null {
    const m = this.sim.map;
    if (pos < 0 || pos >= m.size || !m.walkable(pos)) return null;
    const g = this.geometria(pos);
    return g.cerrado ? g.tiles : null;
  }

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
      .map((r) => ({ head: int(r[0]), quien: int(r[1]), noches: int(r[2]), elder: r[3] === 1, size: int(r[4]), motivo: Math.max(0, Math.min(2, int(r[5]))) as Motivo, hi: r.length > 6 ? int(r[6]) : -1 }));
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
    v.m0motivo = int(cr[4]) === Motivo.Pareja ? Motivo.Pareja : int(cr[4]) === Motivo.Llegada ? Motivo.Llegada : Motivo.Suelo;
    v.m0para = typeof s.m0 === "string" ? s.m0 : "";
  }

  serialize(): ArrayBuffer {
    const ag = this.sim.agents;
    const n = Math.min(ag.count, this.cama.length);
    const fila = (o: Obra) => [
      o.pos, o.tipo, o.estado, o.dueno, o.autor, o.dia, o.inicio, o.r1, o.r2, o.quien, o.noches, o.tallos, o.motivo, o.vacia, o.difunto, o.celdas, o.camas, o.pide ? 1 : 0, o.rollo, o.ocup,
    ];
    const casas = this.casaPiel.size > 0 || this.casaMadera.size > 0 || this.casaMejora.size > 0 || this.obras.some((o) => o.motivo === Motivo.Casa);
    const block: SavedBlock = {
      v: casas ? OBRAS_FORMAT_CASAS : OBRAS_FORMAT,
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
      asiNo: Array.from(this.asiNo).sort((x, y) => x - y),
      lejos: Array.from(this.lejos.subarray(0, n)),
      lejosF: Array.from(this.lejosF.subarray(0, n)),
      sala: [this.salaDias, this.salaDesde, this.salaPeso, this.salaDia],
      salaQuien: this.salaQuien.slice(),
      salaHoy: this.salaHoy.slice(),
      hog: this.hog ? fila(this.hog) : null,
      hogCard: this.hogCard,
      hogNo: this.hogNo,
      hogNoches: Array.from(this.hogNoches.entries())
        .sort((x, y) => x[0] - y[0])
        .flat(),
      hogDia: this.hogDia,
      primera: this.primera,
    };
    if (casas) {
      block.cp = Array.from(this.casaPiel).sort((x, y) => x - y);
      block.cm = Array.from(this.casaMadera.entries())
        .sort((x, y) => x[0] - y[0])
        .flat();
      block.cj = Array.from(this.casaMejora).sort((x, y) => x - y);
    }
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
          motivo: (int(r[12]) === Motivo.Pareja ? Motivo.Pareja : int(r[12]) === Motivo.Llegada ? Motivo.Llegada : int(r[12]) === Motivo.Casa ? Motivo.Casa : Motivo.Suelo) as Motivo,
          vacia: Math.max(0, int(r[13])),
          difunto: r[14] === undefined ? -1 : int(r[14]),
          celdas,
          camas,
          pide: r[17] === 1,
          rollo: (Array.isArray(r[18]) ? (r[18] as unknown[]) : []).map(int),
          ocup: (Array.isArray(r[19]) ? (r[19] as unknown[]) : []).map(int),
        };
    };
    this.obras = o.obras.filter((r) => r.length >= 11 && ok(r[0]) && (r[1] === ObraTipo.Jergon || r[1] === ObraTipo.Nicho)).map(leer);
    const tr = Array.isArray(o.tall) ? o.tall : null;
    this.tall = tr && tr.length >= 11 && ok(tr[0]) && tr[1] === ObraTipo.Tallado ? leer(tr) : null;
    if (this.tall) {
      this.tall.celdas = [];
      this.tall.camas = [this.tall.pos];
    }
    this.autonomia = o.au === Autonomia.Preguntan || o.au === Autonomia.Mucho || o.au === Autonomia.Libertad ? o.au : Autonomia.Basico;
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
    this.lejos = new Uint8Array(0);
    this.lejosF = new Uint8Array(0);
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
    // Fase 6a-2 (formato 3; los viejos empiezan esto de cero).
    this.asiNo = new Set((o.asiNo ?? []).filter((t) => t === ObraTipo.Jergon || t === ObraTipo.Nicho));
    const lj = o.lejos ?? [],
      lf = o.lejosF ?? [];
    for (let a = 0; a < this.lejos.length; a++) {
      this.lejos[a] = Math.max(0, Math.min(255, (lj[a] ?? 0) | 0));
      this.lejosF[a] = lf[a] === 1 ? 1 : 0;
    }
    const sl = o.sala ?? [];
    this.salaDias = Math.max(0, int(sl[0]));
    this.salaDesde = sl[1] === undefined ? -1 : int(sl[1]);
    this.salaPeso = sl[2] === undefined ? -1 : int(sl[2]);
    this.salaDia = sl[3] === undefined ? -1 : int(sl[3]);
    this.salaQuien = (o.salaQuien ?? []).map(int);
    this.salaHoy = (o.salaHoy ?? []).map(int);
    const hr = Array.isArray(o.hog) ? o.hog : null;
    this.hog = hr && hr.length >= 11 && ok(hr[0]) && hr[1] === ObraTipo.Hoguera ? leer(hr) : null;
    if (this.hog) {
      this.hog.celdas = [];
      this.hog.camas = [this.hog.pos];
    }
    this.hogCard = Number.isInteger(o.hogCard) && this.hog ? (o.hogCard as number) : -1;
    this.hogNo = int(o.hogNo);
    this.hogNoches = new Map();
    const hn = o.hogNoches ?? [];
    for (let k = 0; k + 1 < hn.length; k += 2) if (Number.isInteger(hn[k])) this.hogNoches.set(hn[k], Math.max(0, int(hn[k + 1])));
    this.hogDia = o.hogDia === undefined ? -1 : int(o.hogDia);
    this.primera = ok(o.primera) ? o.primera : -1;
    // Formato 4 (Muros, parte 6): las casas; los de antes no tienen.
    this.casaPiel = new Set((o.cp ?? []).filter(ok));
    this.casaMadera = new Map();
    const cm = o.cm ?? [];
    for (let k = 0; k + 1 < cm.length; k += 2) if (ok(cm[k])) this.casaMadera.set(cm[k], Math.max(1, int(cm[k + 1])));
    this.casaMejora = new Set((o.cj ?? []).filter(ok));
    this.geo.clear();
    this.reindex();
  }

  // ---------------------------------------------------------------- Z1: las zonas y los destinos del jugador

  /**
   * Z1 (src/core/zonas): lo que las obras preguntan a las zonas del jugador; null sin el módulo (lo de antes). Lo pone
   * `installZonas`. No se guarda: el estado está en el bloque "zonas".
   */
  zonasHook: ZonasObras | null = null;
  /** La colonia cava sola (cava.ts, decisión "La colonia baja y abre sus salas"): tarjeta, Quitar, No aquí, Así no y el fantasma de sus salas. No se guarda. */
  cavaHook: CavaObras | null = null;
  /** Autonomía, tramo 4 (lo pone systems/autonomia.ts): la fila Dormir está parada (no se tienden jergones ni nichos). */
  paradoHook: (() => boolean) | null = null;

  /** Tramo 4, Parar Dormir: cancela ya los trabajos de los jergones y nichos sin terminar (lo hecho queda). */
  soltarCamas(): void {
    const jobs = this.st.jobs;
    for (const o of this.obras) {
      if (o.estado === ObraEstado.Hecha) continue;
      for (const t of this.tilesOf(o)) {
        const id = jobs.jobAt[t];
        if (id >= 0 && (jobs.kind[id] === JOB_JERGON || jobs.kind[id] === JOB_NICHO)) cancelJob(this.sim, this.st, id);
      }
    }
  }

  /** Las casillas de los jergones y nichos sin terminar (la fila Dormir de la hoja "Lo que falta"). */
  camasEnObra(): number[] {
    const out: number[] = [];
    for (const o of this.obras) if (o.estado !== ObraEstado.Hecha && !o.pide) for (const t of this.tilesOf(o)) out.push(t);
    return out;
  }

  /**
   * La colonia cava (cava.ts): el jergón hecho de `pos` pasa a `to` (el dormitorio que abrieron bajo la roca); quien
   * dormía ahí sigue teniéndolo como su lugar. false si `to` no sirve (las reglas de siempre del jergón).
   */
  /** La colonia cava (cava.ts): ¿cabe un jergón en `i`? (las mismas reglas que la búsqueda y Mover; sin dueño). */
  sirveJergon(i: number): boolean {
    return this.sitioJergon(i, null) === null;
  }

  mudarJergon(pos: number, to: number): boolean {
    const o = this.byPos.get(pos);
    if (!o || o.tipo !== ObraTipo.Jergon || o.estado !== ObraEstado.Hecha || o.vacia > this.sim.tick || o === this.tall || o === this.hog || this.esCasa(o)) return false;
    if (this.sitioJergon(to, o)) return false;
    this.unindex(o);
    if (o.tallos) {
      const sa = stoneAgeOf(this.sim);
      if (sa) sa.fuel += o.tallos;
      o.tallos = 0;
    }
    this.cancelarTrabajos(o);
    this.recolocar(o, to, [], [to]);
    o.r1 = Regla.BajoTierra;
    o.r2 = Regla.Abrigo;
    o.pide = false;
    o.inicio = this.sim.tick;
    return true;
  }
  /** Mientras es true, `funcion` da lo deducido aunque el cuarto tenga destino ("Hoy es: …" de la hoja del destino). */
  private sinDestino = false;

  /**
   * Función del cuarto de la casilla `pos`: la deducida (`funcionDeducida`, cimiento 13d) salvo que el jugador le dio
   * un destino ("Este cuarto es para…"), que manda aunque falte algo (regla 2 de "Zonas en general").
   */
  funcion(pos: number): CuartoFn {
    const zh = this.zonasHook;
    const d = zh === null || this.sinDestino ? null : zh.destino(pos);
    const fn = this.funcionDeducida(pos);
    if (d === null || !this.geometria(pos).cerrado) return fn;
    switch (d) {
      case "dormir":
        return fn === CuartoFn.Familia || fn === CuartoFn.Comun ? fn : CuartoFn.Comun;
      case "curar":
        return CuartoFn.Curar;
      case "guardar":
        return CuartoFn.Despensa;
      case "trabajar":
        return CuartoFn.Taller;
      case "comer":
        return CuartoFn.Cocina;
      default:
        return CuartoFn.Aislar;
    }
  }

  /** El cuarto de `pos` como lo deduce la colonia, sin el destino del jugador (para "Hoy es: …"). */
  cuartoDeducido(pos: number): CuartoInfo | null {
    this.sinDestino = true;
    try {
      return this.cuarto(pos);
    } finally {
      this.sinDestino = false;
    }
  }

  /** La geometría del cuarto de `pos` (cerrado, casillas de suelo, bocas): la misma de la función deducida. */
  geoCuarto(pos: number): { readonly cerrado: boolean; readonly tiles: Int32Array; readonly bocas: number; readonly fuego: boolean } {
    return this.geometria(pos);
  }

  /** Lo que hay en el cuarto de `pos` (para lo que le falta a un destino): camas, rincón de oficio y estantes o vasijas. */
  contenidoCuarto(pos: number): { camas: number; oficio: boolean; guarda: boolean; fuego: boolean } | null {
    const g = this.geometria(pos);
    if (!g.cerrado) return null;
    let camas = 0,
      oficio = false,
      guarda = false;
    const vi = vistaOf(this.sim);
    for (let k = 0; k < g.tiles.length; k++) {
      const t = g.tiles[k];
      const o = this.byPos.get(t);
      if (o && o === this.tall) oficio = true;
      else if (o && o !== this.hog && o.camas.includes(t)) camas++;
      const ob = vi?.objetoEn(t);
      if (ob && (ob.t === OBJ_ESTANTES || ob.t === OBJ_VASIJAS)) guarda = true;
    }
    return { camas, oficio, guarda, fuego: g.fuego };
  }

  /**
   * ¿El destino del cuarto de `i` no pide una obra de tipo `tipo`? (regla 2: en un cuarto con destino solo ponen lo
   * que el destino pide). Camas solo en el de dormir (las de curar y aislar llegan con E1 y E4), el rincón de oficio
   * en el de trabajar y la hoguera en el de comer. Sin destino, false.
   */
  private vedaDestino(tipo: ObraTipo, i: number): boolean {
    const zh = this.zonasHook;
    if (zh === null) return false;
    const d = zh.destino(i);
    if (d === null) return false;
    if (tipo === ObraTipo.Tallado) return d !== "trabajar";
    if (tipo === ObraTipo.Hoguera) return d !== "comer";
    return d !== "dormir";
  }

  /**
   * Primera casilla de la obra en una zona vedada del jugador (como una marca: también la hecha se va) o, si todavía no
   * está hecha, en un cuarto con otro destino (lo hecho se queda: el destino no desarma camas tendidas), o -1.
   */
  private pisadaZonas(o: Obra): number {
    const zh = this.zonasHook!;
    const dest = o.estado !== ObraEstado.Hecha;
    for (let k = 0; k < o.celdas.length; k++) if (zh.veda(o.celdas[k]) || (dest && this.vedaDestino(o.tipo, o.celdas[k]))) return o.celdas[k];
    for (let k = 0; k < o.camas.length; k++) if (zh.veda(o.camas[k]) || (dest && this.vedaDestino(o.tipo, o.camas[k]))) return o.camas[k];
    if (!o.celdas.length && !o.camas.length && (zh.veda(o.pos) || (dest && this.vedaDestino(o.tipo, o.pos)))) return o.pos;
    return -1;
  }

  /**
   * Z1: el jugador puso una zona donde no se pone nada solo (o le dio otro destino a un cuarto): se desarman las obras
   * solas que quedaron pisadas (las hechas quedan: lo cavado es hueco y la cama tendida sigue). Devuelve cuántas.
   */
  desarmarPisadas(): number {
    let n = 0;
    for (const o of [...this.obras, ...(this.tall ? [this.tall] : []), ...(this.hog ? [this.hog] : [])]) {
      if (this.pisada(o) < 0) continue;
      this.quitarObra(o);
      n++;
    }
    if (n) this.version++;
    return n;
  }

  /**
   * Cadenas (src/core/caos, D1): el fuego llegó a la cama de la casilla `pos` (un jergón hecho). Lo quema: deshace la
   * obra sin devolver sus tallos (ardieron). Devuelve el dueño (persona o −1), o null si ahí no había jergón.
   */
  quemar(pos: number): number | null {
    for (const o of this.obras) {
      if (o.tipo !== ObraTipo.Jergon || o.estado !== ObraEstado.Hecha || (o.pos !== pos && !o.camas.includes(pos))) continue;
      o.tallos = 0;
      const dueno = o.dueno;
      this.quitarObra(o);
      this.version++;
      return dueno;
    }
    return null;
  }

  /** Cadenas (D1): las casillas de cama de los jergones hechos (en orden de obra). */
  camasHechas(out: number[] = []): number[] {
    for (const o of this.obras) if (o.tipo === ObraTipo.Jergon && o.estado === ObraEstado.Hecha) for (const c of o.camas.length ? o.camas : [o.pos]) out.push(c);
    return out;
  }
}

/** Z1 (src/core/zonas/index.ts): lo que las obras leen de las zonas del jugador. */
export interface ZonasObras {
  /** ¿La casilla está en una zona del jugador donde no se pone nada solo (Aquí no, No pasar, Huerto)? */
  veda(i: number): boolean;
  /** ¿La casilla está en una zona Aquí no del jugador? */
  noAquiEn(i: number): boolean;
  /** El destino del cuarto de la casilla (null: ninguno). */
  destino(i: number): Destino | null;
  /** "No aquí" / "Permitir" de una obra: el rectángulo entra a la zona Aquí no (on) o sale de ella. false si no cupo. */
  noAqui(z: number, x0: number, y0: number, x1: number, y1: number, on: boolean): boolean;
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
  if (!o || typeof o !== "object" || (o.v !== 1 && o.v !== 2 && o.v !== OBRAS_FORMAT && o.v !== OBRAS_FORMAT_CASAS)) throw new Error("bloque de obras inválido");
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
    asiNo: arr(o.asiNo),
    lejos: arr(o.lejos),
    lejosF: arr(o.lejosF),
    sala: arr(o.sala),
    salaQuien: arr(o.salaQuien),
    salaHoy: arr(o.salaHoy),
    hog: Array.isArray(o.hog) ? o.hog : null,
    hogCard: num(o.hogCard, -1),
    hogNo: num(o.hogNo, 0),
    hogNoches: arr(o.hogNoches),
    hogDia: num(o.hogDia, -1),
    primera: num(o.primera, -1),
    cp: arr(o.cp),
    cm: arr(o.cm),
    cj: arr(o.cj),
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
      const herr = stoneAgeSystemOf(sim)?.herr;
      const sa = stoneAgeOf(sim);
      const before = herr ? herr.hechas() : sa ? sa.tools : 0;
      done(id, t, a);
      if (herr ? herr.hechas() > before : sa && sa.tools > before) ob.tallo(a, t);
    };
  }
  // El trabajo de tallar en el rincón es de su dueño: si lo suelta (comer, dormir, una orden), se borra en el acto, así
  // nadie más lo toma entre dos pasadas de `tallar` (fase 6a-2).
  const jobs = st.jobs;
  const unclaim = jobs.unclaim;
  jobs.unclaim = function (id: number): void {
    unclaim.call(this, id);
    const t = ob.tall;
    if (t && jobs.kind[id] === JOB_CARVE && jobs.target[id] === t.pos) jobs.remove(id);
  };
  const sys = stoneAgeSystemOf(sim);
  if (sys) {
    sys.carveSpot = () => ob.carveSpot();
    sys.emberLight = (hp) => ob.luzBrasa(hp);
    sys.casaAbrigo = (i) => ob.abrigoEn(i);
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
    else if (c.act === "asino") ob.asiNoPoner(c.pos);
    else if (c.act === "solos") {
      const o = ob.obraAt(c.pos);
      if (o) ob.asiNoQuitar(o.tipo);
      else if (typeof c.to === "number") ob.asiNoQuitar(c.to); // desde el ajuste: `to` es el tipo
      else ob.cavaHook?.asiNo(c.pos, false); // la colonia cava (cava.ts): la sala vuelve a hacerse sola
    }
  });
  // La vuelta del día en OB_SLICES tajadas (censo, reparto al alba, deseos, búsqueda y crear) y la validación.
  sim.addSystem({ name: "obras", period: OB_PERIOD, offset: OB_T0 % OB_PERIOD, run: () => ob.tajada(sim.tick) });
  // El rincón de tallado es de quien lo pidió: su trabajo se le da a él antes que al reparto general.
  sim.addSystem({ name: "obras-tallar", period: 5, offset: 3, run: () => ob.tallar() });
  sim.addSystem({ name: "obras-validar", period: OBRAS_VALIDAR_PERIOD, offset: 21, run: () => ob.validar() });
  sim.saveHooks.set(OBRAS_BLOB, () => ob.serialize());
  return ob;
}

// ------------------------------------------------------------------ fase 9, tramo 9b: necesidades de defensa
// La defensa (src/core/defensa) entra al planificador con la regla de siempre (cimiento 13): necesidad medible (una
// amenaza a la vista) y causa dicha, fantasma antes, Quitar y No aquí. Estas dos funciones son las que comparte con
// las obras solas: dónde no se pone nada y cuánto hacen solos.

/** ¿Se puede poner sola una obra de defensa en `i`? null si sí; si no, la causa (13b: lo del jugador, el agua). */
export function sitioDefensa(sim: Sim, i: number): string | null {
  const m = sim.map;
  if (i < 0 || i >= m.size) return ZONA_PROHIBIDA;
  const ob = obrasOf(sim);
  if (ob?.zonaProhibida(i)) return ZONA_PROHIBIDA;
  if (m.marks[i] !== Mark.None) return "Hay algo marcado ahí.";
  if (m.tiles[i] !== Tile.Open) return "Hace falta suelo libre.";
  if (ob?.obraAt(i) || vistaOf(sim)?.ocupa(i)) return "Ya hay algo ahí.";
  const x = m.xOf(i),
    y = m.yOf(i),
    z = m.zOf(i);
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      if (!m.inBounds(x + dx, y + dy, z)) continue;
      if (m.tiles[m.idx(x + dx, y + dy, z)] === Tile.Water) return "Junto al agua, no.";
    }
  return null;
}

/** Con "¿Cuánto hacen solos?" en Preguntan, lo que la defensa haría sola también se pide con carta. */
export function defensaPide(sim: Sim): boolean {
  return (obrasOf(sim)?.autonomia ?? Autonomia.Basico) === Autonomia.Preguntan;
}

/** Lo que las obras preguntan a la colonia que cava (cava.ts): sus salas viven allá; aquí solo la tarjeta y el veto. */
export interface CavaObras {
  info(pos: number): ObraInfo | null;
  quitar(pos: number): boolean;
  si(pos: number): boolean;
  /** "Así no" (on) o "Que lo hagan solos" (off) del tipo de sala de la casilla. */
  asiNo(pos: number, on: boolean): boolean;
  /** "No aquí" sobre la casilla: deja la sala que había (true si había una). */
  noAqui(pos: number): boolean;
  /** El fantasma de lo que van a cavar en el nivel z: [x, y, 0, estado]… (forma 0: hueco). */
  nivel(z: number, out: number[]): void;
  enMarcha(): number;
  /** CAVA-02: Mover la sala de la casilla a donde cabe con `to` adentro (la barra dice por qué si no cabe). */
  mover(pos: number, to: number): boolean;
  /**
   * ¿El hueco `celdas` que sale del suelo `g` junta con una sala de la colonia más de 24 casillas de suelo? (decisión
   * "Lo que se cava junto a una sala no la agranda", 2026-12-25; `Cava.juntaDeMas`). Sin cava, nunca.
   */
  juntaDeMas?(g: number, celdas: readonly number[]): boolean;
}
