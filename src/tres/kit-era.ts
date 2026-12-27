/**
 * La guerra, parte 8, la vista ("La guerra de cada era" se ve; decisión en docs/decisiones.md, 2026-12-27): lo que
 * lleva cada uno en la batalla según la era de SU lado, su papel y su tiro. Puro (sin three): lo leen el colono
 * (`modelos/colono.ts`: arma en la mano, escudo, casco, peto y radio) y las figuras de ellos (`modelos/defensa.ts`).
 *
 * Los datos llegan por la foto (`Snapshot.batalla`: `er` y `kit`, de `core/batalla/eras.ts`, solo lectura). La era 0
 * (o sin era) no pone nada: se dibuja lo de antes, el arma de verdad del taller. Desde la 1, la batalla ya pelea con lo
 * de la era (`conEra` suma su metal y su armadura a cada uno), así que eso es lo que se ve:
 *  - Asentamiento: maza o lanza de cobre y el escudo grande del muro de escudos, gorro de cuero.
 *  - Bronce: hacha o lanza de bronce, rodela de bronce y el yelmo con cresta.
 *  - Hierro: espada o lanza de hierro, el escudo largo pintado del color del lado y el casco de hierro.
 *  - Gremios: picas, ballestas, espada y rodela de acero, peto y celada.
 *  - Pólvora: arcabuces, picas, peto y morrión.
 *  - Vapor: fusil con bayoneta y casco de plato. Rayo: fusil, casco de acero y la radio del cabo.
 *  - Estrellas Profundas: fusil, armadura cerrada y casco con visor.
 */

/** Lo que va en la mano (−1: la de verdad, sin cambiar). */
export const enum KArma { Real = -1, Maza = 0, Lanza = 1, Hacha = 2, Espada = 3, Honda = 4, Pica = 5, Ballesta = 6, Arcabuz = 7, Fusil = 8, Pico = 9 }
export const enum KEscudo { Nada = 0, Rodela = 1, Grande = 2, Largo = 3 }
export const enum KCasco { Nada = 0, Cuero = 1, Cresta = 2, Hierro = 3, Celada = 4, Morrion = 5, Plato = 6, Acero = 7, Cerrado = 8 }

/** Papel y tiro como los manda el núcleo (`Papel`, `Tiro` de content/batalla.ts; sin importar el núcleo). */
const P_ESCUDOS = 0, P_LANZAS = 1, P_HONDEROS = 2, P_GOLPE = 3, P_ZAPADORES = 4, P_CUIDADORES = 5;
const T_LANZA = 1, T_HONDA = 2;

export interface Kit {
  era: number;
  lado: number;
  arma: KArma;
  /** Índice de `TINTE` (colono.ts) del metal del arma. */
  tinte: number;
  escudo: KEscudo;
  /** Color del escudo; −1: el color del lado (el de la colonia, o rojo oscuro el de ellos). */
  escudoCol: number;
  casco: KCasco;
  cascoCol: number;
  /** Color del peto (0: sin peto). */
  peto: number;
  radio: boolean;
}

/** El metal de las armas por era (índices de `TINTE`: piedra, cobre, bronce, hierro, acero claro). */
const METAL = [0, 12, 10, 13, 11, 11, 13, 14, 14];
const CASCO: readonly KCasco[] = [KCasco.Nada, KCasco.Cuero, KCasco.Cresta, KCasco.Hierro, KCasco.Celada, KCasco.Morrion, KCasco.Plato, KCasco.Acero, KCasco.Cerrado];
const CASCO_COL = [0, 0x9a6a40, 0xc8903c, 0x7c8494, 0xc4ccd4, 0xb8c0c8, 0x6e7058, 0x5a6452, 0x3c4048];
const PETO_COL = [0, 0, 0, 0, 0xc4ccd4, 0xb0b8c0, 0, 0, 0x3c4048];
/** Escudos: el grande de cuero del muro, la rodela de bronce, el largo pintado y la rodela de acero. */
const CUERO = 0x8a5a32, BRONCE = 0xc8903c, ACERO = 0xb8c0c8;
/** Rojo oscuro de ellos (el mismo de su estandarte). */
export const ROJO_ELLOS = 0x7a2420;

/**
 * El kit de uno. `era` la de su lado; `papel` el de su escuadra (+ 8 si es el cabo); `ti` su tiro; `v` un número
 * suyo fijo (la clave) para alternar en la misma escuadra (unos con lanza, otros con espada). null: lo de antes.
 */
