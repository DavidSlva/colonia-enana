/**
 * Fase 6a, "Se acomodan solos" (systems/obras.ts; decisión "Construcción: lo hacen ellos, decides tú"): lugares para
 * dormir que la colonia hace sola, el reparto diario, el fantasma con Quitar / No aquí, el guardado y el costo.
 */
import { describe, it, expect } from "vitest";
import { elaboracionOf } from "./elaboracion";
import { Sim } from "./sim";
import { Tile, Mark } from "./map";
import { Activity, Tier } from "./agents";
import { registerSystems, systemsState } from "./systems";
import { obrasOf, ObraEstado, NOCHES_SUELO, NOCHES_CORRO, RADIO, OB_SLICES, OB_PERIOD, obSliceAt, VACIO_TICKS } from "./systems/obras";
import { ObraTipo } from "../content/obras";
import { TICKS_PER_DAY } from "./calendar";
import { checkSaveResume, strategyCase } from "./testing/guardado";
import { DETAIL_CAP } from "./people/life";
import { kill } from "./systems/needs";
import { RelKind } from "./people/data";
import { perfLimit } from "./testing/perf";
import { Autonomia, PROPUESTA_TALLADO } from "../content/obras";
import { PRIMERA_VEZ } from "../content/vista";
import { vistaOf } from "./systems/vista";
import { cronicaOf } from "./cronica";
import { saberOf } from "./saber";
import { stoneAgeOf, stoneAgeSystemOf } from "./systems/stoneage";
import { TALLADO_PIDE, HEARTH_RADIUS, HEARTH_COST } from "./systems/tuning";
import { stateHash } from "./hash";
import { saveSim, loadSim } from "./save";
import { JOB_CARVE } from "./systems/worktypes";

function days(sim: Sim, n: number): void {
  for (let k = 0; k < n * TICKS_PER_DAY; k++) sim.step();
}

describe("se acomodan solos: la condición de la fase", () => {
  it("desde el día 10, sin órdenes, al menos 9 de cada 10 duermen en su propio lugar (varias semillas)", () => {
    const pct: string[] = [];
    // Un juego desquiciado (2026-12-24): la condición de la fase (9 de cada 10) es la misma en clásico, donde llegan
    // rezagados y forasteros aunque falte comida (91,8 a 98 % en estas semillas), y en calmo, que va como vuelta aparte.
    for (const [dif, min] of [["calmo", 9], ["clasico", 9]] as const)
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const sim = new Sim({ w: 64, h: 64, d: 4, seed, colonists: 10 });
      registerSystems(sim, { dificultad: dif });
      const ob = obrasOf(sim)!;
      days(sim, 9);
      const p0 = ob.propias,
        f0 = ob.enSuelo;
      days(sim, 21);
      const own = ob.propias - p0,
        floor = ob.enSuelo - f0;
      pct.push(`${dif} semilla ${seed}: ${((100 * own) / Math.max(1, own + floor)).toFixed(1)} % (${own} de ${own + floor} noches)`);
      expect(own + floor).toBeGreaterThan(sim.agents.alive * 5); // durmieron de verdad
      expect(own * 10).toBeGreaterThanOrEqual((own + floor) * min);
      // Nada pisa lo del jugador ni queda fuera de lo permitido, en ninguna casilla de la obra (AUD6A-09).
      for (const o of ob.obras)
        for (const i of [o.pos, ...o.celdas, ...o.camas]) {
          expect(sim.map.marks[i]).toBe(Mark.None);
          expect(sim.map.tiles[i]).not.toBe(Tile.Farm);
          expect(ob.prohibidas.has(i)).toBe(false);
        }
    }
    console.log(`[6a] noches en lugar propio desde el día 10: ${pct.join("; ")}`);
  }, 120_000);
});

describe("REV6C-11: «Lugar para» cuenta lugares de dormir", () => {
  it("en una partida nueva son los jergones (también los del corro) y los nichos hechos, no las casillas abiertas", () => {
    const sim = new Sim({ w: 64, h: 64, d: 4, seed: 3, colonists: 10 });
    registerSystems(sim);
    const ob = obrasOf(sim)!;
    expect(ob.lugaresDormir()).toBe(0);
    days(sim, 12);
    const hechas = ob.obras.filter((o) => o.estado === ObraEstado.Hecha && (o.tipo === ObraTipo.Jergon || o.tipo === ObraTipo.Nicho)).length;
    expect(hechas).toBeGreaterThan(0);
    expect(ob.lugaresDormir()).toBe(hechas);
    expect(ob.lugaresDormir()).toBeLessThan(sim.agents.alive + 5); // del orden de las personas, no de las casillas
  }, 60_000);
});

