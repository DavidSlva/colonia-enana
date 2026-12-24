/**
 * Fase 8e, tramo C1: la escalera de la fauna fantástica (docs/diseno.md, "Criaturas fantásticas", regla 2: "Nunca
 * muerte sin aviso"). Dos piezas puras, sin conocer la simulación:
 *
 *  - `Rastros`: la lista fija de rastros del mapa (RASTROS_MAX = 64; huellas, mudas, burbujas, túneles de nieve,
 *    tamborileo, eco, pasto aplastado…), de a RASTRO_W números [casilla, tipo (índice de RASTROS), especie, tick].
 *    Se borran por edad (RASTRO_DIAS) en la pasada del día y, si la lista se llena, se pisa el más viejo.
 *  - `diasAviso(sp, dif)`: los días mínimos entre la primera señal y el primer daño de una especie: el mayor `dias` de
 *    sus señales (CRIATURA[sp].senales), nunca menos que FAUNA_AVISO_MIN_DIAS, × `escaleraPct` de la dificultad con el
 *    piso ESCALERA_PCT_MIN (los mínimos no bajan en ninguna dificultad; calmo los alarga). La usa criaturas/fauna.ts
 *    para cada animal: `aviso[k]` es el tick de su primera señal y nada daña antes de `listo`.
 */
import { CRIATURA } from "../../content/criaturas";
import type { Dificultad } from "../../content/dificultad";
import { TICKS_PER_DAY } from "../calendar";
import { ESCALERA_PCT_MIN, FAUNA_AVISO_MIN_DIAS, RASTROS, RASTROS_MAX, RASTRO_STRIDE, type RastroK } from "./api";

/** Números por rastro en la lista guardada. */
export const RASTRO_W = 4;
/** Días que dura un rastro en el mapa. */
export const RASTRO_DIAS = 4;

export const rastroK = (k: RastroK): number => RASTROS.indexOf(k);

/**
 * Lo que la escalera de la fauna lee de la dificultad. `avisoExtraDias` (C5, opcional): días que se suman al aviso de
 * toda fiera; lo pone criaturas/fauna.ts cuando la colonia sabe "Rastreo" (los rastros se leen un día antes).
 */
export type DifAviso = Pick<Dificultad, "escaleraPct"> & { avisoExtraDias?: number };

/** Días mínimos de aviso de la especie (0 si no hiere a nadie). */
export function diasAviso(sp: number, dif: DifAviso): number {
  const c = CRIATURA[sp];
  if (!c || !c.hiere) return 0;
  let d = FAUNA_AVISO_MIN_DIAS;
  for (const s of c.senales) if (s.dias > d) d = s.dias;
  return Math.ceil((d * Math.max(ESCALERA_PCT_MIN, dif.escaleraPct)) / 100) + Math.max(0, dif.avisoExtraDias ?? 0);
}

/** Ticks mínimos de aviso de la especie. */
export function ticksAviso(sp: number, dif: DifAviso): number {
  return diasAviso(sp, dif) * TICKS_PER_DAY;
}

/** ¿Ya pasó el aviso? `desde`: tick de la primera señal (−1: nadie avisó todavía, así que no). */
export function listo(desde: number, tick: number, sp: number, dif: DifAviso): boolean {
  return desde >= 0 && tick - desde >= ticksAviso(sp, dif);
}

export class Rastros {
  /** De a RASTRO_W: casilla, tipo, especie, tick. */
  d: number[] = [];

  get n(): number {
    return this.d.length / RASTRO_W;
  }

  /** Pone un rastro (si ya hay uno igual en la casilla, lo refresca). */
  poner(pos: number, k: RastroK, sp: number, t: number): void {
    const ki = rastroK(k);
    const d = this.d;
    for (let r = 0; r < d.length; r += RASTRO_W)
      if (d[r] === pos && d[r + 1] === ki && d[r + 2] === sp) {
        d[r + 3] = t;
        return;
      }
    if (d.length / RASTRO_W >= RASTROS_MAX) {
      let viejo = 0;
      for (let r = RASTRO_W; r < d.length; r += RASTRO_W) if (d[r + 3] < d[viejo + 3]) viejo = r;
      d.splice(viejo, RASTRO_W);
    }
    d.push(pos, ki, sp, t);
  }

  /** Borra los que pasaron de RASTRO_DIAS. */
  limpiar(t: number): void {
    const d = this.d;
    const out: number[] = [];
    for (let r = 0; r < d.length; r += RASTRO_W) if (t - d[r + 3] < RASTRO_DIAS * TICKS_PER_DAY) out.push(d[r], d[r + 1], d[r + 2], d[r + 3]);
    this.d = out;
  }

  /** ¿Hay un rastro de ese tipo (y especie, si se da) en la casilla? */
  hay(pos: number, k: RastroK, sp = -1): boolean {
    const ki = rastroK(k);
    for (let r = 0; r < this.d.length; r += RASTRO_W) if (this.d[r] === pos && this.d[r + 1] === ki && (sp < 0 || this.d[r + 2] === sp)) return true;
    return false;
  }

  /** Los del nivel z para la pantalla (`CriaturasVista.rastros`): de a RASTRO_STRIDE x, y, tipo, especie, días. */
  en(z: number, w: number, h: number, t: number): Int16Array {
    const plane = w * h;
    const out: number[] = [];
    for (let r = 0; r < this.d.length; r += RASTRO_W) {
      const p = this.d[r];
      if (Math.floor(p / plane) !== z) continue;
      out.push(p % w, Math.floor(p / w) % h, this.d[r + 1], this.d[r + 2], Math.floor((t - this.d[r + 3]) / TICKS_PER_DAY));
    }
    const a = new Int16Array(out.length);
    a.set(out);
    return a;
  }
}

export { RASTRO_STRIDE };
