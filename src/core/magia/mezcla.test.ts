/**
 * MD4 · la Mezcla y la Callada (docs/diseno.md, fichas M4 y M5, "Ficha de vista MD4"; decisión "MD4").
 * Sin uso, nada cambia; el ungüento entra a la enfermería por el hueco de E2; los brebajes piden esencia, obran y se
 * piden; la olla que estalla silba antes; hablar con un muerto devuelve un saber perdido a medias con su precio y los
 * muertos nunca se levantan; el bloque FORMAT 1 de MD2 carga; guardar y seguir es igual a no guardar; el costo es chico.
 */
import { describe, expect, it } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { stateHash } from "../hash";
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../calendar";
import { worldCase, checkSaveResume, type ResumeCase } from "../testing/guardado";
import { LIMITES } from "../../content/types";
import { MAGIA_MD4 } from "../../content/magia";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { MAGIA_BLOB, MAGIA_FORMAT, DON_SUFICIENTE } from "./api";
import { magiaOf, MagiaEstado, type Magia } from "./index";
import { remedio, velocidad, PUNTOS_UNGUENTO, PIDE_DIAS, SABER_OLLA } from "./mezcla";
import { tumbas, perdidosDe, SABER_CALLADA } from "./callada";
import { saberOf } from "../saber";
import { SaberEstado } from "../saber/api";
import { enfermeriaOf } from "../enfermeria";
import { crianzaOf } from "../criaturas/crianza";
import { eventsOf } from "../events";
import { Activity, Tier } from "../agents";
import { vistaOf } from "../systems/vista";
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
    step: (dias: number) => {
      for (let t = 0; t < dias * DIA; t++) {
        if (sim.tick % DIA === 0) c.daily?.(sim, st);
        sim.step();
      }
    },
  };
}
function vivos(sim: Sim): number[] {
  const ag = sim.agents;
  const out: number[] = [];
  for (let a = 0; a < ag.count; a++) if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead && ag.nameId[a] >= 0) out.push(ag.nameId[a]);
  return out;
}
function conDon(sim: Sim, mg: Magia, salvo = -1): number {
  const ps = vivos(sim).filter((q) => q !== salvo).sort((a, b) => mg.don(b) - mg.don(a) || a - b);
  expect(mg.don(ps[0])).toBeGreaterThanOrEqual(DON_SUFICIENTE);
  return ps[0];
}
function ensenar(sim: Sim, mg: Magia, p: number, id: string): void {
  if (!mg.st.abiertos.includes(id)) mg.st.abiertos.push(id);
  mg.registrar();
  saberOf(sim)!.darSaber(p, IDX.get(id)!);
}

/** Un muerto con tumba que era el único que sabía algo (y ya se perdió). Devuelve [muerto, id del saber, tumba]. */
function muertoQueSabia(sim: Sim, step: (d: number) => void, salvo: number): [number, string, number] {
  const sa = saberOf(sim)!;
  const d = DESCUBRIMIENTOS.findIndex((x, k) => x.domain !== "arcano" && sa.state[k] !== SaberEstado.Sabido && !x.common);
  expect(d).toBeGreaterThanOrEqual(0);
  const m = vivos(sim).find((q) => q !== salvo)!;
  sa.darSaber(m, d);
  const ag = sim.agents;
  const a = magiaOf(sim)!.people!.agentOf[m];
  ag.activity[a] = Activity.Dead;
  const pos = ag.pos[a];
  step(3);
  if (sa.state[d] !== SaberEstado.Olvidado) sa.lose(d, false);
  if (!tumbas(magiaOf(sim)!).some((t) => t.m === m)) vistaOf(sim)!.tumba(pos, m, -1);
  const t = tumbas(magiaOf(sim)!).find((x) => x.m === m)!;
  expect(t).toBeTruthy();
  return [m, DESCUBRIMIENTOS[d].id, t.pos];
}

/** Apaga los lugares de poder de la semilla (como en "MD2 · sin uso" de magia.test.ts): no se hallan ni se velan. */
function apagarLugares(sim: Sim): void {
  const mg = magiaOf(sim);
  if (mg) for (let n = 0; n < mg.semilla.length; n++) mg.lugarG(n).apagado = true;
}

