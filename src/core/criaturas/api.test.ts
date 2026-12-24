/**
 * Fase 8e, tramo C0: el contrato de las criaturas. Las 14 especies están como datos al final de SPECIES (C1 las encendió
 * en las partidas con mundo; sin mundo no cambian: sin flujos, política de caza del largo de antes), la tabla CRIATURA cumple la regla 1
 * (cada criatura es una pregunta), la escalera no baja en ninguna dificultad, y las fixtures tienen la forma del
 * contrato. Que la huella de partidas enteras (estrategia, mundo y los seis lugares reales) da los mismos valores que
 * antes de agregar las especies se comprobó contra main al escribir C0 (decisión "Fase 8e, tramo C0").
 */
import { describe, it, expect } from "vitest";
import {
  ESCALONES, ESCALON_MIN_DIAS, ESCALERA_PCT_MIN, diasMinimos, escalonesDe, MAGIA_CRIATURAS_NULA, magiaCriaturasNula,
  ordenCriaturaValida, CRIATURAS_BLOB, CRIANZA_BLOB, GRANDES_BLOB, FLUJO_CRIATURAS, FLUJO_CRIANZA, FLUJO_GRANDES,
  FLUJO_HISTORIA_BESTIAS, PREFIJO_BESTIA, PREFIJO_CRIATURA, RASTRO_STRIDE, NIDO_STRIDE, VELO_STRIDE, APETITOS, ALEJAS_GRANDE,
} from "./api";
import { SPECIES, NUM_SPECIES, NUM_SPECIES_BASE, faunaPlan, SP_BRAMADOR, SP_ALBADON } from "../systems/fauna";
import { CRIATURA, MATERIALES_CRIATURA } from "../../content/criaturas";
import { DIFICULTADES } from "../../content/dificultad";
import { DEFAULT_SITE } from "../world/site";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { stoneAgeOf } from "../systems";
import { realSite, REAL_CELLS } from "../testing/lugares";
import { strategyCase, checkSaveResume } from "../testing/guardado";
import { DEMO_CRIATURAS, DEMO_GRANDES_DEF, DEMO_TARJETAS } from "../../client/criaturas-fixtures";

const IDS_8E = [
  "bramador", "riscon", "escarchon", "zahorillo", "bocalodo", "manoso", "cornamusgo",
  "brasilla", "velatriz", "tamborilero", "rumiapiedra", "oyelejos", "ascuana", "albadon",
];

