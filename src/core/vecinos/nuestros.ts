/**
 * Ciudades vecinas, parte 4: LOS NUESTROS ALLÁ. Solo lee: personas que ya existen en la partida y viven hoy en la
 * ciudad de un clan, con su causa y su fecha. No guarda nada ni toca la `Sim`.
 *
 *  - En prenda de paz (`guerra/index.ts`, `Relaciones.prendas` con `nuestra`): la campaña los llama cautivos para
 *    "liberar"; viven allá hasta su plazo.
 *  - Los que quedaron atrás, heridos, en un asalto que perdimos (asalto a cabos: `Prenda.k`): cautivos hasta su plazo.
 *  - Los que se fueron con la sequía (`sequia/irse.ts`, `Irse.idas`): afuera hasta la lluvia o quedados allá.
 *  - Casados: quien vive allá un año o más puede haberse casado con alguien de la ciudad. Sale puro de la persona y el
 *    clan (no es un hecho de la partida: es lo que se ve al tocar); el nombre del otro lo da la ciudad.
 *  - Sus parientes aquí: la gente del clan que vive con nosotros (bodas de `guerra/index.ts`, prendas suyas) tiene un
 *    pariente en la ciudad (también puro, para el toque).
 */
import type { Sim } from "../sim";
import { TICKS_PER_YEAR } from "../calendar";
import { People } from "../people/people";
import { guerraOf } from "../guerra";
import { sequiaOf } from "../sequia";
import { h } from "./levantar";

export const enum NuestroK {
  Prenda = 0,
  Sequia = 1,
  SequiaQuedo = 2,
  /** Asalto a cabos: quedó atrás, herido, en un asalto que perdimos (`Prenda.k`). */
  Cautivo = 3,
}

export interface Nuestro {
  p: number;
  nombre: string;
  k: NuestroK;
  /** Año (de la partida) en que llegó; y en que vuelve (prenda). */
  desde: number;
  hasta?: number;
  /** Casado/a con alguien de la ciudad (índice estable para nombrarlo). */
  casado?: number;
}

/** Alguien del clan que vive con nosotros (para su pariente allá). */
export interface SuyoAqui {
  p: number;
  nombre: string;
}

/** Cuántos de los nuestros caminan en la ciudad, como mucho (los demás están en su casa). */
export const NUESTROS_A_LA_VISTA = 4;
/** % de los que viven allá un año o más que se casaron (puro por persona). */
export const CASADO_PCT = 40;

const anio = (t: number) => Math.floor(t / TICKS_PER_YEAR) + 1;

/** Los nuestros que viven hoy en la ciudad del clan `c`, en orden fijo (por persona). */
export function nuestrosEn(sim: Sim, c: number, mundo: number): Nuestro[] {
  const pe = sim.people instanceof People ? sim.people : null;
  // Las prendas nuestras y los idos están fuera del mapa por definición: basta que vivan.
  const vivo = (p: number) => !!pe && !pe.dead[p];
  const nombre = (p: number) => (sim.names[p] ?? "Alguien").split(" ")[0];
  const out: Nuestro[] = [];
  const ya = new Set<number>();
  const add = (n: Nuestro, t0: number) => {
    if (ya.has(n.p) || !vivo(n.p)) return;
    ya.add(n.p);
    if (sim.tick - t0 >= TICKS_PER_YEAR && h(mundo, c, 0xca5a, n.p) % 100 < CASADO_PCT) n.casado = h(mundo, c, 0xca5b, n.p) % 1000;
    out.push(n);
  };
  for (const pr of guerraOf(sim)?.prendas ?? [])
    if (pr.nuestra && pr.c === c) add({ p: pr.persona, nombre: nombre(pr.persona), k: pr.k ? NuestroK.Cautivo : NuestroK.Prenda, desde: anio(pr.desde), hasta: anio(pr.hasta) }, pr.desde);
  for (const i of sequiaOf(sim)?.irse.idas ?? [])
    if (i.c === c && i.e !== 1)
      for (const p of i.p) add({ p, nombre: nombre(p), k: i.e === 2 ? NuestroK.SequiaQuedo : NuestroK.Sequia, desde: anio(i.t) }, i.t);
  return out.sort((a, b) => a.p - b.p);
}

/** La gente de ese clan que vive con nosotros (bodas y prendas suyas), en orden fijo. */
export function suyosAqui(sim: Sim, c: number): SuyoAqui[] {
  const pe = sim.people instanceof People ? sim.people : null;
  const g = guerraOf(sim);
  if (!pe || !g) return [];
  const ps = new Set<number>();
  for (const b of g.bodas) if (b.c === c && b.b >= 0) ps.add(b.b);
  for (const pr of g.prendas) if (!pr.nuestra && pr.c === c) ps.add(pr.persona);
  return [...ps]
    .filter((p) => !pe.dead[p] && pe.agentOf[p] >= 0)
    .sort((a, b) => a - b)
    .map((p) => ({ p, nombre: (sim.names[p] ?? "Alguien").split(" ")[0] }));
}
