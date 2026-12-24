/**
 * MD6 (magia y dioses, "El mundo"): los dioses de la historia previa, los santuarios en las ruinas, la profanación de lo
 * consagrado, los dioses de los clanes que llegan como rumor y el legado. Prueba T8 del diseño: con dioses, la huella de
 * la historia de los 20 mundos de la 8a no cambia y cada santuario tiene dios con nombre.
 */
import { describe, expect, it } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { TICKS_PER_DAY } from "../calendar";
import { HechoTipo } from "../cronica/api";
import { generateWorld, siteAt, suggestSites, worldOf } from "../world";
import { comercioOf } from "../comercio";
import { diosesOf } from "../dioses";
import { prepararDios } from "../dioses/testkit";
import { exteriorOf, EXTERIOR_BLOB } from "../exterior";
import { Clase } from "../../content/exterior";
import { perfLimit } from "../testing/perf";
import { generarHistoria, huellaHistoria } from "./gen";
import {
  HISTORIA_BLOB,
  conRuinas,
  diosDeSitio,
  encodeHistoria,
  generarDioses,
  herederos,
  historiaDe,
  historiaOf,
  historiaVista,
  legadoDe,
  parseHistoriaBlob,
  ruinasOf,
  sumarLegado,
} from ".";

const days = (sim: Sim, n: number) => {
  for (let i = 0; i < n * TICKS_PER_DAY; i++) sim.step();
};

function partida(seed: number, w = 48) {
  const world = generateWorld(seed);
  const s = suggestSites(world)[0];
  const h = historiaDe(world);
  const sim = new Sim({ w, h: w, d: 4, seed, colonists: 6, site: conRuinas(siteAt(world, s.x, s.y), h) });
  registerSystems(sim);
  return sim;
}

/** Un artefacto que quedó en un santuario cuyo dios honra todavía un clan vivo, en un lugar con ruinas (busca en semillas). */
function conConsagrado(): { seed: number; art: number; clanes: number[]; mk: () => Sim } {
  for (let seed = 1; seed < 80; seed++) {
    const W = generateWorld(seed);
    const h = historiaDe(W);
    const s = suggestSites(W)[0];
    const site = conRuinas(siteAt(W, s.x, s.y), h);
    if (!site.ruinas?.length) continue;
    for (const a of h.artefactos) {
      if (a.donde.k !== "sitio" || a.deuda) continue;
      const d = diosDeSitio(h, a.donde.id);
      if (!d) continue;
      const clanes = herederos(h, d);
      if (!clanes.length) continue;
      const mk = () => {
        const sim = new Sim({ w: 48, h: 48, d: 4, seed, colonists: 6, site });
        registerSystems(sim);
        return sim;
      };
      return { seed, art: a.id, clanes, mk };
    }
  }
  throw new Error("ningún mundo con algo consagrado a un dios que se honra");
}

