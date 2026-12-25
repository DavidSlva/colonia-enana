/**
 * MD1 · los dioses que despiertan (docs/diseno.md, "Magia y dioses"; pruebas T1, T2, T3 corta, T6 y T7 de lo que toca
 * a MD1). Las largas (T3, T5, T10 y T11 en 20 semillas × 100 años) van en `dioses.slow.test.ts` con sus partes.
 */
import { describe, expect, it } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { saveSim, loadSim } from "../save";
import { stateHash } from "../hash";
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../calendar";
import { worldCase, diffParts, hashParts } from "../testing/guardado";
import { LIMITES } from "../../content/types";
import { DIOSES_MD1, DIOS_ESFERAS } from "../../content/dioses";
import { FLUJOS_DIOSES, DIOSES_BLOB, FAVOR_ENOJADO } from "./api";
import { diosesOf } from "./index";
import { prepararDios, sostener, casoT1 } from "./testkit";
import { loreOf } from "../lore";
import { sociedadOf } from "../sociedad";
import { eventsOf } from "../events";
import { ganchosDe, ganasFe, perjurio } from "../guerra/api";
import { perfLimit } from "../testing/perf";
import { stoneAgeOf } from "../systems/stoneage";
import { Activity, Tier } from "../agents";
import type { Esfera } from "../../content/types";

const DIA = TICKS_PER_DAY;

function partida(seed: number, register: Parameters<typeof registerSystems>[1] = {}) {
  const c = worldCase(seed, 0, []);
  const sim = new Sim(c.sim);
  registerSystems(sim, { ...c.register, ...register });
  const st = c.newState?.();
  return { sim, step: (dias: number, cada?: (s: Sim) => void) => {
    for (let t = 0; t < dias * DIA; t++) {
      if (sim.tick % DIA === 0) {
        c.daily?.(sim, st);
        cada?.(sim);
      }
      sim.step();
    }
  } };
}

/** Una partida con un dios despierto de la esfera dada (sostenido hasta despertar). */
function conDios(seed: number, esfera: Esfera, dias = 32, register: Parameters<typeof registerSystems>[1] = {}) {
  const p = partida(seed, register);
  const e = prepararDios(p.sim, { esfera });
  p.step(dias, (s) => {
    if (!diosesOf(s)!.despierto(e)) sostener(s, e);
  });
  return { ...p, e, mod: diosesOf(p.sim)! };
}

describe("MD1 · T2: sin dioses despiertos, la partida es la de antes", () => {
  for (const seed of [1, 2026])
    it(`semilla ${seed}: un año con y sin el módulo da las mismas partes y los mismos flujos`, () => {
      const a = partida(seed);
      const b = partida(seed, { dioses: false });
      a.step(60);
      b.step(60);
      const pa = hashParts(a.sim);
      const pb = hashParts(b.sim);
      expect(pa).toEqual(pb);
      expect(stateHash(a.sim)).toBe(stateHash(b.sim));
      for (const f of FLUJOS_DIOSES) expect([...a.sim.rngs.keys()]).not.toContain(f);
      expect([...a.sim.saveHooks.keys()]).not.toContain(DIOSES_BLOB);
    }, 240_000);

  it("con doctrina y altar recién puesto (todavía no cuenta) tampoco cambia nada", () => {
    const run = (dioses: boolean) => {
      const p = partida(7, { dioses });
      const e = prepararDios(p.sim, { esfera: "piedra" });
      sociedadOf(p.sim)!.ritos[0].desde = 0; // el altar es de hoy: falta un año
      p.step(20, (s) => sostener(s, e));
      return p.sim;
    };
    const a = run(true);
    const b = run(false);
    expect(hashParts(a)).toEqual(hashParts(b));
  }, 120_000);
});

