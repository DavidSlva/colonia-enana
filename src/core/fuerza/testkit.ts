/**
 * Fase 10, tramo 10d: partidas armadas para las pruebas de la fuerza (y la demo). Mientras las eras de la fuerza no estén
 * en ERAS (el paso de era es de 10g), la colonia no puede descubrir sus saberes: `darFuerza` se los da y queda guardado
 * en el bloque "fuerza", así que guardar y seguir es igual a no guardar.
 */
import type { Sim } from "../sim";
import { systemsState } from "../systems";
import { SABERES_FUERZA } from "../../content/fuerza";
import { fuerzaOf, type Fuerza } from "./index";

/** La colonia sabe estos saberes del tramo (todos si no se dicen). Abre el módulo. */
export function darFuerza(sim: Sim, ids: readonly string[] = SABERES_FUERZA): Fuerza {
  const f = fuerzaOf(sim);
  if (!f) throw new Error("La fuerza no está instalada (registerSystems con fuerza: false).");
  f.dar(ids);
  return f;
}

/** Termina el trabajo de la casilla t como si lo hiciera el colono `a` (sin caminar). Devuelve si había uno. */
export function terminarTrabajo(sim: Sim, t: number, a = 0): boolean {
  const st = systemsState(sim)!;
  const id = st.jobs.jobAt[t];
  if (id < 0) return false;
  const kind = st.jobs.kind[id];
  st.jobs.remove(id);
  st.jobs.custom[kind]!.complete(id, t, a);
  return true;
}

/** Levanta todo lo pendiente de la fuerza (obras y trazos) sin caminar. */
export function levantarTodo(sim: Sim, a = 0): void {
  const f = fuerzaOf(sim)!;
  for (let vuelta = 0; vuelta < 100; vuelta++) {
    let algo = false;
    for (const o of f.obras) if (terminarTrabajo(sim, o.pos, a)) algo = true;
    for (const tr of f.trazos) for (const t of tr.tiles) if (terminarTrabajo(sim, t, a)) algo = true;
    if (!algo) return;
  }
}
