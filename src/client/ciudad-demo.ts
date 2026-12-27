/**
 * Ciudades vecinas, partes 2 y 3, solo con `?demo=ciudad&era=0..3&estado=viva|crisis|ruina|rota&honda=1` (sin consola). Parte 3:
 * `rota` = una guerra de fuera acaba de pasar (muralla con brecha, la puerta rota, casas quemadas: lo mismo que
 * `Vecinos.romper`); `honda=1` entra mirando la sala honda (la barra de niveles sube y baja; desde el Hierro, `era=3`,
 * hay un nivel más). En una partida con
 * mundo (si no la hay, una de demo en un lugar del mapa, que no se autoguarda) la ficha del clan vivo más cercano pasa
 * a la era pedida y al estado pedido (viva: llena y con muralla desde el Bronce; crisis: una quiebra de este año con la
 * mitad de las casas vacías; ruina: cae), y el worker entra a mirarla sin caravana. Al recargar vuelve tu partida.
 */
import type { Sim } from "../core/sim";
import { TICKS_PER_YEAR } from "../core/calendar";
import { worldOf } from "../core/world";
import { vecinosOf } from "../core/vecinos";
import { gentePorCasa } from "../core/vecinos/levantar";
import { Hito } from "../content/vecinos";

export function demoCiudad(sim: Sim, era?: number, estado?: string, honda?: boolean): { texto: string; clan: number } {
  const v = vecinosOf(sim);
  const w = worldOf(sim);
  if (!v || !w) return { texto: "Sin mundo no hay ciudades vecinas: funda una colonia en un lugar del mapa.", clan: -1 };
  const vivos = w.world.clans.filter((c) => !w.gone[c.id]).sort((a, b) => w.distance(a) - w.distance(b) || a.id - b.id);
  const c = vivos[0];
  if (!c) return { texto: "No queda ningún clan vivo.", clan: -1 };
  v.verTodo = true;
  const f = v.fichas[c.id];
  const e = Math.max(0, Math.min(3, Number.isInteger(era) ? era! : 1));
  f.e = e;
  if (e > 0 && !f.h.some((x) => x[1] === Hito.SubeEra)) v.hito(c.id, Hito.SubeEra);
  const gente = w.total(c.id);
  const casas = Math.floor(gente / gentePorCasa(e));
  if ((e >= 2 || estado === "rota") && !f.m) {
    f.m = [Math.max(0, sim.tick - 3 * TICKS_PER_YEAR), Math.max(4, casas - 4)];
    v.hito(c.id, Hito.Muralla);
  }
  if (estado === "crisis") {
    f.q = sim.tick;
    f.p = Math.max(f.p, gente * 2);
    f.c = 55;
    v.hito(c.id, Hito.Quiebra);
  } else if (estado === "ruina") {
    f.p = Math.max(f.p, gente);
    v.caer(c.id);
  } else if (estado === "rota") {
    f.p = Math.max(f.p, gente);
    v.romper(c.id, 1, true);
  } else f.p = Math.max(f.p, gente);
  v.version++;
  const texto = honda
    ? `Demo: la sala honda de los ${c.name}. Sube y baja con la barra de niveles; «Volver» te lleva a casa.`
    : `Demo: la ciudad de los ${c.name}. Toca una casa o a alguien; «Volver» te lleva a casa.`;
  return { texto, clan: c.id };
}
