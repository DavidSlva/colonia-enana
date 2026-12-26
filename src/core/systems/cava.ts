/**
 * La colonia baja y abre sus salas (pedido de David del 2026-12-24: "siento que los aldeanos no toman la iniciativa
 * solos de comenzar a construir en un nivel abajo cuando por ejemplo estamos arriba al iniciar partida nueva, debo
 * construir yo escaleras para que inicien?"; eligió "Sí, que excaven solos"). Decisión "La colonia baja y abre sus
 * salas" en docs/decisiones.md; ficha 16 de "Construcción: lo hacen ellos, decides tú" en docs/diseno.md; cimiento 13.
 *
 *  - QUÉ CAVA: la BAJADA (una escalera de la superficie, o del nivel de las salas, al de abajo) y las SALAS del plano
 *    (systems/plano.ts): dormitorio, despensa, taller y cuarto de curar cuando la enfermería lo pide; más dormitorios a
 *    medida que crece la gente y, si el nivel ya no da más salas secas, otra bajada. Una sala es un rectángulo chico
 *    (3 × 3 a 5 × 3) con una sola puerta y roca alrededor, pegado a lo ya cavado y alcanzable.
 *  - NECESIDAD Y CAUSA (13a): la bajada y el primer dormitorio, cuando la gente duerme a la intemperie; la despensa,
 *    cuando hay comida al raso; el taller, cuando tallan al borde del fuego; curar, cuando el plano lo pide; más
 *    dormitorios, cuando alguien duerme arriba y el de abajo está lleno. Cada una dice su causa en la barra.
 *  - SE VE ANTES (13c): la sala nace como FANTASMA (lo punteado, `nivel` → `Obras.nivel`) un día antes de picar, con su
 *    línea "Vamos a abrir el dormitorio aquí: …". La tarjeta (`Obras.info` → `info`) dice por qué y ahí, con
 *    ✕ Quitar, ⊘ No aquí y Así no.
 *  - NO ROMPE NADA (13b): nunca donde hay una marca o zona tuya (Aquí no, No pasar, Huerto, el No aquí de las obras),
 *    lo pulido, un muro o una losa, una obra, ni con agua a 2 casillas, encima o un acuífero al lado; las salas son
 *    chicas y con roca alrededor (sin vanos anchos que se derrumben). Lo que el jugador marca encima la desarma.
 *  - LO TUYO VA PRIMERO: picar es poner marcas de Excavar o Escalera (las de siempre, así todo lo demás —trabajos,
 *    oficio, avisos— es lo de siempre), pero de a una o dos, solo cuando no hay excavaciones tuyas pendientes y nunca
 *    con hambre o sed: la comida y el agua van primero.
 *  - EL AJUSTE (13e, "¿Cuánto hacen solos?"): Preguntan todo = solo la bajada, las salas esperan tu sí; Lo básico solos
 *    (de fábrica) = la bajada y las salas del plano, de a una; Hacen mucho = de a dos y dormitorios más grandes.
 *  - LA MUDANZA (13d): con el dormitorio abierto, hasta tres jergones de arriba por día bajan a él (Obras.mudarJergon):
 *    quien dormía ahí lo sigue teniendo; el motivo se dice en la barra.
 *
 *  - CAVA-02 y CAVA-03 (ficha 16b, 2026-12-24): MOVER una sala que no empezaron a picar (`probarMover` dice si cabe y
 *    qué bloquea, sin cambiar nada; `mover` la pone ahí), el COMEDOR (ayer comieron todos donde los agarró el hambre:
 *    con hambre bajan a comer ahí, `irAComer`, y comer ahí alegra, `comio`) y el CEMENTERIO cavado (hay tumbas al raso
 *    o un muerto sin sepultura: el entierro va allá, `tumbaEn`, y la tumba es cavada, no el montículo).
 *
 *  - COLUMNAS (autonomía, tramo 2; decisión "Columnas que sostienen"): el tope CONEXA_MAX (24) ya deja sus salas sin
 *    vano sin apoyo (hace falta un cuadro de 5 × 5 de suelo para que una casilla quede a más de 2 pasos de toda pared:
 *    systems/columnas.ts). Si igual hay un vano cerca de la bajada (lo cavaste tú, una caverna) de COLUMNAS_DESDE o
 *    más, la colonia pone COLUMNAS (`SalaTipo.Columnas`): fantasma un día (forma 10 de `Obras.nivel`), causa, ✕ Quitar,
 *    ⊘ No aquí, Así no; se levantan con `construirOf(sim).ponerColumna` (la marca de muro de siempre, con piedra que
 *    sobre). `vanoSala` es el gancho puro que el motor de obras usará para saber cuánto vano deja una sala nueva.
 *
 * COSTO (cimiento 7): una pasada por día (sistema "cava") que mira una ventana de 25 × 25 casillas alrededor de la
 * bajada y una validación cada CAVA_VALIDAR ticks que recorre solo las celdas de las salas abiertas y los trabajos
 * de excavar. Nada del tamaño del mapa. Estado en el bloque "cava" (JSON, FORMAT 1), que entra en stateHash. Sin azar:
 * orden fijo y empates por índice. Guardar y seguir es igual a no guardar: solo cambia en sus sistemas y sus órdenes.
 */
import { Activity, Tier } from "../agents";
import { Mark, Tile, TILE_INFO } from "../map";
import type { Sim } from "../sim";
import type { PathFinder } from "../path";
import type { SystemsState } from "./state";
import { TICKS_PER_DAY } from "../calendar";
import { FANTASMA_TICKS, VETO_TICKS } from "./tuning";
import { obrasOf, ObraEstado, type ObraInfo } from "./obras";
import { planoOf } from "./plano";
import { stoneAgeOf } from "./stoneage";
import { aguaOf } from "./agua";
import { construirOf } from "./construir";
import { vistaOf, OBJ_TUMBA, OBJ_PIEDRA } from "./vista";
import { sitioOf } from "./sitio";
import { releaseJob, cancelJob } from "./jobs";
import { CAMA_NODOS, CAVA_FOOD_MARGIN, HUNT_FOOD_DAYS, TUYA_SIN_LLEGAR_TICKS } from "./tuning";
import { forageTargetDays } from "./forage";
import { climateOf } from "./clima";
import { aguaCerca, pctHuertoAnio } from "./sitio-huerto";
import { dateOf } from "../calendar";
import { Alcance, REACH_CHECK_PERIOD } from "./reach";
import { NUM_SKILLS, skillOfMark } from "./worktypes";
import { zonasOf } from "../zonas";
import { HechoTipo } from "../cronica/api";
import { Autonomia, ObraTipo } from "../../content/obras";
import { SalaTipo, SalaRegla, SALA_NOMBRE, SALA_PLANO, SALA_REGLA, CAVA, CAVA2, CAVA3, CAVA_COL, CAVA_TUYAS } from "../../content/cava";
import { CANTERA_ZONA, type PorCantera } from "../../content/zonas";
import { columnasPara, vanoDe, type Rejilla, type Vano } from "./columnas";
import { MURO_COST } from "./tuning";

export const CAVA_BLOB = "cava";
/**
 * FORMAT 2 (CAVA-03): suma las comidas de hoy y de ayer y los intentos de ir a comer. FORMAT 3 (autonomía, tramo 1):
 * suma las marcas tuyas que nadie alcanza (desde cuándo) y cuántas tuyas alcanzables piden manos. El 1 y el 2 cargan.
 */
const FORMAT = 3;
/** Hora del día de la pasada (después de la del plano, tick 150). */
const CAVA_TICK = 170;
/** Cada cuánto se miran las salas abiertas (validez, marcas, fin). */
export const CAVA_VALIDAR = 50;
/** Radio de la ventana de salas alrededor de la bajada (en su nivel). */
const RADIO_SALAS = 12;
/** La bajada, a esta distancia (Chebyshev) del núcleo o del pie anterior. */
const BAJADA_MIN = 2;
const BAJADA_MAX = 8;
const BAJADA_IDEAL = 3;
/** Tope de salas en la lista (una señal de diseño, no del jugador). */
const SALAS_MAX = 48;
/** Jergones que bajan por día al dormitorio. */
const MUDA_DIA = 3;
/**
 * Tope de suelo conexo (sin escaleras) que puede quedar junto en un nivel con una sala nueva: bajo los 25 de la pista
 * del derrumbe y los 30 del suceso (`sala_mayor`, `events/metrics.ts`). Las salas de la colonia nunca juntan una "sala
 * grande": la que no cabe sale de la escalera (que parte) o de una bajada nueva.
 */
const CONEXA_MAX = 24;
/** Columnas: un vano sin apoyo de esto o más cerca de la bajada (bajo los 30 del derrumbe) las pide. */
const COLUMNAS_DESDE = 20;
/** Radio de la ventana donde se mira el vano (alrededor del pie de la bajada, en su nivel). */
const RADIO_VANO = 16;
/** Columnas por vez (si no alcanza, al día siguiente se piden más). */
const COLUMNAS_MAX = 6;

/** Autonomía, tramo 6: largo de la galería de exploración (si no cabe, se prueba más corta). */
export const GALERIA_LARGO = 16;
const GALERIA_LARGOS = [GALERIA_LARGO, 12, 8];
/** Largo (hacia adentro desde la puerta) y ancho de cada sala; con "Hacen mucho", el dormitorio crece. */
const MEDIDA: Readonly<Record<number, readonly [number, number]>> = {
  [SalaTipo.Dormir]: [4, 3],
  [SalaTipo.Despensa]: [3, 3],
  [SalaTipo.Taller]: [4, 3],
  [SalaTipo.Curar]: [3, 3],
  [SalaTipo.Comedor]: [4, 3],
  [SalaTipo.Cementerio]: [3, 3],
  // Autonomía, tramo 3: 12 casillas de huerto; la cantera, 12 de roca y su puerta (cabe donde cabe una sala chica).
  [SalaTipo.Huerto]: [4, 3],
  [SalaTipo.Cantera]: [4, 3],
  // Autonomía, tramo 6 (systems/obras-grandes.ts): la Gran Sala y la galería de exploración.
  [SalaTipo.GranSala]: [9, 7],
  [SalaTipo.Galeria]: [GALERIA_LARGO, 1],
  // Autonomía, tramo 7: el templo de Máxima libertad (vano de 3 casillas con roca alrededor).
  [SalaTipo.Templo]: [7, 5],
};
/** Autonomía, tramo 6: lo que la cava pide por la obra larga no mira el tope de 24 juntas sino el vano (o no lo deja). */
const DE_OBRA: ReadonlySet<number> = new Set([SalaTipo.GranSala, SalaTipo.Galeria, SalaTipo.Templo]);
/** Autonomía, tramo 3: lo que sirve para comer sigue picándose con hambre (la sala del huerto, su bajada, la cantera). */
const CANTERA_CHICA: readonly [number, number] = [3, 3];
/** Autonomía, tramo 7: la cantera de Máxima libertad (24 de roca: sin vano con su anillo). */
const CANTERA_LIBRE: readonly [number, number] = [6, 4];
/** Autonomía, tramo 7: marcas a la vez en esas salas, en Máxima libertad. */
const MARCAS_LIBRE = 5;
/** Zona de cantera: casillas de una cantera en tu zona como mucho (las de la sala de siempre más su puerta). */
const CANTERA_ZONA_MAX = 13;
/** Trabajo diario (David, 25 dic: "dos canteras a la vez"): canteras abiertas a la vez desde "Hacen mucho". */
export const CANTERAS_MAX = 2;
/** La segunda cantera abre solo si llega a la cantera chica (3 × 3); si no, la roca que queda espera a la próxima. */
const CANTERA_SEGUNDA_MIN = 9;
const PARA_COMER: ReadonlySet<number> = new Set([SalaTipo.Huerto, SalaTipo.Cantera]);

/**
 * Autonomía, tramo 3 (systems/autonomia.ts decide; la cava ejecuta): la sala que la colonia pide por lo que falta, con
 * su causa. `z` > 0: el nivel más alto donde la quiere (si el pie está más arriba, primero bajan con `causaBajada`).
 * `puesta` se llama con las casillas de la sala cuando el fantasma se pone.
 */
export interface PedidoSala {
  t: SalaTipo;
  causa: string;
  z: number;
  causaBajada?: string;
  puesta?: (casillas: number) => void;
  /** Si hay que bajar y el nivel no tiene suelo de donde salga la bajada: lo que se cava antes ahí (la cantera). */
  antes?: () => PedidoSala | null;
  /** Autonomía, tramo 6: la sala puesta (su id y sus casillas), para quien la pidió (el motor de obras). */
  sala?: (id: number, celdas: readonly number[]) => void;
}
/**
 * Zona de cantera (zonas/cantera.ts; decisión "Zona de cantera" del 2026-12-25): lo que la cava le dice al módulo de la
 * zona. `aviso(por)`: la zona no da (con su causa) o, con null, la zona dio o no hay zona; `puesta()`: abrieron una
 * cantera en la zona.
 */
export interface CanteraZonaHook {
  aviso(por: PorCantera | null): void;
  puesta(): void;
  /** El aviso de hoy en palabras (la nota de la fila Materiales), o null. */
  avisoTexto(): string | null;
}
/**
 * Autonomía, tramo 4: las filas de la hoja "Lo que falta" (decisión "Autonomía, tramo 4" en docs/decisiones.md). Cada
 * sala que la cava abre va a una sola fila; Parar la deja quieta y Primero adelanta lo que pide la fila.
 */
// Autonomía, tramo 6: "obra" es la obra larga (systems/obras-grandes.ts): sus salas y sus marcas.
export type FilaId = "comer" | "beber" | "dormir" | "piedra" | "defensa" | "crecer" | "cuidar" | "obra" | "equipar";
/** La fila de una sala (o de lo que se pide): la bajada según por qué se abre. */
export function filaDeSala(t: SalaTipo, r1: SalaRegla = SalaRegla.Ninguna, r2: SalaRegla = SalaRegla.Ninguna): FilaId {
  switch (t) {
    case SalaTipo.Huerto:
    case SalaTipo.Despensa:
    case SalaTipo.Comedor:
      return "comer";
    case SalaTipo.Dormir:
      return "dormir";
    case SalaTipo.Cantera:
    case SalaTipo.Taller:
      return "piedra";
    case SalaTipo.Curar:
    case SalaTipo.Cementerio:
      return "cuidar";
    case SalaTipo.GranSala:
    case SalaTipo.Galeria:
    case SalaTipo.Templo:
      return "obra";
    case SalaTipo.Escalera:
      // La bajada hasta debajo de la roca que hiela es del huerto; la primera (duermen a la intemperie), de dormir.
      return r2 === SalaRegla.SinHelada ? "comer" : r1 === SalaRegla.CercaNucleo ? "dormir" : "crecer";
    default:
      return "crecer";
  }
}

/** CAVA-03: ir a comer al comedor si está a lo sumo a estos pasos; un intento por agente cada COMER_REINTENTO ticks. */
const COMER_PASOS = 40;
const COMER_REINTENTO = 200;
/** Tope de caminos al comedor por tick (como el de las camas). */
const COMER_CAMINOS_TICK = 4;
/** Un comedor más cuando son más que esto por comedor abierto. */
export const COMEDOR_POR = 12;
/** El cementerio, a más de esto (Chebyshev, mismo nivel) de dormitorios, comedores, despensas y cuartos de curar. */
const APARTADO = 4;
/** Lo que pide estar lejos del cementerio. */
const VIVOS: ReadonlySet<number> = new Set([SalaTipo.Dormir, SalaTipo.Comedor, SalaTipo.Despensa, SalaTipo.Curar]);
/** Lo que se recuerda aunque la lista esté llena (sigue sirviendo). */
const SIRVEN: ReadonlySet<number> = new Set([SalaTipo.Escalera, SalaTipo.Comedor, SalaTipo.Cementerio]);
const MEDIDA_MUCHO_DORMIR: readonly [number, number] = [5, 3];

