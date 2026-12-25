/**
 * Trabajo diario (decisión "Trabajo diario: dos canteras y los quehaceres" del 2026-12-25 en docs/decisiones.md; David:
 * "a la 1 y 2"). Lo que se comprueba:
 *  - en "Lo básico solos" nada cambia: el mismo `stateHash` con y sin los quehaceres, sin bloque, y una sola cantera;
 *  - en "Hacen mucho" caben dos canteras a la vez;
 *  - el polvo sale de las pisadas y de cavar, pide que barran, y barrer lo limpia (con la causa en la ficha);
 *  - lo que entra al almacén pide ordenarlo;
 *  - los quehaceres sin tomar nunca son más que los que están libres, y con hambre no se ponen;
 *  - guardar y seguir es igual a no guardar.
 * Partidas cortas y deterministas (la estrategia de siempre en 64×64×4, como el tramo 5).
 */
import { describe, it, expect } from "vitest";
import { Sim } from "./sim";
import { Tile } from "./map";
import { registerSystems, systemsState, currentTaskLabel } from "./systems";
import { partidaNueva } from "./systems/autonomia";
import { quehaceresOf, QUEHACERES_BLOB } from "./systems/quehaceres";
import { cavaOf, CANTERAS_MAX } from "./systems/cava";
import { obrasOf } from "./systems/obras";
import { stateHash } from "./hash";
import { saveSim, loadSim } from "./save";
import { TICKS_PER_DAY } from "./calendar";
import { newStrategy, strategyDay } from "./testing/estrategia";
import { JOB_BARRER, JOB_ORDENAR } from "./systems/worktypes";
import { Autonomia } from "../content/obras";
import { SalaTipo } from "../content/cava";
import { POLVO_SUCIA, ORDENA, Polvo } from "../content/quehaceres";

type Opts = Parameters<typeof registerSystems>[1];

function partida(seed: number, nueva = true, opts: Opts = {}): { sim: Sim; dia: (n: number) => void } {
  const sim = new Sim({ w: 64, h: 64, d: 4, seed, colonists: 10 });
  registerSystems(sim, opts);
  if (nueva) partidaNueva(sim);
  const s = newStrategy();
  const dia = (n: number) => {
    for (let d = 0; d < n; d++) {
      strategyDay(sim, s);
      for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
    }
  };
  return { sim, dia };
}

function trabajosDe(sim: Sim, kind: number): number[] {
  const jobs = systemsState(sim)!.jobs;
  const out: number[] = [];
  for (let id = 0; id < jobs.high; id++) if (jobs.target[id] >= 0 && jobs.kind[id] === kind) out.push(id);
  return out;
}

