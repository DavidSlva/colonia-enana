/**
 * MD2 · Ruego, Marcas y Vigilia (docs/diseno.md, "Magia y dioses", fichas M1 a M3 y "Ficha de vista MD2").
 * Sin uso, la partida es la de antes; la exposición abre las técnicas; las marcas sostienen y se gastan; un desborde
 * tiene su causa y, si daña, su señal antes; guardar y seguir es igual a no guardar; el costo es chico.
 */
import { describe, expect, it } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { stateHash } from "../hash";
import { TICKS_PER_DAY } from "../calendar";
import { worldCase, hashParts, checkSaveResume, type ResumeCase } from "../testing/guardado";
import { LIMITES } from "../../content/types";
import { MAGIA_MD2 } from "../../content/magia";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { MAGIA_BLOB, MAGIA_STREAM, MAGIA_DESBORDE_STREAM, DON_SUFICIENTE, HONDURA_SOLOS } from "./api";
import { magiaOf, MagiaEstado, type Magia } from "./index";
import { VUELTA_DIAS } from "./marcas";
import { saberOf } from "../saber";
import { diosesOf } from "../dioses";
import { prepararDios, sostener } from "../dioses/testkit";
import { eventsOf } from "../events";
import { Activity, Tier } from "../agents";
import { Tile } from "../map";
import { spoilageOf } from "../systems/lugar";
import { stoneAgeOf } from "../systems/stoneage";
import { perfLimit } from "../testing/perf";
import type { DificultadId } from "../../content/dificultad";

const DIA = TICKS_PER_DAY;
const IDX = new Map(DESCUBRIMIENTOS.map((d, i) => [d.id, i]));

function partida(seed: number, register: Parameters<typeof registerSystems>[1] = {}) {
  const c = worldCase(seed, 0, []);
  const sim = new Sim(c.sim);
  registerSystems(sim, { ...c.register, ...register });
  const st = c.newState?.();
  return {
    sim,
    step: (dias: number, cada?: (s: Sim) => void) => {
      for (let t = 0; t < dias * DIA; t++) {
        if (sim.tick % DIA === 0) {
          c.daily?.(sim, st);
          cada?.(sim);
        }
        sim.step();
      }
    },
  };
}

/** Las personas vivas N0 (nameId). */
function vivos(sim: Sim): number[] {
  const ag = sim.agents;
  const out: number[] = [];
  for (let a = 0; a < ag.count; a++) if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead && ag.nameId[a] >= 0) out.push(ag.nameId[a]);
  return out;
}

/** La persona con más don (con don suficiente: si nadie lo tiene, se le sube la imaginación y la devoción). */
function conDon(sim: Sim, mg: Magia): number {
  const ps = vivos(sim).sort((a, b) => mg.don(b) - mg.don(a) || a - b);
  expect(mg.don(ps[0])).toBeGreaterThanOrEqual(DON_SUFICIENTE);
  return ps[0];
}

/** Abre a mano lo arcano (como si la colonia lo hubiera visto) y le da el saber `id` a `p`. */
function ensenar(sim: Sim, mg: Magia, p: number, id: string): void {
  if (!mg.st.abiertos.includes(id)) mg.st.abiertos.push(id);
  mg.registrar();
  saberOf(sim)!.darSaber(p, IDX.get(id)!);
}

/** Una casilla abierta en un nivel bajo tierra con espacio alrededor (para la marca de firmeza). */
function huecoHondo(sim: Sim): number {
  const m = sim.map;
  for (let z = 1; z < m.d; z++)
    for (let y = 3; y < m.h - 3; y++)
      for (let x = 3; x < m.w - 3; x++) {
        const i = m.idx(x, y, z);
        if (m.tiles[i] !== Tile.Open) continue;
        let n = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (m.tiles[m.idx(x + dx, y + dy, z)] === Tile.Open) n++;
        if (n >= 6) return i;
      }
  return -1;
}

