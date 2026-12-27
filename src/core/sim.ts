import { GameMap, Tile, TILE_INFO, Mark, MARCAS_BLOB } from "./map";
import { Agents, Tier } from "./agents";
import { Rng } from "./rng";
import { coverOf } from "./worldgen";
import { mapaBase } from "./worldgen-hondo";
import type { PeopleAPI, EventCard } from "./people/api";
import type { SaberApi, SaberCommand } from "./saber/api";
import type { Lengua } from "./idioma/lengua";
import type { CronicaApi } from "./cronica/api";
import { TICKS_PER_DAY, SEASONS, dateOf } from "./calendar";
import { FOUNDER_SEX } from "./people/life";
import { nameIndex } from "./names";
import { DEFAULT_SITE, type SiteParams } from "./world/site";
import { SITE_BLOB, NUM_MATERIALS_CAP, cleanSite, encodeSiteBlob } from "./lugar";
import { FARM_COST } from "./systems/tuning";

/**
 * Hechos puntuales para la pantalla (sonido, vibración, efectos). Se anotan donde ocurren, salen del
 * estado (nunca del azar) y no cambian la simulación: no se guardan ni entran en la huella de estado.
 * El worker los vacía con cada foto; si nadie los lee, se guardan solo los últimos MAX_EVENTS.
 */
export type SimEvent =
  /** Casilla sólida excavada: `pos` es el índice 3D y `tile` lo que había (Tile.Ore = mineral). */
  | { type: "dig"; pos: number; tile: number }
  /** Subida a un nivel con título (5, 10, 15, 20). `skill` es el índice en SKILLS. */
  | { type: "levelup"; person: number; skill: number; level: number }
  | { type: "crisis"; person: number; label: string }
  | { type: "crisis.end"; person: number }
  | { type: "death"; agent: number; cause: string }
  /**
   * Una carta con opciones venció sin respuesta y la simulación eligió la opción por defecto (`expireCards`): el
   * worker lo anota en el registro del juego. `until` es el tick hasta el que se podía responder.
   */
  | { type: "default_choice"; card: number; title: string; option: string; until: number }
  /**
   * Nacimiento (people/life.ts): `agent` y `person` del recién nacido; `mother` y `father` son personas
   * (father = -1 si no se conoce); `gen` es su generación en el clan.
   */
  | { type: "birth"; agent: number; person: number; mother: number; father: number; gen: number };

export const MAX_EVENTS = 256;
/**
 * Una carta con opciones sin responder se resuelve sola (con la primera opción, la prudente) tras 2 días;
 * una informativa ya leída se quita sola al cumplir la misma edad (AUD3-01).
 */
export const CARD_TIMEOUT = 2 * TICKS_PER_DAY;
/**
 * Una carta informativa sin leer caduca a esta edad (REV3-05): sus datos ya no valen ("Hoy hay 107 de comida").
 * Lo importante queda en el registro y en la crónica.
 */
export const INFO_CARD_MAX_AGE = 4 * TICKS_PER_DAY;
/** Tope de cartas guardadas: al pasarlo se descartan primero las informativas leídas, luego las sin leer. */
const MAX_CARDS = 20;
const CARD_CHECK_EVERY = 20;

/** Un sistema se ejecuta cada `period` ticks, desfasado por `offset` (para escalonar la carga). */
export interface System {
  name: string;
  period: number;
  offset: number;
  run(sim: Sim): void;
}

