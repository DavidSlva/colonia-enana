/**
 * Ciudades vecinas, parte 4 ("Aprender mirando, y los tuyos allá"; decisión en docs/decisiones.md). Lo puro del saber
 * que pasa de una ciudad a otra, en los dos sentidos (David: "sí, en los dos sentidos"):
 *
 *  - NOSOTROS DE ELLOS. Lo que sabe una ciudad vecina sale de su era y de lo que su pueblo ya sabía (`saberesDeCiudad`:
 *    todo lo de las eras anteriores a la suya y parte de la suya, más lo que su pueblo sabía en la historia previa). Lo
 *    que una caravana nuestra ve allá y nosotros no sabemos se elige al llegar (`elegirMirar`, hasta `MIRAR_POR_VISITA`)
 *    y, si alguien vuelve vivo, ADELANTA esa línea de indagación (`saber.exponer`): `MIRAR_PCT` del costo la primera
 *    ciudad, `MIRAR_PCT_OTRA` la segunda, ninguna más (`MIRAR_CIUDADES`), una vez por saber y ciudad, y no más de
 *    `MIRAR_POR_ANIO` por año entre todas. `exponer` nunca termina una línea: lo termina quien indaga aquí. Nunca lo
 *    raro, lo arcano ni el secreto de un gremio. Sin lo de antes no se entiende (`saber.available`).
 *  - ELLOS DE NOSOTROS. Cada trato con un clan de una era más baja que la nuestra le suma `COPIA_TRATO` de avance
 *    (hasta `COPIA_ESTACION` por estación) y una caravana que solo va a mirar, `COPIA_MIRAR`: la regla 5 de la parte 1
 *    con una causa más. Lo copiado se anota (`FichaCiudad.cn`) y, si pesó en su paso de era, el rumor y la crónica lo
 *    dicen.
 *
 * Determinismo: nada de azar de la partida; el orden sale de la semilla de la ciudad y del id del saber.
 */
import { DESCUBRIMIENTOS } from "../../content/saber";
import { TICKS_PER_YEAR } from "../calendar";
import { h } from "./levantar";

// --- números [M] (el anexo pedía 2 por visita y el 25 %; los topes son nuestros, para que no sea aprender gratis) ---
/** Saberes que una caravana puede traer vistos de una ciudad, como mucho. */
export const MIRAR_POR_VISITA = 2;
/** % del costo de la línea que adelanta lo visto en la primera ciudad y en la segunda. */
export const MIRAR_PCT = 25;
export const MIRAR_PCT_OTRA = 12;
/** En cuántas ciudades distintas puede adelantar un mismo saber (después, ya lo vimos bastante: hay que indagarlo). */
export const MIRAR_CIUDADES = 2;
/** Saberes adelantados por mirar en un año, entre todas las ciudades. */
export const MIRAR_POR_ANIO = 3;
/** Avance (de 100) que suma al clan cada trato con nosotros si vamos más adelantados, y su tope por estación. */
export const COPIA_TRATO = 8;
export const COPIA_ESTACION = 16;
/** Avance que suma una caravana nuestra que solo va a mirar (también nos miran). */
export const COPIA_MIRAR = 4;
/** Desde cuánto avance copiado se dice que su paso de era vino de nosotros. */
export const COPIA_CAUSA = 24;

/**
 * Índice de era (ERAS) del campo `era` de un saber; 99 si no se sabe. Es `ERA_INDICE` con `ERA_DE_SABER_FUTURO` de
 * `edades/api.ts`, copiado aquí a propósito: leer esos objetos con clave variable los mete enteros en el bundle de la
 * pantalla (que usa una parte), y el tope no da para eso.
 */
const ERA_DE: Readonly<Record<string, number>> = {
  piedra_viva: 0, asentamiento: 1, bronce_runas: 2, bronce: 2, hierro_reinos: 3, hierro: 3, gremios: 4, polvora_imprenta: 5, polvora: 5,
};
export function eraDeSaber(era: string): number {
  return ERA_DE[era] ?? 99;
}

