/**
 * El saber (fase 5): fundadores, enseñanza, pérdida y recuerdo, líneas con sentido, determinismo, guardar y seguir,
 * y rendimiento con 500 N0 + 10 000 N1.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { Tier, Activity } from "../agents";
import { Tile } from "../map";
import { registerSystems } from "../systems";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { installPeople, People } from "../people";
import { TICKS_PER_DAY } from "../calendar";
import { checkSaveResume } from "../testing/guardado";
import { assigningCase, firstUnassigned } from "./testkit";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { saberOf, installSaber, parseWhen, sliceAt, MIN_LINES, MAX_LINES, FIRST_LINE_DAY, SABER_SLICES, SABER_PERIOD, type SaberModule } from "./index";
import { SABER_BLOB } from "./api";
import { SaberEstado, DOMINIOS, ERAS } from "./api";
import { SKILLS, SKILL_LABEL } from "../people/api";
import { F, NUM_FACETS, THOUGHT_INDEX } from "../people/data";
import { vistaGanchos } from "../systems/vista-ganchos";

const days = (sim: Sim, n: number) => {
  for (let t = 0; t < n * TICKS_PER_DAY; t++) sim.step();
};

/** Colono del primer candidato libre de una línea (la lista del núcleo), o undefined. */
const free = (s: SaberModule, line: string) => s.candidates(line).find((c) => !c.busy)?.id;

function newGame(seed = 5, colonists = 7): { sim: Sim; s: SaberModule } {
  const sim = new Sim({ w: 48, h: 48, d: 3, seed, colonists });
  registerSystems(sim);
  return { sim, s: saberOf(sim)! };
}

/** Mata a todos los portadores vivos de `id` (con la muerte de los sistemas). */
function killCarriers(sim: Sim, s: SaberModule, id: string): number {
  const d = DESCUBRIMIENTOS.findIndex((x) => x.id === id);
  const people = sim.people as People;
  let n = 0;
  for (let a = 0; a < sim.agents.count; a++) {
    if (sim.agents.tier[a] === Tier.Free || sim.agents.activity[a] === Activity.Dead) continue;
    const p = sim.agents.nameId[a];
    if (s.knows(p, d)) {
      people.killHook!(a, "accidente");
      n++;
    }
  }
  return n;
}

describe("saber: contenido", () => {
  it("ids únicos, requisitos que existen, dominios y eras válidos, condiciones que se leen", () => {
    const ids = new Set(DESCUBRIMIENTOS.map((d) => d.id));
    expect(ids.size).toBe(DESCUBRIMIENTOS.length);
    for (const d of DESCUBRIMIENTOS) {
      expect(DOMINIOS).toContain(d.domain);
      expect(ERAS).toContain(d.era);
      for (const g of d.requires) for (const r of g) expect(ids.has(r), `${d.id} pide ${r}`).toBe(true);
      expect(() => parseWhen(d.when)).not.toThrow();
      expect(d.text.length).toBeLessThan(120);
      for (const w of d.why ?? []) expect(w).toContain("{n}");
    }
    const asent = DESCUBRIMIENTOS.filter((d) => d.era === "asentamiento");
    expect(asent.length).toBeGreaterThanOrEqual(12);
    // Fase 7b, tramo 2: 21 con "Marcha larga"; la 6g tramo 2 suma cinco (E1–E4, E9) y la 7c los suyos (diseño, "Comercio": C1 a C4). La 6g tramo 3 suma E10 y E17.
    expect(asent.length).toBeLessThanOrEqual(48); // MD4: La olla que cura y Lo que dicen los callados. MD2: La marca tallada (las demás arcanas son de la Piedra viva y del Bronce). Enfermería E2: Hueso derecho, Hilo en la carne, Agua que hirvió y Mirar antes de tocar. 8e C5: Rastreo, Trampa de foso, Cera de sello. 8e C2: Amansar, Velario, Seguir al zahorillo. 7c tramo 2: "Los que van" (C4); quedan C1 a C3. 6g tramo 3: E5 a E8
    expect(new Set(asent.map((d) => d.domain)).size).toBeGreaterThanOrEqual(6);
    expect(asent.filter((d) => d.key).length).toBeGreaterThanOrEqual(6);
    expect(asent.some((d) => d.requires.some((g) => g.length > 1))).toBe(true); // rutas alternativas
  });
});