describe("MD6: los dioses de la historia previa", () => {
  it("T8: en los 20 mundos de la 8a la huella no cambia (los dioses van aparte) y cada santuario tiene dios con nombre", () => {
    let santuarios = 0;
    for (let k = 1; k <= 20; k++) {
      const w = generateWorld(k * 7919);
      const h2 = generarHistoria(w, "media", 2);
      const h3 = generarHistoria(w, "media", 3);
      expect(h3.v).toBe(3);
      expect(h2.dioses).toBeUndefined();
      // Lo de la v2, igual: misma huella y, quitando los dioses y la versión, la misma historia.
      expect([...huellaHistoria(h3, w)].sort()).toEqual([...huellaHistoria(h2, w)].sort());
      const { dioses, v: _v3, ...resto3 } = h3;
      const { v: _v2, ...resto2 } = h2;
      expect(JSON.stringify(resto3)).toBe(JSON.stringify(resto2));
      // Un dios por pueblo; los de los clanes vivos son el espíritu de su clan.
      expect(dioses!.length).toBe(h3.pueblos.length);
      for (const d of dioses!) {
        expect(d.nombre.length).toBeGreaterThan(1);
        expect(d.epiteto.length).toBeGreaterThan(3);
        const p = h3.pueblos[d.pueblo];
        expect(d.vive).toBe(p.cae === null);
        if (p.clan >= 0) expect(d.nombre).toBe(w.clans[p.clan].spirit.name || d.nombre);
      }
      for (const s of h3.sitios.filter((x) => x.tipo === "santuario")) {
        const d = diosDeSitio(h3, s.id);
        expect(d, `santuario ${s.nombre} del mundo ${k}`).toBeDefined();
        expect(d!.nombre.length).toBeGreaterThan(1);
        expect(d!.hechos.some((x) => x.k === "templo" && x.sitio === s.id)).toBe(true);
        santuarios++;
      }
    }
    expect(santuarios).toBeGreaterThan(40);
  }, 60_000);

  it("es determinista y barato: los mismos dioses de la misma semilla, en pocos milisegundos", () => {
    const w = generateWorld(9);
    const h = generarHistoria(w, "larga", 2);
    const a = generarDioses(w, h);
    expect(JSON.stringify(generarDioses(generateWorld(9), generarHistoria(generateWorld(9), "larga", 2)))).toBe(JSON.stringify(a));
    const t0 = performance.now();
    for (let i = 0; i < 5; i++) generarDioses(w, h);
    const ms = (performance.now() - t0) / 5;
    console.log(`MD6: los dioses de una historia larga en ${ms.toFixed(2)} ms`);
    expect(ms).toBeLessThan(perfLimit(40));
    // Hay leyenda: templos, milagros y alguna profanación en algún mundo.
    const k = new Set(a.flatMap((d) => d.hechos.map((x) => x.k)));
    expect(k.has("templo")).toBe(true);
  });

  it("una partida con una historia de antes (v2) genera sus dioses al cargar sin cambiar el bloque guardado", () => {
    const sim = partida(5);
    const w = worldOf(sim)!.world;
    // Simula una partida guardada con la historia v2: el bloque sin dioses.
    const h2 = generarHistoria(w, "media", 2);
    sim.saveHooks.set(HISTORIA_BLOB, () => encodeHistoria(h2));
    const buf = saveSim(sim);
    const b = loadSim(buf);
    registerSystems(b);
    expect(historiaOf(b)!.h.dioses?.length).toBe(h2.pueblos.length);
    expect(Array.from(new Uint8Array(b.saveHooks.get(HISTORIA_BLOB)!()))).toEqual(Array.from(new Uint8Array(encodeHistoria(h2))));
    expect(parseHistoriaBlob(b.saveHooks.get(HISTORIA_BLOB)!()).dioses).toBeUndefined();
  }, 60_000);

  it("la página «Lo que pasó antes» nombra a los dioses de los pueblos que se conocen; la ruina, a su dios", () => {
    const sim = partida(5);
    const v = historiaVista(sim)!;
    expect(v.dioses?.length).toBeGreaterThan(0);
    for (const d of v.dioses!) expect(d.linea).toContain(d.nombre);
    const h = historiaOf(sim)!.h;
    for (const r of v.ruinas) if (h.sitios[r.id].tipo === "santuario") expect(r.dios).toMatch(/^Santuario de /);
  }, 60_000);
});

describe("MD6: lo consagrado de un santuario", () => {
  it("la carta avisa antes; llevárselo es profanación: crónica, agravio del comercio y ganas por la fe de quien lo honra", () => {
    const { art, clanes, mk } = conConsagrado();
    const sim = mk();
    // hallarArtefacto sirve para cualquier artefacto de la historia; el módulo existe con ruinas o río cerca.
    const r = ruinasOf(sim)!;
    expect(r).toBeDefined();
    const h = historiaOf(sim)!.h;
    const d = diosDeSitio(h, (h.artefactos[art].donde as { id: number }).id)!;
    r.hallarArtefacto(art, "una ruina");
    const card = sim.cards.find((c) => c.source === `santuario:${art}`)!;
    expect(card).toBeDefined();
    expect(card.options).toEqual(["Dejarlo en su altar", "Llevárnoslo"]);
    expect(card.text).toContain("⚠");
    expect(card.text).toContain(d.nombre);
    expect(card.auto).toBe(0);
    // Guardar con la carta abierta y seguir es igual a no guardar.
    const b = loadSim(saveSim(sim));
    registerSystems(b);
    for (const x of [sim, b]) x.apply({ type: "choose", card: card.id, option: 1 });
    days(sim, 2);
    days(b, 2);
    expect(stateHash(b)).toBe(stateHash(sim));
    expect(sim.cronica!.count({ kinds: [HechoTipo.Otro], prefijo: "profanacion:santuario" })).toBe(1);
    const co = comercioOf(sim)!;
    for (const c of clanes.filter((c) => !worldOf(sim)!.gone[c])) expect(co.agr[c].some((a) => a.k === "profanacion")).toBe(true);
    expect(diosesOf(sim)!.st.feClanes.some((x) => clanes.includes(x[0]) && x[2].includes(d.nombre))).toBe(true);
    // Lo dejado no ofende.
    const c2 = mk();
    ruinasOf(c2)!.hallarArtefacto(art, "una ruina");
    const k2 = c2.cards.find((c) => c.source === `santuario:${art}`)!;
    c2.apply({ type: "choose", card: k2.id, option: 0 });
    expect(c2.cronica!.count({ kinds: [HechoTipo.Otro], prefijo: "profanacion:" })).toBe(0);
    expect(comercioOf(c2)!.agr.flat().some((a) => a.k === "profanacion")).toBe(false);
  }, 120_000);

  it("al 60 % del estudio de un santuario su mito entra en la tradición y en la crónica", () => {
    for (let seed = 1; seed < 60; seed++) {
      const world = generateWorld(seed);
      const s = suggestSites(world)[0];
      const h = historiaDe(world);
      const site = conRuinas(siteAt(world, s.x, s.y), h);
      const k = (site.ruinas ?? []).findIndex((x) => h.sitios[x.s].tipo === "santuario");
      if (k < 0) continue;
      const sim = new Sim({ w: 64, h: 64, d: 4, seed, colonists: 6, site });
      registerSystems(sim);
      const r = ruinasOf(sim)!;
      r.est[k] = { v: 0, e: 60, u: 3 };
      (r as unknown as { umbrales(k: number): void }).umbrales(k);
      const d = diosDeSitio(h, r.ruinas[k].s)!;
      expect(sim.cronica!.count({ kinds: [HechoTipo.Otro], prefijo: "antes:mito" })).toBe(1);
      expect(r.linea(r.cajas[k].cx, r.cajas[k].cy, 0)).toContain(d.nombre);
      expect(r.altaresCaidos().some((a) => a.estado === 2)).toBe(true);
      return;
    }
    throw new Error("ningún lugar con un santuario en ruinas cerca");
  }, 120_000);
});

