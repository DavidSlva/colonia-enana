/**
 * Fase 11, tramo 11a: partidas armadas para las pruebas del vapor (y la demo). Mientras la era 7 no esté en ERAS (eso
 * es de 11h), la colonia no puede descubrir sus saberes: `darVapor` se los da y queda guardado en el bloque "vapor",
 * así que guardar y seguir es igual a no guardar.
 */
import type { Sim } from "../sim";
import { systemsState } from "../systems";
import { SABERES_VAPOR } from "../../content/vapor";
import { vaporOf, APRENDE_H, type Vapor } from "./index";

/** La colonia sabe estos saberes del tramo (todos si no se dicen). Abre el módulo. */
export function darVapor(sim: Sim, ids: readonly string[] = SABERES_VAPOR): Vapor {
  const v = vaporOf(sim);
  if (!v) throw new Error("El vapor no está instalado (registerSystems con vapor: false).");
  v.dar(ids);
  return v;
}

/** Termina el trabajo de la casilla t como si lo hiciera el colono `a` (sin caminar). */
export function terminarTrabajo(sim: Sim, t: number, a = 0): boolean {
  const st = systemsState(sim)!;
  const id = st.jobs.jobAt[t];
  if (id < 0) return false;
  const kind = st.jobs.kind[id];
  st.jobs.remove(id);
  st.jobs.custom[kind]!.complete(id, t, a);
  return true;
}

/** Levanta todo lo pendiente del vapor (obras, arreglos y líneas) sin caminar. */
export function levantarTodo(sim: Sim, a = 0): void {
  const v = vaporOf(sim)!;
  for (let vuelta = 0; vuelta < 50; vuelta++) {
    let algo = false;
    for (const o of v.obras) if (terminarTrabajo(sim, o.pos, a)) algo = true;
    for (const l of v.lineas) for (const t of l.tiles) if (terminarTrabajo(sim, t, a)) algo = true;
    if (!algo) return;
  }
}

/** La persona ya sabe el oficio de fogonero (o lo olvida con `sabe = false`). */
export function ensenarFogonero(sim: Sim, persona: number, sabe = true): void {
  vaporOf(sim)!.horas.set(persona, sabe ? APRENDE_H : 0);
}

/** Una fumarola en la casilla i (lo hondo de 10f, en un mapa armado). */
export function ponerFumarola(sim: Sim, i: number): void {
  const v = vaporOf(sim)!;
  if (!v.fumarolas.includes(i)) v.fumarolas.push(i);
}
