/**
 * Fase 6c-3, tajada 3 ("tomar tierra") con los tramos de las eras despiertos (rama 6c3-remapeo; decisión "Fase 6c-3,
 * tajada 3: los bloques de las eras en la lista" en docs/decisiones.md). Una partida del mundo puesta en el Vapor (era
 * 6, ancho 256) con mercado, tren, gremios, fuerza, vapor, rayo, barrios, sellado, sucio, carros, la medicina de las
 * eras, el metal, la magia, la defensa y la crianza despiertos, y algo puesto por casilla en varios de ellos: la lista
 * de `remapeo-bloques.ts` los conoce a todos (la tierra no espera), la partida renace al este y después al sur con cada
 * cosa en su x, y, z, cada bloque renumerado se lee entero, y guardar a mitad de la franja y seguir es igual a no
 * guardar, también después de renacer.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { GameMap, Mark, Tile } from "../map";
import { registerSystems } from "../systems";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { erasOf } from "../eras";
import { TICKS_PER_DAY } from "../calendar";
import type { PathFinder } from "../path";
import { generateWorld } from "../world/gen";
import { siteAt, suggestSites } from "../world/eval";
import { marcoOf } from "./index";
import { bloquesConocidos, renumerarBloques } from "./remapeo-bloques";
import { Renumera } from "./remapeo";
import { probarRenumerar } from "./renacer";
import { darMercado } from "../mercado/testkit";
import { CLAVES_MERCADO } from "../mercado";
import { darTren } from "../tren/testkit";
import { CLAVES_TREN } from "../tren";
import { darGremios } from "../gremios/testkit";
import { gremiosOf } from "../gremios";
import { darFuerza } from "../fuerza/testkit";
import { fuerzaOf } from "../fuerza";
import { darVapor, ponerFumarola } from "../vapor/testkit";
import { vaporOf } from "../vapor";
import { darRayo } from "../rayo/testkit";
import { rayoOf } from "../rayo";
import { darBarrios, trazar } from "../barrios/testkit";
import { barriosOf } from "../barrios";
import { darSellado, ponerSellado } from "../sellado/testkit";
import { selladoOf } from "../sellado";
import { darSucio, humear } from "../sucio/testkit";
import { sucioOf } from "../sucio";
import { abrirCarros, carrosOf } from "../carros";
import { SABERES_CARROS } from "../../content/carros";
import { darE6 } from "../enfermeria/eras";
import { metalOf } from "../metal";
import { magiaOf } from "../magia";
import { defensaOf } from "../defensa";
import { crianzaOf } from "../criaturas/crianza";
import { zonasOf } from "../zonas";
import { construirOf } from "../systems/construir";

const registrar = (s: Sim): PathFinder => registerSystems(s);

/** Los tramos de las eras despiertos, con algo puesto por casilla. */
function armada(seed = 11): Sim {
  const world = generateWorld(seed);
  const st = suggestSites(world)[0];
  const sim = new Sim({ seed, colonists: 12, site: siteAt(world, st.x, st.y) });
  registerSystems(sim);
  for (let t = 0; t < 5 * TICKS_PER_DAY; t++) sim.step();
  erasOf(sim)!.st.era = 6;
  sim.stock.stone = 5000;
  sim.stock.ore = 500;
  darMercado(sim, ...CLAVES_MERCADO);
  darTren(sim, ...CLAVES_TREN);
  darGremios(sim);
  darFuerza(sim);
  darVapor(sim);
  darRayo(sim);
  darBarrios(sim);
  darSellado(sim);
  darSucio(sim);
  abrirCarros(sim, Object.keys(SABERES_CARROS) as never);
  darE6(sim);
  metalOf(sim)!.activar();
  magiaOf(sim)!.registrar();
  defensaOf(sim)!.activar();
  crianzaOf(sim)!.activar();
  const m = sim.map;
  const c = sim.agents.pos[0];
  const x0 = m.xOf(c), y0 = m.yOf(c);
  sim.apply({ type: "vapor", act: "poner", k: "caldera", pos: m.idx(x0 + 3, y0 + 3, 0) } as never);
  sim.apply({ type: "fuerza", act: "poner", k: "rueda", pos: m.idx(x0 - 3, y0 + 2, 0) } as never);
  ponerSellado(sim, "sello", m.idx(x0 + 2, y0 - 3, 0));
  sim.apply({ type: "rayo", act: "poner", k: "caseta", pos: m.idx(x0 + 4, y0, 0) } as never);
  // La carga va en roca cerrada: el primer cuadro de 2 × 2 con roca alrededor desde (x0 + 5, y0 + 5) en el nivel −1, para
  // que espere su trabajo como las demás cosas puestas. Desde la autonomía (tramo 1) la colonia vive otra partida: ese
  // cuadro justo puede estar cavado y, si se alcanza, los colonos libres la hacen tronar antes de renacer.
  const [cx, cy] = rocaCerca(m, x0 + 5, y0 + 5, 1);
  sim.apply({ type: "gremios", act: "carga", x0: cx, y0: cy, x1: cx + 1, y1: cy + 1, z: 1 } as never);
  trazar(sim, x0 - 8, y0 - 8, x0 + 8, y0 + 8, "casas" as never);
  ponerFumarola(sim, m.idx(x0 + 7, y0 + 1, 1));
  humear(sim, m.idx(x0 + 1, y0 + 6, 0));
  sim.apply({ type: "zona", act: "destino", llave: c, d: "curar" } as never);
  // Autonomía, tramo 2: un salón de 5 × 5 en z 1 (su centro queda sin apoyo: vano 1) y una columna en el centro.
  for (let y = y0 + 3; y <= y0 + 7; y++) for (let x = x0 - 8; x <= x0 - 4; x++) m.setTile(m.idx(x, y, 1), Tile.Open);
  sim.apply({ type: "construir", act: "columna", x0: x0 - 6, y0: y0 + 5, x1: x0 - 6, y1: y0 + 5, z: 1 });
  expect(construirOf(sim)!.colMarca.has(m.idx(x0 - 6, y0 + 5, 1))).toBe(true);
  for (let t = 0; t < 2 * TICKS_PER_DAY; t++) sim.step();
  return sim;
}

