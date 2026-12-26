/**
 * Fase 9, tramo 9g: sucesos raros de guerra y la crónica de la guerra (src/core/events/rarezas/guerra.ts; catálogo en
 * src/content/rarezas3.ts; docs/diseno.md, "Sucesos raros de guerra"). Con semillas: que cada suceso salga con su causa
 * (cada cláusula del "¿Por qué?" verdadera contra el estado al salir la carta), que sus cadenas sigan (el que huyó
 * vuelve; el espía entra en las ganas con su frase), la frecuencia con el azar de verdad, que una partida sin guerra
 * no cree estado ni azar, guardar y seguir, determinismo y costo.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../../sim";
import { Tile } from "../../map";
import { registerSystems } from "../../systems";
import { TICKS_PER_DAY, TICKS_PER_SEASON } from "../../calendar";
import { stateHash } from "../../hash";
import { saveSim, loadSim } from "../../save";
import { HechoTipo } from "../../cronica/api";
import { cronicaOf } from "../../cronica";
import { generateWorld, suggestSites, siteAt, worldOf } from "../../world";
import { erasOf } from "../../eras";
import { guerraOf } from "../../guerra";
import { campanaOf } from "../../campana";
import { defensaOf, FaseHostil, ObraDefEstado, type Defensa, type Hostil } from "../../defensa";
import { faunaFantasticaOf } from "../../criaturas/fauna";
import { diosesOf } from "../../dioses";
import { People, RelKind } from "../../people";
import { F, NUM_FACETS } from "../../people/data";
import { eventsOf } from "..";
import { addMoodThought } from "../effects";
import { perfLimit } from "../../testing/perf";
import { diffParts } from "../../testing/guardado";
import { RAREZAS_GUERRA, BIOMAS_NIEVE } from "../../../content/rarezas3";
import { LIMITES } from "../../../content/types";
import type { ChoqueResultado, Golpe } from "../../guerra/api";
import { rarezasGuerraOf, FLUJO_RAREZAS_GUERRA, type RarezasGuerra, type RegistroGuerra, type EstadoGuerraRara } from "./guerra";
import { rarezasOf } from ".";

const DAY = TICKS_PER_DAY;
const pasos = (sim: Sim, n: number) => {
  for (let k = 0; k < n; k++) sim.step();
};

/** Valle de la 9b (sin mundo): superficie abierta y una boca con su sala. */
function valle(seed: number, colonos = 14, w = 40): Sim {
  const sim = new Sim({ w, h: w, d: 3, seed, colonists: colonos });
  const m = sim.map;
  for (let z = 0; z < m.d; z++) for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) m.tiles[m.idx(x, y, z)] = z === 0 ? Tile.Open : Tile.Rock;
  const c = w >> 1;
  for (let y = c - 3; y <= c + 3; y++) for (let x = c - 4; x <= c + 4; x++) m.tiles[m.idx(x, y, 1)] = Tile.Open;
  m.tiles[m.idx(c, c, 0)] = Tile.Stair;
  m.tiles[m.idx(c, c, 1)] = Tile.Stair;
  m.version++;
  registerSystems(sim, { events: { goals: false }, eras: false });
  sim.stock.food = 2000;
  sim.stock.stone = 200;
  return sim;
}

/** Partida con mundo (la de las pruebas de la 9d). */
function mundo(seed = 31): Sim {
  const world = generateWorld(seed);
  const s = suggestSites(world)[0];
  const sim = new Sim({ w: 48, h: 48, d: 4, seed, colonists: 20, site: siteAt(world, s.x, s.y) });
  registerSystems(sim, {});
  erasOf(sim)!.st.era = 1;
  sim.stock.food = 2000;
  return sim;
}

/** Junta las cartas de guerra y las cláusulas que mienten al salir. */
function vigilar(mod: RarezasGuerra): { cartas: RegistroGuerra[]; mentiras: string[] } {
  const cartas: RegistroGuerra[] = [];
  const mentiras: string[] = [];
  mod.onCarta = (r) => {
    cartas.push(r);
    for (const c of r.clausulas) {
      if (!c.ok()) mentiras.push(`${r.id}/${r.des}: «${c.t}»`);
      if (c.t.length > LIMITES.causa) mentiras.push(`${r.id}: cláusula larga «${c.t}»`);
      if (c.t.includes("undefined") || c.t.includes("NaN")) mentiras.push(`${r.id}: variable suelta «${c.t}»`);
    }
  };
  return { cartas, mentiras };
}

