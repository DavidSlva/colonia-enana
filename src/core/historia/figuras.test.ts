/**
 * Fase 8d: figuras y legado. Lo que se comprueba (docs/diseno.md, tramo 8d, y la decisión "Fase 8d"):
 *  - cada fundador desciende de una figura del propio pueblo, con su nombre en la lengua, y mirarlo no cambia la partida;
 *  - los clanes recuerdan a los suyos;
 *  - el relato de los antepasados está en la tradición con id 0 y su propio flujo, y no mueve el azar de la tradición;
 *  - el largo elegido llega a la historia, y sin él la partida es la de siempre;
 *  - el resumen del pasado al elegir lugar;
 *  - el legado (preparado, sin vista): la partida se lee como HistoriaPrevia y se suma a la de un mundo;
 *  - guardar y seguir es igual a no guardar; el costo.
 */
import { describe, expect, it } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { stateHash } from "../hash";
import { generateWorld, siteAt, suggestSites } from "../world";
import { People } from "../people/people";
import { loreOf } from "../lore";
import { TICKS_PER_DAY } from "../calendar";
import { checkSaveResume, hashParts } from "../testing/guardado";
import { perfLimit } from "../testing/perf";
import type { SiteParams } from "../world/site";
import {
  encodeHistoria,
  historiaOf,
  historiaVista,
  legadoDe,
  linajeDe,
  parseHistoriaBlob,
  puebloPropio,
  recuerdanDe,
  resumenAntes,
  sumarLegado,
  textoAntepasados,
  generarHistoria,
} from ".";

function lugar(seed: number, extra: Partial<SiteParams> = {}): SiteParams {
  const world = generateWorld(seed);
  const s = suggestSites(world)[0];
  return { ...siteAt(world, s.x, s.y), ...extra };
}

function partida(seed: number, extra: Partial<SiteParams> = {}): Sim {
  const sim = new Sim({ w: 32, h: 32, d: 4, seed, colonists: 6, site: lugar(seed, extra) });
  registerSystems(sim);
  return sim;
}

describe("fase 8d: linajes", () => {
  it("cada fundador desciende de una figura del propio pueblo, con su nombre, y mirarlo no cambia la partida", () => {
    // Semilla 5: el propio pueblo duró siglos y dejó 30 figuras (en la 42 se acabó enseguida y dejó una sola).
    const sim = partida(5);
    const h = historiaOf(sim)!.h;
    const propio = puebloPropio(h)!;
    const nombres = new Set(h.figuras.filter((f) => f.pueblo === propio.id).map((f) => f.nombre));
    const p = sim.people as People;
    const antes = stateHash(sim);
    const lineas: string[] = [];
    for (let q = 0; q < p.count; q++) {
      const l = linajeDe(sim, q);
      expect(l, `fundador ${q}`).toBeTruthy();
      expect(l).toMatch(/^(Hija|Hijo|Nieta|Nieto|Bisnieta|Bisnieto|Tataranieta|Tataranieto|Descendiente) de \S+/);
      expect([...nombres].some((n) => l!.includes(n))).toBe(true);
      expect(l).toBe(linajeDe(sim, q)); // determinista
      lineas.push(l!);
    }
    console.log(lineas.join("\n"));
    // No repiten figura mientras alcanza.
    const figs = lineas.map((l) => l.split(" de ")[1].split(",")[0]);
    expect(new Set(figs).size).toBe(lineas.length);
    expect(stateHash(sim)).toBe(antes);
    // Con una sola figura, todos descienden de ella, con las generaciones que haga falta.
    const pobre = partida(42);
    for (let q = 0; q < 6; q++) expect(linajeDe(pobre, q)).toMatch(/generaciones atrás\)\.$/);
  });

  it("un nacido en la colonia hereda el linaje por su madre", () => {
    const sim = partida(42);
    const p = sim.people as People;
    // Un hijo de mentira: la persona 1 pasa a ser hija de la 0 (solo para leer la ficha; no se sigue jugando).
    const madre = linajeDe(sim, 0)!;
    p.mother[1] = 1;
    p.born[1] = 100;
    const l = linajeDe(sim, 1)!;
    expect(l).toContain(`por su madre, ${sim.names[0]}`);
    const fig = madre.split(" de ")[1].split(",")[0];
    expect(l).toContain(fig);
  });

  it("los clanes recuerdan a los suyos, y la vista lo da solo de los clanes de los que se sabe algo", () => {
    const sim = partida(42);
    const h = historiaOf(sim)!.h;
    const conAlgo = h.pueblos.filter((p) => p.clan >= 0).map((p) => recuerdanDe(h, p.clan));
    expect(conAlgo.filter((l) => l.length > 0).length).toBeGreaterThan(h.pueblos.filter((p) => p.clan >= 0).length / 2);
    expect(conAlgo.flat().some((l) => /que los fundó hace \d+ años/.test(l))).toBe(true);
    const v = historiaVista(sim)!;
    for (const k of Object.keys(v.recuerdan ?? {})) expect(h.pueblos.some((p) => p.clan === Number(k))).toBe(true);
  });
});

