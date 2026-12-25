/**
 * CONTRATO de "Magia y dioses" (tramo MD0; docs/diseno.md, "Magia y dioses", "Tramos paralelos y sus contratos";
 * decisión "Magia y dioses: diseño" de docs/decisiones.md). Solo tipos, nombres reservados, umbrales y una
 * implementación nula: nada de esto corre todavía. Lo llenan los tramos:
 *  - MD1 (`dioses/index.ts`, `dioses/ofensas.ts`): despertar, poder, ofensas, escalera de actos, votos, celos, súplica,
 *    antojos; da `diosesOf(sim): DiosesApi` y llena `st.arcano` (events/state.ts) con sus favores y castigos.
 *  - MD3 (`dioses/maldiciones.ts`, `dioses/reliquias.ts`): profanación, `Maldicion`, reliquias consagradas.
 *  - MD5 (vista): lee `DiosesFoto` en `Snapshot.tres.dioses`.
 *  - MD6 (el mundo): dioses de la historia previa y de los clanes; da `FeHook` a la fase 9.
 *
 * Reglas que valen para todos los tramos:
 *  - El dios ES el espíritu de la roca despierto (`Spirit` de lore/state.ts, por su índice en `Lore.st.spirits`): el
 *    bloque "tradicion" no cambia. Mientras ninguno despierte, la partida es la misma que sin el módulo (prueba T2):
 *    ningún flujo viejo saca un número de más y los flujos propios (abajo) no se crean hasta que hagan falta.
 *  - Ningún castigo sin ofensa pendiente ni sin aviso de `Dificultad.diosAvisoDias` días (cimiento 16). Los antojos,
 *    celos, regalos de doble filo y desbordes van sin aviso, pero con su cadena de causas (`Eslabon`) después.
 *  - Todo en enteros; azar solo de los flujos de abajo.
 *
 * Ganchos con los contratos vecinos (mandan los suyos; aquí no se redefinen):
 *  - Criaturas: `MagiaCriaturasHook` de `src/core/criaturas/api.ts` (`donDe`, `esencia`, `alMorir`, `ofrenda`); la
 *    magia le suma solo `MudadoHook` (src/core/magia/api.ts).
 *  - Fase 9: `FeHook { ganas(clan), perjurio(bando, dios) }` y `MagiaHook { lance(entrada, bando), conocida(bando) }` de
 *    `src/core/guerra/api.ts`. MD6 da `FeHook` y MD2 `MagiaHook` con los tipos de allá.
 */
import type { Esfera } from "../../content/types";

// ---------------------------------------------------------------------------------------------
// Nombres reservados: bloques de guardado (sim.saveHooks) y flujos de azar (sim.stream)
// ---------------------------------------------------------------------------------------------

/** Bloque de los dioses despiertos (MD1), JSON. */
export const DIOSES_BLOB = "dioses";
/** FORMAT 2 (MD7): la lista `nacidos` de los espíritus de las eras; un bloque sin ellos se escribe como 1, y el 1 carga. */
export const DIOSES_FORMAT = 2;
/** Bloque de las maldiciones y reliquias (MD3), JSON. */
export const MALDICIONES_BLOB = "maldiciones";
export const MALDICIONES_FORMAT = 1;

/** Despertar, poder y ofensas (MD1). */
export const DIOSES_STREAM = "dioses";
/** La escalera de actos: señal, favor, castigo, milagro, avatar (MD1). */
export const DIOSES_ACTOS_STREAM = "dioses-actos";
/** Lo desquiciado de los dioses: antojos, celos, doble filo, tomar partido (MD1). Aparte para que su frecuencia no mueva los demás actos. */
export const DIOSES_ANTOJO_STREAM = "dioses-antojo";
/** Maldiciones: a quién, cuál, linaje (MD3). */
export const MALDICION_STREAM = "maldicion";
/** El nacimiento de los espíritus de las eras (MD7): nombre, epíteto, forma, mito. Solo desde el primero. */
export const DIOSES_ERAS_STREAM = "dioses-eras";

