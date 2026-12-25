/**
 * Fase 6c-3, tajada 3 ("tomar tierra"; decisión "Fase 6c-3, tajada 3" en docs/decisiones.md, punto 4): la partida
 * renace en el mapa ancho. Es lo mismo que guardar y cargar (como `irA` de las ciudades), con una sola diferencia: todo
 * número de casilla pasa por `f(i)` (remapeo.ts) y el mapa se reacomoda al ancho nuevo con la tierra de afuera ya
 * medida. Sin efecto si la lista no sabe renumerar algo (lanza `NoSeMide` y la partida sigue como estaba).
 */
import type { Sim } from "../sim";
import type { PathFinder } from "../path";
import { colonosComoAlCargar, simComoAlCargar } from "../save";
import { Renumera, type Remapeo } from "./remapeo";
import { renumerarBloques } from "./remapeo-bloques";
import { naceDe, ponerNace } from "./afuera";

/** Lo de afuera ya medido: tipo y material de la casilla (x, y, z) del mapa ancho que cae fuera del de antes. */
export type Afuera = (x: number, y: number, z: number) => [number, number];

/** Prueba la lista sin renacer: lanza `NoSeMide` si algo no se sabe renumerar. */
export function probarRenumerar(sim: Sim, W: number, H: number): void {
  const m = sim.map;
  const r = new Renumera({ w: m.w, h: m.h, d: m.d, W, H });
  const blobs: Record<string, ArrayBuffer> = {};
  for (const [k, f] of sim.saveHooks) blobs[k] = f();
  renumerarBloques(r, blobs);
}

/**
 * Arma la partida del mapa de W × H (los niveles no cambian) y le instala los sistemas con `registrar`. La partida de
 * antes no se toca. Solo al alba (como `irA`).
 */
export function renacerAncho(sim: Sim, W: number, H: number, afuera: Afuera, registrar: (s: Sim) => PathFinder): { sim: Sim; pf: PathFinder } {
  const m = sim.map;
  const rm: Remapeo = { w: m.w, h: m.h, d: m.d, W, H };
  const r = new Renumera(rm);
  for (const f of sim.settleHooks) f();
  const blobs: Record<string, ArrayBuffer> = {};
  for (const [k, f] of sim.saveHooks) blobs[k] = f();
  const nuevos = renumerarBloques(r, blobs);
  // El mapa: lo de antes en su x, y, z; lo de afuera, de lo medido (sin marcas).
  const n = W * H * m.d;
  const tiles = new Uint8Array(n);
  const marks = new Uint8Array(n);
  const mats = new Uint8Array(n);
  for (let z = 0; z < m.d; z++)
    for (let y = 0; y < H; y++) {
      const t = (z * H + y) * W;
      let x0 = 0;
      if (y < m.h) {
        const s = (z * m.h + y) * m.w;
        tiles.set(m.tiles.subarray(s, s + m.w), t);
        marks.set(m.marks.subarray(s, s + m.w), t);
        mats.set(m.mats.subarray(s, s + m.w), t);
        x0 = m.w;
      }
      for (let x = x0; x < W; x++) {
        const [ti, ma] = afuera(x, y, z);
        tiles[t + x] = ti;
        mats[t + x] = ma;
      }
    }
  const agents = colonosComoAlCargar(sim.agents);
  for (let a = 0; a < agents.count; a++) agents.pos[a] = r.i(agents.pos[a]) as number;
  // Lo de la Sim que va en la "meta" del guardado: cartas (su lugar) y órdenes (sus casillas).
  const meta = JSON.parse(JSON.stringify({ log: sim.log, commandLog: sim.commandLog, cards: sim.cards, nextCardId: sim.nextCardId })) as {
    log: string[];
    commandLog: Sim["commandLog"];
    cards: Sim["cards"];
    nextCardId: number;
  };
  for (const c of meta.cards) if (typeof c.lugar === "number") c.lugar = r.i(c.lugar) as number;
  for (const lc of meta.commandLog) {
    const c = lc.cmd as unknown as Record<string, unknown>;
    for (const k of ["pos", "to"]) if (k in c) c[k] = r.i(c[k]);
  }
  const nueva = simComoAlCargar(
    {
      w: W,
      h: H,
      d: m.d,
      seed: sim.seed,
      tick: sim.tick,
      mapVersion: m.version,
      tiles,
      marks,
      mats,
      agents,
      names: sim.names.slice(),
      log: meta.log,
      rngs: [...sim.rngs].map(([k, s]) => [k, s.getState()]),
      stock: JSON.parse(JSON.stringify(sim.stock)),
      site: sim.site,
      mined: sim.mined.slice(),
    },
    meta,
    nuevos,
  );
  const [w0, h0] = naceDe(sim);
  ponerNace(nueva, w0, h0);
  const pf = registrar(nueva);
  return { sim: nueva, pf };
}