describe("MD1 · despertar, poder y la API", () => {
  it("despierta a los 30 días con todo junto; poder en renglones; el bloque y los flujos nacen entonces", () => {
    const p = partida(3);
    const e = prepararDios(p.sim, { esfera: "fuego" });
    const mod = diosesOf(p.sim)!;
    p.step(20, (s) => sostener(s, e));
    expect(mod.despierto(e)).toBe(false);
    expect(p.sim.saveHooks.has(DIOSES_BLOB)).toBe(true); // ya junta días
    p.step(12, (s) => {
      if (!mod.despierto(e)) sostener(s, e);
    });
    expect(mod.despierto(e)).toBe(true);
    const pw = mod.poder(e);
    expect(pw.total).toBeGreaterThanOrEqual(30);
    expect(pw.causas.some((c) => c.texto.includes("creyentes"))).toBe(true);
    expect(pw.causas.some((c) => c.texto === "Altar")).toBe(true);
    expect(p.sim.rngs.has("dioses-actos")).toBe(true);
    const v = mod.vista();
    expect(v.alguno).toBe(true);
    expect(v.dioses[0].ofende).toBe(DIOS_ESFERAS.fuego.ofensa);
    expect(p.sim.cronica!.facts({ prefijo: "dios:despierta" } as never).length).toBe(1);
    expect(p.sim.cards.some((c) => c.source === "dios:despierta")).toBe(true);
    // La foto de la vista: su altar, despierto (estado 1).
    const al = sociedadOf(p.sim)!.ritos[0].pos;
    const z = p.sim.map.zOf(al);
    const f = mod.foto(z, z);
    expect(Array.from(f.altares.slice(0, 3))).toEqual([al, f.altares[1], 1]);
  }, 120_000);

  it("sin altar de un año, sin creyentes o sin favor no despierta", () => {
    const p = partida(4);
    const e = prepararDios(p.sim, { esfera: "piedra" });
    sociedadOf(p.sim)!.ritos = [];
    p.step(35, (s) => sostener(s, e));
    expect(diosesOf(p.sim)!.despierto(e)).toBe(false);
    const q = partida(4);
    const e2 = prepararDios(q.sim, { esfera: "piedra", favor: 0 });
    // «Sin favor» se sostiene: el favor no pasa de 0 en los 35 días. Con las salas (2026-12-25) la partida cambia y
    // los sucesos del año (una geoda, ofrendas) subían solos el favor de la piedra a más de 30 hacia el día 10; eso
    // ya no es «sin favor». Exige lo mismo: sin favor no despierta ni junta días (no nace el bloque).
    q.step(35, (s) => {
      const sp = loreOf(s)!.st.spirits[e2];
      if (sp.fa > 0) sp.fa = 0;
    });
    expect(diosesOf(q.sim)!.despierto(e2)).toBe(false);
    expect(q.sim.saveHooks.has(DIOSES_BLOB)).toBe(false);
  }, 120_000);

  it("ofenderia: la tarjeta avisa antes de quitar el altar y antes de la orden que ofende", () => {
    const { sim, e, mod } = conDios(5, "sueno");
    const al = sociedadOf(sim)!.ritos[0].pos;
    expect(mod.tarjeta(al)).toContain(loreOf(sim)!.st.spirits[e].n);
    expect(mod.ofenderia("sueno")).toContain("despertaría");
    expect(mod.ofenderia("piedra")).toBeNull();
  }, 120_000);

  it("FeHook registrado para la fase 9: perjurio dice el precio antes; ganas solo con agravio de fe", () => {
    const { sim, e } = conDios(6, "montana");
    const g = ganchosDe(sim);
    expect(g.fe.length).toBe(1);
    expect(perjurio(g, { k: "clan", clan: 1 } as never, e)[0]).toContain("voto");
    expect(ganasFe(g, 1)).toEqual([]);
  }, 120_000);
});

