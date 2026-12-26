/**
 * Ciudades vecinas, parte 1: "Vecinos que cambian" (decisión "Ciudades vecinas, parte 1" en docs/decisiones.md). Cada
 * clan tiene su era, su tierra se cansa, se quiebra, puede caer y otra familia puebla sus ruinas; los vecinos pueden
 * adelantarnos hasta una era en clásico y dos en Desquiciado (ninguna en calmo); lo que pasa corre como rumor; guardar
 * y seguir es igual a no guardar; una partida sin el bloque recibe las eras sin que nadie se quiebre al cargar.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { TICKS_PER_DAY, TICKS_PER_SEASON } from "../calendar";
import { worldCase, checkSaveResume } from "../testing/guardado";
import { saveSim, loadSim } from "../save";
import { stateHash } from "../hash";
import { worldOf, newWorldChoice, siteAt } from "../world";
import { exteriorOf } from "../exterior";
import { historiaDe, conRuinas } from "../historia";
import { erasOf } from "../eras";
import { revisarVoz } from "../testing/voz";
import { REAL_SITE } from "../testing/estrategia";
import { perfLimit } from "../testing/perf";
import { Clase } from "../../content/exterior";
import {
  Hito,
  RUMOR_CIUDAD,
  CAIDA_CERCA,
  VECINOS_TXT,
  eraCiudad,
} from "../../content/vecinos";
import type { DificultadId } from "../../content/dificultad";
import {
  vecinosOf,
  eraDeClan,
  fichaDe,
  MULT,
  CLANES_MAX,
  VECINOS_BLOB,
  CANSA_MAX,
} from ".";

function partida(
  seed: number,
  dificultad: DificultadId = "clasico",
  extra: { vecinos?: false; world?: false } = {},
) {
  const c = worldCase(seed, 0, []);
  const sim = new Sim(c.sim);
  registerSystems(sim, { dificultad, ...extra });
  return sim;
}

/** Corre solo el mundo de fuera, estación por estación (como el prototipo del anexo), con la era de la colonia dada. */
function estaciones(sim: Sim, n: number, eraCol = 0) {
  const w = worldOf(sim)!;
  const ex = exteriorOf(sim)!;
  const v = vecinosOf(sim)!;
  const er = erasOf(sim)!;
  const t0 = Math.ceil((sim.tick + 1) / TICKS_PER_SEASON);
  for (let q = 0; q < n; q++) {
    sim.tick = (t0 + q) * TICKS_PER_SEASON;
    er.st.era = eraCol;
    w.runSeason();
    ex.estacion();
    v.estacion();
    sim.cards = [];
  }
}

describe("Ciudades vecinas, parte 1: la ficha de cada ciudad", () => {
  it("sin mundo no hay ciudades vecinas (ni bloque ni flujo); con { vecinos: false } tampoco", () => {
    const sim = new Sim({ w: 32, h: 32, d: 3, seed: 3, colonists: 5 });
    registerSystems(sim);
    expect(vecinosOf(sim)).toBeUndefined();
    expect(sim.saveHooks.has(VECINOS_BLOB)).toBe(false);
    expect(sim.rngs.has("vecinos")).toBe(false);
    const sin = partida(3, "clasico", { vecinos: false });
    expect(vecinosOf(sin)).toBeUndefined();
    expect(worldOf(sin)!.capacidad(0)).toBe(
      worldOf(sin)!.world.clans[0].capacity,
    );
  });

  it("cada clan tiene su era según lo que su pueblo sabía, y su tierra sostiene según la era y el cansancio", () => {
    const sim = partida(5);
    const v = vecinosOf(sim)!;
    const w = worldOf(sim)!;
    expect(v.fichas.length).toBe(w.world.clans.length);
    for (const cl of w.world.clans) {
      const f = v.fichas[cl.id];
      expect(f.e).toBe(Math.min(1, v.eraInicial(cl.id)));
      expect(eraDeClan(sim, cl.id)).toBe(f.e);
      expect(fichaDe(sim, cl.id)).toBe(f);
      expect(w.capacidad(cl.id)).toBe(
        Math.max(
          20,
          Math.trunc((cl.capacity * MULT[f.e] * (100 - f.c)) / 10000),
        ),
      );
    }
    const f = v.fichas[0];
    f.e = 2;
    f.c = 0;
    const alta = w.capacidad(0);
    f.c = 40;
    expect(w.capacidad(0)).toBeLessThan(alta);
  });

  it("la tierra llena se cansa y la vacía descansa, con su tope", () => {
    const sim = partida(6);
    const v = vecinosOf(sim)!;
    const w = worldOf(sim)!;
    const f = v.fichas[0];
    f.c = 10;
    w.pop[1] = w.capacidad(0) * 2; // muy llena
    estaciones(sim, 1);
    expect(f.c).toBe(14);
    for (let k = 0; k < 30; k++) {
      w.pop[1] = Math.max(w.pop[1], w.capacidad(0));
      estaciones(sim, 1);
    }
    expect(f.c).toBeLessThanOrEqual(CANSA_MAX);
  });
});

