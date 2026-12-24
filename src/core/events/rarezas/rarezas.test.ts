/**
 * Sucesos raros (fase 6d, primer tramo): el contenido es coherente, la señal llega antes que el daño, ningún "¿Por
 * qué?" miente, guardar a mitad de una señal es igual a no guardar y las partidas viejas cargan. La variedad entre
 * semillas y el "¿Por qué?" en partidas largas están en rarezas.slow.test.ts.
 */
import { CAVERNA_ABIERTA } from "../../systems/cavernas";
import { describe, it, expect } from "vitest";
import { Sim } from "../../sim";
import { registerSystems } from "../../systems";
import { TICKS_PER_DAY } from "../../calendar";
import { Tile } from "../../map";
import { Mat } from "../../materials";
import { stateHash } from "../../hash";
import { saveSim, loadSim } from "../../save";
import { CONTRAST_SITES } from "../../testing/lugares";
import { checkSaveResume } from "../../testing/guardado";
import { SIGNIFICADOS } from "../../cronica/api";
import { LIMITES } from "../../../content/types";
import { RAREZAS, type EfectoRaro } from "../../../content/rarezas";
import { eventsOf } from "..";
import { rarezasOf, lineaRareza, type RegistroCarta, type Rarezas } from ".";
import { verificador } from "./testkit";
import type { SiteParams } from "../../world/site";
import { FACETS, NUM_FACETS } from "../../people/data";

/** Partida chica con todos los sistemas, después de los primeros días. */
function partida(seed = 3, site?: SiteParams): { sim: Sim; rz: Rarezas } {
  const sim = new Sim({ w: 64, h: 64, d: 4, seed, colonists: 10, site });
  registerSystems(sim);
  for (let t = 0; t < 2 * TICKS_PER_DAY; t++) sim.step();
  return { sim, rz: rarezasOf(sim)! };
}

/** Una casilla cavada de ese material en el nivel z (la galería del suceso). */
function cavada(sim: Sim, mat: number, z = 1): number {
  const m = sim.map;
  const i = m.idx(30, 30, z);
  m.setTile(i, Tile.Open);
  m.mats[i] = mat;
  return i;
}

