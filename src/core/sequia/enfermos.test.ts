/**
 * Sequías, parte 5: "Hambre y enfermedad" (decisión "Sequías, parte 5" en docs/decisiones.md). Quien lleva días
 * comiendo poco (hambre de más de un día sin comer o media ración de la sequía desde hace una semana) es débil: enferma
 * más fácil, sana más lento y, donde la dificultad deja, el mal puede llevárselo (calmo nunca; clásico, a los débiles;
 * Desquiciado, también a quien nadie atiende). Los refugiados de un clan seco pueden traer la tos. Una línea en el hilo
 * de la sequía; guardar y seguir; sin hambre la partida no cambia.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { registerSystems, systemsState } from "../systems";
import { TICKS_PER_DAY } from "../calendar";
import { stateHash } from "../hash";
import { worldCase, checkSaveResume } from "../testing/guardado";
import { revisarVoz } from "../testing/voz";
import { enfermeriaOf } from "../enfermeria";
import { HAMBRE_DEBIL, RACION_DEBIL_DIAS, HAMBRE_SANA_PCT, CONTAGIO_MAX_HAMBRE } from "../enfermeria/males";
import { MAL_DEF, MAL_CAUSA_DE } from "../../content/males";
import { ENFERMOS } from "../../content/sequia";
import type { DificultadId } from "../../content/dificultad";
import { forzarSequia, sequiaOf, enfermosDeSequia } from ".";
import { exteriorOf } from "../exterior";

const D = TICKS_PER_DAY;

function partida(seed: number, dificultad?: DificultadId) {
  const c = worldCase(seed, 0, []);
  const sim = new Sim(c.sim);
  registerSystems(sim, { ...(c.register ?? {}), ...(dificultad ? { dificultad } : {}) });
  const dias = (n: number) => {
    for (let t = 0; t < n * D; t++) sim.step();
  };
  return { sim, dias };
}

/** Un adulto vivo y detallado (persona y agente). */
function adulto(sim: Sim, salto = 0): { p: number; a: number } {
  const e = enfermeriaOf(sim)!;
  let k = 0;
  for (let a = 0; a < sim.agents.count; a++) {
    const p = sim.agents.nameId[a];
    if (sim.agents.activity[a] === 7 /* Dead */) continue;
    const d = e.males.debil(p);
    if (d !== "" && d !== "hambriento") continue;
    if (k++ === salto) return { p, a };
  }
  throw new Error("sin adultos sanos");
}

const hechos = (sim: Sim, s: string) => sim.cronica!.facts({ prefijo: s, order: "cronologico" });

describe("Sequías, parte 5: quién está hambriento", () => {
  it("hambre de más de un día sin comer, o una semana de media ración: débil «hambriento»; antes, no", () => {
    const { sim, dias } = partida(3);
    dias(2);
    const e = enfermeriaOf(sim)!;
    const st = systemsState(sim)!;
    const { p, a } = adulto(sim);
    expect(e.males.hambriento(p)).toBe(false);
    sim.agents.hunger[a] = HAMBRE_DEBIL - 1;
    expect(e.males.hambriento(p)).toBe(false);
    sim.agents.hunger[a] = HAMBRE_DEBIL;
    expect(e.males.debil(p)).toBe("hambriento");
    sim.agents.hunger[a] = 0;
    forzarSequia(sim, 1, 1, 30);
    sequiaOf(sim)!.irse.forzarRacion(sim.tick - (RACION_DEBIL_DIAS - 1) * D);
    expect(e.males.hambriento(p)).toBe(false);
    sequiaOf(sim)!.irse.forzarRacion(sim.tick - RACION_DEBIL_DIAS * D);
    expect(st.racionDesde).toBe(sim.tick - RACION_DEBIL_DIAS * D);
    expect(e.males.debil(p)).toBe("hambriento");
    // La lluvia termina la ración: ya no cuenta.
    sequiaOf(sim)!.terminar();
    expect(st.comerExtra).toBe(0);
    expect(e.males.hambriento(p)).toBe(false);
  }, 60_000);
});

