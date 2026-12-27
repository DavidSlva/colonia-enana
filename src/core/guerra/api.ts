/**
 * CONTRATO de la fase 9 ("Guerra y diplomacia", docs/diseno.md; decisión "Fase 9: guerra y diplomacia (diseño y
 * tramos)" y "Fase 9, tramo 0: el contrato" en docs/decisiones.md). Tramo 0: solo tipos, constantes, el registro de
 * ganchos y la fórmula pura de `formula.ts`. No hay estado de juego ni sistema: nada de esto se ejecuta en una
 * partida todavía, así que no cambia el `stateHash` de ninguna semilla.
 *
 * Quién implementa qué (cada tramo en su rama y sus archivos; ver la tabla "Tramos paralelos y sus contratos"):
 *  - 9a relaciones (`guerra/index.ts`, `ganas.ts`, `paz.ts`): ganas por clan, enviado, `Razon`, `Guerra`, términos
 *    (`Clausula`), peso de la guerra. Bloque GUERRA_BLOB, flujo FLUJO_GUERRA. Lee `FeHook`. Llena `GuerraView.clanes`,
 *    `guerras`, `treguas`, `prendas`.
 *  - 9b defensa y choque en la ciudad (`defensa/`): guardia, obras de defensa, postura, lances con `formula.ts`,
 *    hostiles, herida de muerte y secuelas. Bloque DEFENSA_BLOB, flujo FLUJO_CHOQUE. Lee `ArmasHook`,
 *    `LuchadoresHook`, `AmenazaHook`, `MagiaHook`. Llena `GuerraView.postura` y `guardia`.
 *  - 9c armas (`elaboracion/armas.ts`): da `ArmasHook` (dentro del bloque "elaboracion", sin cambiar su FORMAT).
 *  - 9d guerra en el mundo (`campana/`): huestes, rutas cortadas, los que marchan y el choque resumido con
 *    `formula.ts` (`resolverResumido`). Bloque CAMPANA_BLOB, flujo FLUJO_CAMPANA. Da `CampanaHook`.
 *  - 9e hijas (`ciudades/independencia.ts`): `BandoId` "hija". Bloque INDEPENDENCIA_BLOB, flujo FLUJO_INDEPENDENCIA.
 *  - 9f vista y pantalla: lee `GuerraView` (`Snapshot.guerra`, ya declarado en protocol.ts).
 *  - 9g sucesos raros y crónica: lee lo que publican 9a, 9b, 9d y 9e por este contrato.
 *  - Criaturas (diseño aparte): bando "bestia", `AmenazaHook`, `LuchadoresHook` (criaturas domadas), `MagiaHook` si
 *    hace falta. Magia y dioses (diseño aparte): `MagiaHook`, `FeHook`, razón "fe", cláusula "juramento".
 *
 * Regla de los ganchos (reglas 16 y 17 del diseño): todos son opcionales (sin ninguno, las ganas y el choque
 * funcionan igual) y ninguno se salta la causa ni el aviso. Por eso nadie llama a un gancho directo: se pasa por las
 * funciones de este archivo (`armasDe`, `luchadoresExtra`, `amenazasValidas`, `modsDe`, `ganasFe`, `perjurio`), que
 * descartan lo que llegue sin causa en palabras o sin el aviso mínimo, y pasan los golpes de muerte por `herida()`.
 *
 * Si hace falta algo más se agrega como campo opcional (nunca renombrar) y se anota en docs/decisiones.md.
 * Todo en enteros. Ticks: 1 día = 1200 (calendar.ts), 1 hora = 50.
 */
import { TICKS_PER_DAY } from "../calendar";
import type { DificultadId } from "../../content/dificultad";
import type { Sim } from "../sim";

// ─── Nombres reservados (bloques de guardado y flujos de azar) ──────────────────────────────────────────────────────

/** Bloques de guardado de la fase 9 (cada uno JSON compacto con su FORMAT 1, lo escribe su tramo). */
export const GUERRA_BLOB = "guerra"; // 9a
export const DEFENSA_BLOB = "defensa"; // 9b (también guarda "armar a todos" de 9c)
export const CAMPANA_BLOB = "campana"; // 9d
export const INDEPENDENCIA_BLOB = "independencia"; // 9e
export const BLOQUES_GUERRA = [GUERRA_BLOB, DEFENSA_BLOB, CAMPANA_BLOB, INDEPENDENCIA_BLOB] as const;

