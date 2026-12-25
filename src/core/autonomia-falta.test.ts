/**
 * Autonomía, tramo 4: la hoja "Lo que falta" (docs/diseno.md, "Enanos que trabajan solos (autonomía)"; decisión
 * "Autonomía, tramo 4" del 2026-12-25 en docs/decisiones.md). Lo que se comprueba:
 *  - mirar la hoja no cambia la partida, y cada causa que muestra es cierta (contada aparte, con la partida delante):
 *    la comida, la piedra, las camas, la sed y, si la causa viene de una sala, que esa sala está abierta y es de la fila;
 *    lo que hacen (lo cavado de la sala) y las manos también;
 *  - Parar detiene todo lo de la fila en menos de un segundo a velocidad normal (BASE_TPS ticks): nadie sigue con un
 *    trabajo de la fila, no quedan marcas de la colonia en sus salas, lo cavado queda y en dos días no avanza ni se abre
 *    nada de la fila; Soltar la deja seguir; lo mismo con los jergones de Dormir;
 *  - Primero sube la fila en la hoja y, sin hambre, la cantera va antes que el huerto;
 *  - guardar y seguir con una fila parada es igual a no guardar; el bloque FORMAT 1 carga.
 * Partidas cortas y deterministas (las del tramo 3, semillas 3 y 7, 12 días como mucho).
 */
import { describe, it, expect } from "vitest";
import { Sim } from "./sim";
import { Mark, TILE_INFO, Tile } from "./map";
import { Activity } from "./agents";
import { registerSystems } from "./systems";
import { cavaOf, filaDeSala, type FilaId } from "./systems/cava";
import { obrasOf, ObraEstado } from "./systems/obras";
import { obrasGrandesOf } from "./systems/obras-grandes";
import { aguaOf } from "./systems/agua";
import { huertosOf } from "./systems/huertos";
import { partidaNueva, autonomiaOf, AUTONOMIA_BLOB, COMIDA_DIAS, PIEDRA_RESERVA, PARABLES, type FaltaVista } from "./systems/autonomia";
import { JOB_FORAGE, JOB_HUNT, JOB_FISH, JOB_JERGON, JOB_NICHO } from "./systems/worktypes";
import { stateHash } from "./hash";
import { saveSim, loadSim } from "./save";
import { TICKS_PER_DAY } from "./calendar";
import { BASE_TPS } from "./protocol";
import { FARM_COST } from "./systems/tuning";
import { newWorldChoice, siteAt } from "./world";
import { historiaDe, conRuinas } from "./historia";
import { REAL_SITE } from "./testing/estrategia";
import { SalaTipo } from "../content/cava";

function partida(seed: number): Sim {
  const ch = newWorldChoice(seed);
  const sg = ch.suggestions[seed % ch.suggestions.length];
  const sim = new Sim({ ...REAL_SITE, seed, site: conRuinas(siteAt(ch.world, sg.x, sg.y), historiaDe(ch.world)) });
  registerSystems(sim, {});
  partidaNueva(sim);
  return sim;
}
const pasos = (sim: Sim, n: number) => {
  for (let i = 0; i < n; i++) sim.step();
};

/** Celdas cavadas de una sala, contadas sobre el mapa (no con la cava). */
function cavadas(sim: Sim, t: SalaTipo, celdas: number[]): number {
  let n = 0;
  for (const c of celdas) {
    const tt = sim.map.tiles[c];
    if (t === SalaTipo.Escalera ? tt === Tile.Stair : !TILE_INFO[tt].solid) n++;
  }
  return n;
}