describe("sucesos raros: contenido", () => {
  it("cada detonante y desenlace es coherente: límites, señales antes del daño, variables y nombres del año", () => {
    const ids = new Set<string>();
    const vars = /\{([a-z]+)(?:\.([a-z]+))?\}/g;
    const libres = new Set(["v", "nivel", "animal", "cantidad", "epiteto", "anio", "estacion", "colonia", "material", "poblacion"]);
    const problems: string[] = [];
    const check = (where: string, s: string, max: number, roles: Set<string>) => {
      // Un nombre ocupa unos 14 caracteres.
      const len = s.replace(/\{[a-z]\.nombre\}/g, "x".repeat(14)).replace(/\{[a-z.]+\}/g, "xxxxxx").length;
      if (len > max) problems.push(`${where}: ${len} > ${max} «${s}»`);
      for (const m of s.matchAll(vars)) {
        if (m[2] !== undefined ? !roles.has(m[1]) || !["nombre", "oficio", "edad"].includes(m[2]) : !libres.has(m[1])) problems.push(`${where}: variable {${m[0]}}`);
      }
    };
    for (const d of RAREZAS) {
      expect(ids.has(d.id), d.id).toBe(false);
      ids.add(d.id);
      const roles = new Set(d.actores.map((a) => a.rol));
      check(`${d.id}.nombre`, d.nombre, LIMITES.titulo, roles);
      for (const c of d.causas) check(`${d.id}.causa`, c.t, LIMITES.causa, roles);
      check(`${d.id}.lugar`, d.lugarTexto, LIMITES.causa, roles);
      for (const a of d.actores) check(`${d.id}.actor`, a.t, LIMITES.causa, roles);
      if (d.senal) {
        expect(d.senal.dias[0], `${d.id}: la señal dura al menos 3 días (más que la respuesta sola)`).toBeGreaterThanOrEqual(3);
        check(`${d.id}.senal`, d.senal.titulo, LIMITES.titulo, roles);
        check(`${d.id}.senal`, d.senal.texto, LIMITES.texto, roles);
        for (const o of d.senal.opciones) {
          check(`${d.id}.opcion`, o.texto, LIMITES.opcion, roles);
          check(`${d.id}.resultado`, o.resultado, LIMITES.resultado, roles);
        }
        // Para cada respuesta hay un desenlace que solo pide esa respuesta (siempre hay final).
        for (const r of ["prudente", "nada"])
          expect(d.desenlaces.some((o) => o.requiere?.length === 1 && "respuesta" in o.requiere[0].si && o.requiere[0].si.respuesta === r), `${d.id}: final para ${r}`).toBe(true);
      }
      if (d.anio) for (const s of d.anio.sig) expect((SIGNIFICADOS as readonly string[]).includes(s), `${d.id}: ${s}`).toBe(true);
      if (d.grado === "rarisimo" || d.grado === "prodigio") expect(d.anio, `${d.id}: el año lleva nombre`).toBeDefined();
      const outs = new Set<string>();
      for (const o of d.desenlaces) {
        expect(outs.has(o.id), `${d.id}:${o.id}`).toBe(false);
        outs.add(o.id);
        const w = `${d.id}:${o.id}`;
        // Cimiento 16: ningún daño sin señal antes.
        if (o.danio) expect(d.senal, `${w} hace daño sin señal`).toBeDefined();
        const harmful = (o.efectos ?? []).some((e: EfectoRaro) => e.tipo === "herida" || e.tipo === "rz_heridaLugar" || e.tipo === "rz_hundir" || e.tipo === "pausa" || (e.tipo === "recurso" && e.cantidad < 0));
        if (harmful) expect(o.danio, `${w} hace daño y no lo dice`).toBe(true);
        if (o.requiere?.some((c) => "respuesta" in c.si)) expect(d.senal, `${w}: pide respuesta sin señal`).toBeDefined();
        check(`${w}.titulo`, o.titulo, LIMITES.titulo, roles);
        check(`${w}.texto`, o.texto, LIMITES.texto, roles);
        check(`${w}.cronica`, o.cronica, 130, roles);
        for (const c of o.requiere ?? []) check(`${w}.requiere`, c.t, LIMITES.causa, roles);
        for (const op of o.opciones ?? []) {
          check(`${w}.opcion`, op.texto, LIMITES.opcion, roles);
          check(`${w}.resultado`, op.resultado, LIMITES.resultado, roles);
        }
        expect(o.mito.length, w).toBeGreaterThan(20);
      }
    }
    expect(problems).toEqual([]);
    // El "¿Por qué?" dice lo medido (testkit.ts: «no dice lo medido»): toda cláusula que mide algo lleva {v}, o, si es
    // de una sola roca, su nombre. Arreglo de 2026-12-24: hueso_grande decía "de capas" sin "sedimentaria" y solo lo
    // vio la huella de 100 semillas (semilla 42, la primera que llegó a ese desenlace).
    const MIDEN = ["c", "minado", "geologia", "lluvia", "temperatura", "cavernaAlcanzada", "combustible", "inicioHelada", "comidaPorColono", "animalManso"];
    const ROCA: Record<string, string> = { sedimentaria: "sedimentaria", ignea: "ígnea", metamorfica: "metamórfica", caliza: "caliza" };
    const mudas: string[] = [];
    for (const d of RAREZAS)
      for (const [w, c] of [...d.causas.map((c) => [d.id, c] as const), ...d.desenlaces.flatMap((o) => (o.requiere ?? []).map((c) => [`${d.id}:${o.id}`, c] as const))]) {
        const k = Object.keys(c.si)[0];
        if (!MIDEN.includes(k) || ("c" in c.si && !("m" in c.si.c)) || c.t.includes("{v}")) continue;
        if ("geologia" in c.si && c.si.geologia.length === 1 && c.t.includes(ROCA[c.si.geologia[0]])) continue;
        mudas.push(`${w}: «${c.t}»`);
      }
    expect(mudas).toEqual([]);
    // Primer lote: Piedra Viva y Asentamiento.
    expect(RAREZAS.length).toBeGreaterThanOrEqual(15);
    expect(RAREZAS.reduce((n, d) => n + d.desenlaces.length, 0)).toBeGreaterThanOrEqual(35);
  });
});

