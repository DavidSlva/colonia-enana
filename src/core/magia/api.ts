/**
 * CONTRATO de la magia (tramo MD0; docs/diseno.md, "Magia y dioses", "La magia: fuentes, mecánica y precio").
 * Solo tipos, nombres reservados y umbrales: nada de esto corre todavía. Lo llenan:
 *  - MD2 (`magia/index.ts`, `magia/marcas.ts`, `magia/lugares.ts`): sensibilidad (don), hondura, el Ruego, las
 *    Marcas y la Vigilia como saber del dominio "arcano"; el ajuste "¿Cuánto usan lo arcano?"; los desbordes de esas
 *    tres; da `magiaOf(sim): MagiaVista` y `MagiaHook` a la fase 9 (con los tipos de `src/core/guerra/api.ts`).
 *  - MD4 (`magia/mezcla.ts`, `magia/callada.ts`): la Mezcla y la Callada, dentro del bloque "magia" (FORMAT 2).
 *
 * Reglas: la magia es saber (cimiento 14) y solo la usa quien la sabe y tiene don. Ningún efecto buscado crea
 * comida, piedra, mineral ni piezas, ni mata, ni pasa los rangos del sistema que toca; un desborde puede herir
 * (matar solo con `Dificultad.desbordeMata`). Lo que ahorra se cuenta (prueba T4) y no pasa el 10 % de las pérdidas.
 * Lo consultan los demás sistemas por `st.arcano` (`ArcanoGanchos` de events/state.ts), nunca importando esto.
 */
import type { Esfera } from "../../content/types";

// ---------------------------------------------------------------------------------------------
// Nombres reservados
// ---------------------------------------------------------------------------------------------

/** Bloque de la magia (MD2; MD4 lo sube a FORMAT 2), JSON. */
export const MAGIA_BLOB = "magia";
/** MD4 la sube a 2 (la Mezcla y la Callada); un bloque 1 de MD2 carga igual. */
export const MAGIA_FORMAT = 2;
/** Usos, marcas, vigilias (MD2; la Mezcla y la Callada de MD4). */
export const MAGIA_STREAM = "magia";
/** Los desbordes, aparte para que su riesgo (`Dificultad.desbordePct`) no mueva lo demás. */
export const MAGIA_DESBORDE_STREAM = "magia-desborde";

export const BLOQUES_MAGIA = [MAGIA_BLOB] as const;
export const FLUJOS_MAGIA = [MAGIA_STREAM, MAGIA_DESBORDE_STREAM] as const;

/** Dominio del saber de las técnicas (agregado al final de `DOMINIOS` en saber/api.ts). */
export const DOMINIO_ARCANO = "arcano";

// ---------------------------------------------------------------------------------------------
// Umbrales
// ---------------------------------------------------------------------------------------------

/** Don (sensibilidad 0..100, pura): desde cuánto alcanza para usar lo arcano (uno de cada cuatro, más o menos). */
export const DON_SUFICIENTE = 60;
/** Hondura (0..100): solos nunca pasan de aquí; desde aquí, "Le pesa lo hondo"; desde aquí, riesgo de crisis. */
export const HONDURA_SOLOS = 60;
export const HONDURA_PESA = 60;
export const HONDURA_CRISIS = 85;
/** Lo que baja la hondura por día de sueño en cama. */
export const HONDURA_DESCANSO = 5;
/** Marcas por ciudad, y tramos de desgaste (como lo hecho a mano, cimiento 21). */
export const MARCAS_TOPE = 64;
export const MARCA_TRAMOS = 4;
/** Lugares de poder por mapa local. */
export const LUGARES_TOPE = 3;
/** Lo que la magia ahorra, en % de las pérdidas de la colonia (prueba T4). */
export const AHORRO_TOPE_PCT = 10;

// ---------------------------------------------------------------------------------------------
// Tipos
// ---------------------------------------------------------------------------------------------

/** Las cinco fuentes. */
export type Escuela = "ruego" | "marca" | "vigilia" | "mezcla" | "callada";
export const ESCUELAS: readonly Escuela[] = ["ruego", "marca", "vigilia", "mezcla", "callada"];

