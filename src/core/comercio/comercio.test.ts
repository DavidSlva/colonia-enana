/**
 * Fase 7c, tramo 0 ("Tratos"): la carta de trato, la voz, la reserva mínima, la lista Nunca, la cuenta de favores, el
 * hartazgo y la piedra del trato. "Lista cuando" (docs/diseno.md): ningún "¿Por qué?" miente, la quinta venta paga la
 * mitad o menos, guardar a mitad es igual a no guardar y el costo cumple la meta.
 */
import { describe, it, expect } from "vitest";
import { elaboracionOf } from "../elaboracion";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../calendar";
import { generateWorld, suggestSites, siteAt, worldOf, type Visitor } from "../world";
import { stoneAgeOf } from "../systems/stoneage";
import { Tile } from "../map";
import { comercioOf, COMERCIO_BLOB, SOCIAL, type Comercio, type Propuesta } from ".";
import { aplicar, pideDe, meta } from "./valor";
import {
  Cat,
  CATS,
  NUM_CATS,
  LE_FALTA,
  TIENE,
  SOBRA_PAGAN,
  SOBRA_TRAEN,
  DISTANCIA_POR_DIA,
  GUSTO_MIN,
  COMIDA_AÑO_DIAS,
  RESERVA_COMIDA_DIAS,
} from "../../content/comercio";

function game(seed = 31, w = 48) {
  const world = generateWorld(seed);
  const s = suggestSites(world)[0];
  const sim = new Sim({ w, h: w, d: 4, seed, colonists: 7, site: siteAt(world, s.x, s.y) });
  registerSystems(sim);
  return { sim, mod: worldOf(sim)!, co: comercioOf(sim)! };
}

/** Clanes vivos de más cerca a más lejos. */
function clanes(co: Comercio): number[] {
  const w = co.world;
  return w.world.clans.filter((c) => !w.gone[c.id]).sort((a, b) => w.distance(a) - w.distance(b) || a.id - b.id).map((c) => c.id);
}

/** Llega una visita de comerciantes del clan `c` ya (sin esperar la estación). */
function visita(sim: Sim, co: Comercio, c: number, n = 4): Visitor {
  const v: Visitor = { c, k: 0, n, a: sim.tick, l: sim.tick + 4 * TICKS_PER_DAY, card: -1, o: [0, 0, 0, 0] };
  co.world.visitors.push(v);
  v.card = co.llegan(v, co.world.world.clans[c], 4, "las tierras de al lado");
  return v;
}

/** Almacén a mano: todo lo que no se dice queda justo en su reserva (nada apartado). */
function almacen(sim: Sim, co: Comercio, sobra: Partial<Record<Cat, number>>): void {
  const sa = stoneAgeOf(sim)!;
  for (let k = 0; k < 3; k++) {
    const ex = co.fuente.existencias();
    for (const e of ex) {
      const n = e.reserva + (sobra[e.cat] ?? 0);
      if (e.cat === Cat.Comida) sim.stock.food = n;
      else if (e.cat === Cat.Piedra) sim.stock.stone = n;
      else if (e.cat === Cat.Mena) sim.stock.ore = n;
      else if (e.cat === Cat.Cuero) sa.hide = n;
      else if (e.cat === Cat.Hueso) sa.bone = n;
      else if (e.cat === Cat.Combustible) sa.fuel = n;
      else {
        // Fase 6g: las herramientas son piezas en la repisa (src/core/elaboracion).
        const el = elaboracionOf(sim)!;
        while (el.herramientasGuardadas() < n) el.ponerHerramientas(1);
        if (el.herramientasGuardadas() > n) el.sacarHerramientas(el.herramientasGuardadas() - n);
      }
    }
  }
}

/**
 * "Ningún ¿Por qué? miente": cada cláusula se vuelve a calcular desde el estado (la tierra del clan, su cultura, los
 * lotes que ya se le dieron, los días de camino, la voz y la cuenta), cada texto dice ese número, los totales cierran,
 * lo que se da sale de lo apartado (nunca de la reserva ni de la lista Nunca) y la línea de lo que cambia es cierta.
 */
