/**
 * Peleas, parte 6: lo que suena de una pelea (src/tres/ecos.ts) y los ecos que anotan los cuadros de la pelea, la
 * llegada, el asalto y la caza (sus demos de `?demo=`, que usan los mismos directores que la partida). Solo vista:
 * nada de esto toca la partida.
 */
import { afterEach, describe, expect, it } from "vitest";
import { Oido, OLVIDA_MS, VENTANA_S, VOCES_MAX, Voces, ecoSi, oir, pasoEco, type Eco, type Oyente } from "./ecos";
import { peleaDe } from "./modelos/pelea";
import { llegadaDe } from "./modelos/llegada";
import { asaltoDe } from "./modelos/asalto";
import { cazaDe } from "./modelos/caza";
import type { FotoModelos } from "./modelos/api";

const g = globalThis as Record<string, unknown>;
afterEach(() => { for (const k of ["__peleaDemo", "__llegadaDemo", "__asaltoDemo", "__cazaDemo"]) delete g[k]; });

const snap = { tick: 0, paused: false, ticksPerSecond: 10, z: 0, w: 64, h: 64 };
const foto = (ahora: number): FotoModelos => ({ snap, tres: null, mapa: null, corte: 0, hasta: 3, colonos: [], animales: [], ahora, noche: 0, detalle: "bajo" }) as unknown as FotoModelos;

/** Corre una demo `ms` milisegundos a 60 cuadros por segundo y junta lo que suena (cada clave una vez). */
function oirDemo(de: (f: FotoModelos) => { ecos: Eco[] }, ms: number, desde = 0): { todos: Eco[]; repetidos: number } {
  const oido = new Oido(), todos: Eco[] = [];
  let repetidos = 0;
  const vistos = new Set<string>();
  for (let t = desde; t <= desde + ms; t += 1000 / 60) {
    const ecos = de(foto(t)).ecos;
    for (const e of oido.nuevos(ecos, t)) {
      if (vistos.has(e.clave)) repetidos++;
      vistos.add(e.clave);
      todos.push(e);
    }
  }
  return { todos, repetidos };
}

describe("peleas, parte 6: lo puro de lo que suena", () => {
  it("un momento cuenta en su cuadro y hasta VENTANA_S después, nunca antes", () => {
    expect(pasoEco(100, 100, 10)).toBe(0);
    expect(pasoEco(99, 100, 10)).toBe(-1);
    expect(pasoEco(100 + VENTANA_S * 10, 100, 10)).toBeCloseTo(VENTANA_S);
    expect(pasoEco(100 + VENTANA_S * 10 + 0.1, 100, 10)).toBe(-1);
    const out: Eco[] = [];
    ecoSi(out, 100, 101, 10, { clave: "a", son: "golpe", X: 0, Y: 0, Z: 0, f: 1 });
    ecoSi(out, 102, 101, 10, { clave: "b", son: "golpe", X: 0, Y: 0, Z: 0, f: 1 });
    expect(out.map((e) => e.clave)).toEqual(["b"]);
  });
  it("lo que ya sonó no vuelve a sonar (pausa, cuadros iguales)", () => {
    const o = new Oido();
    const e: Eco = { clave: "x", son: "caida", X: 0, Y: 0, Z: 0, f: 1 };
    expect(o.nuevos([e], 0)).toHaveLength(1);
    for (let t = 16; t < OLVIDA_MS / 2; t += 16) expect(o.nuevos([e], t)).toHaveLength(0);
  });
  it("como mucho VOCES_MAX a la vez (dos más para los fuertes) y se liberan al terminar", () => {
    const v = new Voces();
    for (let k = 0; k < VOCES_MAX; k++) expect(v.tomar(0, 0.3, false)).toBe(true);
    expect(v.tomar(0.1, 0.3, false)).toBe(false);
    expect(v.tomar(0.1, 1.5, true)).toBe(true);
    expect(v.tomar(0.1, 1.5, true)).toBe(true);
    expect(v.tomar(0.1, 1.5, true)).toBe(false);
    expect(v.tomar(0.5, 0.3, false)).toBe(true); // los golpes de 0,3 s ya terminaron
  });
  it("el volumen baja con la distancia a la cámara y en otro nivel se oye apagado", () => {
    const o: Oyente = { X: 10, Y: 0, Z: 10, dist: 14, derX: 1, derZ: 0 };
    const cerca = oir({ X: 10, Y: 0, Z: 10 }, o)!, medio = oir({ X: 18, Y: 0, Z: 10 }, o)!, lejos = oir({ X: 80, Y: 0, Z: 10 }, o);
    expect(cerca.gain).toBeCloseTo(1);
    expect(medio.gain).toBeLessThan(cerca.gain);
    expect(medio.pan).toBeGreaterThan(0); // a la derecha de la cámara
    expect(oir({ X: 2, Y: 0, Z: 10 }, o)!.pan).toBeLessThan(0);
    expect(lejos).toBeNull();
    const abajo = oir({ X: 10, Y: -2, Z: 10 }, o)!;
    expect(abajo.gain).toBeLessThan(0.5);
    expect(abajo.muffle).toBeGreaterThanOrEqual(0.75);
    // Mirando de lejos, todo suena más bajo.
    expect(oir({ X: 10, Y: 0, Z: 10 }, { ...o, dist: 60 })!.gain).toBeLessThan(0.5);
  });
});

