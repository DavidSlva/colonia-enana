/**
 * Fase 7c, tramo 0 ("Tratos"): la carta de trato, la voz, la reserva mínima, la lista Nunca, la cuenta de favores, el
 * hartazgo y la piedra del trato. "Lista cuando" (docs/diseno.md): ningún "¿Por qué?" miente, la quinta venta paga la
 * mitad o menos, guardar a mitad es igual a no guardar y el costo cumple la meta.
 */
import { describe, it, expect } from "vitest";
import { elaboracionOf, FL_AJENA, FL_PULIDA } from "../elaboracion";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../calendar";
import { generateWorld, suggestSites, siteAt, worldOf, type Visitor } from "../world";
import { stoneAgeOf } from "../systems/stoneage";
import { Tile } from "../map";
import { comercioOf, COMERCIO_BLOB, SOCIAL, mismaPieza, type Comercio, type Propuesta } from ".";
import { aplicar, pideDe, meta, bienDe, estacion } from "./valor";
import { GRADOS } from "../../content/formas";
import { NUM_SKILLS, People } from "../people/people";
import { ELDER_AGE } from "../people/life";
import { climateOf } from "../systems/clima";
import { Tier, Activity } from "../agents";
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
  MUDO_TRATOS,
  TRABAJO,
  materialValor,
  DESGASTE_VALOR,
  APRECIAN,
  TABUES,
  type Clausula,
} from "../../content/comercio";

/**
 * Una partida con el comercio. Salvo `mudo`, la colonia ya entiende la lengua de todos los clanes (el depósito mudo se
 * prueba aparte, en "tramo 1"): así las pruebas del tramo 0 siguen mirando el trato con palabras.
 */
function game(seed = 31, w = 48, mudo = false) {
  const world = generateWorld(seed);
  const s = suggestSites(world)[0];
  const sim = new Sim({ w, h: w, d: 4, seed, colonists: 7, site: siteAt(world, s.x, s.y) });
  registerSystems(sim);
  const co = comercioOf(sim)!;
  if (!mudo) co.mudos.fill(MUDO_TRATOS);
  return { sim, mod: worldOf(sim)!, co };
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
      else if (e.cat === Cat.Vasija) {
        // Tramo 1: las vasijas son pilas por grado; lo que sobra va como vasijas comunes.
        const el = elaboracionOf(sim)!;
        const r = el.vasijasPide(true) + (sobra[e.cat] ?? 0);
        el.vasijas.fill(0);
        el.vasijas[1] = r;
      } else {
        // Fase 6g: las herramientas son piezas en la repisa (src/core/elaboracion); tramo 1: se dan de a pieza, las
        // que pasan la reserva de su forma. Se ponen o se sacan hasta que lo apartado sea lo pedido.
        const el = elaboracionOf(sim)!;
        const quiere = sobra[e.cat] ?? 0;
        const libres = () => co.apartado(co.fuente.existencias().find((q) => q.cat === Cat.Herramienta)!);
        for (let g = 0; g < 200 && libres() < quiere; g++) el.ponerHerramientas(1);
        for (let g = 0; g < 200 && libres() > quiere; g++) {
          const pd = co.fuente.piezas!(Cat.Herramienta)!;
          const i = pd.pz.findIndex((_, j) => pd.max[pd.grupo[j]] > 0);
          if (i < 0 || !co.fuente.sacarPieza!(pd.pz[i])) break;
        }
      }
    }
  }
}

/**
 * Las cláusulas que tiene que tener una línea de lo que damos, calculadas aquí desde el estado (sin las funciones de
 * valor.ts): la pieza de verdad en la repisa (o la pila de vasijas), la crónica del autor, la lengua y la cultura del
 * clan, su tierra y lo que ya se le dio.
 */
