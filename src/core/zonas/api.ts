/**
 * CONTRATO de las zonas del jugador (docs/diseno.md, "Enfermería y zonas", "Zonas en general: las reglas"; decisión
 * "Enfermería y zonas (diseño y tramos)" en docs/decisiones.md). Tramo EZ0: solo tipos, constantes y la API nula. No
 * hay estado ni sistema: nada de esto corre en una partida todavía (el `stateHash` no cambia).
 *
 *  - Z1 (`zonas/index.ts`): las zonas y los destinos, sus órdenes (`OrdenZona`), el índice por página de 256 casillas;
 *    el plano y las obras las respetan. Bloque ZONAS_BLOB (JSON, FORMAT 1). Expone `zonasOf(sim)` con esta `ZonasApi`.
 *  - Z2 (`client/zonas-ui.ts`, `tres/modelos/zonas.ts`): la tira 🗺 Zonas, el relleno de un toque, el rectángulo con
 *    ✓ ✕, la tarjeta y los postes. Lee `ZonasView` (`Snapshot.zonas`).
 *
 * Las zonas deducidas (función del cuarto, `CuartoFn`; parcelas del plano, `Zona`) no son de este contrato: aquí solo
 * van las que marca el jugador, que siempre ganan.
 */

/** Bloque de guardado de las zonas (JSON, FORMAT 1). Lo escribe Z1. Las zonas no usan azar: no hay flujo. */
export const ZONAS_BLOB = "zonas";
export const BLOQUES_ZONAS = [ZONAS_BLOB] as const;

/**
 * Las zonas de suelo del jugador: Huerto (bancales), Aquí no, No pasar (peligro), Adentro (refugio) y Cantera (la
 * piedra que la colonia saca sola sale de ahí; zonas/cantera.ts, decisión "Zona de cantera" del 2026-12-25). Se guardan
 * por su índice en ZONAS_K: lo nuevo va al final (una partida vieja carga igual).
 */
export type ZonaK = "huerto" | "noaqui" | "nopasar" | "adentro" | "cantera";
export const ZONAS_K: readonly ZonaK[] = ["huerto", "noaqui", "nopasar", "adentro", "cantera"];

/** Los destinos de un cuarto ("Este cuarto es para…"). */
export type Destino = "dormir" | "curar" | "guardar" | "trabajar" | "comer" | "aislar";
export const DESTINOS: readonly Destino[] = ["dormir", "curar", "guardar", "trabajar", "comer", "aislar"];

/** Un rectángulo de casillas de un nivel, bordes incluidos (x0 ≤ x1, y0 ≤ y1). */
export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Una zona de suelo: hasta RECTS_MAX rectángulos en el nivel `z`. `dia`: día en que se marcó. */
export interface ZonaJugador {
  id: number;
  k: ZonaK;
  z: number;
  rects: Rect[];
  dia: number;
}

/** Un destino de cuarto: `llave` es una casilla del cuarto (se rehace con la `geometria` de obras.ts). */
export interface DestinoCuarto {
  id: number;
  llave: number;
  d: Destino;
  dia: number;
}

/** Tope de zonas y destinos del jugador por ciudad (llegar es una señal de diseño, no del jugador). */
export const ZONAS_MAX = 64;
/** Rectángulos por zona de suelo. */
export const RECTS_MAX = 8;
/** Casillas por página del índice "¿qué zona hay en la casilla i?" (como `markHint`). */
export const ZONAS_PAGINA = 256;

/** Lo que leen el plano, las obras, la enfermería y la 9b ("Adentro" para "Cerrar la boca"). */
export interface ZonasApi {
  /** La zona del jugador en la casilla `i` (null: ninguna). O(1). */
  zonaEn(i: number): ZonaK | null;
  /** El destino del cuarto al que pertenece la casilla `i` (null: ninguno, vale lo deducido). */
  destinoDe(i: number): Destino | null;
  /** Sube con cada cambio (para cachés de quien lee). */
  version(): number;
}

/** Sin zonas del jugador: nada marcado, todo deducido (lo de hoy). */
export const ZONAS_NULA: ZonasApi = Object.freeze({
  zonaEn: () => null,
  destinoDe: () => null,
  version: () => 0,
});

/**
 * Las órdenes de zonas (se agregan a `Command` de protocol.ts con Z1, no antes). "poner" crea o suma un rectángulo
 * (a la zona `id` si viene); "recortar" lo resta; "mover" corre la zona `dx`, `dy`; "quitar" la borra (zona o destino);
 * "destino" da (o con `d` null quita) el destino del cuarto de `llave`; "abajo" copia la zona al nivel de abajo.
 */
export type OrdenZona =
  | { type: "zona"; act: "poner"; k: ZonaK; z: number; rect: Rect; id?: number }
  | { type: "zona"; act: "recortar"; id: number; rect: Rect }
  | { type: "zona"; act: "mover"; id: number; dx: number; dy: number }
  | { type: "zona"; act: "agrandar"; id: number; rect: number; a: Rect }
  | { type: "zona"; act: "quitar"; id: number }
  | { type: "zona"; act: "destino"; llave: number; d: Destino | null }
  | { type: "zona"; act: "abajo"; id: number };

// ─── Lo que ve la pantalla (Snapshot.zonas) ─────────────────────────────────────────────────────────────────────────

/** Una zona o un destino como lo dibuja Z2. `falta`: lo que le falta al cuarto con destino ("agua cerca"). */
export interface ZonaVista {
  id: number;
  /** Zona de suelo o destino de cuarto. */
  k: ZonaK | Destino;
  cuarto: boolean;
  z: number;
  rects: Rect[];
  /** Casilla del poste (boca del cuarto o esquina del rectángulo). */
  poste: number;
  /** Lo deducido hoy, para la hoja del destino ("Hoy es: dormitorio de Durna y Ovo"). */
  deducido: string;
  falta: string[];
}

export interface ZonasView {
  /** Sube cuando algo cambia (la pantalla rearma solo entonces). */
  version: number;
  zonas: ZonaVista[];
}
