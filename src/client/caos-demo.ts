/**
 * Las cadenas (src/core/caos, Ficha 19): `?demo=caos` → `demoCaos(caso)` en la consola, para revisar la pantalla sin
 * jugar a mano. Corre la partida de verdad en el worker y devuelve dónde mirar. Casos: "fuego" (un huerto de 5 × 5 al
 * lado de la colonia prende y arde unas horas), "ceniza" (el mismo, hasta que se apaga), "apagar" (el mismo con una charca al lado:
 * los que tienen con qué van a apagarlo, Ficha 19b). No es parte del juego.
 */
import type { Sim } from "../core/sim";
import { Tile } from "../core/map";
import { TICKS_PER_DAY } from "../core/calendar";
import { caosOf } from "../core/caos";
import { CAOS_TEXTO } from "../content/caos";

export function demoCaos(sim: Sim, caso: string): [number, number, number] | null {
  const c = caosOf(sim);
  if (!c) return null;
  const m = sim.map;
  // Un claro abierto en la superficie, a unas casillas del primer colono.
  const a0 = sim.agents.pos[0] % (m.w * m.h);
  const x0 = Math.min(m.w - 8, Math.max(2, (a0 % m.w) + 4)), y0 = Math.min(m.h - 8, Math.max(2, Math.floor(a0 / m.w) - 2));
  const casillas: number[] = [];
  for (let y = y0; y < y0 + 5; y++)
    for (let x = x0; x < x0 + 5; x++) {
      const i = m.idx(x, y, 0);
      if (m.tiles[i] === Tile.Open || m.tiles[i] === Tile.Soil) {
        m.setTile(i, Tile.Farm);
        casillas.push(i);
      }
    }
  if (!casillas.length) return null;
  const apagar = caso === "apagar";
  if (apagar)
    for (let y = y0; y < y0 + 5; y++) {
      const i = m.idx(x0 + 6, y, 0);
      if (m.inBounds(x0 + 6, y, 0) && (m.tiles[i] === Tile.Open || m.tiles[i] === Tile.Soil)) m.setTile(i, Tile.Water);
    }
  c.difHook = (d) => ({ ...d, fuego: true, apagaPct: apagar ? d.apagaPct : 0, propagaPct: 70, ardeHoras: 5 });
  c.encender(casillas[casillas.length >> 1], "huerto", CAOS_TEXTO.fuego.hogueraCausa);
  const fin = sim.tick + (caso === "ceniza" ? 3 * TICKS_PER_DAY : apagar ? TICKS_PER_DAY / 12 : TICKS_PER_DAY / 8);
  while (sim.tick < fin && !(caso === "ceniza" && c.ar.length === 0)) sim.step();
  c.difHook = null;
  return [x0 + 2, y0 + 2, 0];
}
