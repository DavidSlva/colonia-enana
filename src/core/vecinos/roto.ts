/**
 * Ciudades vecinas, parte 3 ("Las huellas"): LO ROTO de una ciudad vecina. Lo que una guerra o una crisis rompe queda
 * roto hasta que su gente lo repara (anexo técnico, sección 6; contrato con la guerra, "Lo que pasa después").
 *
 * Se guarda en la ficha (`FichaCiudad.r`) como una lista corta de entradas `[clase, i, tick]`, SIN geometría: la ciudad
 * no se guarda como mapa, así que lo roto se anota por índices que `levantarCiudad` sabe ubicar:
 *  - `Roto.Muro`: la casilla i (módulo su largo) del anillo de la muralla: una brecha abierta.
 *  - `Roto.Puerta`: la puerta de la calle i (la que cruza la muralla): sin puerta y con las jambas caídas.
 *  - `Roto.Casa`: la casa i (orden de sus parcelas). Quemada: una estación con ceniza; después, caída.
 *  - `Roto.Tunel`: la casilla i del mapa entero (con su nivel): un túnel cavado o un muro bajo abierto.
 *  - `Roto.Ceniza`: la casilla i del nivel 0: suelo quemado (se va solo en una estación; no hay que repararlo).
 * Así cada parte (la crisis y la guerra de fuera, que no tienen mapa, y la batalla de la guerra parte 5, que sí) puede
 * romper sin levantar la ciudad, y la visita lo muestra donde estaba.
 *
 * REPARAR (una vez por estación, en `Vecinos.estacion`; nada si están en crisis ni si es ruina; lo de una estación o
 * más de viejo, de lo más viejo a lo más nuevo): la puerta en una estación; la muralla y los túneles, una casilla por
 * cada 4 adultos; una casa por cada 40 adultos, y solo si les hace falta (la necesitan para vivir). Lo que no se
 * necesita queda en ruinas. Puro y en enteros: no usa azar.
 *
 * Tope: ROTO_CASILLAS casillas y ROTO_CASAS casas por ciudad; de más, se queda lo más nuevo.
 */
import { TICKS_PER_SEASON } from "../calendar";

export const enum Roto {
  Muro = 0,
  Puerta = 1,
  Casa = 2,
  Tunel = 3,
  Ceniza = 4,
}

/** Una entrada de lo roto: [clase, índice, tick]. */
export type EntradaRota = [number, number, number];

export const ROTO_CASILLAS = 24;
export const ROTO_CASAS = 12;
/** Adultos por casilla de muralla (o túnel) que reparan en una estación. */
export const REPARA_MURO = 4;
/** Adultos por casa que levantan en una estación. */
export const REPARA_CASA = 40;
/** Lo que dura la ceniza (y lo que tiene que pasar antes de reparar cualquier cosa). */
export const ROTO_ESPERA = TICKS_PER_SEASON;

/** Agrega lo roto (sin repetir la misma cosa) y aplica los topes: de más, se queda lo más nuevo. */
export function sumarRoto(r: EntradaRota[] | undefined, nuevas: readonly EntradaRota[]): EntradaRota[] {
  const out = (r ?? []).slice();
  for (const n of nuevas) {
    const j = out.findIndex((x) => x[0] === n[0] && x[1] === n[1]);
    if (j >= 0) out.splice(j, 1);
    out.push([n[0], n[1], n[2]]);
  }
  let casas = 0, casillas = 0;
  const quedan: EntradaRota[] = [];
  for (let k = out.length - 1; k >= 0; k--) {
    const esCasa = out[k][0] === Roto.Casa;
    if (esCasa ? casas++ < ROTO_CASAS : casillas++ < ROTO_CASILLAS) quedan.push(out[k]);
  }
  return quedan.reverse();
}

/**
 * Una estación de reparación. `adultos`: los de hoy; `casasVivas`: cuántas casas necesitan para vivir (la casa k hace
 * falta si k < casasVivas); `crisis`: en crisis no se repara. Devuelve la lista nueva (undefined si no queda nada).
 */
export function repararRoto(
  r: readonly EntradaRota[],
  now: number,
  adultos: number,
  casasVivas: number,
  crisis: boolean,
): EntradaRota[] | undefined {
  let muros = Math.floor(adultos / REPARA_MURO);
  let casas = Math.floor(adultos / REPARA_CASA);
  const out: EntradaRota[] = [];
  for (const x of r) {
    const edad = now - x[2];
    if (x[0] === Roto.Ceniza) {
      if (edad < ROTO_ESPERA) out.push(x);
      continue;
    }
    if (crisis || edad < ROTO_ESPERA) {
      out.push(x);
      continue;
    }
    if (x[0] === Roto.Puerta) continue;
    if (x[0] === Roto.Casa) {
      if (x[1] < casasVivas && casas > 0) casas--;
      else out.push(x);
      continue;
    }
    if (muros > 0) muros--;
    else out.push(x);
  }
  return out.length ? out : undefined;
}

/** Cuánto de lo roto se ve hoy (sin la ceniza, que se va sola): casillas y casas. */
export function cuentaRoto(r: readonly EntradaRota[] | undefined): { casillas: number; casas: number } {
  let casillas = 0, casas = 0;
  for (const x of r ?? []) {
    if (x[0] === Roto.Casa) casas++;
    else if (x[0] !== Roto.Ceniza) casillas++;
  }
  return { casillas, casas };
}