/**
 * Flujos de `sim.stream` de la fase 9. Pedir un flujo lo crea y lo guarda (entra en el hash), así que solo se piden
 * desde el sistema que los usa, nunca para leer.
 */
export const FLUJO_GUERRA = "guerra"; // 9a: ganas, enviado, términos
export const FLUJO_CHOQUE = "choque"; // 9b: lances en la ciudad mirada (y heridas de esos golpes)
export const FLUJO_CAMPANA = "campana"; // 9d: huestes y choque resumido
export const FLUJO_INDEPENDENCIA = "independencia"; // 9e
/** "defensa" queda reservado por si la defensa necesita azar propio aparte del choque (hoy no lo pide el diseño). */
export const FLUJO_DEFENSA = "defensa";
export const FLUJOS_GUERRA = [FLUJO_GUERRA, FLUJO_CHOQUE, FLUJO_CAMPANA, FLUJO_INDEPENDENCIA, FLUJO_DEFENSA] as const;

// ─── Tiempos y tramos ───────────────────────────────────────────────────────────────────────────────────────────────

export const TICKS_POR_HORA = TICKS_PER_DAY / 24; // 50

/**
 * Días mínimos entre el primer aviso ("afilan hachas") y el primer golpe, por dificultad (regla 2). La hueste de la 8c
 * suma sus 3 días de aviso encima. En caótico, el clan sin lengua común ni trato llega sin enviado, con 3 días.
 */
export const DIAS_AVISO_MIN: Readonly<Record<DificultadId, number>> = { calmo: 15, clasico: 10, caotico: 6 };
/** Días de aviso del clan mudo en caótico (los de la hueste de la 8c). */
export const DIAS_AVISO_MUDO = 3;
/** Días que espera el enviado una respuesta antes de declarar la guerra. */
export const DIAS_RESPUESTA_ENVIADO = 3;
/** Horas de juego entre la herida de muerte y la muerte (regla 10). */
export const HORAS_HERIDA_MUERTE = { min: 6, max: 24 } as const;
/** Un choque dura de 2 a 8 lances (uno por hora); nunca más de uno por día con el mismo enemigo. */
export const LANCES = { min: 2, max: 8 } as const;

/** Tramos de las ganas de guerra (regla 1). `desde` incluido. */
export type TramoGanas = "calma" | "recelo" | "afilan" | "puerta";
export const TRAMOS_GANAS: readonly { t: TramoGanas; desde: number }[] = [
  { t: "calma", desde: 0 },
  { t: "recelo", desde: 30 },
  { t: "afilan", desde: 55 },
  { t: "puerta", desde: 75 },
];
export function tramoDeGanas(ganas: number): TramoGanas {
  let t: TramoGanas = "calma";
  for (const x of TRAMOS_GANAS) if (ganas >= x.desde) t = x.t;
  return t;
}

// ─── Bandos, razones, objetivos y términos ──────────────────────────────────────────────────────────────────────────

/** Un bando: la colonia (o una ciudad nuestra), un clan N2, una hija díscola (9e) o una bestia (diseño de criaturas). */
export type BandoId =
  | { k: "colonia"; ciudad: number }
  | { k: "clan"; clan: number }
  | { k: "hija"; ciudad: number }
  | { k: "bestia"; id: number };

export function mismoBando(a: BandoId, b: BandoId): boolean {
  if (a.k !== b.k) return false;
  switch (a.k) {
    case "colonia":
    case "hija":
      return a.ciudad === (b as typeof a).ciudad;
    case "clan":
      return a.clan === (b as typeof a).clan;
    case "bestia":
      return a.id === (b as typeof a).id;
  }
}

/**
 * La razón (casus belli). `frase` nombra el hecho ("Por el grano con uña negra del año 8"); `t` el tick del hecho;
 * `peso` cuánto suma a las ganas. 9a vuelve a evaluarla contra el estado del día en que se dijo (prueba 1).
 * "fe" la da `FeHook` (magia y dioses); "bestia" la da `AmenazaHook` (criaturas); "ruptura" es de una hija (9e).
 */