/** Las casillas de la fila y quién tiene un trabajo tomado en ellas, contado aparte. */
function casillas(sim: Sim, f: FilaId): Set<number> {
  const out = new Set<number>();
  for (const s of cavaOf(sim)!.salas) if (s.estado !== 2 && filaDeSala(s.t, s.r1, s.r2) === f) for (const c of s.celdas) out.add(c);
  if (f === "dormir") for (const t of obrasOf(sim)!.camasEnObra()) out.add(t);
  // Autonomía, tramo 6: la fila de la obra larga cuenta también las marcas de sus obras (losas, pulido, grabado).
  if (f === "obra") for (const o of obrasGrandesOf(sim)?.obras ?? []) for (const c of o.marcadas) out.add(c);
  return out;
}
function trabajanEn(sim: Sim, tiles: Set<number>, kinds?: Set<number>): number {
  const ag = sim.agents;
  const jobs = autonomiaJobs(sim);
  let n = 0;
  for (let a = 0; a < ag.count; a++) {
    const id = ag.job[a];
    if (id < 0 || ag.activity[a] === Activity.Dead || jobs.claim[id] !== a) continue;
    if (tiles.has(jobs.target[id]) || (kinds && kinds.has(jobs.kind[id]))) n++;
  }
  return n;
}
/** El tablero de trabajos (el de la Sim; la autonomía lo lee igual). */
function autonomiaJobs(sim: Sim) {
  return (autonomiaOf(sim) as unknown as { st: { jobs: { claim: Int32Array; target: Int32Array; kind: Int32Array; high: number; jobAt: Int32Array } } }).st.jobs;
}

/** Comprueba cada fila de la hoja contra la partida. */
function comprobar(sim: Sim, v: FaltaVista): void {
  const au = autonomiaOf(sim)!;
  const cv = cavaOf(sim)!;
  const vivos = sim.agents.livingDetailed();
  const meta = COMIDA_DIAS.clasico;
  const dias = Math.floor(sim.stock.food / vivos);
  const rinde = huertosOf(sim)!.foodPerDay(3);
  const faltaComer = dias < meta || rinde < vivos;
  const mostradas = new Set(v.filas.map((f) => f.id));
  if (!mostradas.has("comer")) expect(faltaComer).toBe(false);
  for (const f of v.filas) {
    const abiertas = cv.salas.filter((s) => s.estado !== 2 && filaDeSala(s.t, s.r1, s.r2) === f.id);
    const deSala = abiertas.some((s) => s.causa === f.causa);
    if (f.id === "comer") {
      expect(f.falta).toBe(faltaComer);
      const esperada = !faltaComer ? `Hay para ${dias} ${dias === 1 ? "día" : "días"}` : dias < meta ? `Hay para ${dias} ${dias === 1 ? "día" : "días"} (quieren ${meta})` : `Los huertos dan ${rinde.toFixed(1).replace(".", ",")} al día en invierno y son ${vivos}`;
      expect(f.causa).toBe(esperada);
    } else if (f.id === "piedra") {
      const c = au.comer();
      const need = PIEDRA_RESERVA + (c.plantar ? FARM_COST * c.faltan : 0);
      expect(f.causa).toBe(`Piedra: ${Math.floor(sim.stock.stone)} de ${need}`);
      expect(f.falta).toBe(Math.floor(sim.stock.stone) < need);
    } else if (f.id === "dormir") {
      const ob = obrasOf(sim)!;
      let sin = 0;
      for (let a = 0; a < sim.agents.count; a++) if (sim.agents.tier[a] === 0 && sim.agents.activity[a] !== Activity.Dead && ob.camaDe(a) < 0) sin++;
      if (sin > 0) expect(f.causa).toBe(`${sin} ${sin === 1 ? "duerme" : "duermen"} sin cama`);
      else expect(f.causa === "" || deSala).toBe(true);
    } else if (f.id === "beber") {
      const aq = aguaOf(sim)!;
      let sed = 0,
        vv = 0;
      for (let a = 0; a < sim.agents.count; a++) {
        if (sim.agents.activity[a] === Activity.Dead) continue;
        vv++;
        if (aq.thirst[a] > 0) sed++;
      }
      expect(f.causa).toBe(`${sed} de ${vv} tienen sed`);
    } else if (f.id === "crecer" || f.id === "cuidar") {
      expect(deSala).toBe(true);
    }
    // Lo que hacen: lo cavado de la primera sala, contado sobre el mapa.
    const m = /\((\d+) de (\d+)\)/.exec(f.hacen);
    if (m && abiertas.length && abiertas[0].t !== SalaTipo.Columnas) {
      expect(Number(m[1])).toBe(cavadas(sim, abiertas[0].t, abiertas[0].celdas));
      expect(Number(m[2])).toBe(abiertas[0].celdas.length);
    }
    if (f.hacen && abiertas.length) expect(f.donde).not.toBeNull();
    // Las manos, contadas aparte.
    const juntar = f.id === "comer" ? new Set([JOB_FORAGE, JOB_HUNT, JOB_FISH]) : undefined;
    expect(f.manos).toBe(trabajanEn(sim, casillas(sim, f.id), juntar));
    expect(f.parable).toBe(PARABLES.has(f.id));
  }
}