/** Órdenes del jugador. Todas pasan por Sim.apply y quedan registradas para poder repetir la partida. */
export type Command =
  /** `wet` (fase 6b): confirmar picar donde hay agua detrás (systems/agua-obras.ts); sin él, esas casillas esperan la carta. */
  | { type: "designate"; x0: number; y0: number; x1: number; y1: number; z: number; mark: Mark; wet?: boolean }
  | { type: "farm"; x0: number; y0: number; x1: number; y1: number; z: number }
  /** Prioridad de un oficio para un colono: 0 = no lo hace, 1 = máxima … 4 = mínima. */
  | { type: "priority"; agent: number; skill: number; level: number }
  /** Orden directa: el colono va a hacer el trabajo de esa casilla ya. */
  | { type: "order"; agent: number; pos: number }
  /** Fase 6c-3, tajada 3 (src/core/marco): tomar una franja de tierra al este o al sur. */
  | { type: "tierra"; lado: "este" | "sur" }
  /** Reclutar / liberar: un colono reclutado no toma trabajos y obedece "move". */
  | { type: "draft"; agent: number; on: boolean }
  | { type: "move"; agent: number; pos: number }
  /** Respuesta a una carta de evento. */
  | { type: "choose"; card: number; option: number }
  /**
   * Carta informativa (sin opciones) leída (AUD3-01): queda marcada `read`, deja de pedir atención y se va sola
   * CARD_TIMEOUT después de su llegada. En una carta con opciones no hace nada (esa se cierra con "choose").
   */
  | { type: "read_card"; card: number }
  /** Descartar un encargo a la vista (uno por día; sale otro). Ver src/core/events/goals.ts. */
  | { type: "discard_goal"; goal: string }
  /** Caza (systems/stoneage.ts): marcar (on) o desmarcar un animal por su ranura en la fauna. */
  | { type: "hunt"; animal: number; on: boolean }
  /** Política de caza de una especie: 0 = nunca, 1 = cuando falta comida, 2 = siempre. */
  | { type: "hunt_species"; species: number; level: number }
  /** Hoguera (systems/stoneage.ts): construir sobre suelo libre (cuesta piedra) o quitarla (remove). */
  | { type: "hearth"; x: number; y: number; z: number; remove?: boolean }
  /**
   * Pesca (systems/agua.ts, fase 6b): poner (on) o quitar un puesto de pesca en una casilla de agua. Con `act`, sobre un
   * puesto que eligieron ellos (systems/pesca-sola.ts): Quitar, No aquí (no pescan solos cerca) o Permitir.
   */
  | { type: "fish"; x: number; y: number; z: number; on: boolean; act?: "quitar" | "noaqui" | "permitir" }
  /**
   * Fase 6a (systems/obras.ts): sobre una obra que la colonia hizo sola, Quitar; "No aquí" prohíbe obras solas alrededor
   * de la casilla y "Permitir" lo deshace. `pos` es el índice 3D de la casilla.
   */
  | { type: "obra"; pos: number; act: "quitar" | "noaqui" | "permitir" | "si" | "no" | "mover" | "asino" | "solos"; to?: number }
  /** Fase 6f (huertos.ts): el cultivo de un bancal (crop: índice de CULTIVOS, -1 = no cambia) o dejarlo vacío. */
  | { type: "bancal"; pos: number; crop: number; fallow?: boolean }
  | { type: "reserva"; fam: number; nivel: number }
  /** Fase 6g, tramo 2: encargo de tres toques (forma, material o -1, para quién o -1, "lo mejor") o quitar el i-ésimo. */
  | { type: "encargo"; f: number; mat: number; para: number; mejor: boolean; quitar?: number }
  /** Fase 6a: el ajuste "¿Cuánto hacen solos?" (0 preguntan todo, 1 lo básico solos, 2 hacen mucho). */
  | { type: "autonomia"; nivel: number }
  /** Autonomía, tramo 4: la hoja "Lo que falta": parar, soltar o subir una fila (systems/autonomia.ts). */
  | { type: "falta"; act: "parar" | "soltar" | "primero"; fila: string }
  /**
   * Fase 6e, brasa dormida (systems/vista.ts): `luz` = la hoguera en `pos` (índice 3D) alumbra entera toda la noche
   * (gasta más); false = de noche duerme con la brasa tapada. `todas`: lo mismo para todas las hogueras.
   */
  | { type: "brasa"; pos: number; luz: boolean; todas?: boolean }
  /** Fase 6b: marca el camino más corto desde los enanos hasta el agua viva más cercana (systems/agua.ts). */
  | { type: "water_path" }
  /**
   * Fase 7c (src/core/comercio): "otra" propuesta en la carta `card`; tratar de "nueva" con el clan acampado `clan`;
   * poner (`on`) o sacar la categoría `cat` de la lista Nunca; "mover" la piedra del trato a `to` (índice 3D) o "noaqui".
   */
  | { type: "trato"; act: "otra" | "nueva" | "nunca" | "mover" | "noaqui" | "ir" | "quedar"; card?: number; clan?: number; cat?: number; on?: boolean; to?: number }
  /**
   * Fase 6b, segunda parte (systems/agua-obras.ts), sobre la casilla (x, y, z): tender (on) o levantar una nasa, cavar
   * (on) o dejar un pozo, confirmar picar con agua detrás, tapar la grieta de una filtración. (La acequia se quita con 🗑 Demoler: systems/construir.ts.)
   */
  | { type: "agua"; act: "nasa" | "pozo" | "picar" | "tapar" | "cisterna" | "desague"; x: number; y: number; z: number; on?: boolean }
  /**
   * Menú 🔨 (systems/construir.ts) sobre un rectángulo del nivel z: Demoler lo construido o puesto, Pulir paredes y
   * suelos de piedra, o levantar Muros del material `mat` (sin él, el más abundante). Tramo 2: enlosar el Suelo (con
   * `mat`) y Grabar lo pulido. Las hace un colono (o la cuadrilla N1).
   */
  | { type: "construir"; act: "demoler" | "pulir" | "muro" | "suelo" | "grabar" | "columna"; x0: number; y0: number; x1: number; y1: number; z: number; mat?: number }
  /** Fase 7, tramo 2 (src/core/sociedad): poner el lugar del rito que piden los creyentes en `pos`, o quitarlo. */
  | { type: "sociedad"; act: "rito" | "quitar_rito"; pos: number }
  /**
   * Fase 6b-3 (systems/aire.ts): abrir una chimenea en la casilla (x, y, z) bajo tierra, o quitarla (`on` false; lo
   * normal es 🗑 Demoler).
   */
  | { type: "aire"; act: "chimenea"; x: number; y: number; z: number; on?: boolean }
  /** El plano de la colonia (systems/plano.ts): ⊘ Aquí no o Permitir en la parcela de `pos`, o ↺ Rehacer el plano. */
  | { type: "plano"; act: "noaqui" | "permitir" | "rehacer"; pos: number }
  /** Fase 6b: trazar una acequia en L desde (x0, y0) hasta (x1, y1) en el nivel z (empieza en la orilla). */
  | { type: "canal"; x0: number; y0: number; x1: number; y1: number; z: number }
  /**
   * Fase 7b (src/core/ciudades): proponer una expedición a la celda (x, y) del mundo para fundar una aldea hija (sale
   * una carta Sí/No). Ir a mirar otra ciudad no es una orden de la Sim: cambia la Sim entera (`irA`, al alba).
   */
  | { type: "ciudad"; act: "expedicion"; x: number; y: number }
  /**
   * Fase 7b, tramo 2 (src/core/ciudades): órdenes del pueblo. `id` = la ciudad de la que se trata; envío y fijo van
   * de `id` a `a` con `comida` y `piedra`; quitar_fijo quita el envío fijo `n`; mudanza manda una familia de la ciudad
   * que se mira a `a`; encargo (0..4), tributo (0..2) y gobernador (índice en sus nombrados) son sus perillas.
   */
  | { type: "ciudad"; act: "envio" | "fijo"; id: number; a: number; comida: number; piedra: number }
  | { type: "ciudad"; act: "quitar_fijo" | "encargo" | "tributo" | "gobernador"; id: number; n: number }
  | { type: "ciudad"; act: "mudanza"; id: number; a: number }
  /** Fase 7c, tramo 2 (src/core/comercio/caravana.ts): mandar una caravana a tratar desde la ciudad que se mira a `a`. */
  | { type: "ciudad"; act: "trato"; id: number; a: number }
  /**
   * Fase 9, tramo 9b (src/core/defensa): el nivel de la guardia (n: 0 Pocos, 1 Lo justo, 2 Muchos), armar a todos
   * (on), sacar o poner a alguien en la guardia (p, on), quitar una obra de defensa o "No aquí" (pos), el techo suelto
   * (pos, una galería) y anegar la vega.
   */
  | { type: "defensa"; act: "nivel" | "armar" | "guardia" | "quitar" | "noaqui" | "techo" | "vega" | "mil"; n?: number; on?: boolean; p?: number; pos?: number }
  /** La guerra, parte 2 (src/core/batalla/escuadras.ts): una orden a las escuadras de la batalla (ruta, modo, señal…). */
  | { type: "batalla"; o: import("./batalla/escuadras").OrdenBatalla }
  /**
   * Fase 9, tramo 9d (src/core/campana): "Marchar contra ellos" (un clan en guerra con nosotros, con su objetivo; sale la
   * carta de quiénes van) o el peaje de guerra en nuestros caminos.
   */
  | { type: "campana"; act: "marchar"; clan: number; objetivo: "cobrar" | "escarmentar" | "liberar" }
  | { type: "campana"; act: "peaje"; on: boolean }
  /** El saber (src/core/saber): asignar un enano a una línea de indagación y pedir que alguien enseñe. */
  | SaberCommand
  /** Fase 9a (src/core/guerra): la paz que se compra, pedir la paz, ofrecer una prenda de paz u ofrecer una boda a un clan. */
  | { type: "guerra"; act: "comprar" | "paz" | "prenda" | "boda"; clan: number }
  /** Fase 8e (src/core/criaturas/api.ts): cazar, criar, lindero, ofrenda, cacería… (contrato C0, sin manejador aún). */
  | import("./criaturas/api").CriaturaCommand
  /** Fase 9, tramo 9c (src/core/elaboracion/armas.ts): "Armar a todos" (on) o que solo se arme la guardia. */
  | { type: "armar"; on: boolean }
  /**
   * Enfermería, tramo E1 (src/core/enfermeria): "Primero a {n}" (`persona`), y sobre el rincón del curandero o una cama
   * de curar en `pos` (hecha o pedida): Quitar, No aquí, Mover (a `to`), Así no, Sí y No; "solos" (con `pos` = 0 el
   * rincón, 1 la cama) vuelve a armarlos solos.
   * E4: "aislar" y "noaislar" (persona): "Aislar a {n}" y "Dejar de aislar".
   */
  | { type: "enfermeria"; act: "primero" | "quitar" | "noaqui" | "mover" | "asino" | "solos" | "si" | "no" | "aislar" | "noaislar"; pos?: number; to?: number; persona?: number }
  /** "Enfermería y zonas", tramo Z1 (src/core/zonas): poner, recortar, mover, agrandar, quitar o copiar abajo una zona del jugador, o el destino de un cuarto. */
  | import("./zonas/api").OrdenZona
  /**
   * "Magia y dioses", MD2 (src/core/magia): el ajuste "¿Cuánto usan lo arcano?" (n: 0 Nada, 1 Lo de siempre, 2 Cuando
   * aprieta), borrar la marca de `pos` y pedir la vigilia larga de `persona` ("Que vele", sale su carta).
   */
  | { type: "magia"; act: "ajuste"; n: number }
  | { type: "magia"; act: "borrar"; pos: number }
  | { type: "magia"; act: "vigilia"; persona: number }
  /** MD4: "Darle un brebaje" a `persona` (sale su carta), hablar con el muerto de la tumba de `pos` (sale su carta) y apartar la olla que silba. */
  | { type: "magia"; act: "brebaje"; persona: number }
  | { type: "magia"; act: "callada"; pos: number }
  | { type: "magia"; act: "apartar" }
  /**
   * "Magia y dioses", MD3 (src/core/dioses/reliquias.ts): proponer una reliquia al dios `dios` (sale la carta de
   * consagrar) o pedir sacar la reliquia `pieza` (id estable de la elaboración; sale la carta del aviso).
   */
  | { type: "reliquia"; act: "proponer"; dios: number }
  | { type: "reliquia"; act: "sacar"; pieza: number }
  /**
   * Fase 10, tramo 10a (src/core/metal): marcar la roca para abrirla con fuego (rectángulo, como Excavar), o sumar
   * estaño traído de afuera (`n`; lo manda quien lo trae: el trato, la caravana o una prueba).
   */
  | { type: "metal"; op: "fuego_roca"; x0: number; y0: number; x1: number; y1: number; z: number; n?: number }
  | { type: "metal"; op: "estano"; n: number; x0?: number; y0?: number; x1?: number; y1?: number; z?: number }
  /** Fase 10, tramo 10d (src/core/fuerza): poner, quitar y manejar las obras de fuerza y sus trazos. */
  | import("./fuerza/index").OrdenFuerza
  /** Fase 10, tramo 10b (src/core/carros): trazar en L un camino allanado o una vía, hacer rampa una escalera, o quitar. */
  | { type: "carros"; act: "allanar" | "via" | "rampa" | "quitar"; x0: number; y0: number; x1: number; y1: number; z: number }
  /** Fase 10, tramo 10g (src/core/gremios): encender, apagar o levantar el horno que no duerme, trazar el monte de turnos, poner la carga de polvo. */
  | import("./gremios/index").OrdenGremios
  /** Fase 11, tramo 11j: las órdenes de las eras 7 a 9 (11a, 11b, 11c, 11d y 11g; las valida cada tramo con su `onCommand`). */
  | import("./vapor/index").OrdenVapor
  | import("./sucio/index").OrdenSucio
  | import("./rayo/index").OrdenRayo
  | import("./barrios/index").OrdenBarrios
  | import("./sellado/index").OrdenSellado;