export interface Razon {
  k: "agravio" | "codicia" | "rencor" | "venganza" | "ruptura" | "aliado" | "fe" | "bestia";
  frase: string;
  t: number;
  peso: number;
}

/** Lo que quiere quien declaró (o quien marcha). "someter" desde el Hierro; "comer" y "guarida", de las bestias. */
export type Objetivo = "cobrar" | "escarmentar" | "tomar" | "liberar" | "tributo" | "someter" | "socorrer" | "comer" | "guarida" | "tomar_ciudad";

/** Lo que se da o se paga en una cláusula (ids de bienes del comercio: los arma la voz del trato, 7c). */
export interface Bienes {
  /** bien → cantidad (mismas claves que la propuesta del trato). */
  [bien: string]: number;
}

/**
 * Una cláusula de los términos de paz (regla 4; como mucho cuatro por propuesta). `de` paga o cumple; `a` recibe.
 * `linea` es la frase de la carta ("Tregua de 2 años"); toda cláusula la lleva.
 */
export type Clausula = { de: BandoId; a: BandoId; linea: string } & (
  | { k: "tregua"; anios: number }
  | { k: "devolver"; bienes: Bienes; personas: number[] }
  | { k: "pagar"; bienes: Bienes }
  | { k: "tributo"; porEstacion: Bienes; anios: number }
  | { k: "prenda"; persona: number; anios: number }
  | { k: "dejar"; que: "paso" | "peaje" | "veta"; celda: number }
  | { k: "juramento"; dios: number }
  | { k: "vasallaje" }
  | { k: "matrimonio"; persona: number; con: number }
  | { k: "ciudad"; clan: number }
);
export const MAX_CLAUSULAS = 4;

/** Una guerra abierta o cerrada (la guarda 9a; aquí solo su forma para los demás tramos y la pantalla). */
export interface Guerra {
  id: number;
  atacante: BandoId;
  defensor: BandoId;
  /** Aliados que entraron, por lado (0 atacante, 1 defensor). */
  aliados: [BandoId[], BandoId[]];
  razon: Razon;
  objetivo: Objetivo;
  /** Tick de la declaración y del fin (−1 abierta). */
  desde: number;
  hasta: number;
  /** Peso de la guerra de cada lado (regla 9), 0..100. */
  peso: [number, number];
  /** Términos con que terminó ([] si sigue o si fue paz blanca). */
  terminos: Clausula[];
}

// ─── El choque ──────────────────────────────────────────────────────────────────────────────────────────────────────

/** Postura que elige el jugador al llegar una hueste (regla 8). */
export type Postura = "cerrar" | "salir" | "tratar";

/**
 * Un luchador con nombre en el frente. `combate` 0..20 (habilidad de people/), `arma` y `armadura` 0..30 (puntos que da
 * `ArmasHook`; 0 sin nada), `animo` −100..100. `criatura`: id de la criatura domada (diseño de criaturas), si lo es.
 * `causa`: de dónde sale su fuerza, en palabras ("Combate 7 y lanza de guerra buena").
 */
export interface Luchador {
  agente: number;
  persona: number;
  combate: number;
  arma: number;
  armadura: number;
  animo: number;
  criatura?: number;
  causa: string;
  /** Peleas, parte 8: se quedó helado este lance (no pega: fuerza 0; quien llama le pone armadura 0: no esquiva). */
  helado?: boolean;
}

/**
 * Un grupo que no se mira (los que marchan, un clan por sus cohortes N2, una ciudad dormida): `n` cabezas con `fuerza`
 * total (la de los `nombrados` incluida, que son parte de los `n` y reciben sus golpes por nombre), `aguante` inicial
 * (0..100; 0 = el de siempre, `AGUANTE_BASE`). `causa`: de dónde sale su fuerza ("unos 25 de los Rok, con bronce").
 */
export interface GrupoResumido {
  n: number;
  fuerza: number;
  aguante: number;
  nombrados: Luchador[];
  causa?: string;
}

/** Una trampa en el camino del atacante. `recordada`: el clan ya la vio saltar y la rodea (rinde menos, prueba 7). */
export interface TrampaEnFrente {
  id: number;
  tipo: "zanja" | "humo" | "techo" | string;
  /** Fuerza fija que quita al atacante en el lance en que salta. */
  fuerza: number;
  recordada: boolean;
  causa: string;
}

