/**
 * Fase 6a, "Se acomodan solos" (systems/obras.ts; decisión "Construcción: lo hacen ellos, decides tú"): lugares para
 * dormir que la colonia hace sola, el reparto diario, el fantasma con Quitar / No aquí, el guardado y el costo.
 */
import { describe, it, expect } from "vitest";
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

function days(sim: Sim, n: number): void {
  for (let k = 0; k < n * TICKS_PER_DAY; k++) sim.step();
}

describe("se acomodan solos: la condición de la fase", () => {
  it("desde el día 10, sin órdenes, al menos 9 de cada 10 duermen en su propio lugar (varias semillas)", () => {
    const pct: string[] = [];
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const sim = new Sim({ w: 64, h: 64, d: 4, seed, colonists: 10 });
      registerSystems(sim);
      const ob = obrasOf(sim)!;
      days(sim, 9);
      const p0 = ob.propias,
        f0 = ob.enSuelo;
      days(sim, 21);
      const own = ob.propias - p0,
        floor = ob.enSuelo - f0;
      pct.push(`semilla ${seed}: ${((100 * own) / Math.max(1, own + floor)).toFixed(1)} % (${own} de ${own + floor} noches)`);
      expect(own + floor).toBeGreaterThan(sim.agents.alive * 5); // durmieron de verdad
      expect(own * 10).toBeGreaterThanOrEqual((own + floor) * 9);
      // Nada pisa lo del jugador ni queda fuera de lo permitido.
      for (const o of ob.obras) {
        expect(sim.map.marks[o.pos]).toBe(Mark.None);
        expect(sim.map.tiles[o.pos]).not.toBe(Tile.Farm);
      }
    }
    console.log(`[6a] noches en lugar propio desde el día 10: ${pct.join("; ")}`);
  }, 120_000);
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
    expect(info.causa).toMatch(/durmió 2 noches en la piedra pelada/);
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

  /** 500 N0 + 10 000 N1 en la superficie (jergones) o bajo tierra, entre galerías (rincones): la vuelta de cada día. */
  function vueltaCara(bajo: boolean): { med: number[]; p2: number[]; max: number; obras: number } {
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
    const per: number[][] = Array.from({ length: OB_SLICES }, () => []);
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
        const t = performance.now();
        ob.tajada(tick);
        if (day >= WARM) per[k].push(performance.now() - t); // los primeros días calientan
      }
      ob.validar();
    }
    // El peor caso: la segunda peor pasada de cada tajada (una sola puede ser una pausa del recolector de basura, que
    // no es del sistema; dos en la misma tajada, no).
    return {
      med: per.map((v) => v.slice().sort((x, y) => x - y)[v.length >> 1]),
      p2: per.map((v) => v.slice().sort((x, y) => y - x)[1]),
      max: Math.max(...per.flat()),
      obras: ob.obras.length,
    };
  }

  for (const bajo of [false, true])
    it(`la vuelta del día por tajadas con 500 N0 y 10 000 N1 ${bajo ? "bajo tierra (rincones)" : "en la superficie (jergones)"}: cada tajada dentro de la meta, también la peor`, () => {
      const r = vueltaCara(bajo);
      const worstMed = Math.max(...r.med);
      const worst = Math.max(...r.p2);
      console.log(
        `[6a] vuelta de obras ${bajo ? "bajo tierra" : "en la superficie"} con 500 N0 + 10 000 N1: peor mediana ${worstMed.toFixed(3)} ms (tajada ${r.med.indexOf(worstMed)}), ` +
          `peor caso ${worst.toFixed(3)} ms (tajada ${r.p2.indexOf(worst)}), máx ${r.max.toFixed(2)} ms; ${r.obras} obras`,
      );
      expect(r.obras).toBeGreaterThan(0);
      // Meta del diseño (cimiento 7, con PERF=1): cada tajada ≤ 0,2 ms de mediana y ninguna pasa de 2 ms (el tick entero
      // tiene 8). En `npm test` corren 50 archivos a la vez: el tope del peor caso es más holgado (×5).
      expect(worstMed).toBeLessThan(perfLimit(0.2));
      expect(worst).toBeLessThan(perfLimit(2, 5));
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