/** Manejador de una orden, registrado por un módulo (sistemas, personas, eventos…). */
export type CommandHandler = (sim: Sim, cmd: Command) => void;

export interface LoggedCommand {
  tick: number; // se aplicó justo antes del tick `tick + 1`
  cmd: Command;
}

export interface Stock {
  stone: number;
  ore: number;
  food: number;
}

export interface SimOptions {
  w?: number;
  h?: number;
  d?: number;
  seed?: number;
  colonists?: number;
  /** Lugar elegido en el mundo (fase 4). Sin él, la montaña templada de siempre (DEFAULT_SITE). */
  site?: SiteParams;
  /** Partida guardada (save.ts): se adopta tal cual, sin generar mapa ni colonos (AUD3-09). */
  restore?: SimRestoreData;
}

/** Lo que save.ts lee de una partida y la Sim adopta sin generar nada (el resto lo ponen los módulos). */
export interface SimRestoreData {
  w: number;
  h: number;
  d: number;
  seed: number;
  tick: number;
  mapVersion: number;
  tiles: Uint8Array;
  marks: Uint8Array;
  agents: Agents;
  names: string[];
  log: string[];
  /** Estado de cada flujo de azar (nombre, 4 palabras de xoshiro128**). */
  rngs: [string, number[]][];
  stock: Stock;
  /** Material de cada casilla (GameMap.mats). save.ts la rehace de la semilla y el lugar cuando el archivo no la trae entera. */
  mats?: Uint8Array;
  /** Lugar y excavado por material (bloque "sitio"). Sin él, DEFAULT_SITE. */
  site?: SiteParams;
  mined?: Uint32Array;
}