function clausulasDamos(sim: Sim, co: Comercio, c: number, l: Propuesta["damos"][number], bioma: number, m: number): Clausula[] {
  const clan = co.world.world.clans[c];
  const out: Clausula[] = [];
  const z = l.pz;
  if (z) {
    const el = elaboracionOf(sim)!;
    if (z.cat === Cat.Vasija) {
      expect(el.vasijas[z.g]).toBeGreaterThan(0);
      const lote = el.lotes[z.g];
      if (lote.length) {
        expect(z.a).toBe(lote[lote.length - 3]);
        expect(z.m).toBe(lote[lote.length - 1]);
      }
    } else {
      // La pieza está en la repisa con esa firma y dice su desgaste, su autor y si es pulida o de afuera.
      let k = -1;
      for (let q = 0; q < el.n; q++) if (!(el.flags[q] & 128) && el.holder[q] < 0 && mismaPieza(el, q, z)) k = q;
      expect(k).toBeGreaterThanOrEqual(0);
      expect(el.tramo(k)).toBe(z.w);
      expect(el.autor[k]).toBe(z.a);
      expect(z.p).toBe(el.flags[k] & FL_PULIDA ? 1 : 0);
      expect(z.aj).toBe(el.flags[k] & FL_AJENA ? 1 : 0);
    }
    out.push({ k: "base", p: TRABAJO[z.f] });
    if (materialValor(z.m) !== 100) out.push({ k: "material", p: materialValor(z.m), n: z.m });
    if (GRADOS[z.g].valor !== 100) out.push({ k: "grado", p: GRADOS[z.g].valor, n: z.g });
    if (DESGASTE_VALOR[z.w] !== 100) out.push({ k: "desgaste", p: DESGASTE_VALOR[z.w], n: z.w });
    const fama = !z.aj && z.a >= 0 ? sim.cronica!.count({ person: z.a, minImportance: 2 }) : 0;
    if (fama > 0) out.push({ k: "autor", p: 100 + Math.min(50, 5 * fama), n: fama });
    if (!z.aj && clan.lang !== 0) out.push({ k: "lejos", p: 120 });
    if (!z.aj && clan.values[0] >= 15) out.push({ k: "tradicion", p: 100 - (clan.values[0] >> 1), n: clan.values[0] });
  } else {
    out.push({ k: "base", p: l.n * CATS[l.cat].valor });
    // Tramo 2: el precio de la estación (comida, leña y cuero) va justo después de lo que es.
    const e = estacion(l.cat, co.estacion());
    if (e) out.push(e);
  }
  const b = bienDe(l.cat, z);
  const ap = co.cultura(c).aprecian.find((i) => APRECIAN[i].toca(b));
  if (ap !== undefined) out.push({ k: "aprecian", p: 130, n: ap });
  const falta = LE_FALTA[bioma].find((e) => e[0] === l.cat);
  if (falta) out.push({ k: "escasez", p: falta[1] });
  else if (TIENE[bioma].includes(l.cat)) out.push({ k: "sobra", p: SOBRA_PAGAN });
  const gid = l.cat === Cat.Herramienta || l.cat === Cat.Vasija ? 7 : l.cat === Cat.Mena ? 6 : l.cat === Cat.Cuero || l.cat === Cat.Hueso ? 8 : -1;
  const gv = gid >= 0 ? clan.values[gid] : 0;
  if (!(gid < 0 || Math.abs(gv) < GUSTO_MIN || (gid === 8 && gv < 0))) out.push({ k: "gusto", p: gid === 8 ? 100 - gv : 100 + gv, n: gid });
  const h = co.hz[c * NUM_CATS + l.cat];
  if (h + m > 0) out.push({ k: "hartazgo", p: Math.max(25, 100 - 15 * (h + m)), n: h, m });
  return out;
}

/**
 * "Ningún ¿Por qué? miente": cada cláusula se vuelve a calcular desde el estado (la tierra del clan, su cultura, los
 * lotes que ya se le dieron, los días de camino, la voz y la cuenta), cada texto dice ese número, los totales cierran,
 * lo que se da sale de lo apartado (nunca de la reserva ni de la lista Nunca) y la línea de lo que cambia es cierta.
 */
let piezasVistas = 0;