/** Los saberes que pueden verse en una ciudad ajena (sin lo raro, lo arcano y el secreto de un gremio), en orden de índice. */
const MIRABLES: readonly { id: string; i: number; era: number }[] = DESCUBRIMIENTOS.map((d, i) => ({ id: d.id, i, era: eraDeSaber(d.era), d }))
  .filter((x) => !x.d.rare && x.d.domain !== "arcano" && x.d.ensena !== "secreto" && x.era < 99)
  .map(({ id, i, era }) => ({ id, i, era }));

/**
 * Lo que sabe la ciudad del clan `c` (ids). Puro: de la semilla del mundo, el clan, su era, su avance y lo que su
 * pueblo sabía. Todo lo de las eras anteriores a la suya; de la suya, lo que su pueblo sabía y una parte que crece con
 * el avance (del 25 % al 75 %).
 */
export function saberesDeCiudad(mundo: number, c: number, era: number, avance: number, delPueblo: readonly string[] = []): string[] {
  const out: string[] = [];
  const parte = 25 + Math.floor(Math.max(0, Math.min(100, avance)) / 2);
  for (const m of MIRABLES) {
    if (m.era < era) out.push(m.id);
    else if (m.era === era && (delPueblo.includes(m.id) || h(mundo, c, 0x5abe, m.i) % 100 < parte)) out.push(m.id);
  }
  return out;
}

/** Lo que ya se miró: por ficha, [saber, tick]. */
export type Mirado = [string, number];

/**
 * Hasta `MIRAR_POR_VISITA` saberes que una caravana ve en la ciudad `c` y podría traer: los de `suyos` que nosotros no
 * sabemos (`sabemos`), que se entenderían con lo que ya sabemos (`entiende`), no vistos antes en esa ciudad, vistos en
 * menos de `MIRAR_CIUDADES` ciudades, y sin pasar el tope del año. En orden: primero los de eras más viejas (lo más
 * cercano a lo nuestro), después por la semilla. Devuelve cada uno con el % que adelantaría.
 */
export function elegirMirar(
  mundo: number,
  c: number,
  suyos: readonly string[],
  mirados: readonly (readonly Mirado[] | undefined)[],
  ahora: number,
  sabemos: (id: string) => boolean,
  entiende: (id: string) => boolean,
): { id: string; pct: number }[] {
  let enElAnio = 0;
  const ciudades = new Map<string, number>();
  for (const ap of mirados)
    for (const [id, t] of ap ?? []) {
      ciudades.set(id, (ciudades.get(id) ?? 0) + 1);
      if (ahora - t < TICKS_PER_YEAR) enElAnio++;
    }
  const cupo = Math.min(MIRAR_POR_VISITA, MIRAR_POR_ANIO - enElAnio);
  if (cupo <= 0) return [];
  const aqui = new Set((mirados[c] ?? []).map((x) => x[0]));
  const orden = MIRABLES.filter((m) => suyos.includes(m.id)).sort((a, b) => a.era - b.era || h(mundo, c, 0x0d0, a.i) - h(mundo, c, 0x0d0, b.i));
  const out: { id: string; pct: number }[] = [];
  for (const m of orden) {
    if (out.length >= cupo) break;
    const n = ciudades.get(m.id) ?? 0;
    if (aqui.has(m.id) || n >= MIRAR_CIUDADES || sabemos(m.id) || !entiende(m.id)) continue;
    out.push({ id: m.id, pct: n === 0 ? MIRAR_PCT : MIRAR_PCT_OTRA });
  }
  return out;
}

/** Avance que copia un clan de `tratos` tratos con nosotros en una estación (0 si no vamos más adelantados). */
export function copiaDeTratos(tratos: number, eraClan: number, eraNuestra: number): number {
  if (tratos <= 0 || eraNuestra <= eraClan) return 0;
  return Math.min(COPIA_ESTACION, tratos * COPIA_TRATO);
}