describe("saber: partida", () => {
  it("los fundadores saben la Piedra Viva y lo habilitado está abierto", () => {
    const { sim, s } = newGame();
    expect(sim.saber).toBe(s);
    // MD2: lo arcano de la Piedra viva (La palabra que pide, Velar) no lo trae nadie: se abre al verlo.
    for (const d of DESCUBRIMIENTOS.filter((x) => x.era === "piedra_viva" && x.domain !== "arcano")) expect(s.has(d.id), d.id).toBe(true);
    for (const d of DESCUBRIMIENTOS.filter((x) => x.era === "piedra_viva" && x.domain === "arcano")) expect(s.has(d.id), d.id).toBe(false);
    for (const k of ["hogueras", "tallar", "caza", "huertos", "cocinar"]) expect(s.unlocked(k)).toBe(true);
    expect(s.unlocked("vasijas")).toBe(false);
    expect(s.keyCount("piedra_viva").known).toBe(s.keyCount("piedra_viva").total);
    expect(s.keyCount("asentamiento").known).toBe(0);
    const v = s.views();
    const fuego = v.known.find((k) => k.id === "fuego")!;
    expect(fuego.carrierCount).toBe(7);
    const talla = v.known.find((k) => k.id === "piedra_tallada")!;
    expect(talla.carrierCount).toBe(2);
    expect(talla.risk).toBe(1);
    expect(talla.riskText).toMatch(/Lo saben/);
    expect(v.lines.length).toBe(0); // los primeros días, sin líneas
  });

  it("enseña solo: lo frágil llega a 3 portadores y se abren de 2 a 4 líneas con sentido", () => {
    const { sim, s } = newGame(11);
    days(sim, FIRST_LINE_DAY + 12);
    const v = s.views();
    const talla = v.known.find((k) => k.id === "piedra_tallada")!;
    expect(talla.carrierCount!).toBeGreaterThanOrEqual(3);
    expect(v.lines.length).toBeGreaterThanOrEqual(MIN_LINES);
    expect(v.lines.length).toBeLessThanOrEqual(MAX_LINES);
    const living = new Set<string>();
    for (let a = 0; a < sim.agents.count; a++) if (sim.agents.activity[a] !== Activity.Dead) living.add(sim.names[sim.agents.nameId[a]]);
    for (const l of v.lines) {
      const def = DESCUBRIMIENTOS.find((d) => d.id === l.id)!;
      expect(s.has(l.id)).toBe(false);
      for (const g of def.requires) expect(g.some((r) => s.has(r)), `${l.id}: ${g}`).toBe(true);
      expect([...living].some((n) => l.why.startsWith(n)), l.why).toBe(true);
      expect(s.candidates(l.id).length).toBeGreaterThan(0);
      expect(l.progress).toBeGreaterThanOrEqual(0);
    }
  });

  it("asignar un enano lleva la línea a término: descubrimiento, carta y efecto", () => {
    const { sim, s } = newGame(3);
    days(sim, FIRST_LINE_DAY);
    let done: string | null = null;
    for (let day = 0; day < 80 && !done; day++) {
      const l = s.views().lines[0];
      if (l && !l.assigned && free(s, l.id)) sim.apply({ type: "inquiry_assign", line: l.id, agent: free(s, l.id)! });
      const before = new Set(DESCUBRIMIENTOS.filter((d) => s.has(d.id)).map((d) => d.id));
      days(sim, 1);
      done = DESCUBRIMIENTOS.find((d) => s.has(d.id) && !before.has(d.id))?.id ?? null;
    }
    expect(done).not.toBeNull();
    expect(sim.cards.some((c) => c.title.startsWith("Descubrimiento"))).toBe(true);
    const def = DESCUBRIMIENTOS.find((d) => d.id === done)!;
    for (const u of def.unlocks) expect(s.unlocked(u)).toBe(true);
  });

  it("se pierde al morir el último portador (aviso antes) y se recupera más barato", () => {
    const { sim, s } = newGame(8);
    days(sim, 1);
    // Queda uno solo: aviso.
    const d = DESCUBRIMIENTOS.findIndex((x) => x.id === "piedra_tallada");
    const carriers: number[] = [];
    for (let a = 0; a < sim.agents.count; a++) if (sim.agents.activity[a] !== Activity.Dead && s.knows(sim.agents.nameId[a], d)) carriers.push(a);
    expect(carriers.length).toBeGreaterThanOrEqual(2);
    // Sin aprendices para la prueba: nadie aprende mientras matamos.
    for (let p = 0; p < s.cap; p++) if (s.learn[p] === d + 1) s.learn[p] = 0;
    for (const a of carriers.slice(1)) (sim.people as People).killHook!(a, "accidente");
    s.run();
    expect(sim.cards.some((c) => c.title.startsWith("Solo ") && c.title.includes("lasca"))).toBe(true);
    expect(s.atRisk()).toContain("piedra_tallada");
    // Muere el último.
    for (let p = 0; p < s.cap; p++) if (s.learn[p] === d + 1) s.learn[p] = 0;
    killCarriers(sim, s, "piedra_tallada");
    s.run();
    expect(s.state[d]).toBe(SaberEstado.Olvidado);
    expect(s.unlocked("tallar")).toBe(false);
    expect(s.counts().lost).toBe(1);
    expect(sim.cards.some((c) => c.title === "Se perdió: Lasca y filo")).toBe(true);
    // Vuelve como línea de recuerdo a mitad de costo.
    days(sim, FIRST_LINE_DAY);
    const line = s.views().lines.find((l) => l.id === "piedra_tallada");
    expect(line?.recovery).toBe(true);
    const k = s.lineD.indexOf(d);
    expect(s.lineCost[k]).toBeLessThanOrEqual(DESCUBRIMIENTOS[d].cost * 100);
    for (let day = 0; day < 60 && !s.has("piedra_tallada"); day++) {
      const l = s.views().lines.find((x) => x.id === "piedra_tallada");
      if (l && !l.assigned && free(s, l.id)) sim.apply({ type: "inquiry_assign", line: l.id, agent: free(s, l.id)! });
      days(sim, 1);
    }
    expect(s.has("piedra_tallada")).toBe(true);
    expect(s.unlocked("tallar")).toBe(true);
    expect(sim.cards.some((c) => c.title === "Se recordó: Lasca y filo")).toBe(true);
  });

  it("sin portador de fuego no se arma una hoguera nueva; un migrante adulto lo trae de vuelta", () => {
    const { sim, s } = newGame(9);
    expect(s.forget("piedra_viva", 7).length).toBe(7);
    expect(s.unlocked("hogueras")).toBe(false);
    const c = sim.freeSpotsNear(24, 24, 0, 30).at(-1)!;
    const m = sim.map;
    sim.stock.stone = 50;
    sim.apply({ type: "hearth", x: m.xOf(c), y: m.yOf(c), z: 0 });
    expect(m.tiles[c]).not.toBe(Tile.Hearth);
    // Llega un adulto (de otro clan): trae lo común.
    const a = sim.spawn(sim.freeSpotsNear(24, 24, 0, 31).at(-1)!);
    expect((sim.people as People).ageOf(sim.agents.nameId[a])).toBeGreaterThanOrEqual(12);
    s.run();
    expect(s.has("fuego")).toBe(true);
    expect(s.unlocked("hogueras")).toBe(true);
    expect(s.has("piedra_tallada")).toBe(false); // un oficio no se trae solo
  });

  it("la orden de enseñar pone a alguien a aprender de un maestro", () => {
    const { sim, s } = newGame(12);
    const d = DESCUBRIMIENTOS.findIndex((x) => x.id === "piedra_tallada");
    let t = -1;
    let l = -1;
    for (let a = 0; a < sim.agents.count; a++) {
      const p = sim.agents.nameId[a];
      if (s.knows(p, d) && t < 0) t = a;
      else if (!s.knows(p, d) && l < 0) l = a;
    }
    sim.apply({ type: "inquiry_teach", saber: "piedra_tallada", teacher: t, learner: l });
    expect(s.learn[sim.agents.nameId[l]]).toBe(d + 1);
    days(sim, 10);
    expect(s.knows(sim.agents.nameId[l], d)).toBe(true);
  });
});