/** Piezas propias variadas en la repisa (material, grado, autor, pulida, desgaste), según `r`. */
function piezasVarias(sim: Sim, r: number): void {
  const el = elaboracionOf(sim)!;
  const autor = sim.agents.nameId[r % sim.agents.count];
  const mats = [0, 1, 2, 11, 16];
  for (let j = 0; j < 3; j++) {
    const f = [0, 1, 2, 3, 5][(r + j) % 5];
    const k = el.ponerAjena(f, f === 5 ? 16 : mats[(r + j * 3) % mats.length], (r + j) % 5);
    el.flags[k] &= ~FL_AJENA;
    if ((r + j) % 4 === 0) el.flags[k] |= FL_PULIDA;
    el.autor[k] = (r + j) % 3 ? autor : -1;
    el.dur[k] = Math.max(1, Math.floor((el.max[k] * [100, 60, 30][(r + j) % 3]) / 100));
  }
}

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
    if (tr.mu) expect(p.pide).toEqual([{ k: "mudo", p: 110 }]);
    else expect(p.pide).toEqual(pideDe(w.relation[tr.c], co.fav[tr.c], tr.nivel, p.t === 2, co.agravioPide(tr.c)));
    expect(p.D).toBe(p.damos.reduce((s, l) => s + l.v, 0));
    expect(p.R).toBe(p.recibimos.reduce((s, l) => s + l.v, 0));
    expect(p.D * 100).toBeGreaterThanOrEqual(p.R * meta(p.pide));
    const antes = new Map<Cat, number>();
    for (const l of p.damos) {
      lineas++;
      if (l.pz) piezasVistas++;
      expect(aplicar(l.cl)).toBe(l.v);
      // Cada cláusula se vuelve a calcular desde el estado y la lista entera tiene que ser esa, en ese orden.
      const esperadas = clausulasDamos(sim, co, tr.c, l, bioma, antes.get(l.cat) ?? 0);
      expect(l.cl).toEqual(esperadas);
      // Un tabú que ya sabemos nunca entra.
      expect(co.tabuConocido(tr.c, l.cat, l.pz)).toBe(false);
      antes.set(l.cat, (antes.get(l.cat) ?? 0) + 1);
      expect(l.n).toBe(l.pz ? 1 : CATS[l.cat].lote);
    }
    for (const l of p.recibimos) {
      lineas++;
      expect(aplicar(l.cl)).toBe(l.v);
      expect(TIENE[bioma]).toContain(l.cat);
      const lo: Clausula[] = [];
      if (l.pz) {
        expect(l.pz.aj).toBe(1);
        expect(l.pz).toEqual(co.piezaDeAfuera(tr.c, l.cat));
        lo.push({ k: "base", p: l.n * TRABAJO[l.pz.f] });
        if (materialValor(l.pz.m) !== 100) lo.push({ k: "material", p: materialValor(l.pz.m), n: l.pz.m });
        if (GRADOS[l.pz.g].valor !== 100) lo.push({ k: "grado", p: GRADOS[l.pz.g].valor, n: l.pz.g });
      } else {
        lo.push({ k: "base", p: l.n * CATS[l.cat].valor });
        const e = estacion(l.cat, co.estacion());
        if (e) lo.push(e);
      }
      expect(l.cl).toEqual([...lo, { k: "sobra", p: SOBRA_TRAEN }, ...(dias > 0 ? [{ k: "distancia", p: 100 + DISTANCIA_POR_DIA * dias, n: dias }] : [])]);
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
        if (c.k === "escasez" || c.k === "sobra" || c.k === "material" || c.k === "grado" || c.k === "estacion") expect(t).toContain(`×${(c.p / 100).toLocaleString("es", { maximumFractionDigits: 2 })}`);
        else expect(t).toContain(`${c.p >= 100 ? "+" : "−"}${Math.abs(100 - c.p)} %`);
        if (c.k === "hartazgo" && c.n) expect(t).toContain(`Ya les dimos ${c.n} lote`);
        if (c.k === "hartazgo" && c.m) expect(t).toContain(`${c.m} lote${c.m === 1 ? "" : "s"}`);
        if (c.k === "distancia") expect(t).toContain(`${c.n} día`);
        if (c.k === "estacion") expect(t).toContain(["primavera", "verano", "otoño", "invierno"][c.n!]);
        if (c.k === "autor") expect(t).toContain(`${c.n} hecho`);
        if (c.k === "aprecian") expect(t).toContain(APRECIAN[c.n!].frase);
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
          [Cat.Vasija]: r % 3,
        });
        // Tramo 1: piezas propias de varios materiales, grados, autores y desgastes, y vasijas de sobra.
        piezasVarias(sim, r);
        if (k === 4) co.agraviar(ids[k % ids.length], "poco");
        if (k === 7) co.mudos[ids[k % ids.length]] = 0;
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
    expect(piezasVistas).toBeGreaterThan(20);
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