/** El primer cuadro de 2 × 2 de roca (o mena) sin marca y con roca en todo su borde, por anillos desde (x, y) en z. */
function rocaCerca(m: GameMap, x: number, y: number, z: number): [number, number] {
  const roca = (a: number, b: number) => {
    if (a < 0 || b < 0 || a >= m.w || b >= m.h) return false;
    const i = m.idx(a, b, z);
    return (m.tiles[i] === Tile.Rock || m.tiles[i] === Tile.Ore) && m.marks[i] === Mark.None;
  };
  for (let r = 0; r < 16; r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const a = x + dx, b = y + dy;
        let ok = true;
        for (let yy = b - 1; ok && yy <= b + 2; yy++) for (let xx = a - 1; ok && xx <= a + 2; xx++) ok = roca(xx, yy);
        if (ok) return [a, b];
      }
  throw new Error("sin roca cerca para la carga");
}

/** Lo puesto por casilla, como x, y, z (lo que tiene que seguir en su lugar). */
function lugares(sim: Sim): string[] {
  const m = sim.map;
  const out: string[] = [];
  const xyz = (k: string, i: number) => out.push(i < 0 ? `${k}:-` : `${k}:${m.xOf(i)},${m.yOf(i)},${m.zOf(i)}`);
  for (const o of vaporOf(sim)!.obras) xyz("vapor", o.pos);
  for (const i of vaporOf(sim)!.fumarolas) xyz("fumarola", i);
  for (const o of fuerzaOf(sim)!.obras) xyz("fuerza", o.pos);
  for (const o of selladoOf(sim)!.obras) xyz("sellado", o.pos);
  for (const o of rayoOf(sim)!.cosas) xyz("rayo", o.pos);
  for (const i of gremiosOf(sim)!.carga) xyz("carga", i);
  for (const o of barriosOf(sim)!.obras) xyz("barrios", o.pos);
  for (const b of barriosOf(sim)!.barrios) out.push(`barrio:${b.x0},${b.y0},${b.x1},${b.y1}`);
  for (const i of sucioOf(sim)!.fuentes.keys()) xyz("humo", i);
  xyz("despensa", carrosOf(sim)!.dep);
  for (const d of zonasOf(sim)!.destinos) xyz("destino", d.llave);
  for (const o of defensaOf(sim)!.obras) xyz("defensa", o.pos);
  const co = construirOf(sim)!;
  for (const i of co.columnas) xyz("columna", i);
  for (const i of co.colMarca) xyz("columna marcada", i);
  for (let a = 0; a < sim.agents.count; a++) xyz("colono", sim.agents.pos[a]);
  return out;
}

