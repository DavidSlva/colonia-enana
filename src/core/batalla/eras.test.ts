/**
 * La guerra, parte 8 ("La guerra de cada era"): la batalla cambia con la era de cada lado y con nada más.
 * Sin `er` es la de antes; la era 0 a los dos lados es la de antes; dos lados de la misma era pelean parejo; el que va
 * adelante gana más; el tope del modo; Calmo sigue sin muertos; guardar y seguir con eras; la orden que tarda y la radio.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { GameMap, Tile } from "../map";
import { Activity } from "../agents";
import { registerSystems } from "../systems";
import { TICKS_PER_DAY } from "../calendar";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { defensaOf, FaseHostil, type Defensa } from "../defensa";
import type { DificultadId } from "../../content/dificultad";
import { BATALLA, Modo } from "../../content/batalla";
import { GUERRA_ERAS } from "../../content/guerra-eras";
import { Est, Plan, nuevaBatalla, agregar, pasos, pulso, esPulso, type Batalla } from "./motor";
import { eraTope, conEra, fuerzaEra, causasEras, lineaEras } from "./eras";
import { KIT_STRIDE } from "../protocol";
import { enemigoDeEra } from "../defensa/choque";
import { aguanteInicial } from "../guerra/formula";

const DAY = TICKS_PER_DAY;
const OPTS = (dif?: DificultadId) => ({ events: { director: false, goals: false }, eras: false, ...(dif ? { dificultad: dif } : {}) }) as Parameters<typeof registerSystems>[1];

/** Una batalla del motor solo: 16 por lado en campo abierto; `er` las eras (null: sin el campo). Devuelve quién cede. */
function campo(s: number, er: number[] | null, ti = false): { fin: number; b: Batalla } {
  const m = new GameMap(48, 48, 1);
  const b = nuevaBatalla(s, 0, Plan.Campo, m, m.idx(24, 24, 0), m.idx(24, 24, 0), m.idx(40, 24, 0), -1);
  if (er) b.er = er.slice();
  const mo = aguanteInicial(0, 0, false, []);
  b.ref0 = m.idx(8, 24, 0);
  for (const lado of [0, 1] as const) {
    const g = enemigoDeEra(er ? er[lado] : -1);
    let e = -1;
    for (let k = 0; k < 16; k++) {
      const x = lado === 0 ? 16 - (k >> 3) : 31 + (k >> 3);
      const y = 20 + (k & 7);
      if (k === 8) e = -1;
      const fz = 30 + (k % 3) * 5 + (er ? fuerzaEra(er[lado]) : 0);
      const u = agregar(b, { lado, pos: m.idx(x, y, 0), ag: -1, la: -1, lp: -1, fz, arma: g.arma, arm: g.armadura, st: Est.Pelea, ti: ti && k >= 12 ? 2 : 0 }, e, mo);
      e = b.es[u];
    }
  }
  let fin = -1;
  for (let t = 1; t <= BATALLA.topeTicks && fin < 0; t++) {
    pasos(b, m, t);
    if (esPulso(b, t)) {
      const r = pulso(b, m, t, 1234, "clasico");
      if (r.cede >= 0) fin = r.cede;
    }
  }
  return { fin, b };
}

function valle(seed: number, dif: DificultadId, w = 40): Sim {
  const sim = new Sim({ w, h: w, d: 3, seed, colonists: 16 });
  const m = sim.map;
  for (let z = 0; z < m.d; z++) for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) m.tiles[m.idx(x, y, z)] = z === 0 ? Tile.Open : Tile.Rock;
  const c = w >> 1;
  for (let y = c - 3; y <= c + 3; y++) for (let x = c - 4; x <= c + 4; x++) m.tiles[m.idx(x, y, 1)] = Tile.Open;
  m.tiles[m.idx(c, c, 0)] = Tile.Stair;
  m.tiles[m.idx(c, c, 1)] = Tile.Stair;
  m.version++;
  registerSystems(sim, OPTS(dif));
  defensaOf(sim)!.dif = dif;
  sim.stock.food = 2000;
  sim.stock.stone = 200;
  return sim;
}

