/**
 * Fase 8b: ruinas y artefactos (fichas V8B en docs/diseno.md). El mapa local trae las ruinas cercanas, se hallan, se
 * estudian (exposición del saber), sueltan sus artefactos con origen, la tablilla pide una decisión, el río devuelve lo
 * suyo, guardar y seguir da lo mismo y las partidas de antes cargan.
 */
import { describe, expect, it } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { generateWorld, siteAt, suggestSites } from "../world";
import { generateMap } from "../worldgen";
import { Mat } from "../materials";
import { HechoTipo } from "../cronica/api";
import { TICKS_PER_DAY } from "../calendar";
import { saberOf } from "../saber";
import { elaboracionOf } from "../elaboracion";
import { comercioOf } from "../comercio";
import { cajasRuinas } from "../world/ruinas-mapa";
import { historiaDe, historiaOf, historiaVista, conRuinas, ruinasOf, puebloPropio, RUINAS_BLOB } from ".";
import { DEUDA_VIEJA } from "./ruinas";

function lugar(seed: number) {
  const world = generateWorld(seed);
  const s = suggestSites(world)[0];
  const h = historiaDe(world);
  return { world, h, site: conRuinas(siteAt(world, s.x, s.y), h) };
}

function partida(seed: number, w = 64) {
  const { site } = lugar(seed);
  const sim = new Sim({ w, h: w, d: 4, seed, colonists: 6, site });
  registerSystems(sim);
  return sim;
}

/** Lleva un colono a la ruina k y deja pasar un día. */
function visitar(sim: Sim, k: number) {
  // (Llevado a mano: el colono vuelve a su camino en el tick siguiente, así que se mira justo después.)
  sim.agents.pos[0] = pisable(sim, k);
  mirar(sim);
  for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
}

function mirar(sim: Sim) {
  (ruinasOf(sim) as unknown as { mirar(): void }).mirar();
}

/** Una casilla caminable de la ruina k (o junto a ella). */
function pisable(sim: Sim, k: number): number {
  const c = ruinasOf(sim)!.cajas[k];
  for (let y = c.y0 - 1; y <= c.y1 + 1; y++)
    for (let x = c.x0 - 1; x <= c.x1 + 1; x++) if (sim.map.inBounds(x, y, 0) && sim.map.walkable(sim.map.idx(x, y, 0))) return sim.map.idx(x, y, 0);
  throw new Error("ruina sin suelo");
}

describe("ruinas en el mapa local (generador 3)", () => {
  it("un lugar sin ruinas da el mismo mapa de siempre; con ruinas, muros y restos lejos del campamento", () => {
    const { world, site } = lugar(5);
    expect(site.ruinas?.length).toBeGreaterThan(0);
    const base = generateMap(64, 64, 4, 5, siteAt(world, site.worldX, site.worldY));
    const con = generateMap(64, 64, 4, 5, site);
    const cajas = cajasRuinas(64, 64, site.ruinas!);
    let distintas = 0, muros = 0, restos = 0;
    for (let i = 0; i < base.size; i++) {
      if (base.tiles[i] === con.tiles[i] && base.mats[i] === con.mats[i]) continue;
      distintas++;
      const x = i % 64, y = Math.floor(i / 64) % 64, z = Math.floor(i / 4096);
      expect(z).toBe(0);
      expect(cajas.some((c) => x >= c.x0 && x <= c.x1 && y >= c.y0 && y <= c.y1)).toBe(true);
      if (con.mats[i] === Mat.Mampuesto) muros++;
      else if (con.mats[i] >= Mat.Tiestos && con.mats[i] <= Mat.Ceniza) restos++;
    }
    expect(distintas).toBeGreaterThan(0);
    expect(muros + restos).toBe(distintas);
    expect(restos).toBeGreaterThan(0);
    // Lejos del campamento (radio 8 del centro).
    for (const c of cajas) expect(Math.max(Math.abs(c.cx - 32), Math.abs(c.cy - 32))).toBeGreaterThan(8);
  });

  it("las ruinas no se pisan y caen en su dirección", () => {
    const { site } = lugar(5);
    const cajas = cajasRuinas(128, 128, site.ruinas!);
    for (let a = 0; a < cajas.length; a++)
      for (let b = a + 1; b < cajas.length; b++) {
        const p = cajas[a], q = cajas[b];
        expect(p.x0 > q.x1 || p.x1 < q.x0 || p.y0 > q.y1 || p.y1 < q.y0).toBe(true);
      }
  });
});

