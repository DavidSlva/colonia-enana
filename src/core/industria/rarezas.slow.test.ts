/**
 * Prueba lenta del tramo 11i (no corre con `npm test`; solo en GitHub Actions con `npm run test:lento`): la condición de
 * "Lista cuando" de su fila en docs/diseno.md. En 20 partidas de 30 años con las eras 7 a 9 puestas a mano (todos los
 * sistemas, el mundo, la estrategia simple y los hechos de 11a a 11g publicados a mano con los guiones de
 * `rarezas-testkit.ts`), cada una ve al menos 3 sucesos raros de las eras 7 a 9 y una cadena de dos o más; ningún
 * "¿Por qué?" es falso; y en calmo (4 partidas más) nadie muere por ellos, todo daño es leve y llega después de su
 * aviso. Repartida en `partes/` (src/core/testing/reparto.ts): cada parte corre cuatro semillas (o dos de calmo).
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../calendar";
import { worldCase } from "../testing/guardado";
import { parte, principal, compartir, tomar } from "../testing/reparto";
import { rarezasIndustriaOf } from "./rarezas";
import { colaDeGuiones, publicarGuion } from "./rarezas-testkit";

const DAY = TICKS_PER_DAY;
const ANIOS = 30;
const CLASICO = Array.from({ length: 20 }, (_, k) => 100 + k);
const CALMO = [300, 301, 302, 303];

interface Resultado {
  seed: number;
  dif: string;
  /** Ids de los sucesos que salieron (sin avisos ni cierres de cadena). */
  sucesos: string[];
  /** Largos de las cadenas cerradas. */
  cadenas: number[];
  falsas: string[];
  muertes: number;
  danosNoLeves: number;
  /** Cartas con daño que llegaron sin su aviso. */
  sinAviso: string[];
  vivos: number;
  anios: number;
  ms: number;
}

function jugar(seed: number, dif: "calmo" | "clasico"): Resultado {
  const t0 = Date.now();
  const c = worldCase(seed, 0, []);
  const sim = new Sim(c.sim);
  registerSystems(sim, { ...(c.register ?? {}), dificultad: dif });
  const st = c.newState?.();
  const mod = rarezasIndustriaOf(sim)!;
  const r: Resultado = { seed, dif, sucesos: [], cadenas: [], falsas: [], muertes: 0, danosNoLeves: 0, sinAviso: [], vivos: 0, anios: 0, ms: 0 };
  mod.onCarta = (x) => {
    for (const cl of x.clausulas) if (!cl.ok()) r.falsas.push(`${x.id}:${x.des} «${cl.t}»`);
    if (x.id.startsWith("cadena:")) r.cadenas.push(x.cadena);
    else if (!x.senal) r.sucesos.push(x.id);
    if (x.mato) r.muertes++;
    if (x.dano && x.dano !== "leve") r.danosNoLeves++;
    if (x.dano && !x.senal && !x.clausulas.some((k) => k.t.startsWith("Hubo aviso"))) r.sinAviso.push(x.id);
  };
  const cola = colaDeGuiones(seed);
  for (let d = 0; d < ANIOS * 60; d++) {
    for (let t = 0; t < DAY; t++) {
      if (sim.tick % DAY === 0) {
        c.daily?.(sim, st);
        if (sim.agents.alive > 0) for (const [, h, causa] of cola.tocar(d)) publicarGuion(sim, h, causa, d % sim.agents.count);
      }
      sim.step();
    }
    if (sim.agents.alive === 0) break;
  }
  r.vivos = sim.agents.alive;
  r.anios = Math.floor(sim.tick / TICKS_PER_YEAR);
  r.ms = Date.now() - t0;
  return r;
}

const resumen = (r: Resultado) =>
  `semilla ${r.seed} (${r.dif}, ${Math.round(r.ms / 1000)} s, ${r.anios} años, ${r.vivos} vivos): ${r.sucesos.length} sucesos [${[...new Set(r.sucesos)].join(", ")}], cadenas ${JSON.stringify(r.cadenas)}, muertes ${r.muertes}, daños no leves ${r.danosNoLeves}`;

function revisar(r: Resultado): void {
  console.log(resumen(r));
  expect(r.falsas, `«¿Por qué?» falsos en la semilla ${r.seed}`).toEqual([]);
  if (r.dif === "clasico") {
    expect(r.sucesos.length, `sucesos en la semilla ${r.seed}`).toBeGreaterThanOrEqual(3);
    expect(r.cadenas.filter((n) => n >= 2).length, `cadenas en la semilla ${r.seed}`).toBeGreaterThanOrEqual(1);
  } else {
    expect(r.muertes, `calmo mató en la semilla ${r.seed}`).toBe(0);
    expect(r.danosNoLeves, `calmo hirió grave en la semilla ${r.seed}`).toBe(0);
    expect(r.sinAviso, `calmo sin aviso en la semilla ${r.seed}`).toEqual([]);
  }
}

describe("11i · 20 partidas de 30 años con las eras 7 a 9 puestas a mano", () => {
  for (const seed of parte("clasico", CLASICO)) {
    it(`clásico, semilla ${seed}: al menos 3 sucesos y una cadena de dos; ningún «¿Por qué?» falso`, () => {
      const r = jugar(seed, "clasico");
      compartir("clasico", seed, r);
      revisar(r);
    }, 900_000);
  }
  for (const seed of parte("calmo", CALMO)) {
    it(`calmo, semilla ${seed}: nadie muere por ellos, todo daño es leve y viene después de su aviso`, () => {
      const r = jugar(seed, "calmo");
      compartir("calmo", seed, r);
      revisar(r);
    }, 900_000);
  }

  if (principal()) it("las 20 de clásico cumplen todas (y las 4 de calmo)", () => {
    const todas = [
      ...CLASICO.map((s) => tomar("clasico", s, () => jugar(s, "clasico"))),
      ...CALMO.map((s) => tomar("calmo", s, () => jugar(s, "calmo"))),
    ];
    for (const r of todas) revisar(r);
  }, 3_600_000);
});
