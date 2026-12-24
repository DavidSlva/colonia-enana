/**
 * Estado guardado del módulo de eventos (director, encargos, efectos con duración y crónica).
 *
 * Todo es entero y se serializa como JSON (bloque "eventos" de sim.saveHooks). Los mapas se guardan
 * como listas de pares EN ORDEN DE INSERCIÓN, para que una partida cargada itere igual que la original.
 * Si cambia el formato, sube EVENTS_FORMAT (las partidas con otro formato empiezan el director de cero).
 */
export const EVENTS_FORMAT = 1;

/** "Nunca": un tick muy anterior a cualquier partida. */
export const NEVER = -1_000_000_000;

/** Pensamiento con etiqueta propia (efecto "animo"): etiqueta, valor y tick en que se olvida. */
export interface DynThought {
  l: string;
  v: number;
  u: number;
}

/** Carta de evento a la espera de respuesta: plantilla, actores (persona por rol a/b/c, -1 = ninguno), opciones visibles → originales, variables. */
export interface PendingCard {
  t: string;
  a: number[];
  o: number[];
  v: Record<string, string>;
}

/**
 * Herida: gravedad (0 leve, 1 grave) y tick en que sana. Las graves que se complican (heridas.ts) llevan
 * `w` (tick de la fiebre), `f` (tick en que empezó) y `o` (qué la causó, para la carta).
 */
export interface Injury {
  g: number;
  u: number;
  w?: number;
  f?: number;
  o?: string;
  /**
   * Enfermería (contrato EZ0, src/core/enfermeria/api.ts; los escriben E1 y E2, hoy nadie): `k` clase de la herida,
   * `q` puntos de la última atención (0..100), `t` tick en que se atendió. Ausentes = como hoy (sin subir SAVE_VERSION).
   */
  k?: import("../enfermeria/api").ClaseHerida;
  q?: number;
  t?: number;
}

/** Evento encadenado programado: plantilla, tick y actores heredados. */
export interface Chain {
  e: string;
  t: number;
  a: number[];
}

/** Encargo ofrecido: id, tick en que se ofreció, valor base (metas relativas) y desde cuándo se sostiene (-1 = no). */
export interface OfferedGoal {
  id: string;
  s: number;
  b: number;
  f: number;
}

export interface ChronicleEntry {
  /** Tick. */
  t: number;
  /** Texto en pasado. */
  x: string;
  /** Importancia 1..3. */
  i: number;
  /** Id de la plantilla (evento, encargo o hito). */
  e: string;
  /** Personas protagonistas. */
  p: number[];
}

/** Máximo de entradas de crónica guardadas (las más viejas de importancia 1 se olvidan primero). */
export const MAX_CHRONICLE = 300;
/** Pensamientos de eventos por persona. */
export const MAX_DYN_THOUGHTS = 6;

export class EventsState {
  ritmo = "viejo_martillo";
  dureza = "cronica";
  /** Adaptación × 1000 (0,8 = 800). */
  adapt = 800;
  /** Tensión agregada por efectos, × 100 (se desvanece un 10 % por día). */
  tensionExtra = 0;
  /** Último día y año procesados por el director (1 = primero). */
  lastDay = 1;
  lastYear = 1;
  /** Hubo pérdidas hoy (muerte, herida grave, crisis): la adaptación no sube. */
  dayLoss = false;
  /** Alguien pasó hambre hoy. */
  hungryToday = false;
  daysNoHunger = 0;
  surplusYears = 0;
  /** Nivel z más hondo alcanzado (monótono). */
  maxDepth = 0;
  /** Casillas abiertas bajo tierra que no cavó la colonia (cavernas de eventos): se restan de casillas_excavadas. */
  natural = 0;
  /** Obras de arrebatos creadores: autor (persona) y tick. */
  artifacts: { p: number; t: number; n?: string }[] = [];
  /**
   * Fase 6g, tramo 3: la elaboración vuelve cada obra pieza con nombre (su registro de piezas, S4). No se guarda: lo
   * pone `Elaboracion.alCargar`.
   */
  obraHook?: () => void;
  /** Obras perdidas en arrebatos (sin mineral): persona y tick (REV3-01, tope por vida). */
  lostWorks: { p: number; t: number }[] = [];
  /**
   * Causa de fondo de cada muerte (REV3-04): persona → frase ("Su última comida fue el día 9 de invierno…").
   * La anota kill (systems/needs.ts) por People.deathNote; la muestran la carta, la ficha y la crónica.
   */
  deathWhy = new Map<number, string>();
  eventsFired = 0;

  lastFired = new Map<string, number>();
  lastFamily = new Map<string, number>();
  lastActor = new Map<number, number>();
  lastBad = NEVER;
  lastThreat = NEVER;
  lastPause = NEVER;
  /** Banderas: nombre → tick de vencimiento (-1 = permanente). */
  flags = new Map<string, number>();
  chains: Chain[] = [];
  pending = new Map<number, PendingCard>();
  thoughts = new Map<number, DynThought[]>();
  /** Heridas: persona → gravedad (0 leve, 1 grave) y tick en que sana. */
  injuries = new Map<number, Injury>();
  /** Frío extremo (REV3-07, heridas.ts): persona → revisiones seguidas a la intemperie y la última. */
  cold = new Map<number, { n: number; t: number }>();
  /** Pausas de trabajo: persona → tick final y motivo visible. */
  rests = new Map<number, { u: number; m: string }>();
  /** Muertes vistas: persona → tick. */
  deaths = new Map<number, number>();
  /** Personas en crisis en la última medición (para contar crisis nuevas). */
  crisis: number[] = [];
  /** Dónde durmió cada colono la última vez: agente → 1 superficie, 2 bajo tierra. */
  sleep = new Map<number, number>();

