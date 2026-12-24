/**
 * Cabos del sitio ideal (fase 8, 2026-12-23; decisión "Cabos de la fase 8" en docs/decisiones.md; Ficha 14 de
 * "Construcción" en docs/diseno.md): la despensa fresca y seca (la húmeda o pegada al fuego conserva la mitad), el
 * montón de leña seco y a cubierto (la mojada se pudre), las tumbas apartadas (llevan al difunto lejos de las camas y
 * del fuego; guardar a mitad del camino = no guardar) y la hoguera que quedó en mal sitio (carta Aceptar / No).
 */
import { describe, it, expect } from "vitest";
import { Sim } from "./sim";
import { Tile } from "./map";
import { Activity, Tier } from "./agents";
import { registerSystems, systemsState } from "./systems";
import { kill } from "./systems/needs";
import { stoneAgeOf } from "./systems/stoneage";
import { vistaOf, OBJ_ESTANTES, OBJ_LENA, OBJ_TUMBA, CONSERVA_DESPENSA, LENA_PUDRE_DIAS } from "./systems/vista";
import { saberOf } from "./saber";
import { evaluarSitio, sitioOf, sitioTarjeta, hogueraA, TUMBA_R, HOGUERA_MALA_DIAS } from "./systems/sitio";
import { SITIO2, HOGUERA_MOVER } from "../content/sitio";
import { OBJETO } from "../content/vista";
import { LIMITES } from "../content/types";
import { TICKS_PER_DAY } from "./calendar";
import { stateHash } from "./hash";
import { saveSim, loadSim } from "./save";
import { People } from "./people";

function days(sim: Sim, n: number): void {
  for (let k = 0; k < n * TICKS_PER_DAY; k++) sim.step();
}

function grant(sim: Sim, keys: string[]): void {
  const s = saberOf(sim)!;
  const unlocked = s.unlocked.bind(s);
  s.unlocked = (k: string) => keys.includes(k) || unlocked(k);
  s.knows = () => true;
}

/** 40 × 40 × 3: superficie abierta, roca debajo, sin eventos; una hoguera encendida en (20, 20) de la superficie. */
function campo(seed = 3, colonists = 4): Sim {
  const sim = new Sim({ w: 40, h: 40, d: 3, seed, colonists });
  const m = sim.map;
  for (let z = 0; z < m.d; z++) for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) m.tiles[m.idx(x, y, z)] = z === 0 ? Tile.Open : Tile.Rock;
  m.version++;
  registerSystems(sim, { events: false, cava: false }); // sin las salas solas: la hoguera de abajo gastaría la leña
  grant(sim, ["hogueras"]);
  for (let a = 0; a < sim.agents.count; a++) sim.agents.pos[a] = m.idx(18 + a, 22, 0);
  sim.stock.stone = 50;
  sim.apply({ type: "hearth", x: 20, y: 20, z: 0 });
  stoneAgeOf(sim)!.hearthFuel[0] = 1_000_000;
  return sim;
}

describe("la despensa fresca y seca", () => {
  it("el evaluador dice lo que cumple y lo que le falta; húmeda o pegada al fuego conserva la mitad", () => {
    const sim = campo();
    const m = sim.map;
    grant(sim, ["hogueras", "almacen"]);
    const bien = evaluarSitio(sim, "estantes", m.idx(24, 20, 0));
    expect(bien.malas).toEqual([]);
    expect(bien.causas).toContain(SITIO2.despensaSeca);
    expect(bien.causas).toContain(SITIO2.despensaFresca(4));
    expect(evaluarSitio(sim, "estantes", m.idx(21, 21, 0)).malas).toContain(SITIO2.despensaCalor);
    m.setTile(m.idx(30, 30, 0), Tile.Water);
    expect(evaluarSitio(sim, "estantes", m.idx(31, 31, 0)).malas).toContain(SITIO2.despensaHumeda);
    // Lo bueno no puntúa: donde nada falla, el sitio no cambia lo que elegía la colonia.
    expect(bien.puntos).toBe(0);
    // El efecto: los estantes conservan la mitad junto al agua.
    const vi = vistaOf(sim)!;
    const e = vi.ponerCerca(OBJ_ESTANTES, 3, 6, true)!;
    expect(vi.conserva(100)).toBe(CONSERVA_DESPENSA);
    expect(vi.tarjetaEn(e.pos)!.texto).toContain("Sitio:");
    e.pos = m.idx(31, 31, 0);
    expect(vi.conserva(100)).toBe(Math.floor(CONSERVA_DESPENSA / 2));
    expect(sitioTarjeta(sim, OBJ_ESTANTES, e.pos)).toBe(SITIO2.tarjetaFalta(SITIO2.despensaHumeda));
  });
});