describe("MD4 · sin uso, nada cambia", () => {
  it("60 días con y sin el módulo: el mismo hash y nadie sabe la olla ni la Callada", () => {
    // Sin las salas solas (2026-12-24): al cavar hallan un lugar de la semilla y alguien con don aprende a velar.
    // Y con los lugares de poder de la semilla apagados en las dos partidas (David, 2026-12-25: "Sí, y decidan solos"),
    // igual que en "MD2 · sin uso": con el derrumbe en el vano (columnas) la colonia de la semilla 1 llega a uno.
    const a = partida(1, { cava: false });
    const b = partida(1, { magia: false, cava: false });
    apagarLugares(a.sim);
    apagarLugares(b.sim);
    a.step(60);
    b.step(60);
    expect(stateHash(a.sim)).toBe(stateHash(b.sim));
    expect(a.sim.saveHooks.has(MAGIA_BLOB)).toBe(false);
    const sa = saberOf(a.sim)!;
    for (const id of [SABER_OLLA, SABER_CALLADA]) expect(sa.has(id) || sa.lineD.includes(IDX.get(id)!), id).toBe(false);
    // El hueco de E2 está conectado, pero sin vasijas no da nada.
    expect(remedio(magiaOf(a.sim)!, 0)).toBe(0);
  }, 240_000);
});