describe("saber: determinismo y guardado", () => {
  it("misma semilla, mismas órdenes = misma huella", () => {
    const run = () => {
      const { sim, s } = newGame(21, 8);
      for (let day = 0; day < 25; day++) {
        const l = s.views().lines[day % 2];
        if (l && !l.assigned && free(s, l.id)) sim.apply({ type: "inquiry_assign", line: l.id, agent: free(s, l.id)! });
        days(sim, 1);
      }
      return { h: stateHash(sim), lines: s.views().lines.map((l) => l.id).join() };
    };
    const a = run();
    const b = run();
    expect(a).toEqual(b);
  }, 60_000);

  it("guardar y cargar conserva el saber (bloque en la huella)", () => {
    const { sim, s } = newGame(4);
    days(sim, FIRST_LINE_DAY + 3);
    const b = loadSim(saveSim(sim));
    registerSystems(b);
    expect(stateHash(b)).toBe(stateHash(sim));
    expect(saberOf(b)!.views()).toEqual(s.views());
  });

  it("guardar a mitad y seguir = no guardar, con órdenes de indagar (versión corta; la larga en saber.slow.test.ts)", () => {
    const r = checkSaveResume(assigningCase(17, 7000, [2500, 4801], 20));
    expect(r.diverged).toBeNull();
    expect(saberOf(r.reference)!.views().lines.some((l) => l.assigned)).toBe(true);
  }, 120_000);
});