const golpe = (bando: 0 | 1, persona = -1, grado: Golpe["grado"] = "grave"): Golpe => ({ lance: 1, bando, a: -1, persona, grado, de: "un hacha", avisoHoras: 0, enElActo: false, secuela: false });
const resultado = (cede: ChoqueResultado["cede"], golpes: Golpe[], lances = 4): ChoqueResultado => ({ golpes, cede, lances, botin: { bienes: {}, cautivos: [] }, aguante: [40, 40], puerta: 0, causas: [] });

function llegan(sim: Sim, n = 12): { d: Defensa; h: Hostil } {
  const d = defensaOf(sim)!;
  const id = d.llega({ k: "clan", clan: 2 }, 1, n, { nombre: "los Rok", razon: "Por el grano del año 1", piedra: 10, mineral: 0, borde: 0 });
  return { d, h: d.hostiles.find((x) => x.id === id)! };
}

function setFacet(sim: Sim, p: number, f: number, v: number): void {
  (sim.people as unknown as { facet: Uint8Array }).facet[p * NUM_FACETS + f] = v;
}

const eg = (mod: RarezasGuerra) => mod.rz.st.g as EstadoGuerraRara;
const hechos = (sim: Sim, prefijo: string) => sim.cronica!.count({ kinds: [HechoTipo.Otro], prefijo });

describe("sucesos raros de guerra: el catálogo", () => {
  it("ids únicos, línea de rareza, grado conocido; cada suceso tiene su pieza en el motor", () => {
    const ids = new Set<string>();
    for (const d of RAREZAS_GUERRA) {
      expect(ids.has(d.id), d.id).toBe(false);
      ids.add(d.id);
      expect(d.nombre.length).toBeLessThanOrEqual(LIMITES.titulo);
      expect(d.linea.length).toBeGreaterThan(10);
      expect(["poco_comun", "raro", "rarisimo", "prodigio"]).toContain(d.grado);
    }
    const sim = valle(3);
    const mod = rarezasGuerraOf(sim)!;
    // Sin su causa no sale ninguno (y forzar no inventa causas).
    for (const d of RAREZAS_GUERRA) if (d.cuando === "dia") expect(mod.forzar(d.id), d.id).toBe(false);
  });
});

describe("sin guerra, nada", () => {
  it("una partida con mundo y sin guerra no crea estado ni azar de 9g ni hechos de guerra", () => {
    const sim = mundo(7);
    pasos(sim, 20 * DAY);
    expect(rarezasOf(sim)!.st.g).toBeUndefined();
    expect(sim.rngs.has(FLUJO_RAREZAS_GUERRA)).toBe(false);
    expect(hechos(sim, "guerra:batalla")).toBe(0);
    // Sin eslabones, las ganas no tienen partes raras.
    const rel = guerraOf(sim)!;
    for (const c of worldOf(sim)!.world.clans) expect(rel.partesDe(c.id).some((p) => p.frase.includes("espía"))).toBe(false);
  });
});

