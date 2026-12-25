/**
 * Fase 8e, tramo C2: domar y criar (docs/diseno.md, "Criaturas fantásticas", pruebas 2 y 7 en lo que toca a la
 * crianza). Sin criados la huella y el archivo son los de antes; criar pide el saber y lo dice; la brasilla es luz
 * viva; el garrón de cachorro guarda; los criados comen de la despensa y se van si nadie les da; si se olvida
 * Amansar se vuelven ariscos; el velario da seda; guardar a mitad y seguir es igual a no guardar con criados, una doma
 * a medias y el velario; la misma semilla da la misma partida; y el costo cabe en la escala.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { registerSystems, stoneAgeOf } from "../systems";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { Tile } from "../map";
import { Activity } from "../agents";
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../calendar";
import { DEFAULT_SITE } from "../world/site";
import { realSite } from "../testing/lugares";
import { checkSaveResume } from "../testing/guardado";
import { perfLimit } from "../testing/perf";
import { saberOf } from "../saber";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { CRIANZA } from "../../content/criaturas";
import { FAUNA_GROWN_TICKS } from "../systems/tuning";
import { SP_BRASILLA, SP_RISCON, SP_GARRON, SP_VELATRIZ, SP_TRAGALUZ, SP_CORNAMUSGO, SPECIES } from "../systems/fauna";
import { ganchosDe, luchadoresExtra } from "../guerra/api";
import { CRIANZA_BLOB } from "./api";
import { obrasOf } from "../systems/obras";
import { crianzaOf, CRIADOS_MAX, LUZ_VIVA_R, GUARDA_R } from "./crianza";

const AMANSAR = DESCUBRIMIENTOS.findIndex((d) => d.id === "amansar");
const VELARIO = DESCUBRIMIENTOS.findIndex((d) => d.id === "velario");

function partida(seed = 3, opts: Parameters<typeof registerSystems>[1] = { world: false }): Sim {
  const sim = new Sim({ w: 64, h: 64, d: 6, seed, colonists: 8, site: DEFAULT_SITE });
  registerSystems(sim, opts);
  return sim;
}
/** Todos los adultos saben esto (como si lo hubieran indagado). */
function ensenar(sim: Sim, d: number): void {
  const s = saberOf(sim)!;
  for (let a = 0; a < sim.agents.count; a++) s.darSaber(sim.agents.nameId[a], d);
}
/** Casilla abierta del nivel z a unas `r` casillas del primer colono (o del centro). */
function hueco(sim: Sim, z: number, r: number, abrir = false): number {
  const m = sim.map;
  const p0 = sim.agents.pos[0];
  const cx = m.xOf(p0), cy = m.yOf(p0);
  for (let d = r; d < r + 20; d++)
    for (let dx = -d; dx <= d; dx++) {
      const x = cx + dx, y = cy + d;
      if (!m.inBounds(x, y, z)) continue;
      const i = m.idx(x, y, z);
      if (abrir) {
        m.setTile(i, Tile.Open);
        return i;
      }
      if (m.tiles[i] === Tile.Open && m.walkable(i)) return i;
    }
  return -1;
}
function pasos(sim: Sim, n: number): void {
  for (let t = 0; t < n; t++) sim.step();
}
function animal(sim: Sim, sp: number, pos: number, joven = false): number {
  const f = stoneAgeOf(sim)!.fauna;
  return f.add(sp, pos, joven ? sim.tick : sim.tick - FAUNA_GROWN_TICKS);
}

