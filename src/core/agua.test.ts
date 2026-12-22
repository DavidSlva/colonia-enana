/**
 * Fase 6b, agua viva (systems/agua.ts; decisión "Agua viva" en docs/decisiones.md): cuencas con nivel, la sequía que
 * las baja, beber y sed ligera, la pesca, el guardado y el costo.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "./sim";
import { Tile } from "./map";
import { Tier, Activity } from "./agents";
import { registerSystems, systemsState } from "./systems";
import {
  aguaOf,
  BasinKind,
  WaterState,
  FISH_BATCH_MAX,
  FISH_MIN_TILES,
  AGUA_BLOB,
  fishBatch,
  THIRST_DEATH_DAYS,
  THIRST_CARD_SOURCE,
} from "./systems/agua";
import { Mark } from "./map";
import { stateHash } from "./hash";
import { saveSim, loadSim } from "./save";
import { cronicaOf } from "./cronica";
import { TICKS_PER_DAY, TICKS_PER_SEASON } from "./calendar";
import { CONTRAST_SITES } from "./testing/lugares";
import { checkSaveResume } from "./testing/guardado";
import { newStrategy, strategyDay, answerThirst, type StrategyState } from "./testing/estrategia";
import type { SiteParams } from "./world/site";

const DESIERTO = CONTRAST_SITES.desierto;
const BOSQUE = CONTRAST_SITES.bosque;

/** Una charca de 3×3 en la superficie, lejos del campamento; devuelve su casilla central. */
function pond(sim: Sim, x = 6, y = 6): number {
  const m = sim.map;
  for (let yy = y - 1; yy <= y + 1; yy++) for (let xx = x - 1; xx <= x + 1; xx++) m.setTile(m.idx(xx, yy, 0), Tile.Water);
  return m.idx(x, y, 0);
}

function game(site: SiteParams, seed = 3, size = 40, colonists = 6): Sim {
  const sim = new Sim({ w: size, h: size, d: 3, seed, colonists, site });
  registerSystems(sim, { events: false });
  return sim;
}

/** Corre `days` pasadas del día del agua, adelantando el calendario sin simular lo demás (rápido y aislado). */
function waterDays(sim: Sim, days: number): void {
  const aq = aguaOf(sim)!;
  for (let d = 0; d < days; d++) {
    sim.tick += TICKS_PER_DAY;
    aq.day();
  }
}