describe("MD4 · la Mezcla", () => {
  it("el ungüento: con musgo y heridos se cuece solo, y entra a la atención por el hueco de E2", () => {
    const p = partida(21);
    p.step(2);
    const sim = p.sim;
    const mg = magiaOf(sim)!;
    const q = conDon(sim, mg);
    ensenar(sim, mg, q, SABER_OLLA);
    const e2 = enfermeriaOf(sim)!.e2;
    e2.musgo = 3;
    const h = vivos(sim).find((x) => x !== q)!;
    const ctx = eventsOf(sim)!.ctx;
    ctx.st.injuries.set(h, { g: 0, u: sim.tick + 5 * DIA });
    mg.dia1();
    const ung = mg.st.md4.vasijas.filter((v) => v.k === "unguento");
    expect(ung.length).toBe(1);
    expect(e2.musgo).toBe(2);
    expect(mg.hondura(q)).toBeGreaterThan(0);
    expect(sim.cronica!.facts({ prefijo: "magia:mezcla" } as never).length).toBeGreaterThan(0);
    // La atención con ungüento suma sus puntos (y lo gasta); sin ungüento, el remedio de siempre.
    const con = e2.tratar(q, "corte", true);
    expect(mg.st.md4.vasijas.length).toBe(0);
    const sin = e2.tratar(q, "corte", true);
    expect(con.remedio).toBeGreaterThan(sin.remedio);
    expect(con.remedio - sin.remedio).toBeLessThanOrEqual(PUNTOS_UNGUENTO[4]);
    // La tarjeta de la hoguera dice las vasijas.
    mg.dia1();
    const pos = stoneAgeOf(sim)!.hearthPos[0];
    if (pos !== undefined && mg.st.md4.vasijas.length) expect(mg.tarjeta(pos).join(" ")).toContain("Ungüento");
  }, 120_000);

  it("un brebaje pide esencia de criatura: su carta dice grado y riesgo; obra, se ve en la ficha y, tomado seguido, lo piden", () => {
    const p = partida(22);
    p.step(2);
    const sim = p.sim;
    const mg = magiaOf(sim)!;
    const q = conDon(sim, mg);
    ensenar(sim, mg, q, SABER_OLLA);
    const cr = crianzaOf(sim);
    if (!cr) return; // sin criaturas no hay esencia
    const b = vivos(sim).find((x) => x !== q)!;
    expect(mg.ficha(b)?.brebaje ?? false).toBe(false); // sin material, no hay botón
    cr.sumar("hueso_suena", 2); // esencia de profundidad: el brebaje del ojo
    sim.apply({ type: "magia", act: "brebaje", persona: b });
    const card = sim.cards.find((c) => c.source === "magia:brebaje")!;
    expect(card).toBeTruthy();
    expect(card.text).toContain("hueso que suena");
    expect(card.text).toContain("Mal hecho");
    // eslint-disable-next-line no-console
    console.log(`[magia] brebaje: «${card.title}» ${card.text}`);
    sim.apply({ type: "choose", card: card.id, option: 0 });
    expect(cr.materia.get("hueso_suena")).toBe(1);
    const toma = mg.st.md4.tomas.find((t) => t.p === b);
    const mal = !toma;
    if (!mal) {
      expect(toma!.k).toBe("ojo");
      expect(velocidad(mg, b, 0, 100)).toBe(125);
      expect(velocidad(mg, b, 3, 100)).toBe(100);
      expect(mg.ficha(b)!.obra!.join(" ")).toContain("Brebaje del ojo");
    }
    expect(mg.ficha(b)!.obra!.join(" ")).toContain(`día ${mg.dia + PIDE_DIAS}`); // avisa antes de que lo pidan
    // Otro antes de PIDE_DIAS: lo piden una estación.
    mg.st.md4.tomas = mg.st.md4.tomas.filter((t) => t.p !== b);
    sim.apply({ type: "magia", act: "brebaje", persona: b });
    const c2 = sim.cards.find((c) => c.source === "magia:brebaje")!;
    expect(c2.text).toContain("lo pedirá");
    sim.apply({ type: "choose", card: c2.id, option: 0 });
    expect(mg.st.md4.piden.some((x) => x[0] === b)).toBe(true);
    expect(mg.ficha(b)!.obra!.join(" ")).toContain("Pide el brebaje");
  }, 120_000);

  it("la olla que estalla silba antes (señal con Apartar); si nadie la aparta, quema leve y nadie muere", () => {
    const p = partida(23, { dificultad: "caotico" as DificultadId });
    p.step(2);
    const sim = p.sim;
    const mg = magiaOf(sim)!;
    const q = conDon(sim, mg);
    ensenar(sim, mg, q, SABER_OLLA);
    const e2 = enfermeriaOf(sim)!.e2;
    const ctx = eventsOf(sim)!.ctx;
    const h = vivos(sim).find((x) => x !== q)!;
    for (let k = 0; k < 120 && !mg.st.md4.olla; k++) {
      e2.musgo = 5;
      mg.st.md4.vasijas = [];
      mg.lanzador(q) ? (mg.lanzador(q)!.h = 55) : mg.usar(q, 55, "mezcla", "ungüento");
      ctx.st.injuries.set(h, { g: 0, u: sim.tick + 5 * DIA });
      ctx.st.injuries.delete(q);
      mg.dia1();
    }
    expect(mg.st.md4.olla).not.toBeNull();
    const senal = sim.cards.find((c) => c.source === "magia:desborde:mezcla:estalla")!;
    expect(senal.title).toBe(MAGIA_MD4.desborde.silbaTitulo);
    expect(senal.text).toContain("Pesó:");
    const pos = mg.st.md4.olla!.pos;
    if (pos >= 0) expect(mg.tarjetaMd4(pos).apartar).toBe(true);
    // eslint-disable-next-line no-console
    console.log(`[magia] señal: «${senal.title}» ${senal.text}`);
    const n0 = vivos(sim).length;
    p.step(2);
    const vuelta = sim.cards.find((c) => c.source === "magia:vuelta:estalla")!;
    expect(vuelta).toBeTruthy();
    expect(sim.cards.indexOf(senal)).toBeLessThan(sim.cards.indexOf(vuelta));
    const inj = ctx.st.injuries.get(q);
    expect(inj?.g).toBe(0); // leve
    expect(vivos(sim).length).toBe(n0);
  }, 120_000);

  it("apartar la olla que silba evita la quemadura", () => {
    const p = partida(24, { dificultad: "caotico" as DificultadId });
    p.step(2);
    const sim = p.sim;
    const mg = magiaOf(sim)!;
    const q = conDon(sim, mg);
    ensenar(sim, mg, q, SABER_OLLA);
    const e2 = enfermeriaOf(sim)!.e2;
    const ctx = eventsOf(sim)!.ctx;
    const h = vivos(sim).find((x) => x !== q)!;
    for (let k = 0; k < 120 && !mg.st.md4.olla; k++) {
      e2.musgo = 5;
      mg.st.md4.vasijas = [];
      mg.lanzador(q) ? (mg.lanzador(q)!.h = 55) : mg.usar(q, 55, "mezcla", "ungüento");
      ctx.st.injuries.set(h, { g: 0, u: sim.tick + 5 * DIA });
      ctx.st.injuries.delete(q);
      mg.dia1();
    }
    expect(mg.st.md4.olla).not.toBeNull();
    sim.apply({ type: "magia", act: "apartar" });
    expect(mg.st.md4.olla).toBeNull();
    mg.dia1();
    expect(sim.cards.some((c) => c.source === "magia:vuelta:estalla")).toBe(false);
  }, 120_000);
});