describe("Sequías, parte 5: enferma más fácil y sana más lento", () => {
  it("bien atendido sana igual, pero con hambre tarda más (HAMBRE_SANA_PCT)", () => {
    const tarda = (hambre: boolean) => {
      const { sim, dias } = partida(5);
      dias(2);
      const e = enfermeriaOf(sim)!;
      const { p, a } = adulto(sim);
      expect(e.males.enfermar(p, "tos", MAL_CAUSA_DE.frio)).toBe(true);
      const x = e.males.e.get(p)!;
      x.q = 100; // bien atendido: no se agrava
      x.hasta = sim.tick;
      if (hambre) sim.agents.hunger[a] = HAMBRE_DEBIL + 5;
      e.males.pasada();
      expect(x.fase).toBe(2);
      return x.hasta - sim.tick;
    };
    const base = tarda(false);
    expect(base).toBe(Math.round(MAL_DEF.tos.sanaDias * D));
    expect(tarda(true)).toBe(Math.round((MAL_DEF.tos.sanaDias * HAMBRE_SANA_PCT * D) / 100));
  }, 60_000);

  it("con hambre la tos se pega más: el mismo brote enferma a más", () => {
    // Partidas chicas y juntas (las de males.test.ts), después de la red de seguridad; «hambriento» forzado para aislar
    // el efecto: lo demás de la partida es igual en las dos.
    let normal = 0;
    let hambre = 0;
    for (const seed of [1, 2, 3, 4]) {
      for (const h of [false, true]) {
        const sim = new Sim({ w: 32, h: 32, d: 3, seed, colonists: 8 });
        registerSystems(sim, { dificultad: "clasico" });
        for (let t = 0; t < 16 * D; t++) sim.step();
        const e = enfermeriaOf(sim)!;
        if (h) e.males.hambriento = () => true;
        e.males.enfermar(sim.agents.nameId[0], "tos", MAL_CAUSA_DE.frio);
        const vistos = new Set<number>();
        for (let t = 0; t < 8 * D; t++) {
          sim.step();
          for (const p of e.males.e.keys()) vistos.add(p);
        }
        if (h) hambre += vistos.size;
        else normal += vistos.size;
      }
    }
    expect(CONTAGIO_MAX_HAMBRE).toBeGreaterThan(25);
    expect(hambre).toBeGreaterThan(normal);
  }, 240_000);
});

describe("Sequías, parte 5: por modo", () => {
  it("el adulto con hambre que se agrava: calmo no muere; clásico puede (es débil); sin hambre, en clásico no", () => {
    const riesgo = (dif: DificultadId, hambre: boolean) => {
      const { sim, dias } = partida(7, dif);
      dias(2);
      const e = enfermeriaOf(sim)!;
      const { p, a } = adulto(sim);
      e.males.enfermar(p, "tos", MAL_CAUSA_DE.frio);
      const x = e.males.e.get(p)!;
      x.fase = 1;
      x.q = 40; // atendido: el sano de Desquiciado no cuenta
      if (hambre) sim.agents.hunger[a] = HAMBRE_DEBIL + 5;
      return e.males.riesgo(p);
    };
    expect(riesgo("calmo", true)).toBe(0);
    expect(riesgo("clasico", false)).toBe(0);
    expect(riesgo("clasico", true)).toBeGreaterThan(0);
    expect(riesgo("caotico", true)).toBeGreaterThan(0);
  }, 120_000);
});