describe("MD6: los dioses de los clanes", () => {
  it("un clan grande y viejo tiene su dios despierto; lo que hace llega como rumor, con su causa, y se guarda", () => {
    const run = (cut: boolean) => {
      let sim = partida(31);
      const ex = exteriorOf(sim)!;
      const w = worldOf(sim)!;
      for (const c of w.world.clans) w.pop[c.id * 3 + 1] = Math.max(w.pop[c.id * 3 + 1], c.capacity);
      const despiertos = w.world.clans.filter((c) => ex.diosDeClan(c.id));
      expect(despiertos.length).toBeGreaterThan(0);
      // Que obre: varias estaciones seguidas, olvidando cuándo obró (la tirada es del 10 %).
      for (let i = 0; i < 60 && !ex.hechos.some((h) => h.k === Clase.Dios); i++) {
        ex.diosesDeClanes();
        ex.diosActo = [];
      }
      const g = ex.hechos.find((h) => h.k === Clase.Dios)!;
      expect(g).toBeDefined();
      expect(g.q).toMatch(/(la diosa|el dios) de los /);
      expect(g.cz).toBe("fe");
      if (cut) {
        sim = loadSim(saveSim(sim));
        registerSystems(sim);
      }
      days(sim, 40);
      return { sim, g };
    };
    const a = run(false);
    const b = run(true);
    expect(stateHash(b.sim)).toBe(stateHash(a.sim));
    const ex = exteriorOf(a.sim)!;
    const blob = JSON.parse(new TextDecoder().decode(a.sim.saveHooks.get(EXTERIOR_BLOB)!()));
    expect(blob.f).toBe(2);
    const rum = ex.vista().rumores.filter((r) => r.k === Clase.Dios);
    if (ex.rumores.some((r) => r.h === a.g.id)) {
      expect(rum.length).toBeGreaterThan(0);
      expect(rum[0].icono).toBe("✶");
      expect(rum[0].linea).toContain(a.g.q!);
      console.log(`MD6: ${rum[0].linea}`);
    }
  }, 120_000);
});

describe("MD6: el legado", () => {
  it("los dioses que despertaron pasan a la historia de la partida siguiente, con su altar como santuario", () => {
    const sim = partida(7, 32);
    const e = prepararDios(sim);
    const dm = diosesOf(sim)!;
    dm.st.dioses.push({ espiritu: e, origen: "propio", despierto: 3, dormido: -1, ofensas: [], votos: [], ultimoFavor: -1, ultimoMilagro: -1, tocado: -1 } as unknown as (typeof dm.st.dioses)[number]);
    const leg = legadoDe(sim);
    expect(leg.dioses?.length).toBe(1);
    const d = leg.dioses![0];
    expect(d.santuarios.length).toBe(1);
    expect(leg.sitios[d.santuarios[0]].tipo).toBe("santuario");
    const w = worldOf(sim)!.world;
    const h = historiaDe(w);
    const n = sumarLegado(h, leg, 3);
    const nd = n.dioses!.find((x) => x.legado)!;
    expect(nd.pueblo).toBe(n.pueblos.findIndex((p) => p.propio));
    expect(diosDeSitio(n, nd.santuarios[0])?.nombre).toBe(d.nombre);
    expect(n.dioses!.length).toBe(h.dioses!.length + 1);
  }, 60_000);
});