describe("MD4 · la Callada", () => {
  it("hablar con un muerto en su tumba: la carta dice el precio; vuelve el saber perdido a medias, envejece, ofende; nadie se levanta", () => {
    const p = partida(25);
    p.step(2);
    const sim = p.sim;
    const mg = magiaOf(sim)!;
    const h = conDon(sim, mg);
    ensenar(sim, mg, h, SABER_CALLADA);
    const [m, id, pos] = muertoQueSabia(sim, p.step, h);
    expect(perdidosDe(mg, m)).toContain(id);
    const t = mg.tarjetaMd4(pos);
    expect(t.lineas.join(" ")).toContain(DESCUBRIMIENTOS[IDX.get(id)!].name);
    expect(t.hablar).toBe(m);
    const edad0 = magiaOf(sim)!.people!.ageOf(h);
    const born0 = magiaOf(sim)!.people!.born[h];
    sim.apply({ type: "magia", act: "callada", pos });
    const card = sim.cards.find((c) => c.source === "magia:callada")!;
    expect(card).toBeTruthy();
    expect(card.text).toContain("envejece dos años");
    expect(card.text).toContain("Hondura");
    expect(card.options[card.options.length - 1]).toBe(MAGIA_MD4.callada.no);
    // eslint-disable-next-line no-console
    console.log(`[magia] callada: «${card.title}» ${card.text} [${card.options.join(" | ")}]`);
    const vivos0 = vivos(sim).length;
    sim.apply({ type: "choose", card: card.id, option: 0 });
    const sa = saberOf(sim)!;
    const d = IDX.get(id)!;
    expect(sa.state[d]).toBe(SaberEstado.Sabido);
    expect(sa.knows(h, d)).toBe(true);
    expect(sa.aMedias(h, d)).toBe(true);
    expect(magiaOf(sim)!.people!.born[h]).toBe(born0 - 2 * TICKS_PER_YEAR);
    expect(magiaOf(sim)!.people!.ageOf(h)).toBeGreaterThanOrEqual(edad0 + 1);
    expect(mg.hondura(h)).toBeGreaterThanOrEqual(60);
    expect(mg.ficha(h)!.obra!.join(" ")).toContain("a medias");
    const f = sim.cronica!.facts({ prefijo: "magia:callada" } as never);
    expect(f.length).toBeGreaterThan(0);
    // Los muertos hablan, nunca se levantan.
    expect(magiaOf(sim)!.people!.dead[m]).toBe(1);
    expect(vivos(sim).length).toBeLessThanOrEqual(vivos0);
    // Una vez por año.
    expect(mg.tarjetaMd4(pos).hablar).toBe(-1);
    // Guardado del saber a medias.
    const blob = sim.saveHooks.get("saber")!();
    expect(JSON.parse(new TextDecoder().decode(new Uint8Array(blob))).me).toEqual([d, h]);
  }, 120_000);
});