describe("los choques: batalla con nombre, la que ganaron los dos, el que huyó y el que volvió", () => {
  it("la batalla que ganaron los dos: carta con causa, nombre en la lengua, eslabón de rencor", () => {
    const sim = valle(11);
    const mod = rarezasGuerraOf(sim)!;
    const v = vigilar(mod);
    mod.siempre = true;
    const { h } = llegan(sim);
    mod.alChoque(resultado(null, [golpe(0), golpe(1)]), h);
    expect(v.mentiras).toEqual([]);
    expect(v.cartas.map((c) => c.id)).toEqual(["batalla_de_dos"]);
    expect(sim.cards.some((c) => c.source === "rareza:batalla_de_dos" && (c.porque?.length ?? 0) >= 2)).toBe(true);
    expect(hechos(sim, "guerra:batalla")).toBe(1);
    expect(eg(mod).bat[0][1]).toMatch(/del Eco|del Frío/);
    expect(eg(mod).cad.some((e) => e.k === "batalla")).toBe(true);
    expect(mod.partes(2).some((p) => p.k === "rencor" && p.frase.startsWith("Cuentan como suya"))).toBe(true);
    // El segundo choque con el mismo nombre lleva su ordinal.
    mod.siempre = false;
    mod.alChoque(resultado(null, [golpe(0), golpe(1)]), h);
    expect(eg(mod).bat[1][1]).toMatch(/ II$/);
  });

  it("el que huyó (guardia temeroso en un choque perdido) sale del mapa; el que volvió pide entrar y el rencor es de los que pelearon", () => {
    const sim = valle(12, 20);
    const d = defensaOf(sim)!;
    const mod = rarezasGuerraOf(sim)!;
    const v = vigilar(mod);
    mod.siempre = true;
    const guardia = d.guardia.slice();
    expect(guardia.length).toBeGreaterThanOrEqual(1);
    const p = guardia[0];
    setFacet(sim, p, F.valentia, 10);
    const { h } = llegan(sim);
    mod.alChoque(resultado("nosotros", [golpe(1)]), h);
    expect(v.mentiras).toEqual([]);
    expect(v.cartas.map((c) => c.id)).toContain("el_que_huyo");
    const pe = sim.people as People;
    expect(mod.agenteDe(p)).toBeLessThan(0);
    expect(pe.dead[p]).toBeFalsy();
    expect(hechos(sim, "guerra:epiteto:cobarde")).toBe(1);
    const e = eg(mod).cad.find((x) => x.k === "huyo")!;
    expect(e.p).toBe(p);
    // Antes de 40 días no vuelve; después sí, con su carta.
    expect(mod.forzar("el_que_volvio")).toBe(false);
    e.t -= 41 * DAY;
    expect(mod.forzar("el_que_volvio")).toBe(true);
    expect(v.mentiras).toEqual([]);
    const card = sim.cards.find((c) => c.source === "rareza:el_que_volvio")!;
    expect(card.options.length).toBe(2);
    sim.apply({ type: "choose", card: card.id, option: 0 });
    expect(mod.agenteDe(p)).toBeGreaterThanOrEqual(0);
    const otro = d.guardia.find((q) => q !== p && mod.agenteDe(q) >= 0);
    if (otro !== undefined) expect(pe.relationKind(otro, p)).toBe(RelKind.Rencor);
  });

  it("cerrarle la puerta al que volvió deja la parte de ocasión en las ganas de su clan, con su frase", () => {
    const sim = valle(13, 20);
    const d = defensaOf(sim)!;
    const mod = rarezasGuerraOf(sim)!;
    mod.siempre = true;
    const p = d.guardia[0];
    setFacet(sim, p, F.valentia, 5);
    const { h } = llegan(sim);
    mod.alChoque(resultado("nosotros", [golpe(1)]), h);
    eg(mod).cad.find((x) => x.k === "huyo")!.t -= 41 * DAY;
    mod.forzar("el_que_volvio");
    const card = sim.cards.find((c) => c.source === "rareza:el_que_volvio")!;
    sim.apply({ type: "choose", card: card.id, option: 1 });
    expect(mod.agenteDe(p)).toBeLessThan(0);
    expect(mod.partes(2).some((x) => x.k === "ocasion" && x.frase.includes("no dejamos volver"))).toBe(true);
  });

  it("la victoria larga da epíteto a quien sostuvo la boca", () => {
    const sim = valle(14, 20);
    const mod = rarezasGuerraOf(sim)!;
    const { h } = llegan(sim);
    mod.alChoque(resultado("ellos", [golpe(1), golpe(1)], 5), h);
    expect(hechos(sim, "guerra:epiteto:heroe")).toBe(1);
  });

  it("peleas, parte 7: la fama dice con qué arma sostuvo la boca y a quién cubrió, y de ahí sale el apodo", () => {
    const sim = valle(14, 20);
    const mod = rarezasGuerraOf(sim)!;
    const { d, h } = llegan(sim);
    const caido = d.guardia[1];
    expect(caido).toBeDefined();
    const antes = stateHash(sim);
    mod.alChoque(resultado("ellos", [golpe(1), golpe(0, caido, "grave")], 5), h);
    const st = cronicaOf(sim)!.store;
    let fila = -1;
    for (let r = st.len - 1; r >= 0 && fila < 0; r--) if (st.getStr(st.s[r]) === "guerra:epiteto:heroe") fila = r;
    expect(fila).toBeGreaterThanOrEqual(0);
    const p = st.a[fila];
    const x = st.getStr(st.x[fila])!;
    const apodo = st.getStr(st.s2[fila])!;
    expect(x).toMatch(/sostuvo la boca/);
    expect(x, "dice a quién cubrió").toMatch(/cubrió a .+ cuando cayó/);
    expect(apodo, "a quien cubre a otro le dicen Escudo de…").toMatch(/^Escudo de /);
    // La biografía lo muestra (solo leer: el stateHash no cambia por mirarla).
    const h1 = stateHash(sim);
    const bio = sim.cronica!.biography(p);
    expect(bio.apodo?.texto).toBe(apodo);
    expect(bio.apodo?.por).toBe(x);
    expect(stateHash(sim)).toBe(h1);
    expect(antes).not.toBe(h1);
  });
});