describe("reparto y lugares", () => {
  it("el fantasma aparece un día antes con su causa y su por qué; luego se hace y se duerme ahí", () => {
    const sim = new Sim({ w: 48, h: 48, d: 3, seed: 9, colonists: 4 });
    registerSystems(sim, { events: false });
    const ob = obrasOf(sim)!;
    // Todos ya durmieron en la piedra lo suficiente.
    for (let a = 0; a < sim.agents.count; a++) {
      ob.ensure();
      (ob as unknown as { fresh(a: number): void }).fresh(a);
      ob.suelo[a] = NOCHES_SUELO;
    }
    ob.planificar();
    expect(ob.obras.length).toBeGreaterThan(0);
    const o = ob.obras[0];
    expect(o.estado).toBe(ObraEstado.Fantasma);
    const info = ob.info(o.pos)!;
    expect(info.estado).toBe("fantasma");
    expect(info.causa).toMatch(/durmió 2 noches en (la piedra|el suelo) pelad[oa]/);
    expect(info.porque.length).toBeGreaterThan(0);
    expect(info.para).toMatch(/^Para /);
    // Antes de un día no hay trabajo; después sí, y se termina.
    for (let k = 0; k < TICKS_PER_DAY - 60; k++) sim.step();
    expect(systemsState(sim)!.jobs.jobAt[o.pos]).toBe(-1);
    days(sim, 3);
    expect(ob.obras.every((x) => x.estado === ObraEstado.Hecha)).toBe(true);
    expect(ob.info(o.pos)!.cuando).toMatch(/^Lo hizo /);
    days(sim, 4);
    expect(ob.propias).toBeGreaterThan(0);
  });

  it("la pareja comparte un lugar y el niño duerme con quien lo cuida", () => {
    const sim = new Sim({ w: 64, h: 64, d: 4, seed: 3, colonists: 10 });
    registerSystems(sim);
    juntar(sim); // al menos una pareja, aunque la suerte no junte a nadie en 30 días
    days(sim, 30);
    const ob = obrasOf(sim)!;
    const people = sim.people as unknown as { livingPartner(p: number): number };
    const ag = sim.agents;
    let couples = 0;
    for (let a = 0; a < ag.count; a++) {
      if (ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead) continue;
      const q = people.livingPartner(ag.nameId[a]);
      if (q < 0) continue;
      const b = Array.from({ length: ag.count }, (_, i) => i).find((i) => ag.nameId[i] === q && ag.tier[i] === Tier.Detailed);
      if (b === undefined) continue;
      couples++;
      expect(ob.lugarAsignado(a)).toBe(ob.lugarAsignado(b));
      expect(ob.lugarDe(a)).toMatch(/con /);
    }
    expect(couples).toBeGreaterThan(0);
    // Cada dueño es un hogar distinto: no hay dos lugares para la misma pareja.
    const owners = ob.obras.filter((o) => o.dueno >= 0).map((o) => o.dueno);
    expect(new Set(owners).size).toBe(owners.length);
  }, 60_000);

  it("bajo tierra, junto a la hoguera, cavan rincones en la roca sin tocar el agua ni cortar el paso", () => {
    const sim = new Sim({ w: 40, h: 40, d: 3, seed: 4, colonists: 6 });
    const m = sim.map;
    // Una galería de 9×5 en el nivel 1, con roca alrededor, la hoguera al centro y los enanos adentro.
    for (let i = m.w * m.h; i < 2 * m.w * m.h; i++) m.tiles[i] = Tile.Rock;
    for (let y = 18; y <= 22; y++) for (let x = 16; x <= 24; x++) m.tiles[m.idx(x, y, 1)] = Tile.Open;
    m.tiles[m.idx(25, 20, 1)] = Tile.Water; // agua tras la pared del este
    registerSystems(sim, { events: false });
    for (let a = 0; a < sim.agents.count; a++) sim.agents.pos[a] = m.idx(17 + a, 19, 1);
    m.version++;
    sim.stock.stone = 50;
    sim.apply({ type: "hearth", x: 20, y: 20, z: 1 });
    const ob = obrasOf(sim)!;
    for (let a = 0; a < sim.agents.count; a++) {
      (ob as unknown as { fresh(a: number): void }).fresh(a);
      ob.suelo[a] = NOCHES_SUELO;
    }
    ob.planificar();
    expect(ob.obras.length).toBeGreaterThan(0);
    const niches = ob.obras.filter((o) => o.tipo === ObraTipo.Nicho);
    expect(niches.length).toBeGreaterThan(0);
    for (const o of ob.obras) {
      const x = m.xOf(o.pos),
        y = m.yOf(o.pos);
      expect(Math.max(Math.abs(x - 20), Math.abs(y - 20))).toBeGreaterThanOrEqual(2); // nunca pegado al fuego
      expect(Math.max(Math.abs(x - 20), Math.abs(y - 20))).toBeLessThanOrEqual(RADIO);
      expect(Math.abs(x - 25) + Math.abs(y - 20)).toBeGreaterThan(2); // lejos del agua
      if (o.tipo === ObraTipo.Nicho) expect(ob.info(o.pos)!.porque.length).toBeGreaterThan(0);
    }
    days(sim, 3);
    for (const o of niches) expect(m.tiles[o.pos]).toBe(Tile.Open); // cavado
    expect(ob.obras.every((o) => o.estado === ObraEstado.Hecha)).toBe(true);
  });
});

describe("Quitar, No aquí y las marcas del jugador", () => {
  function ready(): { sim: Sim; pos: number } {
    const sim = new Sim({ w: 48, h: 48, d: 3, seed: 2, colonists: 3 });
    registerSystems(sim, { events: false });
    const ob = obrasOf(sim)!;
    for (let a = 0; a < sim.agents.count; a++) {
      (ob as unknown as { fresh(a: number): void }).fresh(a);
      ob.suelo[a] = NOCHES_SUELO;
    }
    ob.planificar();
    return { sim, pos: ob.obras[0].pos };
  }

  it("Quitar deshace el fantasma y esa casilla no se vuelve a proponer", () => {
    const { sim, pos } = ready();
    const ob = obrasOf(sim)!;
    sim.apply({ type: "obra", pos, act: "quitar" });
    expect(ob.obraAt(pos)).toBeUndefined();
    ob.planificar();
    expect(ob.obraAt(pos)).toBeUndefined();
    expect(ob.obras.length).toBeGreaterThan(0); // la necesidad sigue: otro sitio
  });

  it("No aquí desarma lo que hay en la zona y no se construye ahí; Permitir lo deshace", () => {
    const { sim, pos } = ready();
    const ob = obrasOf(sim)!;
    sim.apply({ type: "obra", pos, act: "noaqui" });
    expect(ob.obraAt(pos)).toBeUndefined();
    expect(ob.zonaProhibida(pos)).not.toBeNull();
    ob.planificar();
    for (const o of ob.obras) expect(ob.zonaProhibida(o.pos)).toBeNull();
    sim.apply({ type: "obra", pos, act: "permitir" });
    expect(ob.zonaProhibida(pos)).toBeNull();
  });

  it("si el jugador marca encima de una obra, la desarman", () => {
    const { sim, pos } = ready();
    const ob = obrasOf(sim)!;
    sim.map.marks[pos] = Mark.Stair;
    ob.validar();
    expect(ob.obraAt(pos)).toBeUndefined();
  });
});

