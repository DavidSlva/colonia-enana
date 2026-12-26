/**
 * Peleas, parte 7 ("Huellas y fama"): lo que el worker manda a la vista de las huellas. Sin choque ni Grande muerta no
 * se manda nada; tras un choque sale la huella en la casilla del frente; mirar cada tick no cambia la partida; la
 * Grande que cayó en el mapa sale tendida y lo que se eligió con los restos cambia cuánto queda.
 */
import { describe, expect, it } from "vitest";
import { Sim } from "../core/sim";
import { Tile } from "../core/map";
import { registerSystems } from "../core/systems";
import { stateHash } from "../core/hash";
import { TICKS_PER_DAY } from "../core/calendar";
import { defensaOf, FaseHostil } from "../core/defensa";
import { generateWorld } from "../core/world/gen";
import { siteAt, suggestSites } from "../core/world/eval";
import { criaturasOf, ALCANCE } from "../core/criaturas/grandes";
import { huellasTres, TENDIDA_DIAS, PIEZAS_DIAS } from "./huellas-vista";

const DAY = TICKS_PER_DAY;
const OPTS = { events: { director: false, goals: false }, eras: false } as Parameters<typeof registerSystems>[1];

function valle(seed: number): Sim {
  const sim = new Sim({ w: 40, h: 40, d: 3, seed, colonists: 12 });
  const m = sim.map;
  for (let z = 0; z < m.d; z++) for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) m.tiles[m.idx(x, y, z)] = z === 0 ? Tile.Open : Tile.Rock;
  for (let y = 17; y <= 23; y++) for (let x = 16; x <= 24; x++) m.tiles[m.idx(x, y, 1)] = Tile.Open;
  m.tiles[m.idx(20, 20, 0)] = Tile.Stair;
  m.tiles[m.idx(20, 20, 1)] = Tile.Stair;
  m.version++;
  registerSystems(sim, OPTS);
  sim.stock.food = 2000;
  sim.stock.stone = 200;
  return sim;
}

describe("peleas, parte 7: lo que la vista necesita de las huellas", () => {
  it("sin choque no hay nada; tras el choque, la huella en el frente; mirar cada tick no cambia la partida", { timeout: 240_000 }, () => {
    const a = valle(22), b = valle(22);
    expect(huellasTres(a)).toBeUndefined();
    const juega = (sim: Sim) => {
      const d = defensaOf(sim)!;
      const id = d.llega({ k: "clan", clan: 2 }, 1, 10, { nombre: "los Rok", razon: "Por el grano del año 1", piedra: 20, mineral: 0, borde: 0 });
      return d.hostiles.find((x) => x.id === id)!;
    };
    const ha = juega(a), hb = juega(b);
    let vista: ReturnType<typeof huellasTres>;
    for (let k = 0; k < 10 * DAY; k++) {
      for (const [sim, h] of [[a, ha], [b, hb]] as const) {
        if (h.card >= 0 && sim.cards.some((c) => c.id === h.card)) sim.apply({ type: "choose", card: h.card, option: defensaOf(sim)!.opciones(h).indexOf("salir") });
        sim.step();
      }
      vista = huellasTres(a);
      if (vista && ha.fase !== FaseHostil.Chocan) break;
    }
    expect(stateHash(a), "mirar cada tick no cambia la partida").toBe(stateHash(b));
    expect(vista!).toBeDefined();
    const h = vista!.huellas[0];
    const m = a.map;
    expect(m.idx(h.x, h.y, h.z)).toBe(ha.frente);
    expect(h.bestia).toBe(false);
    expect(h.golpes).toBeGreaterThan(0);
  });

  it("la Grande que cayó en el mapa sale tendida; hecha piezas, dura poco", { timeout: 120_000 }, () => {
    const w = generateWorld(2026);
    const s = suggestSites(w)[0];
    const sim = new Sim({ w: 64, h: 64, d: 6, seed: 2026, colonists: 8, site: siteAt(w, s.x, s.y) });
    registerSystems(sim, {});
    const g = criaturasOf(sim)!;
    const e = g.e.find((x) => x.vida === "ronda" && Math.max(Math.abs(g.defs[x.id].x - g.w.x), Math.abs(g.defs[x.id].y - g.w.y)) <= ALCANCE)!;
    expect(e).toBeDefined();
    for (let k = 0; k < DAY; k++) sim.step();
    e.heridas = 99;
    sim.apply({ type: "criatura", act: "caceria", id: e.id, quienes: g.cazadores(), opcion: "boca" });
    expect(e.vida).toBe("muerta");
    const l = g.lugarDeMuerte({ k: "grande", id: e.id })!;
    // Si cayó lejos del mapa no queda cuerpo a la vista; aquí la ponemos en el mapa como la de una llegada.
    if (l.casilla < 0) Object.assign(l, { ciudad: 0, casilla: sim.map.idx(30, 30, 0) });
    const h0 = stateHash(sim);
    const v = huellasTres(sim)!;
    expect(stateHash(sim)).toBe(h0);
    const c = v.cuerpos.find((x) => x.g === e.id)!;
    expect(c).toBeDefined();
    expect(c.huesos - c.t).toBe(TENDIDA_DIAS * DAY);
    expect(v.huellas.some((x) => x.bestia)).toBe(true);
    sim.apply({ type: "criatura", act: "restos", id: e.id, opcion: "pieza" });
    const c2 = huellasTres(sim)!.cuerpos.find((x) => x.g === e.id)!;
    expect(c2.chicos).toBe(true);
    expect(c2.fin - c2.huesos).toBe(PIEZAS_DIAS * DAY);
  });
});