export function kitDe(era: number, lado: number, papel: number, ti: number, v: number): Kit | null {
  if (!(era >= 1)) return null;
  const e = Math.min(8, era | 0);
  const cabo = papel >= 8, pa = papel & 7;
  const alt = (v & 1) !== 0;
  const tira = ti === T_HONDA || pa === P_HONDEROS;
  let arma: KArma = KArma.Real, escudo: KEscudo = KEscudo.Nada, escudoCol = 0;
  if (tira) arma = e >= 6 ? KArma.Fusil : e === 5 ? KArma.Arcabuz : e === 4 ? KArma.Ballesta : KArma.Honda;
  else if (pa === P_CUIDADORES) arma = KArma.Real;
  else if (pa === P_ZAPADORES) arma = e >= 6 ? KArma.Fusil : KArma.Pico;
  else if (e >= 6) arma = KArma.Fusil;
  else if (ti === T_LANZA || pa === P_LANZAS) arma = e >= 4 ? KArma.Pica : KArma.Lanza;
  else if (pa === P_GOLPE) arma = e === 1 ? KArma.Maza : e === 5 ? KArma.Espada : KArma.Hacha;
  else {
    // Escudos (y lo que no tiene papel): una mano y escudo; en la misma escuadra, unos con lanza (o pica) y otros no.
    const conLanza = alt && pa === P_ESCUDOS;
    arma = e === 1 ? (conLanza ? KArma.Lanza : KArma.Maza) : e === 2 ? (conLanza ? KArma.Lanza : KArma.Hacha) : e === 3 ? (conLanza ? KArma.Lanza : KArma.Espada) : conLanza ? KArma.Pica : KArma.Espada;
  }
  // El escudo, solo con arma de una mano (no con la pica, el tiro ni el pico).
  if (arma === KArma.Maza || arma === KArma.Lanza || arma === KArma.Hacha || arma === KArma.Espada || (arma === KArma.Real && pa === P_CUIDADORES && e <= 5)) {
    if (pa !== P_GOLPE || e <= 2) {
      if (e === 1) (escudo = KEscudo.Grande), (escudoCol = CUERO);
      else if (e === 2) (escudo = KEscudo.Rodela), (escudoCol = BRONCE);
      else if (e === 3) (escudo = KEscudo.Largo), (escudoCol = -1);
      else if (e <= 5) (escudo = KEscudo.Rodela), (escudoCol = ACERO);
    }
  }
  // Ballesteros y arcabuceros sin peto (tropa ligera); con armadura cerrada, todos.
  const peto = e === 8 || (!tira && pa !== P_CUIDADORES) ? PETO_COL[e] : 0;
  const casco = tira && e === 4 ? KCasco.Hierro : CASCO[e];
  return { era: e, lado, arma, tinte: METAL[e], escudo, escudoCol, casco, cascoCol: casco === KCasco.Hierro && e === 4 ? CASCO_COL[4] : CASCO_COL[e], peto, radio: cabo && e >= 7 };
}

/** Lo que trae la foto (sin importar protocol.ts: la forma de `BatallaVista`). */
interface FotoBatalla { er?: readonly number[]; kit?: readonly number[] }

let deFoto: FotoBatalla | null = null;
const kits = new Map<number, Kit>();
const VACIO: ReadonlyMap<number, Kit> = new Map();

/** Los kits de la batalla de la foto, por clave (el agente, o −1 − la ranura de los de ellos). Se recalcula al cambiar la foto. */
export function kitsDe(b: FotoBatalla | null | undefined): ReadonlyMap<number, Kit> {
  if (!b || !b.er || !b.kit || !b.kit.length) return VACIO;
  if (b === deFoto) return kits;
  deFoto = b;
  kits.clear();
  const k = b.kit;
  for (let i = 0; i + 3 < k.length; i += 4) {
    const lado = k[i + 1];
    const kit = kitDe(b.er[lado] ?? -1, lado, k[i + 2], k[i + 3], k[i]);
    if (kit) kits.set(k[i], kit);
  }
  return kits;
}

/** Cómo se mueve en la pelea el arma de la era (para la galería y las pruebas): lo largo se clava, lo de tiro se apunta. */
export const ARMA_LARGA = (a: KArma): boolean => a === KArma.Lanza || a === KArma.Pica || a === KArma.Fusil || a === KArma.Arcabuz || a === KArma.Ballesta;