describe("guardado y costo", () => {
  it("guardar a mitad y seguir = no guardar (fantasmas, obras en curso, enanos yendo a su lugar)", () => {
    // Puntos de guardado a mitad de la vuelta del día: en el censo, entre el reparto y las camas, en la búsqueda.
    const r = checkSaveResume(
      strategyCase(5, 12 * TICKS_PER_DAY, [3 * TICKS_PER_DAY + 650, 4 * TICKS_PER_DAY + 900, 5 * TICKS_PER_DAY + 40, 6 * TICKS_PER_DAY + 740, 8 * TICKS_PER_DAY + 333], 25),
    );
    expect(r.diverged).toBeNull();
    expect(obrasOf(r.reference)!.obras.length).toBeGreaterThan(0);
  }, 120_000);

  /**
   * Una recolección menor antes de cada medida (con `--expose-gc`, vitest.config.ts): una pausa del recolector por lo
   * que asignó otra parte de la prueba no es del sistema. Sin la bandera, nada.
   */
  const gcMinor = (() => {
    const g = (globalThis as unknown as { gc?: (o?: { type: string }) => void }).gc;
    return g ? () => g({ type: "minor" }) : () => {};
  })();

  /**
   * 500 N0 + 10 000 N1 en la superficie (jergones) o bajo tierra, entre galerías (rincones): la vuelta de cada día,
   * `validar` y la noche en que todos se van a dormir a la vez (un tick de `irACama` para los 500, con sus camas hechas).
   * Tiempos en ms por muestra.
   */
  function vueltaCara(bajo: boolean): { tajadas: number[][]; validar: number[]; cama: number; caminos: number; obras: number } {
    const sim = new Sim({ w: 128, h: 128, d: 4, seed: 7, colonists: DETAIL_CAP });
    const m = sim.map;
    const P = m.w * m.h;
    const spots: number[] = [];
    if (bajo) {
      for (let i = P; i < 2 * P; i++) m.tiles[i] = Tile.Rock;
      for (let y = 40; y <= 88; y += 4) for (let x = 40; x <= 88; x++) m.tiles[m.idx(x, y, 1)] = Tile.Open;
      for (let y = 40; y <= 88; y++) m.tiles[m.idx(64, y, 1)] = Tile.Open;
      for (let y = 40; y <= 88; y += 4) for (let x = 40; x <= 88; x++) spots.push(m.idx(x, y, 1));
    }
    registerSystems(sim, { events: false });
    if (bajo) {
      for (let a = 0; a < sim.agents.count; a++) sim.agents.pos[a] = spots[a % spots.length];
      m.version++;
      sim.stock.stone = 50;
      sim.apply({ type: "hearth", x: 64, y: 64, z: 1 });
    }
    const n1 = sim.freeSpotsNear(64, 64, 0, 4000);
    for (let k = 0; k < 10_000; k++) sim.spawn(n1[k % n1.length], Tier.Simple);
    sim.step();
    const ob = obrasOf(sim)!;
    ob.ensure();
    let t0 = 0;
    while (obSliceAt(t0) !== 0) t0++;
    const tajadas: number[][] = Array.from({ length: OB_SLICES }, () => []);
    const validar: number[] = [];
    const DAYS = 14,
      WARM = 4;
    for (let day = 0; day < DAYS; day++) {
      // Todos durmieron en la piedra: el peor día para el planificador (cada hogar pide lugar).
      for (let a = 0; a < DETAIL_CAP; a++) {
        fresh(ob, a);
        ob.suelo[a] = NOCHES_SUELO;
      }
      for (let k = 0; k < OB_SLICES; k++) {
        const tick = t0 + day * TICKS_PER_DAY + k * OB_PERIOD;
        (sim as unknown as { tick: number }).tick = tick;
        gcMinor();
        const t = performance.now();
        ob.tajada(tick);
        if (day >= WARM) tajadas[k].push(performance.now() - t); // los primeros días calientan
      }
      gcMinor();
      const t = performance.now();
      ob.validar();
      if (day >= WARM) validar.push(performance.now() - t);
    }
    // La noche: las obras quedan hechas, el reparto da a cada uno la suya y los 500 tienen sueño en el mismo tick.
    for (const o of ob.obras) o.estado = ObraEstado.Hecha;
    ob.reparto();
    (sim as unknown as { tick: number }).tick += TICKS_PER_DAY;
    // Cinco noches seguidas (la primera calienta el compilador): cuenta la más rápida.
    const ex = systemsState(sim)!.extra;
    let cama = Infinity,
      caminos = 0;
    for (let noche = 0; noche < 5; noche++) {
      for (let a = 0; a < DETAIL_CAP; a++) ex.clearPath(a);
      (sim as unknown as { tick: number }).tick++;
      gcMinor();
      const t = performance.now();
      for (let a = 0; a < DETAIL_CAP; a++) ob.irACama(a);
      cama = Math.min(cama, performance.now() - t);
      caminos = 0;
      for (let a = 0; a < DETAIL_CAP; a++) if (ex.hasPath(a)) caminos++;
    }
    return { tajadas, validar, cama, caminos, obras: ob.obras.length };
  }

  for (const bajo of [false, true])
    it(`la vuelta del día por tajadas con 500 N0 y 10 000 N1 ${bajo ? "bajo tierra (rincones)" : "en la superficie (jergones)"}: cada tajada, validar y la noche dentro de la meta, también la peor`, () => {
      // Tres corridas iguales (es determinista): de cada muestra cuenta la más rápida, así lo que mide es el sistema y
      // no que otro proceso le quitó la CPU justo ahí (AUD6A-04). Después se exige el máximo, no la mediana.
      const runs = [vueltaCara(bajo), vueltaCara(bajo), vueltaCara(bajo)];
      const r0 = runs[0];
      const min = (f: (r: (typeof runs)[0]) => number) => Math.min(...runs.map(f));
      const taj = r0.tajadas.map((v, k) => v.map((_, d) => min((r) => r.tajadas[k][d])));
      const med = taj.map((v) => v.slice().sort((x, y) => x - y)[v.length >> 1]);
      const max = taj.map((v) => Math.max(...v));
      const val = r0.validar.map((_, d) => min((r) => r.validar[d]));
      const cama = min((r) => r.cama);
      const worstMed = Math.max(...med),
        worst = Math.max(...max),
        valMax = Math.max(...val);
      console.log(
        `[6a] vuelta de obras ${bajo ? "bajo tierra" : "en la superficie"} con 500 N0 + 10 000 N1 (mínimo de 3 corridas por muestra): ` +
          `peor mediana ${worstMed.toFixed(3)} ms (tajada ${med.indexOf(worstMed)}), máx ${worst.toFixed(3)} ms (tajada ${max.indexOf(worst)}); ` +
          `validar máx ${valMax.toFixed(3)} ms; la noche: ${cama.toFixed(3)} ms en irACama para 500 (${r0.caminos} caminos); ${r0.obras} obras`,
      );
      expect(r0.obras).toBeGreaterThan(0);
      expect(r0.caminos).toBeGreaterThan(0);
      // Meta del diseño (cimiento 7, con PERF=1): cada tajada ≤ 0,2 ms de mediana y ninguna, ni validar, pasa de 2 ms
      // (el tick entero tiene 8); irACama, ≤ 0,5 ms en el tick en que todos se van a dormir. En `npm test` corren 60
      // archivos a la vez: los topes son más holgados (×5).
      expect(worstMed).toBeLessThan(perfLimit(0.2));
      expect(worst).toBeLessThan(perfLimit(2, 5));
      expect(valMax).toBeLessThan(perfLimit(2, 5));
      expect(cama).toBeLessThan(perfLimit(0.5, 5));
    }, 120_000);
});