function aLaBatalla(sim: Sim, n: number, er: number[] | null): Defensa {
  const d = defensaOf(sim)!;
  d.erasForzadas = er;
  sim.apply({ type: "defensa", act: "armar", on: true });
  const id = d.llega({ k: "clan", clan: 2 }, 1, n, { nombre: "los Rok", razon: "Por el grano", piedra: 20, mineral: 0, borde: 0 });
  d.erasForzadas = null;
  const h = d.hostiles.find((x) => x.id === id)!;
  for (let k = 0; k < 2 * DAY && h.card < 0; k++) sim.step();
  sim.apply({ type: "choose", card: h.card, option: d.opciones(h).indexOf("salir") });
  for (let k = 0; k < 3 * DAY && h.fase !== FaseHostil.Chocan; k++) sim.step();
  return d;
}

describe("guerra, parte 8: la guerra de cada era", () => {
  it("sin eras o con la Piedra Viva a los dos lados, la batalla es la de antes (el mismo final, golpe por golpe)", () => {
    for (let s = 0; s < 12; s++) {
      const a = campo(s, null, true);
      const b = campo(s, [0, 0], true);
      delete b.b.er;
      expect(JSON.stringify(b.b)).toBe(JSON.stringify(a.b));
    }
  });

  it("la misma era a los dos lados pelea parejo; una era adelante gana más; dos eras, casi siempre", () => {
    const gana = (er: number[], n: number) => {
      let g0 = 0, g1 = 0;
      for (let s = 0; s < n; s++) {
        const { fin } = campo(s, er, true);
        if (fin === 1) g0++;
        else if (fin === 0) g1++;
      }
      return { g0, g1 };
    };
    for (const e of [3, 5, 7]) {
      const { g0, g1 } = gana([e, e], 100);
      const t = g0 + g1;
      expect(t, `era ${e}`).toBeGreaterThan(70);
      expect(g0 / t, `era ${e}`).toBeGreaterThanOrEqual(0.35);
      expect(g0 / t, `era ${e}`).toBeLessThanOrEqual(0.65);
    }
    const uno = gana([4, 3], 100);
    const dos = gana([5, 3], 100);
    console.log(`[eras] una era adelante: ${uno.g0}-${uno.g1}; dos eras: ${dos.g0}-${dos.g1}`);
    expect(uno.g0).toBeGreaterThan(uno.g1);
    expect(dos.g0).toBeGreaterThan(dos.g1 * 3);
    expect(dos.g0).toBeGreaterThanOrEqual(uno.g0);
  }, 60_000);

  it("el tope del modo: Calmo nadie adelante, Clásico una era, Desquiciado dos; nunca bajo 0 ni sobre la última", () => {
    expect(eraTope(2, 5, "calmo")).toBe(2);
    expect(eraTope(2, 5, "clasico")).toBe(3);
    expect(eraTope(2, 5, "caotico")).toBe(4);
    expect(eraTope(2, 0, "caotico")).toBe(0);
    expect(eraTope(8, 12, "caotico")).toBe(GUERRA_ERAS.length - 1);
    expect(eraTope(0, -3, "clasico")).toBe(0);
    // El metal y la armadura no dependen del modo: solo de la era.
    const l = { agente: 0, persona: 0, combate: 5, arma: 2, armadura: 1, animo: 0, causa: "" };
    expect(conEra(l, 0)).toBe(l);
    expect(conEra(l, 4).arma).toBe(2 + GUERRA_ERAS[4].arma);
    expect(causasEras([0, 0])).toEqual([]);
    expect(causasEras([3, 4]).length).toBe(2);
    expect(lineaEras([3, 3], "los Rok")).toBeNull();
    expect(lineaEras([3, 4], "los Rok")).toContain("los Rok");
  });

  it("en la casa: la batalla lleva las eras, sus tiradores y las causas; FORMAT 8; guardar y seguir es igual a no guardar", () => {
    const corre = (guardar: boolean) => {
      let sim = valle(71, "clasico");
      const d = aLaBatalla(sim, 14, [4, 5]);
      const b = d.choqueVivo!.bat!;
      expect(b.er).toEqual([4, 5]);
      expect(b.ti!.some((t, u) => b.lado[u] === 1 && t === 2)).toBe(true);
      expect(d.choqueVivo!.causas.join(" ")).toMatch(/arcabuz|pólvora|ballesta/i);
      const blob = sim.saveHooks.get("defensa")!();
      expect(JSON.parse(new TextDecoder().decode(blob)).f).toBe(8);
      for (let k = 0; k < 2 * DAY; k++) {
        if (guardar && k === 63) {
          sim = loadSim(saveSim(sim));
          registerSystems(sim, OPTS("clasico"));
          expect(defensaOf(sim)!.choqueVivo?.bat?.er).toEqual([4, 5]);
        }
        sim.step();
      }
      return stateHash(sim);
    };
    expect(corre(true)).toBe(corre(false));
  }, 60_000);

  it("la vista: la foto de la batalla trae la era de cada lado y lo que pelea cada uno, sin cambiar la partida; sin eras, nada", () => {
    const sim = valle(73, "clasico");
    const d = aLaBatalla(sim, 14, [3, 5]);
    const h0 = stateHash(sim);
    const v = d.vistaBatalla()!;
    expect(stateHash(sim)).toBe(h0);
    expect(v.er).toEqual([3, 5]);
    const k = v.kit!;
    expect(k.length % KIT_STRIDE).toBe(0);
    const nos: number[] = [], ellos: number[] = [];
    for (let i = 0; i < k.length; i += KIT_STRIDE) (k[i + 1] === 0 ? nos : ellos).push(i);
    expect(nos.length).toBeGreaterThan(4);
    expect(ellos.length).toBeGreaterThan(4);
    // Los nuestros por su agente (vivo, de la colonia); los de ellos por −1 − su ranura (la misma de la capa 3D).
    for (const i of nos) expect(k[i] >= 0 && k[i] < sim.agents.count && sim.agents.activity[k[i]] !== Activity.Dead).toBe(true);
    const b = d.choqueVivo!.bat!;
    for (const i of ellos) expect(b.ix.some((ix, u) => b.lado[u] === 1 && -1 - (ix & 1023) === k[i])).toBe(true);
    // Con la Pólvora un tercio de ellos tira (tiro 2); cada escuadra de los nuestros tiene un cabo (papel + 8).
    expect(ellos.filter((i) => k[i + 3] === 2).length).toBeGreaterThan(0);
    expect(nos.some((i) => k[i + 2] >= 8)).toBe(true);

    const sin = valle(73, "clasico");
    const v0 = aLaBatalla(sin, 14, null).vistaBatalla()!;
    expect(v0.er).toBeUndefined();
    expect(v0.kit).toBeUndefined();
  }, 60_000);

  it("Calmo: con pólvora de los dos lados nadie muere ni queda con herida de muerte", () => {
    for (const seed of [81, 82]) {
      const sim = valle(seed, "calmo");
      const d = aLaBatalla(sim, 30, [5, 5]);
      let muerte = 0;
      const vistos = new Set<object>();
      for (let k = 0; k < 2 * DAY; k++) {
        sim.step();
        for (const g of d.choqueVivo?.golpes ?? []) {
          if (vistos.has(g) || g.bando !== 0) continue;
          vistos.add(g);
          if (g.grado === "muerte" || g.enElActo) muerte++;
        }
      }
      expect(muerte).toBe(0);
      expect(sim.agents.activity.subarray(0, sim.agents.count).every((x) => x !== Activity.Dead)).toBe(true);
    }
  }, 60_000);

  it("la orden tarda antes de la radio (se prueba ya, llega después) y con la radio llega al instante", () => {
    for (const [era, tarda] of [[3, GUERRA_ERAS[3].orden], [7, 0]] as const) {
      const sim = valle(73, "clasico");
      const d = aLaBatalla(sim, 14, [era, era]);
      const b = d.choqueVivo!.bat!;
      let q = -1;
      for (let e = 0; e < b.eLado.length; e++) if (b.eLado[e] === 0) q = e;
      expect(q).toBeGreaterThanOrEqual(0);
      // Lo que no se puede se dice enseguida, tarde o no.
      expect(d.ordenBatalla({ act: "modo", b: b.id, q, m: 9 })).not.toBeNull();
      const antes = b.eModo![q];
      const nuevo = antes === Modo.Aguantar ? Modo.Empujar : Modo.Aguantar;
      expect(d.ordenBatalla({ act: "modo", b: b.id, q, m: nuevo })).toBeNull();
      if (tarda === 0) {
        expect(b.eModo![q]).toBe(nuevo);
        expect(b.oq).toBeUndefined();
        continue;
      }
      expect(b.eModo![q]).toBe(antes);
      expect(b.oq?.length).toBe(1);
      for (let k = 0; k < tarda; k++) sim.step();
      const bb = d.choqueVivo?.bat;
      if (bb) {
        expect(bb.oq).toBeUndefined();
        expect(bb.eModo![q] === nuevo || bb.st.every((s, u) => bb.es[u] !== q || s !== Est.Pelea)).toBe(true);
      }
    }
  }, 60_000);
});