/** Todos los nombres de bloque y de flujo de "Magia y dioses" (los de la magia, en magia/api.ts). */
export const BLOQUES_DIOSES = [DIOSES_BLOB, MALDICIONES_BLOB] as const;
export const FLUJOS_DIOSES = [DIOSES_STREAM, DIOSES_ACTOS_STREAM, DIOSES_ANTOJO_STREAM, MALDICION_STREAM, DIOSES_ERAS_STREAM] as const;

// ---------------------------------------------------------------------------------------------
// Umbrales del diseño (enteros)
// ---------------------------------------------------------------------------------------------

/** Despertar: días seguidos con todo junto; altar desde hace (días); creyentes (o un tercio de los adultos, lo menor); favor. */
export const DESPIERTA_DIAS = 30;
export const DESPIERTA_ALTAR_ANIOS = 1;
export const DESPIERTA_CREYENTES = 5;
export const DESPIERTA_FAVOR = 30;
/** Se duerme: años seguidos con menos de `DUERME_CREYENTES`. */
export const DUERME_ANIOS = 10;
export const DUERME_CREYENTES = 2;

/** Poder (0..100, puro): lo que suma cada cosa y desde cuánto puede cada acto. */
export const PODER_ALTAR = 10;
export const PODER_TEMPLO = 20;
export const PODER_RELIQUIA = 5;
export const PODER_RELIQUIAS_TOPE = 15;
export const PODER_SENAL = 10;
export const PODER_FAVOR = 30;
/** Desde aquí un dios puede tomar partido en un pleito, una sucesión o un cisma (lo desquiciado). */
export const PODER_PARTIDO = 50;
export const PODER_MILAGRO = 60;
export const PODER_AVATAR = 85;

/** Favor (`Spirit.fa`, -100..100): desde cuánto da favores, desde cuánto (hacia abajo) avisa, y los saltos. */
export const FAVOR_DA = 30;
export const FAVOR_ENOJADO = -30;
/** Tras cobrarse un castigo, el favor vuelve aquí. */
export const FAVOR_COBRADO = -10;
export const VOTO_ROTO = -40;
/** Cada creyente que se pasa de credo baja esto al dios que deja (celos). */
export const CELOS_PASO = -3;
/** Hablar con un muerto (la Callada) baja esto a los demás dioses (no al de la muerte). */
export const CALLADA_OFENSA = -15;

/** Como mucho un favor por estación y dios; un milagro por dios cada tantos años. */
export const FAVORES_POR_ESTACION = 1;
export const MILAGRO_CADA_ANIOS = 10;
/** Ofensas pendientes por dios y votos abiertos por colonia (tope del bloque). */
export const OFENSAS_TOPE = 8;
export const VOTOS_TOPE = 16;

// ---------------------------------------------------------------------------------------------
// Tipos
// ---------------------------------------------------------------------------------------------

/** Lo que hace un dios despierto: la escalera (señal..avatar) y lo desquiciado (antojo..partido). */
export type ActoK = "senal" | "favor" | "aviso" | "castigo" | "milagro" | "avatar" | "antojo" | "celos" | "doble_filo" | "partido";
export const ACTOS: readonly ActoK[] = ["senal", "favor", "aviso", "castigo", "milagro", "avatar", "antojo", "celos", "doble_filo", "partido"];
/** Actos que nunca llevan aviso antes (sí su cadena de causas después: prueba T10). */
export const ACTOS_SIN_AVISO: readonly ActoK[] = ["senal", "favor", "antojo", "celos", "doble_filo", "partido"];

/**
 * Un eslabón de la cadena que arma el "¿Por qué?" de una carta o un hecho: el hecho de la crónica (`Hecho.id` de
 * cronica/api.ts; -1 si todavía no se escribió) y la causa en una línea (≤ LIMITES.causa). La cadena va de lo más
 * viejo a lo último y se corta en `CADENA_MAX` (cada eslabón se toca y abre su hecho).
 */
export interface Eslabon {
  hecho: number;
  causa: string;
}
export const CADENA_MAX = 5;

/** Lo que ofende: lo de la esfera principal del dios (su doctrina), profanar algo suyo o romper un voto. */
export type OfensaK = Esfera | "profanacion" | "voto";