function verificar(sim: Sim, co: Comercio, card: number): number {
  const tr = co.tratos.find((t) => t.card === card)!;
  const w = co.world;
  const clan = w.world.clans[tr.c];
  const bioma = w.world.biome[clan.y * w.world.w + clan.x];
  const dias = w.distance(clan);
  let lineas = 0;
  // La voz es quien más sabe tratar y su nivel es el de verdad.
  const voz = co.voz()!;
  expect(tr.voz).toBe(voz.person);
  expect(tr.nivel).toBe(sim.people!.skillLevel(voz.person, SOCIAL));
  const ex = co.fuente.existencias();
  for (let k = 0; k < tr.props.length; k++) {
    const p: Propuesta | null = tr.props[k];
    if (!p) continue;
    expect(p.damos.length).toBeLessThanOrEqual(4);
    expect(p.recibimos.length).toBeLessThanOrEqual(4);
    // Lo que piden: misma cuenta desde la confianza, la cuenta de favores y la voz.
    expect(p.pide).toEqual(pideDe(w.relation[tr.c], co.fav[tr.c], tr.nivel, p.t === 2));
    expect(p.D).toBe(p.damos.reduce((s, l) => s + l.v, 0));
    expect(p.R).toBe(p.recibimos.reduce((s, l) => s + l.v, 0));
    expect(p.D * 100).toBeGreaterThanOrEqual(p.R * meta(p.pide));
    const antes = new Map<Cat, number>();
    for (const l of p.damos) {
      lineas++;
      expect(aplicar(l.cl)).toBe(l.v);
      expect(l.cl[0]).toEqual({ k: "base", p: l.n * CATS[l.cat].valor });
      const falta = LE_FALTA[bioma].find((e) => e[0] === l.cat);
      const esc = l.cl.find((c) => c.k === "escasez" || c.k === "sobra");
      if (falta) expect(esc).toEqual({ k: "escasez", p: falta[1] });
      else if (TIENE[bioma].includes(l.cat)) expect(esc).toEqual({ k: "sobra", p: SOBRA_PAGAN });
      else expect(esc).toBeUndefined();
      const g = l.cl.find((c) => c.k === "gusto");
      const gid = l.cat === Cat.Herramienta ? 7 : l.cat === Cat.Mena ? 6 : l.cat === Cat.Cuero || l.cat === Cat.Hueso ? 8 : -1;
      const gv = gid >= 0 ? clan.values[gid] : 0;
      if (gid < 0 || Math.abs(gv) < GUSTO_MIN || (gid === 8 && gv < 0)) expect(g).toBeUndefined();
      else expect(g).toEqual({ k: "gusto", p: gid === 8 ? 100 - gv : 100 + gv, n: gid });
      const h = co.hz[tr.c * NUM_CATS + l.cat];
      const m = antes.get(l.cat) ?? 0;
      const hz = l.cl.find((c) => c.k === "hartazgo");
      if (h + m === 0) expect(hz).toBeUndefined();
      else expect(hz).toEqual({ k: "hartazgo", p: Math.max(25, 100 - 15 * (h + m)), n: h, m });
      antes.set(l.cat, m + 1);
      expect(l.n).toBe(CATS[l.cat].lote);
    }
    for (const l of p.recibimos) {
      lineas++;
      expect(aplicar(l.cl)).toBe(l.v);
      expect(TIENE[bioma]).toContain(l.cat);
      expect(l.cl).toEqual([{ k: "base", p: l.n * CATS[l.cat].valor }, { k: "sobra", p: SOBRA_TRAEN }, ...(dias > 0 ? [{ k: "distancia", p: 100 + DISTANCIA_POR_DIA * dias, n: dias }] : [])]);
      expect(p.damos.some((d) => d.cat === l.cat)).toBe(false);
    }
    // Lo que se da sale de lo apartado: la reserva no baja y lo que está en Nunca no entra.
    for (const [cat, lotes] of antes) {
      const e = ex.find((q) => q.cat === cat)!;
      expect(e.tiene - lotes * CATS[cat].lote).toBeGreaterThanOrEqual(e.reserva);
      expect(co.nunca & (1 << cat)).toBe(0);
    }
    // La comida tiene topes por propuesta.
    expect(p.damos.filter((l) => l.cat === Cat.Comida).length).toBeLessThanOrEqual(2);
    expect(p.recibimos.filter((l) => l.cat === Cat.Comida).reduce((s, l) => s + l.n, 0)).toBeLessThanOrEqual(CATS[Cat.Comida].lote);
    // La vista dice esos números (la que está a la vista: se rota con "Otra propuesta").
    tr.k = k;
    const v = co.vista(card)!;
    expect(v.D).toBe(p.D);
    for (const [i, l] of [...p.damos, ...p.recibimos].entries()) {
      const lv = [...v.damos, ...v.recibimos][i];
      expect(lv.porque.length).toBe(l.cl.length + 1);
      expect(lv.porque[0]).toContain(`: ${l.cl[0].p} (`);
      for (let j = 1; j < l.cl.length; j++) {
        const c = l.cl[j];
        const t = lv.porque[j];
        if (c.k === "escasez" || c.k === "sobra") expect(t).toContain(`×${(c.p / 100).toLocaleString("es", { maximumFractionDigits: 2 })}`);
        else expect(t).toContain(`${c.p >= 100 ? "+" : "−"}${Math.abs(100 - c.p)} %`);
        if (c.k === "hartazgo" && c.n) expect(t).toContain(`Ya les dimos ${c.n} lote`);
        if (c.k === "hartazgo" && c.m) expect(t).toContain(`${c.m} lote${c.m === 1 ? "" : "s"}`);
        if (c.k === "distancia") expect(t).toContain(`${c.n} día`);
      }
      expect(lv.porque[lv.porque.length - 1]).toBe(`= ${l.v}`);
    }
    const bocas = Math.max(1, sim.agents.alive);
    const comida = ex.find((e) => e.cat === Cat.Comida)!.tiene;
    const dc = p.damos.filter((l) => l.cat === Cat.Comida).reduce((s, l) => s + l.n, 0);
    const rc = p.recibimos.filter((l) => l.cat === Cat.Comida).reduce((s, l) => s + l.n, 0);
    if (sim.saber?.unlocked("conteo") ?? true) expect(v.efecto).toContain(`nos quedan ${Math.floor((comida - dc + rc) / bocas)} días de comida`);
    expect(v.ratio).toBe(Math.floor((p.D * 100) / p.R));
  }
  return lineas;
}