// ------------------------------------------------------------------ tramo 1 (con la 6g)

/** Hace que la voz del trato tenga como mucho (o al menos) ese nivel de Trato social. */
function nivelVoz(sim: Sim, co: Comercio, alto: boolean): void {
  const pp = sim.people!;
  const sk = (pp as unknown as { skill: Uint8Array }).skill;
  for (let i = 0; i < sim.agents.count; i++) {
    const p = sim.agents.nameId[i];
    if (alto) pp.addXp(p, SOCIAL, 200000);
    else sk[p * NUM_SKILLS + SOCIAL] = Math.min(sk[p * NUM_SKILLS + SOCIAL], 2);
  }
  if (!alto) expect(co.voz()!.nivel).toBeLessThan(5);
  else expect(co.voz()!.nivel).toBeGreaterThanOrEqual(5);
}

/** Un clan cercano sin piezas de afuera en juego: se le pone el tabú del hueso (y nada más) y se lo deja sin saber. */
function clanConTabuHueso(co: Comercio): number {
  const c = clanes(co)[0];
  co.cul[c * 4 + 2] = 0; // TABUES[0]: el hueso es de los muertos
  co.cul[c * 4 + 3] = -1;
  co.tab[c] = 0;
  return c;
}

describe("tramo 1: las piezas entran al trato", () => {
  it("una pieza propia se da con su valor por partes y sale de la repisa (y solo esa)", () => {
    const { sim, co } = game(31);
    almacen(sim, co, { [Cat.Herramienta]: 1, [Cat.Piedra]: 30 });
    const el = elaboracionOf(sim)!;
    // Un pico de obsidiana fino, pulido, de alguien de la colonia (los picos ya pasan su reserva: se puede dar).
    const k = el.ponerAjena(0, 1, 3);
    el.flags[k] = (el.flags[k] & ~FL_AJENA) | FL_PULIDA;
    el.autor[k] = sim.agents.nameId[0];
    const t0 = el.tick[k];
    const c = clanes(co)[0];
    // Pidiendo mucho, la voz pone primero lo que más vale: el pico de obsidiana.
    const { damos } = co.damosPara(c, 100000, co.fuente.existencias(), () => false);
    const l = damos.find((q) => q.pz?.m === 1)!;
    expect(l).toBeTruthy();
    expect(l.cl.map((q) => q.k).slice(0, 3)).toEqual(["base", "material", "grado"]);
    expect(l.cl.find((q) => q.k === "material")!.p).toBe(200);
    expect(l.cl.find((q) => q.k === "grado")!.p).toBe(250);
    expect(l.v).toBe(aplicar(l.cl));
    // La carta: se pone esa pieza sola en lo que damos y se acepta.
    const v = visita(sim, co, c);
    const tr = co.tratos.find((t) => t.card === v.card)!;
    const p0 = tr.props[tr.k]!;
    tr.props[tr.k] = { ...p0, damos: [l], D: l.v };
    const vista = co.vista(v.card)!;
    expect(vista.damos[0].texto).toContain("obsidiana");
    expect(vista.damos[0].texto).toContain(`de ${sim.names[el.autor[k]].split(" ")[0]}`);
    expect(vista.damos[0].porque.join(" ")).toContain("la piedra que mejor corta");
    const antes = el.herramientasGuardadas();
    const recib = p0.recibimos.filter((q) => q.cat === Cat.Herramienta).reduce((s, q) => s + q.n, 0);
    sim.apply({ type: "choose", card: v.card, option: 1 });
    let sigue = false;
    for (let q = 0; q < el.n; q++) if (!(el.flags[q] & 128) && el.tick[q] === t0 && el.mat[q] === 1 && el.grado[q] === 3) sigue = true;
    expect(sigue).toBe(false);
    expect(el.herramientasGuardadas()).toBe(antes - 1 + recib);
  });

  it("lo que traen de afuera es una pieza ajena con su origen en la tarjeta de la pieza", () => {
    const { sim, co } = game(31);
    almacen(sim, co, { [Cat.Piedra]: 200, [Cat.Combustible]: 60 });
    const c = clanes(co)[0];
    // Su tierra es de montaña: traen herramientas (de cuarcita, de su mano).
    (co as unknown as { bioma: (c: number) => number }).bioma = () => 5;
    const el = elaboracionOf(sim)!;
    el.vaciar(); // nos faltan herramientas: es lo primero que piden traer
    const v = visita(sim, co, c);
    const tr = co.tratos.find((t) => t.card === v.card)!;
    const k0 = tr.props.findIndex((q) => q?.recibimos.some((l) => l.cat === Cat.Herramienta));
    expect(k0).toBeGreaterThanOrEqual(0);
    tr.k = k0;
    const l = tr.props[k0]!.recibimos.find((q) => q.cat === Cat.Herramienta)!;
    expect(l.pz!.m).toBe(2); // cuarcita
    sim.apply({ type: "choose", card: v.card, option: 1 });
    let k = -1;
    for (let q = 0; q < el.n; q++) if (!(el.flags[q] & 128) && el.flags[q] & FL_AJENA && el.mat[q] === 2) k = q;
    expect(k).toBeGreaterThanOrEqual(0);
    const pv = el.piezaVista(k)!;
    expect(pv.hecho).toContain(`los ${co.world.world.clans[c].name}`);
    // La primera vez que alguien la usa queda en la crónica.
    el.holder[k] = 0;
    el.mano[0] = k;
    co.run();
    expect(sim.cronica!.facts({ limit: 50 }).some((h) => JSON.stringify(h).includes("lo primero hecho afuera"))).toBe(true);
  });
});