describe("MD1 · la escalera: aviso con sus días, castigo espejo, expiar (T3 corta)", () => {
  it("una ofensa con el dios enojado avisa; el castigo llega a los días de la dificultad, después del aviso", () => {
    const { sim, e, mod, step } = conDios(8, "muerte");
    const sp = loreOf(sim)!.st.spirits[e];
    sp.fa = FAVOR_ENOJADO + 5;
    mod.ofender("muerte", "Kud lleva cuatro días sin tumba.", -1);
    expect(sp.fa).toBeLessThanOrEqual(FAVOR_ENOJADO);
    // Margen: una señal buena ese mismo día (una bandada que los devotos leen como su mano) no debe contentarlo antes
    // del aviso; con el director de clásico de un juego desquiciado (2026-12-24) la semilla 8 la tiene ese día.
    sp.fa = Math.min(sp.fa, FAVOR_ENOJADO - 25);
    step(1);
    const aviso = sim.cards.find((c) => c.source === "dios:aviso:muerte");
    expect(aviso).toBeDefined();
    expect(aviso!.options).toEqual([DIOS_ESFERAS.muerte.expiar, DIOS_ESFERAS.muerte.arreglar, "Dejarlo"]);
    expect(aviso!.title.length).toBeLessThanOrEqual(LIMITES.titulo);
    expect(aviso!.text.length).toBeLessThanOrEqual(LIMITES.texto);
    sim.apply({ type: "choose", card: aviso!.id, option: 2 }); // Dejarlo
    step(4);
    const hechos = sim.cronica!.facts({ prefijo: "dios:", order: "cronologico" } as never).map((h) => h.text);
    expect(sim.cards.some((c) => c.source === "dios:castigo:muerte")).toBe(true);
    const ia = hechos.findIndex((t) => JSON.stringify(t).includes("avisó"));
    const ic = hechos.findIndex((t) => JSON.stringify(t).includes("se cobró"));
    expect(ia).toBeGreaterThanOrEqual(0);
    expect(ic).toBeGreaterThan(ia);
    expect(sp.fa).toBeGreaterThanOrEqual(-10 - 2);
    expect(mod.st.stats.castigos).toBe(1);
    // El castigo de la muerte: pesadillas a todos (ánimo), nadie muere por él.
    const th = [...eventsOf(sim)!.ctx.st.thoughts.values()].flat();
    expect(th.some((t) => t.l === DIOSES_MD1.animo.pesadillas)).toBe(true);
  }, 120_000);

  it("Expiar paga la ofrenda y salda; no hay castigo", () => {
    const { sim, e, mod, step } = conDios(9, "piedra");
    const sp = loreOf(sim)!.st.spirits[e];
    sp.fa = -40;
    mod.ofender("piedra", "Se demolió lo pulido.", -1);
    step(1);
    const aviso = sim.cards.find((c) => c.source === "dios:aviso:piedra")!;
    sim.stock.stone += 20;
    const antes = sim.stock.stone;
    sim.apply({ type: "choose", card: aviso.id, option: 0 });
    expect(sim.stock.stone).toBe(antes - 6);
    step(5);
    expect(mod.st.stats.castigos).toBe(0);
    expect(mod.st.stats.expiaciones).toBe(1);
  }, 120_000);

  it("ningún castigo sin aviso: cada dios:castigo tiene antes su dios:aviso con los días de la dificultad", () => {
    const { sim, e, mod, step } = conDios(10, "fuego");
    loreOf(sim)!.st.spirits[e].fa = -50;
    mod.ofender("fuego", "Se dejó morir la hoguera del clan.", -1);
    step(1);
    const aviso = sim.cards.find((c) => c.source === "dios:aviso:fuego")!;
    sim.apply({ type: "choose", card: aviso.id, option: 2 }); // Dejarlo
    step(5);
    for (const a of mod.st.actos.filter((x) => x.k === "castigo")) {
      const av = mod.st.actos.find((x) => x.k === "aviso" && x.dios === a.dios && x.dia <= a.dia - mod.dif.diosAvisoDias);
      expect(av, JSON.stringify(mod.st.actos)).toBeDefined();
    }
    expect(mod.st.actos.some((x) => x.k === "castigo")).toBe(true);
  }, 120_000);
});