describe("la defensa en el mapa: el cuerno, la tranca, el dios", () => {
  function conVigia(sim: Sim): Defensa {
    const d = defensaOf(sim)!;
    const g = d.guardia.slice();
    d.activo = true;
    d.guardia = g;
    d.ganasHook = () => ({ nombre: "los Rok", afilan: true });
    d.obras.push({ id: 999, k: "vigia", pos: sim.map.idx(21, 21, 0), e: ObraDefEstado.Hecha, t: 0, card: -1, causa: "prueba" } as never);
    return d;
  }

  it("el cuerno suena para nada, la segunda vez nadie se levanta y la tercera era verdad", () => {
    const sim = valle(21, 20);
    const d = conVigia(sim);
    const mod = rarezasGuerraOf(sim)!;
    const v = vigilar(mod);
    for (const p of d.guardia) setFacet(sim, p, F.ansiedad, 90);
    expect(mod.forzar("cuerno_solo")).toBe(true);
    expect(mod.forzar("cuerno_solo")).toBe(true);
    llegan(sim);
    expect(mod.forzar("cuerno_solo")).toBe(true);
    expect(v.mentiras).toEqual([]);
    expect(v.cartas.map((c) => c.des)).toEqual(["falsa", "nadie", "verdad"]);
  });

  it("el que abre la puerta: señal antes; si se lo vigila, lo paran; si no, abre la tranca y se va", () => {
    for (const vigila of [true, false]) {
      const sim = valle(22, 20);
      const d = defensaOf(sim)!;
      const mod = rarezasGuerraOf(sim)!;
      const v = vigilar(mod);
      const { h } = llegan(sim, 30);
      pasos(sim, 2 * DAY);
      const ops = d.opciones(h);
      if (h.card >= 0) sim.apply({ type: "choose", card: h.card, option: ops.indexOf("cerrar") });
      for (let k = 0; k < 3 * DAY && h.fase !== FaseHostil.Asedian; k++) sim.step();
      expect(h.fase).toBe(FaseHostil.Asedian);
      expect(d.cerradas.length).toBeGreaterThan(0);
      h.comida = 1000;
      const pe = sim.people as People;
      const ag = sim.agents;
      const p = ag.nameId[0];
      sim.names[p] = `${sim.names[p].split(" ")[0]} ${"forasteros"}`;
      addMoodThought(eventsOf(sim)!.ctx, p, "prueba", -60, 20 * DAY);
      for (let k = 0; k < DAY && pe.mood(p) > 0; k++) sim.step();
      expect(pe.mood(p)).toBeLessThanOrEqual(0);
      expect(mod.forzar("abre_la_puerta")).toBe(true);
      const senal = sim.cards.find((c) => c.source === "rareza:abre_la_puerta")!;
      expect(senal.rareza?.senal).toBe(true);
      sim.apply({ type: "choose", card: senal.id, option: vigila ? 0 : 1 });
      // Pasan los días de la señal con la hueste todavía en la boca.
      expect(h.fase).toBe(FaseHostil.Asedian);
      eg(mod).sen[0].t1 = sim.tick;
      mod.run();
      expect(v.mentiras).toEqual([]);
      const des = v.cartas.filter((c) => !c.senal).map((c) => c.des);
      expect(des).toEqual([vigila ? "parado" : "abrio"]);
      if (!vigila) {
        expect(mod.agenteDe(p)).toBeLessThan(0);
        expect(d.cerradas.length).toBe(0);
      }
      // Si se van antes, la señal termina sin daño.
      if (vigila) {
        const sim2 = valle(23, 20);
        const mod2 = rarezasGuerraOf(sim2)!;
        const st = mod2.rz.st as { g?: EstadoGuerraRara };
        st.g = { f: 1, pend: [], sen: [{ id: "abre_la_puerta", card: -5, t0: 0, t1: 0, r: 1, a: [sim2.agents.nameId[0]], c: 2, w: ["x"] }], cad: [], bat: [], cap: [], ult: -1e9, cai: null };
        const v2 = vigilar(mod2);
        mod2.run();
        expect(v2.cartas.map((c) => c.des)).toEqual(["se_fueron"]);
        expect(v2.mentiras).toEqual([]);
      }
    }
  });
});