describe("tramo 1: gustos y tabúes", () => {
  it("cada clan tiene dos cosas que aprecia y de 0 a 2 tabúes, fijos por la semilla y sin chocar", () => {
    for (const seed of [31, 8, 5, 2026]) {
      const a = game(seed).co;
      const b = game(seed).co;
      expect(Array.from(a.cul)).toEqual(Array.from(b.cul));
      for (let c = 0; c < a.world.world.clans.length; c++) {
        const cul = a.cultura(c);
        expect(cul.aprecian.length).toBeLessThanOrEqual(2);
        expect(cul.tabues.length).toBeLessThanOrEqual(2);
        const ids = new Set(cul.tabues.map((t) => TABUES[t].id));
        for (const i of cul.aprecian) expect(ids.has(APRECIAN[i].id)).toBe(false);
      }
    }
  });

  it("un clan con tabú rechaza lo que debe: se van ofendidos, nada se mueve, queda un agravio y desde ahí se sabe", () => {
    const { sim, co, mod } = game(31);
    nivelVoz(sim, co, false);
    const c = clanConTabuHueso(co);
    almacen(sim, co, { [Cat.Hueso]: 40 });
    const v = visita(sim, co, c);
    const tr = co.tratos.find((t) => t.card === v.card)!;
    const k = tr.props.findIndex((p) => p?.damos.some((l) => l.cat === Cat.Hueso));
    expect(k).toBeGreaterThanOrEqual(0);
    tr.k = k;
    const bone = stoneAgeOf(sim)!.bone;
    const rel = mod.relation[c];
    sim.apply({ type: "choose", card: v.card, option: 1 });
    expect(stoneAgeOf(sim)!.bone).toBe(bone);
    expect(co.tab[c] & 1).toBe(1);
    expect(co.agr[c].map((a) => a.k)).toEqual(["tabu"]);
    expect(mod.relation[c]).toBeLessThan(rel);
    expect(v.l).toBeLessThanOrEqual(sim.tick + 1);
    expect(sim.cards.some((q) => q.title.includes("ofendidos") && q.options.length === 0)).toBe(true);
    expect(sim.log.join("\n")).toContain("el hueso es de los muertos");
    // La próxima vez el hueso no entra en ninguna propuesta, y lo que piden sube por el agravio.
    co.world.visitors = [];
    const v2 = visita(sim, co, c);
    const tr2 = co.tratos.find((t) => t.card === v2.card);
    for (const p of tr2?.props ?? []) {
      expect(p?.damos.some((l) => l.cat === Cat.Hueso) ?? false).toBe(false);
      if (p) expect(p.pide.some((q) => q.k === "agravios")).toBe(true);
    }
    expect(co.fichaDe(c).tabues).toEqual([TABUES[0].frase]);
    expect(co.fichaDe(c).agravios[0]).toContain("rompimos su tabú");
  });

  it("una voz hábil nota el tabú antes de romperlo (y un migrante de ese clan lo cuenta)", () => {
    const { sim, co } = game(31);
    nivelVoz(sim, co, true);
    const c = clanConTabuHueso(co);
    almacen(sim, co, { [Cat.Hueso]: 40, [Cat.Piedra]: 40 });
    const v = visita(sim, co, c);
    const tr = co.tratos.find((t) => t.card === v.card)!;
    expect(co.tab[c] & 1).toBe(1);
    expect(tr.av).toContain("el hueso es de los muertos");
    expect(co.vista(v.card)!.aviso).toBe(tr.av);
    for (const p of tr.props) expect(p?.damos.some((l) => l.cat === Cat.Hueso) ?? false).toBe(false);
    // Con alguien del clan en la colonia, se sabe sin voz hábil.
    const b = game(31);
    nivelVoz(b.sim, b.co, false);
    const c2 = clanConTabuHueso(b.co);
    const p0 = b.sim.agents.nameId[1];
    b.sim.names[p0] = `${b.sim.names[p0].split(" ")[0]} ${b.co.world.world.clans[c2].name}`;
    almacen(b.sim, b.co, { [Cat.Hueso]: 40, [Cat.Piedra]: 40 });
    const v2 = visita(b.sim, b.co, c2);
    expect(b.co.tab[c2] & 1).toBe(1);
    expect(b.co.tratos.find((t) => t.card === v2.card)!.av).toContain("que vino de los");
  });
});