describe("sucesos raros: señal antes del daño", () => {
  function gas(respuesta: number) {
    const { sim, rz } = partida(5);
    const lies: string[] = [];
    const cartas: RegistroCarta[] = [];
    verificador(rz, lies, cartas);
    sim.mined[Mat.Hulla] = 12;
    cavada(sim, Mat.Hulla, 1);
    eventsOf(sim)!.state.maxDepth = 1;
    expect(rz.forzar("gas_veta")).toBe(true);
    const card = sim.cards[sim.cards.length - 1];
    expect(card.rareza?.senal).toBe(true);
    expect(card.porque!.length).toBeGreaterThanOrEqual(3);
    expect(rz.marcas(1)?.length).toBe(3); // la señal se ve en el mapa
    const victim = rz.st.activos[0].a[0];
    sim.apply({ type: "choose", card: card.id, option: respuesta });
    for (let t = 0; t < 5 * TICKS_PER_DAY; t++) sim.step();
    return { sim, rz, lies, cartas, victim };
  }

  it("el aire dulce: si se sigue cavando, se enciende después de días de señal; la carta cita la señal", () => {
    const { sim, rz, lies, cartas, victim } = gas(1);
    expect(lies).toEqual([]);
    const s = cartas.find((c) => c.senal)!;
    const o = cartas.find((c) => !c.senal)!;
    expect(o.des).toBe("llamarada");
    expect(o.danio).toBe(true);
    expect(o.tick - s.tick).toBeGreaterThanOrEqual(3 * TICKS_PER_DAY);
    expect(eventsOf(sim)!.ctx.injured(victim)).toBe(true);
    expect(rz.marcas(1)).toBeNull();
    const final = sim.cards.find((c) => c.source === "rareza:gas_veta" && !c.rareza?.senal)!;
    expect(final.porque!.some((c) => c.startsWith("Hace ") && c.includes("hulla"))).toBe(true);
    expect(final.porque!.some((c) => c.includes("Se siguió cavando"))).toBe(true);
  });

  it("el aire dulce: si se deja de cavar, nadie se quema", () => {
    const { sim, lies, cartas, victim } = gas(0);
    expect(lies).toEqual([]);
    expect(cartas.find((c) => !c.senal)!.des).toBe("ventilada");
    expect(eventsOf(sim)!.ctx.injured(victim)).toBe(false);
  });

  it("toda señal antecede al daño: en los desenlaces con daño de una partida, la señal fue al menos 3 días antes", () => {
    const { sim, rz } = partida(9, CONTRAST_SITES.selva);
    const cartas: RegistroCarta[] = [];
    const lies: string[] = [];
    verificador(rz, lies, cartas);
    // El niño de la caverna (nadie lo busca), el huerto que se hunde (nadie apuntala) y la carne verde (se come).
    eventsOf(sim)!.state.maxDepth = 3;
    // Bajar al nivel no basta: la caverna tiene que estar abierta (cavernas.ts).
    expect(rz.forzar("nino_caverna")).toBe(false);
    eventsOf(sim)!.state.flags.set(`${CAVERNA_ABIERTA}3`, -1);
    expect(rz.forzar("nino_caverna")).toBe(true);
    sim.apply({ type: "choose", card: sim.cards[sim.cards.length - 1].id, option: 1 });
    for (let t = 0; t < 4 * TICKS_PER_DAY; t++) sim.step();
    const m = sim.map;
    const farm = m.idx(20, 20, 1);
    m.setTile(farm, Tile.Farm);
    m.setTile(farm + m.w * m.h, Tile.Open);
    expect(rz.forzar("huerto_hundido")).toBe(true);
    sim.apply({ type: "choose", card: sim.cards[sim.cards.length - 1].id, option: sim.cards[sim.cards.length - 1].options.length - 1 });
    for (let t = 0; t < 5 * TICKS_PER_DAY; t++) sim.step();
    expect(m.tiles[farm]).toBe(Tile.Open); // se hundió
    const harmed = cartas.filter((c) => c.danio);
    expect(harmed.length).toBe(2);
    for (const h of harmed) {
      const s = cartas.find((c) => c.senal && c.det === h.det && c.tick < h.tick);
      expect(s, h.det).toBeDefined();
      expect(h.tick - s!.tick).toBeGreaterThanOrEqual(3 * TICKS_PER_DAY);
      expect(h.lugar).toBe(s!.lugar);
    }
    expect(lies).toEqual([]);
  });
});

