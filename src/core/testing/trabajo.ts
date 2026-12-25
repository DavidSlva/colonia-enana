/**
 * La medida del tramo 6 de la autonomía ("La obra larga"; diseño "Enanos que trabajan solos (autonomía)" de
 * docs/diseno.md): "del día 30 al 120 trabajan de 60 a 75 % del tiempo despiertos, nadie dice «Sin hacer nada» y no
 * pasan de 40 casillas cavadas por persona". Definiciones (decisión "Autonomía, tramo 6" en docs/decisiones.md):
 *  - Se mira cada MUESTRA ticks a cada adulto N0 vivo, sin reclutar y fuera de crisis.
 *  - DESPIERTO: no duerme. TRABAJA: despierto, con un trabajo tomado (yendo a él o haciéndolo) y sin estar comiendo.
 *  - "Sin hacer nada": lo que dice la ficha (`currentTaskLabel`), muestra por muestra.
 *  - CAVADAS: las casillas de roca, tierra o mena que se excavaron desde el día 0 (todas: las de la colonia y las del
 *    jugador, que en estas partidas no hay), divididas por los adultos vivos al final.
 * Sin azar ni efectos: solo lee (el gancho de excavar se encadena y no cambia nada).
 */
import type { Sim } from "../sim";
import { Activity, Tier } from "../agents";
import { Tile } from "../map";
import { TICKS_PER_DAY } from "../calendar";
import { systemsState, currentTaskLabel } from "../systems";

/** Cada cuánto se mira (ticks). */
export const MUESTRA = 20;

export interface MedidaTrabajo {
  /** Muestras de adultos despiertos y de esas, trabajando. */
  despierto: number;
  trabaja: number;
  /** Muestras que decían "Sin hacer nada". */
  sinHacer: number;
  /** Casillas excavadas desde que empezó a contar (roca, tierra, mena). */
  cavadas: number;
  /** Adultos vivos al final. */
  adultos: number;
  /** Lo que hacían cuando no trabajaban (la ficha), para entender una falla. */
  libres: Map<string, number>;
}

export const pctTrabajo = (m: MedidaTrabajo): number => (m.despierto > 0 ? (100 * m.trabaja) / m.despierto : 0);
export const cavadasPorAdulto = (m: MedidaTrabajo): number => (m.adultos > 0 ? m.cavadas / m.adultos : 0);

/** Pone el contador de casillas cavadas (desde ya). */
export function contarCavadas(sim: Sim): { n: number } {
  const st = systemsState(sim)!;
  const c = { n: 0 };
  const prev = st.digHook;
  st.digHook = (t, a, i, mat) => {
    prev?.(t, a, i, mat);
    if (t === Tile.Rock || t === Tile.Soil || t === Tile.Ore) c.n++;
  };
  return c;
}

const adulto = (sim: Sim, a: number): boolean => sim.people?.lifeStage?.(sim.agents.nameId[a]) !== 0;

/** Juega del día actual al día `hasta`, midiendo desde el día `desde` (los días se cuentan desde el tick 0). */
export function medirTrabajo(sim: Sim, desde: number, hasta: number, cavadas: { n: number }, cadaDia?: (d: number) => void): MedidaTrabajo {
  const st = systemsState(sim)!;
  const ag = sim.agents;
  const m: MedidaTrabajo = { despierto: 0, trabaja: 0, sinHacer: 0, cavadas: 0, adultos: 0, libres: new Map() };
  const fin = hasta * TICKS_PER_DAY;
  while (sim.tick < fin && ag.alive > 0) {
    sim.step();
    if (sim.tick % TICKS_PER_DAY === 0) cadaDia?.(sim.tick / TICKS_PER_DAY);
    if (sim.tick < desde * TICKS_PER_DAY || sim.tick % MUESTRA !== 0) continue;
    ag.tierLists();
    for (let k = 0; k < ag.n0Count; k++) {
      const a = ag.n0[k];
      const act = ag.activity[a];
      if (act === Activity.Dead || act === Activity.Sleeping || ag.tier[a] !== Tier.Detailed) continue;
      if (!adulto(sim, a)) continue;
      if (sim.people?.inBreak(ag.nameId[a])) continue;
      if (a < st.extra.capacity && st.extra.drafted[a] === 1) continue;
      m.despierto++;
      if (ag.job[a] >= 0 && act !== Activity.Eating) m.trabaja++;
      else {
        const l = currentTaskLabel(sim, a);
        if (l === "Sin hacer nada") m.sinHacer++;
        const clave = l.split(":")[0];
        m.libres.set(clave, (m.libres.get(clave) ?? 0) + 1);
      }
    }
  }
  ag.tierLists();
  for (let k = 0; k < ag.n0Count; k++) {
    const a = ag.n0[k];
    if (ag.activity[a] !== Activity.Dead && adulto(sim, a)) m.adultos++;
  }
  m.cavadas = cavadas.n;
  return m;
}
