/**
 * "Que la gente cite lo que vivió" (src/core/people/citas.ts; decisión "Las cartas entre dos citan lo que vivieron"):
 * una carta entre dos con historia cita su hecho real; sin historia queda la causa de hoy; la cita no cambia la partida
 * (stateHash igual) y guardar y seguir da la misma carta.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { TICKS_PER_DAY } from "../calendar";
import { HechoTipo } from "../cronica/api";
import { eventsOf, TEMPLATES } from "../events";
import { stateHash } from "../hash";
import { checkSaveResume } from "../testing/guardado";
import { citaEntre, conCita } from "./citas";
import type { People } from "./people";

const REG = { events: { director: false } } as const;
const RENCILLA = TEMPLATES.get("personal_rencilla")!;
const MULETA = "le talló una muleta con sus propias manos";

function partida(seed = 3): Sim {
  const sim = new Sim({ w: 48, h: 48, d: 3, seed, colonists: 10 });
  registerSystems(sim, REG);
  sim.stock.food = 500;
  return sim;
}
const dias = (sim: Sim, n: number) => {
  for (let k = 0; k < n * TICKS_PER_DAY; k++) sim.step();
};
/** Dos personas vivas sin nada entre ellas (ni en la crónica ni en los recuerdos). */
function sinHistoria(sim: Sim, salvo: number[]): [number, number] {
  const pe = sim.people as People;
  for (let a = 0; a < pe.count; a++)
    for (let b = a + 1; b < pe.count; b++) if (!salvo.includes(a) && !salvo.includes(b) && !pe.dead[a] && !pe.dead[b] && !citaEntre(sim, a, b)) return [a, b];
  throw new Error("todos tienen historia");
}
/** La rencilla del director entre a y b (c media); devuelve la carta. */
function rencilla(sim: Sim, a: number, b: number, c: number) {
  const n = sim.cards.length;
  expect(eventsOf(sim)!.director.fire(RENCILLA, [a, b, c], true)).toBe(true);
  return sim.cards[n] ?? sim.cards[sim.cards.length - 1];
}

describe("historia entre dos: la carta cita lo que vivieron", () => {
  it("con historia, la carta cita el hecho real entre los dos; la causa de hoy queda debajo para la huella", () => {
    const sim = partida();
    dias(sim, 2);
    const [a, b, c] = [0, 1, 2];
    sim.cronica!.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: b, b: a, s: "prueba", x: `${sim.names[b]} ${MULETA} a ${sim.names[a]}.` });
    dias(sim, 3);
    const card = rencilla(sim, a, b, c);
    expect(card.cita).toBeDefined();
    expect(card.cita!.cause).toContain(MULETA);
    expect(card.cita!.cause).toMatch(/^.+ busca a quién culpar\. Entre los dos queda lo del día \d+ de \w+/);
    // Lo que se guarda en `cause` sigue siendo la causa de siempre (la cita va aparte y la pantalla la pone encima).
    expect(card.cause).not.toContain(MULETA);
  });

  it("la más pesada gana a la más reciente, y entre las que pesan igual, la más reciente", () => {
    const sim = partida(5);
    dias(sim, 1);
    sim.cronica!.record({ t: sim.tick, k: HechoTipo.Otro, i: 3, a: 3, b: 4, s: "prueba", x: "Lo grave." });
    dias(sim, 1);
    sim.cronica!.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, a: 4, b: 3, s: "prueba:leve", x: "Lo leve." });
    dias(sim, 1);
    expect(citaEntre(sim, 3, 4)!.texto).toContain("Lo grave.");
    sim.cronica!.record({ t: sim.tick, k: HechoTipo.Otro, i: 3, a: 3, b: 4, s: "prueba:otra", x: "Lo grave y nuevo." });
    expect(citaEntre(sim, 3, 4)!.texto).toContain("Lo grave."); // lo de este mismo tick no cuenta (es la carta misma)
    dias(sim, 1);
    expect(citaEntre(sim, 4, 3)!.texto).toContain("Lo grave y nuevo.");
  });

  it("sin historia entre los dos, la carta queda con la causa general de hoy", () => {
    const sim = partida();
    dias(sim, 3);
    const [a, b] = sinHistoria(sim, []);
    const c = [0, 1, 2, 3].find((x) => x !== a && x !== b)!;
    const card = rencilla(sim, a, b, c);
    expect(card.cita).toBeUndefined();
    expect(conCita(sim, a, b, "Causa.", undefined, true)).toEqual({});
  });

  it("la cita no cambia la partida: con o sin ella, el mismo stateHash", () => {
    const run = (sinCitas: boolean) => {
      const sim = partida(7);
      dias(sim, 2);
      sim.cronica!.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: 0, b: 1, s: "prueba", x: `${sim.names[0]} ${MULETA} a ${sim.names[1]}.` });
      dias(sim, 2);
      const card = rencilla(sim, 0, 1, 2);
      const hashes: number[] = [stateHash(sim)];
      if (sinCitas) for (const k of sim.cards) delete k.cita;
      for (let d = 0; d < 6; d++) {
        dias(sim, 1);
        if (sinCitas) for (const k of sim.cards) delete k.cita;
        hashes.push(stateHash(sim));
      }
      return { hashes, cita: card.cita };
    };
    const con = run(false);
    const sin = run(true);
    expect(con.cita).toBeDefined();
    expect(con.hashes).toEqual(sin.hashes);
  });

  it("guardar y seguir da la misma carta con la misma cita", () => {
    let cita: string | undefined;
    const r = checkSaveResume({
      sim: { w: 48, h: 48, d: 3, seed: 11, colonists: 10 },
      register: REG,
      setup: (sim) => {
        sim.stock.food = 500;
      },
      ticks: 6 * TICKS_PER_DAY + 20,
      saves: [3 * TICKS_PER_DAY + 50, 5 * TICKS_PER_DAY + 7],
      every: 600,
      daily: (sim) => {
        const d = sim.tick / TICKS_PER_DAY;
        if (d === 2) sim.cronica!.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: 0, b: 1, s: "prueba", x: `${sim.names[0]} ${MULETA} a ${sim.names[1]}.` });
        if (d === 4 || d === 6) {
          const card = rencilla(sim, 1, 0, 2);
          cita ??= card.cita?.cause;
        }
      },
    });
    expect(r.diverged).toBeNull();
    expect(cita).toContain(MULETA);
    const conCitaRef = r.reference.cards.filter((k) => k.cita);
    expect(conCitaRef.length).toBeGreaterThan(0);
  });
});