  // Encargos e hitos
  offered: OfferedGoal[] = [];
  /** Encargos e hitos cumplidos (en orden). */
  done: string[] = [];
  /** Encargo → tick desde el que puede volver a ofrecerse (tras vencer o descartarse). */
  goalCool = new Map<string, number>();
  /** Hito "sostener" → tick desde el que se cumple sin cortes. */
  hitoFrom = new Map<string, number>();
  lastDiscardDay = 0;

  /**
   * Memoria reciente del director (las últimas 300 líneas): no repetir plantillas ni actores, el origen de las heridas,
   * los relatos que nacen en la tradición, y sembrar la crónica de una partida vieja. NO es la crónica para leer: esa
   * es `cronica/` (AUD6-05).
   */
  chronicle: ChronicleEntry[] = [];

  /**
   * "Magia y dioses" (MD0): lo que los sistemas consultan de los dioses y la magia sin importarlos. No se guarda: lo
   * llenan MD1 y MD2 al instalarse (y al cargar). Vacío, cada gancho da lo de siempre.
   */
  arcano: ArcanoGanchos = arcanoVacio();

  serialize(): ArrayBuffer {
    const o = {
      f: EVENTS_FORMAT,
      ritmo: this.ritmo,
      dureza: this.dureza,
      adapt: this.adapt,
      tensionExtra: this.tensionExtra,
      lastDay: this.lastDay,
      lastYear: this.lastYear,
      dayLoss: this.dayLoss,
      hungryToday: this.hungryToday,
      daysNoHunger: this.daysNoHunger,
      surplusYears: this.surplusYears,
      maxDepth: this.maxDepth,
      natural: this.natural,
      artifacts: this.artifacts,
      lostWorks: this.lostWorks,
      deathWhy: [...this.deathWhy],
      eventsFired: this.eventsFired,
      lastFired: [...this.lastFired],
      lastFamily: [...this.lastFamily],
      lastActor: [...this.lastActor],
      lastBad: this.lastBad,
      lastThreat: this.lastThreat,
      lastPause: this.lastPause,
      flags: [...this.flags],
      chains: this.chains,
      pending: [...this.pending],
      thoughts: [...this.thoughts],
      injuries: [...this.injuries],
      cold: [...this.cold],
      rests: [...this.rests],
      deaths: [...this.deaths],
      crisis: this.crisis,
      sleep: [...this.sleep],
      offered: this.offered,
      done: this.done,
      goalCool: [...this.goalCool],
      hitoFrom: [...this.hitoFrom],
      lastDiscardDay: this.lastDiscardDay,
      chronicle: this.chronicle,
    };
    return new TextEncoder().encode(JSON.stringify(o)).buffer as ArrayBuffer;
  }

  /** Lee un bloque guardado. Lanza Error si está dañado o es de otro formato. */
  static deserialize(buf: ArrayBuffer): EventsState {
    let o: Record<string, unknown>;
    try {
      o = JSON.parse(new TextDecoder().decode(new Uint8Array(buf)));
    } catch {
      throw new Error("Bloque de eventos dañado.");
    }
    if (!o || o.f !== EVENTS_FORMAT) throw new Error(`Bloque de eventos de otro formato (${String(o?.f)}).`);
    const s = new EventsState();
    const self = s as unknown as Record<string, unknown>;
    for (const k of Object.keys(o)) {
      if (k === "f") continue;
      const cur = self[k];
      if (cur instanceof Map) self[k] = new Map(o[k] as [unknown, unknown][]);
      else if (k in self) self[k] = o[k];
    }
    return s;
  }
}

/**
 * "Magia y dioses" (tramo MD0; docs/diseno.md, "Tramos paralelos y sus contratos"): lo que consultan el derrumbe, la
 * despensa, el agua, los avisos, la fauna y la huida, sin importar dioses ni magia. Cada gancho es puro (no saca
 * azar ni cambia nada) y, vacío, da exactamente lo de antes. Los llenan MD1 (favores y castigos de los dioses) y MD2
 * (marcas, vigilia), encadenando el anterior.
 */
export interface ArcanoGanchos {
  /** Causa si la casilla `i` NO se derrumba (marca de firmeza, montaña quieta, milagro de la piedra); null = cae como siempre. */
  derrumbe(i: number): string | null;
  /** % de lo que se pudre en la casilla `i` (100 sin nada; marca de frescor 50, nunca menos que la vasija). */
  podrir(i: number): number;
  /** Nivel mínimo de la cuenca `c` en la sequía (0 sin nada; el agua que vuelve). */
  cuencaPiso(c: number): number;
  /** Días más de aviso para un aviso de clase `k` ("tormenta", "helada", "crecida", "director"…; 0 sin nada). */
  avisoExtra(k: string): number;
  /** ¿Una marca de guarda en la casilla `i` le cierra el paso a una fiera o bestia? */
  umbral(i: number): boolean;
  /** ¿La oscuridad que esconde cubre una huida hoy? */
  esconde(): boolean;
}

/** Los ganchos vacíos: lo de siempre. Uno nuevo por estado (nadie comparte el objeto que otro va a envolver). */
export function arcanoVacio(): ArcanoGanchos {
  return {
    derrumbe: () => null,
    podrir: () => 100,
    cuencaPiso: () => 0,
    avisoExtra: () => 0,
    umbral: () => false,
    esconde: () => false,
  };
}