/**
 * El lugar del frente. `muro`: 0 nada, 1 muro, 2 con almenas (W18). `puerta`: aguante de la puerta trancada (0 sin
 * puerta o abierta). `ancho`: casillas de ancho del frente (0 = campo abierto, sin tope de quién pelea). `altura` y
 * `noche` ayudan a quien defiende. `trampas`: las que saltan en ESTE lance (quien maneja el choque las saca después).
 */
export interface Lugar {
  muro: 0 | 1 | 2;
  puerta: number;
  ancho: number;
  altura: boolean;
  noche: boolean;
  trampas: TrampaEnFrente[];
}

/**
 * Lo que entra a un choque. Lado 0 = `nuestros` (la colonia o, entre dos clanes, el atacante), lado 1 = `ellos`.
 * `defiende`: qué lado tiene el lugar (muro, puerta, trampas); campo agregado por el tramo 0 (el diseño no decía
 * cuál de los dos defiende cuando marchamos nosotros).
 */
export interface ChoqueEntrada {
  guerra: number;
  atacante: BandoId;
  defensor: BandoId;
  nuestros: Luchador[] | GrupoResumido;
  ellos: Luchador[] | GrupoResumido;
  lugar: Lugar;
  postura: Postura;
  defiende: 0 | 1;
}

export type Grado = "leve" | "grave" | "muerte";

/**
 * Un golpe. `bando`: el lado que lo RECIBE. `a`: agente que lo recibe (−1 si cae en uno sin nombre de un
 * `GrupoResumido`); `persona` igual. `de`: qué lo hirió, en palabras. Para "muerte": `avisoHoras` de 6 a 24 (0 si
 * mata en el acto, solo en caótico: `enElActo`). En calmo no hay "muerte": baja a "grave" con secuela.
 * `secuela`: deja una (una de cada tres graves; regla 10).
 */
export interface Golpe {
  lance: number;
  bando: 0 | 1;
  a: number;
  persona: number;
  grado: Grado;
  de: string;
  avisoHoras: number;
  enElActo: boolean;
  secuela: boolean;
  /**
   * La guerra, parte 1 (la batalla de verdad): el tick del golpe, el agente nuestro que lo dio (bando 1) y la ranura
   * de dibujo del de ellos que lo dio (bando 0) o lo recibió (bando 1). Opcionales: el choque por lances no los pone.
   */
  t?: number;
  da?: number;
  ix?: number;
}

/** Lo que se llevó el que ganó (lo llena quien maneja el choque: 9b o 9d). */
export interface Botin {
  bienes: Bienes;
  cautivos: number[];
  estandarte?: BandoId;
}

export interface ChoqueResultado {
  golpes: Golpe[];
  /** Quién cedió primero (su aguante llegó a AGUANTE_ROTO); null si nadie cedió en los lances. */
  cede: "nosotros" | "ellos" | null;
  lances: number;
  botin: Botin;
  /** Aguante final de cada lado y aguante de la puerta. */
  aguante: [number, number];
  puerta: number;
  /** Causas en palabras para la carta y el "¿Por qué?" (fuerzas, lugar, trampas, magia). */
  causas: string[];
}

/**
 * Un modificador de magia o criaturas (MagiaHook, LuchadoresHook): cambia la fuerza en % y el aguante en puntos del
 * lado `bando`, y puede traer golpes (con los mismos grados y la misma regla de aviso). Nunca sin `causa` en palabras
 * ("Su hechicera nubló la boca: −20 %"); uno sin causa se descarta.
 */
export interface Modificador {
  bando: 0 | 1;
  fuerzaPct: number;
  aguante: number;
  golpes: Golpe[];
  causa: string;
  /** Aguante que suma (o resta) a la puerta trancada de quien defiende, si `bando` es el que defiende (la marca de
   * guarda de la magia). Se aplica una vez, en el lance en que llega. */
  puerta?: number;
}

// ─── Lo que ve la pantalla (Snapshot.guerra) ────────────────────────────────────────────────────────────────────────

export interface CausaVista {
  frase: string;
  p: number;
}