/** Apaga los lugares de poder de la semilla (como los apaga un desborde de la Vigilia): no se hallan ni se velan. */
function apagarLugares(sim: Sim): void {
  const mg = magiaOf(sim);
  if (mg) for (let n = 0; n < mg.semilla.length; n++) mg.lugarG(n).apagado = true;
}

describe("MD2 · sin uso, la partida es la de antes", () => {
  for (const seed of [1, 2026])
    it(`semilla ${seed}: 60 días con y sin el módulo dan las mismas partes, sin bloque ni flujos`, () => {
      // Sin las salas solas (2026-12-24): al cavar hallan un lugar de la semilla y alguien con don aprende a velar.
      // Y con los lugares de poder de la semilla apagados (David, 2026-12-25): con el derrumbe en el vano (columnas) la
      // colonia de la semilla 1 llega a uno el día 17. Se apagan en las dos partidas para que el escenario sea el mismo
      // (sin el módulo no hay lugares que apagar).
      const a = partida(seed, { cava: false });
      const b = partida(seed, { magia: false, cava: false });
      apagarLugares(a.sim);
      apagarLugares(b.sim);
      a.step(60);
      b.step(60);
      expect(hashParts(a.sim)).toEqual(hashParts(b.sim));
      expect(stateHash(a.sim)).toBe(stateHash(b.sim));
      expect(a.sim.saveHooks.has(MAGIA_BLOB)).toBe(false);
      expect(a.sim.rngs.has(MAGIA_STREAM)).toBe(false);
      expect(a.sim.rngs.has(MAGIA_DESBORDE_STREAM)).toBe(false);
      // Los fundadores no traen saber arcano y nadie lo indaga sin verlo.
      const sa = saberOf(a.sim)!;
      for (const id of ["palabra_que_pide", "velar", "marca_tallada", "runas_sostienen"]) {
        expect(sa.has(id), id).toBe(false);
        expect(sa.lineD.includes(IDX.get(id)!), id).toBe(false);
      }
    }, 240_000);

  it("el don sale de la semilla y la persona: más o menos uno de cada cuatro lo tiene", () => {
    let con = 0;
    let n = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const p = partida(seed);
      const mg = magiaOf(p.sim)!;
      for (const q of vivos(p.sim)) {
        n++;
        if (mg.don(q) >= DON_SUFICIENTE) con++;
        expect(mg.don(q)).toBe(mg.don(q));
      }
    }
    // eslint-disable-next-line no-console
    console.log(`[magia] don: ${con}/${n} con don suficiente`);
    expect(con / n).toBeGreaterThan(0.12);
    expect(con / n).toBeLessThan(0.45);
  }, 120_000);
});

describe("MD2 · Ruego (DiosesApi.pedir)", () => {
  it("un dios despierto expone La palabra que pide; quien la sabe le ruega y el dios responde", () => {
    const p = partida(3);
    const e = prepararDios(p.sim, { esfera: "fuego" });
    const dz = diosesOf(p.sim)!;
    p.step(34, (s) => {
      if (!dz.despierto(e)) sostener(s, e);
    });
    expect(dz.despierto(e)).toBe(true);
    const mg = magiaOf(p.sim)!;
    expect(mg.activo).toBe(true);
    expect(mg.st.abiertos).toContain("palabra_que_pide");
    expect(p.sim.saveHooks.has(MAGIA_BLOB)).toBe(true);
    const sa = saberOf(p.sim)!;
    const d = IDX.get("palabra_que_pide")!;
    expect(sa.has("palabra_que_pide") || sa.lineD.includes(d)).toBe(true);
    // Le enseñamos a quien más don tiene y le pedimos al dios.
    const q = conDon(p.sim, mg);
    ensenar(p.sim, mg, q, "palabra_que_pide");
    sostener(p.sim, e, 60);
    const r = mg.rogar(e, "fuego", q, "es invierno");
    expect(r).toBe("si");
    expect(mg.hondura(q)).toBeGreaterThan(0);
    expect(mg.hondura(q)).toBeLessThanOrEqual(HONDURA_SOLOS);
    expect(p.sim.cronica!.facts({ prefijo: "magia:ruego" } as never).length).toBe(1);
    expect(p.sim.rngs.has(MAGIA_DESBORDE_STREAM)).toBe(true);
    // La ficha lo dice: don, hondura y su causa.
    const f = mg.ficha(q)!;
    expect(f.conDon).toBe(true);
    expect(f.hondura).toBe(mg.hondura(q));
    expect(f.causa.length).toBeGreaterThan(0);
    // Un segundo ruego la misma estación no lo concede (el dios ya dio).
    const r2 = mg.rogar(e, "fuego", q, "es invierno");
    expect(r2).not.toBe("si");
    expect(p.sim.cards.some((c) => c.source === "magia:ruego:no")).toBe(true);
  }, 120_000);
});

