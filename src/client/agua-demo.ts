/**
 * Fase 6b (parte 2), solo con `?demo=agua`: arma en la partida en curso lo que hace falta para revisar la pantalla del
 * agua sin jugar días (nasa, pozo, acequia, aviso de filtración, crecida). No es parte del juego: lo concedido del
 * saber no se guarda; las obras sí (son órdenes normales).
 */
import type { Sim } from "../core/sim";
import { Tile, Mark } from "../core/map";
import { aguaOf } from "../core/systems/agua";
import { saberOf } from "../core/saber";
import { TICKS_PER_DAY, DAYS_PER_SEASON } from "../core/calendar";
import { CRECIDA_AVISO } from "../core/systems/agua-obras";

/** Devuelve [x, y, z] donde mirar (o null). */
export function demoAgua(sim: Sim, caso: string): [number, number, number] | null {
  const aq = aguaOf(sim);
  if (!aq) return null;
  const ob = aq.obras;
  const m = sim.map;
  const sab = saberOf(sim);
  if (sab) {
    const has = sab.has.bind(sab);
    const ids = ["trenzado", "galeria", "acequia"];
    sab.has = (id: string) => ids.includes(id) || has(id);
  }
  const p0 = sim.agents.count ? sim.agents.pos[0] : m.idx(m.w >> 1, m.h >> 1, 0);
  const x0 = m.xOf(p0), y0 = m.yOf(p0);
  // Casillas de la superficie de la más cercana a la más lejana del primer colono (hasta 64).
  const near: number[] = [];
  for (let r = 0; r <= 64; r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || !m.inBounds(x0 + dx, y0 + dy, 0)) continue;
        near.push(m.idx(x0 + dx, y0 + dy, 0));
      }
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  if (caso === "obras") {
    let look: [number, number, number] | null = null;
    // Nasa y acequia en la primera orilla con suelo libre detrás.
    for (const i of near) {
      if (m.tiles[i] !== Tile.Water) continue;
      const x = m.xOf(i), y = m.yOf(i);
      for (const [dx, dy] of dirs) {
        let ok = true;
        for (let k = 1; k <= 6 && ok; k++) {
          const xx = x + dx * k, yy = y + dy * k;
          ok = m.inBounds(xx, yy, 0) && m.tiles[m.idx(xx, yy, 0)] === Tile.Open && m.marks[m.idx(xx, yy, 0)] === Mark.None;
        }
        if (!ok) continue;
        sim.apply({ type: "agua", act: "nasa", x, y, z: 0, on: true });
        sim.apply({ type: "canal", x0: x + dx, y0: y + dy, x1: x + dx * 6, y1: y + dy * 6, z: 0 });
        look = [x, y, 0];
        break;
      }
      if (look) break;
    }
    // Pozo en el primer suelo libre con agua debajo.
    for (const i of near)
      if (ob.pozoAt(i).can) {
        sim.apply({ type: "agua", act: "pozo", x: m.xOf(i), y: m.yOf(i), z: 0, on: true });
        look ??= [m.xOf(i), m.yOf(i), 0];
        break;
      }
    return look;
  }
  if (caso === "aviso") {
    // Una roca bajo el agua de la superficie: marcarla para picar levanta el aviso.
    for (const i of near) {
      const j = i + m.w * m.h;
      if (m.tiles[i] !== Tile.Water || j >= m.size || m.tiles[j] !== Tile.Rock || ob.riesgo(j) === 0) continue;
      const x = m.xOf(i), y = m.yOf(i);
      sim.apply({ type: "designate", x0: x - 1, y0: y, x1: x + 1, y1: y, z: 1, mark: Mark.Dig });
      return [x, y, 1];
    }
    return null;
  }
  if (caso === "crecida") {
    const today = Math.floor(sim.tick / TICKS_PER_DAY);
    const cr = ob.crecida;
    if (cr.state !== 0) return null;
    const year = Math.floor(today / (DAYS_PER_SEASON * 4));
    cr.year = year;
    cr.day = today + CRECIDA_AVISO;
    (ob as unknown as { crecidaDay(today: number, year: number): void }).crecidaDay(today, year);
    const v = cr.tiles[0];
    return v === undefined ? null : [m.xOf(v), m.yOf(v), 0];
  }
  if (caso === "dia") for (let n = 0; n < TICKS_PER_DAY; n++) sim.step();
  return null;
}