describe("MD4 · el bloque, guardar y seguir, determinismo", () => {
  it("un bloque FORMAT 1 de MD2 carga (sin Mezcla ni Callada) y se vuelve a guardar en FORMAT 2", () => {
    const v1 = { f: 1, aj: "aprieta", ab: ["marca_tallada"], la: [{ p: 3, h: 40, dia: 2, que: "marca", de: "firmeza", marcas: [2], vela: -1 }], ma: [], lu: [], pr: [], vi: [], na: [], pd: -1, rd: [], vd: -1, ef: [], pm: ["magia:marca"], de: [], id: 2, st: { ruegos: 0, respondidos: 0, marcas: 1, repasos: 0, sostuvo: 0, velas: 0, largas: 0, desbordes: 0, ahorroComida: 0 } };
    const buf = new TextEncoder().encode(JSON.stringify(v1)).buffer as ArrayBuffer;
    const s = MagiaEstado.deserialize(buf);
    expect(s.ajuste).toBe("aprieta");
    expect(s.lanzadores[0].h).toBe(40);
    expect(s.md4.vasijas).toEqual([]);
    const o = JSON.parse(new TextDecoder().decode(new Uint8Array(s.serialize())));
    expect(o.f).toBe(MAGIA_FORMAT);
    expect(MAGIA_FORMAT).toBe(2);
    expect(o.m4).toBeUndefined();
  });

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
          ensenar(s, mg, q, SABER_OLLA);
          ensenar(s, mg, q, SABER_CALLADA);
          enfermeriaOf(s)!.e2.musgo = 4;
          crianzaOf(s)?.sumar("escama_no_arde", 2);
          const h = vivos(s).find((x) => x !== q)!;
          eventsOf(s)!.ctx.st.injuries.set(h, { g: 0, u: s.tick + 6 * DIA });
          s.apply({ type: "magia", act: "brebaje", persona: h });
          const c = s.cards.find((k) => k.source === "magia:brebaje");
          if (c) s.apply({ type: "choose", card: c.id, option: 0 });
        }
      },
      ticks: 8 * DIA,
      saves: [3 * DIA + 400, 5 * DIA],
      every: 50,
    };
  };

  it("guardar con ungüento, un brebaje que obra y lo que se cuece es igual que no guardar", () => {
    const r = checkSaveResume(caso(26));
    expect(r.diverged).toBeNull();
    const mg = magiaOf(r.reference)!;
    expect(mg.st.stats.mezclas ?? 0).toBeGreaterThan(0);
  }, 240_000);

  it("dos partidas iguales dan el mismo hash; el bloque se lee igual", () => {
    const a = checkSaveResume(caso(27)).reference;
    const b = checkSaveResume(caso(27)).reference;
    expect(stateHash(a)).toBe(stateHash(b));
    const blob = a.saveHooks.get(MAGIA_BLOB)!();
    expect(MagiaEstado.deserialize(blob).serialize()).toEqual(blob);
  }, 240_000);
});

describe("MD4 · textos y costo", () => {
  it("los textos caben", () => {
    const malos: string[] = [];
    const mirar = (o: unknown, k: string) => {
      if (typeof o === "string") {
        const tope = /[Tt]itulo$/.test(k) ? LIMITES.titulo : /\.(si|no|darle|apartar|hablar|opSaber|opDejar|opVio)$/.test(k) ? LIMITES.opcion : /\.(pide|enfermo|calienta|durmio|ve|miedo|noSeVa|deMas)$/.test(k) && !k.includes("desborde") ? LIMITES.etiquetaAnimo : LIMITES.texto;
        if (o.length > tope) malos.push(`${k} (${o.length} > ${tope})`);
      } else if (o && typeof o === "object") for (const [kk, v] of Object.entries(o)) mirar(v, `${k}.${kk}`);
    };
    mirar(MAGIA_MD4, "MAGIA_MD4");
    expect(malos).toEqual([]);
  });

  it("la pasada del día con vasijas, brebajes y tumbas", () => {
    const p = partida(21);
    p.step(2);
    const mg = magiaOf(p.sim)!;
    const q = conDon(p.sim, mg);
    ensenar(p.sim, mg, q, SABER_OLLA);
    ensenar(p.sim, mg, q, SABER_CALLADA);
    enfermeriaOf(p.sim)!.e2.musgo = 50;
    const t0 = performance.now();
    for (let k = 0; k < 50; k++) mg.dia1();
    const ms = (performance.now() - t0) / 50;
    const t1 = performance.now();
    for (let i = 0; i < 2000; i++) mg.tarjetaMd4(i);
    const us = ((performance.now() - t1) / 2000) * 1000;
    // eslint-disable-next-line no-console
    console.log(`[magia] MD4 pasada del día: ${ms.toFixed(3)} ms; tarjeta: ${us.toFixed(2)} µs`);
    expect(ms).toBeLessThan(perfLimit(1, 10));
  }, 120_000);
});