const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];

const enum Estado {
  Fantasma = 0,
  Cavando = 1,
  Hecha = 2,
}

/** Una sala (o una bajada) que la colonia abre sola. */
export interface Sala {
  id: number;
  t: SalaTipo;
  /** Nivel de las celdas (en una bajada, el de arriba). */
  z: number;
  /** Casillas a cavar, en orden (la puerta primero; en una bajada, [arriba, abajo]). */
  celdas: number[];
  estado: Estado;
  /** Tick en que nació y en que se puede empezar a picar. */
  dia: number;
  inicio: number;
  /** 1: espera tu sí (Preguntan todo o Así no). */
  pide: number;
  r1: SalaRegla;
  r2: SalaRegla;
  causa: string;
}

interface SavedBlock {
  v: number;
  salas: unknown[][];
  marcadas: number[];
  vetadas: [number, number][];
  asiNo: number[];
  hitos: number;
  dichos: number;
  nextId: number;
  mudaDia: number;
  arriba: number;
  /** FORMAT 2: comidas al raso hoy y ayer, comidas en el comedor hoy, intentos de ir a comer [agente, tick]. */
  fuera?: number;
  fueraAyer?: number;
  enComedor?: number;
  intentos?: [number, number][];
  /** FORMAT 3: marcas tuyas de excavar que nadie alcanza [casilla, desde el tick] y las tuyas alcanzables. */
  sinLlegar?: [number, number][];
  tuyas?: number;
}

/** Lo que bloquea una sala en un sitio (CAVA2.por). */
type Por = keyof typeof CAVA2.por;
/** La prueba de Mover: si cabe, sus casillas; si no, por qué. */
export interface PruebaMover {
  ok: boolean;
  t: SalaTipo;
  z: number;
  celdas: number[];
  texto: string;
}

const H_BAJADA = 1;
const H_SALA = 2;
const H_COMIDA = 4;
/** Lo que la barra ya dijo (no repetirlo en cada validación). */
const D_PAUSA = 1;
const D_ESPERA = 2;
const D_PIEDRA = 4;

const modules = new WeakMap<Sim, Cava>();

export function cavaOf(sim: Sim): Cava | undefined {
  return modules.get(sim);
}

export class Cava {
  salas: Sala[] = [];
  /** Casillas con una marca puesta por la colonia (no por el jugador). */
  marcadas = new Set<number>();
  /** Casillas de salas quitadas: no se vuelve a cavar ahí hasta el tick. */
  vetadas = new Map<number, number>();
  /** Tipos de sala que pasaste a pedido ("Así no"). */
  asiNo = new Set<number>();
  hitos = 0;
  dichos = 0;
  nextId = 1;
  /** Día de la última mudanza al dormitorio. */
  mudaDia = -1;
  /** Días seguidos con la mayoría durmiendo a la intemperie (la necesidad de la primera bajada). */
  arriba = 0;
  /** CAVA-03: comidas al raso hoy y ayer, comidas en el comedor hoy (la tarjeta), intentos de ir a comer. */
  fuera = 0;
  fueraAyer = 0;
  enComedor = 0;
  intentos = new Map<number, number>();
  /**
   * Autonomía, tramo 1 ("Destrabar"): tus marcas de excavar o escalera que nadie alcanza, con el tick desde el que
   * nadie llega (a los TUYA_SIN_LLEGAR_TICKS se quitan), y cuántas tuyas sí se alcanzan (las manos que piden).
   * Las rehace `revisarTuyas` cada REACH_CHECK_PERIOD ticks; se guardan (lo que frena a la colonia no puede cambiar
   * al cargar).
   */
  sinLlegar = new Map<number, number>();
  tuyas = 0;
  /** Autonomía, tramo 3: lo que pide `systems/autonomia.ts` (sin guardar: sale del estado de hoy al preguntar). */
  pedirSala: (() => PedidoSala | null) | null = null;
  /**
   * Autonomía, tramo 6: lo que pide el motor de obras (systems/obras-grandes.ts) para la obra larga: la Gran Sala o una
   * galería. Va al final, cuando no falta nada más; nunca con lo que espera tu sí.
   */
  pedirObra: (() => PedidoSala | null) | null = null;
  /** Autonomía, tramo 6: ¿espera la obra larga? (sus salas no marcan nuevas casillas mientras tanto) */
  obraEspera: (() => boolean) | null = null;
  /** Autonomía, tramo 4 (los pone systems/autonomia.ts): ¿la fila está parada? ¿en qué lugar la subiste? (Infinity: no) */
  parada: ((f: FilaId) => boolean) | null = null;
  rango: ((f: FilaId) => number) | null = null;
  private canteraChica = false;
  /** Autonomía, tramo 7: se busca la cantera grande de Máxima libertad (6 × 4, por el vano). */
  private canteraGrande = false;
  /** Zona de cantera: el módulo de la zona (lo pone zonas/cantera.ts; sin guardar). */
  canteraZona: CanteraZonaHook | null = null;
  /** Zona de cantera: mientras se elige o se valida una cantera de tu zona, la zona Cantera no veda. */
  private zonaOk = false;
  private largoGaleria = GALERIA_LARGO;
  /** Sube cuando cambia algo que la pantalla dibuja. */
  version = 0;
  private porCelda = new Map<number, Sala>();
  /** Comedores y cementerios abiertos, por casilla (su tarjeta y quién come ahí). */
  private hechaPorCelda = new Map<number, Sala>();
  private comedorCeldas = new Set<number>();
  /** Salas equipadas (systems/salas.ts): toda sala hecha por casilla (las que se equipan y su confort). */
  private todasHechas = new Map<number, Sala>();
  /**
   * Salas equipadas: lo que pasa al comer en un comedor (el ánimo de la mesa) y lo que suma su tarjeta (Tiene, Le
   * falta, Da). Sin el módulo, null.
   */
  comioHook: ((a: number, s: Sala) => void) | null = null;
  salaInfoHook: ((s: Sala) => ObraInfo["sala"] | null) | null = null;
  private camTick = -1;
  private camN = 0;

  constructor(
    private readonly sim: Sim,
    private readonly st: SystemsState,
    private readonly pf: PathFinder,
  ) {}

  // ---------------------------------------------------------------- lectura

  /** Autonomía, tramo 3: ¿hay una sala de tipo `t` puesta y sin terminar? */
  abierta(t: SalaTipo): boolean {
    return this.salas.some((s) => s.t === t && s.estado !== Estado.Hecha);
  }

  /**
   * Trabajo diario (decisión "Trabajo diario: dos canteras y los quehaceres", David, 25 dic): desde "Hacen mucho", hasta
   * CANTERAS_MAX canteras abiertas a la vez (por debajo, una). ¿Ya están todas las que caben?
   */
  canteraLlena(): boolean {
    const max = this.autonomia() >= Autonomia.Mucho ? CANTERAS_MAX : 1;
    let n = 0;
    for (const s of this.salas) if (s.t === SalaTipo.Cantera && s.estado !== Estado.Hecha) n++;
    return n >= max;
  }

  /** Autonomía, tramo 6: en qué va la sala `id` (null si ya no está: la quitaron, se dejó o se olvidó hecha). */
  estadoSala(id: number): "fantasma" | "cavando" | "hecha" | null {
    const s = this.salas.find((x) => x.id === id);
    if (!s) return null;
    return s.estado === Estado.Hecha ? "hecha" : s.estado === Estado.Cavando ? "cavando" : "fantasma";
  }

  /** La sala de la casilla (cualquier celda), o undefined. */
  salaEn(i: number): Sala | undefined {
    return this.porCelda.get(i);
  }

  /** Salas equipadas: la sala hecha de la casilla (cualquier celda), o undefined. */
  hechaEn(i: number): Sala | undefined {
    return this.todasHechas.get(i);
  }

  private reindex(): void {
    this.porCelda.clear();
    this.hechaPorCelda.clear();
    this.comedorCeldas.clear();
    this.todasHechas.clear();
    for (const s of this.salas) {
      if (s.estado === Estado.Hecha && s.t !== SalaTipo.Escalera) for (const c of s.celdas) this.todasHechas.set(c, s);
      if (s.estado !== Estado.Hecha) for (const c of s.celdas) this.porCelda.set(c, s);
      else if (s.t === SalaTipo.Comedor || s.t === SalaTipo.Cementerio)
        for (const c of s.celdas) {
          this.hechaPorCelda.set(c, s);
          if (s.t === SalaTipo.Comedor) this.comedorCeldas.add(c);
        }
    }
    this.version++;
    const ob = obrasOf(this.sim);
    if (ob) ob.version++;
  }

  /** ¿La celda de la sala ya está cavada? (en la bajada: escalera arriba y abajo) */
  private cavada(s: Sala, c: number): boolean {
    const t = this.sim.map.tiles[c];
    if (s.t === SalaTipo.Escalera) return t === Tile.Stair;
    if (s.t === SalaTipo.Columnas) return construirOf(this.sim)?.esColumna(c) ?? false;
    return !TILE_INFO[t].solid;
  }

  /** Las salas abiertas (hechas) de un tipo. */
  hechas(t: SalaTipo): Sala[] {
    return this.salas.filter((s) => s.t === t && s.estado === Estado.Hecha);
  }

  /** Autonomía, tramo 4: la fila de la sala y si está parada. */
  filaDe(s: Sala): FilaId {
    return filaDeSala(s.t, s.r1, s.r2);
  }
  paradaSala(s: Sala): boolean {
    return this.parada !== null && s.estado !== Estado.Hecha && this.parada(this.filaDe(s));
  }
  /** Las salas sin terminar de una fila, en orden. */
  abiertasDe(f: FilaId): Sala[] {
    return this.salas.filter((s) => s.estado !== Estado.Hecha && this.filaDe(s) === f);
  }
  /** Celdas ya cavadas (o columnas en pie) de la sala, y si todavía es fantasma. */
  progreso(s: Sala): { hechas: number; total: number; fantasma: boolean } {
    let hechas = 0;
    for (const c of s.celdas) if (this.cavada(s, c)) hechas++;
    return { hechas, total: s.celdas.length, fantasma: s.estado === Estado.Fantasma };
  }
  /** La primera casilla sin terminar de la sala (o la puerta). */
  primeraSin(s: Sala): number {
    for (const c of s.celdas) if (!this.cavada(s, c)) return c;
    return s.celdas[0];
  }
  /**
   * Parar (tramo 4): borra en el acto las marcas de la colonia que quedan sin cavar en la sala y cancela sus trabajos
   * (quien picaba suelta la herramienta ya). Lo cavado queda; la sala sigue en la lista, quieta.
   */
  private soltarMarcas(s: Sala): boolean {
    const m = this.sim.map;
    const jobs = this.st.jobs;
    let algo = false;
    for (const c of s.celdas) {
      if (!this.marcadas.has(c)) continue;
      this.marcadas.delete(c);
      if (this.cavada(s, c)) continue;
      const mk = m.marks[c];
      if (mk === Mark.Dig || mk === Mark.Stair || (s.t === SalaTipo.Columnas && mk === Mark.Muro)) {
        const id = jobs.jobAt[c];
        if (id >= 0 && jobs.kind[id] === mk) cancelJob(this.sim, this.st, id);
        m.clearMark(c);
      }
      algo = true;
    }
    return algo;
  }
  /** Para todas las salas de la fila (lo llama la orden Parar). */
  pararFila(f: FilaId): void {
    let algo = false;
    for (const s of this.abiertasDe(f)) algo = this.soltarMarcas(s) || algo;
    if (algo) this.reindex();
  }

  /** Lo que se dibuja: el hueco punteado de lo que falta cavar (forma 0 de `Obras.nivel`). */
  nivel(z: number, out: number[]): void {
    const m = this.sim.map;
    for (const s of this.salas) {
      if (s.estado === Estado.Hecha) continue;
      const forma = s.t === SalaTipo.Columnas ? 10 : 0; // 10: la columna punteada (render.ts)
      for (const c of s.celdas) if (m.zOf(c) === z && !this.cavada(s, c)) out.push(m.xOf(c), m.yOf(c), forma, s.estado === Estado.Cavando ? ObraEstado.EnObra : ObraEstado.Fantasma);
    }
  }

  enMarcha(): number {
    let n = 0;
    for (const s of this.salas) if (s.estado !== Estado.Hecha && !s.pide) n++;
    return n;
  }

  /** La tarjeta de la sala de la casilla (la lee `Obras.info`). */
  info(pos: number): ObraInfo | null {
    const s = this.porCelda.get(pos);
    if (!s) return this.infoHecha(pos);
    const T = CAVA.tarjeta;
    let hechas = 0;
    for (const c of s.celdas) if (this.cavada(s, c)) hechas++;
    const espera = s.estado === Estado.Cavando && this.frenada() !== null;
    const col = s.t === SalaTipo.Columnas;
    const sinPiedra = col && s.estado === Estado.Cavando && (construirOf(this.sim)?.piedraParaColumnas() ?? 0) <= 0;
    const cuandoCol = s.estado === Estado.Fantasma ? CAVA_COL.cuandoFantasma : espera ? T.cuandoEspera : sinPiedra ? CAVA_COL.cuandoPiedra(MURO_COST) : CAVA_COL.cuando(hechas, s.celdas.length);
    return {
      nombre: SALA_NOMBRE[s.t] ?? "Sala",
      estado: s.estado === Estado.Fantasma ? "fantasma" : "en obra",
      para: T.para,
      texto: col ? CAVA_COL.texto : T.texto,
      porque: [s.r1, s.r2].filter((r) => r > 0).map((r) => SALA_REGLA[r] ?? ""),
      causa: s.causa,
      cuando: s.pide ? T.cuandoPide : col ? cuandoCol : s.estado === Estado.Fantasma ? T.cuandoFantasma : espera ? T.cuandoEspera : T.cuandoCavando(hechas, s.celdas.length),
      nota: "",
      icono: col ? "🏛" : "⛏",
      cava: true,
      ...(s.pide ? { pide: true } : {}),
      ...(this.movible(s) ? { moverTxt: CAVA2.moverAyuda(s.t) } : {}),
      ...(s.t !== SalaTipo.Escalera ? { asiNo: this.asiNo.has(s.t) ? ("quitar" as const) : ("poner" as const) } : {}),
    };
  }

  // ---------------------------------------------------------------- reglas de sitio

  /**
   * Salas equipadas, parte 2: la tarjeta de un dormitorio, un taller, un cuarto de curar o una despensa ya abiertos (su
   * confort, lo que tiene y lo que le falta). Sin ✕ Quitar: dejar de usarlas es cosa de sus camas y sus objetos.
   */
  private infoEquipada(pos: number): ObraInfo | null {
    const s = this.todasHechas.get(pos);
    const sala = s && this.salaInfoHook ? this.salaInfoHook(s) : null;
    if (!s || !sala) return null;
    return {
      nombre: SALA_NOMBRE[s.t] ?? "Sala",
      estado: "hecha",
      para: CAVA.tarjeta.para,
      texto: CAVA2.textoEquipada,
      porque: [s.r1, s.r2].filter((r) => r > 0).map((r) => SALA_REGLA[r] ?? ""),
      causa: s.causa,
      cuando: "",
      nota: "",
      icono: "🪑",
      cava: true,
      sinQuitar: true,
      sala,
    };
  }