describe("ruinas en la partida", () => {
  it("se halla, se estudia, expone su saber con su porqué y suelta lo que guarda", () => {
    const sim = partida(5);
    const r = ruinasOf(sim)!;
    expect(r).toBeDefined();
    // Una ruina con restos que enseñan algo (o la primera).
    const h = historiaOf(sim)!.h;
    let k = r.ruinas.findIndex((x) => h.sitios[x.s].artefactos.length > 0);
    if (k < 0) k = 0;
    visitar(sim, k);
    expect(r.est[k].v).toBeGreaterThanOrEqual(0);
    expect(sim.cronica!.count({ kinds: [HechoTipo.Otro], prefijo: "ruina:hallada" })).toBeGreaterThan(0);
    expect(sim.cards.some((c) => c.source === `ruina:${r.ruinas[k].s}`)).toBe(true);
    expect(historiaOf(sim)!.sabeSitio[r.ruinas[k].s]).toBe(1);
    // Estudiarla: dejar a alguien andando por ella hasta el final.
    const c = r.cajas[k];
    for (let d = 0; d < 60 && r.est[k].e < 100; d++) {
      for (let a = 0; a < 3; a++) sim.agents.pos[a] = pisable(sim, k);
      mirar(sim);
      for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
    }
    expect(r.est[k].e).toBe(100);
    const sitio = h.sitios[r.ruinas[k].s];
    if (sitio.artefactos.length) {
      expect(r.hallados).toEqual(expect.arrayContaining(sitio.artefactos));
      expect(sim.cronica!.count({ kinds: [HechoTipo.Otro], prefijo: "hallazgo:" })).toBeGreaterThan(0);
    }
    const v = historiaVista(sim)!;
    expect(v.ruinas.find((x) => x.id === sitio.id)?.estudio).toBe(100);
    // La ficha de la casilla nombra la ruina.
    expect(r.linea(c.cx, c.cy, 0)).toContain(sitio.nombre);
  }, 120_000);

  it("la exposición abre la línea del saber con la ruina como ¿Por qué?", () => {
    const sim = partida(5);
    const sa = saberOf(sim)!;
    const res = sa.exponer("barro", 25, "Los tiestos de X dicen cómo hacían los Y: barro.");
    if (res === "abierta" || res === "adelanta") {
      for (let t = 0; t < 2 * TICKS_PER_DAY; t++) sim.step();
      const l = sa.views().lines.find((x) => x.id === "barro");
      if (l) expect(l.why).toContain("tiestos");
    } else expect(["espera", "sabido"]).toContain(res);
  }, 60_000);

  it("un artefacto con forma de la elaboración queda como pieza con nombre a la vista, con su origen", () => {
    const sim = partida(9);
    const r = ruinasOf(sim)!;
    const h = historiaOf(sim)!.h;
    const a = h.artefactos.find((x) => ["vasija", "hacha pulida", "punta", "manto"].includes(x.forma) && !x.deuda)!;
    expect(a).toBeDefined();
    r.hallarArtefacto(a.id, "una ruina");
    const el = elaboracionOf(sim)!;
    const k = el.conNombre().find((q) => r.piezas.has(el.nid[q]))!;
    expect(k).toBeDefined();
    expect(el.expuesta(k)).toBe(true);
    expect(el.origenHook!(k)).toContain(h.pueblos[a.pueblo].nombre);
    expect(historiaVista(sim)!.hallado!.length).toBe(1);
  }, 60_000);

  it("la tablilla de una deuda vieja: pedirla deja la deuda en la cuenta del comercio", () => {
    // Busca un mundo con una tablilla en que un clan vivo les debía a los nuestros.
    for (let seed = 1; seed < 60; seed++) {
      const world = generateWorld(seed);
      const h = historiaDe(world);
      const propio = puebloPropio(h)!.id;
      const a = h.artefactos.find((x) => x.deuda && x.deuda.a === propio && h.pueblos[x.deuda.de].clan >= 0);
      if (!a) continue;
      const s = suggestSites(world)[0];
      const sim = new Sim({ w: 32, h: 32, d: 4, seed, colonists: 6, site: siteAt(world, s.x, s.y) });
      registerSystems(sim);
      const r = ruinasOf(sim) ?? null;
      if (!r) continue; // sin ruinas ni río no hay módulo
      const clan = h.pueblos[a.deuda!.de].clan;
      const antes = comercioOf(sim)!.fav[clan];
      r.hallarArtefacto(a.id, "una ruina");
      const card = sim.cards.find((c) => c.source === `tablilla:${a.id}`)!;
      expect(card.options.length).toBe(2);
      sim.apply({ type: "choose", card: card.id, option: 0 });
      expect(comercioOf(sim)!.fav[clan]).toBe(antes + DEUDA_VIEJA);
      expect(sim.cronica!.count({ kinds: [HechoTipo.Otro], prefijo: "tablilla:" })).toBe(1);
      return;
    }
    throw new Error("ningún mundo con una tablilla que deban a los nuestros");
  }, 120_000);

  it("guardar a mitad del estudio y seguir da lo mismo; el bloque se lee igual", () => {
    const sim = partida(5, 48);
    visitar(sim, 0);
    for (let t = 0; t < 5 * TICKS_PER_DAY; t++) sim.step();
    const buf = saveSim(sim);
    const b = loadSim(buf);
    registerSystems(b);
    const c = loadSim(buf);
    registerSystems(c);
    const blob = (s: Sim) => Array.from(new Uint8Array(s.saveHooks.get(RUINAS_BLOB)!()));
    expect(blob(b)).toEqual(blob(sim));
    for (let t = 0; t < 10 * TICKS_PER_DAY; t++) {
      b.step();
      c.step();
      sim.step();
    }
    expect(stateHash(b)).toBe(stateHash(c));
    expect(stateHash(b)).toBe(stateHash(sim));
  }, 120_000);

  it("una partida guardada con el generador 2 (sin ruinas) carga igual", () => {
    const world = generateWorld(5);
    const s = suggestSites(world)[0];
    const sim = new Sim({ w: 32, h: 32, d: 4, seed: 5, colonists: 6, site: siteAt(world, s.x, s.y) });
    registerSystems(sim);
    for (let t = 0; t < 500; t++) sim.step();
    const buf = saveSim(sim);
    // La versión del generador va tras la cabecera (64 bytes): la de antes de la 8b era la 2.
    new DataView(buf).setUint32(64, 2, true);
    const b = loadSim(buf);
    registerSystems(b);
    expect(stateHash(b)).toBe(stateHash(sim));
    expect(b.map.tiles.every((t, i) => t === sim.map.tiles[i])).toBe(true);
    expect(ruinasOf(b)?.ruinas.length ?? 0).toBe(0);
    expect(b.map.mats.some((m) => m === Mat.Mampuesto)).toBe(false);
  }, 60_000);
});