describe("Ciudades vecinas, parte 1: crisis, eras, caídas y ruinas", () => {
  it("con la tierra cansada y un golpe de guerra, se quiebra: se va mucha gente, queda el hito y corre el rumor", () => {
    const sim = partida(7, "caotico");
    const v = vecinosOf(sim)!;
    const w = worldOf(sim)!;
    const ex = exteriorOf(sim)!;
    let quiebra = false;
    for (let k = 0; k < 40 && !quiebra; k++) {
      v.fichas[2].c = 50;
      v.fichas[2].q = undefined;
      v.golpear(2);
      const antes = w.total(2);
      estaciones(sim, 1);
      if (v.fichas[2].q !== undefined) {
        quiebra = true;
        expect(w.total(2)).toBeLessThan(antes * 0.7);
      }
    }
    expect(quiebra).toBe(true);
    expect(v.fichas[2].h.some((x) => x[1] === Hito.Quiebra)).toBe(true);
    expect(
      ex.hechos.some(
        (h) =>
          h.k === Clase.Ciudad &&
          h.a === 2 &&
          h.q === RUMOR_CIUDAD.quiebra(w.world.clans[2].name),
      ),
    ).toBe(true);
  });

  it("calmo no nos adelanta; clásico, una era; Desquiciado, dos", () => {
    for (const [modo, tope] of [
      ["calmo", 0],
      ["clasico", 1],
      ["caotico", 2],
    ] as const) {
      const sim = partida(8, modo);
      const v = vecinosOf(sim)!;
      const w = worldOf(sim)!;
      for (let k = 0; k < 20; k++) {
        for (const f of v.fichas) f.a = 100;
        for (const cl of w.world.clans)
          w.pop[cl.id * 3 + 1] = Math.max(w.pop[cl.id * 3 + 1], 60);
        estaciones(sim, 1, 0);
      }
      const max = Math.max(...v.fichas.map((f, c) => (w.gone[c] ? 0 : f.e)));
      expect(max, modo).toBe(tope);
      if (tope >= 1)
        expect(
          v.fichas.some((f) => f.h.some((x) => x[1] === Hito.SubeEra)),
          modo,
        ).toBe(true);
    }
  });

  it("con poca gente cae: los últimos se van con el más cercano, queda la ruina y, cerca, una carta que no pausa", () => {
    const sim = partida(9, "caotico");
    const v = vecinosOf(sim)!;
    const w = worldOf(sim)!;
    const cerca = w.world.clans
      .filter((c) => w.distance(c) <= 12)
      .sort((a, b) => w.distance(a) - w.distance(b))[0];
    expect(cerca).toBeDefined();
    let cayo = false;
    for (let k = 0; k < 30 && !cayo; k++) {
      w.pop[cerca.id * 3] = 3;
      w.pop[cerca.id * 3 + 1] = 20;
      w.pop[cerca.id * 3 + 2] = 2;
      const total = w.world.clans.reduce((n, c) => n + w.total(c.id), 0);
      estaciones(sim, 1);
      cayo = w.gone[cerca.id] === 1;
      if (cayo) {
        expect(w.total(cerca.id)).toBe(0);
        // nadie se pierde: se fueron con otro clan (salvo lo que pasó esa estación en el mundo de siempre)
        expect(
          w.world.clans.reduce((n, c) => n + w.total(c.id), 0),
        ).toBeGreaterThan(total * 0.8);
      }
    }
    expect(cayo).toBe(true);
    const f = v.fichas[cerca.id];
    expect(f.cae).toBeDefined();
    expect(f.h.some((x) => x[1] === Hito.Cae)).toBe(true);
    expect(v.vista(cerca.id)!.estado).toBe("ruina");
    const ex = exteriorOf(sim)!;
    expect(
      ex.rumores.some(
        (r) => ex.hechos.find((h) => h.id === r.h)?.k === Clase.Ciudad,
      ),
    ).toBe(true);
  });

  it("una ciudad llena manda una familia: a una ruina de clan cercana (la vuelve a poblar) o a tierra libre", () => {
    const sim = partida(10, "clasico");
    const v = vecinosOf(sim)!;
    const w = worldOf(sim)!;
    const n0 = w.world.clans.length;
    // Una ruina junto al clan 0.
    const ru = w.world.clans.find(
      (c) =>
        c.id !== 0 &&
        Math.max(
          Math.abs(c.x - w.world.clans[0].x),
          Math.abs(c.y - w.world.clans[0].y),
        ) <= 6 &&
        w.distance(c) >= 3,
    );
    if (ru) v.caer(ru.id);
    v.fichas[0].e = 2;
    const id = v.hija(0);
    expect(id).toBe(n0);
    expect(w.world.clans.length).toBe(n0 + 1);
    expect(v.fichas[id].e).toBe(1);
    expect(v.fichas[id].de).toBe(0);
    expect(w.total(id)).toBeGreaterThan(0);
    expect(w.world.clans[id].name).not.toBe(w.world.clans[0].name);
    if (ru) {
      expect(w.world.clans[id].x).toBe(ru.x);
      expect(v.fichas[ru.id].ru).toBe(id);
      expect(v.fichas[id].h.some((x) => x[1] === Hito.Refundada)).toBe(true);
    }
    // El comercio y las caravanas crecieron con ella.
    estaciones(sim, 2);
    expect(v.vista(id)).not.toBeNull();
  });

  it("treinta años de fuera, sin la colonia: se mueven las eras, hay crisis y el mundo no pasa de 14 clanes vivos", () => {
    const tot = { pasos: 0, quiebras: 0, caen: 0, nacen: 0 };
    for (const seed of [1, 2, 3]) {
      const ch = newWorldChoice(seed);
      const sg = ch.suggestions[seed % ch.suggestions.length];
      const sim = new Sim({
        ...REAL_SITE,
        seed,
        site: conRuinas(siteAt(ch.world, sg.x, sg.y), historiaDe(ch.world)),
      });
      registerSystems(sim, { dificultad: "caotico" });
      const COL = [0, 2, 10, 20];
      const v = vecinosOf(sim)!;
      for (let y = 0; y < 30; y++) {
        estaciones(sim, 4, COL.filter((a) => a <= y).length - 1);
        expect(v.vivos()).toBeLessThanOrEqual(CLANES_MAX);
      }
      const c = (k: Hito) =>
        v.fichas.reduce((n, f) => n + f.h.filter((x) => x[1] === k).length, 0);
      tot.pasos += c(Hito.SubeEra);
      tot.quiebras += c(Hito.Quiebra);
      tot.caen += c(Hito.Cae);
      tot.nacen += c(Hito.Nace) + c(Hito.Refundada);
    }
    expect(tot.pasos).toBeGreaterThan(20);
    expect(tot.quiebras).toBeGreaterThan(0);
    expect(tot.nacen).toBeGreaterThan(0);
  }, 120_000);
});

