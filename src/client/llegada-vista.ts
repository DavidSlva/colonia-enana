/**
 * Peleas y monstruos, parte 3: "La llegada" (2026-12-26; decisión en docs/decisiones.md). En el worker: arma
 * `Snapshot.llegada3d`, lo que la vista 3D necesita para las señales antes de que aparezca una Grande y para la reacción
 * de cada enano cuando aparece. SOLO LEE lo que la partida ya sabe (la escalera de `criaturas/grandes.ts` y la valentía
 * de cada persona): no guarda nada, no pide azar y no cambia el `stateHash` (lo prueba llegada-vista.test.ts).
 *
 *  - RONDA: la Grande ronda la colonia (escalón "ronda"). La vista hace temblar el suelo de vez en cuando; `puede` es la
 *    pasada del día (la de `grandes.ts`, cada TICKS_PER_DAY con su desfase) en que ya se cumplen sus mínimos para entrar:
 *    las señales se juntan en las horas antes. Si esa pasada no la trae (dejó de tener lo que la llama), `puede` pasa a la
 *    del día siguiente: la señal es del mundo, no una promesa.
 *  - LLEGADA: entró al mapa (escalón "llegada"). `desde` es el tick en que entró; durante las primeras horas va la
 *    valentía de cada colono (para que cada uno mire, se plante, retroceda o se cubra).
 *
 * El tipo va aquí y se suma a `Snapshot` con una ampliación del módulo (no se toca src/core).
 */
import type { Sim } from "../core/sim";
import { Activity, Tier } from "../core/agents";
import { TICKS_PER_DAY } from "../core/calendar";
import { criaturasOf } from "../core/criaturas/grandes";
import { ticksMinimos } from "../core/criaturas/api";
import { AVISO_BESTIA_MIN_TICKS } from "../core/guerra/api";
import { valentia } from "../core/defensa/choque";

/** Lo de la llegada que ve la pantalla (solo vista: no se guarda). */
export interface LlegadaTres {
  /** La Grande (su id, el de `CriaturasVista.grandes`). */
  grande: number;
  fase: "ronda" | "llegada";
  /** Tick en que entró a la fase. */
  desde: number;
  /** En ronda: el tick de la primera pasada del día en que ya puede entrar (≥ el tick de la foto). */
  puede: number;
  /** La casilla del borde del mapa que mira a su guarida (por donde viene). */
  borde: [number, number];
  /** En la llegada, sus primeras horas: de a 2, agente y valentía (0..100) de cada colono detallado y vivo. */
  valor: number[];
}

declare module "../core/protocol" {
  interface Snapshot {
    /** Peleas, parte 3 (src/client/llegada-vista.ts): señales y reacciones de la llegada de una Grande. Solo vista. */
    llegada3d?: LlegadaTres;
  }
}

/** Desfase de la pasada del día de las Grandes (`DIA_OFFSET` de core/criaturas/grandes.ts; la prueba lo comprueba). */
export const GRANDES_DIA_OFFSET = 240;
/** Ticks después de entrar en que va la valentía (las reacciones duran unos segundos; la carta pausa al entrar). */
export const VALOR_TICKS = 300;

/** El primer tick ≥ t en que corre la pasada del día de las Grandes (`(tick + desfase) % día === 0`). */
export function pasadaDesde(t: number): number {
  const r = (t + GRANDES_DIA_OFFSET) % TICKS_PER_DAY;
  return r === 0 ? t : t + TICKS_PER_DAY - r;
}

export function llegadaTres(sim: Sim): LlegadaTres | undefined {
  const g = criaturasOf(sim);
  if (!g) return undefined;
  const now = sim.tick;
  const e = g.e.find((x) => x.escalon === "llegada" && g.ent?.g === x.id) ?? g.e.find((x) => x.escalon === "ronda" && x.vida !== "muerta");
  if (!e) return undefined;
  const d = g.defs[e.id];
  if (!d) return undefined;
  // El borde que mira a su guarida (como `borde` de grandes.ts).
  const W = sim.map.w, H = sim.map.h, cx = W >> 1, cy = H >> 1;
  const dx = Math.sign(d.x - g.w.x), dy = Math.sign(d.y - g.w.y);
  const borde: [number, number] = dx === 0 && dy === 0 ? [0, cy] : [cx + dx * (cx - 1), cy + dy * (cy - 1)];
  if (e.escalon === "ronda") {
    const min = ticksMinimos("ronda", g.dif);
    const listo = Math.max(e.desde + min, e.rondaT + Math.max(min, AVISO_BESTIA_MIN_TICKS));
    return { grande: e.id, fase: "ronda", desde: e.rondaT >= 0 ? e.rondaT : e.desde, puede: pasadaDesde(Math.max(now, listo)), borde, valor: [] };
  }
  const valor: number[] = [];
  if (now - e.desde <= VALOR_TICKS) {
    const ag = sim.agents;
    for (let a = 0; a < ag.count; a++) {
      if (ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead) continue;
      valor.push(a, valentia(sim, ag.nameId[a]));
    }
  }
  return { grande: e.id, fase: "llegada", desde: e.desde, puede: -1, borde, valor };
}