describe("la carta de trato", () => {
  it("llegan comerciantes: carta con tres propuestas, voz del trato y la piedra levantada", () => {
    const { sim, co } = game(31);
    almacen(sim, co, { [Cat.Piedra]: 60, [Cat.Combustible]: 30, [Cat.Herramienta]: 2 });
    const c = clanes(co)[0];
    const v = visita(sim, co, c);
    const card = sim.cards.find((k) => k.id === v.card)!;
    expect(card.options).toEqual(["No por ahora", "Aceptar"]);
    expect(card.source).toBe("mundo:comerciantes");
    expect(card.personId).toBe(co.voz()!.person);
    const view = co.vista(v.card)!;
    expect(view.damos.length).toBeGreaterThan(0);
    expect(view.recibimos.length).toBeGreaterThan(0);
    expect(view.primera).toBeDefined();
    expect(co.piedra?.estado).toBe(1);
    expect(sim.log.join("\n")).toContain("levantó la piedra del trato");
  });

  it("aceptar mueve lo que dice la carta, sube la confianza, lleva la cuenta y cansa lo dado", () => {
    const { sim, co, mod } = game(8);
    almacen(sim, co, { [Cat.Piedra]: 60, [Cat.Combustible]: 30, [Cat.Herramienta]: 2 });
    const c = clanes(co)[0];
    const reg0 = co.fav[c];
    const v = visita(sim, co, c);
    // La bienvenida (un lote chico) ya está en la cuenta.
    const favBienvenida = co.fav[c];
    expect(favBienvenida).toBeGreaterThan(reg0);
    const tr = co.tratos.find((t) => t.card === v.card)!;
    const p = tr.props[tr.k]!;
    const ex0 = new Map(co.fuente.existencias().map((e) => [e.cat, e.tiene]));
    const rel = mod.relation[c];
    sim.apply({ type: "choose", card: v.card, option: 1 });
    const ex1 = new Map(co.fuente.existencias().map((e) => [e.cat, e.tiene]));
    for (let cat = 0; cat < NUM_CATS; cat++) {
      const d = p.damos.filter((l) => l.cat === cat).reduce((s, l) => s + l.n, 0);
      const r = p.recibimos.filter((l) => l.cat === cat).reduce((s, l) => s + l.n, 0);
      if (ex0.has(cat as Cat)) expect(ex1.get(cat as Cat)).toBe(ex0.get(cat as Cat)! - d + r);
    }
    expect(mod.relation[c]).toBe(Math.min(100, rel + 3));
    expect(co.fav[c]).toBe(favBienvenida + p.D - p.R);
    expect(mod.trades[c]).toBe(1);
    for (const l of p.damos) expect(co.hz[c * NUM_CATS + l.cat]).toBeGreaterThan(0);
    expect(sim.log.join("\n")).toContain("cerró trato con los");
    expect(sim.cards.some((k) => k.id === v.card)).toBe(false);
  });

  it("Otra propuesta rota entre las armadas; No por ahora no mueve nada", () => {
    const { sim, co } = game(5);
    almacen(sim, co, { [Cat.Piedra]: 80, [Cat.Combustible]: 40, [Cat.Herramienta]: 3, [Cat.Mena]: 12 });
    const v = visita(sim, co, clanes(co)[0]);
    const v0 = co.vista(v.card)!;
    sim.apply({ type: "trato", act: "otra", card: v.card });
    const v1 = co.vista(v.card)!;
    if (v0.opciones > 1) expect(v1.k).not.toBe(v0.k);
    const stock = { ...sim.stock };
    sim.apply({ type: "choose", card: v.card, option: 0 });
    expect(sim.stock).toEqual(stock);
    // Mientras siguen acampados se puede tratar otra vez desde la piedra.
    sim.apply({ type: "trato", act: "nueva", clan: v.c });
    expect(v.card).toBeGreaterThan(0);
    expect(co.vista(v.card)).not.toBeNull();
  });

  it("ningún «¿Por qué?» miente (muchas visitas, tres propuestas, almacenes y clanes distintos)", () => {
    let lineas = 0;
    for (const seed of [31, 8, 5, 12, 2026, 7]) {
      const { sim, co } = game(seed);
      const ids = clanes(co).slice(0, 4);
      for (let k = 0; k < 8; k++) {
        const r = (seed * 31 + k * 17) % 97;
        almacen(sim, co, {
          [Cat.Piedra]: (r % 5) * 15,
          [Cat.Combustible]: (r % 3) * 20,
          [Cat.Herramienta]: r % 4,
          [Cat.Mena]: (r % 6) * 4,
          [Cat.Cuero]: (r % 4) * 2,
          [Cat.Hueso]: (r % 3) * 4,
          [Cat.Comida]: (r % 2) * 40 - (k === 3 ? 60 : 0),
        });
        if (k === 5) sim.apply({ type: "trato", act: "nunca", cat: Cat.Piedra, on: true });
        if (k === 6) sim.apply({ type: "trato", act: "nunca", cat: Cat.Piedra, on: false });
        // La voz cambia de nivel entre visitas (cada trato le enseña).
        const v = visita(sim, co, ids[k % ids.length], 2 + (k % 3));
        if (sim.cards.find((q) => q.id === v.card)?.options.length) {
          lineas += verificar(sim, co, v.card);
          sim.apply({ type: "choose", card: v.card, option: k % 3 === 2 ? 0 : 1 });
        }
        co.world.visitors = co.world.visitors.filter((q) => q !== v);
      }
    }
    expect(lineas).toBeGreaterThan(200);
  }, 60_000);

  it("lo que está en Nunca no entra en ninguna propuesta, ni en una carta ya abierta", () => {
    const { sim, co } = game(12);
    almacen(sim, co, { [Cat.Piedra]: 200 });
    const v = visita(sim, co, clanes(co)[0]);
    const tr = co.tratos.find((t) => t.card === v.card)!;
    expect(tr.props.some((p) => p?.damos.some((l) => l.cat === Cat.Piedra))).toBe(true);
    sim.apply({ type: "trato", act: "nunca", cat: Cat.Piedra, on: true });
    expect(tr.props.some((p) => p?.damos.some((l) => l.cat === Cat.Piedra))).toBe(false);
    expect(co.slow().reservas.find((r) => r.cat === Cat.Piedra)!.apartado).toBe(0);
  });

  it("sin nada apartado no hay propuesta: la carta lo dice y no tiene botones de trato", () => {
    const { sim, co } = game(12);
    almacen(sim, co, {});
    const v = visita(sim, co, clanes(co)[0]);
    const card = sim.cards.find((k) => k.id === v.card)!;
    expect(card.options.length).toBe(0);
    expect(card.text).toContain("no hay nada que les sirva");
  });
});

