/**
 * Fase 6f: el caso de `?demo=huertos` para revisar los bancales sin jugar días (corre en el worker). No es parte del
 * juego: abre una galería en el nivel 1 (donde dice demoHuertosAt, que la pantalla usa para la cámara) y arma diez
 * bancales de 2×2 en estados distintos: las cinco etapas del bollo; maleza, mucha maleza, moho y mosquilla en señal,
 * y una cama gastada. Devuelve la casilla del primero.
 */
import type { Sim } from "../core/sim";
import { Tile } from "../core/map";
import { FARM_COST } from "../core/sim";
import { huertosOf, Etapa, Peste, PesteEtapa } from "../core/systems/huertos";
import { CULTIVOS } from "../content/huertos";
import { DESPENSA_LLENA_DIAS } from "../core/systems/tuning";

export function demoHuertos(sim: Sim): { x: number; y: number; z: number } | null {
  const h = huertosOf(sim);
  const m = sim.map;
  if (!h) return null;
  const { x: x0, y: y0, z } = demoHuertosAt(m.w, m.h);
  // La galería (16×7) con agua al oeste (los enanos no llegan: es para mirar).
  for (let y = y0; y < y0 + 7; y++) for (let x = x0; x < x0 + 16; x++) m.setTile(m.idx(x, y, z), Tile.Open);
  m.setTile(m.idx(x0 - 1, y0 + 3, z), Tile.Water);
  sim.stock.stone += 10 * 4 * FARM_COST;
  for (let k = 0; k < 10; k++) {
    const bx = x0 + 1 + (k % 5) * 3;
    const by = y0 + 1 + Math.floor(k / 5) * 3;
    sim.apply({ type: "farm", x0: bx, y0: by, x1: bx + 1, y1: by + 1, z });
  }
  // Las órdenes entran en el próximo tick.
  sim.step();
  h.ensure();
  const at = (k: number) => h.bancales[h.bancalAt(m.idx(x0 + 1 + (k % 5) * 3, y0 + 1 + Math.floor(k / 5) * 3, z))];
  const ciclo = CULTIVOS[0].ciclo * 100;
  const growth = [10, ciclo / 4 + 10, ciclo / 2 + 10, ciclo, ciclo];
  for (let k = 0; k < 10; k++) {
    const b = at(k);
    if (!b) continue;
    b.crop = 0;
    b.sown = b.tiles.length;
    b.stage = k < 5 ? ((k + 1) as Etapa) : Etapa.Crece;
    b.growth = k < 5 ? growth[k] : ciclo / 2 + 10;
    if (k === 4) b.ripe = 5;
    if (k === 5) b.weed = 8;
    if (k === 6) b.weed = 13;
    if (k === 7 || k === 8) {
      b.pest = k === 7 ? Peste.Moho : Peste.Mosquilla;
      b.pStage = PesteEtapa.Senal;
      b.pDays = 2;
    }
    if (k === 9) {
      b.bed = 8;
      b.stage = Etapa.Vacio;
      b.sown = 0;
      b.growth = 0;
    }
  }
  h.seeds[0] = Math.max(h.seeds[0], 20);
  // ECON-01 (la despensa llena): con comida de sobra, el bancal vacío (el 9) dice que espera en vez de sembrar.
  sim.stock.food = Math.max(sim.stock.food, (DESPENSA_LLENA_DIAS + 5) * sim.agents.alive);
  h.version++;
  return { x: x0 + 1, y: y0 + 1, z };
}

/** Esquina de la galería de la demo (x0, y0) y su nivel. */
export function demoHuertosAt(w: number, h: number): { x: number; y: number; z: number } {
  return { x: Math.floor(w / 2) - 8, y: Math.floor(h / 2) + 6, z: 1 };
}