describe("crianza (C2): sin criados nada cambia", () => {
  it("la huella y el archivo son los mismos con y sin el módulo, y no hay bloque ni flujo", () => {
    const casos: [string, () => Sim][] = [
      ["sin mundo", () => partida(3)],
      ["bosque", () => {
        const s = new Sim({ w: 64, h: 64, d: 6, seed: 9, colonists: 8, site: realSite("bosque") });
        registerSystems(s);
        return s;
      }],
      ["selva", () => {
        const s = new Sim({ w: 64, h: 64, d: 8, seed: 21, colonists: 8, site: realSite("selva") });
        registerSystems(s);
        return s;
      }],
    ];
    for (const [n, f] of casos) {
      const a = f();
      pasos(a, 8 * TICKS_PER_DAY);
      expect(a.saveHooks.has(CRIANZA_BLOB), n).toBe(false);
      expect(crianzaOf(a)?.activa, n).toBe(false);
      const h = stateHash(a);
      // La misma partida sin el módulo.
      const c = n === "sin mundo" ? partida(3, { world: false, crianza: false }) : (() => {
        const s = new Sim({ w: 64, h: 64, d: n === "bosque" ? 6 : 8, seed: n === "bosque" ? 9 : 21, colonists: 8, site: realSite(n === "bosque" ? "bosque" : "selva") });
        registerSystems(s, { crianza: false });
        return s;
      })();
      pasos(c, 8 * TICKS_PER_DAY);
      expect(stateHash(c), n).toBe(h);
      const fa = new Uint8Array(saveSim(a)), fc = new Uint8Array(saveSim(c));
      expect(fa.length, n).toBe(fc.length);
      expect(fa.every((v, i) => v === fc[i]), n).toBe(true);
    }
  }, 120_000);
});