describe("MD2 · Marcas", () => {
  function conMarca(seed: number, dif?: DificultadId) {
    const p = partida(seed, dif ? { dificultad: dif } : {});
    p.step(3);
    const mg = magiaOf(p.sim)!;
    const q = conDon(p.sim, mg);
    ensenar(p.sim, mg, q, "marca_tallada");
    return { ...p, mg, q };
  }

  it("la de firmeza sostiene el techo a 5 casillas (st.arcano.derrumbe) con firma; se gasta y se repasa", () => {
    const { sim, mg, q } = conMarca(5);
    const i = huecoHondo(sim);
    expect(i).toBeGreaterThanOrEqual(0);
    sim.stock.ore += 5;
    const ore0 = sim.stock.ore;
    // Que no se desborde en esta prueba (hondura 0, oficio alto): se mira aparte.
    expect(mg.grabarYa("firmeza", i, q)).toBe(true);
    expect(sim.stock.ore).toBe(ore0 - 1);
    const m = mg.st.marcas[0];
    const arc = eventsOf(sim)!.ctx.st.arcano;
    if (!m.invertida) {
      const cerca = sim.map.idx(sim.map.xOf(i) + 3, sim.map.yOf(i), sim.map.zOf(i));
      const lejos = sim.map.idx(Math.min(sim.map.w - 1, sim.map.xOf(i) + 9), sim.map.yOf(i), sim.map.zOf(i));
      expect(arc.derrumbe(cerca)).toContain(sim.names[q].split(" ")[0]);
      expect(arc.derrumbe(lejos)).toBeNull();
    }
    expect(mg.tarjeta(i).join(" ")).toContain("Tramo");
    // Se gasta: 60 días sin repaso (Nada) llega al tramo 3; con Lo de siempre la repasan.
    mg.ajustar("nada");
    for (let k = 0; k < 60; k++) mg.dia1();
    expect(m.desgaste).toBeGreaterThanOrEqual(50);
    mg.ajustar("siempre");
    for (let k = 0; k < 3; k++) mg.dia1();
    if (!m.invertida) expect(m.desgaste).toBeLessThan(50);
  }, 120_000);

  it("la de frescor parte lo que se pudre (st.arcano.podrir) y lo cuenta", () => {
    const { sim, mg, q } = conMarca(6);
    sim.stock.food += 200;
    const antes = spoilageOf(sim);
    if (eventsOf(sim)!.ctx.st.arcano.podrir(-1) !== 100) throw new Error("podrir debía ser 100 sin marcas");
    // Hueso para la ceniza.
    stoneAgeOf(sim)!.bone += 3;
    expect(mg.grabarYa("frescor", huecoHondo(sim), q)).toBe(true);
    const m = mg.st.marcas[0];
    if (m.invertida) return; // lo mira la prueba de desbordes
    expect(eventsOf(sim)!.ctx.st.arcano.podrir(-1)).toBe(50);
    const despues = spoilageOf(sim);
    if (antes.loss > 1) expect(despues.loss).toBeLessThan(antes.loss);
  }, 120_000);

  it("un desborde de marca: primero late al revés (señal con borrar), a los días obra; la causa dice qué pesó; nadie muere", () => {
    const { sim, mg, q, step } = conMarca(7, "caotico");
    const i = huecoHondo(sim);
    sim.stock.ore += 80;
    let m = null as null | (typeof mg.st.marcas)[number];
    for (let k = 0; k < 60 && !m; k++) {
      mg.lanzador(q) ? (mg.lanzador(q)!.h = 50) : mg.usar(q, 50, "marca", "firmeza");
      mg.st.marcas = [];
      mg.grabarYa("firmeza", i, q);
      if (mg.st.marcas[0]?.invertida) m = mg.st.marcas[0];
    }
    expect(m).not.toBeNull();
    const senal = sim.cards.find((c) => c.source === "magia:desborde:marca:invertida")!;
    expect(senal).toBeTruthy();
    expect(senal.title).toBe(MAGIA_MD2.desborde.senalTitulo);
    expect(senal.text).toContain("Pesó:");
    expect(senal.text).toContain("hondura");
    // eslint-disable-next-line no-console
    console.log(`[magia] desborde: «${senal.title}» ${senal.text}`);
    expect(mg.tarjeta(i).join(" ")).toContain("al revés");
    expect(mg.st.desbordes.length).toBeGreaterThan(0);
    const muertos0 = vivos(sim).length;
    const t0 = [...sim.map.tiles];
    step(VUELTA_DIAS + 1);
    const vuelta = sim.cards.find((c) => c.source === "magia:vuelta:firmeza");
    expect(vuelta).toBeTruthy();
    expect(sim.cards.indexOf(senal)).toBeLessThan(sim.cards.indexOf(vuelta!));
    expect(vivos(sim).length).toBe(muertos0);
    const cambio = t0.some((t, k) => t !== sim.map.tiles[k]);
    expect(cambio).toBe(true);
  }, 120_000);

  it("borrar la marca que late al revés la quita antes de que obre", () => {
    const { sim, mg, q, step } = conMarca(8, "caotico");
    const i = huecoHondo(sim);
    sim.stock.ore += 80;
    let ok = false;
    for (let k = 0; k < 60 && !ok; k++) {
      mg.lanzador(q) ? (mg.lanzador(q)!.h = 50) : mg.usar(q, 50, "marca", "firmeza");
      mg.st.marcas = [];
      mg.grabarYa("firmeza", i, q);
      ok = !!mg.st.marcas[0]?.invertida;
    }
    expect(ok).toBe(true);
    sim.apply({ type: "magia", act: "borrar", pos: i });
    expect(mg.st.marcas.length).toBe(0);
    step(VUELTA_DIAS + 1);
    expect(sim.cards.some((c) => c.source === "magia:vuelta:firmeza")).toBe(false);
  }, 120_000);
});