describe("el montón de leña", () => {
  it("aparece junto al fuego con lo guardado; mojado se pudre 1 cada 10 días y la tarjeta dice qué le falta", () => {
    const sim = campo(5);
    const sa = stoneAgeOf(sim)!;
    sa.fuel = 12;
    days(sim, 1);
    const vi = vistaOf(sim)!;
    const o = vi.objeto(OBJ_LENA)!;
    expect(o).toBeDefined();
    const d = hogueraA(sim, o.pos);
    expect(d).toBeGreaterThanOrEqual(2);
    expect(d).toBeLessThanOrEqual(3);
    expect(o.n).toBeGreaterThan(0);
    expect(vi.tarjetaEn(o.pos)!.texto).toContain(SITIO2.lenaSeca.toLowerCase());
    // Agua al lado: se moja.
    const m = sim.map;
    const w = m.idx(m.xOf(o.pos) + 1, m.yOf(o.pos), 0);
    m.setTile(w, Tile.Water);
    expect(vi.tarjetaEn(o.pos)!.texto).toContain(SITIO2.tarjetaFalta(SITIO2.lenaAgua));
    const antes = sa.fuel;
    days(sim, LENA_PUDRE_DIAS);
    expect(sa.fuel).toBe(antes - 1);
    expect(sim.log.some((l) => l === SITIO2.lenaPudre(1))).toBe(true);
  });
});

describe("las tumbas apartadas", () => {
  it("quien entierra lleva al difunto lejos del fuego y de las camas; el montículo queda allí; guardar a mitad del camino = no guardar", () => {
    const sim = campo(7, 4);
    const m = sim.map;
    const st = systemsState(sim)!;
    days(sim, 1);
    // Muere junto a la hoguera (donde comen).
    sim.agents.pos[0] = m.idx(21, 20, 0);
    const pid = sim.agents.nameId[0];
    kill(sim, st, 0, "una prueba");
    let llevan = false;
    let buf: ArrayBuffer | null = null;
    for (let t = 0; t < 2 * TICKS_PER_DAY && sim.agents.tier[0] !== Tier.Free; t++) {
      sim.step();
      if (!llevan && sitioOf(sim)!.lleva.length) {
        llevan = true;
        buf = saveSim(sim);
      }
    }
    expect(llevan).toBe(true);
    expect(sim.agents.tier[0]).toBe(Tier.Free);
    const vi = vistaOf(sim)!;
    const tumba = vi.objs.find((o) => o.t === OBJ_TUMBA)!;
    expect(tumba).toBeDefined();
    expect(tumba.p).toBe(pid);
    expect(hogueraA(sim, tumba.pos)).toBeGreaterThan(TUMBA_R);
    expect(evaluarSitio(sim, "tumba", tumba.pos, true).malas).toEqual([]);
    expect(vi.tarjetaEn(tumba.pos)!.texto).toContain(OBJETO.tumba.texto(sim.names[pid]));
    expect(sim.log.some((l) => l.includes("lleva a"))).toBe(true);
    // Guardar a mitad del camino y seguir da lo mismo.
    days(sim, 1);
    const b = loadSim(buf!);
    registerSystems(b, { events: false, cava: false });
    grant(b, ["hogueras"]);
    for (let t = 0; t < 2 * TICKS_PER_DAY && b.agents.tier[0] !== Tier.Free; t++) b.step();
    expect(b.agents.tier[0]).toBe(Tier.Free);
    while (b.tick < sim.tick) b.step();
    expect(stateHash(b)).toBe(stateHash(sim));
  }, 60_000);

  it("donde ya está apartado se entierra ahí mismo", () => {
    const sim = campo(9, 4);
    const m = sim.map;
    const st = systemsState(sim)!;
    sim.agents.pos[0] = m.idx(5, 5, 0);
    kill(sim, st, 0, "una prueba");
    for (let t = 0; t < 2 * TICKS_PER_DAY && sim.agents.tier[0] !== Tier.Free; t++) sim.step();
    expect(sitioOf(sim)!.llevados.size).toBe(0);
    expect(vistaOf(sim)!.objs.find((o) => o.t === OBJ_TUMBA)!.pos).toBe(m.idx(5, 5, 0));
    expect(sim.agents.tier[0]).toBe(Tier.Free);
  }, 60_000);

  it("quien duerme o come junto a las tumbas lo siente", () => {
    const sim = campo(11, 4);
    const m = sim.map;
    const vi = vistaOf(sim)!;
    // Un montículo justo donde comen (al lado del fuego): quien come ahí lo siente.
    (vi as unknown as { poner(t: number, pos: number, n: number, p: number): unknown }).poner(OBJ_TUMBA, m.idx(22, 22, 0), 0, -1);
    sim.agents.pos[1] = m.idx(21, 21, 0);
    sim.agents.activity[1] = Activity.Eating;
    sitioOf(sim)!.sentirTumbas();
    const reasons = (sim.people as People).card(sim.agents.nameId[1]).reasons.map((r) => r.label);
    expect(reasons.some((r) => r.includes("junto a las tumbas"))).toBe(true);
  });
});