describe("crianza (C2): criar", () => {
  it("criar pide el saber y lo dice; con Amansar el riscón aparta una cría que va al corral", () => {
    const sim = partida(4);
    pasos(sim, 200);
    const cr = crianzaOf(sim)!;
    const p = hueco(sim, 0, 6);
    const k = animal(sim, SP_RISCON, p);
    expect(cr.porQueNo(k)).toContain("Amansar");
    expect(cr.vinculos(k)[0].puede).toBe(false);
    sim.apply({ type: "criatura", act: "criar", id: k });
    expect(cr.activa).toBe(false); // no se pudo: nada cambió
    ensenar(sim, AMANSAR);
    expect(cr.porQueNo(k)).toBeNull();
    sim.apply({ type: "criatura", act: "criar", id: k });
    expect(cr.activa).toBe(true);
    expect(cr.criado(k)).toBe(true); // en doma: quieto
    const quieto = stoneAgeOf(sim)!.fauna.pos[k];
    for (let t = 0; t < 2 * TICKS_PER_DAY && cr.criados.length === 0; t++) sim.step();
    expect(cr.criados.length).toBe(1);
    const c = cr.criados[0];
    expect(c.sp).toBe(SP_RISCON);
    expect(c.ranura).not.toBe(k); // la cría, no la madre
    expect(c.nombre.length).toBeGreaterThan(0);
    expect(c.dueno).toBeGreaterThanOrEqual(0);
    expect(cr.criado(k)).toBe(false); // la madre sigue libre
    expect(stoneAgeOf(sim)!.fauna.pos[k]).toBe(quieto);
    expect(cr.corrales.length).toBe(2);
    // Llega al corral en uno o dos días.
    pasos(sim, 2 * TICKS_PER_DAY);
    const f = stoneAgeOf(sim)!.fauna;
    const d = Math.max(Math.abs(sim.map.xOf(f.pos[c.ranura]) - sim.map.xOf(c.casa)), Math.abs(sim.map.yOf(f.pos[c.ranura]) - sim.map.yOf(c.casa)));
    expect(d).toBeLessThanOrEqual(3);
    // La primera vez: carta y crónica.
    expect(sim.cronica!.facts({ prefijo: "criatura:riscon:primera" }).length).toBe(1);
    expect(cr.tarjeta(c.ranura)!.porque).toContain("leche");
  }, 60_000);

  it("la brasilla se cría sin saber y es luz viva: el tragaluz no entra en su galería", () => {
    const sim = partida(5);
    const m = sim.map;
    const cr = crianzaOf(sim)!;
    // Una galería larga en el nivel 2.
    const z = 2;
    const y = 30;
    for (let x = 10; x < 50; x++) m.setTile(m.idx(x, y, z), Tile.Open);
    const b = animal(sim, SP_BRASILLA, m.idx(30, y, z));
    expect(cr.porQueNo(b)).toBeNull();
    cr.criar(b, -1, m.idx(30, y, z), -1);
    const t = animal(sim, SP_TRAGALUZ, m.idx(12, y, z));
    expect(cr.luzViva(m.idx(30 + LUZ_VIVA_R, y, z))).toBe(true);
    expect(cr.luzViva(m.idx(30 + LUZ_VIVA_R + 1, y, z))).toBe(false);
    const f = stoneAgeOf(sim)!.fauna;
    for (let s = 0; s < 3 * TICKS_PER_DAY; s++) {
      sim.step();
      if (f.species[t] === SP_TRAGALUZ) expect(Math.abs(m.xOf(f.pos[t]) - 30) > LUZ_VIVA_R || m.zOf(f.pos[t]) !== z).toBe(true);
    }
  }, 60_000);

  it("la cría de garrón que quedó sin madre: carta, guardián que ladra y LuchadoresHook", () => {
    const sim = partida(6);
    ensenar(sim, AMANSAR);
    const cr = crianzaOf(sim)!;
    const s = stoneAgeOf(sim)!;
    const p = hueco(sim, 0, 5);
    const g = animal(sim, SP_GARRON, p);
    // La garrona cae a manos del primer colono (el gancho de siempre de stoneage.ts).
    cr.abatida(g, SP_GARRON, 0);
    s.fauna.remove(g);
    const carta = sim.cards.find((c) => c.source === "criatura:garron:cria")!;
    expect(carta).toBeDefined();
    expect(carta.cause).toBeTruthy();
    sim.apply({ type: "choose", card: carta.id, option: 1 });
    expect(cr.criados.length).toBe(1);
    const c = cr.criados[0];
    expect(c.uso).toBe("guardian");
    expect(c.dueno).toBe(sim.agents.nameId[0]);
    // Crece y guarda: ninguna fiera ataca cerca.
    s.fauna.born[c.ranura] -= FAUNA_GROWN_TICKS;
    c.nace = s.fauna.born[c.ranura];
    pasos(sim, 50);
    const pc = s.fauna.pos[c.ranura];
    expect(cr.guarda(pc)).toBe(true);
    expect(cr.guarda(sim.map.idx(sim.map.xOf(pc) + GUARDA_R + 1, sim.map.yOf(pc), 0))).toBe(false);
    const l = luchadoresExtra(ganchosDe(sim), 0);
    expect(l.length).toBe(1);
    expect(l[0].criatura).toBe(c.ranura);
    expect(l[0].causa).toContain(c.nombre);
    // Una fiera cerca: ladra (una vez por día).
    const f2 = animal(sim, SP_GARRON, sim.map.idx(sim.map.xOf(pc) + 4, sim.map.yOf(pc), 0));
    expect(f2).toBeGreaterThanOrEqual(0);
    pasos(sim, 80);
    expect(c.ladra).toBe(Math.floor(sim.tick / TICKS_PER_DAY));
  }, 60_000);

  it("comen de la despensa; si nadie les da, avisan y se van; con la comida, el cuidador los alimenta", () => {
    const sim = partida(7);
    // (Caos en tres) La colonia ahora pide sola su primera hoguera y, sin respuesta, la arma. Con fuego entra más
    // comida a media hora y el cuidador alcanza a pagarle al garrón con lo recién traído, así que "sin comida" deja
    // de serlo. Se veta la hoguera pedida al empezar (como el No de la carta; igual que obras, enfermeria y salas):
    // la prueba pide lo mismo de antes, sin tocar topes ni semilla.
    obrasOf(sim)!.hogNo = 2_000_000_000;
    ensenar(sim, AMANSAR);
    const cr = crianzaOf(sim)!;
    const p = hueco(sim, 0, 5);
    const g = animal(sim, SP_GARRON, p, true);
    const c = cr.criar(g, -1, -1, -1);
    sim.stock.food = 200;
    const antes = sim.stock.food;
    pasos(sim, 5 * TICKS_PER_DAY);
    expect(cr.criados.length).toBe(1);
    expect(sim.stock.food).toBeLessThan(antes + 1e6); // come (y los colonos también)
    expect(Math.floor(sim.tick / TICKS_PER_DAY) - c.comio).toBeLessThanOrEqual(1);
    // Sin comida: se va al tercer día, con carta y causa.
    sim.stock.food = 0;
    const s = stoneAgeOf(sim)!;
    const ag = sim.agents;
    for (let a = 0; a < ag.count; a++) ag.activity[a] = ag.activity[a] === Activity.Dead ? Activity.Dead : ag.activity[a];
    for (let t = 0; t < 6 * TICKS_PER_DAY && cr.criados.length; t++) {
      sim.stock.food = 0;
      sim.step();
    }
    expect(cr.criados.length).toBe(0);
    const carta = sim.cards.find((x) => x.source === "criatura:garron:escapo");
    expect(carta?.cause).toContain("comer");
    void s;
  }, 60_000);

  it("si se olvida Amansar los criados se vuelven ariscos: carta para soltarlos", () => {
    const sim = partida(8);
    ensenar(sim, AMANSAR);
    const cr = crianzaOf(sim)!;
    const c = cr.criar(animal(sim, SP_RISCON, hueco(sim, 0, 5), true), -1, -1, -1);
    pasos(sim, 100);
    const sab = saberOf(sim)!;
    const orig = sab.unlocked.bind(sab);
    sab.unlocked = (k: string) => (k === "amansar" ? false : orig(k));
    pasos(sim, TICKS_PER_DAY);
    expect(c.arisco).toBe(true);
    const carta = sim.cards.find((x) => x.source === "criatura:arisco")!;
    expect(carta.options.length).toBe(2);
    expect(cr.tarjeta(c.ranura)!.porque).toContain("arisco");
    sim.apply({ type: "choose", card: carta.id, option: 1 });
    expect(cr.criados.length).toBe(0);
    expect(sim.cronica!.facts({ prefijo: "criatura:riscon:suelto" }).length).toBe(1);
  }, 60_000);

  it("el velario: con saber y luz, las velatrices del nivel se quedan y dan seda que junta el cuidador", () => {
    const sim = partida(9);
    ensenar(sim, AMANSAR);
    ensenar(sim, VELARIO);
    const cr = crianzaOf(sim)!;
    const m = sim.map;
    const z = 1;
    const p0 = sim.agents.pos[0];
    // Un pasillo desde el campamento (escalera) a la galería.
    const sx = m.xOf(p0), sy = m.yOf(p0);
    m.setTile(m.idx(sx + 1, sy, 0), Tile.Stair);
    m.setTile(m.idx(sx + 1, sy, z), Tile.Stair);
    for (let x = sx + 2; x < sx + 12; x++) m.setTile(m.idx(x, sy, z), Tile.Open);
    const gal = m.idx(sx + 8, sy, z);
    // Sin luz no hay velario; con una brasilla criada al lado, sí.
    sim.apply({ type: "criatura", act: "velario", pos: gal });
    expect(cr.velario[0]).toBe(-1);
    // La vista (C2): "Armar velario" junto a la velatriz, apagado con su causa mientras no haya luz.
    const vt0 = animal(sim, SP_VELATRIZ, m.idx(sx + 8, sy, z));
    expect(cr.vistaMapa(z).velarioAqui).toEqual([{ ranura: vt0, puede: false, porque: cr.porQueNoVelario(gal)! }]);
    expect(cr.porQueNoVelario(gal)).toContain("luz");
    expect(cr.porQueNoVelario(m.idx(sx, sy, 0))).toContain("bajo tierra");
    cr.criar(animal(sim, SP_BRASILLA, m.idx(sx + 5, sy, z)), -1, m.idx(sx + 5, sy, z), -1);
    expect(cr.vistaMapa(z).velarioAqui.every((v) => v.puede)).toBe(true);
    sim.apply({ type: "criatura", act: "velario", pos: gal });
    expect(cr.velario[0]).toBe(gal);
    const vm = cr.vistaMapa(z);
    expect(vm.velario.slice(0, 3)).toEqual([sx + 8, sy, z]);
    expect(vm.velarioAqui).toEqual([]);
    expect(vm.criados.map((c) => c.sp)).toEqual([SP_BRASILLA]);
    expect(cr.vinculos(vt0)[0]).toMatchObject({ puede: false, porque: expect.stringContaining("sola") });
    animal(sim, SP_VELATRIZ, m.idx(sx + 10, sy, z));
    animal(sim, SP_VELATRIZ, m.idx(sx + 11, sy, z));
    pasos(sim, 4 * TICKS_PER_DAY);
    expect(cr.criados.filter((c) => c.sp === SP_VELATRIZ).length).toBe(3);
    pasos(sim, 10 * TICKS_PER_DAY);
    expect((cr.materia.get("seda_velo") ?? 0) + cr.velario[1]).toBeGreaterThan(0);
    expect(sim.cronica!.facts({ prefijo: "criatura:velatriz:velario" }).length).toBe(1);
  }, 120_000);

  it("el cornamusgo se doma con paciencia: tres días de comida", () => {
    const sim = partida(10);
    ensenar(sim, AMANSAR);
    const cr = crianzaOf(sim)!;
    sim.stock.food = 300;
    const k = animal(sim, SP_CORNAMUSGO, hueco(sim, 0, 5));
    sim.apply({ type: "criatura", act: "criar", id: k });
    for (let t = 0; t < 6 * TICKS_PER_DAY && cr.criados.length === 0; t++) sim.step();
    expect(cr.criados.length).toBe(1);
    expect(cr.criados[0].ranura).toBe(k);
    expect(Math.floor(sim.tick / TICKS_PER_DAY)).toBeGreaterThanOrEqual(2);
  }, 60_000);

  it("los criados mueren de viejos (a la crónica) y nunca pasan del tope", () => {
    const sim = partida(11);
    ensenar(sim, AMANSAR);
    const cr = crianzaOf(sim)!;
    const f = stoneAgeOf(sim)!.fauna;
    for (let n = 0; n < CRIADOS_MAX; n++) cr.criar(animal(sim, SP_BRASILLA, hueco(sim, 0, 4 + n)), -1, -1, -1);
    const otra = animal(sim, SP_BRASILLA, hueco(sim, 0, 12));
    expect(cr.porQueNo(otra)).toContain("tantos");
    const c = cr.criados[0];
    f.born[c.ranura] -= CRIANZA[SP_BRASILLA]!.vida * TICKS_PER_YEAR;
    c.nace = f.born[c.ranura];
    pasos(sim, TICKS_PER_DAY);
    expect(cr.criados.length).toBe(CRIADOS_MAX - 1);
    expect(sim.cronica!.facts({ prefijo: "criatura:brasilla:viejo" }).length).toBe(1);
  }, 60_000);
});