describe("peleas, parte 6: los ecos de las demos", () => {
  it("la pelea: golpes con su arma, bloqueos y caídas, cada uno una vez; la caída de uno nuestro vibra", () => {
    g.__peleaDemo = { x: 20, y: 20, z: 0, t0: 0 };
    const { todos, repetidos } = oirDemo(peleaDe, 26000);
    expect(repetidos).toBe(0);
    const golpes = todos.filter((e) => e.son === "golpe");
    expect(golpes.length).toBeGreaterThan(3);
    expect(new Set(golpes.map((e) => e.arma)).size).toBeGreaterThan(1);
    expect(todos.some((e) => e.son === "bloqueo")).toBe(true);
    expect(todos.some((e) => e.son === "caida")).toBe(true);
    expect(todos.some((e) => e.son === "golpe" && e.vibra === "golpe")).toBe(true);
    for (const e of todos) if (e.son === "golpe" && e.vibra) expect(e.f).toBeGreaterThanOrEqual(0.55);
  });
  it("la pelea en avance rápido no suena (la pose queda fija)", () => {
    g.__peleaDemo = { x: 20, y: 20, z: 0, t0: 0, vel: 8 };
    expect(oirDemo(peleaDe, 8000).todos).toHaveLength(0);
  });
  it("la pelea contra una Grande que gana: ruge al empezar la huida, con vibración y temblor", () => {
    g.__peleaDemo = { x: 20, y: 20, z: 0, t0: 0, grande: 900003 };
    const { todos } = oirDemo(peleaDe, 52000);
    const r = todos.filter((e) => e.son === "rugido");
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ cuerpo: 3, vibra: "rugido" });
    expect(r[0].tiembla).toBeGreaterThan(0);
    expect(todos.some((e) => e.son === "golpe" && e.arma === "garra")).toBe(true);
  });
  it("la llegada: seis temblores que crecen, el retumbo de la salida y el rugido de su cuerpo", () => {
    g.__llegadaDemo = { x: 20, y: 20, z: 0, cual: 5, t0: 0 };
    const { todos, repetidos } = oirDemo(llegadaDe, 21900);
    expect(repetidos).toBe(0);
    const tiemblan = todos.filter((e) => e.son === "temblor");
    expect(tiemblan).toHaveLength(7);
    expect(tiemblan[5].f).toBeGreaterThan(tiemblan[0].f);
    const r = todos.filter((e) => e.son === "rugido");
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ cuerpo: 5, vibra: "rugido" });
    expect(r[0].tiembla).toBeGreaterThan(0);
  });
  it("la llegada vuelve a sonar en la vuelta siguiente del ciclo", () => {
    g.__llegadaDemo = { x: 20, y: 20, z: 0, cual: 1, t0: 0 };
    const { todos } = oirDemo(llegadaDe, 44000);
    expect(todos.filter((e) => e.son === "rugido")).toHaveLength(2);
  });
  it("el asalto: cada golpe del ariete y la puerta que cede (que hace temblar la pantalla)", () => {
    g.__asaltoDemo = { x: 20, y: 20, z: 0, caso: "puerta", t0: 0 };
    const { todos, repetidos } = oirDemo(asaltoDe, 12900);
    expect(repetidos).toBe(0);
    expect(todos.filter((e) => e.son === "ariete").length).toBeGreaterThan(1);
    const p = todos.filter((e) => e.son === "puerta");
    expect(p).toHaveLength(1);
    expect(p[0].tiembla).toBeGreaterThan(0);
  });
  it("la zanja y el techo suenan una vez", () => {
    g.__asaltoDemo = { x: 20, y: 20, z: 0, caso: "zanja", t0: 0 };
    expect(oirDemo(asaltoDe, 9900).todos.filter((e) => e.son === "zanja")).toHaveLength(1);
    g.__asaltoDemo = { x: 20, y: 20, z: 0, caso: "techo", t0: 0 };
    expect(oirDemo(asaltoDe, 7900, 100000).todos.filter((e) => e.son === "techo")).toHaveLength(1);
  });
  it("la riña: el puñetazo", () => {
    g.__cazaDemo = { x: 20, y: 20, z: 0, caso: "rina", t0: 0 };
    const { todos } = oirDemo(cazaDe, 8900);
    expect(todos.some((e) => e.son === "golpe" && e.arma === "punos")).toBe(true);
  });
});
