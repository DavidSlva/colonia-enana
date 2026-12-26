/**
 * Peleas, parte 8 ("Miedo de verdad", 2026-12-26; src/core/defensa/miedo.ts y `Defensa.miedo`): quién se hiela y quién
 * huye en un lance, solo en Clásico y Desquiciado. Calmo da el mismo `stateHash` que antes de la parte.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { Tile } from "../map";
import { registerSystems } from "../systems";
import { TICKS_PER_DAY } from "../calendar";
import { stateHash } from "../hash";
import { revisarVoz } from "../testing/voz";
import { saveSim, loadSim } from "../save";
import { defensaOf, FaseHostil } from ".";
import { TICKS_POR_HORA, type Luchador } from "../guerra/api";
import { decidirMiedo, presion, type MiedoEntrada } from "./miedo";
import { MIEDO_DIF } from "../../content/defensa";
import { F, NUM_FACETS } from "../people/data";
import { Rng } from "../rng";
import type { DificultadId } from "../../content/dificultad";

const DAY = TICKS_PER_DAY;

// ------------------------------------------------------------------------------------------------ lo puro

const lu = (a: number): Luchador => ({ agente: a, persona: a, combate: 3, arma: 3, armadura: 0, animo: 0, causa: "" });
const entrada = (val: number[], o: Partial<MiedoEntrada> = {}, dif: DificultadId = "clasico"): MiedoEntrada => ({
  cfg: MIEDO_DIF[dif]!, nos: val.map((_, k) => lu(k)), valentia: (p) => val[p], nombre: (p) => `N${p}`, cercanos: () => false,
  cayeron: [], huyeron: [], heridos: new Set(), bestia: null, ruge: false, aguante: 120, ...o,
});
/** Siempre tira `x`. */
const fijo = (x: number) => ({ int: (n: number) => Math.min(n - 1, x) });

describe("el miedo de un lance (puro)", () => {
  it("los valientes nunca: sobre el umbral no hay tirada ni texto", () => {
    const r = decidirMiedo(entrada([25, 60, 90], { cayeron: [0, 1], bestia: "la Serpentina", ruge: true, aguante: 10 }), fijo(0));
    expect(r).toEqual({ helados: [], huyen: [], textos: [] });
  });
  it("lo que ve pesa: sin nada, un temeroso casi nunca; al ver caer a otro y con la Grande que ruge, se hiela o huye", () => {
    const solo = entrada([20]);
    expect(decidirMiedo(solo, fijo(10)).helados).toEqual([]); // (25 − 20) × 2 = 10: con 10 no alcanza
    expect(decidirMiedo(solo, fijo(9)).helados).toEqual([0]);
    expect(decidirMiedo(solo, fijo(9)).textos[0].t).toBe("N0, temeroso, se quedó helado en el choque: nadie valiente lo sostenía.");
    const visto = entrada([20, 50], { cayeron: [1] });
    expect(presion(visto, 0).causas).toEqual(["vio caer a N1"]);
    expect(decidirMiedo(visto, fijo(21)).helados).toEqual([0]); // 10 + 12
    const grande = entrada([10, 50, 50], { cayeron: [1, 2], bestia: "la Serpentina", ruge: true });
    const r = decidirMiedo(grande, fijo(0));
    expect(r.huyen).toEqual([0]);
    expect(r.textos[0].t).toBe("N0, muy temeroso, huyó del choque: rugía la Serpentina y vio caer a N1 y a otro.");
  });
  it("lo sostiene un valiente o un amigo; si no fuera por él, se habría helado y se dice", () => {
    const e = entrada([20, 80], { cayeron: [] });
    const r = decidirMiedo({ ...e, cayeron: [9], nombre: (p) => `N${p}` }, fijo(15)); // 10 + 12 = 22 sin sostén; −15 = 7
    expect(r.helados).toEqual([]);
    expect(r.textos).toEqual([{ k: "sostuvo", p: 0, t: "N0 tembló en el choque, pero N1 lo sostuvo." }]);
    const amigo = entrada([20, 50], { cercanos: (p, q) => p + q === 1, cayeron: [9] });
    expect(decidirMiedo(amigo, fijo(15)).textos[0].k).toBe("sostuvo");
    // Quien huye ya no sostiene a los de después en el mismo lance.
    const dos = entrada([5, 20], { cercanos: () => true, bestia: "la Mole", ruge: true });
    const r2 = decidirMiedo(dos, fijo(0));
    expect(r2.huyen).toContain(0);
    expect(r2.textos.some((t) => t.k === "sostuvo")).toBe(false);
  });
  it("Desquiciado aprieta más: más gente bajo el umbral, más probabilidad y antes la huida", () => {
    const val = [30, 22, 15];
    const cl = entrada(val, { cayeron: [9] }), dq = entrada(val, { cayeron: [9] }, "caotico");
    const cuenta = (e: MiedoEntrada) => {
      let hel = 0, huy = 0;
      for (let s = 0; s < 400; s++) {
        const r = decidirMiedo(e, new Rng(s, "m"));
        hel += r.helados.length;
        huy += r.huyen.length;
      }
      return { hel, huy };
    };
    const a = cuenta(cl), b = cuenta(dq);
    expect(b.hel + b.huy).toBeGreaterThan(a.hel + a.huy);
    expect(b.huy).toBeGreaterThan(a.huy);
  });
  it("la misma entrada y la misma semilla dan lo mismo", () => {
    const e = entrada([5, 12, 18, 24, 40], { cayeron: [4], heridos: new Set([1]), aguante: 50 }, "caotico");
    expect(decidirMiedo(e, new Rng(7, "x"))).toEqual(decidirMiedo(e, new Rng(7, "x")));
  });
});

