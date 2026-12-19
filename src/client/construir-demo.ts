/**
 * Menú 🔨, tramo 2: el caso de `?demo=construir` para revisar Suelo y Grabar sin jugar días (corre en el worker). No es
 * parte del juego. Un nivel abajo del primer colono, un cuarto de 7 × 5 en granito: la pared norte pulida con dos
 * grabados (uno con tema, otro de vetas), la mitad del suelo enlosado (granito y caliza), una marca de Suelo y una de
 * Grabar pendientes, y piedra de dos materiales en la reserva. Devuelve adónde mirar.
 */
import type { Sim } from "../core/sim";
import { Tile, Mark } from "../core/map";
import { Activity, Tier } from "../core/agents";
import { Mat } from "../core/materials";
import { construirOf, TemaDe } from "../core/systems/construir";

export function demoConstruir(sim: Sim): [number, number, number] | null {
  const c = construirOf(sim);
  if (!c) return null;
  const m = sim.map;
  const ag = sim.agents;
  let a0 = -1;
  for (let a = 0; a < ag.count; a++) if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead) { a0 = a; break; }
  if (a0 < 0) return null;
  const z = Math.min(m.d - 1, m.zOf(ag.pos[a0]) + 1);
  const cx = Math.max(6, Math.min(m.w - 8, m.xOf(ag.pos[a0]))), cy = Math.max(5, Math.min(m.h - 7, m.yOf(ag.pos[a0])));
  const x0 = cx - 3, x1 = cx + 3, y0 = cy - 2, y1 = cy + 2;
  for (let y = y0 - 1; y <= y1 + 1; y++)
    for (let x = x0 - 1; x <= x1 + 1; x++) {
      const i = m.idx(x, y, z);
      const sala = x >= x0 && x <= x1 && y >= y0 && y <= y1;
      m.setTile(i, sala ? Tile.Open : Tile.Rock);
      m.mats[i] = Mat.Granito;
      m.marks[i] = Mark.None;
    }
  // Una escalera para que lleguen (desde la casilla del primer colono).
  const up = m.idx(cx, y1 + 1, z - 1 >= 0 ? z - 1 : z);
  if (z > 0) {
    m.setTile(up, Tile.Stair);
    m.setTile(m.idx(cx, y1 + 1, z), Tile.Stair);
  }
  // Pared norte pulida, con dos grabados.
  for (let x = x0; x <= x1; x++) c.pulidas.set(m.idx(x, y0 - 1, z), Tile.Rock);
  const nombre = ag.nameId[a0];
  c.grabados.set(m.idx(x0 + 1, y0 - 1, z), { t: Tile.Rock, tema: "La noche en que el río subió hasta las camas", de: TemaDe.Relato, autor: nombre, tick: sim.tick });
  c.grabados.set(m.idx(x1 - 1, y0 - 1, z), { t: Tile.Rock, tema: "", de: TemaDe.Vetas, autor: nombre, tick: sim.tick });
  // La mitad del suelo, enlosada: dos filas de granito y una de caliza; una losa pulida.
  for (let x = x0; x <= x1; x++) {
    c.losas.set(m.idx(x, y0, z), [Mat.Granito, Mat.Granito]);
    c.losas.set(m.idx(x, y0 + 1, z), [Mat.Granito, Mat.Granito]);
    c.losas.set(m.idx(x, y0 + 2, z), [Mat.Granito, Mat.Caliza]);
    m.mats[m.idx(x, y0 + 2, z)] = Mat.Caliza;
  }
  c.pulidas.set(m.idx(cx, y0, z), Tile.Open);
  // Piedra de dos materiales en la reserva y dos órdenes pendientes.
  sim.stock.stone += 14;
  c.cuadrar();
  c.piedras[0] -= 14;
  c.piedras[Mat.Granito] += 9;
  c.piedras[Mat.Caliza] += 5;
  sim.apply({ type: "construir", act: "suelo", x0: x0, y0: y1, x1: x0 + 1, y1: y1, z, mat: Mat.Caliza });
  sim.apply({ type: "construir", act: "grabar", x0: x0 + 3, y0: y0 - 1, x1: x0 + 3, y1: y0 - 1, z });
  c.version++;
  return [cx, cy, z];
}
