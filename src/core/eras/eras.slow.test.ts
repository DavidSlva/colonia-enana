/**
 * Condición de la fase 5 ("se puede pasar de era, y también fallar y retroceder"), versión larga (npm run test:lento):
 *  - Bien jugada (estrategia scriptada que además indaga): varias semillas llegan a la Era del Asentamiento.
 *  - Descuidada (solo las órdenes del primer día): no llega en el mismo plazo.
 *  - Forzada: matar a los portadores en plena transición la hace fracasar; una hambruna en el Asentamiento lo pierde.
 * Imprime el ritmo medido (año de la transición y del cambio) para docs/decisiones.md.
 */
import { describe, it, expect } from "vitest";
import { TICKS_PER_YEAR } from "../calendar";
import { EraFase } from "../saber/api";
import { eventsOf } from "../events";
import { Activity } from "../agents";
import { RITMO_ERAS } from "../../content/eras";
import { playEras } from "../testing/eras";
import type { Sim } from "../sim";

const YEARS = 8;
const fmt = (v: number | null) => (v === null ? "—" : v.toFixed(2));

/** Mata a `n` colonos adultos vivos, primero los que portan más saberes (de mayor a menor id para desempatar). */
function killCarriers(sim: Sim, n: number): number {
  const kill = eventsOf(sim)!.ctx.hooks.kill!;
  const carriers = new Map<number, number>();
  for (const v of sim.saber?.views().known ?? []) for (const c of v.carriers) carriers.set(c.id, (carriers.get(c.id) ?? 0) + 1);
  const ag = sim.agents;
  const alive: { a: number; k: number }[] = [];
  for (let a = 0; a < ag.count; a++) {
    if (ag.activity[a] === Activity.Dead || ag.tier[a] === 0) continue;
    const p = ag.nameId[a];
    alive.push({ a, k: carriers.get(p) ?? carriers.get(a) ?? 0 });
  }
  alive.sort((x, y) => y.k - x.k || y.a - x.a);
  let done = 0;
  for (const { a } of alive.slice(0, n)) {
    kill(a, "un accidente", "Murió en el derrumbe de la galería vieja.");
    done++;
  }
  return done;
}

describe("fase 5: pasar de era, fallar y retroceder", () => {
  const good: (number | null)[] = [];
  for (const seed of [1, 2, 3, 4]) {
    it(`bien jugada, semilla ${seed}: llega a la Era del Asentamiento`, () => {
      const r = playEras(seed, YEARS, { inquire: true, daily: (_s, _d, e) => e.current() === "asentamiento" });
      console.log(`semilla ${seed} bien jugada: transición año ${fmt(r.transitionAt)}, asentamiento año ${fmt(r.settledAt)}, legado ${r.eras.view().legacy?.kind ?? "—"}, ${Math.round(r.ms)} ms; ${r.log.join(", ")}`);
      good.push(r.settledAt);
      expect(r.extinctAt).toBeNull();
      expect(r.settledAt).not.toBeNull();
      expect(r.settledAt!).toBeLessThanOrEqual(6);
      // Nada de pasar en el primer año: hacen falta excedente, gente y saber nuevo sostenidos.
      expect(r.settledAt!).toBeGreaterThan(1.5);
    });
  }

  for (const seed of [1, 2, 3]) {
    it(`descuidada, semilla ${seed}: no llega en el mismo plazo`, () => {
      const r = playEras(seed, 6, { careless: true });
      const v = r.eras.view();
      console.log(`semilla ${seed} descuidada: transición ${fmt(r.transitionAt)}, asentamiento ${fmt(r.settledAt)}, extinta ${fmt(r.extinctAt)}; ${v.meters.map((m) => `${m.id} ${m.value}`).join(", ")}`);
      expect(r.settledAt).toBeNull();
    });
  }

  it("forzada: matar a los portadores en plena transición la hace fracasar", () => {
    let killed = 0;
    const r = playEras(2, YEARS, {
      inquire: true,
      daily: (sim, _d, e) => {
        if (e.st.phase === EraFase.Transicion && killed === 0 && sim.tick - e.st.trStart >= 5 * 1200) killed = killCarriers(sim, Math.ceil(sim.agents.alive / 2));
        return killed > 0 && e.st.phase === EraFase.Estable;
      },
    });
    console.log(`forzada (portadores): ${killed} muertos; ${r.log.join(", ")}`);
    expect(killed).toBeGreaterThan(0);
    expect(r.log).toContain("era_fracaso");
    expect(r.eras.current()).toBe("piedra_viva");
    expect(r.eras.st.coolUntil).toBeGreaterThan(r.sim.tick);
  });

  it("forzada: una hambruna larga en el Asentamiento lo pierde (aviso, cuenta atrás y retroceso)", () => {
    let settled = -1;
    let countdownSeen = false;
    const r = playEras(3, YEARS + 2, {
      inquire: true,
      daily: (sim, d, e) => {
        if (settled < 0 && e.current() === "asentamiento") settled = d;
        if (settled >= 0 && e.current() === "asentamiento") {
          // Plaga en el almacén y en los huertos: la comida se pierde cada día.
          sim.stock.food = 0;
          if (e.st.phase === EraFase.Retroceso) countdownSeen = true;
        }
        return settled >= 0 && e.current() === "piedra_viva";
      },
    });
    console.log(`forzada (hambruna): asentamiento el día ${settled}, retroceso el año ${fmt(r.sim.tick / TICKS_PER_YEAR)}; ${r.log.join(", ")}`);
    expect(settled).toBeGreaterThanOrEqual(0);
    expect(countdownSeen).toBe(true);
    expect(r.eras.current()).toBe("piedra_viva");
    expect(r.log).toContain("era_retroceso_inicio");
    expect(r.log).toContain("era_retroceso");
    // Aviso antes: la cuenta atrás dura lo que dice el ritmo.
    expect(r.sim.tick / TICKS_PER_YEAR - settled / 60).toBeGreaterThan((RITMO_ERAS.bajoPiso + RITMO_ERAS.retroceso - 5) / 60);
  });
});