/**
 * Una ofensa pendiente. `dia`: día de la partida en que pasó (1 = primero); `avisoDia`: día en que se dio su aviso
 * (-1 = todavía no). `persona`: quien la hizo (-1 = la colonia); `casilla`: dónde (-1 = ninguna). `orden`: si nació de
 * una orden del jugador (la carta lo dice: "Lo hizo Ovo por orden tuya").
 */
export interface Ofensa {
  dios: number;
  k: OfensaK;
  causa: string;
  dia: number;
  avisoDia: number;
  persona: number;
  casilla?: number;
  orden?: boolean;
}

/**
 * Un voto: la deuda con un dios. `que`: lo que se prometió en palabras ("un templo en un año"); `plazo`: día límite;
 * `de`: quien prometió (-1 = la colonia; si muere, la colonia sigue debiendo). `por`: qué lo dejó (milagro, ruego
 * grande, juramento de una tregua de la fase 9).
 */
export interface Voto {
  dios: number;
  que: string;
  plazo: number;
  de: number;
  por?: "milagro" | "ruego" | "juramento" | "otro_dios";
}

/** De dónde viene un dios: un espíritu propio, uno olvidado de un santuario (8a/8b) o uno nuevo de una era. */
export type OrigenDios = "propio" | "olvidado" | "nuevo";

/**
 * Lo que se guarda de un dios (bloque "dioses", MD1). `espiritu`: índice en `Lore.st.spirits`. Días de la partida
 * (-1 = nunca): `despierto` (desde cuándo), `dormido` (cuándo se durmió por última vez), `ultimoFavor`,
 * `ultimoMilagro`; `tocado`: persona tocada en esta generación (-1 = nadie).
 */
export interface DiosEstado {
  espiritu: number;
  origen: OrigenDios;
  despierto: number;
  dormido: number;
  ofensas: Ofensa[];
  votos: Voto[];
  ultimoFavor: number;
  ultimoMilagro: number;
  tocado: number;
}

/** Un renglón del poder, como el respaldo de la Voz ("12 creyentes +38", "Templo +20"). */
export interface PoderRenglon {
  texto: string;
  n: number;
}

/** Respuesta a un ruego (`pedir`): sí; no responde (con favor bajo u ofensa sin expiar); sin poder para eso. */
export type RespuestaRuego = "si" | "no_responde" | "sin_poder";

/** La API de los dioses: la consultan los sistemas, la magia (MD2), la sociedad y la pantalla. */
export interface DiosesApi {
  /** ¿El espíritu (índice en `Lore.st.spirits`) está despierto? */
  despierto(espiritu: number): boolean;
  /** Poder de 0 a 100 con sus renglones (puro: no se guarda). */
  poder(espiritu: number): { total: number; causas: PoderRenglon[] };
  /** Lo llaman los sistemas cuando pasa una cosa que ofende, en el momento (sin barrer el mapa). */
  ofender(k: OfensaK, causa: string, persona: number, casilla?: number): void;
  /** Para el aviso en la tarjeta ANTES del toque: "Ofende a Bruma: es una pared grabada", o null si no ofende. Puro. */
  ofenderia(k: OfensaK, casilla?: number): string | null;
  /** Un ruego de quien sabe (MD2): pide el favor de una esfera del dios. */
  pedir(espiritu: number, favor: Esfera, quien: number): RespuestaRuego;
}

/** La API sin dioses: nada despierto, nada ofende, nadie responde. Es lo que ven los sistemas hasta MD1. */
export const DIOSES_NULOS: DiosesApi = {
  despierto: () => false,
  poder: () => ({ total: 0, causas: [] }),
  ofender: () => {},
  ofenderia: () => null,
  pedir: () => "sin_poder",
};

/** Las tres maldiciones (MD3): no duerme; lo que cocina se agria; se vuelve criatura en las noches de su dios. */
export type MaldicionK = "desvelado" | "seco" | "mudado";
export const MALDICIONES: readonly MaldicionK[] = ["desvelado", "seco", "mudado"];