describe("saber: rendimiento", () => {
  it("500 N0 + 10 000 N1: la pasada diaria es barata y no crece con lo que se guarda", () => {
    const sim = new Sim({ w: 128, h: 128, d: 3, seed: 7, colonists: 0 });
    const spots = sim.freeSpotsNear(64, 64, 0, 2000);
    for (let k = 0; k < 500; k++) sim.spawn(spots[k % spots.length]);
    for (let k = 0; k < 10_000; k++) sim.spawn(spots[k % spots.length], Tier.Simple);
    installPeople(sim);
    const s = installSaber(sim)!;
    expect(s).not.toBeNull();
    // Primeros días: mucha enseñanza (lo común a 10 500 personas).
    let worst = 0;
    const t0 = performance.now();
    for (let day = 0; day < 20; day++) {
      sim.tick += TICKS_PER_DAY;
      const t = performance.now();
      s.run();
      worst = Math.max(worst, performance.now() - t);
    }
    const avg = (performance.now() - t0) / 20;
    const tv = performance.now();
    const v = s.views();
    const views = performance.now() - tv;
    const th = performance.now();
    s.serialize();
    const ser = performance.now() - th;
    console.log(`[perf saber] 500 N0 + 10k N1: pasada diaria ${avg.toFixed(2)} ms (peor ${worst.toFixed(2)}), vistas ${views.toFixed(2)} ms, guardado ${ser.toFixed(2)} ms; ${v.known.length} sabidos, ${v.lines.length} líneas`);
    expect(avg).toBeLessThan(25);
    expect(views).toBeLessThan(50);
    expect(v.known.find((k) => k.id === "fuego")!.carriers.length).toBeLessThanOrEqual(6);
  }, 60_000);
});