/** Hasta el alba en que toca renacer; renace y comprueba que todo siga en su lugar y que cada bloque se lea entero. */
function renacerComprobado(sim: Sim, W: number, H: number): Sim {
  while (!marcoOf(sim)!.debeRenacer()) sim.step();
  for (const f of sim.settleHooks) f();
  const antes = lugares(sim);
  const blobs: Record<string, ArrayBuffer> = {};
  for (const [k, f] of sim.saveHooks) blobs[k] = f();
  const dados = renumerarBloques(new Renumera({ w: sim.map.w, h: sim.map.h, d: sim.map.d, W, H }), blobs);
  const r = marcoOf(sim)!.renacer(registrar);
  expect(r).not.toBeNull();
  const nueva = r!.sim;
  expect([nueva.map.w, nueva.map.h]).toEqual([W, H]);
  expect(lugares(nueva)).toEqual(antes);
  const dec = new TextDecoder();
  for (const [k, buf] of Object.entries(dados)) {
    if (k === "vivo") continue;
    const ahora = nueva.saveHooks.get(k)?.();
    expect(ahora, k).toBeDefined();
    expect(dec.decode(new Uint8Array(ahora!)), k).toBe(dec.decode(new Uint8Array(buf)));
  }
  return nueva;
}

/** Un tick con lo que hace el worker: si toca renacer, renace. */
function paso(sim: Sim): Sim {
  sim.step();
  const mk = marcoOf(sim);
  if (mk?.debeRenacer()) {
    const r = mk.renacer(registrar);
    if (r) return r.sim;
  }
  return sim;
}