/** GuerraView: lo arman 9a (clanes, guerras, treguas, prendas) y 9b (postura, guardia); lo dibuja 9f. */
export interface GuerraView {
  /** Sube cuando algo cambia (la pantalla rearma solo entonces). */
  version: number;
  clanes: { bando: BandoId; nombre: string; ganas: number; tramo: TramoGanas; causas: CausaVista[] }[];
  guerras: {
    id: number;
    contra: BandoId;
    nombre: string;
    razon: string;
    objetivo: Objetivo;
    peso: [number, number];
    choques: number;
    desde: number;
  }[];
  /** La carta de la postura, si hay una hueste a la puerta. */
  postura: { guerra: number; quienes: string; cuantos: number; espera: Record<Postura, string> } | null;
  guardia: { nivel: "pocos" | "justo" | "muchos"; n: number; armarATodos: boolean; costo: string };
  treguas: { con: BandoId; nombre: string; hasta: number }[];
  prendas: { persona: number; nombre: string; con: BandoId; hasta: number; nuestra: boolean }[];
}

// ─── Ganchos ────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Armas y armadura de un agente (9c): puntos 0..30 y la causa ("lanza de guerra buena, rodela de cuero"). */
export interface ArmasHook {
  fuerza(agente: number): { arma: number; armadura: number; causa: string };
}

/** Luchadores extra de una ciudad (criaturas domadas, monturas: diseño de criaturas). */
export interface LuchadoresHook {
  extra(ciudad: number): Luchador[];
}

/**
 * Una bestia que viene (diseño de criaturas). `causa`: por qué viene ("su cría murió en la trampa"); `aviso`: lo que
 * se ve antes (rastro, ruido, rumor). `avisoTick` cuándo se da el aviso y `llegaTick` cuándo llega: entre los dos al
 * menos AVISO_BESTIA_MIN_TICKS. Entra al choque como bando { k: "bestia" } sin enviado ni términos.
 */
export interface AmenazaBestia {
  bando: { k: "bestia"; id: number };
  objetivo: Objetivo;
  grupo: GrupoResumido;
  causa: string;
  aviso: string;
  avisoTick: number;
  llegaTick: number;
  /** La razón "bestia" con la frase del apetito (o de la cría que venga), para la crónica y el "¿Por qué?". */
  razon?: Razon;
  /** El escalón de la escalera de avisos de las criaturas ("rastro", "ronda", "llegada"…), si lo dan. */
  escalon?: string;
}
/** Aviso mínimo de una bestia: dos días (C4: la ronda de una Grande dura al menos 2 días, decisión "Fase 8e, tramo C4"). */
export const AVISO_BESTIA_MIN_TICKS = 2 * TICKS_PER_DAY;

export interface AmenazaHook {
  pendientes(): AmenazaBestia[];
}

/** Magia en el choque (diseño de magia): modificadores por lado y lo que se sabe de la magia de un bando. */
export interface MagiaHook {
  lance(entrada: ChoqueEntrada, bando: 0 | 1): Modificador[];
  conocida(bando: BandoId): string[];
}

/** Dioses (diseño de magia y dioses): lo que un dios suma a las ganas de un clan, y el efecto de un perjurio. */
export interface FeHook {
  ganas(clan: number): { p: number; frase: string } | null;
  /** Lo que pasa si `bando` rompe una tregua jurada ante `dios`; devuelve la frase que la carta dice ANTES. */
  perjurio(bando: BandoId, dios: number): string;
}

/** Los que marchan y las huestes del mundo (9d). Lo usan 9a (marchar), 9e (sofocar) y 9b (ciudad dormida). */
export interface Marcha {
  id: number;
  guerra: number;
  de: BandoId;
  contra: BandoId;
  objetivo: Objetivo;
  /** Agentes o personas que van (los nuestros, con nombre). */
  personas: number[];
  /** Celda del mundo donde está y día de llegada. */
  celda: number;
  llega: number;
}
export interface CampanaHook {
  enviar(guerra: number, de: BandoId, contra: BandoId, objetivo: Objetivo, personas: number[], comida: number): Marcha | null;
  enCamino(): Marcha[];
  /** Una ciudad dormida asediada: choque resumido y su noticia. */
  asedioDormida?(ciudad: number, contra: BandoId): ChoqueResultado | null;
}