describe("cuencas", () => {
  it("agrupa el agua del mapa en cuencas con nivel, llenas al empezar, y sabe su clase", () => {
    const sim = game(CONTRAST_SITES.selva, 5, 64);
    const aq = aguaOf(sim)!;
    aq.ensure();
    expect(aq.n).toBeGreaterThan(1);
    const kinds = new Set(Array.from(aq.kind));
    expect(kinds.has(BasinKind.Rio)).toBe(true); // la selva tiene río
    for (let b = 0; b < aq.n; b++) {
      expect(aq.level[b]).toBe(aq.cap[b]);
      expect(aq.dry[b]).toBe(0);
    }
    // Cada casilla de agua tiene su cuenca; las demás, ninguna.
    const m = sim.map;
    for (let i = 0; i < m.size; i++) expect(aq.basinOf[i] > 0).toBe(m.tiles[i] === Tile.Water);
  });

  it("el índice se rehace solo cuando cambia el agua, y la cuenca nueva hereda el nivel", () => {
    const sim = game(BOSQUE);
    const aq = aguaOf(sim)!;
    const c = pond(sim);
    const b = aq.basinAt(c);
    expect(b).toBeGreaterThanOrEqual(0);
    aq.level[b] = Math.floor(aq.cap[b] / 2);
    const v = aq.version;
    aq.ensure();
    expect(aq.version).toBe(v); // nada cambió: no se rehace
    sim.map.setTile(sim.map.idx(8, 6, 0), Tile.Water); // la charca crece una casilla
    const b2 = aq.basinAt(c);
    expect(aq.version).toBeGreaterThan(v);
    expect(aq.tiles[b2]).toBe(10);
    expect(aq.level[b2]).toBe(Math.floor((9 * 1000) / 2)); // heredó lo que tenía, no se llenó sola
  });

  it("la sequía seca una charca en el desierto y no en el bosque", () => {
    const report: string[] = [];
    for (const [name, site] of [["desierto", DESIERTO], ["bosque", BOSQUE]] as const) {
      const sim = game(site);
      const aq = aguaOf(sim)!;
      const c = pond(sim);
      const b = aq.basinAt(c);
      let driedOn = -1;
      for (let d = 1; d <= 60; d++) {
        waterDays(sim, 1);
        if (driedOn < 0 && aq.dry[b]) driedOn = d;
      }
      report.push(`${name}: seca el día ${driedOn}, nivel al año ${aq.level[b]} de ${aq.cap[b]}`);
      if (name === "desierto") {
        // Se seca en el verano seco (días 16..30), no antes; y en otoño e invierno vuelve el agua.
        expect(driedOn).toBeGreaterThan(15);
        expect(driedOn).toBeLessThanOrEqual(30);
        expect(aq.stateAt(c)).not.toBe(WaterState.Dry);
      } else {
        expect(driedOn).toBe(-1);
        expect(aq.stateAt(c)).toBe(WaterState.Full);
      }
    }
    console.log(`[agua] ${report.join("; ")}`);
  });

  it("un huerto junto a una charca seca rinde como seco; con agua, entero", () => {
    const sim = game(DESIERTO);
    const aq = aguaOf(sim)!;
    const m = sim.map;
    const c = pond(sim);
    sim.stock.stone = 100;
    expect(sim.buildFarm(8, 6, 0)).toBe(true);
    const st = systemsState(sim)!;
    for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
    expect(st.farms).toBe(1);
    expect(st.farmsDry).toBe(0);
    expect(aq.farms[aq.basinAt(c)]).toBe(1); // riega de la charca
    // Se seca: al día siguiente el recuento lo da por seco.
    const b = aq.basinAt(c);
    aq.level[b] = 1;
    aq.lastLoss[b] = 0;
    sim.tick = Math.ceil(sim.tick / TICKS_PER_DAY) * TICKS_PER_DAY + TICKS_PER_SEASON; // verano
    for (let t = 0; t < 2 * TICKS_PER_DAY; t++) sim.step();
    expect(aq.dry[b]).toBe(1);
    expect(st.farmsDry).toBe(1);
    expect(aq.stateAt(m.idx(6, 6, 0))).toBe(WaterState.Dry);
    expect(aq.levelStates(0)[6 * m.w + 6]).toBe(WaterState.Dry);
  });
});

