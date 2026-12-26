/**
 * Fase 8e, tramo C5e (pendientes de C5b–d; src/core/criaturas/piezas.ts, magia/mezcla.ts y comercio/caravana.ts;
 * ficha V9 de "Criaturas fantásticas" en docs/diseno.md; decisión "Fase 8e, tramo C5e"):
 *  - el trofeo viaja a la vista 3D con su forma (cuerno, crin, los restos de cada Grande) solo si hay trofeos;
 *  - la raspadura: la olla saca la esencia de un trofeo a pedido, con el precio dicho antes, y lo que da es lo que el
 *    trofeo pierde (se acaba); la olla sola nunca raspa;
 *  - la caravana propia lleva la materia de bestia con su precio de lo raro y lo cuenta al volver;
 *  - guardar y seguir es igual a no guardar.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { TICKS_PER_DAY } from "../calendar";
import { Activity, Tier } from "../agents";
import { realSite } from "../testing/lugares";
import { generateWorld, suggestSites, siteAt } from "../world";
import { stoneAgeOf, stoneAgeSystemOf } from "../systems/stoneage";
import { vistaOf, OBJ_REPISA } from "../systems/vista";
import { elaboracionOf } from "../elaboracion";
import { saberOf } from "../saber";
import { comercioOf } from "../comercio";
import { caravanasOf } from "../comercio/caravana";
import { magiaOf, type Magia } from "../magia";
import { materialPara, SABER_OLLA } from "../magia/mezcla";
import { DON_SUFICIENTE } from "../magia/api";
import { eventsOf } from "../events";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { FORMA_TROFEO, MAT_RESTOS_GRANDE, TROFEO_RASPA } from "../../content/formas";
import { MAGIA_TROFEO, BREBAJES_DEF } from "../../content/magia";
import { VAN } from "../../content/caravanas";
import { MUDO_TRATOS } from "../../content/comercio";
import { SP_ALBADON } from "../systems/fauna";
import { TRO_TIPO, TRO_CUERNO, TRO_CRIN, TRO_GRANDE, TRO_CUERPO_SHIFT, TROFEO_STRIDE } from "../protocol";
import { CUERPOS } from "./api";
import { crianzaOf } from "./crianza";
import { criaturasOf } from "./grandes";
import { trofeosFoto, trofeosConEsencia } from "./piezas";

const DAY = TICKS_PER_DAY;
const dias = (sim: Sim, n: number) => {
  for (let t = 0; t < n * DAY; t++) sim.step();
};
const vivos = (sim: Sim) => {
  const out: number[] = [];
  for (let a = 0; a < sim.agents.count; a++) if (sim.agents.activity[a] !== Activity.Dead && sim.agents.tier[a] === Tier.Detailed && sim.agents.nameId[a] >= 0) out.push(a);
  return out;
};
const IDX = new Map(DESCUBRIMIENTOS.map((d, i) => [d.id, i]));

/** Partida del bosque con el albadón cazado: dos trofeos (el cuerno y la crin) y la repisa a la vista. */
function conTrofeos(seed = 9, opts?: Parameters<typeof registerSystems>[1]): { sim: Sim; cazador: number } {
  const sim = new Sim({ w: 64, h: 64, d: 6, seed, colonists: 8, site: realSite("bosque") });
  registerSystems(sim, opts);
  dias(sim, 1);
  const a = vivos(sim)[0];
  stoneAgeSystemOf(sim)!.abatidaHook!(0, SP_ALBADON, a);
  const vi = vistaOf(sim)!;
  if (!vi.objeto(OBJ_REPISA)) vi.ponerCerca(OBJ_REPISA, 1, 3, true, sim.agents.pos[a]);
  return { sim, cazador: sim.agents.nameId[a] };
}

/** Quien más don tiene sabe la olla (como en mezcla.test.ts). */
function cocinero(sim: Sim, mg: Magia, salvo = -1): number {
  const ps = vivos(sim).map((a) => sim.agents.nameId[a]).filter((p) => p !== salvo).sort((a, b) => mg.don(b) - mg.don(a) || a - b);
  expect(mg.don(ps[0])).toBeGreaterThanOrEqual(DON_SUFICIENTE);
  if (!mg.st.abiertos.includes(SABER_OLLA)) mg.st.abiertos.push(SABER_OLLA);
  mg.registrar();
  saberOf(sim)!.darSaber(ps[0], IDX.get(SABER_OLLA)!);
  return ps[0];
}