/** Una galería de 9 × 5 en el nivel 1, roca alrededor, la hoguera al centro y los enanos adentro (sin eventos). */
function galeria(seed: number, colonists: number): Sim {
  const sim = new Sim({ w: 40, h: 40, d: 3, seed, colonists });
  const m = sim.map;
  for (let i = m.w * m.h; i < 2 * m.w * m.h; i++) m.tiles[i] = Tile.Rock;
  for (let y = 18; y <= 22; y++) for (let x = 16; x <= 24; x++) m.tiles[m.idx(x, y, 1)] = Tile.Open;
  registerSystems(sim, { events: false });
  for (let a = 0; a < sim.agents.count; a++) sim.agents.pos[a] = m.idx(17 + (a % 7), 19 + Math.floor(a / 7), 1);
  m.version++;
  sim.stock.stone = 50;
  sim.apply({ type: "hearth", x: 20, y: 20, z: 1 });
  sim.step(); // People anota quién es quién
  return sim;
}

type PeopleT = {
  livingPartner(p: number): number;
  formCouple(p: number, q: number): void;
  lifeStage(p: number): number;
  setRelation(a: number, b: number, kind: RelKind, opinion: number): void;
};
const fresh = (ob: ReturnType<typeof obrasOf>, a: number) => (ob as unknown as { fresh(a: number): void }).fresh(a);

/** Dos adultos sin pareja (personas): forman pareja. Devuelve sus colonos. */
function juntar(sim: Sim): [number, number] {
  const people = sim.people as unknown as PeopleT;
  const ag = sim.agents;
  const solos: number[] = [];
  for (let a = 0; a < ag.count && solos.length < 2; a++) if (people.livingPartner(ag.nameId[a]) < 0 && people.lifeStage(ag.nameId[a]) !== 0) solos.push(a);
  const [p, q] = [ag.nameId[solos[0]], ag.nameId[solos[1]]];
  people.setRelation(p, q, RelKind.Pareja, 80); // que se conozcan (formCouple cambia una relación que ya existe)
  people.setRelation(q, p, RelKind.Pareja, 80);
  people.formCouple(p, q);
  return [solos[0], solos[1]];
}

/** Las casillas caminables pegadas a la obra (sin contar las suyas): una sola, la boca. */
function bocas(sim: Sim, celdas: number[]): number {
  const m = sim.map;
  const seen = new Set<number>();
  for (const c of celdas)
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      const n = m.idx(m.xOf(c) + dx, m.yOf(c) + dy, m.zOf(c));
      if (!celdas.includes(n) && m.walkable(n)) seen.add(n);
    }
  return seen.size;
}