describe("beber y sed ligera", () => {
  it("en el bosque nadie tiene sed aunque no haya agua a mano; en el desierto avisa y la sed llega", () => {
    const forest = game(BOSQUE, 4, 32, 4);
    for (let t = 0; t < 3 * TICKS_PER_DAY; t++) forest.step();
    expect(forest.cards.some((c) => c.title === "Aquí no hay agua a mano")).toBe(false);
    expect(Array.from(aguaOf(forest)!.thirst).every((d) => d === 0)).toBe(true);

    const sim = game(DESIERTO, 4, 32, 4);
    const aq = aguaOf(sim)!;
    // Un agua cerrada bajo tierra, para que haya adónde cavar (sin agua en todo el mapa, nadie pasa sed).
    const m = sim.map;
    for (let i = m.w * m.h; i < m.size; i++) if (m.tiles[i] === Tile.Water) m.setTile(i, Tile.Rock);
    m.setTile(m.idx(3, 3, 1), Tile.Water);
    const cards: { title: string; text: string }[] = [];
    const add = sim.addCard.bind(sim);
    sim.addCard = (c) => {
      cards.push(c);
      return add(c);
    };
    for (let t = 0; t < 5 * TICKS_PER_DAY; t++) sim.step();
    const card = cards.find((c) => c.title === "Aquí no hay agua a mano");
    expect(card).toBeDefined();
    expect(card!.text).toContain("nivel −1");
    const thirst = Array.from(aq.thirst.subarray(0, sim.agents.count));
    expect(Math.max(...thirst)).toBeGreaterThanOrEqual(4);
    // Abrir la orilla junto a un enano: al día siguiente bebe y la sed se va.
    const a = 0;
    const p = sim.agents.pos[a];
    const x = m.xOf(p);
    const y = m.yOf(p);
    const nx = x + 1 < m.w ? x + 1 : x - 1;
    m.setTile(m.idx(nx, y, 0), Tile.Water);
    for (let t = 0; t < 2 * TICKS_PER_DAY; t++) sim.step();
    expect(aq.thirst[a]).toBe(0);
    expect(aq.drinkers[aq.basinAt(m.idx(nx, y, 0))]).toBeGreaterThan(0);
  });

  it("sin agua alcanzable y sin responder, la sed mata con causa (después de ~4 semanas)", () => {
    const sim = game(DESIERTO, 4, 32, 3);
    const m = sim.map;
    for (let i = m.w * m.h; i < m.size; i++) if (m.tiles[i] === Tile.Water) m.setTile(i, Tile.Rock);
    m.setTile(m.idx(3, 3, 1), Tile.Water);
    sim.stock.food = 500;
    let firstDeath = -1;
    for (let d = 0; d < 80 && firstDeath < 0; d++) {
      for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
      if (sim.agents.alive < 3) firstDeath = d + 1;
    }
    expect(firstDeath).toBeGreaterThanOrEqual(THIRST_DEATH_DAYS);
    expect(sim.log.some((l) => l.includes("murió de sed"))).toBe(true);
  });

  it("la carta ofrece abrir camino al agua: un toque marca el pasillo, lo cavan y beben; nadie muere", () => {
    const sim = game(DESIERTO, 4, 32, 3);
    const aq = aguaOf(sim)!;
    const m = sim.map;
    for (let i = m.w * m.h; i < m.size; i++) if (m.tiles[i] === Tile.Water) m.setTile(i, Tile.Rock);
    m.setTile(m.idx(3, 3, 1), Tile.Water);
    sim.stock.food = 500;
    for (let t = 0; t < 2 * TICKS_PER_DAY; t++) sim.step();
    const card = sim.cards.find((c) => c.source === THIRST_CARD_SOURCE);
    expect(card).toBeDefined();
    expect(card!.options[0]).toContain("Abrir camino");
    expect(card!.auto).toBe(1); // sin respuesta: "Ahora no"
    sim.apply({ type: "choose", card: card!.id, option: 0 });
    const marked = aq.route.length;
    expect(marked).toBeGreaterThan(0);
    expect(aq.routeActive()).toBe(true);
    let drank = -1;
    for (let d = 0; d < 60 && drank < 0; d++) {
      for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
      if (aq.drinkers.some((n) => n > 0)) drank = d;
    }
    console.log(`[agua] camino al agua: ${marked} casillas marcadas, ${drank + 1} días hasta beber`);
    expect(drank).toBeGreaterThanOrEqual(0);
    expect(sim.agents.alive).toBe(3);
  });

  it("con el camino marcado y en obra la sed no mata (solo ánimo); los sorbos de la comida la frenan", () => {
    const run = (guard: boolean, juice: number): { alive: number; worst: number } => {
      const sim = game(DESIERTO, 4, 32, 3);
      const aq = aguaOf(sim)!;
      const m = sim.map;
      for (let i = m.w * m.h; i < m.size; i++) if (m.tiles[i] === Tile.Water) m.setTile(i, Tile.Rock);
      m.setTile(m.idx(3, 3, 1), Tile.Water);
      // Una casilla marcada que nadie alcanza (roca cerrada en el fondo): la obra sigue abierta todo el tiempo.
      const deep = m.idx(20, 20, 2);
      if (guard) {
        sim.designate(20, 20, 20, 20, 2, Mark.Dig);
        aq.route = [deep];
      }
      let worst = 0;
      for (let d = 0; d < THIRST_DEATH_DAYS + 6; d++) {
        sim.stock.food = 500;
        aq.juice = juice;
        aq.day(); // solo la pasada del agua: sin moverse, nadie llega
        sim.tick += TICKS_PER_DAY;
        worst = Math.max(worst, ...Array.from(aq.thirst.subarray(0, sim.agents.count)));
      }
      return { alive: sim.agents.alive, worst };
    };
    const bare = run(false, 0);
    const guarded = run(true, 0);
    const sipping = run(false, 1000);
    expect(bare.alive).toBeLessThan(3);
    expect(guarded.alive).toBe(3);
    expect(guarded.worst).toBeGreaterThanOrEqual(THIRST_DEATH_DAYS - 1);
    expect(guarded.worst).toBeLessThan(THIRST_DEATH_DAYS + 3);
    expect(sipping.alive).toBe(3);
    expect(sipping.worst).toBeLessThanOrEqual(Math.ceil((THIRST_DEATH_DAYS + 6) / 2) + 1);
  });
});