describe("saber: vista y tarea desde el principio", () => {
  it("la vista es correcta en el tick 0 (nada en peligro) y el asignado ocioso dice que indaga", async () => {
    const { currentTaskLabel } = await import("../systems");
    const sim = new Sim({ seed: 3 });
    registerSystems(sim);
    const s = saberOf(sim)!;
    const v = s.views().known;
    expect(v.filter((k) => k.risk === 2)).toEqual([]);
    expect(v.find((k) => k.id === "fuego")!.riskText).toBe("Lo sabe todo el clan.");
    days(sim, FIRST_LINE_DAY);
    const l = s.views().lines[0];
    const a = free(s, l.id)!;
    sim.apply({ type: "inquiry_assign", line: l.id, agent: a });
    expect(s.inquiryOf(sim.agents.nameId[a])).toBe(l.name);
    sim.agents.job[a] = -1;
    sim.agents.activity[a] = Activity.Idle;
    expect(currentTaskLabel(sim, a)).toMatch(/^Indagando: /);
  });
});

// ------------------------------------------------------------------ auditoría de la fase 5

describe("saber: auditoría de la fase 5", () => {
  type Priv = { openLine(d: number, rec: boolean): boolean; closeLine(k: number): void };
  const idx = (id: string) => DESCUBRIMIENTOS.findIndex((x) => x.id === id);

  it("AUD5-05: la lista de quién indaga es del núcleo, con el oficio del descubrimiento y los días de la carta", () => {
    const { sim, s } = newGame(9, 12);
    days(sim, 1);
    const priv = s as unknown as Priv;
    const cases: [string, string][] = [["ahumado", "cocina"], ["corral", "combate"], ["acequia", "construccion"], ["brasa_dormida", "cocina"], ["galeria", "mineria"]];
    for (const [id, skill] of cases) {
      expect(DESCUBRIMIENTOS[idx(id)].skill, id).toBe(skill);
      for (let k = 0; k < MAX_LINES; k++) priv.closeLine(k);
      expect(priv.openLine(idx(id), false), id).toBe(true);
      // La chispa se sortea en las tajadas del día; aquí se fija a mano para ver la línea ya.
      const lk = s.lineD.indexOf(idx(id));
      s.lineSpark[lk] = sim.agents.nameId[sim.agents.n0[0]];
      s.lineWait[lk] = 0;
      const list = s.candidates(id);
      const adults = new Set<number>();
      for (let a = 0; a < sim.agents.count; a++) if (sim.agents.tier[a] === Tier.Detailed && s.canInquire(sim.agents.nameId[a])) adults.add(a);
      // Todos los adultos N0 que pueden indagar, de más rápido a más lento, con la nota del oficio del descubrimiento.
      expect(new Set(list.map((c) => c.id))).toEqual(adults);
      for (let i = 1; i < list.length; i++) expect(list[i].etaDays, id).toBeGreaterThanOrEqual(list[i - 1].etaDays);
      const label = SKILL_LABEL[skill as (typeof SKILLS)[number]];
      for (const c of list) expect(c.note, `${id}: ${c.note}`).toContain(label);
      // Asignado, la carta de la línea da los mismos días que la lista.
      const c = list[0];
      sim.apply({ type: "inquiry_assign", line: id, agent: c.id });
      const line = s.views().lines.find((l) => l.id === id)!;
      expect(line.assigned!.id).toBe(c.id);
      expect(line.etaDays).toBe(c.etaDays);
      // El asignado ya no está en la lista de su línea.
      expect(s.candidates(id).some((x) => x.id === c.id)).toBe(false);
    }
  });

  it("AUD5-14: si muere quien tuvo la idea y nadie indaga, la idea pasa a otro (o la línea se cierra)", () => {
    const run = () => {
      const { sim, s } = newGame(13, 9);
      days(sim, FIRST_LINE_DAY + 1);
      const k = s.lineD.findIndex((d, i) => d >= 0 && s.lineWho[i] < 0);
      expect(k).toBeGreaterThanOrEqual(0);
      const d = s.lineD[k];
      const spark = s.lineSpark[k];
      const a = s.agentOf(spark);
      (sim.people as People).killHook!(a, "accidente");
      const prog = s.lineProg[k];
      days(sim, 2);
      const same = s.lineD[k] === d;
      if (same) {
        expect(s.lineSpark[k]).not.toBe(spark);
        expect(s.canInquire(s.lineSpark[k])).toBe(true);
        expect(s.lineProg[k]).toBeGreaterThan(prog);
      }
      return { same, h: stateHash(sim) };
    };
    const a = run();
    expect(run()).toEqual(a);
  });

  it("AUD5-09: toda clave de `unlocks` la lee algún sistema o el medidor de instituciones", () => {
    // Fuentes del núcleo (sin las pruebas ni el propio saber), como texto.
    const raw = import.meta.glob<string>(["../**/*.ts", "!../**/*.test.ts", "!./**"], { query: "?raw", import: "default", eager: true });
    const src = Object.entries(raw);
    const effect: string[] = [];
    const meterOnly: string[] = [];
    const orphans: string[] = [];
    // Eras jugables (2026-12-25): los tramos de las fases 10 y 11 miran el saber por su id, con las tablas de su
    // contenido (`saber: "id"` o una lista `SABERES_*` que lee su módulo). Un saber que no tiene otra clave lleva la
    // suya: cuenta como leída si una de esas tablas la nombra.
    const tablas = Object.entries(import.meta.glob<string>(["../../content/*.ts", "!../../content/saber.ts", "!../../content/saber-eras.ts", "!../../content/industria.ts", "!../../content/*.test.ts"], { query: "?raw", import: "default", eager: true })).map(([, t]) => t);
    const ids = new Set(DESCUBRIMIENTOS.map((d) => d.id));
    const porTabla = (key: string) => ids.has(key) && tablas.some((t) => t.includes(`saber: "${key}"`) || new RegExp(`export const SABERES_\\w+ = \\[[^\\]]*"${key}"`).test(t));
    for (const key of new Set(DESCUBRIMIENTOS.flatMap((d) => d.unlocks))) {
      const where = src.filter(([, t]) => t.includes(`"${key}"`)).map(([f]) => f);
      const systems = where.filter((f) => !f.endsWith("eras/meters.ts"));
      if (systems.length || porTabla(key)) effect.push(key);
      else if (where.length) meterOnly.push(key);
      else orphans.push(key);
    }
    expect(orphans).toEqual([]);
    // Las que solo cuentan para el medidor (su texto lo dice) y las que además tienen efecto.
    // Fase 6e: "conteo" ya tiene efecto (la tabla de muescas y los números del almacén, systems/vista.ts).
    expect(meterOnly.sort()).toEqual(["calendario"]);
    expect(effect).toEqual(expect.arrayContaining(["ritos", "consejo", "almacen", "hogueras", "huertos", "curar", "conteo"]));
    for (const d of DESCUBRIMIENTOS) if (d.unlocks.some((k) => meterOnly.includes(k))) expect(d.text, d.id).toContain("institución");
  });

  it("AUD5-06: indagar no promete riesgos que no existen", () => {
    expect(DESCUBRIMIENTOS.filter((d) => d.risk).map((d) => d.id)).toEqual([]);
  });

  it("AUD5-06: con el Rito de la última piedra, la muerte de alguien lejano ya no apena a todo el clan", () => {
    const grief = (ritos: boolean) => {
      const { sim, s } = newGame(6, 10);
      days(sim, 1);
      const orig = s.unlocked.bind(s);
      s.unlocked = (k: string) => (k === "ritos" ? ritos : orig(k));
      const pe = sim.people as People;
      const t = THOUGHT_INDEX.get("murio_colono")! + 1;
      const count = () => {
        let n = 0;
        for (let i = 0; i < pe.thT.length; i++) if (pe.thT[i] === t) n++;
        return n;
      };
      const before = count();
      let a = -1;
      for (let i = 0; i < sim.agents.count && a < 0; i++) if (sim.agents.tier[i] === Tier.Detailed) a = i;
      pe.killHook!(a, "accidente");
      days(sim, 1);
      return count() - before;
    };
    expect(grief(false)).toBeGreaterThan(0);
    expect(grief(true)).toBe(0);
  });

  it("AUD5-06: con la Ronda de los mayores (y su círculo de piedras), una discusión deja la mitad de rencor", () => {
    const loss = (consejo: boolean, circulo = true) => {
      const { sim, s } = newGame(6, 6);
      const orig = s.unlocked.bind(s);
      s.unlocked = (k: string) => (k === "consejo" ? consejo : orig(k));
      // Fase 6e, tajada 3: el efecto pide el círculo de piedras en el mapa (systems/vista.ts).
      vistaGanchos(sim)!.circulo = () => (circulo ? 0 : -1);
      const pe = sim.people as People;
      const chat = (pe as unknown as { chat(p: number, q: number, r: { int(n: number): number }): void }).chat.bind(pe);
      const [p, q] = [0, 1];
      pe.facet[p * NUM_FACETS + F.colera] = 50;
      const before = pe.opinion(q, p);
      chat(p, q, { int: () => 0 }); // la peor charla posible sin insulto: una discusión
      return before - pe.opinion(q, p);
    };
    expect(loss(false)).toBe(4);
    expect(loss(true)).toBe(2);
    expect(loss(true, false)).toBe(4); // se sabe, pero el círculo todavía no está

  });
});