describe("hartazgo: vender lo mismo cansa", () => {
  it("la quinta venta de lo mismo al mismo clan paga la mitad o menos que la primera", () => {
    const { sim, co } = game(31);
    const c = clanes(co)[0];
    const valores: number[] = [];
    for (let k = 0; k < 6 && valores.length < 5; k++) {
      almacen(sim, co, { [Cat.Piedra]: 300 });
      const v = visita(sim, co, c);
      const tr = co.tratos.find((t) => t.card === v.card);
      const p = tr?.props[tr.k];
      if (p) for (const l of p.damos) if (l.cat === Cat.Piedra) valores.push(l.v);
      sim.apply({ type: "choose", card: v.card, option: 1 });
      co.world.visitors = co.world.visitors.filter((q) => q !== v);
    }
    expect(valores.length).toBeGreaterThanOrEqual(5);
    expect(valores[4] * 2).toBeLessThanOrEqual(valores[0]);
    for (let i = 1; i < valores.length; i++) expect(valores[i]).toBeLessThanOrEqual(valores[i - 1]);
  });

  it("se recupera un lote cada 10 días", () => {
    const { sim, co } = game(31);
    co.hz[2 * NUM_CATS + Cat.Piedra] = 3;
    for (let t = 0; t < 10 * TICKS_PER_DAY; t++) sim.step();
    expect(co.hz[2 * NUM_CATS + Cat.Piedra]).toBe(2);
  });
});