  /** La tarjeta de un comedor o un cementerio ya abiertos (su uso de hoy, ✕ Quitar y ⊘ No aquí). */
  private infoHecha(pos: number): ObraInfo | null {
    const s = this.hechaPorCelda.get(pos);
    if (!s) return this.infoEquipada(pos);
    const cem = s.t === SalaTipo.Cementerio;
    let tumbas = 0;
    if (cem) {
      const vi = vistaOf(this.sim);
      for (const c of s.celdas) {
        const o = vi?.objetoEn(c);
        if (o && (o.t === OBJ_TUMBA || o.t === OBJ_PIEDRA)) tumbas++;
      }
    }
    return {
      nombre: SALA_NOMBRE[s.t] ?? "Sala",
      estado: "hecha",
      para: CAVA.tarjeta.para,
      texto: CAVA2.textoHecha,
      porque: [s.r1, s.r2].filter((r) => r > 0).map((r) => SALA_REGLA[r] ?? ""),
      causa: s.causa,
      cuando: cem ? CAVA2.cementerioHoy(tumbas, s.celdas.length - 1) : CAVA2.comedorHoy(this.enComedor),
      nota: "",
      icono: cem ? "⚱" : "🍲",
      cava: true,
      ...(!cem && this.salaInfoHook ? { sala: this.salaInfoHook(s) ?? undefined } : {}),
    };
  }

  /** ¿Se puede mover? Una sala (no la bajada) que todavía no empezaron a picar. */
  movible(s: Sala): boolean {
    if (s.t === SalaTipo.Escalera || s.t === SalaTipo.Columnas || s.estado === Estado.Hecha) return false;
    for (const c of s.celdas) if (this.cavada(s, c)) return false;
    return true;
  }

  // ---------------------------------------------------------------- reglas de sitio

  /**
   * ¿Lo puso o lo vedó el jugador (o es de otra obra)? Qué, en palabras (null: nada). `conVeto`: también lo quitado hace
   * poco (Mover lo pide el jugador: su veto no lo frena).
   */
  private vedadoPor(i: number, conVeto = true): Por | null {
    const sim = this.sim;
    const m = sim.map;
    const mk = m.marks[i];
    if (mk !== Mark.None && !this.marcadas.has(i)) return "tuyo";
    if (conVeto) {
      const v = this.vetadas.get(i);
      if (v !== undefined && v > sim.tick) return "tuyo";
    }
    const ob = obrasOf(sim);
    if (ob) {
      if (ob.zonaProhibida(i) !== null) return "tuyo";
      if (ob.obraAt(i)) return "obra";
    }
    const zk = zonasOf(sim)?.zonaEn(i) ?? null;
    if (zk === "noaqui" || zk === "nopasar" || zk === "huerto") return "tuyo";
    // Zona de cantera: ahí solo se pica la cantera de la zona (las demás salas no entran).
    if (zk === "cantera" && !this.zonaOk) return "tuyo";
    const co = construirOf(sim);
    if (co && (co.pulida(i) || co.esMuro(i) || co.losa(i))) return "pulido";
    if (vistaOf(sim)?.ocupa(i)) return "obra";
    return null;
  }

  private vedado(i: number): boolean {
    return this.vedadoPor(i) !== null;
  }

  /** ¿Hay agua a 2 casillas en su nivel, encima (o encima al lado) o un riesgo de filtración? (13b: nunca hacia el agua) */
  private mojada(i: number): boolean {
    const m = this.sim.map;
    const W = m.w,
      H = m.h,
      plane = W * H;
    const z = Math.floor(i / plane),
      x = i % W,
      y = Math.floor((i % plane) / W);
    const tiles = m.tiles;
    for (let yy = Math.max(0, y - 2); yy <= Math.min(H - 1, y + 2); yy++)
      for (let xx = Math.max(0, x - 2); xx <= Math.min(W - 1, x + 2); xx++) if (tiles[z * plane + yy * W + xx] === Tile.Water) return true;
    if (z > 0)
      for (let yy = Math.max(0, y - 1); yy <= Math.min(H - 1, y + 1); yy++)
        for (let xx = Math.max(0, x - 1); xx <= Math.min(W - 1, x + 1); xx++) if (tiles[(z - 1) * plane + yy * W + xx] === Tile.Water) return true;
    return false;
  }

  /** ¿Por qué no se puede cavar la celda para una sala? (roca, tierra o mena, libre y seca; null: se puede) `excl`: sus celdas valen. */
  private porNo(i: number, excl: Sala | null = null, conVeto = true): Por | null {
    const t = this.sim.map.tiles[i];
    if (t !== Tile.Rock && t !== Tile.Soil && t !== Tile.Ore) return "roca";
    const otra = this.porCelda.get(i);
    if (otra && otra !== excl) return "otra";
    if (this.st.jobs.jobAt[i] >= 0 && !(otra && this.marcadas.has(i))) return "tuyo";
    const v = this.vedadoPor(i, conVeto);
    if (v) return v;
    return this.mojada(i) ? "agua" : null;
  }

  /** Zona de cantera: ¿la casilla es de una cantera abierta en tu zona? (zonas/cantera.ts lleva su piedra) */
  deZona(i: number): boolean {
    const s = this.porCelda.get(i);
    return !!s && s.t === SalaTipo.Cantera && s.r1 === SalaRegla.Zona;
  }

  /**
   * Zona de cantera (decisión "Zona de cantera" del 2026-12-25): las casillas de la próxima cantera dentro de tus zonas
   * de cantera (roca sana, libre, seca y sin nada tuyo, desde la roca que alguien alcanza desde `pie`, la más cercana
   * primero; bajo tierra, sin dejar un vano que pida columnas), o por qué ninguna da. null: no hay zona de cantera.
   * No cambia nada. Costo: las casillas de las zonas de cantera, una vez por pedido (a lo sumo uno por día).
   */
  salaEnZona(pie: number): { celdas: number[] } | { por: PorCantera } | null {
    const zonas = zonasOf(this.sim)?.canteras() ?? [];
    if (!zonas.length) return null;
    const m = this.sim.map;
    const W = m.w,
      H = m.h,
      plane = W * H;
    // Si ninguna da, se dice la causa más útil: el agua, el camino, el techo y, al final, que se agotó.
    const peso: Record<PorCantera, number> = { agotada: 0, techo: 1, camino: 2, agua: 3 };
    let peor: PorCantera = "agotada";
    const px = pie >= 0 ? pie % W : 0,
      py = pie >= 0 ? Math.floor((pie % plane) / W) : 0,
      pz = pie >= 0 ? Math.floor(pie / plane) : 0;
    this.zonaOk = true;
    try {
      for (const zo of zonas) {
        const z = zo.z;
        const libres = new Set<number>();
        let mojadas = 0;
        for (const r of zo.rects)
          for (let y = r.y0; y <= r.y1; y++)
            for (let x = r.x0; x <= r.x1; x++) {
              const i = z * plane + y * W + x;
              if (m.tiles[i] !== Tile.Rock || libres.has(i)) continue; // el suelo blando y la mena no dan piedra
              const p = this.porNo(i);
              if (p === null) libres.add(i);
              else if (p === "agua") mojadas++;
            }
        let por: PorCantera;
        if (!libres.size) por = mojadas > 0 ? "agua" : "agotada";
        else {
          // Por dónde se entra: la roca que alguien alcanza (suelo caminable al lado, conectado con la bajada), la más
          // cercana primero.
          const bordes: [number, number][] = [];
          for (const i of libres) {
            const x = i % W,
              y = Math.floor((i % plane) / W);
            let llega = false;
            for (let d = 0; d < 4 && !llega; d++) {
              const xx = x + DX[d],
                yy = y + DY[d];
              if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
              const j = i + DX[d] + DY[d] * W;
              llega = m.walkable(j) && pie >= 0 && this.pf.reachable(pie, j);
            }
            if (llega) bordes.push([Math.max(Math.abs(x - px), Math.abs(y - py)) + 4 * Math.abs(z - pz), i]);
          }
          if (!bordes.length) por = mojadas > 0 ? "agua" : "camino";
          else {
            // Desde la entrada más cercana, la roca libre de la zona en 4 direcciones (orden fijo); si ese trozo se
            // acaba (piedras sueltas en la superficie), sigue desde la entrada siguiente, hasta lo de una cantera.
            bordes.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
            const celdas: number[] = [];
            const visto = new Set<number>();
            for (let e = 0; e < bordes.length && celdas.length < CANTERA_ZONA_MAX; e++) {
              const ini = bordes[e][1];
              if (visto.has(ini)) continue;
              visto.add(ini);
              const desde = celdas.length;
              celdas.push(ini);
              for (let h = desde; h < celdas.length && celdas.length < CANTERA_ZONA_MAX; h++) {
                const i = celdas[h];
                for (let d = 0; d < 4 && celdas.length < CANTERA_ZONA_MAX; d++) {
                  const x = (i % W) + DX[d],
                    y = Math.floor((i % plane) / W) + DY[d];
                  if (x < 0 || y < 0 || x >= W || y >= H) continue;
                  const j = i + DX[d] + DY[d] * W;
                  if (visto.has(j) || !libres.has(j)) continue;
                  visto.add(j);
                  celdas.push(j);
                }
              }
            }
            // Bajo tierra, nunca un vano que pida columnas (el derrumbe mira el vano): lo último se deja.
            if (z > 0) while (celdas.length && this.vanoSala(celdas).mayor >= COLUMNAS_DESDE) celdas.pop();
            if (celdas.length) return { celdas };
            por = "techo";
          }
        }
        if (peso[por] > peso[peor]) peor = por;
      }
    } finally {
      this.zonaOk = false;
    }
    return { por: peor };
  }

  /** ¿Se puede cavar la celda para una sala? */
  private cavable(i: number): boolean {
    return this.porNo(i) === null;
  }

  /** Largo y ancho de la sala de tipo `t`. */
  private medida(t: SalaTipo, mucho: boolean): readonly [number, number] {
    if (t === SalaTipo.Cantera && this.canteraChica) return CANTERA_CHICA;
    // Autonomía, tramo 7: en Máxima libertad la cantera va por el vano (no por las 24 juntas): sale más grande.
    if (t === SalaTipo.Cantera && this.canteraGrande) return CANTERA_LIBRE;
    if (t === SalaTipo.Galeria) return [this.largoGaleria, 1];
    return t === SalaTipo.Dormir && mucho ? MEDIDA_MUCHO_DORMIR : MEDIDA[t];
  }

  /**
   * El rectángulo de una sala desde el suelo (x, y) de su nivel z hacia la dirección d con el corrimiento `off`: deja en
   * `out` la puerta y las casillas de adentro, en orden, y devuelve lo que bloquea (null: cabe). Comprueba la sala y
   * su anillo de roca (una sola puerta; sin hongos, que se recolectan y abren un hueco).
   */
  private rect(z: number, x: number, y: number, d: number, off: number, L: number, A: number, out: number[], excl: Sala | null, conVeto: boolean): Por | null {
    const m = this.sim.map;
    const W = m.w,
      H = m.h,
      plane = W * H;
    const dx = DX[d],
      dy = DY[d];
    const qx = -dy,
      qy = dx;
    out.length = 0;
    const door = z * plane + (y + dy) * W + (x + dx);
    const pd = this.porNo(door, excl, conVeto);
    if (pd) return pd;
    out.push(door);
    for (let k = 0; k <= L + 1; k++)
      for (let j = off - 1; j <= off + A; j++) {
        const xx = x + dx * (k + 1) + qx * j,
          yy = y + dy * (k + 1) + qy * j;
        if (xx < 1 || yy < 1 || xx >= W - 1 || yy >= H - 1) return "borde";
        if (k === 0 && j === 0) continue; // la puerta
        const i = z * plane + yy * W + xx;
        const dentro = k >= 1 && k <= L && j >= off && j < off + A;
        if (dentro) {
          const p = this.porNo(i, excl, conVeto);
          if (p) return p;
          out.push(i);
        } else {
          const tt = m.tiles[i];
          const otra = this.porCelda.get(i);
          if (!TILE_INFO[tt].solid || tt === Tile.Water || tt === Tile.Fungus || (otra && otra !== excl)) return "anillo";
        }
      }
    return null;
  }

  /** Caja de unas casillas de un nivel: [x0, y0, x1, y1]. */
  private caja(celdas: readonly number[]): [number, number, number, number] {
    const m = this.sim.map;
    let x0 = Infinity,
      y0 = Infinity,
      x1 = -Infinity,
      y1 = -Infinity;
    for (const c of celdas) {
      const x = m.xOf(c),
        y = m.yOf(c);
      if (x < x0) x0 = x;
      if (y < y0) y0 = y;
      if (x > x1) x1 = x;
      if (y > y1) y1 = y;
    }
    return [x0, y0, x1, y1];
  }

  /** CAVA-03: ¿el cementerio queda apartado de lo de los vivos (y lo de los vivos, del cementerio)? */
  private apartado(t: SalaTipo, z: number, celdas: readonly number[], excl: Sala | null): boolean {
    const cem = t === SalaTipo.Cementerio;
    if (!cem && !VIVOS.has(t)) return true;
    const [ax0, ay0, ax1, ay1] = this.caja(celdas);
    for (const o of this.salas) {
      if (o === excl || o.z !== z || (cem ? !VIVOS.has(o.t) : o.t !== SalaTipo.Cementerio)) continue;
      const [bx0, by0, bx1, by1] = this.caja(o.celdas);
      const gx = Math.max(0, bx0 - ax1, ax0 - bx1),
        gy = Math.max(0, by0 - ay1, ay0 - by1);
      if (Math.max(gx, gy) <= APARTADO) return false;
    }
    return true;
  }

  /** Casillas que todavía faltan abrir en el nivel (las salas sin terminar, menos `excl`): cuentan como suelo junto. */
  private pendiente(z: number, excl: Sala | null): number {
    const m = this.sim.map;
    let n = 0;
    for (const s of this.salas) if (s !== excl && s.z === z && s.estado !== Estado.Hecha && s.t !== SalaTipo.Escalera) for (const c of s.celdas) if (m.tiles[c] !== Tile.Open) n++;
    return n;
  }

  /**
   * La mejor sala de tipo `t` pegada a lo cavado alrededor de `pie` (nivel de `pie`), o null. `abierto(i)` dice qué
   * cuenta como suelo de donde sale la puerta (en la primera bajada, el pie todavía es roca).
   */
  private buscarSala(t: SalaTipo, pie: number, abierto: ((i: number) => boolean) | null, mucho: boolean): { celdas: number[]; r1: SalaRegla; r2: SalaRegla } | null {
    if (t === SalaTipo.Galeria) {
      // Autonomía, tramo 6: la galería que no cabe entera sale más corta.
      try {
        for (const L of GALERIA_LARGOS) {
          this.largoGaleria = L;
          const g = this.buscarSala1(t, pie, abierto, mucho);
          if (g) return g;
        }
        return null;
      } finally {
        this.largoGaleria = GALERIA_LARGO;
      }
    }
    // Autonomía, tramo 7: en Máxima libertad, primero la cantera grande por el vano; si no cabe, la de siempre (y la
    // chica): nunca se baja de nivel por la grande.
    // Con hambre o sed, nunca la grande: esas manos van a la comida (semilla 5 de la prueba de 20 partidas).
    if (t === SalaTipo.Cantera && !this.canteraGrande && !this.canteraChica && this.autonomia() >= Autonomia.Libertad && !this.frenada()) {
      this.canteraGrande = true;
      try {
        const g = this.buscarSala1(t, pie, abierto, mucho);
        if (g) return g;
      } finally {
        this.canteraGrande = false;
      }
    }
    const b = this.buscarSala1(t, pie, abierto, mucho);
    if (b || t !== SalaTipo.Cantera || this.canteraChica) return b;
    // Autonomía, tramo 3: la cantera que no cabe entera sale chica (de una sala cavada, sin pasar las 24 juntas).
    this.canteraChica = true;
    try {
      return this.buscarSala1(t, pie, abierto, mucho);
    } finally {
      this.canteraChica = false;
    }
  }