/**
 * Una maldición sobre una persona (bloque "maldiciones", MD3). `dios`: espíritu que la echó; `causa`: la profanación
 * en palabras; `dia`: cuándo cayó; `sabida`: la colonia ya lo sabe (lo vio); `carta`: el jugador recibió la carta en el
 * momento (falso solo para "lo escondido entre nosotros", el migrante que llega maldito); `linaje`: pasó de un padre
 * (solo con `Dificultad.maldicionLinaje`).
 */
export interface Maldicion {
  persona: number;
  k: MaldicionK;
  dios: number;
  causa: string;
  dia: number;
  sabida: boolean;
  carta: boolean;
  linaje?: boolean;
}

/** Lo que muestra el panel "Dioses y espíritus" de un dios despierto (MD1 lo arma; la pantalla, MD5, lo dibuja). */
export interface DiosVista {
  espiritu: number;
  nombre: string;
  epiteto: string;
  origen: OrigenDios;
  poder: number;
  poderCausas: PoderRenglon[];
  favor: number;
  /** Lo que lo ofende, en una línea. */
  ofende: string;
  /** Lo último que dio y lo último que cobró (frases, "" si nada). */
  dio: string;
  cobro: string;
  votos: { que: string; quedan: number }[];
  ofensas: { causa: string; avisoEn: number }[];
  creyentes: number;
  /** Tinta (0..9) que sale del nombre. */
  tinta: number;
}

export interface DiosesVista {
  dioses: DiosVista[];
  /** Quien reza por todos (-1 = nadie). */
  rezaPorTodos: number;
  /** Hay al menos uno despierto: el panel 🗿 se llama "Dioses y espíritus". */
  alguno: boolean;
}

/** Lo que la vista 3D necesita de los dioses del nivel visible (MD5; va en `Snapshot.tres.dioses`). */
export interface DiosesFoto {
  /** Altares: casilla, tinta (0..9) y estado (0 dormido, 1 despierto, 2 enfriado, 3 profanado; 4 caído, el de un santuario de antes en su ruina: lo agrega el worker desde `ruinasOf(sim).altaresCaidos()`, MD6), de a tres. */
  altares: Int32Array;
  /** Columnas de luz y partículas activas: casilla, tinta, esfera (índice de ESFERAS), de a tres (tope 12). */
  luces: Int32Array;
  /** Avatar que anda (uno a la vez): casilla, tinta, forma (índice en ESFERAS_DEF.forma de su esfera); vacío sin avatar. */
  avatar: Int32Array;
  /**
   * MD3: los malditos del nivel, de a tres: agente, maldición (índice de MALDICIONES) y la especie en que anda el
   * Mudado esta noche (−1 si no; `SPECIES` de systems/fauna.ts). Ausente sin malditos.
   */
  malditos?: Int32Array;
  /** MD3: reliquias por altar, de a tres: casilla del altar, tinta y cuántas. Ausente sin reliquias. */
  reliquias?: Int32Array;
}

/**
 * Detonantes divinos y arcanos para los sucesos raros (6d): lo que un acto o un desborde deja como gancho
 * (`Gancho.k` de events/rarezas/estado.ts) para que otro suceso lo use como causa. Ver events/rarezas/arcano.ts.
 */
export interface DetonanteArcano {
  /** "dios:castigo", "magia:desborde:marca"…: el prefijo de la crónica y lo que pasó. */
  k: string;
  /** Espíritu (-1 si es magia sin dios). */
  dios: number;
  persona: number;
  casilla: number;
  dia: number;
  cadena: Eslabon[];
}

/** Recorta una cadena a sus `CADENA_MAX` últimos eslabones (los más cercanos al hecho). Pura. */
export function cadenaCorta(c: readonly Eslabon[]): Eslabon[] {
  return c.length <= CADENA_MAX ? c.slice() : c.slice(c.length - CADENA_MAX);
}

/** Tinta de un dios (0..9) desde su nombre: FNV-1a en enteros, igual en el worker y en la pantalla. */
export function tintaDe(nombre: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < nombre.length; i++) h = Math.imul(h ^ nombre.charCodeAt(i), 0x01000193);
  return (h >>> 0) % 10;
}