describe("rincones y nichos (tajada 2)", () => {
  it("quien está solo recibe un rincón de 1 × 2 y la pareja un nicho de 2 × 2, cada uno con una sola boca", () => {
    const sim = galeria(4, 5);
    const ob = obrasOf(sim)!;
    const [a, b] = juntar(sim);
    for (let k = 0; k < sim.agents.count; k++) {
      fresh(ob, k);
      ob.suelo[k] = NOCHES_SUELO;
    }
    ob.planificar();
    const head = Math.min(sim.agents.nameId[a], sim.agents.nameId[b]);
    const nicho = ob.obras.find((o) => o.dueno === head)!;
    expect(nicho.tipo).toBe(ObraTipo.Nicho);
    expect(nicho.celdas.length).toBe(5); // la boca y la sala de 2 × 2
    expect(nicho.camas.length).toBe(2);
    expect(ob.info(nicho.pos)!.nombre).toBe("Nicho de pareja");
    const solos = ob.obras.filter((o) => o !== nicho && o.tipo === ObraTipo.Nicho);
    expect(solos.length).toBeGreaterThan(0);
    for (const o of solos) expect(o.celdas.length).toBe(2);
    days(sim, 4);
    expect(ob.obras.every((o) => o.estado === ObraEstado.Hecha)).toBe(true);
    for (const o of ob.obras.filter((x) => x.tipo === ObraTipo.Nicho)) {
      for (const c of o.celdas) expect(sim.map.tiles[c]).toBe(Tile.Open);
      expect(bocas(sim, o.celdas)).toBe(1);
    }
    // En el nicho, cada uno duerme en su jergón.
    ob.reparto();
    expect(ob.puestoDe(a)).toBeGreaterThanOrEqual(0);
    expect(ob.puestoDe(a)).not.toBe(ob.puestoDe(b));
    expect(new Set([ob.puestoDe(a), ob.puestoDe(b)])).toEqual(new Set(nicho.camas));
  });

  it("la pareja que duerme en el corro pide su nicho, se muda con su motivo en la barra y deja el jergón libre", () => {
    const sim = galeria(6, 4);
    const ob = obrasOf(sim)!;
    const m = sim.map;
    const [a, b] = juntar(sim);
    // Primero, sin roca donde cavar: el corro.
    for (let i = m.w * m.h; i < 2 * m.w * m.h; i++) if (m.tiles[i] === Tile.Rock) ob.prohibidas.add(i);
    for (let k = 0; k < sim.agents.count; k++) {
      fresh(ob, k);
      ob.suelo[k] = NOCHES_SUELO;
    }
    ob.planificar();
    days(sim, 3);
    ob.reparto();
    const jergon = ob.obras.find((o) => o.pos === ob.lugarAsignado(a))!;
    expect(jergon.tipo).toBe(ObraTipo.Jergon);
    expect(ob.lugarAsignado(b)).toBe(jergon.pos);
    // Ahora se puede cavar, y la pareja lleva NOCHES_CORRO noches en el corro.
    ob.prohibidas.clear();
    ob.corro[a] = NOCHES_CORRO;
    ob.planificar();
    const nicho = ob.obras.find((o) => o.tipo === ObraTipo.Nicho && o.dueno === jergon.dueno)!;
    expect(nicho).toBeDefined();
    expect(ob.info(nicho.pos)!.causa).toMatch(/duermen entre todos desde que se juntaron/);
    expect(ob.lugarAsignado(a)).toBe(jergon.pos); // mientras cavan, siguen en el corro
    days(sim, 4);
    expect(nicho.estado).toBe(ObraEstado.Hecha);
    ob.reparto();
    expect(ob.lugarAsignado(a)).toBe(nicho.pos);
    expect(ob.lugarAsignado(b)).toBe(nicho.pos);
    expect(jergon.dueno).toBe(-1);
    expect(sim.log.some((l) => /pasan al nicho nuevo: ya son pareja/.test(l))).toBe(true);
  });

  it("Aquí dormía: si muere quien dormía solo, su jergón se enrolla y el lugar queda vacío diez días", () => {
    const sim = galeria(8, 3);
    const ob = obrasOf(sim)!;
    const people = sim.people as unknown as PeopleT;
    for (let k = 0; k < sim.agents.count; k++) {
      fresh(ob, k);
      ob.suelo[k] = NOCHES_SUELO;
    }
    ob.planificar();
    days(sim, 4);
    ob.reparto();
    const ag = sim.agents;
    let a = -1;
    for (let k = 0; k < ag.count && a < 0; k++) if (people.livingPartner(ag.nameId[k]) < 0 && ob.camaDe(k) >= 0) a = k;
    expect(a).toBeGreaterThanOrEqual(0);
    const o = ob.obras.find((x) => x.pos === ob.camaDe(a))!;
    kill(sim, systemsState(sim)!, a, "accidente");
    ob.reparto();
    expect(o.dueno).toBe(-1);
    expect(o.vacia).toBeGreaterThan(sim.tick);
    expect(ob.info(o.pos)!.nota).toMatch(/^Aquí dormía .+\. Queda vacío unos días más\.$/);
    expect(sim.log.some((l) => /Enrollaron el jergón de/.test(l))).toBe(true);
    const lv = ob.nivel(sim.map.zOf(o.pos)).obras;
    let enrollado = false;
    for (let k = 0; k + 3 < lv.length; k += 4) if (lv[k + 2] & 4) enrollado = true;
    expect(enrollado).toBe(true);
    // Nadie lo toma mientras dura; pasado el plazo vuelve a repartirse.
    for (let k = 0; k < ag.count; k++) if (k !== a) ob.cama[k] = -1;
    for (const x of ob.obras) if (x !== o) x.dueno = -1;
    ob.reparto();
    expect(o.dueno).toBe(-1);
    (sim as unknown as { tick: number }).tick += VACIO_TICKS;
    ob.reparto();
    expect(o.vacia).toBe(0);
  });

  it("si no hay dónde, Pendientes lo dice con la causa (lo prohibido)", () => {
    const sim = new Sim({ w: 48, h: 48, d: 3, seed: 2, colonists: 3 });
    registerSystems(sim, { events: false });
    const ob = obrasOf(sim)!;
    const m = sim.map;
    for (let i = 0; i < m.w * m.h; i++) ob.prohibidas.add(i);
    for (let a = 0; a < sim.agents.count; a++) {
      fresh(ob, a);
      ob.suelo[a] = NOCHES_SUELO;
    }
    ob.planificar();
    expect(ob.obras.length).toBe(0);
    const p = ob.pendiente()!;
    expect(p).not.toBeNull();
    expect(p.texto).toMatch(/prohibido/);
    expect(p.z).toBe(0);
    ob.prohibidas.clear();
    ob.planificar();
    expect(ob.pendiente()).toBeNull();
  });
});

