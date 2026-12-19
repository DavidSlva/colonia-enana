/**
 * Fase 6e, tajada 3 (vista.ts, stoneage.ts, agua.ts, burial.ts, people.ts): los objetos del saber y de qué depende su
 * efecto (vasijas, ahumadero, horno, estantes, círculo, piedra de rito), el cazador que trae la presa, soplar la brasa
 * y guardar a mitad = no guardar.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { Tile } from "../map";
import { Activity } from "../agents";
import { registerSystems } from "./index";
import { stoneAgeOf, stoneAgeSystemOf } from "./stoneage";
import { vistaOf, OBJ_AHUMADERO, OBJ_VASIJAS, OBJ_HORNO, OBJ_ESTANTES, OBJ_CIRCULO, OBJ_PIEDRA, VASIJA_CAP } from "./vista";
import { vistaGanchos } from "./vista-ganchos";
import { keepPct } from "./lugar";
import { HEARTH_COST } from "./tuning";
import { TICKS_PER_DAY } from "../calendar";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { saberOf } from "../saber";
import { buryAt } from "./burial";
import { SPECIES } from "./fauna";
import { aguaOf, ARPON_PEZ_GRANDE } from "./agua";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { elaboracionOf } from "../elaboracion";
import { Forma } from "../../content/formas";

const run = (sim: Sim, n: number) => {
  for (let i = 0; i < n; i++) sim.step();
};

function grant(sim: Sim, keys: string[]): void {
  const s = saberOf(sim)!;
  const unlocked = s.unlocked.bind(s);
  s.unlocked = (k: string) => keys.includes(k) || unlocked(k);
  s.knows = () => true;
}

function flat(seed = 1, keys: string[] = []) {
  const sim0 = new Sim({ w: 32, h: 32, d: 3, seed, colonists: 3 });
  const m0 = sim0.map;
  for (let z = 0; z < m0.d; z++)
    for (let y = 0; y < m0.h; y++) for (let x = 0; x < m0.w; x++) m0.tiles[m0.idx(x, y, z)] = z === 0 ? Tile.Open : Tile.Rock;
  // Se parte de una carga (el mapa a mano se repara al cargar), así guardar y seguir compara igual.
  const sim = loadSim(saveSim(sim0));
  registerSystems(sim, { events: { director: false, goals: false } });
  grant(sim, keys);
  const s = stoneAgeOf(sim)!;
  for (let k = 0; k < s.fauna.cap; k++) s.fauna.remove(k);
  const m = sim.map;
  const cx = m.w >> 1, cy = m.h >> 1;
  sim.stock.stone = HEARTH_COST;
  s.fuel = 80;
  sim.apply({ type: "hearth", x: cx, y: cy, z: 0 });
  return { sim, m, s, v: vistaOf(sim)!, cx, cy, hp: m.idx(cx, cy, 0) };
}

describe("objetos del saber (fase 6e, tajada 3)", () => {
  it("sin saber no aparece nada; con el saber, cada objeto junto a la hoguera y en casillas distintas", () => {
    const a = flat(1);
    run(a.sim, 2 * TICKS_PER_DAY);
    // La repisa de herramientas (fase 6g) está desde el principio; los objetos del saber no.
    expect(a.v.objs.filter((o) => o.t <= OBJ_PIEDRA).length).toBe(0);
    const b = flat(1, ["conserva", "horno", "almacen", "consejo", "vasijas"]);
    b.sim.stock.food = 200;
    run(b.sim, 2 * TICKS_PER_DAY);
    for (const t of [OBJ_AHUMADERO, OBJ_HORNO, OBJ_ESTANTES, OBJ_CIRCULO, OBJ_VASIJAS]) expect(b.v.objeto(t), `tipo ${t}`).toBeTruthy();
    const pos = b.v.objs.map((o) => o.pos);
    expect(new Set(pos).size).toBe(pos.length);
    for (const p of pos) expect(b.m.tiles[p]).toBe(Tile.Open);
    // Se ven en la foto del nivel y tienen tarjeta.
    expect(b.v.nivel(0).length).toBeGreaterThanOrEqual(5 * 4);
    // La repisa, la fosa y las vasijas (fase 6g) tienen la tarjeta de la elaboración.
    for (const p of pos) expect(b.v.tarjetaEn(p)?.titulo ?? elaboracionOf(b.sim)!.tarjetaEn(p)?.titulo).toBeTruthy();
  });

  it("VIS6-02: olvidado el saber, horno, estantes y círculo lo dicen en su tarjeta y los estantes dejan de conservar", () => {
    const keys = ["horno", "almacen", "consejo"];
    const b = flat(4, keys);
    b.sim.stock.food = 200;
    run(b.sim, 2 * TICKS_PER_DAY);
    const tipos = [OBJ_HORNO, OBJ_ESTANTES, OBJ_CIRCULO];
    for (const t of tipos) expect(b.v.tarjetaEn(b.v.objeto(t)!.pos)!.texto, `tipo ${t}`).not.toContain("nadie recuerda");
    const g = vistaGanchos(b.sim)!;
    expect(g.conserva(100)).toBeGreaterThan(0);
    keys.length = 0; // se olvidan los tres (los objetos quedan en el mapa)
    for (const t of tipos) expect(b.v.tarjetaEn(b.v.objeto(t)!.pos)!.texto, `tipo ${t}`).toContain("nadie recuerda");
    expect(b.v.tarjetaEn(b.v.objeto(OBJ_HORNO)!.pos)!.texto).not.toContain("ración más");
    expect(b.v.tarjetaEn(b.v.objeto(OBJ_CIRCULO)!.pos)!.texto).not.toContain("mitad de rencor");
    expect(g.conserva(100)).toBe(0);
  });

  it("lo que se pudre depende de lo que hay: vasijas que cubren, ahumadero que humea y estantes", () => {
    const b = flat(2, ["conserva", "almacen", "vasijas"]);
    b.sim.stock.food = 300;
    const sinNada = keepPct(b.sim);
    expect(sinNada).toBe(100); // el saber solo no basta: hace falta la cosa
    run(b.sim, 3 * TICKS_PER_DAY);
    const v = b.v.objeto(OBJ_VASIJAS)!;
    expect(v.n).toBeGreaterThanOrEqual(2); // una por día
    const g = vistaGanchos(b.sim)!;
    // Cubren en proporción.
    const raw = 300;
    expect(g.conserva(raw)).toBe(Math.floor((40 * Math.min(raw, v.n * VASIJA_CAP)) / raw) + 25 + 20);
    expect(keepPct(b.sim)).toBeLessThan(100);
    // Sin fuego cerca el ahumadero no humea.
    b.s.hearthFuel[0] = 0;
    b.s.fuel = 0;
    expect(b.v.humea()).toBe(false);
  });

  it("el horno da la ración de más solo a quien cocina a su lado", () => {
    const b = flat(3, ["horno", "cocinar"]);
    run(b.sim, TICKS_PER_DAY + 100);
    const h = b.v.objeto(OBJ_HORNO)!;
    expect(h).toBeTruthy();
    expect(b.v.hornoCerca(b.m.idx(b.cx + 1, b.cy, 0))).toBe(b.m.xOf(h.pos) - b.cx - 1 <= 3);
    expect(b.v.hornoCerca(b.m.idx(1, 1, 0))).toBe(false);
  });

  it("sin círculo la discusión deja todo su rencor; con él, el gancho lo encuentra", () => {
    const b = flat(4, ["consejo"]);
    expect(vistaGanchos(b.sim)!.circulo()).toBe(-1);
    run(b.sim, TICKS_PER_DAY + 100);
    expect(vistaGanchos(b.sim)!.circulo()).toBeGreaterThanOrEqual(0);
  });

  it("con el rito la tumba lleva su piedra y los cercanos lo despiden con ella", () => {
    const b = flat(5, ["ritos"]);
    const ag = b.sim.agents;
    const pos = b.m.idx(3, 3, 0);
    ag.pos[2] = pos;
    ag.activity[2] = Activity.Dead;
    const dead = ag.nameId[2];
    ag.pos[0] = b.m.idx(4, 3, 0);
    buryAt(b.sim, pos, 0);
    const p = b.v.objs.find((o) => o.t === OBJ_PIEDRA)!;
    expect(p).toBeTruthy();
    expect(p.p).toBe(dead);
    expect(b.v.tarjetaEn(p.pos)?.texto).toContain(b.sim.names[dead]!);
    expect(b.v.usado("rito")).toBe(true);
  });

  it("guardar a mitad con objetos, vasijas y una brasa sin soplar = no guardar", () => {
    const a = flat(6, ["conserva", "horno", "almacen", "consejo", "vasijas", "fuego_lento"]);
    a.sim.stock.food = 250;
    run(a.sim, 2 * TICKS_PER_DAY + 650);
    const buf = saveSim(a.sim);
    run(a.sim, 2 * TICKS_PER_DAY);
    const b = loadSim(buf);
    registerSystems(b, { events: { director: false, goals: false } });
    grant(b, ["conserva", "horno", "almacen", "consejo", "vasijas", "fuego_lento"]);
    run(b, 2 * TICKS_PER_DAY);
    expect(vistaOf(b)!.objs.length).toBe(vistaOf(a.sim)!.objs.length);
    expect(stateHash(b)).toBe(stateHash(a.sim));
  }, 60_000);
});

describe("el cazador trae la presa (tajada 3)", () => {
  it("la carne llega al almacén cuando la trae al fuego, y mientras la carga se sabe", () => {
    const b = flat(7, ["caza"]);
    const s = b.s;
    const sys = stoneAgeSystemOf(b.sim)!;
    const ag = b.sim.agents;
    ag.pos[0] = b.m.idx(b.cx + 12, b.cy, 0);
    ag.activity[0] = Activity.Idle;
    const sp = SPECIES.findIndex((d) => !d.dangerous);
    const k = s.fauna.add(sp, b.m.idx(b.cx + 13, b.cy, 0), b.sim.tick - 1_000_000);
    expect(k).toBeGreaterThanOrEqual(0);
    const food0 = b.sim.stock.food;
    (sys as unknown as { killAnimal(k: number, a: number): void }).killAnimal(k, 0);
    expect(s.presaDe(0)).toBe(sp);
    expect(b.sim.stock.food).toBe(food0); // todavía no llegó
    let t = 0;
    while (s.presaDe(0) >= 0 && t++ < 600) b.sim.step();
    expect(s.presaDe(0)).toBe(-1);
    expect(b.sim.stock.food).toBeGreaterThan(food0 - 5);
  });
});

describe("el arpón sin cuerda (tajada 3)", () => {
  it("con pez grande y sin cuerda a veces se pierde; con cuerda nunca; sin punta no da nada", () => {
    const b = flat(8);
    const s = b.s;
    const sab = saberOf(b.sim)!;
    const ag = aguaOf(b.sim)!;
    const arpon = (a: number, batch: number) => (ag as unknown as { arpon(a: number, b: number): number }).arpon(a, batch);
    s.ensureAgents(b.sim.agents.capacity);
    const cuerda = DESCUBRIMIENTOS.findIndex((d) => d.id === "trenzado");
    sab.knows = (_p: number, i: number) => i !== cuerda;
    // Fase 6g: el arpón es una pieza de hueso en la mano (src/core/elaboracion).
    const el = elaboracionOf(b.sim)!;
    el.vaciar();
    expect(arpon(0, 10)).toBe(0);
    let perdidos = 0;
    for (let i = 0; i < 60; i++) {
      if (!el.tiene(0, Forma.Arpon)) el.dar(0, Forma.Arpon);
      if (arpon(0, ARPON_PEZ_GRANDE) === 0) perdidos++;
    }
    expect(perdidos).toBeGreaterThan(5);
    expect(perdidos).toBeLessThan(45);
    // Pez chico: no se pierde.
    if (!el.tiene(0, Forma.Arpon)) el.dar(0, Forma.Arpon);
    for (let i = 0; i < 30; i++) expect(arpon(0, ARPON_PEZ_GRANDE - 1)).toBe(1);
    sab.knows = () => true;
    for (let i = 0; i < 30; i++) expect(arpon(0, 20)).toBe(1);
    expect(el.tiene(0, Forma.Arpon)).toBe(true);
  });
});

describe("REV6C-03: el saber dice qué le falta para verse", () => {
  it("sin hoguera encendida, los seis saberes dicen que falta; al encenderla aparecen sus objetos, sale su momento y el renglón se va", async () => {
    const { libroOf } = await import("../../client/saber-data");
    const { libroHtml } = await import("../../client/vista-ui");
    const { FALTA_VERSE } = await import("../../content/vista");
    const keys = ["conteo", "conserva", "vasijas", "horno", "almacen", "consejo"];
    const ids = ["muescas", "ahumado", "barro", "horno", "despensa", "consejo"];
    const b = flat(6, keys);
    b.s.fuel = 0;
    b.s.hearthFuel[0] = 0; // la hoguera está, apagada y sin leña
    b.sim.stock.food = 200;
    run(b.sim, 2 * TICKS_PER_DAY);
    expect(b.v.objs.length).toBe(0);
    const unlocks = (id: string) => DESCUBRIMIENTOS.find((d) => d.id === id)!.unlocks;
    for (const id of ids) expect(b.v.faltaVerse(unlocks(id)), id).toBe(FALTA_VERSE.hoguera);
    const known = ids.map((id) => ({ id, name: DESCUBRIMIENTOS.find((d) => d.id === id)!.name, state: 2, carriers: [1] }));
    const html = libroHtml(libroOf(b.sim, known));
    expect(html.split("falta una hoguera encendida").length - 1).toBe(ids.length);
    // Un saber sin objeto que esperar no dice nada.
    expect(b.v.faltaVerse(unlocks("fuego"))).toBeNull();
    // Se enciende: al día siguiente están los objetos, ya no falta nada y salen sus primeras veces.
    b.s.fuel = 80;
    b.s.hearthFuel[0] = 400;
    expect(b.v.hayFuego()).toBe(true);
    run(b.sim, 2 * TICKS_PER_DAY);
    for (const t of [OBJ_AHUMADERO, OBJ_HORNO, OBJ_ESTANTES, OBJ_CIRCULO, OBJ_VASIJAS]) expect(b.v.objeto(t), `tipo ${t}`).toBeTruthy();
    for (const id of ids) expect(b.v.faltaVerse(unlocks(id)), id).toBeNull();
    expect(libroHtml(libroOf(b.sim, known))).not.toContain("falta una hoguera");
    const vistos = b.v.novedades(20).map((n) => n.id);
    for (const id of ["muescas", "ahumado", "barro"]) expect(vistos, id).toContain(id);
  });
});