describe("tomar tierra con las eras (6c-3, tajada 3)", () => {
  it("la lista conoce los bloques de las eras y lo puesto: renace al este y al sur con cada cosa en su lugar", () => {
    let sim = armada();
    const bloques = [...sim.saveHooks.keys()];
    for (const b of ["mercado", "liga", "tren", "gremios", "fuerza", "vapor", "rayo", "barrios", "sellado", "sucio", "carros", "metal", "magia", "defensa", "crianza", "zonas"])
      expect(bloques, b).toContain(b);
    expect(bloques.filter((k) => !bloquesConocidos().includes(k))).toEqual([]);
    expect(() => probarRenumerar(sim, 192, 128)).not.toThrow();
    // Algo puesto por casilla en varios tramos (si no, la prueba no prueba nada).
    expect(lugares(sim).filter((l) => !l.startsWith("colono")).length).toBeGreaterThanOrEqual(8);
    sim.apply({ type: "tierra", lado: "este" });
    expect(marcoOf(sim)!.franja).not.toBeNull();
    sim = renacerComprobado(sim, 192, 128);
    for (let t = 0; t < 200; t++) sim.step();
    sim.apply({ type: "tierra", lado: "sur" });
    expect(marcoOf(sim)!.franja).not.toBeNull();
    sim = renacerComprobado(sim, 192, 192);
    for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
    expect(sim.agents.alive).toBeGreaterThan(0);
  });

  it("guardar a mitad de la franja y seguir es igual a no guardar, también después de renacer", () => {
    const base = armada();
    base.apply({ type: "tierra", lado: "este" });
    for (let t = 0; t < 60; t++) base.step();
    let a: Sim = base;
    let b = loadSim(saveSim(base));
    registerSystems(b);
    expect(stateHash(b)).toBe(stateHash(a));
    const fin = base.tick + TICKS_PER_DAY + 300;
    while (a.tick < fin) {
      a = paso(a);
      b = paso(b);
    }
    expect(a.map.w).toBe(192);
    expect(b.map.w).toBe(192);
    expect(stateHash(b)).toBe(stateHash(a));
    // La partida ancha con las eras se guarda y se carga igual.
    const c = loadSim(saveSim(a));
    registerSystems(c);
    expect(stateHash(c)).toBe(stateHash(a));
    for (let t = 0; t < 300; t++) {
      a.step();
      c.step();
    }
    expect(stateHash(c)).toBe(stateHash(a));
  });
  it("lo que antes esperaba se renumera: el incendio en curso, la Grande en el mapa, la guerra rara y los barrios de 64", () => {
    const r = new Renumera({ w: 128, h: 128, d: 10, W: 192, H: 128 });
    const f = (x: number, y: number, z: number) => (z * 128 + y) * 192 + x;
    const i = (x: number, y: number, z: number) => (z * 128 + y) * 128 + x;
    const json = (o: unknown) => new TextEncoder().encode(JSON.stringify(o)).buffer as ArrayBuffer;
    const leer = (b: ArrayBuffer) => JSON.parse(new TextDecoder().decode(new Uint8Array(b)));
    const caos = { f: 1, ar: [i(5, 6, 0), 3], ce: [], inc: { t: 9, q: "huerto", pos: i(5, 6, 0), por: [], qm: {}, h: [], mu: [], ap: "", cd: [], es: [4, i(7, 8, 1)] }, vi: [], fu: [], ro: [], rn: -1, hd: 0, ol: [], ul: 0, be: [], rc: [], ru: -1, su: [], sc: 0, se: -1, sd: -1 };
    const grandes = { f: 1, g: [], nv: [], nac: [], of: [], li: [], ra: [], caz: [], mu: [], hm: [], lm: [], rn: [], ca: [], en: [2, i(1, 2, 0), i(0, 2, 0), 999, i(9, 9, 0), 0, 0, 0, false, false, false, i(9, 9, 0), i(1, 3, 0), i(1, 4, 0)] };
    const rarezas = { f: 1, cupo: 0, ultimo: 0, prodigio: 0, activos: [], pend: [], vistos: [], personas: [], ganchos: [], g: { f: 1, pend: [], sen: [], cad: [], bat: [], cap: [], ult: 0, cai: null } };
    // Rayo: la caseta en el barrio de 64 (fila 1, columna 1: 1003 con dos por fila, 1004 con tres).
    const rayo = { v: 1, dados: [], cosas: [[1, i(70, 70, 0), 1003, 0, 1, -1, 0, 0]], cortes: [[1003, 5, 0]], avisos: [[1003, 0, 0]], tormentas: [], envidia: [], luz: [7, 1003], oscuro: [[1003, 2]], firsts: 0, stats: {}, ultimoSabotaje: -1, guardadoAntes: 0, redesF: [[0, 0, 0, "", [i(70, 70, 0)]]] };
    const sucio = { v: 1, dados: [], f: [[i(3, 3, 0), 9, "caldera"]], c: [], h: [[3, 50, 0, 0]], ch: [[i(3, 3, 0), 3, 1]], fi: [], ja: [], g: [[1 * 8 + 1, 10, 0]], ve: [], card: -1, cardB: 3, ped: [[3, 4]], li: -1, agr: [] };
    const out = renumerarBloques(r, { caos: json(caos), grandes: json(grandes), rarezas: json(rarezas), rayo: json(rayo), sucio: json(sucio) });
    const c = leer(out.caos);
    expect([c.inc.pos, c.inc.es]).toEqual([f(5, 6, 0), [4, f(7, 8, 1)]]);
    expect(leer(out.grandes).en).toEqual([2, f(1, 2, 0), f(0, 2, 0), 999, f(9, 9, 0), 0, 0, 0, false, false, false, f(9, 9, 0), f(1, 3, 0), f(1, 4, 0)]);
    expect(leer(out.rarezas).g).toEqual(rarezas.g);
    const ra = leer(out.rayo);
    expect(ra.cosas[0].slice(0, 3)).toEqual([1, f(70, 70, 0), 1004]);
    expect([ra.cortes[0][0], ra.avisos[0][0], ra.oscuro[0][0], ra.luz, ra.redesF[0][4]]).toEqual([1004, 1004, 1004, [7, 1004], [f(70, 70, 0)]]);
    const su = leer(out.sucio);
    // El gas va por bloque de 16: (1, 1) es el 9 con 8 por fila y el 13 con 12.
    expect([su.f[0][0], su.h[0][0], su.ch[0], su.g[0][0], su.cardB, su.ped[0][0]]).toEqual([f(3, 3, 0), 4, [f(3, 3, 0), 4, 1], 13, 4, 4]);
    // Con los barrios de 11d, el humo va por su id: no se toca.
    const conB = leer(renumerarBloques(new Renumera({ w: 128, h: 128, d: 10, W: 192, H: 128 }), { sucio: json(sucio), barrios: json({ v: 1, dados: [], forma: "", nextId: 1, firsts: 0, barrios: [], obras: [], cartas: [] }) }).sucio);
    expect([conB.h[0][0], conB.cardB]).toEqual([3, 3]);
  });
});

