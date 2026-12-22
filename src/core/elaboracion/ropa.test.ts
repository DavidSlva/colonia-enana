/**
 * Ficha G32 (la ropa del oficio): quien cuida la tina lleva el delantal, el abrigo de cuero curtido trae abarcas (y
 * "pies secos" en la helada), el abrigo se cose de tela cuando sobran telas y la ficha dice de qué es cada cosa.
 */
import { describe, expect, it } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { stoneAgeOf } from "../systems/stoneage";
import { obrasOf } from "../systems/obras";
import { climateOf } from "../systems/clima";
import { TICKS_PER_DAY } from "../calendar";
import { elaboracionOf, ROPA_TELAS } from ".";
import { TINA_DIAS, vestido } from "./oficios";
import { Forma, Grado, MAT_CUERO, MAT_PIEL, MAT_TELA, MATERIALES } from "../../content/formas";
import { FLAG_ABARCAS, FLAG_CURTE, FLAG_TELA } from "../protocol";

function chica(seed = 5, colonists = 4): Sim {
  const sim = new Sim({ w: 40, h: 40, d: 4, seed, colonists });
  registerSystems(sim, { events: false });
  sim.step();
  const sab = sim.saber as unknown as { unlocked: (k: string) => boolean } | null;
  if (sab) sab.unlocked = () => true;
  sim.stock.stone = 80;
  const sa = stoneAgeOf(sim)!;
  sa.fuel = 60;
  sa.hide = 10;
  sa.bone = 6;
  sim.apply({ type: "hearth", x: 20, y: 20, z: 0 });
  sim.step();
  return sim;
}

const dias = (sim: Sim, n: number) => {
  for (let t = 0; t < n * TICKS_PER_DAY; t++) sim.step();
};

/** Cose un abrigo por encargo (lo primero que hace quien talla) y devuelve la pieza. */
function coserAbrigo(sim: Sim): number {
  const e = elaboracionOf(sim)!;
  e.vaciar();
  e.encargar(Forma.Abrigo, -1, -1, false);
  e.completeCarve(0, sim.agents.pos[0]);
  for (let k = 0; k < e.n; k++) if (e.forma[k] === Forma.Abrigo) return k;
  return -1;
}

describe("G32 · el delantal de quien cuida la tina", () => {
  it("lo lleva quien metió las pieles mientras curten, la ficha lo dice y se guarda", () => {
    const sim = chica();
    const e = elaboracionOf(sim)!;
    dias(sim, 1);
    expect(e.of.tinaN).toBeGreaterThan(0);
    const pid = e.of.curte;
    expect(pid).toBeGreaterThanOrEqual(0);
    const a = e.agenteDe(pid);
    expect(a).toBeGreaterThanOrEqual(0);
    expect(vestido(e, a, pid) & FLAG_CURTE).toBe(FLAG_CURTE);
    // Nadie más lo lleva.
    for (let b = 0; b < sim.agents.count; b++) if (b !== a) expect(vestido(e, b, sim.agents.nameId[b]) & FLAG_CURTE).toBe(0);
    expect(e.fichaTramo2(a).mano ?? "").toMatch(/Cuida la tina de curtir: (una piel|\d pieles), falta/);
    // Se guarda con los oficios (al final del arreglo) y vuelve igual.
    const v = e.of.toJSON();
    expect(v[14]).toBe(pid);
    const o2 = new (e.of.constructor as new () => typeof e.of)();
    o2.fromJSON(v, []);
    expect(o2.curte).toBe(pid);
    // Una partida vieja (sin el valor) carga sin nadie.
    o2.fromJSON(v.slice(0, 14), []);
    expect(o2.curte).toBe(-1);
    // Al sacar el cuero se lo quita (y nadie lo lleva con la tina vacía).
    stoneAgeOf(sim)!.hide = 0;
    dias(sim, TINA_DIAS + 1);
    expect(e.of.cuero).toBeGreaterThan(0);
    expect(e.of.tinaN).toBe(0);
    expect(vestido(e, a, pid) & FLAG_CURTE).toBe(0);
  }, 60_000);
});