describe("C5e · el trofeo en la vista 3D", () => {
  it("el cuerno y la crin viajan con su forma sobre la repisa del nivel; sin trofeos, nada", () => {
    const sinT = new Sim({ w: 64, h: 64, d: 6, seed: 9, colonists: 8, site: realSite("bosque") });
    registerSystems(sinT);
    dias(sinT, 1);
    expect(trofeosFoto(sinT, 0)).toBeNull();
    const { sim } = conTrofeos();
    const rep = vistaOf(sim)!.objeto(OBJ_REPISA)!;
    const z = sim.map.zOf(rep.pos);
    const f = trofeosFoto(sim, z)!;
    expect(f).not.toBeNull();
    expect(f.length).toBe(2 * TROFEO_STRIDE);
    expect([f[2] & TRO_TIPO, f[6] & TRO_TIPO].sort()).toEqual([TRO_CUERNO, TRO_CRIN].sort());
    expect(f[0]).toBe(sim.map.xOf(rep.pos));
    expect(f[1]).toBe(sim.map.yOf(rep.pos));
    expect(f[3]).toBe(0);
    // La misma foto mientras nada cambia (no recorre las piezas).
    expect(trofeosFoto(sim, z)).toBe(f);
    // Otro nivel: no se ve.
    expect(trofeosFoto(sim, z + 1)).toBeNull();
  }, 60_000);

  it("los restos de una Grande viajan con su cuerpo", () => {
    const world = generateWorld(2026);
    const s = suggestSites(world)[0];
    const sim = new Sim({ w: 64, h: 64, d: 6, seed: 2026, colonists: 8, site: siteAt(world, s.x, s.y) });
    registerSystems(sim, { dificultad: "caotico" });
    const g = criaturasOf(sim)!;
    const ge = g.e.find((x) => x.vida === "ronda") ?? g.e[0];
    dias(sim, 1);
    ge.vida = "ronda";
    ge.heridas = 99;
    sim.apply({ type: "criatura", act: "caceria", id: ge.id, quienes: g.cazadores(), opcion: "boca" });
    sim.apply({ type: "criatura", act: "restos", id: ge.id, opcion: "reliquia" });
    const vi = vistaOf(sim)!;
    if (!vi.objeto(OBJ_REPISA)) vi.ponerCerca(OBJ_REPISA, 1, 3, true, sim.agents.pos[vivos(sim)[0]]);
    const rep = vi.objeto(OBJ_REPISA)!;
    const f = trofeosFoto(sim, sim.map.zOf(rep.pos))!;
    expect(f[2] & TRO_TIPO).toBe(TRO_GRANDE);
    expect(CUERPOS[(f[2] >> TRO_CUERPO_SHIFT) & 7]).toBe(g.defs[ge.id].cuerpo);
    // Los restos dan esencia de sueño: el brebaje del sueño hondo ya tiene de dónde salir.
    expect(trofeosConEsencia(sim).some((t) => t.mat === "restos_grande" && t.de === "sueno" && t.quedan === 2)).toBe(true);
    const e = elaboracionOf(sim)!;
    let k = -1;
    for (let q = 0; q < e.n; q++) if (e.forma[q] === FORMA_TROFEO && e.mat[q] === MAT_RESTOS_GRANDE) k = q;
    expect(e.piezaVista(k)!.extra ?? "").not.toContain("Raspado");
  }, 120_000);
});