// ------------------------------------------------------------------ la pasada por tajadas

describe("saber: revisión de jugabilidad de la fase 5", () => {
  it("REV5-04: un descubrimiento nuevo (un solo portador) no avisa \"Solo X sabe\"; quedar en uno tras tener dos, sí, con su causa", () => {
    const { sim, s } = newGame(5);
    days(sim, FIRST_LINE_DAY + 1);
    const line = s.views().lines[0];
    expect(line).toBeDefined();
    sim.apply({ type: "inquiry_assign", line: line.id, agent: free(s, line.id)! });
    for (let d = 0; d < 120 && !s.has(line.id); d++) days(sim, 1);
    expect(s.has(line.id)).toBe(true);
    days(sim, 2);
    const name = DESCUBRIMIENTOS.find((x) => x.id === line.id)!.name.toLowerCase();
    expect(sim.cards.some((c) => c.title.startsWith("Solo ") && c.title.endsWith(name))).toBe(false);
    // Lo común de los fundadores (varios portadores): al quedar uno, avisa y dice quién murió.
    const d = DESCUBRIMIENTOS.findIndex((x) => x.id === "piedra_tallada");
    const carriers: number[] = [];
    for (let a = 0; a < sim.agents.count; a++) if (sim.agents.activity[a] !== Activity.Dead && s.knows(sim.agents.nameId[a], d)) carriers.push(a);
    expect(carriers.length).toBeGreaterThanOrEqual(2);
    for (let p = 0; p < s.cap; p++) if (s.learn[p] === d + 1) s.learn[p] = 0;
    for (const a of carriers.slice(1)) (sim.people as People).killHook!(a, "accidente");
    s.run();
    const card = sim.cards.find((c) => c.title.startsWith("Solo ") && c.title.includes("lasca"));
    expect(card).toBeDefined();
    expect(card!.cause).toMatch(/^Murió |^Ya no está/);
  });

  it("REV5-10: un saber perdido por la caída o el fracaso (forzado) no saca carta; uno por muerte, sí", () => {
    const { sim, s } = newGame(5);
    days(sim, 1);
    const before = sim.cards.length;
    s.lose(DESCUBRIMIENTOS.findIndex((x) => x.id === "piedra_tallada"), true);
    expect(sim.cards.length).toBe(before);
    expect(sim.cards.some((c) => c.title.startsWith("Se perdió"))).toBe(false);
  });

  it("REV5-05: una línea sin asignar dice en cuántos días la termina sola quien tuvo la idea", () => {
    const { sim, s } = newGame(5);
    days(sim, FIRST_LINE_DAY + 1);
    const l = s.views().lines.find((x) => !x.assigned)!;
    expect(l.slowBy).toBeTruthy();
    expect(l.idleEtaDays).toBeGreaterThan(0);
    // Sin nadie asignado avanza al ritmo dicho (±1 día por la tajada del día).
    const k = s.lineD.indexOf(DESCUBRIMIENTOS.findIndex((x) => x.id === l.id));
    const p0 = s.lineProg[k];
    days(sim, 1);
    if (s.lineD[k] >= 0 && s.lineWho[k] < 0) {
      const left = s.lineCost[k] - p0;
      expect(Math.abs(Math.ceil(left / (s.lineProg[k] - p0)) - l.idleEtaDays!)).toBeLessThanOrEqual(1);
    }
  });
});