const FIRST = ["Brunilda", "Tórvalo", "Erza", "Gundo", "Mirta", "Olaf", "Ruda", "Bastián", "Hilda", "Doran", "Selma", "Ivar"];
const LAST = ["Piedrafría", "Martillo", "Vetaoscura", "Musgo", "Hondo", "Cobrizo", "Brasa", "Raíz"];

export class Sim {
  readonly map: GameMap;
  readonly agents: Agents;
  readonly names: string[] = [];
  readonly stock: Stock = { stone: 10, ore: 0, food: 30 };
  /** Azar general de la simulación (flujo "general"). Para subsistemas, usar stream(nombre). */
  readonly random: () => number;
  readonly seed: number;
  /** El lugar de la colonia (fase 4): bioma, geología, clima, cavernas… Lo leen worldgen y los sistemas. */
  readonly site: SiteParams;
  /** Casillas excavadas por material (materials.ts): cuánto granito, hulla, cobre… sacó la colonia. */
  readonly mined = new Uint32Array(NUM_MATERIALS_CAP);
  /** Flujos de azar con nombre; su estado se guarda con la partida. */
  readonly rngs = new Map<string, Rng>();
  tick = 0;
  log: string[] = [];
  /** Registro de órdenes del jugador (para repetir la partida exactamente). */
  commandLog: LoggedCommand[] = [];
  /** Módulo de personas (lo instala registerSystems). Null hasta entonces. */
  people: PeopleAPI | null = null;
  /**
   * El saber (fase 5, src/core/saber; lo instala registerSystems). Null sin él: todo se da por sabido. Los sistemas
   * consultan `sim.saber?.unlocked(clave) ?? true` para habilitar y `sim.saber?.unlocked(clave) === true` para mejorar.
   */
  saber: SaberApi | null = null;
  /**
   * Las lenguas del mundo (fase 6, src/core/idioma; lo instala registerSystems antes de los eventos). Null sin ellas.
   * `sim.lengua?.fresh(0, "lugar", semilla)` da un nombre nuevo en la lengua de la colonia, con su traducción.
   */
  lengua: Lengua | null = null;
  /**
   * La crónica (fase 6, src/core/cronica; la instala registerSystems al final). Null sin ella. Los módulos anotan sus
   * hechos con `sim.cronica?.record({...})`: no cambia la simulación (no usa azar), pero su registro entra en la huella.
   */
  cronica: CronicaApi | null = null;
  /**
   * Bloques de estado de módulos (sistemas, personas…) leídos de una partida guardada.
   * Cada módulo restaura el suyo al instalarse y lo borra. Null en partidas nuevas.
   */
  restoreBlobs: Record<string, ArrayBuffer> | null = null;
  /** Opción que se elige sola en una carta sin respuesta (lo instala el director; sin él, la primera). */
  autoOption: ((cardId: number) => number) | null = null;
  /** True mientras se aplica la opción de una carta que nadie contestó (`expireCards`); no se guarda. */
  eligiendoSolo = false;
  /** Serializadores de módulos para el guardado: nombre → función que devuelve su bloque. */
  readonly saveHooks = new Map<string, () => ArrayBuffer>();
  /**
   * Se corren al final de cada tick y después de cada orden: dejan al día lo que un módulo arma con pereza (los
   * bancales de huertos.ts) para que leerlo entre ticks (la huella, el guardado, la pantalla) no cambie la partida.
   * Sin esto, guardar o mirar adelantaba el rearmado y la partida guardada se apartaba de la que no se guardó.
   */
  readonly settleHooks: (() => void)[] = [];
  /** Cartas de evento pendientes de respuesta del jugador. */
  cards: EventCard[] = [];
  /** Hechos para la pantalla desde la última foto (ver SimEvent). */
  events: SimEvent[] = [];
  /** Id de la próxima carta (se guarda con la partida para no repetir ids). */
  nextCardId = 1;
  private handlers = new Map<Command["type"], CommandHandler[]>();
  private systems: System[] = [];