describe("MD2 · Vigilia y el ajuste", () => {
  it("el ajuste Nada apaga lo arcano solo; Que vele saca su carta con la hondura", () => {
    const p = partida(9);
    p.step(2);
    const mg = magiaOf(p.sim)!;
    const q = conDon(p.sim, mg);
    ensenar(p.sim, mg, q, "velar");
    // Un lugar hallado junto a quien vela (si la semilla no trae, la prueba no aplica).
    if (!mg.semilla.length) return;
    mg.lugarG(0).revelado = true;
    p.sim.apply({ type: "magia", act: "ajuste", n: 0 });
    expect(mg.st.ajuste).toBe("nada");
    const h0 = mg.hondura(q);
    for (let k = 0; k < 5; k++) mg.dia1();
    expect(mg.hondura(q)).toBe(h0);
    p.sim.apply({ type: "magia", act: "vigilia", persona: q });
    const c = p.sim.cards.find((x) => x.source === "magia:vigilia");
    expect(c).toBeTruthy();
    expect(c!.text).toContain("hondura");
    expect(c!.options![c!.options!.length - 1]).toBe(MAGIA_MD2.vigilia.no);
  }, 120_000);
});

describe("MD2 · guardar y seguir, determinismo", () => {
  const caso = (seed: number): ResumeCase => {
    const base = worldCase(seed, 0, []);
    return {
      ...base,
      daily: (s, st) => {
        base.daily?.(s, st);
        const dia = Math.floor(s.tick / DIA) + 1;
        const mg = magiaOf(s)!;
        if (dia === 3) {
          const q = vivos(s).sort((a, b) => mg.don(b) - mg.don(a) || a - b)[0];
          ensenar(s, mg, q, "marca_tallada");
          s.stock.ore += 4;
          mg.lanzador(q) ? (mg.lanzador(q)!.h = 40) : mg.usar(q, 40, "marca", "firmeza");
          mg.grabarYa("firmeza", huecoHondo(s), q);
        }
      },
      ticks: 8 * DIA,
      saves: [3 * DIA + 400, 5 * DIA],
      every: 50,
    };
  };

  it("guardar con una marca (y su hondura) es igual que no guardar", () => {
    const r = checkSaveResume(caso(11));
    expect(r.diverged).toBeNull();
    expect(r.reference.saveHooks.has(MAGIA_BLOB)).toBe(true);
  }, 240_000);

  it("dos partidas iguales dan el mismo hash; el bloque se lee igual", () => {
    const a = checkSaveResume(caso(12)).reference;
    const b = checkSaveResume(caso(12)).reference;
    expect(stateHash(a)).toBe(stateHash(b));
    const blob = a.saveHooks.get(MAGIA_BLOB)!();
    expect(MagiaEstado.deserialize(blob).serialize()).toEqual(blob);
  }, 240_000);
});