describe("MD1 · T1: guardar y seguir con un dios despierto, una ofensa avisada y un voto", () => {
  it("guardar a mitad del aviso es igual que no guardar (hash cada día y archivo igual al final)", () => {
    const base = worldCase(11, 0, []);
    const c = casoT1(11);
    const a = new Sim(base.sim);
    registerSystems(a, base.register);
    c.setup!(a);
    const sa = base.newState?.();
    const paso = (s: Sim, st: unknown) => {
      if (s.tick % DIA === 0) c.daily!(s, st);
      s.step();
    };
    while (a.tick < 35 * DIA + 300) paso(a, sa);
    const b = loadSim(saveSim(a));
    registerSystems(b, { ...base.register, world: undefined });
    const sb = JSON.parse(JSON.stringify(sa ?? null)) ?? undefined;
    expect(stateHash(b)).toBe(stateHash(a));
    while (a.tick < 39 * DIA) {
      paso(a, sa);
      paso(b, sb);
      if (a.tick % DIA === 0) expect(stateHash(b), `día ${a.tick / DIA}: ${diffParts(a, b).join(", ")}`).toBe(stateHash(a));
    }
    expect(new Uint8Array(saveSim(b))).toEqual(new Uint8Array(saveSim(a)));
    const mod = diosesOf(a)!;
    expect(mod.despierto(0)).toBe(true);
    expect(mod.st.stats.avisos).toBeGreaterThanOrEqual(1);
  }, 300_000);

  it("el bloque se lee igual al cargar (y carga una partida sin él)", () => {
    const { sim } = conDios(12, "hongos");
    const b = loadSim(saveSim(sim));
    registerSystems(b);
    expect(stateHash(b)).toBe(stateHash(sim));
    expect(diosesOf(b)!.vista().dioses.length).toBe(1);
  }, 120_000);
});

describe("MD1 · lo desquiciado y la fase 7", () => {
  it("el caprichoso tiene antojos sin aviso, con su causa; el generoso da de más con su problema", () => {
    const { sim, e, mod, step } = conDios(13, "fuego");
    const sp = loreOf(sim)!.st.spirits[e];
    sp.te = 2; // caprichoso
    step(150, (s) => sostener(s, e, 40));
    expect(mod.st.stats.antojos).toBeGreaterThanOrEqual(1);
    const a = mod.st.actos.find((x) => x.k === "antojo")!;
    expect(a.cadena.length).toBeGreaterThanOrEqual(1);
    expect(a.cadena.every((c) => c.causa.length > 0 && c.causa.length <= LIMITES.causa)).toBe(true);
  }, 240_000);

  it("con el dios despierto, la lejanía de la doctrina suma «su dios despertó»", () => {
    const { sim } = conDios(14, "agua");
    const so = sociedadOf(sim)!;
    const p = so.adultos()[0];
    expect(so.lejania(p).v).toBeGreaterThanOrEqual(0);
    const ctx = so.lejCtx()!;
    expect(ctx.dios?.texto).toBe(DIOSES_MD1.lejosDespierto);
  }, 120_000);

  it("quitar el altar de un dios despierto es profanación (favor −30 y ofensa avisada al día)", () => {
    const { sim, e, mod, step } = conDios(15, "cielo");
    const sp = loreOf(sim)!.st.spirits[e];
    const fa = sp.fa;
    const al = sociedadOf(sim)!.ritos[0].pos;
    sim.apply({ type: "sociedad", act: "quitar_rito", pos: al });
    expect(sp.fa).toBe(Math.max(-100, fa - 30));
    expect(mod.diosDe(e)!.ofensas.some((o) => o.k === "profanacion")).toBe(true);
    expect(Array.from(mod.foto(0, 9).altares).some((v, i) => i % 3 === 2 && v === 3)).toBe(true);
    step(1);
  }, 120_000);
});

