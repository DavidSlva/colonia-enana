/**
 * Autonomía, tramo 6 ("La obra larga"; diseño "Enanos que trabajan solos (autonomía)" de docs/diseno.md, decisión
 * "Autonomía, tramo 6" del 2026-12-25 en docs/decisiones.md): "Se comprueba que del día 30 al 120 trabajan de 60 a 75 %
 * del tiempo despiertos, nadie dice 'Sin hacer nada' y no pasan de 48 casillas cavadas por persona" (eran 40; David lo subió a 48).
 *  - 10 semillas (1 a 10), el lugar sugerido del mundo, 128×128×10, 7 fundadores, clásico, sin órdenes (la partida
 *    nueva del juego: "Hacen mucho").
 *  - La medida es la de `src/core/testing/trabajo.ts`: adultos N0 despiertos, sin reclutar y fuera de crisis, mirados
 *    cada 20 ticks; "trabajan" = con un trabajo tomado y sin estar comiendo; "Sin hacer nada" = lo que dice su ficha;
 *    las casillas cavadas son todas las de la partida (roca, tierra, mena) sobre los adultos vivos al día 120.
 *  - Una colonia que no llega con adultos al día 120 no se mide (eso lo cuida el tramo 3); se anota.
 * Las semillas van de a dos en partes/obra-larga-econ.semilla-*.slow.test.ts (src/core/testing/reparto.ts); el nombre
 * lleva "econ" para correr en el grupo "partidas-y-comida" de GitHub Actions.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "./sim";
import { registerSystems } from "./systems";
import { partidaNueva } from "./systems/autonomia";
import { newWorldChoice, siteAt } from "./world";
import { historiaDe, conRuinas } from "./historia";
import { REAL_SITE } from "./testing/estrategia";
import { contarCavadas, medirTrabajo, pctTrabajo, cavadasPorAdulto } from "./testing/trabajo";
import { parte, principal, compartir, tomar } from "./testing/reparto";

const SEEDS = Array.from({ length: 10 }, (_, i) => i + 1);
const DESDE = 30;
const HASTA = 120;
/** Lo que pide el diseño. */
const TRABAJO_MIN = 60;
const TRABAJO_MAX = 75;
/** El tope de lo excavado por persona: 48 desde que David lo subió (era 40; decisión "Tope de 48" en docs/decisiones.md). */
const CAVADAS_MAX = 48;

interface Medida {
  adultos: number;
  pct: number;
  sinHacer: number;
  cavadas: number;
}

function jugar(seed: number): Medida {
  const t0 = performance.now();
  const ch = newWorldChoice(seed);
  const sg = ch.suggestions[seed % ch.suggestions.length];
  const sim = new Sim({ ...REAL_SITE, seed, site: conRuinas(siteAt(ch.world, sg.x, sg.y), historiaDe(ch.world)) });
  registerSystems(sim, { dificultad: "clasico" });
  partidaNueva(sim);
  const c = contarCavadas(sim);
  const m = medirTrabajo(sim, DESDE, HASTA, c);
  const r = { adultos: m.adultos, pct: pctTrabajo(m), sinHacer: m.sinHacer, cavadas: cavadasPorAdulto(m) };
  const libres = [...m.libres]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([k, v]) => `${k} ${((100 * v) / Math.max(1, m.despierto)).toFixed(0)} %`)
    .join(", ");
  console.log(
    `semilla ${seed} (${sim.site.placeName}): trabajan ${r.pct.toFixed(1)} % | "Sin hacer nada" ${r.sinHacer} miradas | ${r.cavadas.toFixed(1)} casillas por adulto (${r.adultos} adultos) | libres: ${libres} | ${Math.round(performance.now() - t0)} ms`,
  );
  return r;
}

describe("Autonomía, tramo 6: del día 30 al 120 trabajan de 60 a 75 %, nadie sin hacer nada, hasta 48 casillas", () => {
  const got = new Map<number, Medida>();
  for (const seed of parte("semilla", SEEDS)) {
    it(`semilla ${seed}`, () => {
      const r = jugar(seed);
      got.set(seed, r);
      compartir("semilla", seed, r);
    }, 900_000);
  }

  if (principal())
    it("cada colonia viva cumple la medida", () => {
      const fallan: string[] = [];
      let medidas = 0;
      for (const seed of SEEDS) {
        const r = got.get(seed) ?? tomar("semilla", seed, () => jugar(seed));
        if (r.adultos === 0) {
          console.log(`semilla ${seed}: sin adultos al día ${HASTA}, no se mide`);
          continue;
        }
        medidas++;
        if (r.pct < TRABAJO_MIN || r.pct > TRABAJO_MAX) fallan.push(`semilla ${seed}: trabajan ${r.pct.toFixed(1)} %`);
        if (r.sinHacer > 0) fallan.push(`semilla ${seed}: "Sin hacer nada" ${r.sinHacer} veces`);
        if (r.cavadas > CAVADAS_MAX) fallan.push(`semilla ${seed}: ${r.cavadas.toFixed(1)} casillas por adulto`);
      }
      console.log(`medidas ${medidas} de ${SEEDS.length}; fallan: ${fallan.length ? fallan.join(" | ") : "ninguna"}`);
      expect(medidas).toBeGreaterThan(0);
      expect(fallan).toEqual([]);
    }, 3_600_000);
});