describe("Ciudades vecinas, parte 1: guardado, partidas viejas, guerra y textos", () => {
  it("guardar a mitad de la estación de los vecinos da lo mismo que no guardar", () => {
    const c = worldCase(11, 2 * TICKS_PER_DAY, [300, TICKS_PER_DAY + 5], 60);
    const r = checkSaveResume({
      ...c,
      register: { dificultad: "caotico" },
      setup: (sim) => {
        const v = vecinosOf(sim)!;
        const w = worldOf(sim)!;
        v.fichas[1].c = 60;
        v.golpear(1);
        w.pop[1 * 3 + 1] = w.capacidad(1) * 2;
        w.pop[2 * 3 + 1] = 20;
        w.pop[2 * 3] = 0;
        w.pop[2 * 3 + 2] = 0;
        v.fichas[0].e = 2;
        w.pop[1] = w.capacidad(0);
      },
    });
    expect(r.diverged).toBeNull();
    expect(vecinosOf(r.reference)!.fichas[1].c).toBeGreaterThanOrEqual(60);
  }, 240_000);

  it("una partida guardada sin el bloque recibe las eras, sin tierra cansada ni muralla, y nadie se quiebra el primer año", () => {
    const sim = partida(12, "caotico");
    for (let t = 0; t < 700; t++) sim.step();
    const buf = saveSim(sim);
    const b = loadSim(buf);
    delete b.restoreBlobs![VECINOS_BLOB];
    registerSystems(b);
    const v = vecinosOf(b)!;
    expect(v.fichas.length).toBe(worldOf(b)!.world.clans.length);
    for (const f of v.fichas) {
      expect(f.c).toBe(0);
      expect(f.m).toBeUndefined();
    }
    estaciones(b, 4);
    expect(
      v.fichas.some((f) =>
        f.h.some((x) => x[1] === Hito.Quiebra || x[1] === Hito.Cae),
      ),
    ).toBe(false);
  });

  it("la misma partida, cargada con el bloque, sigue igual (stateHash)", () => {
    const sim = partida(13);
    for (let t = 0; t < 700; t++) sim.step();
    const b = loadSim(saveSim(sim));
    registerSystems(b);
    expect(stateHash(b)).toBe(stateHash(sim));
  });

  it("los textos: el rumor en pretérito y sin cifras, la carta en sus topes, la ficha", () => {
    for (const t of [
      RUMOR_CIUDAD.era("Kardum", eraCiudad(2)),
      RUMOR_CIUDAD.quiebra("Kardum"),
      RUMOR_CIUDAD.cae("Kardum", "Belgar"),
      RUMOR_CIUDAD.caeSola("Kardum"),
      RUMOR_CIUDAD.refundada("Kardum", "Belgar"),
      RUMOR_CIUDAD.nace("Ormun", "Belgar"),
    ]) {
      expect(
        revisarVoz(
          `Llegó el rumor de que ${t}; lo trajeron de boca en boca: pastores y cazadores.`,
          "cronica",
        ),
      ).toEqual([]);
      expect(/\d/.test(t)).toBe(false);
    }
    expect(CAIDA_CERCA.titulo("Kardumbelgar").length).toBeLessThanOrEqual(32);
    expect(CAIDA_CERCA.texto("Kardum", "Belgar").length).toBeLessThanOrEqual(
      230,
    );
    expect(revisarVoz(CAIDA_CERCA.texto("Kardum", "Belgar"), "carta")).toEqual(
      [],
    );
    expect(VECINOS_TXT.linea(eraCiudad(2), 248, "creciendo")).toBe(
      "Era del Bronce · unas 250 personas · creciendo",
    );
  });

  it("la ficha del clan lleva su ciudad (en la vista del mundo) y nunca dice lo que todavía no pudo llegar", () => {
    const sim = partida(14);
    const v = vecinosOf(sim)!;
    const w = worldOf(sim)!;
    const ex = exteriorOf(sim)!;
    expect(ex).toBeDefined();
    const vis = v.vista(0)!;
    expect(vis.linea.startsWith(eraCiudad(v.fichas[0].e))).toBe(true);
    v.fichas[0].h.push([sim.tick, Hito.Muralla, -1]);
    expect(v.vista(0)!.hitos.length).toBe(0); // la noticia todavía no llegó
    sim.tick += (w.distance(w.world.clans[0]) * 2 + 2) * TICKS_PER_DAY;
    expect(v.vista(0)!.hitos[0]).toContain("muralla");
  });

  it("cuesta menos de un milisegundo por estación (catorce clanes)", () => {
    const sim = partida(15, "caotico");
    const v = vecinosOf(sim)!;
    const w = worldOf(sim)!;
    while (
      v.vivos() < 14 &&
      v.hija(w.world.clans.find((c) => !w.gone[c.id])!.id) >= 0
    );
    estaciones(sim, 8); // calentar
    let peor = Infinity;
    for (let k = 0; k < 3; k++) {
      const t0 = performance.now();
      for (let q = 0; q < 20; q++) v.estacion();
      peor = Math.min(peor, (performance.now() - t0) / 20);
    }
    expect(peor).toBeLessThan(perfLimit(1));
  });
});