describe("encerrados sin agua (2026-12-22)", () => {
  it("si los demás beben y uno quedó encerrado (un derrumbe tapó su nicho), cavan solos hacia él: no muere de sed", () => {
    const run = (): { alive: number; route: number; dist: number; said: boolean } => {
      const sim = game(DESIERTO, 4, 32, 3);
      const aq = aguaOf(sim)!;
      const m = sim.map;
      for (let i = m.w * m.h; i < m.size; i++) if (m.tiles[i] === Tile.Water) m.setTile(i, Tile.Rock);
      // Agua viva junto a los dos primeros (beben); el tercero, en un hueco cerrado del nivel −1.
      for (const a of [0, 1]) {
        const p = sim.agents.pos[a];
        const x = m.xOf(p);
        m.setTile(m.idx(x + 1 < m.w ? x + 1 : x - 1, m.yOf(p), 0), Tile.Water);
      }
      for (let y = 8; y <= 12; y++) for (let x = 8; x <= 12; x++) m.setTile(m.idx(x, y, 1), Tile.Rock);
      const said: string[] = [];
      const say = sim.say.bind(sim);
      sim.say = (t: string) => (said.push(t), say(t));
      const hole = m.idx(10, 10, 1);
      m.setTile(hole, Tile.Open);
      sim.agents.pos[2] = hole;
      m.version++;
      for (let d = 0; d < THIRST_DEATH_DAYS + 6; d++) {
        sim.stock.food = 500;
        sim.agents.pos[2] = hole; // sin moverse: nadie cava (solo la pasada del agua)
        aq.day();
        sim.tick += TICKS_PER_DAY;
      }
      const dist = aq.route.length ? Math.min(...aq.route.map((i) => Math.abs(m.xOf(i) - 10) + Math.abs(m.yOf(i) - 10) + Math.abs(m.zOf(i) - 1))) : -1;
      return { alive: sim.agents.alive, route: aq.route.length, dist, said: said.some((l) => l.includes("encerrado")) };
    };
    const r = run();
    expect(r.alive).toBe(3);
    expect(r.route).toBeGreaterThan(0);
    // El camino sale del encerrado (en su hueco o pegado a él: aquí, la escalera hacia el agua de arriba), no de los
    // que ya beben.
    expect(r.dist).toBeLessThanOrEqual(1);
    expect(r.said).toBe(true);
  });
});