describe("sucesos raros: el porqué, la memoria y la tradición", () => {
  it("sin la causa no sale; con ella, el desenlace más específico, una vez por firma, con relato y crónica", () => {
    const { sim, rz } = partida(4, CONTRAST_SITES.selva);
    const lies: string[] = [];
    const cartas: RegistroCarta[] = [];
    verificador(rz, lies, cartas);
    expect(rz.forzar("piedra_iman")).toBe(false); // nadie cavó hierro
    sim.mined[Mat.Hierro] = 5;
    cavada(sim, Mat.Hierro, 2);
    expect(rz.forzar("piedra_iman")).toBe(true);
    const first = cartas[0].des;
    // La misma firma no se repite: la persona del primero tampoco vuelve (10 años).
    expect(rz.forzar("piedra_iman")).toBe(true);
    expect(cartas[1].des).not.toBe(first);
    expect(cartas[1].actores[0]).not.toBe(cartas[0].actores[0]);
    expect(lies).toEqual([]);
    const facts = sim.cronica!.facts({ order: "cronologico" }).filter((f) => f.text.text.length > 0);
    expect(facts.some((f) => f.importance >= 2 && f.text.text.includes("piedra"))).toBe(true);
    const lore = eventsOf(sim)!.ctx.lore!;
    const story = lore.st.stories.find((s) => s.e === "rareza:piedra_iman");
    expect(story?.my).toBeTruthy();
    // El mito propio, cuando el relato se deforma del todo.
    expect(lore.storyText(story!, 0)).toContain(story!.my!);
  });

  it("los prodigios nombran el año en la lengua de la colonia y no se repiten", () => {
    const { sim, rz } = partida(6, CONTRAST_SITES.tundra);
    sim.tick = 3 * 15 * TICKS_PER_DAY + 10; // invierno
    expect(rz.forzar("cielo_verde")).toBe(true);
    const v = rz.st.vistos[rz.st.vistos.length - 1];
    expect(v.y).toMatch(/^el Año de la Luz Fría \(\S+ \S+\)$/);
    expect(rz.posible(RAREZAS.find((d) => d.id === "cielo_verde")!)).toBe(false);
  });

  it("los ganchos despiertan: la galería que tronó espera a quien duerma en ella", () => {
    const { sim, rz } = partida(2);
    rz.st.ganchos.push({ k: "galeria_temida", p: 0, l: sim.map.idx(30, 30, 1), t: sim.tick - 40 * TICKS_PER_DAY });
    const people = eventsOf(sim)!.ctx.people!;
    // Alguien valiente.
    const p = eventsOf(sim)!.ctx.metrics.rosterPerson[0];
    people.facet[p * NUM_FACETS + FACETS.findIndex((f) => f.id === "valentia")] = 95;
    expect(rz.forzar("noche_temida")).toBe(true);
    {
      expect(rz.st.ganchos.some((g) => g.k === "galeria_temida")).toBe(false);
      const c = sim.cards[sim.cards.length - 1];
      expect(c.text).not.toContain("{");
    }
  });
});

describe("sucesos raros: guardar, cargar y costo", () => {
  it("guardar a mitad de una señal y seguir es igual a no guardar", () => {
    const r = checkSaveResume({
      sim: { w: 64, h: 64, d: 4, seed: 7, colonists: 10 },
      setup: (sim) => {
        for (let t = 0; t < 10; t++) sim.step();
        sim.mined[Mat.Hulla] = 12;
        cavada(sim, Mat.Hulla, 1);
        eventsOf(sim)!.state.maxDepth = 1;
        expect(rarezasOf(sim)!.forzar("gas_veta")).toBe(true);
      },
      ticks: 6 * TICKS_PER_DAY,
      saves: [TICKS_PER_DAY, 2 * TICKS_PER_DAY + 7],
      every: 200,
    });
    expect(r.diverged).toBeNull();
  });

  it("una partida sin bloque de rarezas carga y empieza de cero", () => {
    const { sim } = partida(8);
    const buf = saveSim(sim);
    const b = loadSim(buf);
    delete b.restoreBlobs?.rarezas;
    registerSystems(b);
    expect(rarezasOf(b)!.st.vistos).toEqual([]);
    for (let t = 0; t < TICKS_PER_DAY; t++) b.step();
    expect(stateHash(b)).toBeTypeOf("number");
  });

  it("sin sucesos raros en la red de seguridad, y la línea de rareza en palabras", () => {
    expect(lineaRareza(1_000_000)).toContain("casi todos los años");
    expect(lineaRareza(25_000)).toContain("una vez cada 40 años");
    expect(lineaRareza(500)).toContain("muchas vidas");
    const sim = new Sim({ w: 64, h: 64, d: 4, seed: 1, colonists: 10 });
    registerSystems(sim);
    const rz = rarezasOf(sim)!;
    let n = 0;
    rz.onCarta = () => n++;
    for (let t = 0; t < 4 * TICKS_PER_DAY; t++) sim.step();
    expect(n).toBe(0);
  });
});
