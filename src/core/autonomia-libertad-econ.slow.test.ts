/**
 * Autonomía, tramo 7 ("Máxima libertad en las dos primeras eras"; diseño "Enanos que trabajan solos (autonomía)" de
 * docs/diseno.md, decisión "Autonomía, tramo 7" del 2026-12-25 en docs/decisiones.md): "Se comprueba en 20 partidas de
 * dos años que trabajan al menos 60 de cada 100 horas despiertos también el segundo año, que sobreviven igual que en
 * Hacen mucho y que ninguna obra encierra a nadie ni pisa lo tuyo."
 *  - 20 semillas (1 a 20), el lugar sugerido del mundo, 128×128×10, 7 fundadores, clásico, sin órdenes; cada semilla
 *    se juega dos veces 120 días (dos años de 60): en Máxima libertad y en Hacen mucho (la partida nueva del juego).
 *  - Trabajo: la medida de `src/core/testing/trabajo.ts`, el segundo año (días 60 a 120), en Máxima libertad.
 *  - Sobreviven igual: colonias con algún adulto el día 120, en Máxima libertad, no menos que en Hacen mucho.
 *  - Nadie encerrado: cada 5 días, todo colono N0 que alcanzaba el núcleo del plano la vez anterior lo sigue alcanzando.
 *    Lo tuyo: ninguna marca de una obra es del jugador (lo que el jugador marca o veda lo prueba obras-libertad.test.ts).
 * Las semillas van de a dos en partes/autonomia-libertad-econ.semilla-*.slow.test.ts (src/core/testing/reparto.ts); el
 * nombre lleva "econ" para correr en el grupo "partidas-y-comida" de GitHub Actions.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "./sim";
import { registerSystems, pathfinderOf } from "./systems";
import { partidaNueva } from "./systems/autonomia";
import { obrasOf } from "./systems/obras";
import { planoOf } from "./systems/plano";
import { obrasGrandesOf } from "./systems/obras-grandes";
import { newWorldChoice, siteAt } from "./world";
import { historiaDe, conRuinas } from "./historia";
import { REAL_SITE } from "./testing/estrategia";
import { Activity } from "./agents";
import { contarCavadas, medirTrabajo, pctTrabajo } from "./testing/trabajo";
import { parte, principal, compartir, tomar } from "./testing/reparto";
import { Autonomia } from "../content/obras";

const SEEDS = Array.from({ length: 20 }, (_, i) => i + 1);
const ANIO = 60;
/** Lo que pide el diseño: al menos 60 de cada 100 horas despiertos, también el segundo año. */
const TRABAJO_MIN = 60;

interface Juego {
  adultos: number;
  vivos: number;
  anio1: number;
  anio2: number;
  encerrados: number;
  delJugador: number;
  hechas: string;
}
interface Medida {
  libre: Juego;
  mucho: Juego;
}

function una(seed: number, nivel: number): Juego {
  const ch = newWorldChoice(seed);
  const sg = ch.suggestions[seed % ch.suggestions.length];
  const sim = new Sim({ ...REAL_SITE, seed, site: conRuinas(siteAt(ch.world, sg.x, sg.y), historiaDe(ch.world)) });
  registerSystems(sim, { dificultad: "clasico" });
  partidaNueva(sim);
  obrasOf(sim)!.setAutonomia(nivel);
  const og = obrasGrandesOf(sim)!;
  const pf = pathfinderOf(sim)!;
  const ag = sim.agents;
  const c = contarCavadas(sim);
  let encerrados = 0,
    delJugador = 0;
  const alcanzaba = new Map<number, boolean>();
  const mirar = (d: number) => {
    for (const o of og.obras) for (const i of o.marcadas) if (sim.map.marcaDelJugador(i)) delJugador++;
    if (d % 5 !== 0) return;
    const nu = planoOf(sim)?.nucleo ?? -1;
    if (nu < 0) return;
    ag.tierLists();
    for (let k = 0; k < ag.n0Count; k++) {
      const a = ag.n0[k];
      if (ag.activity[a] === Activity.Dead) continue;
      const p = ag.nameId[a];
      const ok = pf.reachable(ag.pos[a], nu);
      if (!ok && alcanzaba.get(p)) encerrados++;
      alcanzaba.set(p, ok);
    }
  };
  const m1 = medirTrabajo(sim, 0, ANIO, c, mirar);
  const m2 = medirTrabajo(sim, ANIO, 2 * ANIO, c, mirar);
  return {
    adultos: m2.adultos,
    vivos: ag.livingDetailed(),
    anio1: pctTrabajo(m1),
    anio2: pctTrabajo(m2),
    encerrados,
    delJugador,
    hechas: [...og.cuantas].map(([k, v]) => `${k} ${v}`).join(", "),
  };
}

function jugar(seed: number): Medida {
  const t0 = performance.now();
  const libre = una(seed, Autonomia.Libertad);
  const mucho = una(seed, Autonomia.Mucho);
  console.log(
    `semilla ${seed}: Máxima libertad trabajan ${libre.anio1.toFixed(1)} % y ${libre.anio2.toFixed(1)} % (año 2), ${libre.adultos} adultos, ${libre.vivos} vivos, encerrados ${libre.encerrados}, sobre lo tuyo ${libre.delJugador} | hicieron: ${libre.hechas} || Hacen mucho ${mucho.anio1.toFixed(1)} % y ${mucho.anio2.toFixed(1)} %, ${mucho.adultos} adultos, ${mucho.vivos} vivos | ${Math.round(performance.now() - t0)} ms`,
  );
  return { libre, mucho };
}

describe("Autonomía, tramo 7: Máxima libertad dos años: trabajan, sobreviven como en Hacen mucho, nadie encerrado", () => {
  const got = new Map<number, Medida>();
  for (const seed of parte("semilla", SEEDS)) {
    it(`semilla ${seed}`, () => {
      const r = jugar(seed);
      got.set(seed, r);
      compartir("semilla", seed, r);
    }, 1_800_000);
  }

  if (principal())
    it("las 20 partidas cumplen la medida", () => {
      const fallan: string[] = [];
      let vivasL = 0,
        vivasM = 0,
        gente = [0, 0];
      for (const seed of SEEDS) {
        const r = got.get(seed) ?? tomar("semilla", seed, () => jugar(seed));
        if (r.libre.adultos > 0) vivasL++;
        if (r.mucho.adultos > 0) vivasM++;
        gente = [gente[0] + r.libre.vivos, gente[1] + r.mucho.vivos];
        if (r.libre.adultos > 0 && r.libre.anio2 < TRABAJO_MIN) fallan.push(`semilla ${seed}: año 2 ${r.libre.anio2.toFixed(1)} %`);
        if (r.libre.encerrados > 0) fallan.push(`semilla ${seed}: ${r.libre.encerrados} encerrados`);
        if (r.libre.delJugador > 0) fallan.push(`semilla ${seed}: ${r.libre.delJugador} marcas sobre lo tuyo`);
      }
      console.log(`vivas el día ${2 * ANIO}: Máxima libertad ${vivasL}, Hacen mucho ${vivasM} de ${SEEDS.length}; gente ${gente[0]} y ${gente[1]}; fallan: ${fallan.length ? fallan.join(" | ") : "ninguna"}`);
      expect(vivasL).toBeGreaterThanOrEqual(vivasM);
      expect(fallan).toEqual([]);
    }, 7_200_000);
});