describe("C5e · la raspadura del trofeo para la olla", () => {
  it("a pedido, la carta dice el precio; raspado se marca, duele a su dueño, se cuenta y se acaba", () => {
    const { sim, cazador } = conTrofeos();
    const mg = magiaOf(sim)!;
    const q = cocinero(sim, mg, cazador);
    // Sin materia con esencia: la olla sola (el aguante en una crisis) nunca raspa un trofeo.
    expect(materialPara(mg, "aguante")).toBe("");
    expect(materialPara(mg, "aguante", true).startsWith("trofeo:")).toBe(true);
    expect(BREBAJES_DEF.aguante.esencia).toContain("cielo");
    const b = vivos(sim).map((a) => sim.agents.nameId[a]).find((x) => x !== q && x !== cazador)!;
    const e = elaboracionOf(sim)!;
    const total = trofeosConEsencia(sim).reduce((s, t) => s + t.quedan, 0);
    expect(total).toBe(3); // el cuerno da dos, la crin una
    const ctx = eventsOf(sim)!.ctx;
    for (let i = 0; i < total; i++) {
      mg.st.md4.tomas = mg.st.md4.tomas.filter((t) => t.p !== b);
      sim.apply({ type: "magia", act: "brebaje", persona: b });
      const card = sim.cards.filter((c) => c.source === "magia:brebaje").at(-1)!;
      expect(card, `carta ${i}`).toBeTruthy();
      expect(card.text).toContain("raspadura de");
      expect(card.text + (card.cause ?? "")).toContain("Lo raspan");
      expect(card.text.length).toBeLessThanOrEqual(230);
      if (i === 0) console.log(`[C5e] carta: ${card.text} | causa: ${card.cause ?? ""}`);
      sim.apply({ type: "choose", card: card.id, option: 0 });
    }
    expect(trofeosConEsencia(sim)).toEqual([]);
    // No crea nada: ningún cuerno ni crin aparecieron en la materia.
    expect(crianzaOf(sim)!.materia.get("cuerno_espiral") ?? 0).toBe(0);
    // Ya no hay de dónde: sin brebaje.
    mg.st.md4.tomas = [];
    expect(materialPara(mg, "aguante", true)).toBe("");
    // Las marcas: en la tarjeta y en la foto 3D.
    const marcas: string[] = [];
    for (let k = 0; k < e.n; k++) if (e.forma[k] === FORMA_TROFEO) marcas.push(e.piezaVista(k)!.extra ?? "");
    expect(marcas.every((x) => x === TROFEO_RASPA.tarjeta(1, 0) || x === TROFEO_RASPA.tarjeta(2, 0))).toBe(true);
    const rep = vistaOf(sim)!.objeto(OBJ_REPISA)!;
    const f = trofeosFoto(sim, sim.map.zOf(rep.pos))!;
    expect(f[3] + f[7]).toBe(3);
    // Las piezas siguen en la repisa (no se rompen) y la crónica lo cuenta.
    for (let k = 0; k < e.n; k++) if (e.forma[k] === FORMA_TROFEO) expect(e.tramo(k)).toBeLessThan(3);
    const h = sim.cronica!.facts({ prefijo: "pieza:trofeo:raspado" });
    expect(h.length).toBe(3);
    console.log(`[C5e] crónica: ${h[0].text.text}`);
    // Al dueño (quien lo cazó) le duele.
    const th = ctx.st.thoughts.get(cazador) ?? [];
    expect(JSON.stringify(th)).toContain(MAGIA_TROFEO.duele);
  }, 120_000);
});

/** Partida del mundo con la caravana a mano (como caravana.test.ts) y materia de bestia en la crianza. */
function caravana(seed = 31) {
  const world = generateWorld(seed);
  const s = suggestSites(world)[0];
  const sim = new Sim({ w: 48, h: 48, d: 4, seed, colonists: 14, site: siteAt(world, s.x, s.y) });
  registerSystems(sim, { cava: false });
  const co = comercioOf(sim)!;
  co.mudos.fill(MUDO_TRATOS);
  for (let t = 0; t < 600; t++) sim.step();
  const sab = saberOf(sim)!;
  const d = IDX.get("los_que_van")!;
  for (let a = 0; a < sim.agents.count; a++) if (sim.agents.tier[a] === Tier.Detailed) {
    sab.darSaber(sim.agents.nameId[a], d);
    sab.recount();
    break;
  }
  sim.stock.food += 600;
  const cr = crianzaOf(sim)!;
  cr.activar();
  cr.sumar("piel_blanca", 6);
  cr.sumar("cera_tambor", 6);
  stoneAgeOf(sim)!.hide += 0;
  return { sim, co, car: caravanasOf(sim)! };
}