/** El registro donde se enchufa cada tramo (y criaturas, magia y dioses). Sin estado guardado: se arma al instalar. */
export interface GanchosGuerra {
  armas: ArmasHook | null; // 9c
  campana: CampanaHook | null; // 9d
  luchadores: LuchadoresHook[]; // criaturas
  amenazas: AmenazaHook[]; // criaturas
  magia: MagiaHook[]; // magia
  fe: FeHook[]; // dioses
}

const registro = new WeakMap<object, GanchosGuerra>();

/** El registro de una partida (se crea vacío la primera vez). Cada `Sim` tiene el suyo (varias ciudades, pruebas). */
export function ganchosDe(sim: Sim | object): GanchosGuerra {
  let g = registro.get(sim);
  if (!g) {
    g = { armas: null, campana: null, luchadores: [], amenazas: [], magia: [], fe: [] };
    registro.set(sim, g);
  }
  return g;
}

const conTexto = (s: string | undefined | null): boolean => !!s && s.trim().length > 0;

/** Armas de un agente: sin `ArmasHook` o sin causa, nada (0 y 0). */
export function armasDe(g: GanchosGuerra, agente: number): { arma: number; armadura: number; causa: string } {
  const r = g.armas?.fuerza(agente);
  if (!r || !conTexto(r.causa)) return { arma: 0, armadura: 0, causa: "sin armas" };
  return { arma: Math.max(0, r.arma | 0), armadura: Math.max(0, r.armadura | 0), causa: r.causa };
}

/** Luchadores extra de una ciudad (los que llegan sin causa se descartan). */
export function luchadoresExtra(g: GanchosGuerra, ciudad: number): Luchador[] {
  const out: Luchador[] = [];
  for (const h of g.luchadores) for (const l of h.extra(ciudad)) if (conTexto(l.causa)) out.push(l);
  return out;
}

/** Bestias que vienen con causa, aviso dicho y el aviso mínimo cumplido. */
export function amenazasValidas(g: GanchosGuerra): AmenazaBestia[] {
  const out: AmenazaBestia[] = [];
  for (const h of g.amenazas)
    for (const a of h.pendientes())
      if (conTexto(a.causa) && conTexto(a.aviso) && a.llegaTick - a.avisoTick >= AVISO_BESTIA_MIN_TICKS) out.push(a);
  return out;
}

/** Modificadores de magia para un lado de un choque; los que no traen causa se descartan. */
export function modsDe(g: GanchosGuerra, entrada: ChoqueEntrada, bando: 0 | 1): Modificador[] {
  const out: Modificador[] = [];
  for (const h of g.magia) for (const m of h.lance(entrada, bando)) if (modValido(m)) out.push(m);
  return out;
}

/** Lo que la magia de un bando tiene de sabido (para la carta de la postura). */
export function magiaConocida(g: GanchosGuerra, bando: BandoId): string[] {
  const out: string[] = [];
  for (const h of g.magia) for (const s of h.conocida(bando)) if (conTexto(s)) out.push(s);
  return out;
}

/** Lo que la fe suma a las ganas de un clan: cada parte con su frase (las que no la traen no cuentan). */
export function ganasFe(g: GanchosGuerra, clan: number): CausaVista[] {
  const out: CausaVista[] = [];
  for (const h of g.fe) {
    const r = h.ganas(clan);
    if (r && conTexto(r.frase) && r.p !== 0) out.push({ frase: r.frase, p: r.p | 0 });
  }
  return out;
}

/** Las frases de lo que pasaría al romper una tregua jurada (para decirlo antes, en la carta). */
export function perjurio(g: GanchosGuerra, bando: BandoId, dios: number): string[] {
  const out: string[] = [];
  for (const h of g.fe) {
    const s = h.perjurio(bando, dios);
    if (conTexto(s)) out.push(s);
  }
  return out;
}

/** Un modificador vale solo con causa en palabras. */
export function modValido(m: Modificador): boolean {
  return conTexto(m.causa);
}

// ─── Agregado por 9a (2026-12-23): la costura con la defensa (9b) ───────────────────────────────────────────────────

