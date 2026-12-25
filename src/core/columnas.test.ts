/**
 * Columnas que sostienen (autonomía, tramo 2; decisión "Columnas que sostienen" de docs/decisiones.md): el vano sin
 * apoyo (systems/columnas.ts), la métrica `vano_mayor` (events/metrics.ts), la orden 🏛 Columna del menú 🔨
 * (systems/construir.ts) y las columnas que la cava pone sola (systems/cava.ts). Comprobación del diseño: una sala de
 * 100 casillas con columnas no se derrumba y una sin ellas sí puede caer.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "./sim";
import { Tile, Mark } from "./map";
import { registerSystems } from "./systems";
import { saveSim, loadSim } from "./save";
import { stateHash } from "./hash";
import { Mat } from "./materials";
import { TICKS_PER_DAY } from "./calendar";
import { HEARTH_COST, MURO_COST } from "./systems/tuning";
import { stoneAgeOf } from "./systems/stoneage";
import { cavaOf } from "./systems/cava";
import { construirOf } from "./systems/construir";
import { eventsOf } from "./events";
import { TEMPLATES } from "./events/director";
import { cumpleTodas } from "./events/conditions";
import { derrumbe } from "./events/mapfx";
import { Rng } from "./rng";
import { vanoDe, columnasPara, sinApoyo, type Rejilla } from "./systems/columnas";
import { SalaTipo } from "../content/cava";

const run = (sim: Sim, n: number) => {
  for (let i = 0; i < n; i++) sim.step();
};

/** Una rejilla de prueba: `abierto` es el suelo (todo lo demás, roca). */
function rejilla(w: number, h: number, abierto: (x: number, y: number) => boolean): { g: Rejilla; suelo: number[] } {
  const suelo: number[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (abierto(x, y)) suelo.push(y * w + x);
  const set = new Set(suelo);
  return { g: { w, h, apoyo: (li) => !set.has(li) }, suelo };
}

describe("el vano sin apoyo (columnas.ts, puro)", () => {
  it("una sala de 10 × 10 deja 36 casillas sin apoyo; 4 columnas en rejilla la dejan en 0", () => {
    const { g, suelo } = rejilla(20, 20, (x, y) => x >= 5 && x < 15 && y >= 5 && y < 15);
    const v = vanoDe(g, suelo);
    expect(v.total).toBe(36);
    expect(v.mayor).toBe(36);
    const cols = columnasPara(g, suelo);
    expect(cols.length).toBe(4);
    const set = new Set(cols);
    const g2: Rejilla = { w: g.w, h: g.h, apoyo: (li) => set.has(li) || g.apoyo(li) };
    expect(vanoDe(g2, suelo.filter((c) => !set.has(c))).mayor).toBe(0);
    // Sueltas: ninguna pegada a la pared ni a otra.
    for (const c of cols) for (const d of cols) if (c !== d) expect(Math.max(Math.abs((c % 20) - (d % 20)), Math.abs(Math.floor(c / 20) - Math.floor(d / 20)))).toBeGreaterThan(1);
  });

  it("con 24 casillas o menos no hay vano (el tope de la cava); una galería de 4 de ancho tampoco", () => {
    for (const [ancho, largo] of [[4, 6], [3, 8], [2, 12], [4, 40]] as const) {
      const { g, suelo } = rejilla(50, 50, (x, y) => x >= 2 && x < 2 + largo && y >= 2 && y < 2 + ancho);
      expect(vanoDe(g, suelo).total, `${ancho} × ${largo}`).toBe(0);
    }
    // La casilla sin apoyo más chica pide 5 × 5 de suelo.
    const { g, suelo } = rejilla(9, 9, (x, y) => x >= 2 && x < 7 && y >= 2 && y < 7);
    expect(vanoDe(g, suelo).total).toBe(1);
    expect(sinApoyo(g, 4 * 9 + 4)).toBe(true);
  });

  it("el borde del mapa sostiene y el resultado no depende del orden de entrada", () => {
    const { g, suelo } = rejilla(12, 12, () => true);
    const a = vanoDe(g, suelo);
    const b = vanoDe(g, suelo.slice().reverse());
    expect(a).toEqual(b);
    expect(a.total).toBe(64); // fuera del mapa es roca: de 12 × 12 quedan sin apoyo las 8 × 8 del medio
  });
});

/**
 * Superficie abierta, dos niveles de granito; colonos arriba con su hoguera (sin director: nada sale sorteado). En el
 * nivel 1, una sala de 10 × 10 con una escalera desde arriba.
 */
function salaGrande(seed = 1, conSala = true) {
  const w = 40;
  const sim0 = new Sim({ w, h: w, d: 3, seed, colonists: 4 });
  const m0 = sim0.map;
  const c = w >> 1;
  for (let z = 0; z < m0.d; z++)
    for (let y = 0; y < m0.h; y++)
      for (let x = 0; x < m0.w; x++) {
        const i = m0.idx(x, y, z);
        const sala = conSala && z === 1 && x >= c - 5 && x < c + 5 && y >= c - 5 && y < c + 5;
        m0.tiles[i] = z === 0 || sala ? Tile.Open : Tile.Rock;
        if (z > 0) m0.mats[i] = Mat.Granito;
      }
  if (conSala) {
    m0.tiles[m0.idx(c - 5, c - 5, 0)] = Tile.Stair;
    m0.tiles[m0.idx(c - 5, c - 5, 1)] = Tile.Stair;
  }
  for (let a = 0; a < sim0.agents.count; a++) sim0.agents.pos[a] = m0.idx(c - 2 + a, c + 8, 0);
  const sim = loadSim(saveSim(sim0));
  registerSystems(sim, { events: { director: false, goals: false }, cava: false });
  const s = stoneAgeOf(sim)!;
  for (let k = 0; k < s.fauna.cap; k++) s.fauna.remove(k);
  sim.stock.stone = HEARTH_COST + 40;
  sim.stock.food = 300;
  s.fuel = 300;
  sim.apply({ type: "hearth", x: c, y: c + 10, z: 0 });
  return { sim, m: sim.map, c };
}

const metricas = (sim: Sim) => {
  const mt = eventsOf(sim)!.ctx.metrics;
  mt.markDirty();
  mt.refresh(true);
  return mt;
};

describe("la métrica vano_mayor y el derrumbe", () => {
  it("la sala de 100 casillas: sala_mayor 100 y vano_mayor 36; con columnas, vano 0 y la sala sigue de 96", () => {
    const { sim, m, c } = salaGrande();
    let mt = metricas(sim);
    expect(mt.get("sala_mayor")).toBe(100 - 1); // la escalera parte
    expect(mt.get("vano_mayor")).toBe(36);
    // La orden 🏛 Columna sobre la sala: una rejilla cada 5 (cuatro columnas).
    const co = construirOf(sim)!;
    const p = co.orden("columna", c - 5, c - 5, c + 4, c + 4, 1, undefined, false);
    expect(p.n).toBe(4);
    sim.apply({ type: "construir", act: "columna", x0: c - 5, y0: c - 5, x1: c + 4, y1: c + 4, z: 1 });
    const marcas: number[] = [];
    for (let i = 0; i < m.size; i++) if (m.marks[i] === Mark.Muro) marcas.push(i);
    expect(marcas.length).toBe(4);
    for (const i of marcas) expect(co.tile(i).marca).toBe("columna");
    // Las levantan los colonos (la marca de muro de siempre).
    for (let d = 0; d < 6 && marcas.some((i) => !co.esColumna(i)); d++) run(sim, TICKS_PER_DAY);
    for (const i of marcas) expect(co.esColumna(i), `columna ${i}`).toBe(true);
    mt = metricas(sim);
    expect(mt.get("vano_mayor")).toBe(0);
    expect(mt.get("sala_mayor")).toBe(100 - 1 - 4); // las columnas no parten la sala: se camina alrededor
    // La tarjeta: la columna y su aviso al demolerla.
    const t = co.tile(marcas[0]);
    expect(t.columna).toBeTruthy();
    expect(t.muro).toBeUndefined();
    expect(t.demolerAviso).toMatch(/sin apoyo/);
  });

  it("sin columnas el derrumbe puede caer; con columnas no (condición del suceso y el efecto en el mapa)", () => {
    const sin = salaGrande(2);
    run(sin.sim, 9 * TICKS_PER_DAY); // el suceso pide el día 8
    const t = TEMPLATES.get("subsuelo_derrumbe")!;
    const ctx = eventsOf(sin.sim)!.ctx;
    metricas(sin.sim);
    expect(cumpleTodas(t.condiciones, ctx)).toBe(true);
    // El efecto: cae roca dentro del vano.
    const r = derrumbe(ctx, -1, 3, new Rng(7));
    expect(r.tiles).toBeGreaterThan(0);

    const con = salaGrande(2);
    const co = construirOf(con.sim)!;
    con.sim.apply({ type: "construir", act: "columna", x0: con.c - 5, y0: con.c - 5, x1: con.c + 4, y1: con.c + 4, z: 1 });
    run(con.sim, 9 * TICKS_PER_DAY);
    expect(co.columnas.size).toBe(4);
    metricas(con.sim);
    expect(cumpleTodas(t.condiciones, eventsOf(con.sim)!.ctx)).toBe(false);
    // El temblor encadena el derrumbe, pero la cadena también mira las condiciones (director.fireChains).
    expect(t.condiciones.some((k) => "m" in k && k.m === "vano_mayor")).toBe(true);
  });

  it("la métrica en línea da lo mismo que la función pura (salas, pilares y cuevas al azar)", () => {
    const { sim, m } = salaGrande(3, false);
    const rng = new Rng(11);
    for (let k = 0; k < 30; k++) {
      const x0 = 1 + rng.int(30), y0 = 1 + rng.int(30), w = 1 + rng.int(9), h = 1 + rng.int(9);
      for (let y = y0; y < Math.min(m.h - 1, y0 + h); y++) for (let x = x0; x < Math.min(m.w - 1, x0 + w); x++) m.setTile(m.idx(x, y, 1), rng.int(10) === 0 ? Tile.Rock : Tile.Open);
    }
    const mt = metricas(sim);
    const plane = m.w * m.h;
    const suelo: number[] = [];
    for (let li = 0; li < plane; li++) if (m.tiles[plane + li] === Tile.Open) suelo.push(li);
    const v = vanoDe({ w: m.w, h: m.h, apoyo: (li) => m.tiles[plane + li] === Tile.Rock }, suelo);
    expect(mt.get("vano_mayor")).toBe(v.mayor);
    if (v.mayor > 0) expect(mt.vanoTiles().length).toBe(v.mayor);
  });
});

describe("la cava pone columnas solas", () => {
  it("un vano cerca de su bajada: fantasma con su causa, se levantan y el techo queda sostenido; Quitar las deshace", () => {
    // Una partida que arranca arriba: la cava baja sola; después se abre un salón de 10 × 10 junto al pie.
    const w = 48;
    const sim0 = new Sim({ w, h: w, d: 3, seed: 4, colonists: 6 });
    const m0 = sim0.map;
    const c = w >> 1;
    for (let z = 0; z < m0.d; z++)
      for (let y = 0; y < m0.h; y++)
        for (let x = 0; x < m0.w; x++) {
          const i = m0.idx(x, y, z);
          m0.tiles[i] = z === 0 ? Tile.Open : Tile.Rock;
          if (z > 0) m0.mats[i] = Mat.Granito;
        }
    for (let a = 0; a < sim0.agents.count; a++) sim0.agents.pos[a] = m0.idx(c - 3 + a, c + 2, 0);
    const sim = loadSim(saveSim(sim0));
    registerSystems(sim, { events: { director: false, goals: false } });
    const s = stoneAgeOf(sim)!;
    for (let k = 0; k < s.fauna.cap; k++) s.fauna.remove(k);
    sim.stock.stone = HEARTH_COST + 60;
    sim.stock.food = 300;
    s.fuel = 300;
    sim.apply({ type: "hearth", x: c, y: c, z: 0 });
    const cv = cavaOf(sim)!;
    const m = sim.map;
    const pie = () => cv.salas.find((x) => x.t === SalaTipo.Escalera && x.estado === 2)?.celdas[1] ?? -1;
    for (let d = 0; d < 8 && pie() < 0; d++) run(sim, TICKS_PER_DAY);
    const p = pie();
    expect(p).toBeGreaterThanOrEqual(0);
    // El salón: 10 × 10 junto al pie (lo "cavó el jugador" de golpe).
    const px = m.xOf(p), py = m.yOf(p), pz = m.zOf(p);
    const x0 = px + 1 + 10 < m.w - 1 ? px + 1 : px - 10, y0 = Math.max(1, Math.min(m.h - 11, py - 4));
    for (let y = y0; y < y0 + 10; y++) for (let x = x0; x < x0 + 10; x++) if (m.tiles[m.idx(x, y, pz)] !== Tile.Stair) m.setTile(m.idx(x, y, pz), Tile.Open);
    for (let x = Math.min(px, x0); x <= Math.max(px, x0 + 9); x++) if (m.tiles[m.idx(x, py, pz)] === Tile.Rock) m.setTile(m.idx(x, py, pz), Tile.Open);
    sim.stock.stone += 40;
    expect(metricas(sim).get("vano_mayor")).toBeGreaterThanOrEqual(20);
    // La pasada del día pide columnas (antes que otra sala), un día de fantasma con su causa.
    let col = cv.salas.find((x) => x.t === SalaTipo.Columnas);
    for (let d = 0; d < 4 && !col; d++) {
      run(sim, TICKS_PER_DAY);
      col = cv.salas.find((x) => x.t === SalaTipo.Columnas);
    }
    expect(col).toBeTruthy();
    expect(col!.causa).toMatch(/lejos de toda pared/);
    expect(col!.inicio - col!.dia).toBeGreaterThanOrEqual(TICKS_PER_DAY);
    const info = cv.info(col!.celdas[0])!;
    expect(info.nombre).toMatch(/Columnas/);
    expect(info.moverTxt).toBeUndefined();
    // ✕ Quitar (en una copia): se deshacen y esas casillas quedan vedadas un año (no las vuelven a pedir ahí).
    const q = loadSim(saveSim(sim));
    registerSystems(q, { events: { director: false, goals: false } });
    const cq = cavaOf(q)!;
    const antes = col!.celdas.slice();
    expect(cq.quitar(antes[0])).toBe(true);
    expect(cq.salas.some((x) => x.t === SalaTipo.Columnas)).toBe(false);
    for (const i of antes) expect(q.map.marks[i]).toBe(Mark.None);
    run(q, 2 * TICKS_PER_DAY);
    for (const x of cq.salas) if (x.t === SalaTipo.Columnas) for (const i of x.celdas) expect(antes).not.toContain(i);
    // Guardar a mitad y seguir = no guardar.
    const b = loadSim(saveSim(sim));
    registerSystems(b, { events: { director: false, goals: false } });
    run(sim, 2 * TICKS_PER_DAY);
    run(b, 2 * TICKS_PER_DAY);
    expect(stateHash(b)).toBe(stateHash(sim));
    // Se levantan solas y el vano baja.
    for (let d = 0; d < 8 && cv.salas.some((x) => x.t === SalaTipo.Columnas && x.estado !== 2); d++) run(sim, TICKS_PER_DAY);
    const co = construirOf(sim)!;
    expect(co.columnas.size).toBeGreaterThanOrEqual(1);
    expect(metricas(sim).get("vano_mayor")).toBeLessThan(20);
    for (const i of co.columnas) expect(m.tiles[i]).toBe(Tile.Rock);
    expect(MURO_COST).toBeGreaterThan(0);
  });

  it("un toque pone una columna; pegada a la pared no va (no queda suelta)", () => {
    const { sim, m, c } = salaGrande(5);
    const cv = cavaOf(sim);
    expect(cv).toBeUndefined(); // sin cava (salaGrande la apaga): la orden del jugador sigue igual
    const co = construirOf(sim)!;
    sim.apply({ type: "construir", act: "columna", x0: c, y0: c, x1: c, y1: c, z: 1 });
    expect(m.marks[m.idx(c, c, 1)]).toBe(Mark.Muro);
    // Una columna pegada a la pared no va (no queda suelta).
    const no = co.orden("columna", c - 5, c - 5, c - 5, c - 5, 1, undefined, false);
    expect(no.n).toBe(0);
    expect(no.no[0]).toMatch(/suelta|suelo libre/);
  });
});