/** La colonia sabe además estas claves (el saber de verdad tarda en llegar). */
function grant(sim: Sim, keys: string[]): void {
  const s = saberOf(sim)!;
  const unlocked = s.unlocked.bind(s);
  s.unlocked = (k: string) => keys.includes(k) || unlocked(k);
  s.knows = () => true;
}

type ObrasT = Omit<NonNullable<ReturnType<typeof obrasOf>>, "tallas" | "tall" | "tallCard" | "tallNo"> & {
  tallas: Map<number, number>;
  tall: { pos: number; pide: boolean; estado: ObraEstado; tipo: ObraTipo; dueno: number } | null;
  tallCard: number;
  tallNo: number;
  proponer(): void;
  sitioTallado(i: number, propia: unknown): string | null;
};

/** Todos durmieron en la piedra: piden lugar en la próxima vuelta. */
function sinLugar(sim: Sim): NonNullable<ReturnType<typeof obrasOf>> {
  const ob = obrasOf(sim)!;
  for (let a = 0; a < sim.agents.count; a++) {
    ob.ensure();
    fresh(ob, a);
    ob.suelo[a] = NOCHES_SUELO;
  }
  return ob;
}

describe("¿Cuánto hacen solos? (AUD6A-01, V6A-14)", () => {
  it("con «Preguntan todo» ninguna obra sola empieza sin tu sí; con el sí se hace", () => {
    const sim = new Sim({ w: 48, h: 48, d: 3, seed: 9, colonists: 4 });
    registerSystems(sim, { events: false });
    sim.apply({ type: "autonomia", nivel: Autonomia.Preguntan });
    const ob = sinLugar(sim);
    ob.planificar();
    expect(ob.obras.length).toBeGreaterThan(0);
    expect(ob.obras.every((o) => o.pide)).toBe(true);
    expect(ob.piden()!.texto).toMatch(/esperan tu sí|espera tu sí/);
    days(sim, 4);
    // Nada empezó: ni trabajo, ni obra hecha, ni casilla cavada.
    for (const o of ob.obras) {
      expect(o.estado).toBe(ObraEstado.Fantasma);
      expect(systemsState(sim)!.jobs.jobAt[o.pos]).toBe(-1);
    }
    expect(ob.enMarcha()).toBe(0);
    // REV6C-09: la tarjeta dice una sola cosa sobre cuándo empiezan (no "Empiezan mañana" junto a "sin tu sí").
    const inf = ob.info(ob.obras[0].pos)!;
    expect(inf.cuando).toMatch(/digas que sí/);
    expect(inf.cuando).not.toMatch(/mañana|en un rato/);
    const o = ob.obras[0];
    sim.apply({ type: "obra", pos: o.pos, act: "si" });
    expect(o.pide).toBe(false);
    days(sim, 3);
    expect(o.estado).toBe(ObraEstado.Hecha);
    // Subir el ajuste suelta las que esperaban.
    sim.apply({ type: "autonomia", nivel: Autonomia.Basico });
    expect(ob.obras.some((x) => x.pide)).toBe(false);
  });

  it("la primera obra sola y la primera noche propia salen como momento, como mucho uno por día", () => {
    const sim = new Sim({ w: 48, h: 48, d: 3, seed: 9, colonists: 4 });
    registerSystems(sim, { events: false });
    const v = vistaOf(sim)!;
    const ob = sinLugar(sim);
    const vistos: string[] = [];
    const porDia = new Map<number, number>();
    let seq = v.seq;
    ob.planificar();
    if (v.seq !== seq) {
      seq = v.seq;
      vistos.push(v.momentoView()!.id);
      porDia.set(0, 1);
    }
    for (let t = 0; t < 8 * TICKS_PER_DAY; t++) {
      sim.step();
      if (v.seq !== seq) {
        seq = v.seq;
        const m = v.momentoView()!;
        vistos.push(m.id);
        const d = Math.floor(sim.tick / TICKS_PER_DAY);
        porDia.set(d, (porDia.get(d) ?? 0) + 1);
      }
    }
    expect(vistos).toContain("obra_sola");
    expect(vistos).toContain("noche_propia");
    for (const n of porDia.values()) expect(n).toBe(1);
  });
});