describe("MD1 · las ofensas medidas", () => {
  it("fuego: la hoguera que se apaga ofende (una vez), con su causa", () => {
    // Sin las salas solas (2026-12-24): con la segunda hoguera, la del dormitorio de abajo, la encienden antes de la pasada.
    const { sim, mod, step } = conDios(17, "fuego", 32, { cava: false });
    const sa = stoneAgeOf(sim)!;
    if (!sa.hearthPos.length) {
      sa.hearthPos.push(sim.agents.pos[0]);
      sa.hearthFuel.push(0);
    }
    sa.hearthFuel[0] = 600;
    step(1);
    for (let h = 0; h < sa.hearthFuel.length; h++) sa.hearthFuel[h] = 0;
    sa.fuel = 0; // sin leña: nadie la vuelve a encender
    step(1);
    const o = mod.diosDe(0)!.ofensas.find((x) => x.k === "fuego");
    expect(o?.causa).toBe("Se dejó morir la hoguera del clan.");
  }, 120_000);

  it("sueño: reclutar a quien duerme ofende; sin dios del sueño, la orden es la de siempre", () => {
    const { sim, mod } = conDios(18, "sueno");
    const ag = sim.agents;
    let a = -1;
    for (let k = 0; k < ag.count && a < 0; k++) if (ag.tier[k] === Tier.Detailed) a = k;
    ag.activity[a] = Activity.Sleeping;
    sim.apply({ type: "draft", agent: a, on: true });
    expect(mod.diosDe(0)!.ofensas.some((o) => o.k === "sueno" && o.orden)).toBe(true);
  }, 120_000);
});

describe("MD1 · T7: los textos nuevos caben", () => {
  const llenar = (t: string) =>
    t.replace(/\{dios\}/g, "Ukramdoreth").replace(/\{otro\}/g, "Ukramdoreth").replace(/\{a\.nombre\}/g, "Brandimor").replace(/\{[a-z.]+\}/g, "100");
  it("ánimo ≤ 40, títulos ≤ 32, opciones ≤ 40, porqués ≤ 120, el resto ≤ 230", () => {
    const malos: string[] = [];
    const ver = (k: string, v: unknown) => {
      if (typeof v === "string") {
        const n = llenar(v).length;
        const tope = k.startsWith("animo.") ? LIMITES.etiquetaAnimo : /Titulo$/.test(k) ? LIMITES.titulo : /^suplica(Si|No)$/.test(k) ? LIMITES.opcion
          : /^(porque|descanso\.|avisoCosto|pasoCredo|votoCumplido|expiado|arreglado|dejado|contento|enojado|lejos)/.test(k) ? LIMITES.causa : LIMITES.texto;
        if (n > tope) malos.push(`${k}: ${n} > ${tope}`);
      } else if (v && typeof v === "object") for (const [kk, vv] of Object.entries(v)) ver(k ? `${k}.${kk}` : kk, vv);
    };
    ver("", DIOSES_MD1);
    expect(malos).toEqual([]);
  });
});

describe("MD1 · T6: costo", () => {
  it("la pasada del día y la de las ofensas, con un dios despierto", () => {
    const { sim, mod } = conDios(16, "montana");
    const t0 = performance.now();
    for (let k = 0; k < 50; k++) mod.dia1();
    const ms = (performance.now() - t0) / 50;
    // eslint-disable-next-line no-console
    console.log(`[dioses] pasada del día: ${ms.toFixed(3)} ms con ${sociedadOf(sim)!.adultos().length} adultos`);
    expect(ms).toBeLessThan(perfLimit(1, 10));
  }, 120_000);
});

void TICKS_PER_YEAR;