/**
 * Una técnica (contenido en src/content/magia.ts). `saber`: id del descubrimiento de src/content/saber.ts que la
 * enseña (lo agregan MD2 y MD4 al final); `hondura`: lo que sube por uso; `tope`: el límite en palabras ("uno por
 * estación y dios"); `riesgo`: lo que puede salir mal, en palabras; `seVe`: cómo se ve (cimiento 19); `jugador`: si
 * solo la pide el jugador (lo trascendental) y no la hacen solos.
 */
export interface TecnicaDef {
  id: string;
  escuela: Escuela;
  saber: string;
  hondura: number;
  tope: string;
  riesgo: string;
  seVe: string;
  jugador?: boolean;
}

/** Las cinco marcas. */
export type MarcaK = "firmeza" | "frescor" | "guarda" | "calma" | "hallazgo";
export const MARCAS: readonly MarcaK[] = ["firmeza", "frescor", "guarda", "calma", "hallazgo"];

/**
 * Una marca grabada (bloque "magia"). `i`: casilla; `c`: ciudad (0 = la principal); `desgaste`: 0..(MARCA_TRAMOS·25),
 * en tramos de 25; `autor`: persona que la grabó; `dia`: cuándo. `invertida`: un desborde la dio vuelta.
 */
export interface Marca {
  k: MarcaK;
  i: number;
  c: number;
  desgaste: number;
  autor: number;
  dia: number;
  invertida?: boolean;
}

/** Los cuatro lugares de poder. */
export type LugarPoderK = "veta_canta" | "agua_honda" | "piedra_rayo" | "grieta_respira";
export const LUGARES_PODER: readonly LugarPoderK[] = ["veta_canta", "agua_honda", "piedra_rayo", "grieta_respira"];

/** Un lugar de poder del mapa local (sale de la semilla del lugar, como las ruinas; no cambia el generador). */
export interface LugarPoder {
  k: LugarPoderK;
  i: number;
  /** Nombre en la lengua, cuando dio su primera visión ("" antes). */
  nombre: string;
  /** Día hasta el que está cansado (rinde la mitad; -1 = no). */
  cansado: number;
}

/** Remedios y brebajes de la Mezcla (MD4). */
export type BrebajeK = "unguento" | "ojo" | "aguante" | "sueno_hondo";
export const BREBAJES: readonly BrebajeK[] = ["unguento", "ojo", "aguante", "sueno_hondo"];

/** El ajuste "¿Cuánto usan lo arcano?": Nada / Lo de siempre / Cuando aprieta. */
export type AjusteArcano = "nada" | "siempre" | "aprieta";
export const AJUSTE_ARCANO_DEFECTO: AjusteArcano = "siempre";

/** Desbordes (lo desquiciado, punto 2): por fuente. */
export type DesbordeK =
  | "otro_dios" | "de_mas" | "mirando" // ruego
  | "invertida" // marcas (cada marca tiene su vuelta: pega, encierra, hiela, veta falsa)
  | "vision_compartida" | "saber_torcido" | "lugar_despierta" // vigilia
  | "estalla" | "muda" | "plaga" // mezcla
  | "no_se_va" | "de_mas_muerto" | "otro_muerto"; // callada

/**
 * Lo que la magia le pide a las criaturas para el Mudado (el resto, `donDe`, `esencia`, `alMorir` y `ofrenda`, es
 * `MagiaCriaturasHook` de src/core/criaturas/api.ts). `cuerpo`: especie del bestiario en que se vuelve un Mudado de
 * esa esfera; null = una fiera de la fauna de siempre.
 */
export interface MudadoHook {
  cuerpo(esfera: Esfera): number | null;
}
export const MUDADO_SIN_CRIATURAS: MudadoHook = { cuerpo: () => null };

/** Lo que muestra la pantalla de la magia (MD2 lo arma con `magiaOf(sim)`). */
export interface MagiaVista {
  ajuste: AjusteArcano;
  /** Quienes usan lo arcano: persona, hondura, causa en palabras ("Marcó tres galerías esta semana"). */
  lanzadores: { persona: number; hondura: number; causa: string }[];
  marcas: { k: MarcaK; i: number; tramo: number; autor: number; invertida: boolean }[];
  lugares: { k: LugarPoderK; i: number; nombre: string; cansado: boolean }[];
}