/** Una galería con hoguera encendida y la colonia sabiendo tallar; quien talló TALLADO_PIDE veces pide su rincón. */
function conTallador(seed = 4) {
  const sim = galeria(seed, 4);
  grant(sim, ["tallar"]);
  stoneAgeOf(sim)!.hearthFuel[0] = 500;
  const ob = obrasOf(sim)! as unknown as ObrasT;
  const pid = sim.agents.nameId[0];
  ob.tallas.set(pid, TALLADO_PIDE);
  ob.proponer();
  const card = sim.cards.find((c) => c.source === "obras:tallado");
  return { sim, ob, pid, card };
}

describe("rincón de tallado: Sí / Mover / No (AUD6A-01, V6A-13)", () => {
  it("la carta trae Sí, Mover y No, el lugar y, la primera, el ajuste al pie; sin respuesta no empieza", () => {
    const { sim, ob, card } = conTallador();
    expect(card).toBeDefined();
    expect(card!.options).toEqual(PROPUESTA_TALLADO.opciones);
    expect(card!.lugar).toBe(ob.tall!.pos);
    expect(card!.pie).toBe("autonomia");
    expect(card!.cause).toMatch(/talló/);
    expect(ob.tall!.tipo).toBe(ObraTipo.Tallado);
    for (let k = 0; k < TICKS_PER_DAY; k++) sim.step();
    expect(systemsState(sim)!.jobs.jobAt[ob.tall!.pos]).toBe(-1);
    expect(ob.tall!.estado).toBe(ObraEstado.Fantasma);
  });

  it("Sí: lo arman y desde entonces se talla ahí", () => {
    const { sim, ob, card } = conTallador();
    const pos = ob.tall!.pos;
    sim.apply({ type: "choose", card: card!.id, option: 0 });
    expect(sim.cards.some((c) => c.id === card!.id)).toBe(false);
    days(sim, 3);
    expect(ob.tall!.estado).toBe(ObraEstado.Hecha);
    expect(ob.info(pos)!.nombre).toMatch(/tallado/i);
    // Fase 6a-2: el rincón es de quien lo pidió: el trabajo de tallar ahí es siempre suyo, nunca de otro.
    const jobs = systemsState(sim)!.jobs;
    const due = ob.tall!.dueno;
    let suyo = 0;
    sim.stock.stone += 20;
    for (let k = 0; k < 4 * TICKS_PER_DAY; k++) {
      if (k % 200 === 0) elaboracionOf(sim)!.vaciar(); // la colonia quiere tallar (se le gastan las herramientas; 6g: piezas)
      sim.step();
      const id = jobs.jobAt[pos];
      if (id < 0 || jobs.kind[id] !== JOB_CARVE) continue;
      const a = jobs.claim[id];
      if (a < 0) continue;
      expect(sim.agents.nameId[a]).toBe(due);
      suyo++;
      expect(ob.carveSpot()).toBe(pos);
    }
    expect(suyo).toBeGreaterThan(0);
    // VIS6-10: si se vuelve a armar (se quitó o se mudó), la crónica no repite la frase de la primera vez.
    const textos = () => cronicaOf(sim)!.facts({ prefijo: "obra:tallado", order: "cronologico" }).map((h) => h.text.text);
    expect(textos().length).toBe(1);
    expect(textos()[0]).toMatch(/armó su rincón de tallado/);
    (ob as unknown as { acabar(o: unknown, a: number): void }).acabar(ob.tall, -1);
    expect(textos().length).toBe(2);
    expect(textos()[1]).toMatch(/volvió a armar/);
  });

  it("No: se quita y no lo vuelven a pedir en un año", () => {
    const { sim, ob, card } = conTallador();
    sim.apply({ type: "choose", card: card!.id, option: 2 });
    expect(ob.tall).toBeNull();
    expect(ob.tallNo).toBeGreaterThan(sim.tick);
    ob.proponer();
    expect(sim.cards.some((c) => c.source === "obras:tallado")).toBe(false);
  });

  it("Mover: la carta se cierra, el gesto lo lleva a otro sitio que sirva y eso cuenta como sí", () => {
    const { sim, ob, card } = conTallador();
    const from = ob.tall!.pos;
    sim.apply({ type: "choose", card: card!.id, option: 1 });
    expect(ob.tall!.pide).toBe(true); // espera dónde
    const m = sim.map;
    // Un lugar que no sirve: la barra dice por qué y no se mueve.
    sim.apply({ type: "obra", pos: from, act: "mover", to: m.idx(1, 1, 1) });
    expect(ob.tall!.pos).toBe(from);
    let to = -1;
    for (let y = 18; y <= 22 && to < 0; y++)
      for (let x = 16; x <= 24 && to < 0; x++) {
        const i = m.idx(x, y, 1);
        if (i !== from && ob.sitioTallado(i, ob.tall) === null) to = i;
      }
    expect(to).toBeGreaterThanOrEqual(0);
    sim.apply({ type: "obra", pos: from, act: "mover", to });
    expect(ob.tall!.pos).toBe(to);
    expect(ob.tall!.pide).toBe(false);
  });

  it("sin respuesta en dos días, la carta se resuelve sola con Sí; con «Hacen mucho», no hay carta", () => {
    const a = conTallador();
    days(a.sim, 3);
    expect(a.sim.cards.some((c) => c.source === "obras:tallado")).toBe(false);
    expect(a.ob.tall!.pide).toBe(false);
    const sim = galeria(4, 4);
    grant(sim, ["tallar"]);
    stoneAgeOf(sim)!.hearthFuel[0] = 500;
    sim.apply({ type: "autonomia", nivel: Autonomia.Mucho });
    const ob = obrasOf(sim)! as unknown as ObrasT;
    ob.tallas.set(sim.agents.nameId[0], TALLADO_PIDE);
    ob.proponer();
    expect(sim.cards.some((c) => c.source === "obras:tallado")).toBe(false);
    expect(ob.tall!.pide).toBe(false);
  });

  it("guardar con la carta abierta y seguir = no guardar", () => {
    // El mapa a mano se repara al cargar: se parte de una carga.
    const base = galeria(5, 4);
    const sim = loadSim(saveSim(base));
    registerSystems(sim, { events: false });
    grant(sim, ["tallar"]);
    stoneAgeOf(sim)!.hearthFuel[0] = 500;
    const ob = obrasOf(sim)! as unknown as ObrasT;
    ob.tallas.set(sim.agents.nameId[1], TALLADO_PIDE + 2);
    ob.tallas.set(sim.agents.nameId[2], 1);
    ob.proponer();
    expect(ob.tallCard).toBeGreaterThanOrEqual(0);
    const buf = saveSim(sim);
    days(sim, 3);
    const b = loadSim(buf);
    registerSystems(b, { events: false });
    grant(b, ["tallar"]);
    const ob2 = obrasOf(b)! as unknown as ObrasT;
    expect(ob2.tall!.pos).toBe(ob.tall!.pos);
    expect(ob2.tallas.get(b.agents.nameId[1])).toBe(TALLADO_PIDE + 2);
    days(b, 3);
    expect(stateHash(b)).toBe(stateHash(sim));
  }, 60_000);
});

