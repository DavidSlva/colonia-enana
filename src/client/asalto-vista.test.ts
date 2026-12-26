/**
 * Peleas, parte 4 ("Asaltos y trampas"): lo que el worker manda a la vista del asalto. Mirar cada tick no cambia la
 * partida; con la boca cerrada se ve el aguante de la puerta en el lance; la zanja que salta en el primer lance sale
 * con su casilla y su lance; y la hueste que se va sale en la huida.
 */
import { describe, expect, it } from "vitest";
import { Sim } from "../core/sim";
import { Tile } from "../core/map";
import { registerSystems } from "../core/systems";
import { stateHash } from "../core/hash";
import { TICKS_PER_DAY } from "../core/calendar";
import { defensaOf, FaseHostil, ObraDefEstado } from "../core/defensa";
import { asaltoTres, TRAMPA_DURA, type AsaltoTres } from "./asalto-vista";

const DAY = TICKS_PER_DAY;
const OPTS = { events: { director: false, goals: false }, eras: false } as Parameters<typeof registerSystems>[1];

/** El valle de defensa.test.ts: superficie abierta, una boca en (20, 20) con una sala debajo. */
function valle(seed: number, colonos = 12): Sim {
  const sim = new Sim({ w: 40, h: 40, d: 3, seed, colonists: colonos });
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

/** Llega una hueste de `n`, con la zanja hecha delante de la boca; responde la postura (0 cerrar, 1 salir). */
function asedio(seed: number, n: number, postura: "cerrar" | "salir"): { sim: Sim; id: number } {
  const sim = valle(seed);
  const d = defensaOf(sim)!;
  d.obras.push({ id: 900, k: "zanja", pos: sim.map.idx(20, 22, 0), e: ObraDefEstado.Hecha, t: 0, card: -1, causa: "" });
  const id = d.llega({ k: "clan", clan: 2 }, 1, n, { nombre: "los Rok", razon: "Por el grano del año 1", piedra: 20, mineral: 0, borde: 0 });
  const h = d.hostiles.find((x) => x.id === id)!;
  for (let k = 0; k < 2 * DAY && h.card < 0; k++) sim.step();
  sim.apply({ type: "choose", card: h.card, option: d.opciones(h).indexOf(postura) });
  return { sim, id };
}

function jugarMirando(seed: number, n: number, postura: "cerrar" | "salir", dias: number) {
  const a = asedio(seed, n, postura), b = asedio(seed, n, postura);
  const vistas: { t: number; v: AsaltoTres }[] = [];
  const h = defensaOf(a.sim)!.hostiles.find((x) => x.id === a.id)!;
  let fin = -1;
  for (let k = 0; k < dias * DAY; k++) {
    a.sim.step();
    b.sim.step();
    const v = asaltoTres(a.sim);
    if (v) vistas.push({ t: a.sim.tick, v: JSON.parse(JSON.stringify(v)) as AsaltoTres });
    if (fin < 0 && (h.fase === FaseHostil.Retiran || h.fase === FaseHostil.Fuera)) fin = k;
    if (fin >= 0 && k > fin + DAY / 4) break;
  }
  expect(stateHash(a.sim), "mirar cada tick no cambia la partida").toBe(stateHash(b.sim));
  return { vistas, h };
}

describe("peleas, parte 4: lo que la vista necesita del asalto", () => {
  it("sin hueste no hay nada que mandar", () => {
    const sim = valle(3);
    for (let k = 0; k < 50; k++) sim.step();
    expect(asaltoTres(sim)).toBeUndefined();
  });

  it("Cerrar la boca: la puerta golpeada pierde aguante lance a lance y la vista lo sabe", { timeout: 240_000 }, () => {
    const { vistas, h } = jugarMirando(22, 12, "cerrar", 10);
    expect(h.choques).toBeGreaterThanOrEqual(1);
    const conPuerta = vistas.filter((x) => x.v.puerta);
    expect(conPuerta.length, "hubo un lance contra la boca cerrada").toBeGreaterThan(0);
    for (const { t, v } of conPuerta) {
      const p = v.puerta!;
      expect(p.antes).toBeGreaterThanOrEqual(p.ahora);
      expect(p.ahora).toBeGreaterThanOrEqual(0);
      expect(p.antes).toBeLessThanOrEqual(100);
      expect(p.inicio).toBeLessThanOrEqual(t);
      expect(Math.hypot(p.afuera[0], p.afuera[1])).toBeCloseTo(1, 5);
      expect([p.x, p.y]).toEqual([20, 20]);
    }
    expect(conPuerta.some((x) => x.v.puerta!.antes > x.v.puerta!.ahora), "algún lance le quitó aguante").toBe(true);
  });

  it("Salir al paso: la zanja salta en el primer lance con su casilla; al ceder, la huida corre", { timeout: 240_000 }, () => {
    const { vistas } = jugarMirando(51, 6, "salir", 6);
    const zanjas = vistas.flatMap((x) => x.v.trampas.filter((t) => t.k === "zanja").map((t) => ({ t: x.t, tr: t })));
    expect(zanjas.length, "la zanja saltó y se vio").toBeGreaterThan(0);
    const z = zanjas[0].tr;
    expect([z.x, z.y, z.z]).toEqual([20, 22, 0]);
    expect(z.recordada).toBe(false);
    for (const { t, tr } of zanjas) expect(t - tr.inicio).toBeLessThanOrEqual(TRAMPA_DURA);
    // Una zanja por choque (salta en el primer lance de cada uno; en una foto no se repite).
    for (const x of vistas) expect(new Set(x.v.trampas.map((t) => `${t.k}:${t.inicio}`)).size).toBe(x.v.trampas.length);
    const choques = [...new Map(zanjas.map((x) => [x.tr.inicio, x.tr])).values()];
    // La segunda vez la conocían (el clan la recuerda y la rodea: la vista lo sabe).
    if (choques.length > 1) expect(choques.slice(1).some((t) => t.recordada)).toBe(true);
    const huyen = vistas.flatMap((x) => x.v.huyen);
    expect(huyen.length, "se vio la hueste que se va").toBeGreaterThan(0);
    expect(huyen.every((x) => x.clan === 2 && !x.bestia)).toBe(true);
  });
});
