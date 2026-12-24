/**
 * Fase 10, tramo 10d: el worker de `?demo=fuerza` (lo crea `fuerza-demo.ts`). Arma una partida chica de verdad con el
 * núcleo (un río, la rueda, la muela, una línea de ejes, el martillo y el tornillo), corre el caso pedido y devuelve lo
 * que diría la tarjeta de una obra, la carta de la fuerza que haya y las barras de las redes. Corre aparte para que el
 * núcleo no entre en el bundle de la pantalla (scripts/revisar-bundle.mjs). No es parte del juego.
 */
import { Sim } from "../core/sim";
import { Tile } from "../core/map";
import { registerSystems } from "../core/systems";
import { aguaOf } from "../core/systems/agua";
import { TICKS_PER_DAY } from "../core/calendar";
import { CONTRAST_SITES } from "../core/testing/lugares";
import { fuerzaOf, HORA_TICKS } from "../core/fuerza/index";
import { darFuerza, levantarTodo } from "../core/fuerza/testkit";

export interface FuerzaDemoVista {
  tarjeta: { titulo: string; lineas: string[]; botones: { act: string; label: string }[] } | null;
  carta: { id: number; title: string; text: string; options: string[] } | null;
  redes: { texto: string; pct: number }[];
}

let sim: Sim | null = null;
let mira = 0;

function armar(): Sim {
  const s = new Sim({ w: 40, h: 40, d: 3, seed: 3, colonists: 4, site: CONTRAST_SITES.selva });
  const m = s.map;
  for (let z = 0; z < m.d; z++) for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) m.tiles[m.idx(x, y, z)] = z === 0 ? (y >= 10 && y <= 12 ? Tile.Water : Tile.Open) : Tile.Rock;
  registerSystems(s, { events: false });
  s.stock.stone = 200;
  s.stock.food = 200;
  aguaOf(s)!.ensure();
  darFuerza(s);
  const p = (k: string, x: number, y: number) => s.apply({ type: "fuerza", act: "poner", k: k as never, pos: m.idx(x, y, 0) });
  p("rueda", 10, 12);
  p("muela", 10, 14);
  s.apply({ type: "fuerza", act: "trazar", k: "ejes", x0: 11, y0: 13, x1: 21, y1: 13, z: 0 });
  p("martinete", 22, 14);
  p("tornillo", 23, 13);
  levantarTodo(s);
  return s;
}

const horas = (s: Sim, n: number) => {
  for (let h = 0; h < n; h++) {
    s.tick += HORA_TICKS;
    fuerzaOf(s)!.horaPasa();
  }
};

function vista(s: Sim): FuerzaDemoVista {
  const f = fuerzaOf(s)!;
  const c = s.cards.find((x) => x.source?.startsWith("edad:fuerza:"));
  return {
    tarjeta: f.tarjeta(mira),
    carta: c ? { id: c.id, title: c.title, text: c.text, options: c.options.slice() } : null,
    redes: f.redes().map((r) => ({ texto: `Fuerza ${r.da}/${r.pide}: ${r.causa}`, pct: r.pct })),
  };
}

self.onmessage = (e: MessageEvent) => {
  const d = e.data as { caso?: string; act?: string; carta?: number; opcion?: number };
  if (d.caso) {
    const s = (sim = armar());
    const m = s.map;
    const aq = aguaOf(s)!;
    const rueda = m.idx(10, 12, 0);
    mira = m.idx(10, 14, 0);
    horas(s, 3);
    if (d.caso === "sequia") {
      const b = aq.basinAt(rueda);
      aq.level[b] = Math.floor((aq.cap[b] * 60) / 100);
      horas(s, 1);
      mira = m.idx(22, 14, 0);
    } else if (d.caso === "crecida") {
      const hoy = Math.floor(s.tick / TICKS_PER_DAY);
      aq.obras.crecida = { year: 0, day: hoy + 3, state: 1, tiles: [], prev: [] };
      fuerzaOf(s)!.diaPasa();
      mira = rueda;
    } else if (d.caso === "mina") mira = m.idx(23, 13, 0);
  } else if (sim && d.act) {
    if (d.act === "velas") sim.apply({ type: "fuerza", act: "velas", pos: mira, on: true });
    else sim.apply({ type: "fuerza", act: d.act as "quitar", pos: mira });
    horas(sim, 1);
  } else if (sim && d.carta !== undefined) sim.apply({ type: "choose", card: d.carta, option: d.opcion ?? 0 });
  if (sim) (self as unknown as Worker).postMessage(vista(sim));
};