  constructor(opts: SimOptions = {}) {
    const r = opts.restore;
    const { w = 128, h = 128, d = 10, colonists = 7 } = opts;
    const seed = r ? r.seed : (opts.seed ?? 1);
    this.seed = seed;
    this.site = cleanSite(r ? r.site : (opts.site ?? DEFAULT_SITE));
    this.saveHooks.set(SITE_BLOB, () => encodeSiteBlob(this.site, this.mined));
    this.saveHooks.set(MARCAS_BLOB, () => this.map.serializeDuenos());
    const general = this.stream("general");
    this.random = () => general.float();
    if (r) {
      // Partida guardada: el mapa, los colonos y el azar quedan exactamente como estaban.
      this.map = new GameMap(r.w, r.h, r.d);
      this.map.tiles.set(r.tiles);
      this.map.marks.set(r.marks);
      if (r.mats) this.map.mats.set(r.mats);
      this.map.cover = coverOf(this.site);
      if (r.mined) this.mined.set(r.mined.subarray(0, this.mined.length));
      this.map.version = r.mapVersion + 1; // distinto de 0: ninguna caché nueva la da por vista
      this.agents = r.agents;
      this.agents.rebuildFreeList();
      for (const n of r.names) this.names.push(n); // sin spread: decenas de miles de nombres
      Object.assign(this.stock, r.stock);
      this.tick = r.tick;
      this.log = r.log.slice();
      for (const [k, st] of r.rngs) this.stream(k).setState(st);
      return;
    }
    // Generador 4 (6c-3): con más de NIVELES_HOY niveles, lo de abajo es lo hondo de 10f (lo mismo que rehace el guardado).
    this.map = mapaBase(w, h, d, seed, this.site);
    this.agents = new Agents(Math.max(64, colonists * 2));
    const spots = this.freeSpotsNear(w >> 1, h >> 1, 0, colonists);
    for (const p of spots) this.spawn(p);
    this.say(this.site.placeName ? `La expedición llega a ${this.site.placeName}.` : "La expedición llega a la montaña.");
  }