describe("con mundo: la prenda, el espía, la nieve, el caído, la manada, el dios y el capítulo", () => {
  it("la prenda que no quiso volver: pide quedarse con su causa y, si se queda, deja de ser prenda", () => {
    const sim = mundo(31);
    const rel = guerraOf(sim)!;
    const mod = rarezasGuerraOf(sim)!;
    const v = vigilar(mod);
    const c = worldOf(sim)!.world.clans.find((x) => !worldOf(sim)!.gone[x.id])!.id;
    expect(rel.recibirPrenda(c, 1)).toBe(true);
    const pr = rel.prendas[rel.prendas.length - 1];
    pr.hasta = sim.tick + 5 * DAY;
    const pe = sim.people as People;
    const q = sim.agents.nameId[0];
    pe.setRelation(pr.persona, q, RelKind.Amistad, 70);
    pe.setRelation(q, pr.persona, RelKind.Amistad, 70);
    expect(mod.forzar("prenda_queda")).toBe(true);
    expect(v.mentiras).toEqual([]);
    const card = sim.cards.find((x) => x.source === "rareza:prenda_queda")!;
    sim.apply({ type: "choose", card: card.id, option: 1 });
    expect(rel.prendas.includes(pr)).toBe(false);
    pasos(sim, 7 * DAY);
    expect(mod.agenteDe(pr.persona)).toBeGreaterThanOrEqual(0);
  });

  it("el forastero que pregunta mucho: si nadie lo nota, se va y su clan nos codicia con su frase (que la guerra dice como razón verdadera)", () => {
    const sim = mundo(32);
    const rel = guerraOf(sim)!;
    const mod = rarezasGuerraOf(sim)!;
    const v = vigilar(mod);
    const w = worldOf(sim)!;
    const c = w.world.clans.find((x) => !w.gone[x.id])!;
    (rel as unknown as { escDe(c: number): { g: number } }).escDe(c.id).g = 40;
    const pe = sim.people as People;
    const spot = sim.freeSpotsNear(sim.map.w >> 1, 1, 0, 1)[0];
    const a = pe.newcomer(spot, { surname: c.name, values: c.values });
    const s = sim.agents.nameId[a];
    expect(mod.forzar("forastero_pregunta")).toBe(true);
    expect(v.mentiras).toEqual([]);
    const des = v.cartas[0].des;
    if (des === "se_fue") {
      expect(mod.agenteDe(s)).toBeLessThan(0);
      const partes = rel.partesDe(c.id);
      const sp = partes.find((x) => x.k === "codicia" && x.frase.includes("espía"));
      expect(sp?.p).toBeGreaterThan(0);
    } else {
      expect(des).toBe("visto");
      const card = sim.cards.find((x) => x.source === "rareza:forastero_pregunta")!;
      sim.apply({ type: "choose", card: card.id, option: 1 });
      expect(rel.partesDe(c.id).some((x) => x.frase.includes("no tenemos nada"))).toBe(true);
    }
  });

  it("la hueste en la nieve: en invierno, por la montaña o la tundra, pierde gente y su clan resta ganas un año", () => {
    const sim = mundo(33);
    const ca = campanaOf(sim)!;
    const w = worldOf(sim)!;
    const mod = rarezasGuerraOf(sim)!;
    const v = vigilar(mod);
    let cell = -1;
    for (let i = 0; i < w.world.biome.length && cell < 0; i++) if (BIOMAS_NIEVE.includes(w.world.biome[i])) cell = i;
    expect(cell).toBeGreaterThanOrEqual(0);
    const [a, b] = w.world.clans.filter((x) => !w.gone[x.id]);
    const x = cell % w.world.w, y = Math.floor(cell / w.world.w);
    ca.huestes.push({ id: 77, h: -1, a: a.id, b: b.id, n: 24, ox: x, oy: y, tx: x, ty: y, dias: 5, sale: 0, e: 1, x, y, ch: -1, gana: 0, as: [], paso: 0, fin: -1 });
    expect(mod.forzar("hueste_nieve")).toBe(false); // no es invierno
    sim.tick += 3 * TICKS_PER_SEASON - (sim.tick % (4 * TICKS_PER_SEASON));
    expect(mod.forzar("hueste_nieve")).toBe(true);
    expect(v.mentiras).toEqual([]);
    expect(ca.huestes.find((q) => q.id === 77)!.n).toBeLessThan(24);
    expect(mod.partes(a.id).some((p) => p.k === "peso" && p.p < 0)).toBe(true);
    ca.huestes = ca.huestes.filter((q) => q.id !== 77);
  });

  it("el caído que curamos vuelve años después con un regalo (en paz) y el capítulo de una guerra queda en la crónica", () => {
    const sim = mundo(34);
    const rel = guerraOf(sim)!;
    const w = worldOf(sim)!;
    const mod = rarezasGuerraOf(sim)!;
    const v = vigilar(mod);
    const c = w.world.clans.find((x) => !w.gone[x.id])!.id;
    (mod.rz.st as { g?: unknown }).g = undefined;
    // La carta de los caídos de 9b se eligió "curar".
    mod["st"].cai = [555, c, 3, sim.tick];
    mod.alElegir(555, 0);
    const e = eg(mod).cad.find((x) => x.k === "caido")!;
    expect(mod.forzar("caido_curado")).toBe(false);
    e.t -= 121 * DAY;
    const piedra = sim.stock.stone;
    expect(mod.forzar("caido_curado")).toBe(true);
    expect(v.mentiras).toEqual([]);
    expect(v.cartas[0].des).toBe("regalo");
    expect(sim.stock.stone).toBeGreaterThan(piedra);
    // El capítulo.
    const g = rel.abrir(c, { k: "agravio", frase: "Por el grano con uña negra del año 1", t: sim.tick, peso: 30 }, "cobrar");
    rel.cerrar(g.id, []);
    mod.run();
    expect(hechos(sim, "guerra:capitulo")).toBe(1);
    const x = sim.cronica!.facts({ kinds: [HechoTipo.Otro], prefijo: "guerra:capitulo" })[0];
    expect(JSON.stringify(x)).toMatch(/por el grano/);
  });

  it("la manada que cruza pisa el campamento enemigo, y el dios despierto hace que algunos se vayan", () => {
    const sim = mundo(35);
    const mod = rarezasGuerraOf(sim)!;
    const v = vigilar(mod);
    const fa = faunaFantasticaOf(sim);
    const { h } = llegan(sim, 20);
    h.fase = FaseHostil.Acampan;
    if (fa) {
      fa.ruta = [0, 10];
      fa.paso[2] = 3;
      fa.paso[3] = 18;
      fa.paso[4] = 0;
      h.camp = sim.map.idx(5, 10, 0);
      expect(mod.forzar("manada_campamento")).toBe(true);
      expect(h.grupo.n).toBeLessThan(20);
    }
    const di = diosesOf(sim);
    if (di) {
      di.despiertos = () => [{ espiritu: 0, despierto: 3 } as never];
      di.despierto = () => true;
      di.poder = () => ({ total: 60, causas: [] });
      const n0 = h.grupo.n;
      expect(mod.forzar("dios_en_la_boca")).toBe(true);
      expect(h.grupo.n).toBeLessThan(n0);
    }
    expect(v.mentiras).toEqual([]);
    expect(v.cartas.length).toBeGreaterThanOrEqual(1);
  });
});