// ------------------------------------------------------------------------------------------------ en la partida

const OPTS = (dif: DificultadId) => ({ events: { director: false, goals: false }, eras: false, dificultad: dif }) as Parameters<typeof registerSystems>[1];
/** El valle de defensa.test.ts (40 × 40 × 3, una boca en el centro) con la valentía de los primeros fijada. */
function valle(seed: number, dif: DificultadId, colonos = 12, temerosos = 6): Sim {
  const sim = new Sim({ w: 40, h: 40, d: 3, seed, colonists: colonos });
  const m = sim.map;
  for (let z = 0; z < m.d; z++) for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) m.tiles[m.idx(x, y, z)] = z === 0 ? Tile.Open : Tile.Rock;
  for (let y = 17; y <= 23; y++) for (let x = 16; x <= 24; x++) m.tiles[m.idx(x, y, 1)] = Tile.Open;
  m.tiles[m.idx(20, 20, 0)] = Tile.Stair;
  m.tiles[m.idx(20, 20, 1)] = Tile.Stair;
  m.version++;
  registerSystems(sim, OPTS(dif));
  defensaOf(sim)!.dif = dif;
  sim.stock.food = 2000;
  sim.stock.stone = 200;
  const fac = (sim.people as unknown as { facet: Uint8Array }).facet;
  for (let k = 0; k < sim.agents.count; k++) fac[sim.agents.nameId[k] * NUM_FACETS + F.valentia] = k < temerosos ? 4 + 3 * k : 60;
  return sim;
}
const recargar = (sim: Sim, dif: DificultadId): Sim => {
  const s = loadSim(saveSim(sim));
  registerSystems(s, OPTS(dif));
  return s;
};

/** Sale al paso contra una hueste de `n` y juega `dias`; devuelve lo que se dijo y el estado al final. */
function choque(sim: Sim, n: number, dias = 3, guardarEn = -1, dif: DificultadId = "clasico") {
  let d = defensaOf(sim)!;
  sim.apply({ type: "defensa", act: "armar", on: true });
  const id = d.llega({ k: "clan", clan: 2 }, 1, n, { nombre: "los Rok", razon: "Por el grano", piedra: 20, mineral: 0, borde: 0 });
  let h = d.hostiles.find((x) => x.id === id)!;
  for (let k = 0; k < 2 * DAY && h.card < 0; k++) sim.step();
  sim.apply({ type: "choose", card: h.card, option: d.opciones(h).indexOf("salir") });
  for (let k = 0; k < DAY && h.fase !== FaseHostil.Chocan; k++) sim.step();
  const dichos: string[] = [];
  const say = sim.say.bind(sim);
  sim.say = (t: string) => (dichos.push(t), say(t));
  let helados = 0, huidas = 0, lance = -1;
  for (let k = 0; k < dias * DAY; k++) {
    if (k === guardarEn) {
      sim = recargar(sim, dif);
      d = defensaOf(sim)!;
      h = d.hostiles.find((x) => x.id === id)!;
      const s2 = sim.say.bind(sim);
      sim.say = (t: string) => (dichos.push(t), s2(t));
    }
    sim.step();
    const cv = d.choqueVivo;
    if (cv && cv.lance !== lance) {
      lance = cv.lance;
      helados += cv.helados?.length ?? 0;
      huidas = cv.huyen?.length ?? huidas;
    }
  }
  return { sim, dichos, helados, huidas, d };
}

