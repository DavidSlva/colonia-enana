/**
 * Fase 9, tramo 9c: las armas no rompen la economía. Con la partida del teléfono (playEcon: lugar sugerido, 128×128×10,
 * 7 fundadores, estrategia normal) jugada 2 años, tres variantes por semilla:
 *  - "paz": como siempre pero sin las Grandes de C4 (ningún arma: nadie se arma). Una Grande que ronda es una amenaza
 *    de verdad (la semilla 2 trae una "por la luz en lo oscuro" el día 34) y con ella la defensa 9b arma una guardia
 *    "Pocos", como debe; la variante de paz las deja dormidas toda la partida para medir la economía sin amenaza
 *    (docs/decisiones.md, "Arreglos de la batería lenta: la paz de 9c sin Grandes");
 *  - "guardia": tres de guardia armados desde el día 1 (lo que hará 9b), reserva en "Lo justo";
 *  - "todos": "Armar a todos" desde el día 1 (lo más caro que puede pedir el jugador).
 * En las tres, la comida por cabeza de cada otoño queda sobre el piso de ECON-01 (10 días), nadie muere de hambre y
 * la colonia no pierde a más de uno respecto de "paz": se cuentan los muertos, no los vivos, porque los vivos suman
 * también a los forasteros y los de los clanes que llegan o no según el azar de los sucesos (semilla 2 sobre bfd45b9:
 * nadie murió en ninguna variante, pero a "paz" le llegaron dos forasteros más en el año 2 y "todos" quedaba con dos
 * vivos menos; docs/decisiones.md, "Arreglos de la batería lenta (run 51525695034)"). (Comparar la comida de una variante con la de otra semilla a
 * semilla no sirve: un solo cambio temprano desvía la partida y la comida varía ±40 % entre variantes sin armas de
 * por medio; medido en la primera corrida, docs/decisiones.md, "Fase 9, tramo 9c".) Cada línea imprime lo medido.
 * Las semillas van en partes/armas-economia.semilla-*.slow.test.ts (src/core/testing/reparto.ts).
 */
import { describe, it, expect } from "vitest";
import { playEcon, type EconRun } from "../testing/estrategia";
import { parte } from "../testing/reparto";
import { armasOf } from "./armas";
import { elaboracionOf } from ".";
import { Activity } from "../agents";
import type { Sim } from "../sim";
import { ARMAS_DESDE } from "../../content/formas";
import { criaturasOf } from "../criaturas/grandes";

const SEEDS = [1, 2, 3];
const YEARS = 2;

const guardia = (sim: Sim) => {
  const ar = armasOf(sim)!;
  ar.guardia = () => {
    const out: number[] = [];
    for (let a = 0; a < sim.agents.count && out.length < 3; a++) if (sim.agents.activity[a] !== Activity.Dead && (sim.people?.lifeStage?.(sim.agents.nameId[a]) ?? 1) !== 0) out.push(a);
    return out;
  };
};

/** La paz de verdad: las Grandes duermen toda la partida (sin despertar, ni rondar ni bajar a comer). */
const sinGrandes = (sim: Sim) => {
  for (const e of criaturasOf(sim)?.e ?? []) {
    if (e.vida === "muerta") continue;
    e.vida = "dormida";
    e.hasta = -1;
  }
};

function medir(r: EconRun, nombre: string, seed: number): { dias: number; vivos: number; muertos: number; armas: number } {
  const e = elaboracionOf(r.sim)!;
  let armas = 0;
  for (let k = 0; k < e.n; k++) if (!(e.flags[k] & 128) && e.forma[k] >= ARMAS_DESDE) armas++;
  const dias = r.autumns.at(-1)?.days ?? 0;
  const pe = r.sim.people as unknown as { count: number; dead: Uint8Array; gen: Uint8Array; born: Int32Array };
  let muertos = 0;
  let llegaron = 0;
  for (let p = 0; p < pe.count; p++) {
    if (pe.dead[p]) muertos++;
    if (pe.gen[p] === 0 && pe.born[p] > 0) llegaron++;
  }
  console.log(`semilla ${seed} ${nombre}: otoños ${r.autumns.map((a) => a.days).join(" ")} | vivos ${r.alive} | muertos ${muertos} | llegaron ${llegaron} | hambre ${r.hungerDeaths} | armas ${armas} (llevan ${armasOf(r.sim)!.portadores().length}) | piedra ${Math.floor(r.sim.stock.stone)} | ${Math.round(r.ms)} ms`);
  return { dias, vivos: r.alive, muertos, armas };
}

describe("9c · las armas no rompen la economía", () => {
  for (const seed of parte("semilla", SEEDS)) {
    it(`semilla ${seed}`, () => {
      const paz = medir(playEcon(seed, YEARS, false, sinGrandes), "paz", seed);
      const g = playEcon(seed, YEARS, false, guardia);
      const gu = medir(g, "guardia", seed);
      const to = playEcon(seed, YEARS, false, (s) => s.apply({ type: "armar", on: true }));
      const todos = medir(to, "todos", seed);
      expect(paz.armas).toBe(0);
      expect(gu.armas).toBeGreaterThan(0);
      expect(gu.muertos).toBeLessThanOrEqual(paz.muertos + 1);
      expect(todos.muertos).toBeLessThanOrEqual(paz.muertos + 1);
      expect(todos.armas).toBeGreaterThan(0);
      for (const r of [g, to]) {
        expect(r.hungerDeaths).toBe(0);
        for (const a of r.autumns) expect(a.days).toBeGreaterThanOrEqual(10);
      }
    }, 1_800_000);
  }
});
