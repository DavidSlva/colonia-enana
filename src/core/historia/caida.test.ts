/**
 * La colonia que cae (ficha "La caída y la ruina que queda" en docs/diseno.md). La cadena del último año dice lo que
 * pasó sin inventar culpas, la caída se guarda como legado con sus piezas con nombre, la partida siguiente en el mismo
 * mundo trae la ruina al mapa del mundo y al local, se halla y suelta la jarra entre la ceniza; sin caídas nada cambia;
 * guardar y seguir da lo mismo; leer no cambia la partida; el costo es acotado.
 */
import { describe, expect, it } from "vitest";
import { Sim } from "../sim";
import { Activity } from "../agents";
import { registerSystems, systemsState } from "../systems";
import { kill } from "../systems/needs";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { generateWorld, siteAt, suggestSites } from "../world";
import { HechoTipo } from "../cronica/api";
import { TICKS_PER_DAY } from "../calendar";
import { elaboracionOf } from "../elaboracion";
import { Forma, Grado, MAT_ARCILLA } from "../../content/formas";
import { perfLimit } from "../testing/perf";
import { ciudadesOf } from "../ciudades";
import { principalLista, fundarAldea } from "../ciudades/testkit";
import {
  ANIOS_DESPUES,
  CAIDAS_BLOB,
  caidaDe,
  caidasOf,
  conRuinas,
  historiaDe,
  historiaVista,
  leerCaida,
  prepararCaidas,
  puebloPropio,
  ruinasOf,
  seguirTrasCaida,
  sumarCaidas,
  type Caida,
} from ".";

const SEED = 5;
function lugar(seed = SEED) {
  const world = generateWorld(seed);
  const s = suggestSites(world)[0];
  return { world, s, site: siteAt(world, s.x, s.y) };
}
function partida(seed = SEED, w = 64): Sim {
  prepararCaidas(0, []);
  const { world, site } = lugar(seed);
  const sim = new Sim({ w, h: w, d: 4, seed: 11, colonists: 6, site: conRuinas(site, historiaDe(world)) });
  registerSystems(sim);
  return sim;
}
const dias = (sim: Sim, n: number) => {
  for (let t = 0; t < n * TICKS_PER_DAY; t++) sim.step();
};

/** Una partida que cae: la jarra de Orla, un fuego que hiere y mata a dos, hambre que mata a los demás. */
function caer(): { sim: Sim; caida: Caida; orla: string } {
  const sim = partida();
  dias(sim, 3);
  const st = systemsState(sim)!;
  const el = elaboracionOf(sim)!;
  const orla = sim.names[sim.agents.nameId[0]].split(" ")[0];
  const k = el.nueva(Forma.Vasija, MAT_ARCILLA, Grado.Maestro, null, sim.agents.nameId[0], 0, -1);
  el.nombrar(k, "maestro", -1, { w: "Duvagul", g: "la jarra del alba" });
  sim.cronica!.record({ t: sim.tick, k: HechoTipo.Otro, i: 3, s: "fuego:leña", x: "La leña acopiada se prendió y el fuego llegó a las camas." });
  dias(sim, 1);
  kill(sim, st, 1, "sus heridas");
  kill(sim, st, 2, "sus heridas");
  dias(sim, 6);
  for (let a = 0; a < sim.agents.count; a++) if (sim.agents.activity[a] !== Activity.Dead && sim.agents.alive > 0) kill(sim, st, a, "hambre");
  return { sim, caida: caidaDe(sim), orla };
}

