/**
 * Fase 6c-3, tajada 3: los puntos 3 y 4 de "Lo que queda de 10f para la 6c-3" (docs/diseno.md). Decisión "Fase 6c-3,
 * tajada 3" en docs/decisiones.md.
 *  - Las cavernas hondas según la celda del mundo (`site.cavernDepths`): 0 estratos, roca maciza; 1, la media; 2, la
 *    media y la honda; 3, las dos más abiertas. Sin celda (o con el generador 4), las dos, como siempre.
 *  - Las heridas de lo hondo: quien queda donde cae el techo o sube la brasa se lleva su herida; en desquiciado, quien
 *    está en la casilla misma muere.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { Tile } from "../map";
import { registerSystems } from "../systems";
import { Activity } from "../agents";
import { eventsOf } from "../events";
import { DEFAULT_SITE, Geology, type SiteParams } from "../world/site";
import { genHondo, casillaHonda, generarMapaHondo } from "../worldgen-hondo";
import { oirEdades, type EventoEdad } from "../edades/api";
import { hondoOf } from "./index";
import { DERRUMBE_R, VANO } from "../../content/hondo";

const SITE: SiteParams = { ...DEFAULT_SITE, seed: 77, geology: Geology.Ignea, elevation: 50 };
const W = 64, D = 56;

/** Casillas abiertas del nivel z que da el generador hondo. */
function abiertas(site: SiteParams, z: number, gen?: number): number {
  const g = genHondo(W, W, D, 5, site, gen);
  let n = 0;
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) if (casillaHonda(g, x, y, z)[0] === Tile.Open) n++;
  return n;
}

describe("6c-3, tajada 3 · las cavernas hondas según la celda del mundo", () => {
  const conCelda = (n: number): SiteParams => ({ ...SITE, worldX: 10, worldY: 12, cavernDepths: [4, 6, 8].slice(0, n) });
  const MEDIA = 16, HONDA = 27;

  it("sin celda (partida sin mundo, mapas de prueba) salen las dos, como siempre", () => {
    expect(abiertas(SITE, MEDIA)).toBeGreaterThan(200);
    expect(abiertas(SITE, HONDA)).toBeGreaterThan(400);
  });

  it("0 estratos: roca maciza; 1: la media; 2: la media y la honda; 3: las dos más abiertas", () => {
    expect(abiertas(conCelda(0), MEDIA)).toBe(0);
    expect(abiertas(conCelda(0), HONDA)).toBe(0);
    expect(abiertas(conCelda(1), MEDIA)).toBe(abiertas(SITE, MEDIA));
    expect(abiertas(conCelda(1), HONDA)).toBe(0);
    expect(abiertas(conCelda(2), MEDIA)).toBe(abiertas(SITE, MEDIA));
    expect(abiertas(conCelda(2), HONDA)).toBe(abiertas(SITE, HONDA));
    expect(abiertas(conCelda(3), MEDIA)).toBeGreaterThan(abiertas(SITE, MEDIA));
    expect(abiertas(conCelda(3), HONDA)).toBeGreaterThan(abiertas(SITE, HONDA));
  });

  it("con el generador 4 (lo guardado antes) la celda no cuenta: el mapa base de una partida vieja no cambia", () => {
    expect(abiertas(conCelda(0), HONDA, 4)).toBe(abiertas(SITE, HONDA));
    const a = generarMapaHondo(32, 32, 30, 9, conCelda(0), 4);
    const b = generarMapaHondo(32, 32, 30, 9, SITE, 4);
    expect(a.tiles).toEqual(b.tiles);
  });
});

/** Partida con el mapa de prueba hondo y un vano abierto de VANO × VANO en el nivel z, centrado en (cx, cy). */
function partida(dificultad: "calmo" | "clasico" | "caotico"): { sim: Sim; oidos: EventoEdad[] } {
  const sim = new Sim({ w: W, h: W, d: D, seed: 3, colonists: 4, site: SITE });
  const m = generarMapaHondo(W, W, D, 3, SITE);
  sim.map.tiles.set(m.tiles);
  sim.map.mats.set(m.mats);
  registerSystems(sim, { dificultad, world: false });
  const oidos: EventoEdad[] = [];
  oirEdades(sim, (e) => oidos.push(e));
  return { sim, oidos };
}

function derrumbeCon(dificultad: "calmo" | "clasico" | "caotico", dx: number): { sim: Sim; a: number; oidos: EventoEdad[] } {
  const { sim, oidos } = partida(dificultad);
  const m = sim.map;
  const h = hondoOf(sim)!;
  const z = 21, cx = 30, cy = 30, r = VANO >> 1;
  for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) m.setTile(m.idx(x, y, z), Tile.Open);
  const c = m.idx(cx, cy, z);
  h.crujidos.push({ c, vence: sim.tick, card: -1 });
  const a = 0;
  sim.agents.pos[a] = m.idx(cx + dx, cy, z);
  h.hora();
  return { sim, a, oidos };
}

describe("6c-3, tajada 3 · las heridas de lo hondo", () => {
  it("el techo que cae hiere a quien quedó debajo (grave en clásico, leve en calmo) y no llena su casilla", () => {
    for (const [dif, grave] of [["clasico", true], ["calmo", false]] as const) {
      const { sim, a } = derrumbeCon(dif, DERRUMBE_R);
      const p = sim.agents.nameId[a];
      const inj = eventsOf(sim)!.state.injuries.get(p);
      expect(inj, dif).toBeTruthy();
      expect(inj!.g === 1).toBe(grave && !eventsOf(sim)!.ctx.safetyNet);
      expect(sim.map.walkable(sim.agents.pos[a])).toBe(true);
      expect(sim.log.some((l) => l.includes("Las piedras alcanzaron a"))).toBe(true);
    }
  });

  it("quien no estaba en lo que cae no se lleva nada", () => {
    const { sim, a } = derrumbeCon("clasico", DERRUMBE_R + 3);
    expect(eventsOf(sim)!.state.injuries.get(sim.agents.nameId[a])).toBeUndefined();
  });

  it("en desquiciado, quien está en el centro del derrumbe muere y el hecho lleva la cadena", () => {
    const { sim, a, oidos } = derrumbeCon("caotico", 0);
    if (eventsOf(sim)!.ctx.safetyNet) return; // la red de seguridad del principio no deja matar
    expect(sim.agents.activity[a]).toBe(Activity.Dead);
    const e = oidos.filter((x) => x.k === "mina:cruje" && x.cadena?.length);
    expect(e).toHaveLength(1);
    expect(e[0].cadena!.map((x) => x.causa).join(" ")).toContain("Nadie apuntaló");
  });
});
