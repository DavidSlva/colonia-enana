/**
 * Arreglos de la auditoría de la fase 2 (docs/revisiones/fase-2-auditoria.md): entierros (#8),
 * huida visible (#10), ánimo creativo (#7) y pensamientos que antes no se emitían (#11), con el módulo
 * de personas real.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { Tile, Mark } from "../map";
import { Activity, Tier } from "../agents";
import { People, Break } from "../people";
import { MATERIALS, F, NUM_FACETS } from "../people/data";
import { registerSystems, systemsState, isDrafted, SKILL_CONSTRUCCION, SKILL_AGRICULTURA, ACTIVE_SKILLS, JOB_BURY, SKILL_MINERIA } from "./index";
import { kill } from "./needs";
import { FLEE_DISTANCE } from "./flight";
import { TICKS_PER_DAY } from "../calendar";

/** Superficie abierta y el resto roca; colonos juntos en el centro, sin hambre ni sueño molestos. */
function flat(colonists: number, seed = 3) {
  const sim = new Sim({ w: 48, h: 48, d: 3, seed, colonists });
  const m = sim.map;
  for (let z = 0; z < m.d; z++)
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) m.tiles[m.idx(x, y, z)] = z === 0 ? Tile.Open : Tile.Rock;
  m.version++;
  const cx = m.w >> 1;
  const cy = m.h >> 1;
  for (let a = 0; a < colonists; a++) sim.agents.pos[a] = m.idx(cx + (a % 3) - 1, cy + Math.floor(a / 3), 0);
  registerSystems(sim, { events: false }); // sin director: se mide la huida sola
  sim.stock.food = 100000;
  return { sim, m, st: systemsState(sim)!, people: sim.people as People, cx, cy };
}
const rested = (sim: Sim) => {
  for (let a = 0; a < sim.agents.count; a++) if (sim.agents.activity[a] !== Activity.Dead) sim.agents.fatigue[a] = 0;
};
const run = (sim: Sim, n: number) => {
  for (let i = 0; i < n; i++) {
    sim.step();
    if (i % 100 === 0) rested(sim);
  }
};
const reasons = (people: People, p: number) => people.card(p).reasons.map((r) => r.label);
const xy = (sim: Sim, pos: number) => {
  const W = sim.map.w;
  const r = pos % (W * sim.map.h);
  return [r % W, Math.floor(r / W)] as const;
};

describe("auditoría fase 2: entierros (#8)", () => {
  it("un cadáver genera un trabajo de construcción; lo entierran y deja de dar 'Pasó junto a un muerto sin sepultura'", () => {
    const { sim, st, people } = flat(4);
    const deadPid = sim.agents.nameId[0];
    run(sim, 10);
    kill(sim, st, 0, "una prueba");
    run(sim, 25); // el sistema de entierros crea el trabajo
    const pos = sim.agents.pos[0];
    const id = st.jobs.jobAt[pos];
    expect(id).toBeGreaterThanOrEqual(0);
    expect(st.jobs.kind[id]).toBe(JOB_BURY);
    expect(st.jobs.skill[id]).toBe(SKILL_CONSTRUCCION);
    // Al rato lo entierran: el cuerpo se retira del mapa.
    let t = 0;
    for (; t < TICKS_PER_DAY && sim.agents.tier[0] !== Tier.Free; t++) {
      sim.step();
      if (t % 100 === 0) rested(sim);
    }
    expect(sim.agents.tier[0]).toBe(Tier.Free);
    expect(st.jobs.jobAt[pos]).toBe(-1);
    expect(sim.log.some((l) => l.includes(`enterró a ${sim.names[deadPid]}`))).toBe(true);
    // Los que estaban cerca recibieron "Le dimos sepultura".
    let buried = 0;
    for (let a = 1; a < 4; a++) if (reasons(people, sim.agents.nameId[a]).some((r) => r.startsWith("Le dimos sepultura"))) buried++;
    expect(buried).toBeGreaterThan(0);
    // 3 días después de la muerte nadie tiene "Pasó junto a un muerto sin sepultura" (vio_cadaver).
    run(sim, 3 * TICKS_PER_DAY - t);
    for (let a = 1; a < 4; a++) expect(reasons(people, sim.agents.nameId[a]).some((r) => r.includes("cadáver"))).toBe(false);
  });

  it("con construcción desactivada para todos, nadie entierra", () => {
    const { sim, st } = flat(3);
    for (let a = 1; a < 3; a++) sim.apply({ type: "priority", agent: a, skill: SKILL_CONSTRUCCION, level: 0 });
    kill(sim, st, 0, "una prueba");
    run(sim, 600);
    expect(sim.agents.tier[0]).not.toBe(Tier.Free);
    expect(sim.agents.activity[0]).toBe(Activity.Dead);
  });

  it("los oficios activos son minería, agricultura (recolección, REV2-01), construcción y los de la fase 3 (cocina, artesanía, combate)", () => {
    expect([...ACTIVE_SKILLS].sort()).toEqual([SKILL_MINERIA, SKILL_AGRICULTURA, SKILL_CONSTRUCCION, 3, 4, 5, 7, 8].sort()); // 7: medicina (enfermería E1); 8: pesca (oficio propio desde "La pesca por su cuenta")
  });

  it("entierro determinista: misma semilla, mismo resultado", () => {
    const go = () => {
      const { sim, st } = flat(4, 9);
      kill(sim, st, 1, "una prueba");
      run(sim, 800);
      return [sim.agents.tier[1], Array.from(sim.agents.pos.slice(0, 4)), sim.log.join("|")];
    };
    expect(go()).toEqual(go());
  });
});