describe("MD2 · textos y costo", () => {
  it("los textos caben", () => {
    const malos: string[] = [];
    const mirar = (o: unknown, k: string) => {
      if (typeof o === "string") {
        const tope = /titulo|Titulo/.test(k) ? LIMITES.titulo : /\.(marca\.(si|no|noAqui|borrar)|ficha\.velar|vigilia\.(porLinea|porVision|porDios|no))$/.test(k) ? LIMITES.opcion : LIMITES.texto;
        if (o.length > tope) malos.push(`${k} (${o.length} > ${tope})`);
      } else if (o && typeof o === "object") for (const [kk, v] of Object.entries(o)) mirar(v, `${k}.${kk}`);
    };
    mirar(MAGIA_MD2, "MAGIA_MD2");
    expect(malos).toEqual([]);
    expect(MAGIA_MD2.pesa.length).toBeLessThanOrEqual(LIMITES.etiquetaAnimo);
  });

  it("la pasada del día, con marcas y quien usa lo arcano", () => {
    const p = partida(13);
    p.step(2);
    const mg = magiaOf(p.sim)!;
    const q = conDon(p.sim, mg);
    ensenar(p.sim, mg, q, "marca_tallada");
    ensenar(p.sim, mg, q, "velar");
    p.sim.stock.ore += 10;
    for (let k = 0; k < 6; k++) mg.grabarYa("firmeza", huecoHondo(p.sim) + k, q);
    const t0 = performance.now();
    for (let k = 0; k < 50; k++) mg.dia1();
    const ms = (performance.now() - t0) / 50;
    const arc = eventsOf(p.sim)!.ctx.st.arcano;
    const t1 = performance.now();
    for (let k = 0; k < 10_000; k++) arc.derrumbe(k);
    const us = ((performance.now() - t1) / 10_000) * 1000;
    // eslint-disable-next-line no-console
    console.log(`[magia] pasada del día: ${ms.toFixed(3)} ms; derrumbe: ${us.toFixed(2)} µs por consulta con ${mg.st.marcas.length} marcas`);
    expect(ms).toBeLessThan(perfLimit(1, 10));
    expect(us).toBeLessThan(perfLimit(20, 10));
  }, 120_000);
});