  private buscarSala1(t: SalaTipo, pie: number, abierto: ((i: number) => boolean) | null, mucho: boolean): { celdas: number[]; r1: SalaRegla; r2: SalaRegla } | null {
    const sim = this.sim;
    const m = sim.map;
    const W = m.w,
      H = m.h,
      plane = W * H;
    const z = Math.floor(pie / plane);
    const px = pie % W,
      py = Math.floor((pie % plane) / W);
    const [L, A] = this.medida(t, mucho);
    const libertad = this.canteraGrande;
    const pl = planoOf(sim);
    const talleres = this.salas.filter((s) => s.t === SalaTipo.Taller && s.z === z);
    const dormir = this.salas.filter((s) => s.t === SalaTipo.Dormir && s.z === z);
    let best: { celdas: number[]; r1: SalaRegla; r2: SalaRegla } | null = null;
    let bs = -Infinity;
    const offs = [-(A >> 1), 0, -(A - 1)];
    const celdas: number[] = [];
    // Lo que ya se va a abrir en el nivel (salas sin terminar) cuenta como suelo junto, por las dudas.
    const pendiente = this.pendiente(z, null);
    // Sin `abierto`, la puerta sale solo del pie (la primera bajada: el pie todavía es roca).
    const R = abierto ? RADIO_SALAS : 0;
    for (let y = Math.max(1, py - R); y <= Math.min(H - 2, py + R); y++)
      for (let x = Math.max(1, px - R); x <= Math.min(W - 2, px + R); x++) {
        const o = z * plane + y * W + x;
        if (abierto && !abierto(o)) continue;
        let junto = -1; // suelo conexo desde `o` (perezoso: solo si alguna sala cabe)
        for (let d = 0; d < 4; d++) {
          const dx = DX[d],
            dy = DY[d];
          const qx = -dy,
            qy = dx;
          if (!this.cavable(o + dx + dy * W)) continue;
          for (const off of offs) {
            if (this.rect(z, x, y, d, off, L, A, celdas, null, true)) continue;
            // Autonomía, tramo 6: la Gran Sala mira el vano sin apoyo que deja (abajo, solo si ganaría), no el tope de
            // 24; la galería, de una casilla de ancho, no deja vano.
            // Autonomía, tramo 7: en Máxima libertad la cantera tampoco mira el tope de 24 (el juego ya cuenta columnas):
            // mira el vano, como la Gran Sala ("sacar piedra, lo que pida la obra").
            const porVano = DE_OBRA.has(t) || (t === SalaTipo.Cantera && libertad);
            if (!porVano) {
              if (junto < 0) junto = this.conexo(o, CONEXA_MAX + 1);
              if (junto + pendiente + celdas.length > CONEXA_MAX) continue;
            }
            if (!this.apartado(t, z, celdas, null)) continue;
            // Puntaje: cerca de la bajada, según el plano, lejos del ruido; empates por la puerta y el orden. El
            // cementerio, al revés: lo más lejos de la bajada que se pueda (apartado).
            const cx = x + dx * (1 + ((L + 1) >> 1)) + qx * (off + (A >> 1)),
              cy = y + dy * (1 + ((L + 1) >> 1)) + qy * (off + (A >> 1));
            const centro = z * plane + cy * W + cx;
            const dist = Math.max(Math.abs(cx - px), Math.abs(cy - py));
            // La galería, como el cementerio, lo más lejos que se pueda: va hacia donde nadie fue.
            // El templo (tramo 7), también: "lejos del ruido".
            let s = t === SalaTipo.Cementerio || t === SalaTipo.Galeria || t === SalaTipo.Templo ? 1000 + 4 * dist : 1000 - 8 * dist;
            const pv = pl ? pl.valor(SALA_PLANO[t], centro) : 0;
            s += pv;
            // Autonomía, tramo 3: la sala del huerto donde crece mejor en el año (el evaluador de sitio-huerto.ts:
            // agua a 3 casillas, sin helada); la cantera, donde hay más roca (el suelo blando no da piedra).
            let agua = false;
            if (t === SalaTipo.Huerto) {
              agua = aguaCerca(sim, centro);
              s += pctHuertoAnio(sim, centro);
            } else if (t === SalaTipo.Cantera) for (const c of celdas) if (m.tiles[c] === Tile.Rock) s += 6;
            let lejos = true;
            const ruido = t === SalaTipo.Dormir ? talleres : t === SalaTipo.Taller ? dormir : [];
            for (const r of ruido) {
              const c0 = r.celdas[r.celdas.length - 1];
              if (Math.max(Math.abs(m.xOf(c0) - cx), Math.abs(m.yOf(c0) - cy)) <= 6) lejos = false;
            }
            if (!lejos) s -= 40;
            if (s > bs && (t === SalaTipo.GranSala || (t === SalaTipo.Cantera && libertad)) && this.vanoSala(celdas).mayor >= COLUMNAS_DESDE) continue;
            if (s > bs) {
              bs = s;
              const r2 = agua ? SalaRegla.AguaCerca : pv > 0 ? SalaRegla.Plano : lejos && ruido.length ? SalaRegla.LejosTaller : SalaRegla.RocaSana;
              best = t === SalaTipo.Cementerio ? { celdas: celdas.slice(), r1: SalaRegla.Apartado, r2: pv > 0 ? SalaRegla.Plano : SalaRegla.RocaSana } : { celdas: celdas.slice(), r1: SalaRegla.CercaBajada, r2 };
            }
          }
        }
      }
    return best;
  }

  /**
   * Casillas de suelo conexas en 4 direcciones desde `o` en su nivel (abiertas o huerto, sin escaleras: como
   * `sala_mayor`), contando hasta `tope`. Una escalera o roca da 0.
   */
  private conexo(o: number, tope: number): number {
    const m = this.sim.map;
    const W = m.w,
      plane = W * m.h;
    const suelo = (i: number) => m.tiles[i] === Tile.Open || m.tiles[i] === Tile.Farm;
    if (!suelo(o)) return 0;
    const z = Math.floor(o / plane);
    const visto = new Set<number>([o]);
    const cola = [o];
    for (let h = 0; h < cola.length && visto.size < tope; h++) {
      const i = cola[h];
      const x = i % W,
        y = Math.floor((i % plane) / W);
      for (let d = 0; d < 4; d++) {
        const xx = x + DX[d],
          yy = y + DY[d];
        if (xx < 0 || yy < 0 || xx >= W || yy >= m.h) continue;
        const j = z * plane + yy * W + xx;
        if (visto.has(j) || !suelo(j)) continue;
        visto.add(j);
        cola.push(j);
      }
    }
    return visto.size;
  }

  /**
   * Gancho puro para el motor de obras (decisión "Lo que se cava junto a una sala no la agranda", 2026-12-25): ¿abrir
   * `celdas` (un hueco que sale del suelo `g`, como el nicho de obras.ts) junta, con alguna sala de la colonia de ese
   * suelo, más de CONEXA_MAX casillas? Cuenta el suelo conexo de `g` (hasta el tope), lo que ya se va a abrir en el
   * nivel y el hueco, como `buscarSala1`. Un suelo que no toca ninguna sala (lo cavaste tú, una caverna) no es asunto
   * de la cava: false. No cambia nada. Costo: un recorrido de 25 casillas como mucho y, solo si se pasa, las salas del
   * nivel.
   */
  juntaDeMas(g: number, celdas: readonly number[]): boolean {
    const m = this.sim.map;
    const W = m.w,
      plane = W * m.h;
    const z = Math.floor(g / plane);
    if (z < 1) return false;
    const suelo = (i: number) => m.tiles[i] === Tile.Open || m.tiles[i] === Tile.Farm;
    if (!suelo(g)) return false;
    const visto = new Set<number>([g]);
    const cola = [g];
    for (let h = 0; h < cola.length && visto.size <= CONEXA_MAX; h++) {
      const i = cola[h];
      const x = i % W,
        y = Math.floor((i % plane) / W);
      for (let d = 0; d < 4; d++) {
        const xx = x + DX[d],
          yy = y + DY[d];
        if (xx < 0 || yy < 0 || xx >= W || yy >= m.h) continue;
        const j = z * plane + yy * W + xx;
        if (visto.has(j) || !suelo(j)) continue;
        visto.add(j);
        cola.push(j);
      }
    }
    if (visto.size + this.pendiente(z, null) + celdas.length <= CONEXA_MAX) return false;
    // ¿Ese suelo es de una sala (o la puerta de una sala sin abrir da a él)? Solo las salas de la colonia, no la bajada.
    const sala = new Set<number>();
    for (const s of this.salas) if (s.z === z && s.t !== SalaTipo.Escalera) for (const c of s.celdas) sala.add(c);
    if (!sala.size) return false;
    for (const i of cola) {
      if (sala.has(i)) return true;
      const x = i % W,
        y = Math.floor((i % plane) / W);
      for (let d = 0; d < 4; d++) {
        const xx = x + DX[d],
          yy = y + DY[d];
        if (xx >= 0 && yy >= 0 && xx < W && yy < m.h && sala.has(z * plane + yy * W + xx)) return true;
      }
    }
    return false;
  }

  /**
   * Gancho puro para la cava y el motor de obras (autonomía, tramo 2): el vano sin apoyo que dejarían abiertas las
   * casillas `celdas` (índices del mapa, todas de un nivel), contando el suelo de hoy alrededor y las columnas que
   * se dejen (`columnas`). No cambia nada. `mayor` > 0 pide columnas (`columnasPara`); ≥ 30, el derrumbe puede caer.
   */
  vanoSala(celdas: readonly number[], columnas: readonly number[] = []): Vano {
    const m = this.sim.map;
    const W = m.w,
      plane = W * m.h;
    if (!celdas.length) return { total: 0, mayor: 0, celdas: [] };
    const z = Math.floor(celdas[0] / plane),
      base = z * plane;
    const abre = new Set(celdas.map((c) => c - base));
    for (const c of columnas) abre.delete(c - base);
    const cols = new Set(columnas.map((c) => c - base));
    const g = this.rejilla(z, (li) => !abre.has(li), cols);
    // El suelo de la sala más el que ya está abierto alrededor (el vano no termina en la puerta).
    const suelo = this.sueloVentana(z, celdas, abre);
    const v = vanoDe(g, suelo);
    return { total: v.total, mayor: v.mayor, celdas: v.celdas.map((li) => li + base) };
  }

  /** Lectura del nivel z para columnas.ts: sostiene lo macizo (no el agua) salvo lo que `abierta` diga, y las columnas. */
  private rejilla(z: number, macizo: (li: number) => boolean, cols: ReadonlySet<number> = new Set()): Rejilla {
    const m = this.sim.map;
    const base = z * m.w * m.h;
    return {
      w: m.w,
      h: m.h,
      apoyo: (li) => {
        if (cols.has(li)) return true;
        const t = m.tiles[base + li];
        return TILE_INFO[t].solid && t !== Tile.Water && macizo(li);
      },
    };
  }

  /** El suelo (abierto o huerto) de la caja de `celdas` más RADIO_VANO, con `extra` (índices del nivel) como suelo. */
  private sueloVentana(z: number, celdas: readonly number[], extra: ReadonlySet<number>): number[] {
    const m = this.sim.map;
    const W = m.w,
      H = m.h,
      base = z * W * H;
    const [x0, y0, x1, y1] = this.caja(celdas);
    const out: number[] = [];
    for (let y = Math.max(0, y0 - RADIO_VANO); y <= Math.min(H - 1, y1 + RADIO_VANO); y++)
      for (let x = Math.max(0, x0 - RADIO_VANO); x <= Math.min(W - 1, x1 + RADIO_VANO); x++) {
        const li = y * W + x;
        const t = m.tiles[base + li];
        if (extra.has(li) || t === Tile.Open || t === Tile.Farm) out.push(li);
      }
    return out;
  }

  /**
   * Las columnas que hacen falta cerca de `pie` (su nivel): el mayor vano sin apoyo de la ventana de RADIO_VANO y dónde
   * ponerlas (sueltas, sin nada tuyo ni vedado, donde construir.ts deja una columna). null si no hace falta.
   */
  private columnasFaltan(pie: number): { celdas: number[]; vano: number } | null {
    const sim = this.sim;
    const co = construirOf(sim);
    if (!co) return null;
    const m = sim.map;
    const plane = m.w * m.h;
    const z = Math.floor(pie / plane),
      base = z * plane;
    const g = this.rejilla(z, () => true);
    const suelo = this.sueloVentana(z, [pie], new Set());
    const v = vanoDe(g, suelo);
    if (v.mayor < COLUMNAS_DESDE) return null;
    const puede = (li: number) => !this.vedado(base + li) && !this.porCelda.has(base + li) && co.queColumna(base + li) === null;
    const cols = columnasPara(g, suelo, 0, COLUMNAS_MAX, puede);
    if (!cols.length) return null;
    return { celdas: cols.map((li) => li + base), vano: v.mayor };
  }

  /** La mejor bajada desde el nivel de `centro`, a BAJADA_MIN..BAJADA_MAX de él: [arriba, abajo] en orden de puntaje. */
  private bajadas(centro: number, enComplejo: boolean): number[][] {
    const sim = this.sim;
    const m = sim.map;
    const W = m.w,
      H = m.h,
      plane = W * H;
    const z = Math.floor(centro / plane);
    if (z + 1 >= m.d) return [];
    const cx = centro % W,
      cy = Math.floor((centro % plane) / W);
    const pl = planoOf(sim);
    const out: [number, number, number][] = [];
    for (let y = Math.max(1, cy - BAJADA_MAX); y <= Math.min(H - 2, cy + BAJADA_MAX); y++)
      for (let x = Math.max(1, cx - BAJADA_MAX); x <= Math.min(W - 2, cx + BAJADA_MAX); x++) {
        const d = Math.max(Math.abs(x - cx), Math.abs(y - cy));
        if (d < BAJADA_MIN) continue;
        const top = z * plane + y * W + x;
        if (m.tiles[top] !== Tile.Open || this.vedado(top) || this.st.jobs.jobAt[top] >= 0 || this.porCelda.has(top)) continue;
        if (!this.pf.reachable(centro, top)) continue;
        let fuego = false;
        for (let yy = y - 1; yy <= y + 1 && !fuego; yy++) for (let xx = x - 1; xx <= x + 1; xx++) if (m.tiles[z * plane + yy * W + xx] === Tile.Hearth) fuego = true;
        if (fuego) continue;
        const bot = top + plane;
        if (!this.cavable(bot)) continue;
        // Abajo, roca alrededor (que no se abra a una cueva ni al agua).
        let roca = true;
        for (let k = 0; k < 4; k++) {
          const tt = m.tiles[bot + DX[k] + DY[k] * W];
          if (!TILE_INFO[tt].solid || tt === Tile.Water) roca = false;
        }
        if (!roca && !enComplejo) continue;
        let s = -10 * Math.abs(d - BAJADA_IDEAL);
        if (pl?.enPaso(top)) s += 15;
        if (pl && pl.valor("dormir", top) > 0) s -= 10;
        out.push([s, top, bot]);
      }
    out.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    return out.map((r) => [r[1], r[2]]);
  }