describe("tramo 1: agravios", () => {
  it("suben lo que piden (fuera del tope), pesan un cuarto menos cada año y con mucho peso cierran el trato", () => {
    const { sim, co } = game(31);
    const c = clanes(co)[0];
    co.agraviar(c, "tabu", "el hueso es de los muertos");
    const ag = co.agravioPide(c)!;
    expect(ag.p).toBe(15);
    const pide = pideDe(0, 0, 0, false, ag);
    expect(pide[pide.length - 1]).toEqual({ k: "agravios", p: 8, n: 1, x: "rompimos su tabú: el hueso es de los muertos", y: 1 });
    expect(meta(pide)).toBe(118);
    expect(meta(pideDe(-40, -30, 0, false, ag))).toBe(125 + 8);
    // Cerrado: con 45 de peso no quieren tratar.
    co.agraviar(c, "deuda");
    co.agraviar(c, "tabu", "x");
    almacen(sim, co, { [Cat.Piedra]: 60 });
    const v = visita(sim, co, c);
    const card = sim.cards.find((q) => q.id === v.card)!;
    expect(card.options.length).toBe(0);
    expect(card.text).toContain("no quieren tratar");
    // Con los años se olvidan (un cuarto por año, bajo 3 se van).
    for (let y = 0; y < 12; y++) {
      sim.tick = (y + 1) * TICKS_PER_YEAR;
      co.run();
    }
    expect(co.agr[c].length).toBe(0);
  });
});