/**
 * Una hueste a la puerta a la que no se le dio lo que pedía (la salida "No darles nada" de la 8c). La manda 9a a la
 * defensa: `guerra` es la guerra abierta con ese clan (9a la abre si no la había), `pide` lo que pedía.
 */
export interface HuesteALaPuerta {
  guerra: number;
  clan: number;
  n: number;
  pide: Bienes;
  razon: string;
}

/**
 * Lo que la defensa (9b, `defensaOf(sim)`) le da a 9a. 9b lo registra con `registrarDefensa(sim, hook)` al instalarse.
 *  - `fuerzaVista()`: nuestra fuerza que los clanes VEN (muros, guardia, una victoria reciente), con su frase; resta a
 *    las ganas (regla 1). null si no hay nada que ver.
 *  - `hueste(h)`: una hueste a la puerta sin pago: 9b pide la postura y resuelve el choque, y al terminar llama a
 *    `guerraOf(sim).registrarChoque(res, h.guerra)`. Devuelve true si se hizo cargo; false para que 9a use el choque
 *    por defecto (`choqueSinDefensa` de guerra/index.ts: se cierran como pueden y se llevan lo de afuera, sin sangre).
 *  - `vista()`: la postura pedida y la guardia para `GuerraView`.
 * Sin defensa registrada, las ganas y la guerra funcionan igual (regla de los ganchos).
 */
export interface DefensaHook {
  fuerzaVista(): CausaVista | null;
  hueste(h: HuesteALaPuerta): boolean;
  vista?(): Pick<GuerraView, "postura" | "guardia">;
  /**
   * Asalto a cabos: `n` de ese bando llegan como cautivos con la marcha que asaltó su ciudad (los vigila la defensa,
   * comen y vuelven con la paz por `liberarCautivos`, que les devuelve la gente a su clan). Devuelve cuántos quedaron.
   */
  cautivos?(bando: BandoId, n: number, nombre: string): number;
}

const defensas = new WeakMap<object, DefensaHook>();
export function registrarDefensa(sim: Sim | object, h: DefensaHook | null): void {
  if (h) defensas.set(sim, h);
  else defensas.delete(sim);
}
export function defensaDe(sim: Sim | object): DefensaHook | null {
  return defensas.get(sim) ?? null;
}

// ─── Agregado del tramo 9g: lo que los sucesos raros de guerra dejan en las ganas ─────────────────────────────────────
/**
 * Una parte de las ganas que deja un suceso raro de guerra (9g, `events/rarezas/guerra.ts`): el espía que contó lo que
 * guardamos (codicia), la batalla que los dos cuentan como suya (rencor), el que no dejamos volver y les dice por dónde
 * entrar (ocasión), la hueste que la nieve se comió (peso, resta). Cada una con su frase y el tick del hecho; dura lo
 * que diga su eslabón y sale del estado guardado de los sucesos raros, así el "¿Por qué 62?" la vuelve a armar igual.
 */
export interface ParteRara {
  k: "codicia" | "rencor" | "ocasion" | "peso";
  p: number;
  frase: string;
  t: number;
}
export interface GanasRarasHook {
  partes(clan: number): ParteRara[];
}
const ganasRaras = new WeakMap<object, GanasRarasHook>();
export function registrarGanasRaras(sim: Sim | object, h: GanasRarasHook | null): void {
  if (h) ganasRaras.set(sim, h);
  else ganasRaras.delete(sim);
}
/** Las partes raras de un clan (las que llegan sin frase o en 0 se descartan). Sin gancho, ninguna. */
export function partesRaras(sim: Sim | object, clan: number): ParteRara[] {
  const h = ganasRaras.get(sim);
  if (!h) return [];
  return h.partes(clan).filter((p) => conTexto(p.frase) && p.p !== 0);
}

// ─── Agregado del tramo 9e: lo que la guerra civil con una hija publica (para los sucesos raros de 9g) ────────────────
/**
 * Parientes en los dos bandos de una guerra civil (9e, `ciudades/independencia.ts`): `aqui` es un colono vivo de la
 * ciudad mirada (PersonId) y `alla` un nombrado de la hija con el mismo apellido. Es la costura de "Los dos hermanos"
 * y del momento "Hermano contra hermano" (9g): 9e no decide si se perdonan; solo dice quiénes podrían encontrarse.
 */
