/**
 * Solo con `?demo=pueblo&caso=indep…` (worker "demo_pueblo"): la aldea de `armarPueblo("aldea")` forzada a la
 * ruptura con un gobernador que la empuja, corrida hasta que declara (fase 9, tramo 9e). `caso`: "indep" deja la
 * carta "declara su independencia"; "indep-que", la segunda carta (dejar ir o sofocar); "indep-negocia", la promesa
 * en curso (la fila del 🏘 Pueblo lo dice); "indep-ida", la hija ya ida (lista "Se fueron"). No es parte del juego.
 */
import type { Sim } from "../core/sim";
import { TICKS_PER_DAY } from "../core/calendar";
import { ciudadesOf } from "../core/ciudades";
import { armarPueblo } from "./pueblo-demo";

export function armarIndependencia(caso: string): Sim {
  const sim = armarPueblo("aldea");
  const h = ciudadesOf(sim)?.ciudades.find((c) => c.id !== 0);
  if (!h) return sim;
  h.apego = 0;
  h.ruptura = 20;
  h.dio = 3000;
  if (h.gob < 0 && h.nombrados.length) h.gob = 0;
  if (h.gob >= 0) h.nombrados[h.gob].amb = 90;
  sim.cards = [];
  let k = -1;
  for (let d = 0; d < 30 && k < 0; d++) {
    for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
    k = sim.cards.find((c) => c.source === "independencia:declara")?.id ?? -1;
  }
  if (k < 0 || caso === "indep") return sim;
  const op = (t: string) => sim.cards.find((c) => c.id === k)!.options.indexOf(t);
  if (caso === "indep-negocia") {
    sim.apply({ type: "choose", card: k, option: op("Negociar") });
    return sim;
  }
  sim.apply({ type: "choose", card: k, option: op("No ceder") });
  if (caso === "indep-ida") {
    const q = sim.cards.find((c) => c.source === "independencia:que");
    if (q) sim.apply({ type: "choose", card: q.id, option: 0 });
  }
  return sim;
}
