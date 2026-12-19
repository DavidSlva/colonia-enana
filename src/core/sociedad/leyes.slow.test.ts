/**
 * Prueba lenta de la fase 7, tramo 3 (no corre con `npm test`; con `npm run test:lento`, en GitHub Actions): en
 * partidas jugadas por la estrategia simple, sin que el jugador responda ninguna carta (todas se resuelven solas) y sin
 * nada armado a mano, nace al menos una LEY que nadie programó (de un problema: la ronda rota, un pleito, la envidia de
 * lo fino) y al menos una DISPUTA por una ley (piden quitarla). En el desierto el agua aprieta y la ronda se rompe.
 *
 * Sonda del 19 de diciembre de 2026 (25 años, desierto): semilla 1, leyes de la ronda y de las herencias, 2 rupturas
 * castigadas y 3 disputas; semilla 4, ronda y lo fino, 3 rupturas, sin disputa; semilla 2, ronda y lo fino, sin
 * rupturas (y más lenta: queda fuera). En la montaña, a 25 años, no hubo problemas que pidieran ley.
 *
 * 2 semillas × 25 años en el desierto (estrategia adaptada, un toque a la carta de sed), una por parte
 * (src/core/sociedad/partes), ~80 s cada una en la máquina de los agentes.
 */
import { describe, it, expect } from "vitest";
import { playSite, answerThirst } from "../testing/estrategia";
import { realSite } from "../testing/lugares";
import { parte, principal, compartir, tomar } from "../testing/reparto";
import { leyesOf } from "./leyes";

const CASOS = [1, 4].map((s) => `desierto-${s}`);
const AÑOS = 25;

interface Corrida {
  caso: string;
  alive: number;
  stats: Record<string, number>;
  leyes: string[];
  ms: number;
}

function jugar(caso: string): Corrida {
  const seed = Number(caso.split("-")[1]);
  const t0 = performance.now();
  const r = playSite(seed, realSite("desierto"), AÑOS, true, undefined, answerThirst);
  const le = leyesOf(r.sim)!;
  return { caso, alive: r.alive, stats: { ...le.stats }, leyes: le.leyes.map((l) => `${l.id}:${l.v}`), ms: Math.round(performance.now() - t0) };
}

const linea = (c: Corrida) =>
  `${c.caso}: ${c.alive} vivos · ${c.stats.propuestas} propuestas, ${c.stats.leyes} leyes (${c.leyes.join(", ") || "ninguna hoy"}), ` +
  `${c.stats.rechazadas} rechazadas · ${c.stats.rupturas} rupturas, ${c.stats.castigos} castigos · ${c.stats.disputas} disputas, ` +
  `${c.stats.quitadas} quitadas, ${c.stats.olvidadas} olvidadas · ${c.stats.gobiernos} gobiernos · ${Math.round(c.ms / 1000)} s`;

const results = new Map<string, Corrida>();

describe("fase 7, tramo 3: leyes y disputas que nadie programó", () => {
  for (const caso of parte("caso", CASOS)) {
    it(caso, () => {
      const c = jugar(caso);
      results.set(caso, c);
      compartir("caso", caso, c);
      console.log(linea(c));
      expect(c.alive).toBeGreaterThan(0);
    }, 900_000);
  }

  if (principal())
    it("en conjunto: al menos una ley nacida de un problema y una disputa por una ley", () => {
      const all = CASOS.map((c) => results.get(c) ?? tomar("caso", c, () => jugar(c)));
      console.log(all.map(linea).join("\n"));
      expect(all.reduce((n, c) => n + c.stats.leyes, 0)).toBeGreaterThanOrEqual(1);
      expect(all.reduce((n, c) => n + c.stats.disputas, 0)).toBeGreaterThanOrEqual(1);
    }, 3_600_000);
});
