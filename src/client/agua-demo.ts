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
import { CRECIDA_AVISO, CISTERNA_CAP } from "../core/systems/agua-obras";
import { aireOf } from "../core/systems/aire";
import { stoneAgeOf } from "../core/systems/stoneage";
import { pescaSolaOf } from "../core/systems/pesca-sola";
import { partidaNueva } from "../core/systems/autonomia";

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
  // La pesca por su cuenta: una charca de 6 × 5 junto al primer colono, "Hacen mucho" y sin comida: eligen la orilla
  // (un día de fantasma con su causa). Con "pesca2", un día después: ya es su puesto.
  if (caso === "pesca" || caso === "pesca2") {
    const ps = pescaSolaOf(sim);
    if (!ps) return null;
    for (let y = y0 + 3; y < y0 + 8; y++) for (let x = x0 - 3; x < x0 + 3; x++) if (m.inBounds(x, y, 0)) m.setTile(m.idx(x, y, 0), Tile.Water);
    partidaNueva(sim);
    if (sab) {
      const un = sab.unlocked.bind(sab);
      sab.unlocked = (k: string) => k === "caza" || un(k);
    }
    sim.stock.food = 0;
    for (let n = 0; n < 150; n++) sim.step();
    if (caso === "pesca2") for (let n = 0; n < TICKS_PER_DAY; n++) sim.step();
    const g = ps.fantasmas()[0] ?? [...ps.suyos.keys()][0];
    return g === undefined ? null : [m.xOf(g), m.yOf(g), 0];
  }
  if (caso === "dia") for (let n = 0; n < TICKS_PER_DAY; n++) sim.step();
  // Fase 6b-3: "aire" (cuarto con humo, chimenea en obra y otra tirando), "cisterna" (llena, a medias y vacía), "baja"
  // (acequia que baja de nivel por una grieta).
  if (caso === "aire" || caso === "cisterna" || caso === "baja") return demoAire(sim, caso, x0, y0);
  return null;
}

function demoAire(sim: Sim, caso: string, x0: number, y0: number): [number, number, number] | null {
  const m = sim.map;
  const ob = aguaOf(sim)!.obras;
  const sab = saberOf(sim);
  if (sab) {
    const has = sab.has.bind(sab);
    sab.has = (id: string) => id === "barro" || id === "acequia" || has(id);
  }
  const cava = (xa: number, ya: number, xb: number, yb: number, z: number) => {
    for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) if (m.inBounds(x, y, z)) m.setTile(m.idx(x, y, z), Tile.Open);
  };
  if (caso === "aire") {
    const ai = aireOf(sim);
    const sa = stoneAgeOf(sim);
    if (!ai || !sa) return null;
    cava(x0 - 6, y0 + 2, x0 - 1, y0 + 6, 1);
    cava(x0 + 2, y0 + 2, x0 + 6, y0 + 6, 1);
    for (const [x, y] of [[x0 - 4, y0 + 4], [x0 + 4, y0 + 4]]) {
      const i = m.idx(x, y, 1);
      m.setTile(i, Tile.Hearth);
      sa.hearthPos.push(i);
      sa.hearthFuel.push(TICKS_PER_DAY * 20);
    }
    const a = ai.bolsaDe(m.idx(x0 - 3, y0 + 3, 1));
    const b = ai.bolsaDe(m.idx(x0 + 3, y0 + 3, 1));
    if (a) ai.humo.set(a.key, 80);
    if (b) ai.humo.set(b.key, 25);
    ai.pedir(m.idx(x0 - 5, y0 + 3, 1));
    const c2 = m.idx(x0 + 5, y0 + 3, 1);
    ai.pedir(c2);
    const ch = ai.chim.find((c) => c.pos === c2);
    if (ch) ch.done = ch.depth;
    ai.version++;
    return [x0, y0 + 4, 1];
  }
  if (caso === "cisterna") {
    const agua = [CISTERNA_CAP, CISTERNA_CAP >> 1, 0];
    for (let k = 0; k < 3; k++) {
      const p = m.idx(x0 + 2 + 2 * k, y0 + 2, 0);
      if (m.tiles[p] !== Tile.Open) m.setTile(p, Tile.Open);
      m.marks[p] = Mark.None;
      ob.setCisterna(p, true);
      const c = ob.cisternas.find((q) => q.pos === p);
      if (c) {
        c.built = 1;
        c.agua = agua[k];
      }
    }
    ob.version++;
    return [x0 + 4, y0 + 2, 0];
  }
  // "baja": una acequia de la superficie cuyo final cae por una grieta a otra del nivel −1.
  const x = x0 + 3, y = y0 - 3;
  cava(x - 1, y - 1, x + 7, y + 1, 0);
  m.setTile(m.idx(x - 1, y, 0), Tile.Water);
  sim.apply({ type: "canal", x0: x, y0: y, x1: x + 5, y1: y, z: 0 });
  cava(x + 5, y, x + 10, y, 1);
  sim.apply({ type: "canal", x0: x + 5, y0: y, x1: x + 10, y1: y, z: 1 });
  for (const c of ob.acequias) c.built = c.built.map(() => 1);
  ob.version++;
  return [x + 7, y, 1];
}