describe("trabajo diario: dos canteras y los quehaceres", () => {
  it("en «Lo básico solos» no cambia nada: el mismo stateHash con y sin los quehaceres, sin bloque y una cantera", () => {
    const a = partida(2026, false);
    const b = partida(2026, false, { quehaceres: false });
    expect(obrasOf(a.sim)!.autonomia).toBe(Autonomia.Basico);
    a.dia(8);
    b.dia(8);
    expect(stateHash(a.sim)).toBe(stateHash(b.sim));
    expect(a.sim.saveHooks.has(QUEHACERES_BLOB)).toBe(false);
    expect(trabajosDe(a.sim, JOB_BARRER).length + trabajosDe(a.sim, JOB_ORDENAR).length).toBe(0);
    // Por debajo de "Hacen mucho", una cantera abierta ya llena el cupo (lo de siempre).
    const cv = cavaOf(a.sim)!;
    cv.salas.push({ ...cv.salas[0], id: 9999, t: SalaTipo.Cantera, estado: 0 } as (typeof cv.salas)[number]);
    expect(cv.canteraLlena()).toBe(true);
    cv.salas.pop();
  }, 60_000);

  it("en «Hacen mucho» caben dos canteras a la vez", () => {
    const { sim, dia } = partida(2026);
    dia(2);
    const cv = cavaOf(sim)!;
    const base = cv.salas.filter((s) => s.t === SalaTipo.Cantera && cv.estadoSala(s.id) !== "hecha").length;
    expect(CANTERAS_MAX).toBe(2);
    const molde = cv.salas[0];
    const falsa = (id: number) => ({ ...molde, id, t: SalaTipo.Cantera, estado: 0 }) as typeof molde;
    for (let k = base; k < 1; k++) cv.salas.push(falsa(9000 + k));
    expect(cv.canteraLlena()).toBe(false);
    cv.salas.push(falsa(9100));
    expect(cv.canteraLlena()).toBe(true);
  }, 60_000);

  it("el polvo de las pisadas y de la cava pide que barran; barrer limpia y la ficha dice dónde y por qué", () => {
    const { sim, dia } = partida(2026);
    const st = systemsState(sim)!;
    let barridas = 0;
    let etiqueta = "";
    const prev = st.jobs.custom[JOB_BARRER]!;
    st.jobs.custom[JOB_BARRER] = {
      ...prev,
      complete: (id, t, a) => {
        barridas++;
        etiqueta ||= prev.labelAt!(true, t);
        prev.complete(id, t, a);
      },
    };
    dia(40);
    const q = quehaceresOf(sim)!;
    expect(sim.saveHooks.has(QUEHACERES_BLOB)).toBe(true);
    expect(barridas).toBeGreaterThan(0);
    expect(etiqueta).toMatch(/^Barriendo (el|la) .+: (el polvo de la cava|lo que traen los pies|la tierra de afuera)$/);
    // Cavar junto a una sala hecha la ensucia con el polvo de la cava.
    const cv = cavaOf(sim)!;
    const sala = cv.hechas(SalaTipo.Dormir)[0];
    expect(sala).toBeDefined();
    const c = sala.celdas.find((i) => sim.map.tiles[i] === Tile.Open)!;
    q.polvo.delete(c);
    q.cavada(Tile.Rock, c + 1);
    expect(q.polvo.get(c)).toBeGreaterThan(0);
    expect(q.causa.get(c)).toBe(Polvo.Cava);
    // Una casilla sucia se barre: queda limpia.
    q.polvo.set(c, POLVO_SUCIA * 2);
    q.barrida(c);
    expect(q.polvo.has(c)).toBe(false);
    expect(q.limpieza(sala.celdas)).toBeGreaterThanOrEqual(0);
  }, 120_000);

  it("lo que entra al almacén pide ordenarlo; los quehaceres sin tomar no pasan de los que están libres; con hambre, nada", () => {
    const { sim, dia } = partida(2026);
    dia(25);
    const q = quehaceresOf(sim)!;
    const st = systemsState(sim)!;
    // Los quehaceres sin tomar nunca pasan de los que están libres (o de los que ya estaban puestos).
    const sueltos = () => [...trabajosDe(sim, JOB_BARRER), ...trabajosDe(sim, JOB_ORDENAR)].filter((id) => st.jobs.claim[id] < 0).length;
    const libres = (q as unknown as { libres(): number }).libres();
    const antes = sueltos();
    q.trabajos();
    expect(sueltos()).toBeLessThanOrEqual(Math.max(antes, libres));
    // Entra piedra al almacén: pide ordenarlo (si hay despensa).
    if (cavaOf(sim)!.hechas(SalaTipo.Despensa).length) {
      q.desorden = 0;
      q.vistoPiedra = Math.floor(sim.stock.stone);
      q.vistoComida = Math.floor(sim.stock.food);
      sim.stock.stone += ORDENA * 2;
      (q as unknown as { entradas(): void }).entradas();
      expect(q.desorden).toBeGreaterThanOrEqual(ORDENA * 2);
    }
    // Con hambre no se ponen quehaceres nuevos.
    for (const id of [...trabajosDe(sim, JOB_BARRER), ...trabajosDe(sim, JOB_ORDENAR)]) if (st.jobs.claim[id] < 0) st.jobs.remove(id);
    const comida = sim.stock.food;
    sim.stock.food = 0;
    for (const i of q.polvo.keys()) q.polvo.set(i, POLVO_SUCIA * 3);
    q.trabajos();
    expect([...trabajosDe(sim, JOB_BARRER), ...trabajosDe(sim, JOB_ORDENAR)].filter((id) => st.jobs.claim[id] < 0).length).toBe(0);
    sim.stock.food = comida;
  }, 120_000);

  it("la ficha dice el quehacer de quien lo hace", () => {
    const { sim, dia } = partida(2026);
    const st = systemsState(sim)!;
    let visto = "";
    for (let d = 0; d < 40 && !visto; d++) {
      dia(1);
      const ag = sim.agents;
      for (let a = 0; a < ag.count && !visto; a++) {
        const id = ag.job[a];
        if (id >= 0 && (st.jobs.kind[id] === JOB_BARRER || st.jobs.kind[id] === JOB_ORDENAR)) visto = currentTaskLabel(sim, a);
      }
    }
    expect(visto).toMatch(/barrer|Barriendo|ordenar|Ordenando/);
  }, 120_000);

  it("guardar y seguir es igual a no guardar", () => {
    const a = partida(7);
    a.dia(30);
    for (let i = 0; i < 777; i++) a.sim.step();
    expect(a.sim.saveHooks.has(QUEHACERES_BLOB)).toBe(true);
    expect(quehaceresOf(a.sim)!.polvo.size).toBeGreaterThan(0);
    const b = loadSim(saveSim(a.sim));
    registerSystems(b, {});
    expect(stateHash(b)).toBe(stateHash(a.sim));
    for (let t = 0; t < 3 * TICKS_PER_DAY; t++) {
      a.sim.step();
      b.step();
    }
    expect(stateHash(b)).toBe(stateHash(a.sim));
  }, 120_000);
});