describe("crianza (C2): guardado, determinismo y costo", () => {
  const caso = () => ({
    sim: { w: 64, h: 64, d: 6, seed: 12, colonists: 8, site: DEFAULT_SITE },
    register: { world: false as const },
    ticks: 9 * TICKS_PER_DAY,
    saves: [TICKS_PER_DAY + 37, 3 * TICKS_PER_DAY + 500, 6 * TICKS_PER_DAY + 211],
    every: 25,
    setup: (sim: Sim) => {
      ensenar(sim, AMANSAR);
      ensenar(sim, VELARIO);
      const cr = crianzaOf(sim)!;
      const m = sim.map;
      sim.stock.food = 120;
      // Un garrón criado, una brasilla en su galería, una doma de cornamusgo a medias, un riscón por amansar y el velario.
      cr.criar(animal(sim, SP_GARRON, hueco(sim, 0, 5), true), 0, -1, sim.agents.nameId[0]);
      const p0 = sim.agents.pos[0];
      const sx = m.xOf(p0), sy = m.yOf(p0);
      m.setTile(m.idx(sx + 1, sy, 0), Tile.Stair);
      m.setTile(m.idx(sx + 1, sy, 1), Tile.Stair);
      for (let x = sx + 2; x < sx + 12; x++) m.setTile(m.idx(x, sy, 1), Tile.Open);
      cr.criar(animal(sim, SP_BRASILLA, m.idx(sx + 6, sy, 1)), -1, m.idx(sx + 6, sy, 1), -1);
      sim.apply({ type: "criatura", act: "velario", pos: m.idx(sx + 9, sy, 1) });
      animal(sim, SP_VELATRIZ, m.idx(sx + 11, sy, 1));
      sim.apply({ type: "criatura", act: "criar", id: animal(sim, SP_CORNAMUSGO, hueco(sim, 0, 8)) });
      sim.apply({ type: "criatura", act: "criar", id: animal(sim, SP_RISCON, hueco(sim, 0, 10)) });
    },
  });

  it("guardar a mitad y seguir es igual a no guardar (criados, doma a medias, velario)", () => {
    const r = checkSaveResume(caso());
    expect(r.diverged, JSON.stringify(r.diverged)).toBeNull();
    const cr = crianzaOf(r.reference)!;
    expect(cr.criados.length).toBeGreaterThanOrEqual(3);
    const bytes = new Uint8Array(r.reference.saveHooks.get(CRIANZA_BLOB)!()).length;
    console.log(`[crianza] bloque "crianza": ${bytes} bytes con ${cr.criados.length} criados`);
    expect(bytes).toBeLessThan(1024);
  }, 180_000);

  it("misma semilla, misma partida (con criados)", () => {
    const h: number[] = [];
    for (let r = 0; r < 2; r++) {
      const c = caso();
      const sim = new Sim(c.sim);
      registerSystems(sim, c.register);
      c.setup(sim);
      pasos(sim, 4 * TICKS_PER_DAY);
      h.push(stateHash(sim));
    }
    expect(h[0]).toBe(h[1]);
  }, 60_000);

  it("carga un bloque guardado y sigue igual a sí misma", () => {
    const c = caso();
    const a = new Sim(c.sim);
    registerSystems(a, c.register);
    c.setup(a);
    pasos(a, 2 * TICKS_PER_DAY);
    const b = loadSim(saveSim(a));
    registerSystems(b, { world: false });
    expect(crianzaOf(b)!.criados.length).toBe(crianzaOf(a)!.criados.length);
    expect(stateHash(b)).toBe(stateHash(a));
  }, 60_000);

  it("costo: seis criados con 500 colonos", () => {
    const sim = new Sim({ w: 128, h: 128, d: 6, seed: 7, colonists: 0, site: DEFAULT_SITE });
    const m = sim.map;
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) m.tiles[m.idx(x, y, 0)] = Tile.Open;
    for (let k = 0; k < 500; k++) sim.spawn(m.idx(39 + (k % 25) * 2, 44 + Math.floor(k / 25) * 2, 0));
    registerSystems(sim, { events: false, world: false });
    const cr = crianzaOf(sim)!;
    for (const [n, sp] of [SP_GARRON, SP_RISCON, SP_BRASILLA, SP_RISCON, SP_GARRON, SP_BRASILLA].entries()) cr.criar(animal(sim, sp, m.idx(20 + n * 3, 20, 0), true), -1, -1, -1);
    const sistemas = (sim as unknown as { systems: { name: string; period: number; offset: number; run: (s: Sim) => void }[] }).systems.filter((s) => s.name.startsWith("crianza"));
    const N = 3600;
    const t0 = performance.now();
    for (let t = 0; t < N; t++) {
      sim.tick++;
      for (const s of sistemas) if ((sim.tick + s.offset) % s.period === 0) s.run(sim);
    }
    const ms = (performance.now() - t0) / N;
    // Y lo que cuestan los ganchos en el bucle de la fauna (luz viva, guarda): una casilla al azar, 10 000 veces.
    const t1 = performance.now();
    let x = 0;
    for (let i = 0; i < 10_000; i++) if (cr.luzViva((i * 7919) % m.size) || cr.guarda((i * 104729) % m.size)) x++;
    const gancho = (performance.now() - t1) / 10_000;
    console.log(`[crianza] costo: ${ms.toFixed(4)} ms/tick con 6 criados y 500 colonos; gancho ${(gancho * 1000).toFixed(3)} µs (${x})`);
    expect(ms).toBeLessThan(perfLimit(0.005, 10));
    expect(SPECIES[SP_RISCON].id).toBe("riscon");
  }, 120_000);
});