  /** Autonomía, tramo 3: la sala `t` al pie de otra bajada hecha (de nivel ≥ `zMin`, la más honda primero), o null. */
  private enOtroPie(t: SalaTipo, pie: number, zMin: number): { celdas: number[]; r1: SalaRegla; r2: SalaRegla } | null {
    const m = this.sim.map;
    const pies = this.hechas(SalaTipo.Escalera)
      .map((s) => s.celdas[1])
      .filter((c) => c !== pie && m.tiles[c] === Tile.Stair && m.zOf(c) >= zMin && this.pf.reachable(pie, c))
      .sort((a, b) => m.zOf(b) - m.zOf(a) || a - b);
    for (const p of pies) {
      const b = this.buscarSala(t, p, (i) => m.walkable(i) && this.pf.reachable(p, i), true);
      if (b) return b;
    }
    return null;
  }

  /** El pie de la bajada más honda que ya existe (alcanzable desde el núcleo), o -1. */
  private pie(): number {
    const sim = this.sim;
    const m = sim.map;
    const plane = m.w * m.h;
    const bajadas = this.hechas(SalaTipo.Escalera).filter((s) => m.tiles[s.celdas[1]] === Tile.Stair);
    if (bajadas.length) {
      let best = bajadas[0];
      for (const s of bajadas) if (s.z > best.z) best = s;
      return best.celdas[1];
    }
    // Una bajada que hizo el jugador cerca del núcleo también sirve ("¿debo construir yo escaleras?": si ya la hiciste,
    // la usan).
    const pl = planoOf(sim);
    if (!pl || pl.nucleo < 0) return -1;
    const n = pl.nucleo;
    const z = m.zOf(n);
    if (z + 1 >= m.d) return -1;
    const nx = m.xOf(n),
      ny = m.yOf(n);
    for (let y = Math.max(0, ny - RADIO_SALAS); y <= Math.min(m.h - 1, ny + RADIO_SALAS); y++)
      for (let x = Math.max(0, nx - RADIO_SALAS); x <= Math.min(m.w - 1, nx + RADIO_SALAS); x++) {
        const i = z * plane + y * m.w + x;
        if (m.tiles[i] === Tile.Stair && m.tiles[i + plane] === Tile.Stair && this.pf.reachable(n, i)) return i + plane;
      }
    return -1;
  }

  // ---------------------------------------------------------------- la pasada del día

  /** N0 vivos y cuántos duermen arriba del nivel `z` (o sin lugar). */
  private gente(z: number): { pop: number; arriba: number } {
    const sim = this.sim;
    const ag = sim.agents;
    const ob = obrasOf(sim);
    ag.tierLists();
    let pop = 0,
      arriba = 0;
    for (let k = 0; k < ag.n0Count; k++) {
      const a = ag.n0[k];
      if (ag.activity[a] === Activity.Dead) continue;
      pop++;
      const c = ob ? ob.lugarAsignado(a) : -1;
      if (c < 0 || sim.map.zOf(c) < z) arriba++;
    }
    return { pop, arriba };
  }

  private autonomia(): number {
    return obrasOf(this.sim)?.autonomia ?? Autonomia.Basico;
  }

  /** Una sala nueva (fantasma) con su línea en la barra. */
  private poner(t: SalaTipo, celdas: number[], r1: SalaRegla, r2: SalaRegla, causa: string, pide: boolean): Sala {
    const sim = this.sim;
    const m = sim.map;
    const s: Sala = { id: this.nextId++, t, z: m.zOf(celdas[0]), celdas, estado: Estado.Fantasma, dia: sim.tick, inicio: sim.tick + FANTASMA_TICKS, pide: pide ? 1 : 0, r1, r2, causa };
    this.salas.push(s);
    this.reindex();
    return s;
  }

  private anunciar(texto: string, pos: number): void {
    const sim = this.sim;
    sim.say(texto);
    const ob = obrasOf(sim);
    if (ob) {
      ob.anuncio = texto;
      ob.anuncioPos = pos;
    }
  }

  /**
   * Trabajo diario (David, 25 dic: "dos canteras a la vez"): recién puesta una cantera, desde "Hacen mucho", si quien
   * la pidió (la reserva de piedra o una obra que espera piedra) quiere otra y su tope la deja, la segunda va en la misma
   * pasada (en tu zona de cantera si da; si no, donde va la de siempre), si llega al tamaño de la cantera chica. Así las
   * dos se pican a la vez.
   */
  private otraCantera(pie: number): void {
    if (this.autonomia() < Autonomia.Mucho || this.canteraLlena()) return;
    const m = this.sim.map;
    let p = this.pedirSala?.() ?? null;
    if (!p || p.t !== SalaTipo.Cantera) p = this.pedirObra?.() ?? null;
    if (!p || p.t !== SalaTipo.Cantera || p.z > m.zOf(pie)) return;
    const pide = this.asiNo.has(SalaTipo.Cantera);
    let causa = p.causa;
    let b: { celdas: number[]; r1: SalaRegla; r2: SalaRegla } | null = null;
    const ez = this.salaEnZona(pie);
    this.canteraZona?.aviso(ez && "por" in ez ? ez.por : null);
    if (ez && "celdas" in ez) {
      b = { celdas: ez.celdas, r1: SalaRegla.Zona, r2: SalaRegla.Ninguna };
      causa = CANTERA_ZONA.causa(causa);
    } else {
      const abierto = (i: number) => m.walkable(i) && this.pf.reachable(pie, i);
      b = this.buscarSala(SalaTipo.Cantera, pie, abierto, true) ?? this.enOtroPie(SalaTipo.Cantera, pie, p.z);
    }
    // Una segunda cantera que no llega a la chica (la roca que le queda a tu zona) no se abre de una: queda para la
    // próxima, que la toma sola cuando haga falta.
    if (!b || b.celdas.length < CANTERA_SEGUNDA_MIN) return;
    const s = this.poner(SalaTipo.Cantera, b.celdas, b.r1, b.r2, causa, pide);
    p.puesta?.(s.celdas.length);
    p.sala?.(s.id, s.celdas);
    if (b.r1 === SalaRegla.Zona) this.canteraZona?.puesta();
  }

  /** La pasada del día: la mudanza al dormitorio y, si hace falta, la próxima bajada o sala. */
  planear(): void {
    const sim = this.sim;
    const m = sim.map;
    // CAVA-03: el día que pasó (las comidas al raso de ayer dicen si hace falta el comedor).
    this.fueraAyer = this.fuera;
    this.fuera = 0;
    this.enComedor = 0;
    for (const [a, t] of this.intentos) if (sim.tick - t >= COMER_REINTENTO) this.intentos.delete(a);
    const pl = planoOf(sim);
    if (!pl || pl.nucleo < 0) return;
    this.mudar();
    if (this.salas.length >= SALAS_MAX) this.olvidarHechas();
    const nivel = this.autonomia();
    // Tramo 4: una sala parada no ocupa el cupo (dos filas paradas no frenan todo lo demás).
    const abiertas = this.salas.filter((s) => s.estado !== Estado.Hecha && !this.paradaSala(s));
    const filaOk = (f: FilaId) => !this.parada?.(f);
    // Autonomía, tramo 7: en Máxima libertad, una sala más a la vez (la cantera de las obras grandes no espera a las otras).
    const tope = nivel >= Autonomia.Libertad ? 3 : nivel >= Autonomia.Mucho ? 2 : 1;
    // Trabajo diario: la segunda cantera no ocupa el lugar de otra sala (es "más piedra", no otra obra).
    let canteras = 0;
    for (const s of abiertas) if (s.t === SalaTipo.Cantera && !s.pide) canteras++;
    if (abiertas.filter((s) => !s.pide).length - Math.max(0, canteras - 1) >= tope) return;
    if (abiertas.some((s) => s.pide)) return; // lo que espera tu sí, primero (no se llena de pedidos)
    const pie = this.pie();
    const nz = m.zOf(pl.nucleo);
    if (pie < 0) {
      if (!filaOk("dormir")) return; // tramo 4: la primera bajada es de Dormir
      // La primera bajada: cuando la mayoría duerme a la intemperie (sin roca encima) un día.
      const g = this.gente(nz + 1);
      if (g.pop === 0 || g.arriba * 2 < g.pop) {
        this.arriba = 0;
        return;
      }
      this.arriba++;
      if (this.arriba < 2) return; // la primera noche ya pasó (la pasada del día 0 es antes de la llegada)
      if (abiertas.some((s) => s.t === SalaTipo.Escalera)) return;
      const causa = CAVA.causa.arriba(g.arriba, g.pop);
      const cands = this.bajadas(pl.nucleo, false);
      const mucho = nivel >= Autonomia.Mucho;
      for (const [top, bot] of cands.slice(0, 16)) {
        // Con "Preguntan todo", solo la bajada; si no, la bajada y su dormitorio juntos (un solo fantasma).
        const dorm = nivel === Autonomia.Preguntan ? null : this.buscarSala(SalaTipo.Dormir, bot, null, mucho);
        if (nivel !== Autonomia.Preguntan && !dorm) continue;
        this.poner(SalaTipo.Escalera, [top, bot], SalaRegla.CercaNucleo, pl.enPaso(top) ? SalaRegla.Paso : SalaRegla.RocaSana, causa, false);
        if (dorm) {
          const pide = this.asiNo.has(SalaTipo.Dormir);
          this.poner(SalaTipo.Dormir, dorm.celdas, dorm.r1, dorm.r2, causa, pide);
          this.anunciar(pide ? CAVA.piden(SalaTipo.Dormir, causa) : CAVA.vamosPrimera(causa), top);
        } else this.anunciar(CAVA.vamos(SalaTipo.Escalera, causa), top);
        return;
      }
      // Sin sitio para las dos: solo la bajada (la sala se busca cuando el pie esté abierto).
      if (cands.length) {
        const [top, bot] = cands[0];
        this.poner(SalaTipo.Escalera, [top, bot], SalaRegla.CercaNucleo, SalaRegla.RocaSana, causa, false);
        this.anunciar(CAVA.vamos(SalaTipo.Escalera, causa), top);
      }
      return;
    }
    this.arriba = 0;
    if (abiertas.some((s) => s.t === SalaTipo.Escalera)) return; // la bajada de más abajo, primero
    // Autonomía, tramo 2: un techo ancho sin apoyo cerca de la bajada pide columnas antes que otra sala.
    if (!abiertas.some((s) => s.t === SalaTipo.Columnas) && filaOk("crecer")) {
      const col = this.columnasFaltan(pie);
      if (col) {
        const causaCol = CAVA.causa.vano(col.vano);
        const pideCol = nivel === Autonomia.Preguntan || this.asiNo.has(SalaTipo.Columnas);
        const s = this.poner(SalaTipo.Columnas, col.celdas, SalaRegla.Vano, SalaRegla.Ninguna, causaCol, pideCol);
        this.anunciar(pideCol ? CAVA.piden(SalaTipo.Columnas, causaCol) : CAVA.vamos(SalaTipo.Columnas, causaCol), s.celdas[0]);
        return;
      }
    }
    const zs = m.zOf(pie);
    const g = this.gente(zs);
    // Lo que hace falta, en orden: curar (si lo piden), dormitorio (si alguien duerme arriba y no cabe), despensa,
    // taller y más dormitorios.
    const hay = (t: SalaTipo) => this.salas.some((s) => s.t === t);
    const lleno = () => {
      const ob = obrasOf(sim);
      if (!ob) return false;
      for (const s of this.hechas(SalaTipo.Dormir)) for (const c of s.celdas) if (m.tiles[c] === Tile.Open && !ob.obraAt(c) && ob.sirveJergon(c)) return false;
      for (const s of abiertas) if (s.t === SalaTipo.Dormir) return false;
      return true;
    };
    let quiere: SalaTipo | null = null;
    let causa = "";
    const abiertaDe = (t: SalaTipo) => abiertas.some((s) => s.t === t);
    // Trabajo diario: la cantera cuenta como "ya abierta" solo cuando están todas las que caben (dos desde Hacen mucho).
    const llena = (t: SalaTipo) => (t === SalaTipo.Cantera ? this.canteraLlena() : abiertaDe(t));
    // Lo que pide cada fila hoy, en el orden de siempre (tramo 4: sin filas paradas; Primero reordena). Con un pedido
    // de la autonomía, el dormitorio va antes (como siempre); sin él, el cuarto de curar.
    type Cand = { t: SalaTipo; causa: string; fila: FilaId };
    const cadena = (): Cand[] => {
      const out: Cand[] = [];
      if (pl.pideCurar() && !hay(SalaTipo.Curar)) out.push({ t: SalaTipo.Curar, causa: CAVA.causa.curar, fila: "cuidar" });
      if (g.arriba > 0 && sim.tick >= TICKS_PER_DAY && lleno())
        out.push({ t: SalaTipo.Dormir, causa: hay(SalaTipo.Dormir) ? CAVA.causa.lleno(g.arriba) : CAVA.causa.arriba(g.arriba, g.pop), fila: "dormir" });
      // CAVA-03: el cementerio, cuando hay tumbas al raso o un muerto sin sepultura y ningún cementerio con lugar.
      if (hay(SalaTipo.Dormir) && !abiertaDe(SalaTipo.Cementerio) && this.tumbaEn(-1) < 0) {
        const raso = this.tumbasRaso();
        const muertos = this.muertos();
        if (raso > 0 || muertos > 0)
          out.push({ t: SalaTipo.Cementerio, causa: this.hechas(SalaTipo.Cementerio).length ? CAVA2.causa.lleno : raso > 0 ? CAVA2.causa.tumbas(raso) : CAVA2.causa.muerto, fila: "cuidar" });
      }
      if (hay(SalaTipo.Dormir) && !hay(SalaTipo.Despensa) && sim.stock.food > 0) out.push({ t: SalaTipo.Despensa, causa: CAVA.causa.despensa(Math.floor(sim.stock.food)), fila: "comer" });
      // CAVA-03: el comedor, cuando ayer comieron todos donde los agarró el hambre (o ya son muchos por comedor).
      if (hay(SalaTipo.Despensa) && g.pop >= 4 && !abiertaDe(SalaTipo.Comedor)) {
        const n = this.hechas(SalaTipo.Comedor).length;
        if (n === 0 && this.fueraAyer >= g.pop) out.push({ t: SalaTipo.Comedor, causa: CAVA2.causa.comedor(this.fueraAyer), fila: "comer" });
        else if (n > 0 && g.pop > COMEDOR_POR * n && this.fueraAyer * 2 >= g.pop) out.push({ t: SalaTipo.Comedor, causa: CAVA2.causa.comedorMas(g.pop), fila: "comer" });
      }
      if (hay(SalaTipo.Despensa) && !hay(SalaTipo.Taller)) {
        const sa = stoneAgeOf(sim);
        const tallas = sa ? sa.tools : 0;
        if (tallas > 0 || g.pop >= 5) out.push({ t: SalaTipo.Taller, causa: CAVA.causa.taller(tallas), fila: "piedra" });
      }
      return out.filter((c) => filaOk(c.fila));
    };
    const rango = (f: FilaId) => this.rango?.(f) ?? Infinity;
    const subida = (cs: Cand[]): Cand | null => {
      let best: Cand | null = null;
      for (const c of cs) if (rango(c.fila) < (best ? rango(best.fila) : Infinity)) best = c;
      return best;
    };
    // Autonomía, tramo 3 (systems/autonomia.ts): la sala del huerto o la cantera, cuando falta comida o piedra. La
    // comida va primero; si la quiere más abajo, primero la bajada (sin helada). (La autonomía ya no pide lo de una
    // fila parada.)
    let ped = nivel >= Autonomia.Mucho ? (this.pedirSala?.() ?? null) : null;
    let cs: Cand[] | null = null;
    // Trabajo diario: la segunda cantera (ya hay una abierta) no le quita el turno a otra sala que haga falta.
    const segunda = abiertaDe(SalaTipo.Cantera);
    if (ped && ped.t === SalaTipo.Cantera && segunda && (cs = cadena()).length) ped = null;
    // Primero (tramo 4): lo que pide una fila subida va antes que el pedido de la autonomía, si su fila va más arriba.
    if (ped && !llena(ped.t)) {
      const sb = subida((cs = cadena()));
      if (sb && rango(sb.fila) < rango(filaDeSala(ped.t))) ped = null;
    }
    if (ped && ped.z > zs && !llena(ped.t)) {
      const bc = this.bajadas(pie, true);
      if (bc.length) {
        const [top, bot] = bc[0];
        const cb = ped.causaBajada ?? CAVA.causa.hondo;
        this.poner(SalaTipo.Escalera, [top, bot], SalaRegla.CercaBajada, SalaRegla.SinHelada, cb, false);
        this.anunciar(CAVA.vamos(SalaTipo.Escalera, cb), top);
        return;
      }
      // Ni más arriba de su nivel (crecería a medias) ni sin suelo de donde bajar: primero lo que abre el nivel.
      ped = ped.antes?.() ?? null;
      if (ped && ped.z > zs) ped = null;
    }
    if (ped && !llena(ped.t)) {
      quiere = ped.t;
      causa = ped.causa;
    }
    cs ??= cadena();
    const sb = subida(cs);
    const pr = (c: Cand | null) => {
      if (!c) return;
      quiere = c.t;
      causa = c.causa;
    };
    if (sb && (quiere === null || rango(sb.fila) < rango(filaDeSala(quiere)))) pr(sb);
    else if (quiere !== null) {
      // Con un pedido, el dormitorio va antes (como siempre), salvo con el freno de la comida y un pedido para comer: el
      // dormitorio esperaría al freno sin picar y le quitaría el turno (o el sitio) a la sala del huerto o la cantera.
      const dorm = cs.find((c) => c.t === SalaTipo.Dormir) ?? null;
      if (dorm && !(PARA_COMER.has(quiere) && this.frenada() === "comida")) pr(dorm);
    } else pr(cs[0] ?? null);
    // Autonomía, tramo 6 (systems/obras-grandes.ts): cuando no falta nada más, lo que pide la obra larga.
    let obraPed: PedidoSala | null = null;
    if (quiere === null && nivel >= Autonomia.Mucho && this.pedirObra) {
      obraPed = this.pedirObra();
      if (obraPed && !llena(obraPed.t)) {
        quiere = obraPed.t;
        causa = obraPed.causa;
      } else obraPed = null;
    }
    if (quiere === null) return;
    const pideAqui = nivel === Autonomia.Preguntan || this.asiNo.has(quiere);
    // Zona de cantera (zonas/cantera.ts): la piedra que sacan solos (la reserva, los huertos, la obra larga) sale de tu
    // zona y no junto a la escalera; si la zona no da, se dice por qué y vale la regla de siempre.
    if (quiere === SalaTipo.Cantera) {
      const ez = this.salaEnZona(pie);
      this.canteraZona?.aviso(ez && "por" in ez ? ez.por : null);
      // Trabajo diario: una segunda cantera que no llega a la chica (lo que le queda a tu zona) espera a la próxima.
      if (ez && "celdas" in ez && segunda && ez.celdas.length < CANTERA_SEGUNDA_MIN) return;
      if (ez && "celdas" in ez) {
        const cz = CANTERA_ZONA.causa(causa);
        const s = this.poner(quiere, ez.celdas, SalaRegla.Zona, SalaRegla.Ninguna, cz, pideAqui);
        if (ped && ped.t === quiere) ped.puesta?.(s.celdas.length);
        this.canteraZona?.puesta();
        this.anunciar(pideAqui ? CAVA.piden(quiere, cz) : CAVA.vamos(quiere, cz), s.celdas[0]);
        this.otraCantera(pie);
        return;
      }
    }
    const abierto = (i: number) => m.walkable(i) && this.pf.reachable(pie, i);
    let b = this.buscarSala(quiere, pie, abierto, nivel >= Autonomia.Mucho);
    // Autonomía, tramo 3: lo pedido por lo que falta puede ir al pie de otra bajada (la más honda primero) si el de
    // más abajo no da sitio (agua cerca, nivel lleno); la sala del huerto, nunca más arriba de su nivel.
    if (!b && ped && ped.t === quiere) b = this.enOtroPie(quiere, pie, ped.z);
    // Autonomía, tramo 3: con hambre, lo que espera al freno de la comida sin haber picado nada no le guarda el sitio
    // a la sala para comer (si no, la sala del huerto no cabe nunca y la colonia muere esperando).
    if (!b && ped && ped.t === quiere && PARA_COMER.has(quiere)) b = this.soltarPorComida(quiere, pie, abierto);
    // Autonomía, tramo 6: lo de la obra larga, al pie de cualquier bajada (la más honda primero).
    if (!b && obraPed) b = this.enOtroPie(quiere, pie, 0);
    if (!b && ped && ped.t === quiere) {
      // Sin sitio para lo pedido: lo que abre el nivel (la cantera), si cabe; la sala del huerto, nunca arriba de la roca
      // que hiela.
      const an = ped.antes?.() ?? null;
      const ba = an && !llena(an.t) ? this.buscarSala(an.t, pie, abierto, true) ?? this.enOtroPie(an.t, pie, an.z) : null;
      if (an && ba) {
        const s = this.poner(an.t, ba.celdas, ba.r1, ba.r2, an.causa, this.asiNo.has(an.t));
        an.puesta?.(s.celdas.length);
        this.anunciar(this.asiNo.has(an.t) ? CAVA.piden(an.t, an.causa) : CAVA.vamos(an.t, an.causa), s.celdas[0]);
        return;
      }
      if (ped.z > zs) return;
    }
    if (b) {
      const s = this.poner(quiere, b.celdas, b.r1, b.r2, causa, pideAqui);
      if (ped && ped.t === quiere) ped.puesta?.(s.celdas.length);
      obraPed?.sala?.(s.id, s.celdas);
      this.anunciar(pideAqui ? CAVA.piden(quiere, causa) : CAVA.vamos(quiere, causa), s.celdas[0]);
      if (quiere === SalaTipo.Cantera) this.otraCantera(pie);
      return;
    }
    // El nivel ya no da más salas secas (o juntaría una sala grande que se derrumba): otra bajada, desde lo cavado.
    // Lo de la obra larga que no cabe no baja: el motor de obras busca otra cosa.
    if (nivel === Autonomia.Preguntan || obraPed || !filaOk("crecer")) return;
    const cands = this.bajadas(pie, true);
    if (!cands.length) {
      // Autonomía, tramo 6: lo que falta no tiene dónde ni se puede bajar; la obra larga no espera a eso.
      const op = nivel >= Autonomia.Mucho && this.pedirObra ? this.pedirObra() : null;
      if (!op || llena(op.t) || op.t === quiere) return;
      const bo = this.buscarSala(op.t, pie, abierto, true) ?? this.enOtroPie(op.t, pie, 0);
      if (!bo) return;
      const s = this.poner(op.t, bo.celdas, bo.r1, bo.r2, op.causa, this.asiNo.has(op.t));
      op.sala?.(s.id, s.celdas);
      this.anunciar(this.asiNo.has(op.t) ? CAVA.piden(op.t, op.causa) : CAVA.vamos(op.t, op.causa), s.celdas[0]);
      return;
    }
    const [top, bot] = cands[0];
    this.poner(SalaTipo.Escalera, [top, bot], SalaRegla.CercaBajada, SalaRegla.RocaSana, CAVA.causa.hondo, false);
    this.anunciar(CAVA.vamos(SalaTipo.Escalera, CAVA.causa.hondo), top);
  }

