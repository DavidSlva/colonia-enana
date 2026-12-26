/**
 * Peleas, parte 7 ("Huellas y fama"): dónde hubo choque. Sin choque no hay bloque y el `stateHash` es el de siempre;
 * tras un choque queda la huella en la casilla del frente; con y sin huellas la partida es la misma (nadie las lee para
 * decidir: quitado el bloque, el `stateHash` es igual); guardar y seguir es igual a no guardar; un bloque de otro
 * formato empieza de cero; y se olvidan las viejas.
 */
import { describe, expect, it } from "vitest";
import { Sim } from "../sim";
import { Tile } from "../map";
import { registerSystems } from "../systems";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { TICKS_PER_DAY } from "../calendar";
import { defensaOf, FaseHostil } from ".";
import { huellasOf, HUELLAS_BLOB, HUELLA_DIAS, HUELLAS_MAX, Huellas } from "./huellas";
import type { ChoqueResultado } from "../guerra/api";

const DAY = TICKS_PER_DAY;
type Opts = Parameters<typeof registerSystems>[1];
const OPTS = { events: { director: false, goals: false }, eras: false } as Opts;

/** El valle de defensa.test.ts: superficie abierta, una boca en (20, 20) con una sala debajo. */
function valle(seed: number, extra: Opts = {}): Sim {
  const sim = new Sim({ w: 40, h: 40, d: 3, seed, colonists: 12 });
  const m = sim.map;
  for (let z = 0; z < m.d; z++) for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) m.tiles[m.idx(x, y, z)] = z === 0 ? Tile.Open : Tile.Rock;
  for (let y = 17; y <= 23; y++) for (let x = 16; x <= 24; x++) m.tiles[m.idx(x, y, 1)] = Tile.Open;
  m.tiles[m.idx(20, 20, 0)] = Tile.Stair;
  m.tiles[m.idx(20, 20, 1)] = Tile.Stair;
  m.version++;
  registerSystems(sim, { ...OPTS, ...extra });
  sim.stock.food = 2000;
  sim.stock.stone = 200;
  return sim;
}

/** Llega una hueste y se sale al campo; juega hasta que el choque termina. */
function choque(seed: number, extra: Opts = {}): { sim: Sim; frente: number } {
  const sim = valle(seed, extra);
  const d = defensaOf(sim)!;
  const id = d.llega({ k: "clan", clan: 2 }, 1, 10, { nombre: "los Rok", razon: "Por el grano del año 1", piedra: 20, mineral: 0, borde: 0 });
  const h = d.hostiles.find((x) => x.id === id)!;
  for (let k = 0; k < 2 * DAY && h.card < 0; k++) sim.step();
  sim.apply({ type: "choose", card: h.card, option: d.opciones(h).indexOf("salir") });
  for (let k = 0; k < 6 * DAY && h.choques === 0; k++) sim.step();
  for (let k = 0; k < 2 * DAY && (h.fase === FaseHostil.Chocan || d.choqueVivo); k++) sim.step();
  return { sim, frente: h.frente };
}

describe("peleas, parte 7: las huellas de los choques", () => {
  it("sin choque no hay bloque y el stateHash es el de siempre", () => {
    const a = valle(5), b = valle(5, { huellas: false });
    for (let k = 0; k < DAY / 2; k++) (a.step(), b.step());
    expect(huellasOf(a)).toBeDefined();
    expect(a.saveHooks.has(HUELLAS_BLOB)).toBe(false);
    expect(stateHash(a)).toBe(stateHash(b));
  });

  it("tras el choque queda la huella en el frente, y la partida es la misma con y sin huellas", { timeout: 240_000 }, () => {
    const { sim: a, frente } = choque(22);
    const { sim: b } = choque(22, { huellas: false });
    const hu = huellasOf(a)!;
    expect(hu.lista.length).toBe(1);
    const h = hu.lista[0];
    expect(h.donde).toBe("campo");
    expect(h.pos).toBe(frente);
    expect(h.golpes).toBeGreaterThan(0);
    expect(a.saveHooks.has(HUELLAS_BLOB)).toBe(true);
    // Nada más cambia: sin el bloque de las huellas, el mismo stateHash (mismos golpes, heridas, crónica…).
    for (let k = 0; k < DAY; k++) (a.step(), b.step());
    a.saveHooks.delete(HUELLAS_BLOB);
    expect(stateHash(a)).toBe(stateHash(b));
  });

  it("guardar y seguir es igual a no guardar", { timeout: 240_000 }, () => {
    const { sim: a } = choque(22);
    const b = loadSim(saveSim(a));
    registerSystems(b, OPTS);
    expect(huellasOf(b)!.lista).toEqual(huellasOf(a)!.lista);
    expect(stateHash(b)).toBe(stateHash(a));
    for (let k = 0; k < DAY; k++) (a.step(), b.step());
    expect(stateHash(b)).toBe(stateHash(a));
  });

  it("un bloque de otro formato empieza de cero; las viejas se olvidan y hay tope", () => {
    const sim = valle(7);
    const hu = new Huellas(sim);
    const otro = new TextEncoder().encode(JSON.stringify({ v: 99, h: [[1, 2, 0, 3, 0, 0, 0]] }));
    hu.restore(otro.buffer as ArrayBuffer);
    expect(hu.lista).toEqual([]);
    const res = (n: number): ChoqueResultado => ({ golpes: [], cede: null, lances: n, botin: { bienes: {}, cautivos: [] }, aguante: [50, 50], puerta: 0, causas: [] });
    hu.alChoque(res(2), "boca", 5);
    expect(hu.vivas().length).toBe(1);
    sim.tick += HUELLA_DIAS * DAY;
    expect(hu.vivas().length, "a los días ya no se ve").toBe(0);
    hu.alChoque(res(2), "campo", 6);
    expect(hu.lista.length, "al anotar otra, la vieja se olvida").toBe(1);
    for (let k = 0; k < HUELLAS_MAX + 5; k++) hu.alChoque(res(2), "campo", 7 + k);
    expect(hu.lista.length).toBe(HUELLAS_MAX);
    hu.alChoque(res(2), "campo", -1);
    expect(hu.lista.length, "fuera del mapa no se anota").toBe(HUELLAS_MAX);
  });
});
