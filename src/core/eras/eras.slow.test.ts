/**
 * Condición de la fase 5 ("se puede pasar de era, y también fallar y retroceder"), versión larga (npm run test:lento):
 *  - Bien jugada (estrategia scriptada que además indaga): varias semillas llegan a la Era del Asentamiento.
 *  - Descuidada (solo las órdenes del primer día): no llega en el mismo plazo.
 *  - Forzada: matar a los portadores en plena transición la hace fracasar; una hambruna en el Asentamiento lo pierde.
 * Imprime el ritmo medido (año de la transición y del cambio) para docs/decisiones.md.
 */
import { describe, it, expect } from "vitest";
import { TICKS_PER_YEAR } from "../calendar";
import { EraFase, SaberEstado } from "../saber/api";
import { saberOf } from "../saber";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { eventsOf } from "../events";
import { Activity } from "../agents";
import { RITMO_ERAS } from "../../content/eras";
import { playEras } from "../testing/eras";
import { stoneAgeOf } from "../systems/stoneage";
import type { ErasModule } from ".";
import type { Sim } from "../sim";

const YEARS = 8;
const fmt = (v: number | null) => (v === null ? "—" : v.toFixed(2));

/**
 * Mata a los colonos que portan más saberes (de mayor a menor id para desempatar), uno por vez, hasta dejar sin
 * portador vivo al menos `lost` saberes o llegar a `max` muertos. Con la enseñanza que reparte cada saber entre
 * 3 + pob/10 portadores, matar "la mitad" a ciegas a veces deja a uno de cada cosa: la prueba busca la pérdida, no
 * un número de muertos.
 */
function killCarriers(sim: Sim, lost: number, max: number, eras?: ErasModule): number {
  const kill = eventsOf(sim)!.ctx.hooks.kill!;
  const saber = saberOf(sim)!;
  const ag = sim.agents;
  const D = DESCUBRIMIENTOS.length;
  const living = () => {
    const out: number[] = [];
    for (let a = 0; a < ag.count; a++) if (ag.activity[a] !== Activity.Dead && ag.tier[a] !== 0) out.push(a);
    return out;
  };
  const known = (a: number) => {
    let k = 0;
    for (let d = 0; d < D; d++) if (saber.knows(ag.nameId[a], d)) k++;
    return k;
  };
  const gone = () => {
    let n = 0;
    const alive = living();
    for (let d = 0; d < D; d++) if (saber.state[d] === SaberEstado.Sabido && !alive.some((a) => saber.knows(ag.nameId[a], d))) n++;
    return n;
  };
  let done = 0;
  // Con `eras`: además, hasta que el conocimiento caiga bajo lo que pide el paso (la colonia bien jugada aguanta 4
  // pérdidas). Meta reescrita el 2026-12-24 (paso de era con sentido): en el paso, lo que lo hace fracasar es caer bajo
  // el piso de la era nueva (`floor` en la transición), no bajo el umbral.
  const low = () => {
    if (!eras) return true;
    const m = eras.meters().find((x) => x.id === "conocimiento")!;
    return eras.st.phase === EraFase.Transicion ? m.value < m.floor : m.value < m.threshold;
  };
  while (done < max && (gone() < lost || !low())) {
    const alive = living().sort((x, y) => known(y) - known(x) || y - x);
    if (alive.length <= 3) break;
    kill(alive[0], "un accidente", "Murió en el derrumbe de la galería vieja.");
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
      good[seed - 1] = r.settledAt;
      expect(r.extinctAt).toBeNull();
      expect(r.settledAt).not.toBeNull();
      // Nada de pasar en el primer año: hacen falta excedente, gente y saber nuevo sostenidos.
      expect(r.settledAt!).toBeGreaterThan(1.5);
    });
  }

  // Con 10 enanos, el medidor de población depende de un nacimiento (15 puntos): la estrategia scriptada tiene uno
  // cada varios años, así que una semilla puede tardar más por puro azar (semilla 1: sin nacimientos en 7 años).
  // Se pide que llegue dentro de YEARS en todas y en pocos años en casi todas.
  it("bien jugada: al menos 3 de 4 semillas llegan en 6 años o menos", () => {
    const seeds = [1, 2, 3, 4];
    const runs = seeds.map((seed, i) => good[i] !== undefined ? good[i] : playEras(seed, YEARS, { inquire: true, daily: (_s, _d, e) => e.current() === "asentamiento" }).settledAt);
    console.log(`bien jugada, asentamiento en los años ${runs.map(fmt).join(", ")}`);
    expect(runs.filter((y) => y !== null && y <= 6).length).toBeGreaterThanOrEqual(3);
  });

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
        if (e.st.phase === EraFase.Transicion && killed === 0 && sim.tick - e.st.trStart >= 5 * 1200) killed = killCarriers(sim, 4, Math.ceil((sim.agents.alive * 2) / 3), e);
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
          // Plaga en el almacén y crecidas que apagan los fuegos: la comida y el combustible se pierden cada día
          // (la colonia bien jugada caza y arma hogueras: sin quitarle el fuego, la hambruna sola no la baja del piso).
          // De la plaga se salva media ración por cabeza al día. Con los huertos vivos (6f) la comida entra a tandas
          // en la cosecha y nada en invierno; vaciar del todo el almacén cada mañana mataba de hambre a toda la
          // colonia antes de que terminara la cuenta atrás (40 días con legado dorado), y una colonia extinta no
          // retrocede. La prueba mira la era perdida, no la extinción (decisiones.md, "Hambruna forzada y huertos vivos").
          sim.stock.food = Math.floor(sim.agents.alive / 2);
          // Se apagan y se derrumban las hogueras (la estrategia las vuelve a armar cada mañana, y caen otra vez).
          const sa = stoneAgeOf(sim)!;
          sa.fuel = 0;
          const m = sim.map;
          for (const i of [...sa.hearthPos]) {
            const z = Math.floor(i / (m.w * m.h));
            const y = Math.floor((i % (m.w * m.h)) / m.w);
            sim.apply({ type: "hearth", x: i % m.w, y, z, remove: true });
          }
          if (e.st.phase === EraFase.Retroceso) countdownSeen = true;
        }
        return settled >= 0 && e.current() === "piedra_viva";
      },
    });
    console.log(`forzada (hambruna): asentamiento el día ${settled}, retroceso el año ${fmt(r.sim.tick / TICKS_PER_YEAR)}; ${r.log.join(", ")}`);
    expect(settled).toBeGreaterThanOrEqual(0);
    expect(countdownSeen).toBe(true);
    expect(r.extinctAt).toBeNull();
    expect(r.eras.current()).toBe("piedra_viva");
    expect(r.log).toContain("era_retroceso_inicio");
    expect(r.log).toContain("era_retroceso");
    // Aviso antes: la cuenta atrás dura lo que dice el ritmo.
    expect(r.sim.tick / TICKS_PER_YEAR - settled / 60).toBeGreaterThan((RITMO_ERAS.bajoPiso + RITMO_ERAS.retroceso - 5) / 60);
  });
});
