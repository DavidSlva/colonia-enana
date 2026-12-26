/**
 * La guerra, parte 1 (medición, no prueba): choques forzados en el valle de las pruebas de la defensa (40 × 40, una
 * boca con su sala), por semilla, modo y postura ("salir" o "cerrar"), con 16 colonos armados contra una hueste de `n`.
 * Corre igual antes (lances) y después (la batalla de verdad): solo usa la API pública de la defensa (`llega`, la carta
 * de la postura, `alChoque`). Escribe una línea JSON por choque y un resumen al final.
 * Uso: npx vite-node scripts/medir-batalla.ts -- [semillas=12] [n=14] [dias=6]
 */
import { Sim } from "../src/core/sim";
import { Tile } from "../src/core/map";
import { Activity } from "../src/core/agents";
import { registerSystems } from "../src/core/systems";
import { TICKS_PER_DAY } from "../src/core/calendar";
import { defensaOf, FaseHostil } from "../src/core/defensa";
import type { DificultadId } from "../src/content/dificultad";

const args = process.argv.slice(2).filter((a) => a !== "--");
const semillas = Number(args[0] ?? 12), n = Number(args[1] ?? 14), dias = Number(args[2] ?? 6);
const DAY = TICKS_PER_DAY;

function valle(seed: number, dif: DificultadId): Sim {
  const w = 40;
  const sim = new Sim({ w, h: w, d: 3, seed, colonists: 16 });
  const m = sim.map;
  for (let z = 0; z < m.d; z++) for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) m.tiles[m.idx(x, y, z)] = z === 0 ? Tile.Open : Tile.Rock;
  const c = w >> 1;
  for (let y = c - 3; y <= c + 3; y++) for (let x = c - 4; x <= c + 4; x++) m.tiles[m.idx(x, y, 1)] = Tile.Open;
  m.tiles[m.idx(c, c, 0)] = Tile.Stair;
  m.tiles[m.idx(c, c, 1)] = Tile.Stair;
  m.version++;
  registerSystems(sim, { events: { director: false, goals: false }, eras: false, dificultad: dif } as Parameters<typeof registerSystems>[1]);
  defensaOf(sim)!.dif = dif;
  sim.stock.food = 2000;
  sim.stock.stone = 200;
  return sim;
}

type Fila = { modo: DificultadId; seed: number; postura: string; choques: number; ganamos: number; perdimos: number; parejos: number; leves: number; graves: number; muerte: number; enElActo: number; bajasEllos: number; muertos: number; lances: number; ms: number };
const filas: Fila[] = [];
for (const modo of ["calmo", "clasico", "caotico"] as const)
  for (const postura of ["salir", "cerrar"] as const)
    for (let s = 0; s < semillas; s++) {
      const seed = 300 + s;
      const sim = valle(seed, modo);
      const d = defensaOf(sim)!;
      sim.apply({ type: "defensa", act: "armar", on: true });
      const f: Fila = { modo, seed, postura, choques: 0, ganamos: 0, perdimos: 0, parejos: 0, leves: 0, graves: 0, muerte: 0, enElActo: 0, bajasEllos: 0, muertos: 0, lances: 0, ms: 0 };
      d.alChoque.push((res) => {
        f.choques++;
        if (res.cede === "ellos") f.ganamos++;
        else if (res.cede === "nosotros") f.perdimos++;
        else f.parejos++;
        f.lances += res.lances;
        for (const g of res.golpes) {
          if (g.bando === 1) {
            if (g.grado !== "leve") f.bajasEllos++;
            continue;
          }
          if (g.grado === "leve") f.leves++;
          else if (g.grado === "grave") f.graves++;
          else f.muerte++;
          if (g.enElActo) f.enElActo++;
        }
      });
      const id = d.llega({ k: "clan", clan: 2 }, 1, n, { nombre: "los Rok", razon: "Por el grano", piedra: 20, mineral: 0, borde: 0 });
      const h = d.hostiles.find((x) => x.id === id)!;
      for (let k = 0; k < 2 * DAY && h.card < 0; k++) sim.step();
      sim.apply({ type: "choose", card: h.card, option: d.opciones(h).indexOf(postura) });
      const t0 = performance.now();
      for (let k = 0; k < dias * DAY && h.fase !== FaseHostil.Fuera; k++) sim.step();
      f.ms = Math.round(performance.now() - t0);
      for (let a = 0; a < sim.agents.count; a++) if (sim.agents.activity[a] === Activity.Dead) f.muertos++;
      filas.push(f);
      console.log(JSON.stringify(f));
    }
const res: Record<string, Record<string, number>> = {};
for (const f of filas) {
  const k = `${f.modo}/${f.postura}`;
  const r = (res[k] ??= { partidas: 0, choques: 0, ganamos: 0, perdimos: 0, parejos: 0, leves: 0, graves: 0, muerte: 0, enElActo: 0, bajasEllos: 0, muertos: 0, lances: 0, ms: 0 });
  r.partidas++;
  for (const c of ["choques", "ganamos", "perdimos", "parejos", "leves", "graves", "muerte", "enElActo", "bajasEllos", "muertos", "lances", "ms"] as const) r[c] += f[c];
}
console.log("RESUMEN " + JSON.stringify(res));