describe("saber: la pasada del día por tajadas", () => {
  it("cada día corre las 24 tajadas una vez, y la última a la hora de la pasada de antes", () => {
    for (const day of [0, 1, 7]) {
      const seen = new Set<number>();
      for (let t = day * TICKS_PER_DAY + 331 + 1 - TICKS_PER_DAY; t <= day * TICKS_PER_DAY + 331; t++) {
        if (t < 0 || (t + ((SABER_PERIOD - (331 % SABER_PERIOD)) % SABER_PERIOD)) % SABER_PERIOD !== 0) continue;
        seen.add(sliceAt(t));
      }
      if (day > 0) expect(seen.size).toBe(SABER_SLICES);
      expect(sliceAt(day * TICKS_PER_DAY + 331)).toBe(SABER_SLICES - 1);
      expect(sliceAt(day * TICKS_PER_DAY + 331 + SABER_PERIOD)).toBe(0);
    }
  });

  it("guardar entre dos tajadas y seguir = no guardar; un bloque del formato 1 carga, recuenta y sigue igual dos veces", () => {
    const { sim } = newGame(31, 9);
    days(sim, FIRST_LINE_DAY + 1);
    for (let k = 0; k < 7 * SABER_PERIOD + 13; k++) sim.step(); // a mitad de la vuelta
    const b = loadSim(saveSim(sim));
    registerSystems(b);
    expect(stateHash(b)).toBe(stateHash(sim));
    days(sim, 3);
    days(b, 3);
    expect(stateHash(b)).toBe(stateHash(sim));
    // Bloque viejo (formato 1, sin la vuelta): carga, recuenta y dos cargas siguen igual.
    const hook = sim.saveHooks.get(SABER_BLOB)!;
    sim.saveHooks.set(SABER_BLOB, () => {
      const o = JSON.parse(new TextDecoder().decode(new Uint8Array(hook())));
      o.f = 1;
      delete o.cyc;
      o.lines = o.lines.map((l: number[]) => l.slice(0, 8));
      return new TextEncoder().encode(JSON.stringify(o)).buffer as ArrayBuffer;
    });
    const old = saveSim(sim);
    sim.saveHooks.set(SABER_BLOB, hook);
    const [x, y] = [loadSim(old), loadSim(old)];
    registerSystems(x);
    registerSystems(y);
    days(x, 2);
    days(y, 2);
    expect(stateHash(x)).toBe(stateHash(y));
    expect(saberOf(x)!.counts().known).toBeGreaterThan(0);
  }, 60_000);
});

// ------------------------------------------------------------------ sin órdenes

describe("saber: avanza sin órdenes del jugador", () => {
  // Pedido de David. Medido (2026-12-18, con los costos del Asentamiento al doble de REV5-08 y la chispa al 35 %):
  // primer descubrimiento entre los días 30 y 45, 27–41 días después de verse la línea (antes de la chispa, con 15
  // centésimas por día y los costos viejos, entre los días 66 y 93).
  for (const seed of [1, 2, 3, 4, 5]) {
    it(`semilla ${seed}: sin indagar ni enseñar por orden, una línea termina en un descubrimiento de quien tuvo la idea`, () => {
      const r = firstUnassigned(seed, 90);
      expect(r, "ningún descubrimiento en 90 días").not.toBeNull();
      expect(r!.orders).toBe(0);
      expect(r!.by).toBe(r!.spark);
      expect(r!.took).toBeLessThanOrEqual(50);
      expect(r!.day).toBeLessThanOrEqual(55);
    }, 60_000);
  }
});
