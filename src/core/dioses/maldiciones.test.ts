/**
 * MD3 · profanación, maldiciones y reliquias (docs/diseno.md, "Magia y dioses": "Las bendiciones y maldiciones de las
 * personas", "Reliquias y artefactos"; pruebas T1, T2, T3 corta, T6 y T7 de lo que toca a MD3).
 */
import { describe, expect, it } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { saveSim, loadSim } from "../save";
import { stateHash } from "../hash";
import { TICKS_PER_DAY } from "../calendar";
import { Activity } from "../agents";
import { worldCase, diffParts } from "../testing/guardado";
import { LIMITES } from "../../content/types";
import { MALDICIONES_MD3 } from "../../content/dioses";
import { MALDICIONES_DEF } from "../../content/magia";
import { Forma, Grado } from "../../content/formas";
import { MAT_PIEDRA } from "../../content/formas";
import { MALDICIONES_BLOB, MALDICION_STREAM, PODER_RELIQUIA } from "./api";
import { diosesOf } from "./index";
import { maldicionesOf } from "./maldiciones";
import { prepararDios, sostener } from "./testkit";
import { sociedadOf } from "../sociedad";
import { elaboracionOf, EXPUESTA } from "../elaboracion";
import { stoneAgeOf, stoneAgeSystemOf } from "../systems/stoneage";
import { perfLimit } from "../testing/perf";
import type { Esfera } from "../../content/types";
import type { DificultadId } from "../../content/dificultad";

const DIA = TICKS_PER_DAY;