describe("criaturas, contrato C0", () => {
  it("las 14 especies van al final de SPECIES, en el orden del diseño (índices 8 a 21)", () => {
    expect(NUM_SPECIES_BASE).toBe(8);
    expect(NUM_SPECIES).toBe(22);
    expect(SPECIES.slice(8).map((s) => s.id)).toEqual(IDS_8E);
    expect(SP_BRAMADOR).toBe(8);
    expect(SP_ALBADON).toBe(21);
    for (const s of SPECIES) {
      expect(s.hp).toBeGreaterThan(0);
      expect(s.hp).toBeLessThan(256); // Fauna.hp es Uint8
      expect(s.herd[0]).toBeLessThanOrEqual(s.herd[1]);
    }
  });

  it("C1 las encendió en faunaPlan: cada bioma tiene alguna, y las de antes no cambian", () => {
    for (let biome = 0; biome < 7; biome++)
      for (const cavernDepths of [[], [2, 5, 8]]) {
        const plan = faunaPlan({ ...DEFAULT_SITE, biome, cavernDepths }, 30, 10);
        expect(plan.caps.length).toBe(NUM_SPECIES);
        expect(plan.caps.slice(NUM_SPECIES_BASE).some((c) => c > 0)).toBe(true);
      }
    for (const name of Object.keys(REAL_CELLS)) {
      const plan = faunaPlan(realSite(name), 30, 10);
      expect(plan.caps.slice(NUM_SPECIES_BASE).some((c) => c > 0)).toBe(true);
    }
  });

  it("nada de C0 corre en una partida: sin flujos ni bloques de criaturas, y la política de caza no cambia de largo", () => {
    const sim = new Sim({ w: 32, h: 32, d: 3, seed: 5, colonists: 4 });
    registerSystems(sim);
    for (let t = 0; t < 300; t++) sim.step();
    for (const n of [FLUJO_CRIATURAS, FLUJO_CRIANZA, FLUJO_GRANDES, FLUJO_HISTORIA_BESTIAS]) expect(sim.rngs.has(n)).toBe(false);
    for (const b of [CRIATURAS_BLOB, CRIANZA_BLOB, GRANDES_BLOB]) expect(sim.saveHooks.has(b)).toBe(false);
    expect(stoneAgeOf(sim)!.policy.length).toBe(NUM_SPECIES_BASE);
    // Una orden para una especie nueva no hace nada (no hay animales ni política para ella).
    sim.apply({ type: "hunt_species", species: SP_BRAMADOR, level: 2 });
    expect(stoneAgeOf(sim)!.policy.length).toBe(NUM_SPECIES_BASE);
    // La orden de criaturas existe en el contrato pero no tiene manejador: aplicarla no cambia el estado.
    expect(() => sim.apply({ type: "criatura", act: "lindero", x0: 1, y0: 1, x1: 4, y1: 1, z: 0 })).not.toThrow();
  });

  it("guardar a mitad y seguir sigue igual a no guardar", () => {
    const r = checkSaveResume(strategyCase(3, 2400, [700, 1500], 20));
    expect(r.diverged).toBeNull();
  }, 120_000);

  it("nombres reservados", () => {
    expect([CRIATURAS_BLOB, CRIANZA_BLOB, GRANDES_BLOB]).toEqual(["criaturas", "crianza", "grandes"]);
    expect([PREFIJO_CRIATURA, PREFIJO_BESTIA]).toEqual(["criatura:", "bestia:"]);
    expect(FLUJO_HISTORIA_BESTIAS).toBe("historia:bestias");
  });

  it("CRIATURA: cada criatura es una pregunta (atrae, aleja, deja o vínculo) y avisa si hiere", () => {
    expect(CRIATURA.length).toBe(NUM_SPECIES);
    for (let sp = NUM_SPECIES_BASE; sp < NUM_SPECIES; sp++) {
      const c = CRIATURA[sp];
      expect(c, SPECIES[sp].id).not.toBeNull();
      expect(c!.sp).toBe(sp);
      expect(c!.atrae.length).toBeGreaterThan(0);
      expect(c!.aleja.length).toBeGreaterThan(0);
      expect(c!.vinculos.length).toBeGreaterThan(0);
      if (c!.hiere) expect(Math.max(...c!.senales.map((s) => s.dias))).toBeGreaterThanOrEqual(1);
      expect(c!.capa === "superficie").toBe(!SPECIES[sp].cave);
      for (const d of c!.deja) if (!["carne", "cuero", "hueso", "lana", "grasa", "cuero_grueso", "piel_lajas"].includes(d.mat)) expect(MATERIALES_CRIATURA.some((m) => m.id === d.mat), d.mat).toBe(true);
    }
    expect(CRIATURA[2]?.vinculos).toContain("criar"); // el garrón de cachorro
    expect(new Set(MATERIALES_CRIATURA.map((m) => m.id)).size).toBe(MATERIALES_CRIATURA.length);
  });

  it("la escalera no baja en ninguna dificultad y siempre tiene sus cinco escalones", () => {
    expect(ESCALON_MIN_DIAS).toMatchObject({ desperto: 10, rastro: 5, ronda: 2 });
    for (const d of DIFICULTADES) {
      expect(d.escaleraPct).toBeGreaterThanOrEqual(ESCALERA_PCT_MIN);
      for (const e of ESCALONES) expect(diasMinimos(e, d)).toBeGreaterThanOrEqual(ESCALON_MIN_DIAS[e]);
      // Un juego desquiciado (2026-12-24): calmo los cinco, clásico tres, Desquiciado dos; "sabe" y "llegada" siempre.
      expect(escalonesDe(d)).toEqual(d.id === "calmo" ? ESCALONES : d.id === "clasico" ? ["sabe", "rastro", "llegada"] : ["sabe", "llegada"]);
    }
    expect(diasMinimos("desperto", { escaleraPct: 10 })).toBe(10); // el piso manda
    expect(escalonesDe({ escalera: ["rastro"] })).toEqual(["sabe", "rastro", "llegada"]); // sabe y llegada no se quitan
    expect(DIFICULTADES.find((d) => d.id === "calmo")!.grandeMata).toBe(false);
  });

  it("la magia nula no hace nada y lee la esencia de la tabla", () => {
    expect(MAGIA_CRIATURAS_NULA.donDe(DEMO_GRANDES_DEF[0])).toBeNull();
    const m = magiaCriaturasNula(MATERIALES_CRIATURA);
    expect(m.esencia("gastrolito")).toEqual({ de: "piedra", n: 1 });
    expect(m.esencia("seda_velo")).toBeNull();
  });

  it("valida la orden { type: \"criatura\" }", () => {
    expect(ordenCriaturaValida({ act: "ofrenda", id: 0, opcion: "ganado" })).toBe(true);
    expect(ordenCriaturaValida({ act: "volar" })).toBe(false);
    expect(ordenCriaturaValida({ act: "caceria", id: 0, quienes: [1, 2.5] })).toBe(false);
    expect(ordenCriaturaValida({ act: "lindero", x0: "1" })).toBe(false);
  });

  it("las fixtures tienen la forma del contrato", () => {
    expect(DEMO_CRIATURAS.rastros.length % RASTRO_STRIDE).toBe(0);
    expect(DEMO_CRIATURAS.nidos.length % NIDO_STRIDE).toBe(0);
    expect(DEMO_CRIATURAS.velos.length % VELO_STRIDE).toBe(0);
    for (const g of DEMO_GRANDES_DEF) {
      expect(g.apetito.every((a) => (APETITOS as readonly string[]).includes(a))).toBe(true);
      expect((ALEJAS_GRANDE as readonly string[]).includes(g.aleja)).toBe(true);
    }
    for (const t of DEMO_TARJETAS) expect(CRIATURA[t.sp]).not.toBeNull();
  });
});