describe("pesca", () => {
  it("un puesto pesca cuando falta comida, deja la mitad, y los peces se reponen", () => {
    const sim = game(BOSQUE, 6, 32, 4);
    const aq = aguaOf(sim)!;
    // Una charca grande, junto al campamento, para que lleguen.
    const m = sim.map;
    for (let y = 11; y <= 14; y++) for (let x = 10; x <= 14; x++) m.setTile(m.idx(x, y, 0), Tile.Water);
    const post = m.idx(12, 14, 0);
    const b = aq.basinAt(post);
    const max = aq.fishMax[b];
    expect(aq.tiles[b]).toBe(FISH_MIN_TILES);
    expect(max).toBe(40);
    sim.apply({ type: "fish", x: 12, y: 14, z: 0, on: true });
    expect(aq.posts).toContain(post);
    let fishFood = 0;
    for (let d = 0; d < 8; d++) {
      sim.stock.food = 0; // falta comida: se pesca
      const before = aq.fishStock;
      for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
      fishFood += Math.max(0, aq.fishStock - before);
    }
    console.log(`[agua] pesca: peces ${aq.fish[b]} de ${max}, comida pescada ~${fishFood}`);
    expect(aq.fish[b]).toBeLessThan(max);
    expect(aq.fish[b] * 2).toBeGreaterThanOrEqual(max - 2 * FISH_BATCH_MAX); // deja la mitad (± un viaje)
    expect(fishFood).toBeGreaterThan(0);
    // Sin puesto, se repone hasta el máximo.
    sim.apply({ type: "fish", x: 12, y: 14, z: 0, on: false });
    const low = aq.fish[b];
    for (let t = 0; t < 30 * TICKS_PER_DAY; t++) sim.step();
    expect(aq.fish[b]).toBeGreaterThan(low);
    expect(aq.fish[b]).toBe(max);
  });

  it("VIS6-11: la pesca más grande que se recuerda deja un hecho, como mucho uno por año, y se guarda", () => {
    const sim = game(BOSQUE, 6, 32, 4);
    const aq = aguaOf(sim)!;
    const m = sim.map;
    for (let y = 11; y <= 14; y++) for (let x = 10; x <= 14; x++) m.setTile(m.idx(x, y, 0), Tile.Water);
    const t = m.idx(12, 12, 0);
    const b = aq.basinAt(t);
    const peces = () => cronicaOf(sim)!.facts({ prefijo: "agua:pez", order: "cronologico" });
    aq.fish[b] = 1; // la primera pesca (1 pez) no es noticia
    aq.completeFish(t, 0);
    expect(peces().length).toBe(0);
    aq.fish[b] = aq.fishMax[b]; // una tanda mayor que todas: hecho
    aq.completeFish(t, 0);
    expect(peces().length).toBe(1);
    expect(peces()[0].text.text).toMatch(/pesca más grande/);
    expect(aq.pezMax).toBeGreaterThan(1);
    aq.pezMax = 2;
    aq.fish[b] = aq.fishMax[b]; // otra mayor el mismo año: sin hecho
    aq.completeFish(t, 0);
    expect(peces().length).toBe(1);
    const copia = loadSim(saveSim(sim));
    registerSystems(copia);
    expect(aguaOf(copia)!.pezMax).toBe(aq.pezMax);
    expect(aguaOf(copia)!.pezAnio).toBe(aq.pezAnio);
  });

  it("cada viaje trae menos cuando quedan pocos; una charca chica no tiene peces", () => {
    expect(fishBatch(40, 40)).toBe(FISH_BATCH_MAX);
    expect(fishBatch(20, 40)).toBe(3);
    expect(fishBatch(1, 40)).toBe(1);
    const sim = game(BOSQUE, 6, 32, 4);
    const aq = aguaOf(sim)!;
    const c = pond(sim); // 9 casillas
    const bc = aq.basinAt(c);
    expect(aq.fishMax[bc]).toBe(0);
    expect(aq.info(c)!.noFish).toContain("chica");
    // Una cuenca vaciada del todo vuelve (al menos un pez por día).
    const m = sim.map;
    for (let y = 20; y <= 23; y++) for (let x = 20; x <= 24; x++) m.setTile(m.idx(x, y, 0), Tile.Water);
    const b = aq.basinAt(m.idx(20, 20, 0));
    aq.fish[b] = 0;
    sim.tick = 0; // primavera: sin hielo
    waterDays(sim, 3);
    expect(aq.fish[b]).toBeGreaterThan(0);
  });

  it("en la estación helada no se bebe ni se pesca en la superficie", () => {
    const sim = game(BOSQUE, 6, 32, 4);
    const aq = aguaOf(sim)!;
    const m = sim.map;
    const p = sim.agents.pos[0];
    const nx = m.xOf(p) + 1;
    m.setTile(m.idx(nx, m.yOf(p), 0), Tile.Water);
    const b = aq.basinAt(m.idx(nx, m.yOf(p), 0));
    sim.tick = 0;
    waterDays(sim, 1);
    expect(aq.drinkers[b]).toBeGreaterThan(0);
    sim.tick = 3 * TICKS_PER_SEASON + 2 * TICKS_PER_DAY; // invierno: en el bosque hiela
    aq.day();
    expect(aq.drinkers[b]).toBe(0);
  });

  it("lo pescado se pudre rápido; una bolsa cerrada no tiene peces", () => {
    const sim = game(BOSQUE, 6, 32, 4);
    const aq = aguaOf(sim)!;
    sim.stock.food = 200;
    aq.fishStock = 100;
    waterDays(sim, 1);
    expect(aq.fishStock).toBeLessThan(90);
    expect(sim.stock.food).toBeLessThan(190);
    const m = sim.map;
    m.setTile(m.idx(20, 20, 1), Tile.Water);
    const info = aq.info(m.idx(20, 20, 1))!;
    expect(info.fish).toBeNull();
    expect(info.canFish).toBe(false);
    sim.apply({ type: "fish", x: 20, y: 20, z: 1, on: true });
    expect(aq.posts.length).toBe(0);
  });
});

