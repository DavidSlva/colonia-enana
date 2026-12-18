/**
 * "Solo lo importante pausa" (decisión 2026-12-18), la meta medida: en los dos primeros años (120 días), seis semillas,
 * con la estrategia scriptada y con la descuidada, como mucho UNA pausa cada 10 minutos de juego real a 1× de media
 * (6 por hora, 0,2 por día de juego), sin perder ninguna de las importantes (amenazas, peligro de muerte, ataques, la
 * última comida, la era). Nadie responde las cartas: el peor caso. Imprime lo de antes («Preguntar todo») al lado.
 * La rápida (una semilla) está en pausas.test.ts; las partes, en partes/pausas.*.
 */
import { describe, it, expect } from "vitest";
import { medirPausas, lineaMedida, resumenPausas, type MedidaPausas } from "./testing/pausas";
import { parte, principal, compartir, tomar } from "./testing/reparto";

const SEEDS = [1, 2, 3, 4, 5, 6];
const DIAS = 120;
/** Meta: pausas por hora real a 1× (una cada 10 minutos). */
const META_POR_HORA = 6;

const hechas = new Map<number, MedidaPausas[]>();
function medir(seed: number): MedidaPausas[] {
  let r = hechas.get(seed);
  if (!r) hechas.set(seed, (r = [medirPausas(seed, false, DIAS), medirPausas(seed, true, DIAS)]));
  return r;
}

describe("solo lo importante pausa: dos años, seis semillas", () => {
  for (const seed of parte("semilla", SEEDS))
    it(`semilla ${seed}: ninguna importante perdida`, () => {
      const rs = medir(seed);
      compartir("semilla", seed, rs);
      for (const r of rs) {
        console.log(lineaMedida(r));
        expect(r.perdidas.importante).toEqual([]);
        expect(r.perdidas.todo).toEqual([]);
        expect(r.sinSource).toBe(0);
      }
    });

  if (principal())
    it(`de media, como mucho ${META_POR_HORA} pausas por hora real a 1× con «Solo lo importante»`, () => {
      const all = SEEDS.flatMap((s) => tomar("semilla", s, () => medir(s)));
      const dias = all.reduce((n, r) => n + r.dias, 0);
      const media = (m: "importante" | "todo") => (all.reduce((n, r) => n + r.modos[m].pausas.length, 0) / dias) * 30;
      const imp = media("importante");
      const todo = media("todo");
      console.log(`media: «Solo lo importante» ${imp.toFixed(2)} pausas/h (${(imp / 30).toFixed(3)}/día), «Preguntar todo» ${todo.toFixed(2)}/h (${(todo / 30).toFixed(3)}/día)`);
      console.log(`cartas con opciones ${all.reduce((n, r) => n + r.conOpciones, 0)}, elegidas solas ${all.reduce((n, r) => n + r.porDefecto, 0)}`);
      console.log(`lo que pausa con «Solo lo importante»:\n  ${resumenPausas(all, "importante").join("\n  ")}`);
      console.log(`lo que más pausaba con «Preguntar todo»:\n  ${resumenPausas(all, "todo").slice(0, 12).join("\n  ")}`);
      expect(imp).toBeLessThanOrEqual(META_POR_HORA);
      // Ninguna partida pasa del doble de la meta (una racha mala de derrumbes no puede volver a pausar a cada rato).
      for (const r of all) expect(r.modos.importante.porHora, lineaMedida(r)).toBeLessThanOrEqual(2 * META_POR_HORA);
      expect(todo).toBeGreaterThan(imp);
    });
});