  /**
   * Autonomía, tramo 3 (con hambre, la cava sigue con lo que sirve para comer): las salas del nivel del pie que esperan
   * al freno de la comida sin haber picado nada (no las tuyas por pedir, no las de una fila parada, ni bajadas ni
   * columnas) cuentan como suelo que se va a abrir y pueden dejar sin sitio a la sala para comer por el tope de 24
   * casillas juntas. Si sin ellas la sala `t` cabe, se dejan (sin veto: la cadena las vuelve a pedir cuando haya comida)
   * y se devuelve su sitio; si no, nada cambia.
   */
  private soltarPorComida(t: SalaTipo, pie: number, abierto: (i: number) => boolean): { celdas: number[]; r1: SalaRegla; r2: SalaRegla } | null {
    if (this.frenada() !== "comida") return null;
    const z = this.sim.map.zOf(pie);
    const quietas = this.salas.filter(
      (s) =>
        s.z === z &&
        s.estado !== Estado.Hecha &&
        !s.pide &&
        !PARA_COMER.has(s.t) &&
        s.t !== SalaTipo.Escalera &&
        s.t !== SalaTipo.Columnas &&
        !this.paradaSala(s) &&
        s.celdas.every((c) => !this.cavada(s, c)),
    );
    if (!quietas.length) return null;
    const todas = this.salas;
    this.salas = todas.filter((s) => !quietas.includes(s));
    this.reindex();
    const b = this.buscarSala(t, pie, abierto, true);
    this.salas = todas;
    this.reindex();
    if (!b) return null;
    for (const s of quietas) {
      this.sim.say(CAVA.dejan(s.t, CAVA3.porComer));
      this.dejar(s, false);
    }
    return b;
  }

  /** Con la lista llena, se olvidan las salas hechas más viejas (su cuarto sigue en el mapa: lo deduce obras.ts). */
  private olvidarHechas(): void {
    const keep: Sala[] = [];
    let quitar = this.salas.length - SALAS_MAX + 8;
    for (const s of this.salas) {
      if (quitar > 0 && s.estado === Estado.Hecha && !SIRVEN.has(s.t)) {
        quitar--;
        continue;
      }
      keep.push(s);
    }
    this.salas = keep;
    this.reindex();
  }

  /** La mudanza: hasta MUDA_DIA jergones de arriba bajan por día a un dormitorio abierto con sitio. */
  mudar(): void {
    const sim = this.sim;
    const day = Math.floor(sim.tick / TICKS_PER_DAY);
    if (this.mudaDia === day) return;
    const ob = obrasOf(sim);
    if (!ob) return;
    const m = sim.map;
    const dorms = this.hechas(SalaTipo.Dormir);
    if (!dorms.length) return;
    const quien: string[] = [];
    // Los jergones hechos de arriba con alguien que duerme ahí, en orden de casilla.
    const ag = sim.agents;
    const usados = new Set<number>();
    for (let a = 0; a < ag.count; a++) {
      const c = ob.lugarAsignado(a);
      if (c >= 0) usados.add(c);
    }
    // (Muros, parte 6: las camas de una casa no bajan: son de la casa.)
    const arriba = ob.obras.filter((o) => o.tipo === ObraTipo.Jergon && o.estado === ObraEstado.Hecha && usados.has(o.pos) && !ob.esCasa(o)).map((o) => o.pos).sort((a, b) => a - b);
    for (const pos of arriba) {
      if (quien.length >= MUDA_DIA) break;
      const zo = m.zOf(pos);
      let hecho = false;
      for (const s of dorms) {
        if (s.z <= zo) continue;
        // Del fondo de la sala hacia la puerta: la puerta queda libre para pasar.
        for (let k = s.celdas.length - 1; k >= 1 && !hecho; k--) {
          const c = s.celdas[k];
          if (m.tiles[c] !== Tile.Open || ob.obraAt(c)) continue;
          const o = ob.obraAt(pos);
          const dueno = o ? o.dueno : -1;
          if (ob.mudarJergon(pos, c)) {
            hecho = true;
            quien.push(dueno >= 0 ? (sim.names[dueno] ?? "Alguien").split(" ")[0] : "Alguien");
          }
        }
        if (hecho) break;
      }
    }
    if (!quien.length) return;
    this.mudaDia = day;
    sim.say(quien.length === 1 ? CAVA.muda(quien[0]) : CAVA.mudan(quien.length));
  }

  // ---------------------------------------------------------------- la validación y las marcas

  /** ¿Por qué no ponen marcas nuevas ahora? (null: pueden) */
  private frenada(): "comida" | "tuyas" | null {
    const sim = this.sim;
    // Con hambre, la comida va primero (`cavaFoodDays`: nunca por encima de lo que la recolección busca tener).
    if (sim.stock.food < sim.agents.livingDetailed() * cavaFoodDays(sim)) return "comida";
    const aq = aguaOf(sim);
    if (aq) {
      const ag = sim.agents;
      let sed = 0,
        vivos = 0;
      for (let a = 0; a < ag.count && a < aq.thirst.length; a++) {
        if (ag.activity[a] === Activity.Dead) continue;
        vivos++;
        if (aq.thirst[a] > 0) sed++;
      }
      if (vivos > 0 && sed * 3 > vivos) return "comida";
    }
    // Lo tuyo va primero, con las manos que necesite: tus excavaciones alcanzables (las cuenta `revisarTuyas`) frenan
    // a la colonia solo si ocupan a todos los que pueden cavar. Una que nadie alcanza no frena a nadie.
    if (this.tuyas > 0 && this.tuyas >= this.manos()) return "tuyas";
    return null;
  }

  /** Cuántos pueden cavar: adultos N0 vivos, sin reclutar, sin crisis y con el oficio de excavar encendido. */
  private manos(): number {
    const sim = this.sim;
    const ag = sim.agents;
    const ex = this.st.extra;
    const people = sim.people;
    const skill = skillOfMark(Mark.Dig);
    let n = 0;
    for (let a = 0; a < ag.count; a++) {
      if (ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead) continue;
      const pid = ag.nameId[a];
      if (people?.lifeStage?.(pid) === 0 || people?.inBreak(pid)) continue;
      if (a < ex.capacity) {
        if (ex.drafted[a] === 1) continue;
        if (ex.prioName[a] === pid && ex.prio[a * NUM_SKILLS + skill] === 0) continue;
      }
      n++;
    }
    return n;
  }

  /**
   * Cada REACH_CHECK_PERIOD ticks: cuenta tus marcas de excavar o escalera que alguien alcanza (las manos que piden) y
   * quita las que nadie alcanza desde hace TUYA_SIN_LLEGAR_TICKS, con su causa en la barra (una línea por nivel). Las
   * marcas de los sistemas (GameMap.deSistema) y las de la colonia (`marcadas`) no cuentan; las setas que trajo la
   * lluvia tampoco. Costo: un recorrido del tablero de trabajos y una consulta O(1) de componente por marca tuya.
   */
  revisarTuyas(): void {
    const sim = this.sim;
    const m = sim.map;
    const jobs = this.st.jobs;
    let alcance: Alcance | null = null;
    let tuyas = 0;
    const antes = this.sinLlegar;
    const ahora = new Map<number, number>();
    let quitar: number[] | null = null;
    for (let id = 0; id < jobs.high; id++) {
      const k = jobs.kind[id];
      const t = jobs.target[id];
      if ((k !== Mark.Dig && k !== Mark.Stair) || t < 0 || this.marcadas.has(t) || m.tiles[t] === Tile.Fungus || !m.marcaDelJugador(t)) continue;
      if (jobs.claim[id] >= 0 || (alcance ??= new Alcance(sim, this.pf)).marca(t, k)) {
        tuyas++;
        continue;
      }
      const desde = antes.get(t) ?? sim.tick;
      if (sim.tick - desde >= TUYA_SIN_LLEGAR_TICKS) (quitar ??= []).push(t);
      else ahora.set(t, desde);
    }
    this.sinLlegar = ahora;
    this.tuyas = tuyas;
    if (!quitar) return;
    const plane = m.w * m.h;
    const porNivel = new Map<number, number>();
    for (const t of quitar) {
      m.clearMark(t);
      const z = (t / plane) | 0;
      porNivel.set(z, (porNivel.get(z) ?? 0) + 1);
    }
    for (const [z, n] of [...porNivel].sort((a, b) => a[0] - b[0])) sim.say(CAVA_TUYAS.quitadas(n, z));
  }