describe("el miedo en el choque", () => {
  it("Calmo: nadie se hiela ni huye y la partida es la de antes de la parte 8 (stateHash fijo)", () => {
    const r = choque(valle(83, "calmo"), 14);
    expect(r.dichos.filter((t) => /helad[oa]|huyó del choque|tembló/.test(t))).toEqual([]);
    expect(r.helados + r.huidas).toBe(0);
    // Valor de origin/peleas-7 (antes de la parte 8) con esta misma partida. La guerra, parte 1 (2026-12-26, rama
    // guerra-1, cambio de diseño "sin combate táctico" → batalla de verdad, docs/decisiones.md): el choque pasa casilla
    // a casilla también en Calmo, así que esta partida cambia a propósito; sigue sin helados ni huidas ni muertes. La
    // guerra, parte 2 (rama guerra-2): los cabos arman escuadras con papel y plan, la fila cerrada anda más lento y en
    // Calmo vuelven con la mitad de caídos: esta partida cambia otra vez a propósito. La guerra, parte 3 (rama
    // guerra-3): ellos miran y deciden con lo que vieron (la creencia va en el hostil) y su fila cerrada cuenta: cambia
    // otra vez a propósito; sigue sin helados ni huidas.
    expect(stateHash(r.sim)).toBe(HASH_CALMO_ANTES);
  }, 120_000);
  it("Clásico: los temerosos se hielan o huyen, se dice en pasado con la causa y quien huye sale del choque", () => {
    const r = choque(valle(83, "clasico"), 14);
    const miedo = r.dichos.filter((t) => /se quedó helad[oa]|huyó del choque/.test(t));
    expect(miedo.length).toBeGreaterThan(0);
    for (const t of miedo) expect(t).toMatch(/, (muy )?temeros[oa], (se quedó helad[oa] en el|huyó del) choque: .+\.$/);
    // Una sola voz: sin medidores, en pasado y con el género de cada uno.
    const sexos = new Map<string, "mujer" | "hombre">();
    for (let a = 0; a < r.sim.names.length; a++) if (r.sim.names[a]) sexos.set(r.sim.names[a].split(" ")[0], r.sim.people!.card(a).sex ?? "hombre");
    for (const t of r.dichos.filter((x) => /choque|huía/.test(x))) expect(revisarVoz(t, "barra", sexos)).toEqual([]);
    expect(r.helados + r.huidas).toBeGreaterThan(0);
  }, 120_000);
  it("Desquiciado: más miedo que Clásico en las mismas partidas", () => {
    let cl = 0, dq = 0;
    for (const s of [83, 84, 85]) {
      const a = choque(valle(s, "clasico"), 14), b = choque(valle(s, "caotico"), 14);
      cl += a.helados + 2 * a.huidas;
      dq += b.helados + 2 * b.huidas;
    }
    expect(dq).toBeGreaterThan(cl);
  }, 240_000);
  it("guardar a mitad del choque (con helados y huidas) y seguir da lo mismo que no guardar", () => {
    const a = choque(valle(83, "caotico"), 14, 3, 3 * TICKS_POR_HORA + 5, "caotico");
    const b = choque(valle(83, "caotico"), 14, 3, -1, "caotico");
    expect(a.helados + a.huidas).toBeGreaterThan(0);
    expect(stateHash(a.sim)).toBe(stateHash(b.sim));
    expect(a.dichos).toEqual(b.dichos);
  }, 120_000);
});

const HASH_CALMO_ANTES = 3241405787; // antes de la guerra, parte 1: 1818519842; antes de la parte 2: 2646740676; antes de la parte 3: 3708415462