describe("fase 8d: el relato de los antepasados", () => {
  it("está en la tradición con id 0, lo saben todos los fundadores y tiene su propio flujo", () => {
    const sim = partida(42);
    const lore = loreOf(sim)!;
    const s = lore.st.stories.find((x) => x.a)!;
    expect(s).toBeDefined();
    expect(s.id).toBe(0);
    expect(s.e).toBe("antepasados");
    expect(s.k.length).toBe(6);
    expect(s.x).toBe(textoAntepasados(historiaOf(sim)!.h)!.texto);
    expect(sim.rngs.has("antepasados")).toBe(true);
    // Los otros relatos siguen numerándose desde 1.
    expect(lore.st.stories.filter((x) => !x.a).every((x) => x.id >= 1)).toBe(true);
    // Deformado del todo, se vuelve su mito.
    expect(lore.storyText(s, 5)).toMatch(/^En los tiempos de antes, los \S+ eran tan altos/);
  });

  it("no mueve la partida: con y sin el relato, todo es igual salvo la tradición, su flujo y la crónica (30 días)", () => {
    const a = partida(7);
    const b = partida(7);
    const lb = loreOf(b)!;
    lb.st.stories = lb.st.stories.filter((x) => !x.a);
    b.rngs.delete("antepasados");
    const fuera = new Set(["bloque.tradicion", "bloque.cronica", "azar.antepasados"]);
    for (let t = 0; t < 30 * TICKS_PER_DAY; t++) {
      a.step();
      b.step();
      if (t % 600) continue;
      const ha = hashParts(a);
      const hb = hashParts(b);
      for (const k of Object.keys({ ...ha, ...hb })) if (!fuera.has(k)) expect(ha[k], `${k} en el tick ${a.tick}`).toBe(hb[k]);
    }
    expect(a.stream("tradicion").getState()).toEqual(b.stream("tradicion").getState());
    expect(loreOf(a)!.st.stories.filter((x) => !x.a).map((x) => x.id)).toEqual(lb.st.stories.map((x) => x.id));
  }, 120_000);
});

describe("fase 8d: largo y resumen", () => {
  it("el largo elegido llega a la historia; sin él, media y el lugar guardado no cambia", () => {
    const corta = partida(5, { historiaLargo: "corta" });
    expect(historiaOf(corta)!.h.largo).toBe("corta");
    expect(historiaOf(corta)!.h.anios).toBeLessThanOrEqual(300);
    expect(corta.site.historiaLargo).toBe("corta");
    const media = partida(5);
    expect(historiaOf(media)!.h.largo).toBe("media");
    expect("historiaLargo" in media.site).toBe(false);
    const larga = partida(5, { historiaLargo: "larga" });
    expect(historiaOf(larga)!.h.anios).toBeGreaterThanOrEqual(800);
  }, 60_000);

  it("el resumen del pasado al elegir lugar dice años, antepasados, ruinas cercanas y rencores", () => {
    const w = generateWorld(42);
    const h = generarHistoria(w);
    const s = suggestSites(w)[0];
    const r = resumenAntes(h, s.x, s.y);
    expect(r.lineas[0]).toMatch(/^\d+ años de historia: \d+ pueblos/);
    expect(r.lineas.some((l) => l.startsWith("Tus antepasados, los "))).toBe(true);
    expect(r.ruinas.length).toBeLessThanOrEqual(3);
    for (const x of r.ruinas) expect(x).toMatch(/cayó hace \d+ años$/);
  });
});