describe("la colonia que cae", () => {
  it("la cadena del último año dice lo que pasó, en orden, sin culpas inventadas, y leer no cambia la partida", () => {
    const sim = partida();
    dias(sim, 3);
    const h0 = stateHash(sim);
    caidaDe(sim);
    expect(stateHash(sim)).toBe(h0);
    const { caida } = caer();
    expect(caida.vivos).toBe(0);
    const ks = caida.cadena.map((e) => e.k);
    expect(ks).toContain("fuego");
    expect(ks).toContain("hambre");
    // Las dos muertes por heridas van al fuego que las antecede; las de hambre, al hambre.
    expect(caida.cadena.find((e) => e.k === "fuego")!.m).toBe(2);
    expect(caida.cadena.find((e) => e.k === "hambre")!.m).toBe(4);
    // En orden: el fuego antes que el hambre. Nada que no haya pasado (ni hueste ni cisma).
    expect(ks.indexOf("fuego")).toBeLessThan(ks.indexOf("hambre"));
    expect(ks).not.toContain("hueste");
    expect(ks).not.toContain("cisma");
    expect(caida.principal).toBe("hambre");
    expect(caida.causa).toBe("hambre");
    expect(caida.frase).toContain("el hambre");
    expect(caida.frase).toContain("el fuego");
    expect(caida.ultimo?.causa).toBe("hambre");
    expect(caida.tumbas).toBe(6);
    expect(caida.lineas.length).toBe(caida.cadena.length);
  });

  it("la caída guarda la jarra con su autora y viaja como JSON", () => {
    const { caida, orla } = caer();
    const j = caida.piezas.find((p) => p.nombre === "Duvagul")!;
    expect(j).toBeTruthy();
    expect(j.autor.startsWith(orla)).toBe(true);
    const a = caida.legado.artefactos.find((x) => x.nombre === "Duvagul")!;
    expect(a.fm).toBe(Forma.Vasija);
    expect(a.mt).toBe(MAT_ARCILLA);
    expect(caida.legado.sitios[0].caida?.frase).toBe(caida.frase);
    expect(caida.legado.sitios[0].restos).toContain("tumbas");
    const back = leerCaida(JSON.parse(JSON.stringify(caida)));
    expect(back?.id).toBe(caida.id);
    expect(leerCaida({ ...caida, f: 99 })).toBeNull();
    expect(leerCaida({ ...caida, legado: { sitios: [] } })).toBeNull();
  });

  it("sin caídas la historia es la misma; con ella, la colonia caída es el pueblo propio y su ruina se reclama", () => {
    const { caida } = caer();
    const { world } = lugar();
    prepararCaidas(0, []);
    const h = historiaDe(world);
    expect(sumarCaidas(h, [])).toBe(h);
    // Caídas de otro mundo no cuentan.
    expect(sumarCaidas(h, [{ ...caida, mundo: caida.mundo + 1 }])).toBe(h);
    const n = sumarCaidas(h, [caida]);
    const p = puebloPropio(n)!;
    expect(p.nombre).toBe(caida.legado.pueblos[0].nombre);
    expect(p.cae).toBe(-ANIOS_DESPUES);
    const s = n.sitios.find((x) => x.pueblo === p.id && x.tipo === "aldea")!;
    expect(s.reclamable).toBe(true);
    expect(s.caida?.frase).toBe(caida.frase);
    expect(n.anios).toBe(h.anios + caida.anio + ANIOS_DESPUES);
  });

  it("otra partida en el mismo mundo: la ruina está en el mapa del mundo y en el local, se halla y la jarra sale entre los restos", () => {
    const { caida } = caer();
    const { world, site } = lugar();
    expect(prepararCaidas(world.seed, [JSON.parse(JSON.stringify(caida))])).toBe(1);
    const h = historiaDe(world);
    const sim = new Sim({ w: 64, h: 64, d: 4, seed: 12, colonists: 6, site: conRuinas(site, h) });
    registerSystems(sim);
    prepararCaidas(0, []);
    const v = historiaVista(sim)!;
    const r = v.ruinas.find((x) => x.nombre === caida.nombre)!;
    expect(r).toBeTruthy();
    expect(r.propio).toBe(true);
    expect(r.linea).toContain(caida.frase);
    const ru = ruinasOf(sim)!;
    const k = ru.ruinas.findIndex((x) => h.sitios[x.s].caida);
    expect(k).toBe(0); // la más cercana: en la misma celda
    // Se halla y se estudia hasta que salen sus piezas.
    const c = ru.cajas[k];
    let p = -1;
    for (let y = c.y0 - 1; y <= c.y1 + 1 && p < 0; y++) for (let x = c.x0 - 1; x <= c.x1 + 1 && p < 0; x++) if (sim.map.walkable(sim.map.idx(x, y, 0))) p = sim.map.idx(x, y, 0);
    sim.agents.pos[0] = p;
    (ru as unknown as { mirar(): void }).mirar();
    expect(ru.est[k].v).toBeGreaterThanOrEqual(0);
    expect(sim.cards.some((cd) => cd.text.includes(caida.nombre))).toBe(true);
    ru.est[k].e = 40;
    (ru as unknown as { umbrales(k: number): void }).umbrales(k);
    const carta = sim.cards.find((cd) => cd.text.includes("Duvagul"));
    expect(carta?.text).toMatch(/^Entre la ceniza de/); // hubo fuego en su último año
    const el = elaboracionOf(sim)!;
    const pz = el.conNombre().find((q) => el.nombres.get(el.nid[q])?.w === "Duvagul");
    expect(pz).toBeDefined();
    expect(el.forma[pz!]).toBe(Forma.Vasija);
    expect(ru.origen(el.nid[pz!])).toContain(caida.legado.figuras[caida.legado.artefactos.find((a) => a.nombre === "Duvagul")!.autor].nombre);
  });

  it("dejar la colonia: los vivos se van, la partida termina y el bloque viaja; guardar y seguir da lo mismo", () => {
    const sim = partida();
    dias(sim, 2);
    expect(sim.saveHooks.has(CAIDAS_BLOB)).toBe(false); // sin caída, sin bloque
    const m = caidasOf(sim)!;
    const c = m.dejar()!;
    expect(c.como).toBe("se_fueron");
    expect(c.vivos).toBe(6);
    expect(c.ultimo).toBeNull();
    expect(m.puedeDejar().ok).toBe(false);
    const b = loadSim(saveSim(sim));
    registerSystems(b);
    expect(stateHash(b)).toBe(stateHash(sim));
    expect(caidasOf(b)!.terminada()?.id).toBe(c.id);
  });

  it("costo: la caída de una colonia se arma en pocos milisegundos", () => {
    const { sim } = caer();
    const t0 = performance.now();
    for (let i = 0; i < 5; i++) caidaDe(sim);
    const ms = (performance.now() - t0) / 5;
    expect(ms).toBeLessThan(perfLimit(40, 10));
  });

  it("varias ciudades: si cae la mirada, la partida sigue en otra y la caída queda como ruina del mundo", () => {
    const a = principalLista(3);
    fundarAldea(a);
    const m = ciudadesOf(a)!;
    expect(m.ciudades.length).toBe(2);
    const st = systemsState(a)!;
    for (let k = 0; k < a.agents.count; k++) if (a.agents.activity[k] !== Activity.Dead && a.agents.alive > 0) kill(a, st, k, "hambre");
    const nombreA = m.entry(m.actual)!.nombre;
    const r = seguirTrasCaida(a)!;
    expect(r).toBeTruthy();
    const mB = ciudadesOf(r.sim)!;
    expect(mB.ciudades.length).toBe(1);
    expect(r.sim.agents.alive).toBeGreaterThan(0);
    expect(r.caida.nombre).toBe(nombreA);
    expect(caidasOf(r.sim)!.caidas.map((c) => c.id)).toContain(r.caida.id);
    expect(r.sim.cards.some((c) => c.title.includes(nombreA))).toBe(true);
    expect(historiaVista(r.sim)!.ruinas.some((x) => x.nombre === nombreA && x.propio)).toBe(true);
    // Guardar y seguir da lo mismo con el bloque de las caídas.
    const b = loadSim(saveSim(r.sim));
    registerSystems(b);
    expect(stateHash(b)).toBe(stateHash(r.sim));
  }, 60_000);

  it("varias ciudades: una dormida que se queda sin nadie sale del pueblo como ruina, sin terminar la partida", () => {
    const a = principalLista(3);
    fundarAldea(a);
    const m = ciudadesOf(a)!;
    const hija = m.ciudades.find((c) => c.id !== m.actual)!;
    hija.res!.pop = 0;
    for (let t = 0; t < TICKS_PER_DAY; t++) a.step();
    expect(m.ciudades.length).toBe(1);
    const c = caidasOf(a)!.caidas[0];
    expect(c.nombre).toBe(hija.nombre);
    expect(c.ciudad).toBe(hija.id);
    expect(a.agents.alive).toBeGreaterThan(0);
  }, 60_000);
});
