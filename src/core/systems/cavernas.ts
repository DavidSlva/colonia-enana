/**
 * Primera vez que la colonia llega a un estrato de cavernas (MAPA-05): una entrada en la crónica (y en el registro)
 * cuando un colono puede ir caminando a las galerías de un nivel de `site.cavernDepths`. Una vez por estrato y por
 * partida (bandera del motor de eventos, que se guarda con él).
 *
 * Se revisa una vez por día. La caverna de un nivel es su componente caminable más grande, si ocupa al menos un
 * décimo del nivel (las galerías son ~40 %; lo que excava la colonia antes de llegar es mucho menos). Todo sale del
 * mapa de ahora y de dónde están los colonos: no guarda nada propio.
 */
import type { Sim } from "../sim";
import type { PathFinder } from "../path";
import { Tile } from "../map";
import { Activity, Tier } from "../agents";
import { eventsOf } from "../events";
import { chronicle } from "../events/director";

/** Marca (para siempre) de la caverna del nivel z a la que la colonia ya se abrió paso: `CAVERNA_ABIERTA + z`. */
export const CAVERNA_ABIERTA = "lugar:caverna:";
const FLAG = CAVERNA_ABIERTA;

/** Los niveles de caverna a los que la colonia ya se abrió paso (hay camino), de arriba abajo. */
export function cavernasAbiertas(sim: Sim, flag: (name: string) => boolean): number[] {
  return sim.site.cavernDepths.filter((z) => flag(FLAG + z));
}

export function checkCaverns(sim: Sim, pf: PathFinder): void {
  const ev = eventsOf(sim);
  if (!ev || sim.agents.alive === 0) return;
  const flags = ev.state.flags;
  const m = sim.map;
  const plane = m.w * m.h;
  for (const z of sim.site.cavernDepths) {
    if (z < 1 || z >= m.d || flags.has(FLAG + z)) continue;
    // Componente más grande del nivel (en orden de casillas: el empate lo gana el primero).
    const count = new Map<number, number>();
    let best = -1;
    let bestN = 0;
    for (let i = z * plane; i < (z + 1) * plane; i++) {
      if (m.tiles[i] !== Tile.Open) continue;
      const c = pf.componentOf(i);
      if (c < 0) continue;
      const n = (count.get(c) ?? 0) + 1;
      count.set(c, n);
      if (n > bestN) {
        bestN = n;
        best = c;
      }
    }
    if (best < 0 || bestN * 10 < plane) continue;
    const ag = sim.agents;
    for (let a = 0; a < ag.count; a++) {
      if (ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead || pf.componentOf(ag.pos[a]) !== best) continue;
      flags.set(FLAG + z, -1); // -1: para siempre (un número es hasta qué tick dura)
      const where = `a ${z} ${z === 1 ? "nivel" : "niveles"} bajo la superficie`;
      // Fase 6: la caverna recibe nombre en la lengua de la colonia (sin azar de la partida: no cambia nada más).
      const nm = sim.lengua?.fresh(0, "lugar", (Math.imul(z + 1, 0x9e3779b1) ^ sim.seed) >>> 0);
      const called = nm ? ` y la llamó ${nm.word}, «${nm.spanish ?? nm.gloss}»` : "";
      chronicle(ev.ctx, `La colonia llegó a una caverna ${where}${called}: galerías con setas, charcas y bichos de lo hondo.`, 2, "caverna_abierta", [ag.nameId[a]]);
      sim.say(`Se abrió paso a una caverna ${where}. Hay setas de caverna y charcas; en lo oscuro rondan bichos de lo hondo.`);
      break;
    }
  }
}