describe("auditoría fase 2: huida (#10)", () => {
  it("el enano en huida se aleja del grupo y vuelve al terminar", () => {
    const { sim, people } = flat(5);
    run(sim, 10);
    const a = 0;
    const p = sim.agents.nameId[a];
    const home = sim.agents.pos[a];
    const center = () => {
      let sx = 0;
      let sy = 0;
      for (let b = 1; b < 5; b++) {
        const [x, y] = xy(sim, sim.agents.pos[b]);
        sx += x;
        sy += y;
      }
      return [sx / 4, sy / 4];
    };
    const distToGroup = () => {
      const [cx, cy] = center();
      const [x, y] = xy(sim, sim.agents.pos[a]);
      return Math.max(Math.abs(x - cx), Math.abs(y - cy));
    };
    const d0 = distToGroup();
    people.brk[p] = Break.Huida;
    people.brkUntil[p] = sim.tick + 300;
    expect(people.inBreak(p)).toBe(true);
    run(sim, 150);
    expect(distToGroup()).toBeGreaterThanOrEqual(d0 + FLEE_DISTANCE - 2);
    // Termina la crisis y vuelve a donde estaba. Después, sin trabajo, deambula al azar: por eso se mira lo más cerca
    // que llegó de su lugar tras la crisis, no dónde quedó al final (fase 6c, tramo 2: con la asignación repartida en
    // cada tick, el paseo al azar de la semilla 3 terminaba a 4 casillas; en 30 semillas, antes y después, siempre
    // llega a su casilla).
    const [hx, hy] = xy(sim, home);
    let best = Infinity;
    for (let i = 0; i < 400; i++) {
      run(sim, 1);
      if (people.inBreak(p)) continue;
      const [x, y] = xy(sim, sim.agents.pos[a]);
      best = Math.min(best, Math.max(Math.abs(x - hx), Math.abs(y - hy)));
    }
    expect(people.inBreak(p)).toBe(false);
    expect(best).toBeLessThanOrEqual(1);
  });
});

describe("auditoría fase 2: ánimo creativo (#7)", () => {
  it("no es una crisis: trabaja más rápido, obedece y se puede reclutar", () => {
    const { sim, m, people, cx, cy } = flat(1);
    const p = sim.agents.nameId[0];
    const normal = people.workSpeed(p, SKILL_MINERIA);
    people.brk[p] = Break.Creativo;
    people.brkUntil[p] = sim.tick + TICKS_PER_DAY;
    expect(people.inBreak(p)).toBe(false);
    expect(people.inspired(p)).toBe(true);
    expect(people.breakLabel(p)).toBeNull();
    expect(people.card(p).breakState).toBeNull();
    expect(people.workSpeed(p, SKILL_MINERIA)).toBeGreaterThan(normal);
    // Toma trabajos.
    const i = m.idx(cx + 6, cy, 0);
    m.tiles[i] = Tile.Rock;
    m.version++;
    sim.designate(cx + 6, cy, cx + 6, cy, 0, Mark.Dig);
    run(sim, 300);
    expect(m.tiles[i]).toBe(Tile.Open);
    // Se puede reclutar.
    sim.apply({ type: "draft", agent: 0, on: true });
    expect(isDrafted(sim, 0)).toBe(true);
  });

  it("su carta es buena y no dispara el evento de crisis; las crisis por estrés nunca son creativas", () => {
    const { sim, people } = flat(1);
    const p = sim.agents.nameId[0];
    (people as unknown as { startBreak(p: number, b: Break): void }).startBreak(p, Break.Creativo);
    const card = sim.cards[sim.cards.length - 1];
    expect(card.gravity).toBe("buena");
    expect(sim.events.some((e) => e.type === "crisis")).toBe(false);
    // Un enano muy imaginativo, forzado a crisis muchas veces: nunca sale "Ánimo creativo".
    people.facet[p * NUM_FACETS + F.imaginacion] = 100;
    for (let k = 0; k < 200; k++) {
      people.brk[p] = Break.None;
      expect(people.forceBreak(p)).toBe(true);
      expect(people.breakKind(p)).not.toBe(Break.Creativo);
    }
  });
});

describe("auditoría fase 2: pensamientos que ahora se emiten (#11)", () => {
  it("excavar roca da 'material favorito' a quien le gusta una roca", () => {
    const { sim, m, people, cx, cy } = flat(1);
    const p = sim.agents.nameId[0];
    people.like[p * 4] = MATERIALS.findIndex((x) => x.label === "Granito");
    const i = m.idx(cx + 3, cy, 0);
    m.tiles[i] = Tile.Rock;
    m.version++;
    sim.designate(cx + 3, cy, cx + 3, cy, 0, Mark.Dig);
    run(sim, 300);
    expect(m.tiles[i]).toBe(Tile.Open);
    expect(reasons(people, p)).toContain("Trabajó con granito, su material favorito");
  });

  it("a quien le gusta un mineral, excavar roca le da 'Terminó una excavación'", () => {
    const { sim, m, people, cx, cy } = flat(1);
    const p = sim.agents.nameId[0];
    people.like[p * 4] = MATERIALS.findIndex((x) => x.label === "Cobre");
    const i = m.idx(cx + 3, cy, 0);
    m.tiles[i] = Tile.Rock;
    m.version++;
    sim.designate(cx + 3, cy, cx + 3, cy, 0, Mark.Dig);
    run(sim, 300);
    expect(reasons(people, p)).toContain("Terminó una excavación");
  });

  it("reclutar da 'Lo llamaron a las armas'", () => {
    const { sim, people } = flat(1);
    const p = sim.agents.nameId[0];
    sim.apply({ type: "draft", agent: 0, on: true });
    expect(reasons(people, p)).toContain("Lo llamaron a las armas");
  });
});