describe("la brasa dormida alumbra el corro (AUD6A-03)", () => {
  it("con «Fuego lento», de noche, todas las camas del corro quedan en la luz", () => {
    const sim = new Sim({ w: 64, h: 64, d: 4, seed: 1, colonists: 10 });
    registerSystems(sim);
    grant(sim, ["fuego_lento"]);
    const sys = stoneAgeSystemOf(sim)!;
    const sa = stoneAgeOf(sim)!;
    const ob = obrasOf(sim)!;
    const m0 = sim.map;
    const a0 = sim.agents.pos[0];
    sim.stock.stone = HEARTH_COST;
    sa.fuel = 5000;
    sim.apply({ type: "hearth", x: m0.xOf(a0) + 2, y: m0.yOf(a0), z: m0.zOf(a0) });
    expect(sa.hearthPos.length).toBe(1);
    days(sim, 14);
    while ((sim.tick % TICKS_PER_DAY) < TICKS_PER_DAY / 2 + 60) sim.step(); // de noche
    const m = sim.map;
    let corro = 0,
      dormidas = 0;
    for (let h = 0; h < sa.hearthPos.length; h++) {
      if (!sys.dozing(h)) continue;
      dormidas++;
      const hp = sa.hearthPos[h];
      for (const o of ob.obras) {
        if (o.tipo !== ObraTipo.Jergon || o.estado !== ObraEstado.Hecha || m.zOf(o.pos) !== m.zOf(hp)) continue;
        const d = Math.max(Math.abs(m.xOf(o.pos) - m.xOf(hp)), Math.abs(m.yOf(o.pos) - m.yOf(hp)));
        if (d > HEARTH_RADIUS) continue;
        for (const c of o.camas.length ? o.camas : [o.pos]) {
          corro++;
          expect(sys.lit(c), `cama ${c} a ${d} de la hoguera ${h}`).toBe(true);
        }
      }
    }
    console.log(`[6a] corro a la luz de la brasa dormida: ${corro} camas, ${dormidas} hogueras dormidas, día ${Math.floor(sim.tick / TICKS_PER_DAY)}`);
    expect(dormidas).toBeGreaterThan(0);
    expect(corro).toBeGreaterThan(0);
  }, 60_000);

  it("la tira de la primera brasa dormida avisa de las fieras", () => {
    expect(PRIMERA_VEZ.brasa_dormida.tira("Ana")).toMatch(/fieras/);
  });
});

describe("el corro es junto al fuego; los textos dicen lo que hay (REV6A-06)", () => {
  it("en la superficie sin hoguera nadie duerme «en el corro», ninguna pareja pide nicho por eso y la tarjeta no habla del fuego", () => {
    const sim = new Sim({ w: 64, h: 64, d: 4, seed: 3, colonists: 10 });
    registerSystems(sim, { events: false });
    const ob = obrasOf(sim)!;
    // Caos en tres (2026-12-25): la colonia pide sola la primera hoguera. Esta prueba es de antes y su partida no tenía
    // fuego: el jugador le dice No (como el No de la carta, sin vencer en la prueba). Ni topes ni semilla cambian.
    ob.hogNo = 2_000_000_000;
    const sa = stoneAgeOf(sim)!;
    expect(sa.hearthPos.length).toBe(0);
    const dijo = new Map<string, number>();
    const desp = ob.despertar.bind(ob);
    ob.despertar = (a: number) => {
      const th = desp(a);
      dijo.set(th, (dijo.get(th) ?? 0) + 1);
      return th;
    };
    sim.step(); // People anota quién es quién
    juntar(sim);
    days(sim, 20);
    expect(sa.hearthPos.length).toBe(0);
    expect(dijo.get("durmio_en_corro") ?? 0).toBe(0);
    expect(dijo.get("durmio_en_su_jergon") ?? 0).toBeGreaterThan(0);
    expect(ob.obras.some((o) => o.motivo === 1 /* Motivo.Pareja */)).toBe(false);
    for (const o of ob.obras) {
      const info = ob.info(o.pos)!;
      expect(`${info.nota} ${info.causa}`).not.toMatch(/fuego|piedra pelada/);
    }
  }, 60_000);
});