describe("guardado y determinismo", () => {
  /** Desierto con charca, puesto de pesca y la estrategia adaptada. */
  function desertCase(ticks: number, saves: number[]) {
    return {
      sim: { w: 48, h: 48, d: 3, seed: 8, colonists: 6, site: DESIERTO },
      register: { events: false as const },
      setup: (sim: Sim) => {
        const m = sim.map;
        for (let y = 14; y <= 16; y++) for (let x = 12; x <= 15; x++) m.setTile(m.idx(x, y, 0), Tile.Water);
        sim.apply({ type: "fish", x: 13, y: 16, z: 0, on: true });
      },
      newState: () => newStrategy(true),
      daily: (sim: Sim, state: unknown) => {
        strategyDay(sim, state as StrategyState);
        if (sim.tick > 0 && sim.tick % (7 * TICKS_PER_DAY) === 0) sim.stock.food = Math.min(sim.stock.food, 10);
      },
      ticks,
      saves,
      every: 50,
    };
  }

  it("guardar a mitad y seguir = no guardar (cuencas, sed, pesca)", () => {
    const r = checkSaveResume(desertCase(TICKS_PER_SEASON + 3 * TICKS_PER_DAY, [TICKS_PER_DAY + 7, TICKS_PER_SEASON - 333]));
    expect(r.diverged).toBeNull();
    const aq = aguaOf(r.reference)!;
    expect(aq.n).toBeGreaterThan(0);
  }, 120_000);

  it("guardar a mitad y seguir = no guardar (sed, carta, camino al agua en obra, sorbos)", () => {
    const r = checkSaveResume({
      sim: { w: 40, h: 40, d: 3, seed: 11, colonists: 4, site: DESIERTO },
      register: { events: false as const },
      setup: (sim: Sim) => {
        const m = sim.map;
        for (let i = 0; i < m.size; i++) if (m.tiles[i] === Tile.Water) m.setTile(i, Tile.Rock);
        m.setTile(m.idx(4, 4, 2), Tile.Water);
      },
      newState: () => newStrategy(false),
      daily: (sim: Sim, state: unknown) => {
        strategyDay(sim, state as StrategyState);
        // Responde la segunda carta (la primera se deja ir: "Ahora no").
        if (sim.tick >= 12 * TICKS_PER_DAY) answerThirst(sim);
      },
      ticks: 22 * TICKS_PER_DAY,
      // La carta respondida sale el día 16 y el pasillo (3 casillas) se cava en el 17: se guarda con él en obra.
      saves: [3 * TICKS_PER_DAY + 11, 16 * TICKS_PER_DAY + 700, 17 * TICKS_PER_DAY + 101, 17 * TICKS_PER_DAY + 600],
      every: 50,
    });
    expect(r.diverged).toBeNull();
    const aq = aguaOf(r.reference)!;
    expect(r.reference.agents.alive).toBe(4);
    expect(Math.max(...Array.from(aq.thirst.subarray(0, 4)))).toBe(0); // ya beben
  }, 120_000);

  it("dos partidas iguales dan la misma huella y el mismo bloque del agua", () => {
    const run = () => {
      const sim = game(DESIERTO, 9, 40, 5);
      pond(sim, 30, 30);
      sim.apply({ type: "fish", x: 30, y: 30, z: 0, on: true });
      for (let t = 0; t < 20 * TICKS_PER_DAY; t++) sim.step();
      return sim;
    };
    const a = run();
    const b = run();
    expect(stateHash(a)).toBe(stateHash(b));
    expect(new Uint8Array(a.saveHooks.get(AGUA_BLOB)!())).toEqual(new Uint8Array(b.saveHooks.get(AGUA_BLOB)!()));
  }, 60_000);

  it("una partida vieja, sin bloque del agua, carga con las cuencas sembradas del mapa", () => {
    const sim = game(DESIERTO, 9, 40, 5);
    pond(sim, 30, 30);
    for (let t = 0; t < 3 * TICKS_PER_DAY; t++) sim.step();
    const n = aguaOf(sim)!.n;
    sim.saveHooks.delete(AGUA_BLOB);
    const back = loadSim(saveSim(sim));
    registerSystems(back, { events: false });
    const aq = aguaOf(back)!;
    aq.ensure();
    expect(aq.n).toBe(n);
    for (let b = 0; b < aq.n; b++) expect(aq.level[b]).toBe(aq.cap[b]);
    for (let t = 0; t < TICKS_PER_DAY; t++) back.step();
  });
});