describe("fase 8d: legado entre partidas (preparado, pregunta 6 sin responder)", () => {
  it("la partida se lee como HistoriaPrevia y se suma a la de un mundo, siglos después", () => {
    const sim = partida(42);
    for (let t = 0; t < 20 * TICKS_PER_DAY; t++) sim.step();
    const antes = stateHash(sim);
    const leg = legadoDe(sim);
    expect(stateHash(sim)).toBe(antes); // leer no cambia la partida
    expect(leg.pueblos).toHaveLength(1);
    expect(leg.pueblos[0].propio).toBe(true);
    expect(leg.sitios[0].reclamable).toBe(true);
    expect(leg.figuras.filter((f) => f.papel === "fundador")).toHaveLength(6);
    expect(leg.figuras[0].nombre).toBe(sim.names[0]);
    const h = historiaOf(sim)!.h;
    const n = sumarLegado(h, leg, 3);
    const propio = puebloPropio(n)!;
    expect(propio.id).toBe(h.pueblos.length);
    expect(n.pueblos[propio.padre].nombre).toBe(puebloPropio(h)!.nombre);
    expect(n.pueblos.filter((p) => p.propio)).toHaveLength(1);
    expect(n.sitios.filter((s) => s.reclamable).every((s) => s.pueblo === propio.id)).toBe(true);
    expect(n.anios).toBe(h.anios + leg.anios + 300);
    for (const s of n.sucesos) expect(s.anio).toBeLessThan(0);
    for (let i = 1; i < n.sucesos.length; i++) expect(n.sucesos[i].anio).toBeGreaterThanOrEqual(n.sucesos[i - 1].anio);
    for (const r of n.rencores) {
      expect(r.peso).toBeLessThanOrEqual(100);
      if (r.suceso >= 0) expect(n.sucesos[r.suceso].anio).toBe(r.anio);
    }
    for (const f of n.figuras) if (f.padre >= 0) expect(n.figuras[f.padre]).toBeDefined();
    // Se guarda como cualquier historia.
    expect(parseHistoriaBlob(encodeHistoria(n)).pueblos.length).toBe(n.pueblos.length);
  }, 60_000);
});

describe("fase 8d: guardar y seguir, y costo", () => {
  it("guardar y seguir es igual a no guardar (con el relato de los antepasados y el largo corto)", () => {
    const r = checkSaveResume({ sim: { w: 32, h: 32, d: 4, seed: 9, colonists: 6, site: lugar(9, { historiaLargo: "corta" }) }, ticks: 3 * TICKS_PER_DAY, saves: [TICKS_PER_DAY + 37, 2 * TICKS_PER_DAY + 5], every: 60 });
    expect(r.diverged).toBeNull();
    expect(loreOf(r.reference)!.st.stories.some((x) => x.a)).toBe(true);
  }, 120_000);

  it("costo: el linaje de toda la colonia y el legado tardan poco", () => {
    const sim = partida(42);
    const p = sim.people as People;
    let t0 = performance.now();
    for (let k = 0; k < 20; k++) for (let q = 0; q < p.count; q++) linajeDe(sim, q);
    const lin = (performance.now() - t0) / 20;
    t0 = performance.now();
    legadoDe(sim);
    const leg = performance.now() - t0;
    console.log(`linaje de ${p.count}: ${lin.toFixed(2)} ms; legado: ${leg.toFixed(2)} ms`);
    expect(lin).toBeLessThan(perfLimit(20, 5));
    expect(leg).toBeLessThan(perfLimit(50, 20));
  });
});