function partida(seed: number, register: Parameters<typeof registerSystems>[1] = {}) {
  const c = worldCase(seed, 0, []);
  const sim = new Sim(c.sim);
  registerSystems(sim, { ...c.register, cava: false, ...register }); // sin las salas solas (2026-12-24): el maldito cambia de nivel al dormir abajo y la foto mira el de antes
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

function conDios(seed: number, esfera: Esfera, dificultad?: DificultadId) {
  const p = partida(seed, dificultad ? { dificultad } : {});
  const e = prepararDios(p.sim, { esfera });
  p.step(32, (s) => {
    if (!diosesOf(s)!.despierto(e)) sostener(s, e);
  });
  return { ...p, e, mod: diosesOf(p.sim)!, md: maldicionesOf(p.sim)! };
}

/** Una pieza con nombre de `dueno` en la repisa (la de un maestro). Devuelve su id estable. */
function piezaConNombre(sim: Sim, dueno: number): number {
  const el = elaboracionOf(sim)!;
  const k = el.nueva(Forma.Hoz, MAT_PIEDRA, Grado.Maestro, null, dueno, 0, -1);
  el.nombrar(k, "maestro", dueno);
  return el.nid[k];
}

const elegirCarta = (sim: Sim, source: string, option: number) => {
  const c = sim.cards.find((x) => x.source === source);
  expect(c, `carta ${source}`).toBeDefined();
  sim.apply({ type: "choose", card: c!.id, option });
  return c!;
};

describe("MD3 · profanar el altar: aviso antes, maldición el mismo día y cómo se levanta", () => {
  it("la tarjeta avisa; quitar el altar maldice a quien lo hizo, con su carta; rehacerlo la levanta", () => {
    const { sim, e, mod, md, step } = conDios(21, "sueno");
    expect(sim.saveHooks.has(MALDICIONES_BLOB)).toBe(false);
    expect(sim.rngs.has(MALDICION_STREAM)).toBe(false);
    const al = sociedadOf(sim)!.ritos[0].pos;
    expect(mod.tarjeta(al)).toContain(MALDICIONES_MD3.tarjeta);
    sim.apply({ type: "sociedad", act: "quitar_rito", pos: al } as never);
    expect(md.st.malditos.length).toBe(1);
    const m = md.st.malditos[0];
    expect(md.st.profanaciones[0].avisada).toBe(true);
    const carta = sim.cards.find((c) => c.source?.startsWith("maldicion:") && c.source.endsWith(":cae"))!;
    expect(carta.title).toBe(`Maldición: ${MALDICIONES_DEF[m.k].nombre}`);
    expect(carta.text).toContain(MALDICIONES_MD3.ordenTuya);
    expect(carta.porque).toContain(MALDICIONES_MD3.avisada);
    expect(sim.saveHooks.has(MALDICIONES_BLOB)).toBe(true);
    // La crónica: la profanación antes que la maldición (T3 corta).
    const fp = sim.cronica!.facts({ prefijo: "profanacion:altar" } as never);
    const fm = sim.cronica!.facts({ prefijo: `maldicion:${m.k}:cae` } as never);
    expect(fp.length).toBe(1);
    expect(fm.length).toBe(1);
    expect(fm[0].tick).toBeGreaterThanOrEqual(fp[0].tick);
    // Dejarlo así; rehacer el altar la levanta al día siguiente.
    sim.apply({ type: "choose", card: carta.id, option: 1 });
    step(1);
    expect(md.st.malditos.length).toBe(1);
    sociedadOf(sim)!.ritos.push({ pos: al, k: 0, desde: sim.tick, templo: false });
    step(1);
    expect(md.st.malditos.length).toBe(0);
    expect(sim.cards.some((c) => c.source === `maldicion:${m.k}:levanta`)).toBe(true);
    void e;
  }, 180_000);

  it("Prometer una reliquia la levanta ya y deja el voto (que se cumple al consagrar)", () => {
    const { sim, e, mod, md } = conDios(22, "fuego");
    sim.apply({ type: "sociedad", act: "quitar_rito", pos: sociedadOf(sim)!.ritos[0].pos } as never);
    const m = md.st.malditos[0];
    elegirCarta(sim, `maldicion:${m.k}:cae`, 0);
    expect(md.st.malditos.length).toBe(0);
    expect(mod.diosDe(e)!.votos.some((v) => v.que === MALDICIONES_MD3.votoReliquia)).toBe(true);
  }, 180_000);
});

describe("MD3 · las tres maldiciones", () => {
  it("el Desvelado no duerme; a las tres noches la colonia lo sabe y se puede apartar", () => {
    const { sim, e, md, step } = conDios(23, "sueno");
    const p = sociedadOf(sim)!.adultos()[0];
    md.maldecir(p, e, "altar", "Prueba.", false, 0, -1, "", "desvelado");
    const a = md.agente(p);
    let durmio = false;
    for (let k = 0; k < 4 * 24; k++) {
      step(1 / 24);
      if (sim.agents.activity[a] === Activity.Sleeping) durmio = true;
    }
    expect(durmio).toBe(false);
    const m = md.malditoDe(p)!;
    expect(m.noches).toBeGreaterThanOrEqual(3);
    expect(m.sabida).toBe(true);
    elegirCarta(sim, "maldicion:desvelado:sabida", 0);
    expect(m.apartado).toBe(true);
    expect(md.ficha(p)!.titulo).toBe("Maldito: El Desvelado");
  }, 180_000);

  it("el Seco agria lo que cocina (se pierde la tanda) y a los dos guisos se sabe", () => {
    const { sim, e, md, step } = conDios(24, "hongos");
    const p = sociedadOf(sim)!.adultos()[0];
    md.maldecir(p, e, "altar", "Prueba.", false, 0, -1, "", "seco");
    const a = md.agente(p);
    const sa = stoneAgeSystemOf(sim)!;
    const s = stoneAgeOf(sim)!;
    sim.stock.food += 20;
    for (let k = 0; k < 2; k++) {
      const f0 = sim.stock.food;
      const c0 = s.cooked;
      sa.completeCook(a);
      expect(s.cooked).toBe(c0);
      expect(sim.stock.food).toBeLessThan(f0);
    }
    step(1);
    expect(md.malditoDe(p)!.sabida).toBe(true);
  }, 180_000);

  it("el Mudado anda como criatura en las noches de su dios (sin criaturas, una fiera), nadie muere", () => {
    const { sim, e, md, step } = conDios(25, "piedra");
    const p = sociedadOf(sim)!.adultos()[0];
    md.maldecir(p, e, "altar", "Prueba.", false, 0, -1, "", "mudado");
    // "Nadie muere": cada uno de los que viven ahora sigue vivo al final (con el derrumbe en el vano, de las columnas,
    // la partida cambia y puede llegar alguien: contar cabezas ya no dice si alguien murió).
    const vivosDe = () => {
      const out: number[] = [];
      for (let a = 0; a < sim.agents.count; a++) if (sim.agents.activity[a] !== Activity.Dead) out.push(sim.agents.nameId[a]);
      return out;
    };
    const vivos = vivosDe();
    expect(vivos.length).toBe(sim.agents.alive);
    let especie = -2;
    for (let d = 0; d < 15; d++)
      step(1, (s) => {
        void s;
      });
    const m = md.malditoDe(p)!;
    expect(m.noches).toBeGreaterThanOrEqual(2);
    // La foto de la vista: en su noche, la especie.
    const z = sim.map.zOf(sim.agents.pos[md.agente(p)]);
    for (let k = 0; k < 80 && !(m.mudaDia === md.dia && sim.tick % DIA >= DIA / 2); k++) step(0.125);
    const f = mod3Foto(sim, z);
    const i = Array.from(f).findIndex((x, j) => j % 3 === 0 && x === md.agente(p));
    especie = f[i + 2];
    expect(especie).toBe(md.cuerpo(m));
    expect(especie).toBeGreaterThanOrEqual(0);
    const ahora = vivosDe();
    for (const q of vivos) expect(ahora, `persona ${q}`).toContain(q);
    expect(m.sabida).toBe(true);
  }, 180_000);
});

function mod3Foto(sim: Sim, z: number): Int32Array {
  return diosesOf(sim)!.foto(z, z).malditos ?? new Int32Array(0);
}

describe("MD3 · reliquias", () => {
  it("consagrar con tres toques: a la vista, +5 de poder; sacarla avisa, maldice al dueño; devolverla la levanta", () => {
    const { sim, e, mod, md } = conDios(26, "piedra");
    const duenos = sociedadOf(sim)!.adultos();
    const nid = piezaConNombre(sim, duenos[0]);
    piezaConNombre(sim, duenos[1]);
    const antes = mod.poder(e).total;
    sim.apply({ type: "reliquia", act: "proponer", dios: e });
    const c = sim.cards.find((x) => x.source === "dios:consagra")!;
    expect(c.options.length).toBe(3);
    sim.apply({ type: "choose", card: c.id, option: 0 });
    const el = elaboracionOf(sim)!;
    expect(md.st.reliquias.length).toBe(1);
    const nidR = md.st.reliquias[0].nid;
    expect(el.holder[el.porNid(nidR)]).toBe(EXPUESTA);
    sim.tick += DIA; // el poder es del día
    expect(mod.poder(e).total).toBeGreaterThanOrEqual(Math.min(100, antes + PODER_RELIQUIA - 1));
    expect(mod.poder(e).causas.some((r) => r.texto === "Reliquias consagradas")).toBe(true);
    sim.tick -= DIA;
    // Sacarla: primero el aviso; "Dejarla" no hace nada.
    sim.apply({ type: "reliquia", act: "sacar", pieza: nidR });
    elegirCarta(sim, "profanacion:aviso", 1);
    expect(md.st.reliquias.length).toBe(1);
    sim.apply({ type: "reliquia", act: "sacar", pieza: nidR });
    elegirCarta(sim, "profanacion:aviso", 0);
    expect(md.st.reliquias.length).toBe(0);
    expect(el.holder[el.porNid(nidR)]).toBe(-1);
    const m = md.st.malditos[0];
    expect(m.por).toBe("reliquia");
    expect(m.persona).toBe(sociedadOf(sim)!.duenoDe(nidR));
    // Devolverla (consagrarla otra vez) levanta la maldición.
    sim.cards = sim.cards.filter((x) => x.source !== "dios:consagra");
    md.st.pend = md.st.pend.filter((x) => x.tipo !== "consagrar");
    let vueltas = 0;
    while (!md.st.reliquias.some((r) => r.nid === nidR) && vueltas++ < 3) {
      sim.apply({ type: "reliquia", act: "proponer", dios: e });
      const cc = sim.cards.filter((x) => x.source === "dios:consagra").pop()!;
      const ofrece = md.st.pend.find((x) => x.card === cc.id)!.id;
      sim.apply({ type: "choose", card: cc.id, option: ofrece === nidR ? 0 : 1 });
      const otra = sim.cards.filter((x) => x.source === "dios:consagra").pop();
      if (otra && otra.id !== cc.id) sim.apply({ type: "choose", card: otra.id, option: 0 });
    }
    expect(md.st.reliquias.some((r) => r.nid === nidR)).toBe(true);
    expect(md.st.malditos.length).toBe(0);
    void nid;
  }, 180_000);
});

describe("MD3 · T1: guardar y seguir con una maldición y una reliquia", () => {
  it("guardar a mitad es igual que no guardar (hash cada día)", () => {
    const base = worldCase(27, 0, []);
    const a = new Sim(base.sim);
    registerSystems(a, base.register);
    const e = prepararDios(a, { esfera: "sueno" });
    const sa = base.newState?.();
    const paso = (s: Sim, st: unknown) => {
      if (s.tick % DIA === 0) {
        base.daily?.(s, st as never);
        if (!diosesOf(s)!.despierto(e)) sostener(s, e);
      }
      s.step();
    };
    while (a.tick < 33 * DIA) paso(a, sa);
    const md = maldicionesOf(a)!;
    const ad = sociedadOf(a)!.adultos();
    md.maldecir(ad[0], e, "altar", "Prueba.", false, 0, -1, "", "desvelado");
    md.maldecir(ad[1], e, "altar", "Prueba.", false, 0, -1, "", "mudado");
    piezaConNombre(a, ad[2]);
    a.apply({ type: "reliquia", act: "proponer", dios: e });
    while (a.tick < 34 * DIA + 700) paso(a, sa);
    const b = loadSim(saveSim(a));
    registerSystems(b, { ...base.register, world: undefined });
    const sb = JSON.parse(JSON.stringify(sa ?? null)) ?? undefined;
    expect(stateHash(b)).toBe(stateHash(a));
    while (a.tick < 38 * DIA) {
      paso(a, sa);
      paso(b, sb);
      if (a.tick % DIA === 0) expect(stateHash(b), `día ${a.tick / DIA}: ${diffParts(a, b).join(", ")}`).toBe(stateHash(a));
    }
    expect(maldicionesOf(b)!.st.malditos.length).toBe(2);
    expect(maldicionesOf(a)!.st.stats.noches).toBeGreaterThan(0);
  }, 300_000);
});

describe("MD3 · linaje (solo con maldicionLinaje)", () => {
  it("en Caótico, el hijo de un maldito la hereda con su carta; en Clásico, nunca", () => {
    for (const dif of ["caotico", "clasico"] as const) {
      const { sim, e, md } = conDios(28, "cielo", dif);
      const ad = sociedadOf(sim)!.adultos();
      md.maldecir(ad[0], e, "altar", "Prueba.", false, 0, -1, "", "seco");
      const pe = md.pe!;
      // Un "hijo" visto por primera vez: el último que existe, como si naciera hoy de la maldita.
      const q = ad[ad.length - 1];
      md.st.personas = q;
      pe.mother[q] = ad[0] + 1;
      let n = 0;
      for (let k = 0; k < 8 && !md.malditoDe(q); k++) {
        md.st.personas = q;
        md.dia1();
        n++;
      }
      if (dif === "caotico") {
        expect(md.malditoDe(q)?.k).toBe("seco");
        expect(sim.cards.some((c) => c.source === "maldicion:seco:linaje")).toBe(true);
      } else expect(md.malditoDe(q)).toBeUndefined();
      void n;
    }
  }, 300_000);
});

describe("MD3 · T7: los textos caben", () => {
  const llenar = (t: string) =>
    t.replace(/\{dios\}/g, "Ukramdoreth").replace(/\{a\.nombre\}/g, "Brandimor").replace(/\{mal\}/g, "El Desvelado")
      .replace(/\{pieza\}/g, "la hoz de pedernal «Ukramdo»").replace(/\{[a-z.]+\}/g, "100");
  it("ánimo ≤ 40, títulos ≤ 32, opciones ≤ 40, causas ≤ 120, cartas ≤ 230", () => {
    const T = MALDICIONES_MD3;
    const malos: string[] = [];
    const ver = (v: string, tope: number, k: string) => {
      if (llenar(v).length > tope) malos.push(`${k}: ${llenar(v).length} > ${tope}`);
    };
    for (const [k, v] of Object.entries(T.animo)) ver(v, LIMITES.etiquetaAnimo, k);
    for (const k of ["cartaTitulo", "sabidaTitulo", "linajeTitulo", "consagrarTitulo", "sacarTitulo", "levantadaTitulo"] as const) ver(T[k], LIMITES.titulo, k);
    for (const k of ["prometer", "dejar", "apartar", "queSiga", "consagrarla", "otra", "ahoraNo", "sacarla", "dejarla"] as const) ver(T[k], LIMITES.opcion, k);
    for (const k of ["tarjeta", "profanaAltar", "profanaReliquia", "ordenTuya", "avisada", "levantaAltar", "levantaReliquia", "levantaLinaje", "levantada", "muda", "consagrada", "perdida"] as const) ver(T[k], LIMITES.causa, k);
    for (const k of ["sabidaTexto", "linajeTexto", "consagrarTexto", "sacarTexto"] as const) ver(T[k], LIMITES.texto, k);
    ver(T.murio, LIMITES.cronica, "murio");
    expect(malos).toEqual([]);
  });
});

describe("MD3 · T6: costo", () => {
  it("la pasada del día y la de la noche, con malditos y reliquias", () => {
    const { sim, e, md } = conDios(29, "montana");
    const ad = sociedadOf(sim)!.adultos();
    for (let k = 0; k < Math.min(6, ad.length); k++) md.maldecir(ad[k], e, "altar", "Prueba.", false, 0, -1, "", (["desvelado", "seco", "mudado"] as const)[k % 3]);
    const t0 = performance.now();
    for (let k = 0; k < 50; k++) {
      md.dia1();
      md.pasada();
    }
    const ms = (performance.now() - t0) / 50;
    // eslint-disable-next-line no-console
    console.log(`[maldiciones] pasada del día y de la noche: ${ms.toFixed(3)} ms con ${md.st.malditos.length} malditos`);
    expect(ms).toBeLessThan(perfLimit(1, 10));
  }, 120_000);
});