  /** Deja la sala: borra sus marcas (las de la colonia) y la saca; `veto`, sus casillas no se cavan en un año. */
  private dejar(s: Sala, veto: boolean): void {
    const m = this.sim.map;
    for (const c of s.celdas) {
      if (this.marcadas.has(c)) {
        if (m.marks[c] === Mark.Dig || m.marks[c] === Mark.Stair || (s.t === SalaTipo.Columnas && m.marks[c] === Mark.Muro)) m.clearMark(c);
        this.marcadas.delete(c);
      }
      if (veto) this.vetadas.set(c, this.sim.tick + VETO_TICKS);
    }
    const k = this.salas.indexOf(s);
    if (k >= 0) this.salas.splice(k, 1);
    // La bajada con su primer dormitorio: sin bajada, el dormitorio no tiene puerta.
    if (s.t === SalaTipo.Escalera && s.estado !== Estado.Hecha)
      for (const o of this.salas.slice()) if (o.estado === Estado.Fantasma && o.celdas[0] !== undefined && o.z === s.z + 1 && this.sinPuerta(o, s.celdas[1])) this.dejar(o, false);
    this.reindex();
  }

  /** ¿La sala salía del pie de esa bajada (y no tiene otra puerta abierta)? */
  private sinPuerta(o: Sala, pie: number): boolean {
    const m = this.sim.map;
    const door = o.celdas[0];
    const W = m.w;
    for (let k = 0; k < 4; k++) {
      const nb = door + DX[k] + DY[k] * W;
      if (nb === pie) return true;
    }
    return false;
  }

  /** Cada CAVA_VALIDAR: lo que ya no vale se deja; lo que cumplió su día empieza; se ponen las marcas; lo cavado termina. */
  validar(): void {
    const sim = this.sim;
    const m = sim.map;
    if (!this.salas.length && !this.marcadas.size) return;
    const nivel = this.autonomia();
    let freno: ReturnType<Cava["frenada"]> | undefined;
    const frenoHoy = () => (freno === undefined ? (freno = this.frenada()) : freno);
    // ¿La colonia espera una sala para comer (la del huerto o la cantera) que todavía no está abierta? (solo con
    // "Hacen mucho", como el pedido de `planear`; se pregunta una vez por pasada y solo con el freno de la comida)
    let aComer: boolean | undefined;
    const bajaAComer = () => {
      if (aComer === undefined) {
        const ped = nivel >= Autonomia.Mucho ? (this.pedirSala?.() ?? null) : null;
        aComer = !!ped && PARA_COMER.has(ped.t) && !this.abierta(ped.t);
      }
      return aComer;
    };
    let cambio = false;
    for (const s of this.salas.slice()) {
      if (s.estado === Estado.Hecha) continue;
      // Zona de cantera: la cantera de tu zona no se veda por la zona (las demás salas sí).
      this.zonaOk = s.r1 === SalaRegla.Zona;
      if (s.pide && nivel !== Autonomia.Preguntan && !this.asiNo.has(s.t)) {
        s.pide = 0;
        s.inicio = Math.max(s.inicio, sim.tick);
        cambio = true;
      }
      // ¿Sigue valiendo? Lo que falta cavar: libre, seco, sin nada tuyo encima; y las marcas de la colonia, puestas.
      let por: string | null = null;
      let veto = false;
      for (let k = 0; k < s.celdas.length && !por; k++) {
        const c = s.celdas[k];
        if (this.cavada(s, c)) {
          this.marcadas.delete(c);
          continue;
        }
        const mk = m.marks[c];
        if (s.t === SalaTipo.Columnas) {
          // Columnas: su marca de muro; si se fue (faltó piedra, se canceló el trabajo), se vuelve a poner.
          if (this.marcadas.has(c)) {
            if (mk === Mark.None) this.marcadas.delete(c);
            else if (mk !== Mark.Muro) por = CAVA.porJugador;
            continue;
          }
          if (mk !== Mark.None || this.vedado(c)) por = CAVA.porJugador;
          else if (construirOf(sim)?.queColumna(c)) por = CAVA_COL.porSuelta;
          continue;
        }
        if (this.marcadas.has(c)) {
          if (mk === Mark.None) {
            por = CAVA.porBorrado;
            veto = true;
          } else if (mk !== Mark.Dig && mk !== Mark.Stair) por = CAVA.porJugador;
          continue;
        }
        if (mk !== Mark.None) {
          // Excavar o Escalera tuyos encima: lo cavas tú (la sala sigue); cualquier otra marca tuya manda.
          if (mk !== Mark.Dig && mk !== Mark.Stair) por = CAVA.porJugador;
          continue;
        }
        if (s.t === SalaTipo.Escalera && k === 0) {
          if (m.tiles[c] !== Tile.Open || this.vedado(c)) por = CAVA.porJugador;
          continue;
        }
        if (this.vedado(c)) por = CAVA.porJugador;
        else if (this.mojada(c)) por = CAVA.porAgua;
        else if (!TILE_INFO[m.tiles[c]].solid) continue;
        else if (m.tiles[c] === Tile.Water) por = CAVA.porAgua;
      }
      if (por) {
        sim.say(CAVA.dejan(s.t, por));
        this.dejar(s, veto);
        cambio = true;
        continue;
      }
      // ¿Terminó?
      if (s.celdas.every((c) => this.cavada(s, c))) {
        this.terminar(s);
        cambio = true;
        continue;
      }
      // Tramo 4: la fila está parada: queda como está (sin marcas nuevas; las que quedaban se sueltan).
      if (this.paradaSala(s)) {
        if (this.soltarMarcas(s)) cambio = true;
        continue;
      }
      if (s.pide || sim.tick < s.inicio) continue;
      if (s.estado === Estado.Fantasma) {
        // La sala que sale del pie de una bajada que todavía no está, espera a la bajada.
        if (s.t !== SalaTipo.Escalera && this.salas.some((b) => b.t === SalaTipo.Escalera && b.estado !== Estado.Hecha && b.z === s.z - 1)) continue;
        s.estado = Estado.Cavando;
        cambio = true;
      }
      // Las marcas: de a una (bajada) o dos (sala), donde ya se puede picar, solo sin freno.
      let puestas = 0;
      for (const c of s.celdas) if (this.marcadas.has(c) && !this.cavada(s, c)) puestas++;
      // Autonomía, tramo 7: en Máxima libertad la cantera y las salas de las obras grandes, con más manos a la vez.
      // (Con hambre o sed, nunca: esas manos van a la comida.)
      const f = frenoHoy();
      const max = s.t === SalaTipo.Escalera ? 1 : !f && nivel >= Autonomia.Libertad && (s.t === SalaTipo.Cantera || DE_OBRA.has(s.t)) ? MARCAS_LIBRE : nivel >= Autonomia.Mucho ? 3 : 2;
      if (puestas >= max) continue;
      // Autonomía, tramo 3: con hambre se sigue con lo que sirve para comer. Una bajada abierta también, si la colonia
      // espera una sala para comer (mientras hay una bajada abierta la cava no abre otra sala: la bajada es su camino).
      if (f && !(f === "comida" && (PARA_COMER.has(s.t) || s.r2 === SalaRegla.SinHelada || (s.t === SalaTipo.Escalera && bajaAComer())))) {
        const bit = f === "comida" ? D_PAUSA : D_ESPERA;
        if (!(this.dichos & bit)) {
          this.dichos |= bit;
          sim.say(f === "comida" ? CAVA.pausa : CAVA.esperan);
        }
        continue;
      }
      // Autonomía, tramo 6: lo de la obra larga espera con el freno del motor de obras (la comida, antes que la cava).
      if (DE_OBRA.has(s.t) && this.obraEspera?.()) continue;
      this.dichos &= D_PIEDRA;
      for (let k = 0; k < s.celdas.length && puestas < max; k++) {
        const c = s.celdas[k];
        if (this.cavada(s, c) || this.marcadas.has(c) || m.marks[c] !== Mark.None || this.st.jobs.jobAt[c] >= 0) continue;
        if (s.t === SalaTipo.Columnas) {
          // Se levantan con la marca de muro de construir.ts, solo con piedra que sobre.
          if (!construirOf(sim)?.ponerColumna(c)) {
            if (!(this.dichos & D_PIEDRA)) {
              this.dichos |= D_PIEDRA;
              sim.say(CAVA_COL.faltaPiedra);
            }
            break;
          }
          this.dichos &= ~D_PIEDRA;
          this.marcadas.add(c);
          puestas++;
          cambio = true;
          continue;
        }
        if (!this.picable(s, k)) continue;
        m.setMark(c, s.t === SalaTipo.Escalera ? Mark.Stair : Mark.Dig);
        this.marcadas.add(c);
        puestas++;
        cambio = true;
      }
    }
    this.zonaOk = false;
    if (cambio) this.reindex();
  }

  /** ¿Ya se puede picar la celda k? (tiene al lado suelo caminable de su nivel; en la bajada, la de arriba ya es escalera) */
  private picable(s: Sala, k: number): boolean {
    const m = this.sim.map;
    const c = s.celdas[k];
    if (s.t === SalaTipo.Escalera) return k === 0 ? m.tiles[c] === Tile.Open : m.tiles[s.celdas[0]] === Tile.Stair;
    const W = m.w,
      plane = W * m.h;
    const x = c % W,
      y = Math.floor((c % plane) / W);
    for (let d = 0; d < 4; d++) {
      const xx = x + DX[d],
        yy = y + DY[d];
      if (xx < 0 || yy < 0 || xx >= W || yy >= m.h) continue;
      if (m.walkable(c + DX[d] + DY[d] * W)) return true;
    }
    return false;
  }