describe("costo", () => {
  it("la pasada del día con 500 N0 y 10 000 N1 en 128×128×10", () => {
    const sim = new Sim({ w: 128, h: 128, d: 10, seed: 7, colonists: 0, site: CONTRAST_SITES.selva });
    const m = sim.map;
    for (let k = 0; k < 500; k++) {
      const i = m.idx(39 + (k % 25) * 2, 44 + Math.floor(k / 25) * 2, 0);
      m.tiles[i] = Tile.Open;
      sim.spawn(i);
    }
    for (let k = 0; k < 10_000; k++) {
      const i = m.idx(10 + (k % 100), 10 + Math.floor(k / 100), 0);
      if (m.tiles[i] !== Tile.Open) m.tiles[i] = Tile.Open;
      sim.spawn(i, Tier.Simple);
    }
    registerSystems(sim, { events: false });
    const aq = aguaOf(sim)!;
    const t0 = performance.now();
    aq.ensure();
    const build = performance.now() - t0;
    aq.day(); // calienta
    const N = 600;
    const t1 = performance.now();
    for (let d = 0; d < N; d++) {
      sim.tick += TICKS_PER_DAY;
      aq.day();
    }
    const perDay = (performance.now() - t1) / N;
    // Sin caché de orillas (como un día en que se excavó: la conectividad cambió).
    const t2 = performance.now();
    for (let d = 0; d < N; d++) {
      sim.tick += TICKS_PER_DAY;
      (aq as unknown as { compKey: string }).compKey = "";
      aq.day();
    }
    const perDayMiss = (performance.now() - t2) / N;
    let n0 = 0;
    for (let a = 0; a < sim.agents.count; a++) if (sim.agents.tier[a] === Tier.Detailed && sim.agents.activity[a] !== Activity.Dead) n0++;
    let water = 0;
    for (let i = 0; i < m.size; i++) if (m.tiles[i] === Tile.Water) water++;
    console.log(`[perf] agua: ${aq.n} cuencas, ${water} casillas de agua, ${n0} N0 + 10000 N1: índice ${build.toFixed(2)} ms una vez, pasada del día ${perDay.toFixed(3)} ms (${perDayMiss.toFixed(3)} ms si cambió el mapa)`);
    expect(perDay).toBeLessThan(2);
    expect(perDayMiss).toBeLessThan(3); // en escritorio da ~0,1 ms (ver docs/decisiones.md); holgado para CI
  }, 60_000);
});

describe("mirar el agua no cambia la partida (CIE6-02)", () => {
  it("leer farmBasin, info, levelStates y la huella en cada tick deja la partida igual a la que no se mira", () => {
    // Un sistema pone y quita agua a mitad de tick (después de las tajadas de los huertos). Antes, el índice de cuencas
    // se rehacía cuando alguien lo leía: la pantalla adelantaba la herencia de niveles y la partida mirada se apartaba.
    const make = () => {
      const sim = game(DESIERTO, 9);
      const c = pond(sim);
      sim.stock.stone = 100;
      sim.buildFarm(9, 6, 0);
      sim.buildFarm(10, 6, 0);
      const m = sim.map;
      const edge = m.idx(8, 6, 0);
      sim.addSystem({
        name: "charca-viva",
        period: 1,
        offset: 0,
        run: (s) => {
          const k = s.tick % 500;
          if (k === 137) s.map.setTile(edge, Tile.Water);
          else if (k === 311) s.map.setTile(edge, Tile.Open);
          else if (k === 420) s.map.setTile(m.idx(7, 5, 0), Tile.Open);
          else if (k === 421) s.map.setTile(m.idx(7, 5, 0), Tile.Water);
        },
      });
      return { sim, c, farm: m.idx(9, 6, 0) };
    };
    const a = make();
    const b = make();
    const aq = aguaOf(a.sim)!;
    for (let t = 0; t < 3000; t++) {
      a.sim.step();
      b.sim.step();
      // Solo la primera se mira en cada tick, como hace el worker al armar la foto y las tarjetas.
      aq.farmBasin(a.farm);
      aq.info(a.c);
      aq.levelStates(0);
      aq.fuenteAgua(a.farm);
      stateHash(a.sim);
    }
    expect(stateHash(a.sim)).toBe(stateHash(b.sim));
  });
});