describe("C5e · la materia de bestia en la caravana propia", () => {
  it("la caravana la lleva con su precio de lo raro, la saca de la crianza y lo cuenta al volver", () => {
    const { sim, car } = caravana();
    const w = car.co.world;
    const cs = w.world.clans.filter((c) => !w.gone[c.id]).sort((a, b) => w.distance(a) - w.distance(b) || a.id - b.id);
    const c = cs.find((k) => car.plan(0, k.id).ok)!;
    expect(c).toBeTruthy();
    const p = car.plan(0, c.id);
    const raras = p.lleva!.filter((l) => l.mt !== undefined);
    expect(raras.length).toBeGreaterThan(0);
    for (const l of raras) expect(l.cl.some((q) => q.k === "rareza")).toBe(true);
    const antes = (crianzaOf(sim)!.materia.get("piel_blanca") ?? 0) + (crianzaOf(sim)!.materia.get("cera_tambor") ?? 0);
    car.riesgo = () => ({ ppm: 0, causa: "fieras" });
    sim.apply({ type: "trato", act: "ir", clan: c.id });
    const card = sim.cards.find((k) => k.source === "comercio:caravana" && k.options.length === 2)!;
    expect(card.options).toEqual([...VAN.opciones]);
    console.log(`[C5e] caravana: ${card.text}`);
    sim.apply({ type: "choose", card: card.id, option: 1 });
    expect(car.viajes.length).toBe(1);
    const v = car.viajes[0];
    const llevan = raras.reduce((s, l) => s + l.n, 0);
    const ahora = (crianzaOf(sim)!.materia.get("piel_blanca") ?? 0) + (crianzaOf(sim)!.materia.get("cera_tambor") ?? 0);
    expect(ahora).toBe(antes - llevan);
    dias(sim, 2 * v.dias + 2);
    expect(car.viajes.length).toBe(0);
    const vuelta = sim.cards.filter((k) => k.source === "comercio:caravana" && k.options.length === 0).at(-1)!;
    console.log(`[C5e] vuelta: ${vuelta.text}`);
    if (v.dado.some((l) => l.mt !== undefined)) {
      expect(v.cuentan.some((x) => x.includes("como cosa rara"))).toBe(true);
      expect(vuelta.text).toContain("como cosa rara");
    } else {
      // Un tabú que no sabíamos: la devolvieron y volvió a la crianza.
      expect(v.devuelto.some((l) => l.mt !== undefined)).toBe(true);
      const fin = (crianzaOf(sim)!.materia.get("piel_blanca") ?? 0) + (crianzaOf(sim)!.materia.get("cera_tambor") ?? 0);
      expect(fin).toBeGreaterThan(ahora);
    }
  }, 120_000);
});

describe("C5e · guardar y seguir", () => {
  it("con trofeos raspados y una caravana con materia de bestia en camino, guardar y seguir es igual a no guardar", () => {
    const { sim, cazador } = conTrofeos(11);
    const mg = magiaOf(sim)!;
    cocinero(sim, mg, cazador);
    const b = vivos(sim).map((a) => sim.agents.nameId[a]).find((x) => x !== cazador)!;
    sim.apply({ type: "magia", act: "brebaje", persona: b });
    const card = sim.cards.filter((c) => c.source === "magia:brebaje").at(-1);
    if (card) sim.apply({ type: "choose", card: card.id, option: 0 });
    dias(sim, 1);
    const buf = saveSim(sim);
    const x = loadSim(buf);
    registerSystems(x);
    const y = loadSim(buf);
    registerSystems(y);
    expect(trofeosConEsencia(x)).toEqual(trofeosConEsencia(sim));
    for (let t = 0; t < 2 * DAY; t++) {
      x.step();
      y.step();
      sim.step();
    }
    expect(stateHash(x)).toBe(stateHash(y));
    expect(stateHash(x)).toBe(stateHash(sim));

    const g = caravana(21);
    const w = g.car.co.world;
    const c = w.world.clans.filter((k) => !w.gone[k.id]).sort((a, b) => w.distance(a) - w.distance(b) || a.id - b.id).find((k) => {
      // Ciudades vecinas, parte 2: sin nada que llevar el plan también es "ok" (van a mirar); aquí se busca uno que lleve.
      const p = g.car.plan(0, k.id);
      return p.ok && !p.mirar;
    })!;
    g.sim.apply({ type: "trato", act: "ir", clan: c.id });
    const cc = g.sim.cards.find((k) => k.source === "comercio:caravana" && k.options.length === 2)!;
    g.sim.apply({ type: "choose", card: cc.id, option: 1 });
    expect(g.car.viajes[0].lleva.some((l) => l.mt !== undefined)).toBe(true);
    for (let t = 0; t < DAY + 300; t++) g.sim.step();
    const buf2 = saveSim(g.sim);
    const b2 = loadSim(buf2);
    registerSystems(b2, { cava: false });
    const c2 = loadSim(buf2);
    registerSystems(c2, { cava: false });
    const dd = g.car.viajes[0].dias;
    for (let t = 0; t < (2 * dd + 2) * DAY; t++) {
      b2.step();
      c2.step();
      g.sim.step();
    }
    expect(stateHash(b2)).toBe(stateHash(c2));
    expect(stateHash(b2)).toBe(stateHash(g.sim));
  }, 240_000);
});