describe("tramo 1: el depósito mudo", () => {
  it("con un clan de otra lengua el trato es en silencio: una sola propuesta, lo parejo y un poco más", () => {
    const { sim, co, mod } = game(8, 48, true);
    const c = clanes(co).find((q) => co.esMudo(q))!;
    expect(c).toBeDefined();
    mod.relation[c] = 0;
    co.fav[c] = 0;
    almacen(sim, co, { [Cat.Piedra]: 80, [Cat.Combustible]: 40 });
    const v = visita(sim, co, c);
    const card = sim.cards.find((q) => q.id === v.card)!;
    expect(card.options).toEqual(["No dejar nada", "Dejar lo nuestro"]);
    expect(co.reg[c]).toBe(0); // sin bienvenida: no hay a quién
    const tr = co.tratos.find((t) => t.card === v.card)!;
    expect(tr.props.filter((p) => p).length).toBe(1);
    expect(tr.props[0]!.pide).toEqual([{ k: "mudo", p: 110 }]);
    const vista = co.vista(v.card)!;
    expect(vista.mudo).toBe(true);
    expect(vista.opciones).toBe(1);
    const p = tr.props[0]!;
    sim.apply({ type: "choose", card: v.card, option: 1 });
    // Lo que de verdad piden (110 sin voz que trate) se alcanza: se llevan lo nuestro.
    expect(co.mudos[c]).toBe(1);
    expect(mod.trades[c]).toBe(1);
    expect(sim.log.join("\n")).toContain("se llevaron");
    expect(p.D * 100).toBeGreaterThanOrEqual(p.R * 110);
  });

  it("si desconfían, lo que dejamos no alcanza: no se llevan nada y queda un agravio leve", () => {
    const { sim, co, mod } = game(8, 48, true);
    const c = clanes(co).find((q) => co.esMudo(q))!;
    mod.relation[c] = -40; // desconfían: de verdad piden 120 %
    co.fav[c] = 0;
    almacen(sim, co, { [Cat.Piedra]: 80, [Cat.Combustible]: 40 });
    const v = visita(sim, co, c);
    const tr = co.tratos.find((t) => t.card === v.card)!;
    const p = tr.props[0]!;
    const real = meta(pideDe(mod.relation[c], co.fav[c], 0, false, null));
    const stone = sim.stock.stone;
    sim.apply({ type: "choose", card: v.card, option: 1 });
    if (p.D * 100 < p.R * real) {
      expect(sim.stock.stone).toBe(stone);
      expect(co.agr[c].map((a) => a.k)).toEqual(["poco"]);
      expect(co.mudos[c]).toBe(0);
    } else expect(co.mudos[c]).toBe(1);
  });

  it("tras dos tratos mudos la voz ya entiende su lengua", () => {
    const { sim, co, mod } = game(8, 48, true);
    const c = clanes(co).find((q) => co.esMudo(q))!;
    for (let k = 0; k < 2; k++) {
      mod.relation[c] = 0;
      co.fav[c] = 0;
      almacen(sim, co, { [Cat.Piedra]: 80, [Cat.Combustible]: 40 });
      const v = visita(sim, co, c);
      sim.apply({ type: "choose", card: v.card, option: 1 });
      co.world.visitors = [];
    }
    expect(co.esMudo(c)).toBe(false);
    expect(sim.log.join("\n")).toContain("ya entiende algo de la lengua");
  });
});

describe("tramo 1: lo que se debe", () => {
  it("si les debemos mucho, al empezar la estación piden lo suyo; negarse deja un agravio, devolver salda", () => {
    const { sim, co, mod } = game(31);
    const [c1, c2] = clanes(co);
    almacen(sim, co, { [Cat.Piedra]: 200, [Cat.Combustible]: 60 });
    mod.relation[c1] = 0;
    mod.relation[c2] = 0;
    co.fav[c1] = -80;
    co.fav[c2] = -80;
    sim.tick = 2 * TICKS_PER_YEAR; // empieza una estación
    co.run();
    const q1 = co.pedidos.find((q) => q.c === c1)!;
    const q2 = co.pedidos.find((q) => q.c === c2)!;
    expect(q1 && q2).toBeTruthy();
    expect(sim.cards.find((k) => k.id === q1.card)!.options).toEqual(["No devolver", "Devolver"]);
    expect(sim.cards.find((k) => k.id === q1.card)!.auto).toBe(1);
    sim.apply({ type: "choose", card: q1.card, option: 0 });
    expect(co.agr[c1].map((a) => a.k)).toEqual(["deuda"]);
    const stone = sim.stock.stone;
    sim.apply({ type: "choose", card: q2.card, option: 1 });
    expect(co.fav[c2]).toBe(-80 + q2.D);
    expect(sim.stock.stone).toBe(stone - q2.damos.filter((l) => l.cat === Cat.Piedra).reduce((s, l) => s + l.n, 0));
    expect(co.agr[c2].length).toBe(0);
  });
});