describe("cuenta de favores y confianza", () => {
  it("entre amigos la cuenta se acerca a cero cada estación; con extraños, no", () => {
    const { sim, co, mod } = game(31);
    mod.relation[0] = 60;
    mod.relation[1] = -40;
    co.fav[0] = 100;
    co.fav[1] = 100;
    for (let t = 0; t < 15 * TICKS_PER_DAY + 10; t++) sim.step();
    expect(co.fav[0]).toBeLessThan(100);
    expect(co.fav[1]).toBe(100);
    expect(co.cuentaDe(1)).toContain("nos deben un favor grande");
  });

  it("lo que piden baja con la voz hábil, la amistad y un favor que nos deben", () => {
    expect(meta(pideDe(0, 0, 0, false))).toBe(110);
    expect(meta(pideDe(0, 0, 5, false))).toBe(100);
    expect(meta(pideDe(60, 30, 10, false))).toBe(85);
    expect(meta(pideDe(-40, -30, 0, false))).toBe(125);
    expect(meta(pideDe(0, 0, 0, true))).toBe(125);
  });
});

describe("comida con topes (cimiento 20)", () => {
  it("lo que entra por tratos en un año no pasa de 3 días por boca y nunca se da por debajo de la reserva", () => {
    const { sim, co } = game(8);
    const ids = clanes(co);
    for (let k = 0; k < 30; k++) {
      almacen(sim, co, { [Cat.Piedra]: 100, [Cat.Herramienta]: 4, [Cat.Combustible]: 40, [Cat.Comida]: k % 2 ? 50 : -30 });
      const v = visita(sim, co, ids[k % ids.length]);
      const reserva = co.fuente.existencias().find((e) => e.cat === Cat.Comida)!.reserva;
      const out0 = co.stats.comidaOut;
      sim.apply({ type: "choose", card: v.card, option: 1 });
      co.world.visitors = co.world.visitors.filter((q) => q !== v);
      expect(co.stats.comidaInAño).toBeLessThanOrEqual(Math.max(1, sim.agents.alive) * COMIDA_AÑO_DIAS);
      if (co.stats.comidaOut > out0) expect(sim.stock.food).toBeGreaterThanOrEqual(reserva);
      expect(reserva).toBeGreaterThanOrEqual(sim.agents.alive * RESERVA_COMIDA_DIAS);
    }
    expect(co.stats.comidaIn).toBeGreaterThan(0);
  });
});