export interface ParientesEnBandos {
  aqui: number;
  alla: string;
  apellido: string;
}
/** Un choque de una guerra civil, tal como llegó (después de que la enfermería decidió los golpes de muerte de ellos). */
export interface ChoqueCivil {
  ciudad: number;
  nombre: string;
  guerra: number;
  t: number;
  parientes: ParientesEnBandos[];
  res: ChoqueResultado;
}
export interface HijasHook {
  /** Las guerras civiles abiertas (con marcha o esperándola). */
  civiles(): { ciudad: number; nombre: string; guerra: number; desde: number }[];
  /** Parientes en los dos bandos con esa hija (pocos, en orden; vacío si no hay). */
  parientesEnBandos(ciudad: number): ParientesEnBandos[];
  /** La ciudad que fue ese clan (una hija que se fue), o −1. */
  hijaDeClan(clan: number): number;
}
const hijas = new WeakMap<object, HijasHook>();
const oyentesCivil = new WeakMap<object, ((c: ChoqueCivil) => void)[]>();
export function registrarHijas(sim: Sim | object, h: HijasHook | null): void {
  if (h) hijas.set(sim, h);
  else hijas.delete(sim);
}
export function hijasDe(sim: Sim | object): HijasHook | null {
  return hijas.get(sim) ?? null;
}
/** 9g se suscribe a los choques civiles (sin estado: se vuelve a suscribir al instalarse en cada Sim). */
export function alChoqueCivil(sim: Sim | object, f: (c: ChoqueCivil) => void): void {
  const l = oyentesCivil.get(sim) ?? [];
  l.push(f);
  oyentesCivil.set(sim, l);
}
/** Lo llama 9e en cada choque civil. */
export function avisarChoqueCivil(sim: Sim | object, c: ChoqueCivil): void {
  for (const f of oyentesCivil.get(sim) ?? []) f(c);
}

// ─── Agregado por criaturas C5 (2026-12-24): lo que las criaturas suman al choque ─────────────────────────────────

/**
 * Los `Modificador` de las criaturas (docs/diseno.md, "Criaturas fantásticas", gancho con la fase 9: "el foso, la
 * campana de hueso que avisa, una brasilla que alumbra la boca", siempre con su `causa`). Lo registra
 * src/core/criaturas/oficios.ts con `registrarCriaturasChoque(sim, hook)`; el choque de la defensa (9b) los suma con
 * `modsCriaturas` junto a los de la magia. Aparte de `GanchosGuerra` (un registro propio, como `registrarDefensa`) para
 * no cambiar su forma: sin registro, ningún modificador y el choque es el de antes.
 */
export interface CriaturasChoqueHook {
  lance(entrada: ChoqueEntrada, bando: 0 | 1): Modificador[];
}

const criaturasChoque = new WeakMap<object, CriaturasChoqueHook>();
export function registrarCriaturasChoque(sim: Sim | object, h: CriaturasChoqueHook | null): void {
  if (h) criaturasChoque.set(sim, h);
  else criaturasChoque.delete(sim);
}
/** Modificadores de criaturas para un lado de un choque; los que no traen causa se descartan. */
export function modsCriaturas(sim: Sim | object, entrada: ChoqueEntrada, bando: 0 | 1): Modificador[] {
  const h = criaturasChoque.get(sim);
  if (!h) return [];
  return h.lance(entrada, bando).filter(modValido);
}

// ─── Agregado del tramo 11f (2026-12-25): la conquista (src/core/conquista) ─────────────────────────────────────────
/**
 * El objetivo "tomar_ciudad" (la marcha de la 9d que asalta la ciudad de un clan; en `Objetivo`) y la cláusula
 * `{ k: "ciudad", clan }` de los términos de paz (en `Clausula`: `de` el clan entrega su ciudad a `a`, la colonia). La
 * 9a la aplica sin hacer nada (su `default`): quien entrega y ocupa es 11f. Desde el Vapor (`ERA_CONQUISTA`).
 */
export const OBJETIVO_TOMAR_CIUDAD: Objetivo = "tomar_ciudad";
export type ClausulaCiudad = Extract<Clausula, { k: "ciudad" }>;