describe("frecuencia con el azar de verdad (semillas)", () => {
  it("la batalla que ganaron los dos sale en cerca del 60 % de los choques parejos; el que huyó, en cerca del 30 % de los perdidos con un temeroso", () => {
    let dos = 0, huyo = 0;
    const N = 24;
    for (let s = 0; s < N; s++) {
      const sim = valle(100 + s, 16);
      const mod = rarezasGuerraOf(sim)!;
      const { h } = llegan(sim);
      mod.alChoque(resultado(null, [golpe(0), golpe(1)]), h);
      if (sim.cards.some((c) => c.source === "rareza:batalla_de_dos")) dos++;
      const sim2 = valle(200 + s, 16);
      const mod2 = rarezasGuerraOf(sim2)!;
      const d2 = defensaOf(sim2)!;
      for (const p of d2.guardia) setFacet(sim2, p, F.valentia, 10);
      const r2 = llegan(sim2);
      mod2.alChoque(resultado("nosotros", [golpe(1)]), r2.h);
      if (sim2.cards.some((c) => c.source === "rareza:el_que_huyo")) huyo++;
    }
    expect(dos).toBeGreaterThanOrEqual(Math.round(N * 0.35));
    expect(dos).toBeLessThanOrEqual(Math.round(N * 0.85));
    expect(huyo).toBeGreaterThanOrEqual(Math.round(N * 0.1));
    expect(huyo).toBeLessThanOrEqual(Math.round(N * 0.55));
  });
});