describe("la hoguera que quedó en mal sitio", () => {
  it("con el agua al lado dos días, la proponen mover (Aceptar / No): aceptar la lleva a un sitio bueno; No calla un año", () => {
    const sim = campo(13, 4);
    const m = sim.map;
    const sa = stoneAgeOf(sim)!;
    const de = sa.hearthPos[0];
    m.setTile(m.idx(21, 20, 0), Tile.Water);
    let card = sim.cards.find((c) => c.source === "sitio:hoguera");
    for (let d = 0; d < HOGUERA_MALA_DIAS + 2 && !card; d++) {
      days(sim, 1);
      card = sim.cards.find((c) => c.source === "sitio:hoguera");
    }
    expect(card).toBeDefined();
    expect(card!.options).toEqual(HOGUERA_MOVER.opciones);
    expect(card!.cause).toContain(HOGUERA_MOVER.agua);
    const a = card!.lugar!;
    expect(evaluarSitio(sim, "hoguera", a).malas).toEqual([]);
    const buf = saveSim(sim);
    sim.apply({ type: "choose", card: card!.id, option: 0 });
    expect(sa.hearthPos[0]).toBe(a);
    expect(m.tiles[de]).toBe(Tile.Open);
    expect(m.tiles[a]).toBe(Tile.Hearth);
    days(sim, 1);
    const b = loadSim(buf);
    registerSystems(b, { events: false, cava: false });
    grant(b, ["hogueras"]);
    b.apply({ type: "choose", card: card!.id, option: 0 });
    days(b, 1);
    expect(stateHash(b)).toBe(stateHash(sim));
    // No: la hoguera se queda y no lo vuelven a pedir en un año.
    const c = campo(13, 4);
    c.map.setTile(c.map.idx(21, 20, 0), Tile.Water);
    days(c, HOGUERA_MALA_DIAS + 1);
    const k = c.cards.find((x) => x.source === "sitio:hoguera")!;
    c.apply({ type: "choose", card: k.id, option: 1 });
    expect(stoneAgeOf(c)!.hearthPos[0]).toBe(de);
    days(c, 5);
    expect(c.cards.some((x) => x.source === "sitio:hoguera" && x.id !== k.id)).toBe(false);
  }, 60_000);
});

describe("textos", () => {
  it("las causas caben en el límite", () => {
    const textos = [
      SITIO2.despensaHumeda, SITIO2.despensaCalor, SITIO2.despensaFresca(6), SITIO2.lenaAgua, SITIO2.lenaLluvia, SITIO2.tumbaCamas(12), SITIO2.tumbaFuego,
      SITIO2.tumbaAgua, HOGUERA_MOVER.causa(HOGUERA_MOVER.humo, 99), HOGUERA_MOVER.causa(HOGUERA_MOVER.agua, 99),
    ];
    for (const t of textos) expect(t.length).toBeLessThanOrEqual(LIMITES.causa);
  });
});