  /** La sala quedó cavada: se dice, la primera va a la crónica y el dormitorio recibe a los de arriba. */
  private terminar(s: Sala): void {
    const sim = this.sim;
    s.estado = Estado.Hecha;
    for (const c of s.celdas) this.marcadas.delete(c);
    sim.say(CAVA.hecha(s.t));
    if (s.t === SalaTipo.Escalera && !(this.hitos & H_BAJADA)) {
      this.hitos |= H_BAJADA;
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, s: "obra:bajada", x: CAVA.cronicaBajada });
    } else if (s.t !== SalaTipo.Escalera && s.t !== SalaTipo.Columnas && !(this.hitos & H_SALA)) {
      this.hitos |= H_SALA;
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, s: "obra:sala", x: CAVA.cronicaSala(s.t) });
    }
  }

  // ---------------------------------------------------------------- órdenes (desde la tarjeta, por obras.ts)

  quitar(pos: number): boolean {
    const h = this.hechaPorCelda.get(pos);
    if (!this.porCelda.has(pos) && h) {
      // Un comedor o un cementerio abiertos: dejan de usarlo (lo cavado queda; las tumbas, también).
      const k = this.salas.indexOf(h);
      if (k >= 0) this.salas.splice(k, 1);
      this.reindex();
      this.sim.say(CAVA2.quitadaHecha(h.t));
      return true;
    }
    const s = this.porCelda.get(pos);
    if (!s) return false;
    this.dejar(s, true);
    this.sim.say(CAVA.quitada(s.t));
    return true;
  }

  si(pos: number): boolean {
    const s = this.porCelda.get(pos);
    if (!s || !s.pide) return false;
    s.pide = 0;
    s.inicio = this.sim.tick;
    this.reindex();
    this.sim.say(CAVA.si);
    return true;
  }

  /** "Así no" (on): ese tipo de sala pasa a pedirse; "Que lo hagan solos" (off): vuelve a hacerse solo. */
  cambiarAsiNo(pos: number, on: boolean): boolean {
    const s = this.porCelda.get(pos);
    if (!s || s.t === SalaTipo.Escalera) return false;
    if (on) {
      if (this.asiNo.has(s.t)) return false;
      this.asiNo.add(s.t);
      for (const o of this.salas)
        if (o.t === s.t && o.estado === Estado.Fantasma) o.pide = 1;
      this.sim.say(CAVA.asiNo(s.t));
    } else {
      if (!this.asiNo.delete(s.t)) return false;
      this.sim.say(CAVA.solos(s.t));
    }
    this.reindex();
    return true;
  }

  /** "No aquí" sobre una sala (obras.ts ya pintó la zona): se deja sin veto propio (la zona ya veda). */
  noAqui(pos: number): boolean {
    const s = this.porCelda.get(pos) ?? this.hechaPorCelda.get(pos);
    if (!s) return false;
    if (s.estado === Estado.Hecha) {
      this.salas.splice(this.salas.indexOf(s), 1);
      this.reindex();
      return true;
    }
    this.dejar(s, false);
    return true;
  }

  // ---------------------------------------------------------------- CAVA-02: mover una sala

  /**
   * La prueba de Mover (no cambia nada): la sala de `pos` con la casilla `to` adentro, en las 4 direcciones y todos los
   * corrimientos, con las reglas de siempre. La que cabe más centrada en `to`; si ninguna, lo que bloquea (la regla que
   * falla más tarde, de la que más cerca quedó). null si en `pos` no hay sala.
   */
  probarMover(pos: number, to: number): PruebaMover | null {
    const sim = this.sim;
    const m = sim.map;
    const s = this.porCelda.get(pos);
    if (!s) return null;
    const z = Number.isInteger(to) && to >= 0 && to < m.size ? m.zOf(to) : -1;
    const no = (texto: string): PruebaMover => ({ ok: false, t: s.t, z, celdas: [], texto });
    if (s.t === SalaTipo.Escalera) return no(CAVA2.noMover.bajada);
    if (s.r1 === SalaRegla.Zona) return no(CANTERA_ZONA.noMover);
    if (!this.movible(s)) return no(CAVA2.noMover.empezada);
    if (z < 0) return no(CAVA2.aquiNo(CAVA2.por.borde));
    const p0 = this.porNo(to, s, false);
    if (p0) return no(CAVA2.aquiNo(CAVA2.por[p0]));
    const W = m.w,
      plane = W * m.h;
    const tx = m.xOf(to),
      ty = m.yOf(to);
    const [L, A] = this.medida(s.t, this.autonomia() >= Autonomia.Mucho);
    const pie = this.pie();
    const pl = planoOf(sim);
    const desde = pie >= 0 ? pie : pl && pl.nucleo >= 0 ? pl.nucleo : -1;
    // Lo que falta de una bajada pendiente cuenta como suelo para la puerta (el primer dormitorio sale de su pie).
    const pies = new Set<number>();
    for (const b of this.salas) if (b.t === SalaTipo.Escalera && b.estado !== Estado.Hecha && b.celdas[1] !== undefined) pies.add(b.celdas[1]);
    const abierto = (i: number) => pies.has(i) || (m.walkable(i) && desde >= 0 && this.pf.reachable(desde, i));
    const pendiente = this.pendiente(z, s);
    const celdas: number[] = [];
    let best: number[] | null = null;
    let bd = Infinity;
    let peor: Por = "puerta";
    let ps = -1,
      pd = Infinity;
    const anotar = (por: Por, etapa: number, dist: number) => {
      if (etapa > ps || (etapa === ps && dist < pd)) {
        ps = etapa;
        pd = dist;
        peor = por;
      }
    };
    for (let d = 0; d < 4; d++) {
      const dx = DX[d],
        dy = DY[d];
      const qx = -dy,
        qy = dx;
      for (let k = 1; k <= L; k++)
        for (let off = -(A - 1); off <= 0; off++)
          for (let u = 0; u < A; u++) {
            const j = off + u;
            const x = tx - dx * (k + 1) - qx * j,
              y = ty - dy * (k + 1) - qy * j;
            // Qué tan centrada queda `to` (dos veces la distancia, para comparar con medios).
            const dist = Math.abs(2 * k - (L + 1)) + Math.abs(2 * u - (A - 1));
            if (x < 1 || y < 1 || x >= W - 1 || y >= m.h - 1) {
              anotar("borde", 0, dist);
              continue;
            }
            const r = this.rect(z, x, y, d, off, L, A, celdas, s, false);
            if (r) {
              anotar(r, r === "anillo" ? 1 : 0, dist);
              continue;
            }
            const o = z * plane + y * W + x;
            if (!abierto(o)) {
              anotar("puerta", 2, dist);
              continue;
            }
            if (this.conexo(o, CONEXA_MAX + 1) + pendiente + celdas.length > CONEXA_MAX) {
              anotar("grande", 3, dist);
              continue;
            }
            if (!this.apartado(s.t, z, celdas, s)) {
              anotar("apartado", 4, dist);
              continue;
            }
            if (dist < bd) {
              bd = dist;
              best = celdas.slice();
            }
          }
    }
    if (best) return { ok: true, t: s.t, z, celdas: best, texto: CAVA2.aquiSi(best.length) };
    return no(CAVA2.aquiNo(CAVA2.por[peor]));
  }

  /** Mover (cimiento 13c): la sala de `pos` pasa a donde cabe con `to` adentro; si no cabe, la barra dice por qué. */
  mover(pos: number, to: number): boolean {
    const sim = this.sim;
    const s = this.porCelda.get(pos);
    const r = this.probarMover(pos, to);
    if (!s || !r) return false;
    if (!r.ok) {
      sim.say(r.texto);
      return false;
    }
    const m = sim.map;
    for (const c of s.celdas)
      if (this.marcadas.has(c)) {
        if (m.marks[c] === Mark.Dig || m.marks[c] === Mark.Stair) m.clearMark(c);
        this.marcadas.delete(c);
      }
    s.celdas = r.celdas;
    s.z = r.z;
    s.estado = Estado.Fantasma;
    s.pide = 0;
    s.inicio = sim.tick; // Mover es decidir: empiezan enseguida (como las obras)
    s.r1 = SalaRegla.Jugador;
    s.r2 = SalaRegla.Ninguna;
    this.reindex();
    this.anunciar(CAVA2.movida(s.t), s.celdas[0]);
    return true;
  }

  // ---------------------------------------------------------------- CAVA-03: el comedor y el cementerio

  /** Tumbas al raso (montículos y piedras fuera de un cementerio cavado). */
  tumbasRaso(): number {
    const vi = vistaOf(this.sim);
    if (!vi) return 0;
    let n = 0;
    for (const o of vi.objs) if ((o.t === OBJ_TUMBA || o.t === OBJ_PIEDRA) && this.hechaPorCelda.get(o.pos)?.t !== SalaTipo.Cementerio) n++;
    return n;
  }

  /** Muertos sin sepultura (N0 y N1). */
  private muertos(): number {
    const ag = this.sim.agents;
    let n = 0;
    for (let a = 0; a < ag.count; a++) if (ag.tier[a] !== Tier.Free && ag.activity[a] === Activity.Dead) n++;
    return n;
  }

  /** ¿La casilla es de un cementerio cavado? (la tumba ahí es cavada, no un montículo) */
  enCementerio(i: number): boolean {
    return this.hechaPorCelda.get(i)?.t === SalaTipo.Cementerio;
  }

  /**
   * El lugar libre de un cementerio abierto para una tumba, del fondo hacia la puerta, alcanzable desde `desde` (−1: no
   * mira el alcance), o −1 si no hay. Lo pide el sitio ideal al llevar un difunto (`cementerioHook`).
   */
  tumbaEn(desde: number): number {
    const sim = this.sim;
    const m = sim.map;
    const vi = vistaOf(sim);
    for (const s of this.salas) {
      if (s.t !== SalaTipo.Cementerio || s.estado !== Estado.Hecha) continue;
      for (let k = s.celdas.length - 1; k >= 1; k--) {
        const c = s.celdas[k];
        if (m.tiles[c] !== Tile.Open || vi?.ocupa(c) || this.st.jobs.jobAt[c] >= 0 || m.marks[c] !== Mark.None) continue;
        if (desde >= 0 && !this.pf.reachable(desde, c)) continue;
        return c;
      }
    }
    return -1;
  }

  /**
   * Con hambre (needs.ts, `st.comerHook`): si hay un comedor a COMER_PASOS o menos, va a comer ahí (true: ya va). Quien
   * está en el comedor, en crisis o lo intentó hace poco come donde está (false).
   */
  irAComer(a: number): boolean {
    if (!this.comedorCeldas.size) return false;
    const sim = this.sim;
    const ag = sim.agents;
    const pos = ag.pos[a];
    if (this.comedorCeldas.has(pos)) return false;
    if (sim.people?.inBreak(ag.nameId[a])) return false;
    const ex = this.st.extra;
    if (ex.hasPath(a) && this.comedorCeldas.has(ex.pathGoal[a]) && ag.job[a] < 0) return true; // ya va
    const t0 = this.intentos.get(a);
    if (t0 !== undefined && sim.tick - t0 < COMER_REINTENTO) return false;
    if (sim.tick !== this.camTick) {
      this.camTick = sim.tick;
      this.camN = 0;
    }
    if (this.camN >= COMER_CAMINOS_TICK) return false;
    const m = sim.map;
    const px = m.xOf(pos),
      py = m.yOf(pos),
      pz = m.zOf(pos);
    let to = -1,
      bd = Infinity;
    for (const s of this.salas) {
      if (s.t !== SalaTipo.Comedor || s.estado !== Estado.Hecha || s.celdas.length < 2) continue;
      // Cada uno a su lugar (por su nombre): no se amontonan en la puerta.
      const c = s.celdas[1 + (ag.nameId[a] % (s.celdas.length - 1))];
      const d = Math.max(Math.abs(m.xOf(c) - px), Math.abs(m.yOf(c) - py)) + 4 * Math.abs(m.zOf(c) - pz);
      if (d > COMER_PASOS || d >= bd || !m.walkable(c)) continue;
      bd = d;
      to = c;
    }
    if (to < 0 || !this.pf.reachable(pos, to)) return false;
    this.camN++;
    this.intentos.set(a, sim.tick);
    const p = this.pf.path(pos, to, CAMA_NODOS);
    if (!p || p.length === 0 || p.length > COMER_PASOS) return false;
    releaseJob(sim, this.st, a);
    ex.setPath(a, p, to);
    ag.activity[a] = Activity.Walking;
    if (!(this.hitos & H_COMIDA)) {
      this.hitos |= H_COMIDA;
      sim.say(CAVA2.primeraComida((sim.names[ag.nameId[a]] ?? "Alguien").split(" ")[0]));
    }
    return true;
  }

  /** Acaba de comer (needs.ts, `st.comioHook`): en el comedor alegra (y más si alguien come ahí a la vez); al raso, cuenta. */
  comio(a: number): void {
    const sim = this.sim;
    const ag = sim.agents;
    const pos = ag.pos[a];
    const s = this.comedorCeldas.has(pos) ? this.hechaPorCelda.get(pos) : undefined;
    const destino = s ? null : (zonasOf(sim)?.destino(pos) ?? null);
    if (!s && destino !== "comer") {
      this.fuera++;
      return;
    }
    const people = sim.people;
    if (!people) return;
    const pid = ag.nameId[a];
    people.addThought(pid, "comio_en_comedor");
    if (!s) return;
    this.enComedor++;
    this.comioHook?.(a, s);
    const celdas = new Set(s.celdas);
    // Sin `tierLists`: lo llaman desde el bucle de necesidades, que recorre esa lista.
    for (let b = 0; b < ag.count; b++) {
      if (b !== a && ag.tier[b] !== Tier.Free && ag.activity[b] === Activity.Eating && celdas.has(ag.pos[b])) {
        people.addThought(pid, "comio_con_los_suyos");
        break;
      }
    }
  }

  // ---------------------------------------------------------------- guardado

  serialize(): ArrayBuffer {
    const o: SavedBlock = {
      v: FORMAT,
      salas: this.salas.map((s) => [s.id, s.t, s.z, s.estado, s.dia, s.inicio, s.pide, s.r1, s.r2, s.causa, s.celdas]),
      marcadas: [...this.marcadas].sort((a, b) => a - b),
      vetadas: [...this.vetadas].filter(([, t]) => t > this.sim.tick).sort((a, b) => a[0] - b[0]),
      asiNo: [...this.asiNo].sort((a, b) => a - b),
      hitos: this.hitos,
      dichos: this.dichos,
      nextId: this.nextId,
      mudaDia: this.mudaDia,
      arriba: this.arriba,
      fuera: this.fuera,
      fueraAyer: this.fueraAyer,
      enComedor: this.enComedor,
      intentos: [...this.intentos].sort((a, b) => a[0] - b[0]),
      sinLlegar: [...this.sinLlegar].sort((a, b) => a[0] - b[0]),
      tuyas: this.tuyas,
    };
    const u8 = new TextEncoder().encode(JSON.stringify(o));
    return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const o = parseCavaBlob(buf);
    const m = this.sim.map;
    const ok = (i: unknown): i is number => Number.isInteger(i) && (i as number) >= 0 && (i as number) < m.size;
    const int = (v: unknown) => (Number.isInteger(v) ? (v as number) : 0);
    this.salas = [];
    for (const r of o.salas) {
      if (!Array.isArray(r) || r.length < 11) continue;
      const t = int(r[1]);
      const celdas = Array.isArray(r[10]) ? (r[10] as unknown[]).filter(ok) : [];
      if (!SALA_NOMBRE[t] || !celdas.length) continue;
      const e = int(r[3]);
      this.salas.push({ id: int(r[0]), t, z: int(r[2]), estado: (e >= 0 && e <= 2 ? e : 0) as Estado, dia: int(r[4]), inicio: int(r[5]), pide: r[6] === 1 ? 1 : 0, r1: int(r[7]) as SalaRegla, r2: int(r[8]) as SalaRegla, causa: typeof r[9] === "string" ? r[9] : "", celdas });
    }
    this.marcadas = new Set(o.marcadas.filter(ok));
    this.vetadas = new Map(o.vetadas.filter((v) => Array.isArray(v) && ok(v[0]) && Number.isInteger(v[1])));
    this.asiNo = new Set(o.asiNo.filter((t) => Number.isInteger(t)));
    this.hitos = o.hitos | 0;
    this.dichos = o.dichos | 0;
    this.nextId = Math.max(1, o.nextId | 0);
    this.mudaDia = o.mudaDia | 0;
    this.arriba = o.arriba | 0;
    this.fuera = (o.fuera ?? 0) | 0;
    this.fueraAyer = (o.fueraAyer ?? 0) | 0;
    this.enComedor = (o.enComedor ?? 0) | 0;
    this.intentos = new Map((o.intentos ?? []).filter((v) => Array.isArray(v) && Number.isInteger(v[0]) && v[0] >= 0 && Number.isInteger(v[1])));
    this.sinLlegar = new Map((o.sinLlegar ?? []).filter((v) => Array.isArray(v) && ok(v[0]) && Number.isInteger(v[1])));
    this.tuyas = Math.max(0, (o.tuyas ?? 0) | 0);
    this.reindex();
  }
}

/**
 * Días de comida por debajo de los que la colonia deja de cavar sus salas: los HUNT_FOOD_DAYS de siempre, pero nunca por
 * encima de lo que la recolección busca tener en la estación (menos CAVA_FOOD_MARGIN). Así la recolección nunca se
 * detiene por debajo de lo que destraba la cava (autonomía, tramo 1).
 */
export function cavaFoodDays(sim: Sim): number {
  return Math.min(HUNT_FOOD_DAYS, forageTargetDays(dateOf(sim.tick).season, climateOf(sim)) - CAVA_FOOD_MARGIN);
}

/** Valida un bloque "cava" (lanza si está dañado). */
export function parseCavaBlob(buf: ArrayBuffer): SavedBlock {
  const o = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as Partial<SavedBlock>;
  if (!o || typeof o !== "object" || (o.v !== FORMAT && o.v !== 1 && o.v !== 2)) throw new Error("bloque de la colonia que cava inválido");
  const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
  const num = (v: unknown, d: number) => (typeof v === "number" ? v : d);
  return {
    v: FORMAT,
    salas: arr<unknown[]>(o.salas),
    marcadas: arr<number>(o.marcadas),
    vetadas: arr<[number, number]>(o.vetadas),
    asiNo: arr<number>(o.asiNo),
    hitos: num(o.hitos, 0),
    dichos: num(o.dichos, 0),
    nextId: num(o.nextId, 1),
    mudaDia: num(o.mudaDia, -1),
    arriba: num(o.arriba, 0),
    fuera: num(o.fuera, 0),
    fueraAyer: num(o.fueraAyer, 0),
    enComedor: num(o.enComedor, 0),
    intentos: arr<[number, number]>(o.intentos),
    sinLlegar: arr<[number, number]>(o.sinLlegar),
    tuyas: num(o.tuyas, 0),
  };
}

/** Instala la colonia que cava: la pasada del día, la validación, el gancho de las obras y el bloque de guardado. */
export function installCava(sim: Sim, st: SystemsState, pf: PathFinder): Cava {
  const cv = new Cava(sim, st, pf);
  modules.set(sim, cv);
  const blob = sim.restoreBlobs?.[CAVA_BLOB];
  if (blob) {
    cv.restore(blob);
    delete sim.restoreBlobs![CAVA_BLOB];
  }
  const ob = obrasOf(sim);
  if (ob)
    ob.cavaHook = {
      info: (p) => cv.info(p),
      quitar: (p) => cv.quitar(p),
      si: (p) => cv.si(p),
      asiNo: (p, on) => cv.cambiarAsiNo(p, on),
      noAqui: (p) => cv.noAqui(p),
      nivel: (z, out) => cv.nivel(z, out),
      enMarcha: () => cv.enMarcha(),
      mover: (p, to) => cv.mover(p, to),
      juntaDeMas: (g, celdas) => cv.juntaDeMas(g, celdas),
    };
  // CAVA-03: ir a comer al comedor, lo que alegra comer ahí, el cementerio para los entierros y la tumba cavada.
  st.comerHook = (a) => cv.irAComer(a);
  st.comioHook = (a) => cv.comio(a);
  const si = sitioOf(sim);
  if (si) si.cementerioHook = (desde) => cv.tumbaEn(desde);
  const vi = vistaOf(sim);
  if (vi) vi.tumbaCavadaHook = (i) => cv.enCementerio(i);
  sim.addSystem({ name: "cava", period: TICKS_PER_DAY, offset: (TICKS_PER_DAY - CAVA_TICK) % TICKS_PER_DAY, run: () => cv.planear() });
  sim.addSystem({ name: "cava-validar", period: CAVA_VALIDAR, offset: 17, run: () => cv.validar() });
  sim.addSystem({ name: "cava-tuyas", period: REACH_CHECK_PERIOD, offset: 13, run: () => cv.revisarTuyas() });
  sim.saveHooks.set(CAVA_BLOB, () => cv.serialize());
  return cv;
}