describe("guardar y seguir, determinismo y costo", () => {
  function preparar(seed: number): Sim {
    const sim = mundo(seed);
    const mod = rarezasGuerraOf(sim)!;
    pasos(sim, 2 * DAY);
    // Un choque perdido contra un clan: la batalla con nombre, el que huyó (eslabón) y su epíteto.
    mod.siempre = true;
    const d = defensaOf(sim)!;
    const p = d.guardia[0] ?? sim.agents.nameId[0];
    setFacet(sim, p, F.valentia, 5);
    const h = { id: 1, bando: { k: "clan", clan: 2 }, nombre: "los Rok", postura: "cerrar", comida: 5, grupo: { n: 10, fuerza: 50, aguante: 50, nombrados: [] } } as unknown as Hostil;
    mod.alChoque(resultado(null, [golpe(0), golpe(1)]), h);
    mod.alChoque(resultado("nosotros", [golpe(1)]), h);
    mod.siempre = false;
    return sim;
  }

  it("guardar con un eslabón vivo y una carta pendiente y seguir da el mismo stateHash que no guardar; dos partidas iguales, igual hash", () => {
    const a = preparar(41);
    const b = preparar(41);
    expect(stateHash(a)).toBe(stateHash(b));
    pasos(a, 3 * DAY);
    pasos(b, 3 * DAY);
    const c = loadSim(saveSim(b));
    registerSystems(c, {});
    expect(stateHash(c)).toBe(stateHash(b));
    expect((rarezasOf(c)!.st.g as EstadoGuerraRara | undefined)?.cad.length ?? 0).toBe((rarezasOf(b)!.st.g as EstadoGuerraRara | undefined)?.cad.length ?? 0);
    expect(eg(rarezasGuerraOf(b)!).cad.some((e) => e.k === "huyo")).toBe(true);
    expect(eg(rarezasGuerraOf(b)!).bat.length).toBe(2);
    expect(rarezasGuerraOf(c)!.partes(2).length).toBe(rarezasGuerraOf(b)!.partes(2).length);
    pasos(a, 40 * DAY);
    pasos(c, 40 * DAY);
    if (stateHash(c) !== stateHash(a)) expect(diffParts(a, c)).toEqual([]);
    expect(stateHash(c)).toBe(stateHash(a));
  });

  it("costo: la pasada del día con guerra y amenaza en una colonia grande queda en lo holgado", () => {
    const sim = valle(51, 300, 64);
    const mod = rarezasGuerraOf(sim)!;
    const d = defensaOf(sim)!;
    const g = d.guardia.slice();
    d.activo = true;
    d.guardia = g;
    d.ganasHook = () => ({ nombre: "los Rok", afilan: true });
    llegan(sim);
    const N = 200;
    const t0 = performance.now();
    for (let k = 0; k < N; k++) mod.run();
    const ms = (performance.now() - t0) / N;
    expect(ms).toBeLessThan(perfLimit(1, 4));
  });
});