  /** Casillas caminables en espiral alrededor de (cx, cy) en el nivel z, hasta `n`. */
  freeSpotsNear(cx: number, cy: number, z: number, n: number): number[] {
    const m = this.map;
    const out: number[] = [];
    for (let r = 0; out.length < n && r < Math.max(m.w, m.h); r++)
      for (let y = cy - r; y <= cy + r && out.length < n; y++)
        for (let x = cx - r; x <= cx + r && out.length < n; x++) {
          if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) !== r || !m.inBounds(x, y, z)) continue;
          const i = m.idx(x, y, z);
          if (m.walkable(i)) out.push(i);
        }
    return out;
  }

  /** Flujo de azar determinista con nombre estable (se crea la primera vez). */
  stream(name: string): Rng {
    let r = this.rngs.get(name);
    if (!r) {
      r = new Rng(this.seed, name);
      this.rngs.set(name, r);
    }
    return r;
  }

  /** Crea un colono. `given`: nombre ya elegido (recién nacidos, people/life.ts); si falta, se sortea. */
  spawn(pos: number, tier: Tier = Tier.Detailed, given?: string): number {
    const name = given ?? this.founderName();
    this.names.push(name);
    const id = this.agents.add(pos, this.names.length - 1, tier);
    this.people?.create(this.names.length - 1);
    return id;
  }

  /**
   * Nombre de un fundador (o de un colono creado sin módulo de personas): un nombre de pila que nadie lleve
   * todavía (REV-P2: nada de tres "Hilda"), del sexo que menos hay entre los nombrados, para que la expedición
   * llegue pareja en hombres y mujeres (fase 3: si no, hay clanes sin parejas con hijos). Apellido al azar.
   */
  private founderName(): string {
    const index = nameIndex(this.names); // O(1) por colono en vez de recorrer todos los nombres (AUD3 #5)
    const used = index.first;
    const bySex = [0, 0];
    for (const f of used) if (FOUNDER_SEX[f] !== undefined) bySex[FOUNDER_SEX[f]]++;
    const want = bySex[0] === bySex[1] ? -1 : bySex[0] < bySex[1] ? 0 : 1;
    let pool = FIRST.filter((f) => !used.has(f) && (want < 0 || FOUNDER_SEX[f] === want));
    if (pool.length === 0) pool = FIRST.filter((f) => !used.has(f));
    if (pool.length === 0) pool = FIRST;
    let name = "";
    for (let tries = 0; tries < 20; tries++) {
      name = `${pool[Math.floor(this.random() * pool.length)]} ${LAST[Math.floor(this.random() * LAST.length)]}`;
      if (!index.full.has(name)) break;
    }
    return name;
  }

  /** Registra un manejador para un tipo de orden. */
  onCommand(type: Command["type"], h: CommandHandler): void {
    const list = this.handlers.get(type) ?? [];
    list.push(h);
    this.handlers.set(type, list);
  }

  /** Muestra una carta de evento al jugador. Devuelve su id. */
  addCard(card: Omit<EventCard, "id" | "tick">): number {
    const id = this.nextCardId++;
    this.cards.push({ ...card, id, tick: this.tick });
    if (this.cards.length > MAX_CARDS) this.dropOneCard();
    return id;
  }

  /**
   * Quita la carta más vieja que menos importa: primero una informativa leída, luego una informativa sin leer y
   * solo si no queda otra, la más vieja con opciones (el director la resuelve con la opción prudente).
   */
  private dropOneCard(): void {
    let i = this.cards.findIndex((c) => c.options.length === 0 && c.read);
    if (i < 0) i = this.cards.findIndex((c) => c.options.length === 0);
    this.cards.splice(Math.max(0, i), 1);
  }

  /** Anota un hecho para la pantalla (no afecta la simulación). */
  emit(e: SimEvent): void {
    this.events.push(e);
    if (this.events.length > MAX_EVENTS) this.events.splice(0, this.events.length - MAX_EVENTS);
  }

  addSystem(s: System): void {
    this.systems.push(s);
  }

  say(msg: string): void {
    this.log.unshift(msg);
    if (this.log.length > 8) this.log.length = 8;
  }

  step(): void {
    this.tick++;
    for (const s of this.systems) if ((this.tick + s.offset) % s.period === 0) s.run(this);
    if (this.cards.length && this.tick % CARD_CHECK_EVERY === 0) this.expireCards();
    for (const f of this.settleHooks) f();
  }

  /**
   * Cartas informativas viejas: leídas, a CARD_TIMEOUT; sin leer, a INFO_CARD_MAX_AGE (AUD3-01, REV3-05).
   * Cartas con opciones sin responder tras CARD_TIMEOUT: se aplica la primera opción y se anota en el registro.
   * No pasa por el registro de órdenes: al repetir la partida se vuelve a resolver igual, en el mismo tick.
   */
  private expireCards(): void {
    const gone = (c: EventCard) => c.options.length === 0 && this.tick - c.tick >= (c.read ? CARD_TIMEOUT : INFO_CARD_MAX_AGE);
    if (this.cards.some(gone)) this.cards = this.cards.filter((c) => !gone(c));
    for (const c of this.cards.slice()) {
      if (c.options.length === 0 || this.tick - c.tick < CARD_TIMEOUT) continue;
      const k = c.auto ?? this.autoOption?.(c.id) ?? 0; // la prudente; el director evita gastar comida en una hambruna (REV3-09)
      const option = c.options[k] ?? c.options[0];
      const until = c.tick + CARD_TIMEOUT;
      const d = dateOf(until);
      // "Solo lo importante" (autopause.ts): la carta no pausó; esto es lo que queda dicho de lo que se eligió solo.
      this.say(`Se eligió por defecto: «${option}» en «${c.title}» (podías cambiarlo hasta el día ${d.day} de ${SEASONS[d.season]}).`);
      this.emit({ type: "default_choice", card: c.id, title: c.title, option, until });
      this.eligiendoSolo = true;
      try {
        this.resolve({ type: "choose", card: c.id, option: k });
      } finally {
        this.eligiendoSolo = false;
      }
    }
  }

  /** Número de sistemas registrados (lo usa la página de rendimiento). */
  get systemCount(): number {
    return this.systems.length;
  }

  // --- Órdenes del jugador ---

  /** Aplica y registra una orden del jugador. Se llama siempre entre ticks. */
  apply(cmd: Command): void {
    if (!this.validArea(cmd)) return; // AUD3-14: una zona fuera del mapa no se aplica ni se registra
    this.commandLog.push({ tick: this.tick, cmd });
    // Las marcas que deja esta orden (y lo que sus módulos hacen al recibirla) son del jugador (GameMap.deSistema).
    this.map.porJugador = true;
    try {
      this.resolve(cmd);
    } finally {
      this.map.porJugador = false;
    }
    for (const f of this.settleHooks) f();
  }

  /** "designate", "farm" y "construir" piden coordenadas enteras y un nivel dentro del mapa (x e y se recortan al dibujar). */
  private validArea(cmd: Command): boolean {
    if (cmd.type !== "designate" && cmd.type !== "farm" && cmd.type !== "construir") return true;
    const { x0, y0, x1, y1, z } = cmd;
    return [x0, y0, x1, y1, z].every(Number.isInteger) && z >= 0 && z < this.map.d;
  }

  /** Ejecuta una orden sin registrarla (la usan apply y las cartas que se resuelven solas). */
  private resolve(cmd: Command): void {
    if (cmd.type === "read_card") {
      const c = this.cards.find((k) => k.id === cmd.card);
      if (c && c.options.length === 0) c.read = true;
    } else if (cmd.type === "designate") this.designate(cmd.x0, cmd.y0, cmd.x1, cmd.y1, cmd.z, cmd.mark);
    else if (cmd.type === "farm") {
      let planted = 0;
      for (let y = Math.min(cmd.y0, cmd.y1); y <= Math.max(cmd.y0, cmd.y1); y++)
        for (let x = Math.min(cmd.x0, cmd.x1); x <= Math.max(cmd.x0, cmd.x1); x++) if (this.buildFarm(x, y, cmd.z)) planted++;
      if (planted === 0)
        this.say(this.saber && !this.saber.unlocked("huertos") ? "No se pudo plantar: nadie en el clan sabe sembrar hongos." : "No se pudo plantar: hace falta suelo libre y piedra.");
    }
    for (const h of this.handlers.get(cmd.type) ?? []) h(this, cmd);
    // Una carta respondida se cierra después de que los módulos reaccionen a la elección.
    if (cmd.type === "choose") this.cards = this.cards.filter((c) => c.id !== cmd.card);
  }

  /** Marca (o desmarca con Mark.None) un rectángulo en el nivel z. Excavar conserva las escaleras marcadas. */
  designate(x0: number, y0: number, x1: number, y1: number, z: number, mark: Mark): void {
    const m = this.map;
    if (!Number.isInteger(z) || z < 0 || z >= m.d) return;
    for (let y = Math.max(0, Math.min(y0, y1)); y <= Math.min(m.h - 1, Math.max(y0, y1)); y++)
      for (let x = Math.max(0, Math.min(x0, x1)); x <= Math.min(m.w - 1, Math.max(x0, x1)); x++) {
        const i = m.idx(x, y, z);
        if (mark === Mark.None) m.setMark(i, Mark.None);
        else if (mark === Mark.Stair && (m.tiles[i] === Tile.Open || TILE_INFO[m.tiles[i]].digTime > 0)) {
          m.setMark(i, Mark.Stair);
          // REV3-10: una escalera nueva (sin otra encima) baja un nivel: marca también la casilla de abajo si es
          // roca. Antes, la escalera marcada solo en la superficie no llevaba a ninguna parte y nadie bajaba.
          const above = z > 0 ? i - m.w * m.h : -1;
          const below = i + m.w * m.h;
          const top = above < 0 || (m.tiles[above] !== Tile.Stair && m.marks[above] !== Mark.Stair);
          if (top && z + 1 < m.d && TILE_INFO[m.tiles[below]].solid && TILE_INFO[m.tiles[below]].digTime > 0) m.setMark(below, Mark.Stair);
        }
        // Excavar no pisa una escalera marcada: la escalera ya incluye excavar (REV2-04).
        else if (TILE_INFO[m.tiles[i]].digTime > 0 && !(mark === Mark.Dig && m.marks[i] === Mark.Stair)) m.setMark(i, mark);
      }
  }

  /** Construye un huerto sobre suelo libre a cambio de piedra. */
  buildFarm(x: number, y: number, z: number): boolean {
    const m = this.map;
    if (!m.inBounds(x, y, z)) return false;
    const i = m.idx(x, y, z);
    if (m.tiles[i] !== Tile.Open || this.stock.stone < FARM_COST) return false;
    if (this.saber && !this.saber.unlocked("huertos")) return false; // nadie sabe plantar (src/core/saber)
    this.stock.stone -= FARM_COST;
    m.setTile(i, Tile.Farm);
    this.say("Se plantó un huerto de hongos.");
    return true;
  }
}

/** Piedra por casilla de bancal: vive en systems/tuning.ts (REV6C-02, la pantalla la lee sin el núcleo). */
export { FARM_COST };
