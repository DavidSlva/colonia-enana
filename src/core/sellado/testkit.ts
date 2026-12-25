/**
 * Fase 11, tramo 11g: partidas armadas para las pruebas de las Estrellas Profundas. Mientras la era 9 no esté en ERAS
 * (eso es de 11h), la colonia no puede descubrir sus saberes: `darSellado` se los da y queda guardado en el bloque
 * "sellado", así que guardar y seguir es igual a no guardar.
 */
import type { Sim } from "../sim";
import { systemsState } from "../systems";
import { SABERES_SELLADO, type ObraSelladoK } from "../../content/sellado";
import { selladoOf, HORA_TICKS, type Sellado } from "./index";

/** La colonia sabe estos saberes del tramo (todos si no se dicen). Abre el módulo. */
export function darSellado(sim: Sim, ids: readonly string[] = SABERES_SELLADO): Sellado {
  const s = selladoOf(sim);
  if (!s) throw new Error("El sellado no está instalado (registerSystems con sellado: false).");
  s.dar(ids);
  return s;
}

/** Pone una obra del tramo con la orden del jugador. */
export function ponerSellado(sim: Sim, k: ObraSelladoK, pos: number): void {
  sim.apply({ type: "sellado", act: "poner", k, pos } as never);
}

/** Termina todos los trabajos pendientes del tramo como si los hiciera el colono `a` (sin caminar). */
export function levantarSellado(sim: Sim, a = 0): void {
  const s = selladoOf(sim)!;
  const st = systemsState(sim)!;
  for (const o of s.obras) {
    const id = st.jobs.jobAt[o.pos];
    if (id < 0) continue;
    const kind = st.jobs.kind[id];
    st.jobs.remove(id);
    st.jobs.custom[kind]!.complete(id, o.pos, a);
  }
}

/** La fiesta: `persona` deja abierta la puerta sellada de la casilla `pos` (la cierra sola a las horas de la fiesta). */
export function fiestaEnPuerta(sim: Sim, pos: number, persona: number): boolean {
  return selladoOf(sim)!.abrirPuerta(pos, persona, true);
}

/** Pasan `n` horas del tramo (y su día cada 24), sin mover a nadie. */
export function horasSellado(sim: Sim, n: number, cada?: (h: number) => boolean | void): number {
  const s = selladoOf(sim)!;
  for (let h = 0; h < n; h++) {
    sim.tick += HORA_TICKS;
    s.horaPasa();
    if (sim.tick % (HORA_TICKS * 24) === 0) s.diaPasa();
    if (cada?.(h)) return h;
  }
  return n;
}