describe("G32 · abarcas y abrigo de tela", () => {
  it("el abrigo de cuero curtido trae abarcas: lo dice la ficha, se dibuja y da pies secos en la helada", () => {
    const sim = chica(6);
    const e = elaboracionOf(sim)!;
    e.of.cuero = 2;
    const k = coserAbrigo(sim);
    expect(k).toBeGreaterThanOrEqual(0);
    expect(e.mat[k]).toBe(MAT_CUERO);
    expect(e.of.cuero).toBe(0);
    const k2 = e.dar(1, Forma.Abrigo, MAT_CUERO, Grado.Comun, 0);
    expect(e.ropa[1]).toBe(k2);
    expect(e.fichaTramo2(1).ropa).toMatch(/^Abriga: abrigo de cuero curtido y abarcas, común/);
    expect(vestido(e, 1, sim.agents.nameId[1]) & (FLAG_ABARCAS | FLAG_TELA)).toBe(FLAG_ABARCAS);
    // En la helada: "abrigado" a todos los abrigados y "pies secos" solo a quien lleva abarcas.
    e.dar(2, Forma.Abrigo, MAT_PIEL, Grado.Comun, 0);
    const pens: [number, string][] = [];
    const pp = sim.people!;
    const add = pp.addThought.bind(pp);
    pp.addThought = (id: number, t: string, o?: number) => {
      pens.push([id, t]);
      add(id, t, o);
    };
    const c = climateOf(sim).cold as boolean[];
    const antes = c.slice();
    try {
      c.fill(true);
      (e as unknown as { diaTramo2(): void }).diaTramo2();
    } finally {
      for (let i = 0; i < antes.length; i++) c[i] = antes[i];
      pp.addThought = add;
    }
    const pid1 = sim.agents.nameId[1], pid2 = sim.agents.nameId[2];
    expect(pens).toContainEqual([pid1, "pies_secos"]);
    expect(pens).toContainEqual([pid2, "abrigado"]);
    expect(pens).not.toContainEqual([pid2, "pies_secos"]);
  }, 60_000);

  it("con telas de sobra y todas las camas con manta, el abrigo es de tela y no gasta pieles", () => {
    const sim = chica(7);
    const e = elaboracionOf(sim)!;
    const camas = obrasOf(sim)!.lugaresDormir();
    e.of.cuero = 0;
    e.of.tela = ROPA_TELAS;
    e.of.mantas = camas;
    const pieles = stoneAgeOf(sim)!.hide;
    const k = coserAbrigo(sim);
    expect(k).toBeGreaterThanOrEqual(0);
    expect(e.mat[k]).toBe(MAT_TELA);
    expect(e.of.tela).toBe(0);
    expect(stoneAgeOf(sim)!.hide).toBe(pieles);
    expect(MATERIALES[MAT_TELA].dura).toBe(MATERIALES[MAT_PIEL].dura);
    e.dar(1, Forma.Abrigo, MAT_TELA, Grado.Comun, 0);
    expect(e.fichaTramo2(1).ropa).toMatch(/^Abriga: abrigo de tela, común/);
    expect(vestido(e, 1, sim.agents.nameId[1]) & (FLAG_ABARCAS | FLAG_TELA)).toBe(FLAG_TELA);
    // Las mantas van primero: si falta una cama por cubrir, la tela no se usa y el abrigo sale de piel.
    if (camas > 0) {
      e.of.tela = ROPA_TELAS;
      e.of.mantas = camas - 1;
      const k2 = coserAbrigo(sim);
      expect(e.mat[k2]).toBe(MAT_PIEL);
      expect(e.of.tela).toBe(ROPA_TELAS);
    }
  }, 60_000);

  it("la ficha del abrigo y el odre de piel dicen piel", () => {
    const sim = chica(8);
    const e = elaboracionOf(sim)!;
    e.dar(0, Forma.Abrigo, MAT_PIEL, Grado.Comun, 0);
    e.dar(0, Forma.Odre, MAT_PIEL, Grado.Comun, 0);
    const f = e.fichaTramo2(0);
    expect(f.ropa).toMatch(/^Abriga: abrigo de piel, común/);
    expect(f.cinto).toMatch(/^Al cinto: odre de piel/);
    expect(vestido(e, 0, sim.agents.nameId[0]) & (FLAG_ABARCAS | FLAG_TELA)).toBe(0);
  }, 60_000);
});