describe("Sequías, parte 5: los que llegan y el hilo", () => {
  it("los refugiados de un clan seco pueden traer la tos; los de peste, como antes; los de otra hambruna, no", () => {
    const { sim, dias } = partida(9);
    dias(2);
    forzarSequia(sim, 1, 1, 60);
    const e = enfermeriaOf(sim)!;
    const ag = sim.agents;
    const vivos: number[] = [];
    for (let a = 0; a < ag.count; a++) if (ag.activity[a] !== 7) vivos.push(ag.nameId[a]);
    // El gancho del exterior: con la causa "sequia" pasa por los que llegan con hambre; con otra (invierno), nada.
    const ex = exteriorOf(sim)!;
    const llamados: string[] = [];
    const orig = e.males.lleganConHambre.bind(e.males);
    e.males.lleganConHambre = (pids, clan) => {
      llamados.push(clan);
      orig(pids, clan);
    };
    ex.llegadaHook!([vivos[0]], 0, "invierno");
    expect(llamados.length).toBe(0);
    ex.llegadaHook!([vivos[0]], 0, "sequia");
    expect(llamados.length).toBe(1);
    e.males.lleganConHambre = orig;
    for (const p of [...e.males.e.keys()]) e.males.e.delete(p);
    let traidos = 0;
    for (const p of vivos) {
      const antes = e.males.e.size;
      e.males.lleganConHambre([p], "Durnak");
      if (e.males.e.size > antes) {
        traidos++;
        expect(e.males.e.get(p)!.causa).toBe(MAL_CAUSA_DE.refugiadosHambre("Durnak"));
      }
    }
    expect(traidos).toBeGreaterThan(0);
    expect(traidos).toBeLessThan(vivos.length);
    // El hilo: una sola línea por sequía, la de los que llegaron.
    const h = hechos(sim, "sequia:enfermos");
    expect(h.length).toBe(1);
  }, 60_000);

  it("el primer hambriento que enferma en la sequía deja una línea en su hilo (una sola); sin sequía, ninguna", () => {
    const { sim, dias } = partida(11);
    dias(2);
    const e = enfermeriaOf(sim)!;
    // Sin sequía: el hambre enferma igual, pero no hay hilo de sequía que contarlo.
    const u = adulto(sim, 0);
    sim.agents.hunger[u.a] = HAMBRE_DEBIL + 1;
    e.males.enfermar(u.p, "tripa", MAL_CAUSA_DE.podrido(5));
    expect(hechos(sim, "sequia:enfermos").length).toBe(0);
    sim.agents.hunger[u.a] = 0;
    const p = enfermosDeSequia(sim, 30);
    expect(p).toBeGreaterThanOrEqual(0);
    const v = adulto(sim, 1);
    e.males.enfermar(v.p, "charca", MAL_CAUSA_DE.charca("la charca"));
    const h = hechos(sim, "sequia:enfermos");
    expect(h.length).toBe(1);
  }, 60_000);

  it("los textos narrados van en pasado y sin cifras", () => {
    for (const f of ENFERMOS.cronica) expect(revisarVoz(f("Ovo", "la tos"), "cronica")).toEqual([]);
    expect(revisarVoz(ENFERMOS.cronicaLlegan("Durnak", "la tos"), "cronica")).toEqual([]);
    expect(MAL_CAUSA_DE.refugiadosHambre("Durnak").length).toBeLessThanOrEqual(119);
  });
});

describe("Sequías, parte 5: guardado y sin hambre", () => {
  it("sin sequía y sin hambre, «hambriento» nunca cuenta: la partida es la misma que sin la regla", () => {
    const correr = (sinRegla: boolean) => {
      const { sim, dias } = partida(13);
      const e = enfermeriaOf(sim)!;
      let alguna = false;
      const orig = e.males.hambriento.bind(e.males);
      e.males.hambriento = (p) => {
        const r = orig(p);
        if (r) alguna = true;
        return sinRegla ? false : r;
      };
      dias(40);
      return { h: stateHash(sim), alguna };
    };
    const a = correr(false);
    const b = correr(true);
    expect(a.alguna).toBe(false);
    expect(a.h).toBe(b.h);
  }, 240_000);

  it("guardar a mitad de la sequía con media ración y enfermos da lo mismo que no guardar", () => {
    const c = worldCase(4, 10 * D, [2 * D + 17, 4 * D + 3, 7 * D - 5], 120);
    const r = checkSaveResume({
      ...c,
      setup: (sim) => {
        for (let t = 0; t < 2 * D; t++) sim.step();
        sim.stock.food = sim.agents.alive * 15;
        forzarSequia(sim, 1, 1, 30);
        enfermosDeSequia(sim, 30);
      },
    });
    expect(r.diverged).toBeNull();
    expect(systemsState(r.reference)!.comerExtra).toBeGreaterThan(0);
  }, 300_000);
});