describe("la piedra del trato", () => {
  it("se pone como fantasma cuando se acerca una visita, en suelo libre de la superficie", () => {
    const { sim, co, mod } = game(31, 64);
    for (let t = 0; t < 3 * TICKS_PER_YEAR && !co.piedra; t++) {
      sim.step();
      if (mod.nextVisit >= 0 && !co.piedra) {
        for (let k = 0; k < TICKS_PER_DAY; k++) sim.step();
        break;
      }
    }
    expect(co.piedra).not.toBeNull();
    const p = co.piedra!;
    if (!mod.visitors.length) expect(p.estado).toBe(0);
    expect(sim.map.zOf(p.pos)).toBe(0);
    expect(sim.map.tiles[p.pos]).toBe(Tile.Open);
  });

  it("Mover y No aquí", () => {
    const { sim, co } = game(31, 64);
    co.ponerFantasma();
    const p0 = co.piedra!.pos;
    sim.apply({ type: "trato", act: "noaqui" });
    expect(co.piedra!.pos).not.toBe(p0);
    const m = sim.map;
    expect(Math.max(Math.abs(m.xOf(co.piedra!.pos) - m.xOf(p0)), Math.abs(m.yOf(co.piedra!.pos) - m.yOf(p0)))).toBeGreaterThan(2);
    const to = co.buscarSitio();
    sim.apply({ type: "trato", act: "mover", to: m.idx(1, 1, 0) });
    expect(sim.log[0]).toContain("Ahí no puede ir");
    sim.apply({ type: "trato", act: "mover", to });
    expect(co.piedra!.pos).toBe(to);
  });
});

describe("guardar, cargar y costo", () => {
  it("guardar con una carta de trato abierta y seguir es igual a no guardar", () => {
    const { sim, co } = game(21);
    for (let t = 0; t < 2000; t++) sim.step();
    almacen(sim, co, { [Cat.Piedra]: 60, [Cat.Herramienta]: 2 });
    const v = visita(sim, co, clanes(co)[0]);
    co.hz[Cat.Combustible] = 2;
    co.fav[1] = -33;
    sim.apply({ type: "trato", act: "nunca", cat: Cat.Mena, on: true });
    const buf = saveSim(sim);
    const b = loadSim(buf);
    registerSystems(b);
    const c = loadSim(buf);
    registerSystems(c);
    const blob = (s: Sim) => Array.from(new Uint8Array(s.saveHooks.get(COMERCIO_BLOB)!()));
    expect(blob(b)).toEqual(blob(sim));
    expect(comercioOf(b)!.vista(v.card)).toEqual(co.vista(v.card));
    for (const s of [b, c]) s.apply({ type: "choose", card: v.card, option: 1 });
    for (let t = 0; t < TICKS_PER_DAY * 12; t++) {
      b.step();
      c.step();
    }
    expect(stateHash(b)).toBe(stateHash(c));
    expect(blob(b)).toEqual(blob(c));
  }, 60_000);

  it("una partida sin bloque de comercio carga y empieza de cero", () => {
    const { sim } = game(21);
    for (let t = 0; t < 500; t++) sim.step();
    sim.saveHooks.delete(COMERCIO_BLOB);
    const b = loadSim(saveSim(sim));
    registerSystems(b);
    const co = comercioOf(b)!;
    expect(co.piedra).toBeNull();
    expect(Array.from(co.fav).every((f) => f === 0)).toBe(true);
  });

  it("dos partidas iguales con tratos dan la misma huella", () => {
    const run = () => {
      const { sim } = game(21);
      for (let t = 0; t < TICKS_PER_YEAR; t++) {
        sim.step();
        if (t % 300 === 0) for (const c of sim.cards) if (c.source === "mundo:comerciantes" && c.options.length) sim.apply({ type: "choose", card: c.id, option: 1 });
      }
      return stateHash(sim);
    };
    expect(run()).toBe(run());
  }, 60_000);

  it("cuesta menos de 0,01 ms por tick de media (el día y las propuestas)", () => {
    const { sim, co } = game(31);
    almacen(sim, co, { [Cat.Piedra]: 80, [Cat.Combustible]: 40, [Cat.Herramienta]: 3 });
    const ids = clanes(co);
    const t0 = performance.now();
    const DIAS = 200;
    for (let d = 0; d < DIAS; d++) {
      co.run();
      if (d % 15 === 0) {
        const v = visita(sim, co, ids[d % ids.length]);
        co.vista(v.card);
        co.slow();
        sim.apply({ type: "choose", card: v.card, option: 1 });
        co.world.visitors = co.world.visitors.filter((q) => q !== v);
      }
    }
    const porTick = (performance.now() - t0) / (DIAS * TICKS_PER_DAY);
    console.log(`comercio: ${(porTick * 1000).toFixed(3)} µs por tick de media; bloque ${co.serialize().byteLength} bytes`);
    expect(porTick).toBeLessThan(0.01);
  });
});