describe("autonomía, tramo 4: la hoja «Lo que falta»", () => {
  it("mirar la hoja no cambia la partida y cada causa que muestra es cierta", () => {
    for (const seed of [3, 7]) {
      const sim = partida(seed);
      let filas = 0;
      for (let d = 0; d < 12; d++) {
        for (let k = 0; k < 4; k++) {
          pasos(sim, TICKS_PER_DAY / 4);
          const h = k === 0 ? stateHash(sim) : 0;
          const v = autonomiaOf(sim)!.vista();
          if (k === 0) expect(stateHash(sim)).toBe(h);
          comprobar(sim, v);
          filas += v.filas.length;
          expect(v.bien === "" || v.bien.endsWith(": bien")).toBe(true);
        }
      }
      expect(filas).toBeGreaterThan(0);
      // Nadie tocó la hoja: sin filas paradas ni subidas.
      expect(autonomiaOf(sim)!.paradas.size + autonomiaOf(sim)!.subidas.length).toBe(0);
    }
  }, 120_000);

  it("Parar detiene todo lo de la fila en menos de un segundo; lo cavado queda; Soltar la deja seguir", () => {
    const sim = partida(3);
    const au = autonomiaOf(sim)!;
    const cv = cavaOf(sim)!;
    // La primera fila con una sala en obra y alguien picando en ella.
    let fila: FilaId | null = null;
    for (let t = 0; t < 12 * TICKS_PER_DAY && !fila; t++) {
      sim.step();
      for (const f of ["comer", "piedra", "crecer", "cuidar", "dormir"] as FilaId[]) {
        const salas = cv.abiertasDe(f);
        if (!salas.length) continue;
        const tiles = new Set(salas.flatMap((s) => s.celdas));
        if (trabajanEn(sim, tiles) > 0) {
          fila = f;
          break;
        }
      }
    }
    expect(fila).not.toBeNull();
    const f = fila!;
    const salas = cv.abiertasDe(f);
    const ids = new Set(salas.map((s) => s.id));
    sim.apply({ type: "falta", act: "parar", fila: f });
    pasos(sim, BASE_TPS); // un segundo a velocidad normal
    const tiles = casillas(sim, f);
    expect(trabajanEn(sim, tiles)).toBe(0);
    const jobs = autonomiaJobs(sim);
    for (const c of tiles) {
      expect(cv.marcadas.has(c)).toBe(false);
      const mk = sim.map.marks[c];
      if (mk === Mark.Dig || mk === Mark.Stair) expect(sim.map.marcaDelJugador(c)).toBe(true);
      expect(jobs.jobAt[c] < 0 || sim.map.marcaDelJugador(c)).toBe(true);
    }
    const antes = salas.map((s) => cavadas(sim, s.t, s.celdas));
    expect(antes.some((n) => n > 0) || salas.length > 0).toBe(true);
    const v = au.vista();
    const fv = v.filas.find((k) => k.id === f)!;
    expect(fv.parada).toBe(true);
    expect(fv.hacen.startsWith("Quedó así")).toBe(true);
    expect(fv.manos).toBe(0);
    // Dos días: no avanza, no se abre nada de la fila, lo cavado queda.
    for (let t = 0; t < 2 * TICKS_PER_DAY; t++) {
      sim.step();
      expect(trabajanEn(sim, casillas(sim, f))).toBe(0);
    }
    salas.forEach((s, k) => expect(cavadas(sim, s.t, s.celdas)).toBe(antes[k]));
    for (const s of cv.abiertasDe(f)) expect(ids.has(s.id)).toBe(true);
    // Soltar: siguen donde quedó.
    sim.apply({ type: "falta", act: "soltar", fila: f });
    expect(au.paradas.has(f)).toBe(false);
    let siguio = false;
    for (let t = 0; t < 3 * TICKS_PER_DAY && !siguio; t++) {
      sim.step();
      siguio = salas.some((s, k) => !cv.salas.includes(s) || cavadas(sim, s.t, s.celdas) > antes[k]);
    }
    expect(siguio).toBe(true);
  }, 120_000);

  it("Parar Dormir: los jergones en obra se sueltan en el acto y no se tienden hasta soltarla", () => {
    const sim = partida(7);
    const ob = obrasOf(sim)!;
    const camas = new Set([JOB_JERGON, JOB_NICHO]);
    let t = 0;
    while (trabajanEn(sim, new Set(), camas) === 0 && t++ < TICKS_PER_DAY) sim.step();
    expect(trabajanEn(sim, new Set(), camas)).toBeGreaterThan(0);
    const hechas = () => ob.obras.filter((o) => o.estado === ObraEstado.Hecha).length;
    const h0 = hechas();
    sim.apply({ type: "falta", act: "parar", fila: "dormir" });
    pasos(sim, BASE_TPS);
    expect(trabajanEn(sim, new Set(), camas)).toBe(0);
    pasos(sim, TICKS_PER_DAY / 2);
    expect(trabajanEn(sim, new Set(), camas)).toBe(0);
    expect(hechas()).toBe(h0);
    sim.apply({ type: "falta", act: "soltar", fila: "dormir" });
    pasos(sim, TICKS_PER_DAY / 2);
    expect(hechas()).toBeGreaterThan(h0);
  }, 60_000);

  it("Primero sube la fila en la hoja y, sin hambre, la cantera va antes que el huerto", () => {
    const sim = partida(7);
    const au = autonomiaOf(sim)!;
    let ok = false;
    for (let t = 0; t < 12 * TICKS_PER_DAY && !ok; t++) {
      sim.step();
      const c = au.comer();
      const p = au.pedir();
      ok = p?.t === SalaTipo.Huerto && c.dias * 2 >= au.metaDias() && Math.floor(sim.stock.stone) < au.piedraFalta(c);
    }
    expect(ok).toBe(true);
    const h = stateHash(sim);
    sim.apply({ type: "falta", act: "primero", fila: "piedra" });
    expect(au.subidas).toEqual(["piedra"]);
    expect(au.pedir()?.t).toBe(SalaTipo.Cantera);
    const v = au.vista();
    expect(v.filas[0].id).toBe("piedra");
    // Ahora se guarda (el bloque nace con la orden) y cambia la huella; con hambre, la comida vuelve a ir primero.
    expect(sim.saveHooks.has(AUTONOMIA_BLOB)).toBe(true);
    expect(stateHash(sim)).not.toBe(h);
    sim.stock.food = 0;
    expect(au.pedir()?.t).not.toBe(SalaTipo.Cantera);
  }, 60_000);

  it("guardar y seguir con una fila parada es igual a no guardar; el bloque FORMAT 1 carga", () => {
    const a = partida(3);
    pasos(a, 3 * TICKS_PER_DAY);
    a.apply({ type: "falta", act: "parar", fila: "comer" });
    a.apply({ type: "falta", act: "primero", fila: "dormir" });
    pasos(a, TICKS_PER_DAY + 333);
    const b = loadSim(saveSim(a));
    registerSystems(b, {});
    expect([...autonomiaOf(b)!.paradas]).toEqual(["comer"]);
    expect(autonomiaOf(b)!.subidas).toEqual(["dormir"]);
    expect(stateHash(b)).toBe(stateHash(a));
    pasos(a, 3 * TICKS_PER_DAY);
    pasos(b, 3 * TICKS_PER_DAY);
    expect(stateHash(b)).toBe(stateHash(a));
    // Con Comer parada no hay sala del huerto nueva ni siembra de la colonia.
    expect(cavaOf(a)!.salas.filter((s) => s.t === SalaTipo.Huerto && s.estado !== 2 && !cavaOf(a)!.paradaSala(s)).length).toBe(0);
    // Un bloque de antes (FORMAT 1, solo la cantera) carga sin filas paradas.
    const au = autonomiaOf(a)!;
    au.restore(new TextEncoder().encode(JSON.stringify({ v: 1, c: 13 })).buffer as ArrayBuffer);
    expect(au.cantera).toBe(13);
    expect(au.paradas.size + au.subidas.length).toBe(0);
  }, 90_000);
});