describe("tramo 1: guardar y seguir", () => {
  it("con agravios, tabúes sabidos, tratos mudos, lo ajeno y un pedido abierto, guardar y seguir es igual a no guardar", () => {
    const { sim, co, mod } = game(21, 48, true);
    for (let t = 0; t < 1500; t++) sim.step();
    almacen(sim, co, { [Cat.Piedra]: 120, [Cat.Combustible]: 40, [Cat.Herramienta]: 2, [Cat.Vasija]: 2 });
    piezasVarias(sim, 7);
    const ids = clanes(co);
    co.agraviar(ids[1], "poco");
    co.tab[ids[2]] = 1;
    co.mudos[ids[3]] = 1;
    co.ajenas.push({ t: 5, f: 0, m: 2, c: ids[0], y: 1, u: 0 } as never);
    mod.relation[ids[4]] = 0;
    co.fav[ids[4]] = -90;
    sim.tick = Math.ceil(sim.tick / (15 * TICKS_PER_DAY)) * 15 * TICKS_PER_DAY;
    co.run();
    expect(co.pedidos.length).toBeGreaterThan(0);
    const v = visita(sim, co, ids[0]);
    const buf = saveSim(sim);
    const b = loadSim(buf);
    registerSystems(b);
    const c = loadSim(buf);
    registerSystems(c);
    const blob = (s: Sim) => Array.from(new Uint8Array(s.saveHooks.get(COMERCIO_BLOB)!()));
    expect(blob(b)).toEqual(blob(sim));
    expect(comercioOf(b)!.vista(v.card)).toEqual(co.vista(v.card));
    for (const s of [b, c]) {
      s.apply({ type: "choose", card: v.card, option: 1 });
      for (const q of comercioOf(s)!.pedidos.slice()) s.apply({ type: "choose", card: q.card, option: 1 });
    }
    for (let t = 0; t < TICKS_PER_DAY * 12; t++) {
      b.step();
      c.step();
    }
    expect(stateHash(b)).toBe(stateHash(c));
    expect(blob(b)).toEqual(blob(c));
  }, 60_000);

  it("un bloque del tramo 0 (formato 1, siete categorías) carga: el hartazgo pasa y lo nuevo empieza de cero", () => {
    const { co } = game(21);
    const n = co.fav.length;
    co.hz[1 * NUM_CATS + Cat.Piedra] = 3;
    const d = JSON.parse(new TextDecoder().decode(new Uint8Array(co.serialize())));
    const viejo = { ...d, f: 1, hz: Array.from({ length: n * 7 }, (_, i) => (i === 1 * 7 + Cat.Piedra ? 3 : 0)), st: { ...d.st, dados: [0, 0, 0, 0, 0, 0, 0] } };
    delete viejo.cul;
    delete viejo.agr;
    const b = game(21).co;
    b.restore(new TextEncoder().encode(JSON.stringify(viejo)).buffer as ArrayBuffer);
    expect(b.hz[1 * NUM_CATS + Cat.Piedra]).toBe(3);
    expect(b.stats.dados.length).toBe(NUM_CATS);
    expect(Array.from(b.cul)).toEqual(Array.from(co.cul));
  });
});

describe("arreglos f7: las pieles de los mayores no son excedente", () => {
  it("la reserva de cuero suma las pieles que la elaboración guarda donde hiela (pielPiso) y no se apartan para tratar", () => {
    const { sim, co } = game();
    const cl = climateOf(sim);
    if (!cl.cold.some((x) => x)) (cl.cold as boolean[])[3] = true;
    const pe = sim.people as People;
    const ag = sim.agents;
    // Dos mayores vivos: la colonia les guarda una piel suelta a cada uno.
    let puestos = 0;
    for (let a = 0; a < ag.count && puestos < 2; a++)
      if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead) {
        pe.age0[ag.nameId[a]] = ELDER_AGE;
        puestos++;
      }
    const el = elaboracionOf(sim)!;
    const piso = el.pielPiso();
    expect(piso).toBeGreaterThanOrEqual(2);
    const bocas = Math.max(1, ag.alive);
    stoneAgeOf(sim)!.hide = bocas + piso;
    const e = co.fuente.existencias().find((q) => q.cat === Cat.Cuero)!;
    expect(e.reserva).toBe(bocas + piso);
    expect(e.porque).toMatch(/guardadas para los mayores/);
    expect(co.apartado(e)).toBe(0);
    // Lo que pasa de las dos cuentas sí se aparta.
    stoneAgeOf(sim)!.hide = bocas + piso + CATS[Cat.Cuero].lote;
    expect(co.apartado(co.fuente.existencias().find((q) => q.cat === Cat.Cuero)!)).toBe(1);
  });
});
