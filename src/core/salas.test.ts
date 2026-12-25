/**
 * Salas equipadas y confort, parte 1: el comedor con mesa (decisión "Salas equipadas, parte 1", 2026-12-25). Reconocer
 * las salas cavadas, equipar el comedor con lo que sobra de la piedra, el confort con sus cuatro nombres y sus molestias,
 * el ánimo al comer, la tarjeta, la fila "Equipar", los niveles de "¿Cuánto hacen solos?", cambiar una mesa tosca por
 * una buena, la columna que ya no parte un cuarto, guardar y seguir, y sin el módulo (o en "Preguntan todo" sin salas)
 * el mismo stateHash.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "./sim";
import { Tile } from "./map";
import { registerSystems } from "./systems";
import { cavaOf } from "./systems/cava";
import { salasOf, SALAS_BLOB } from "./systems/salas";
import { obrasOf } from "./systems/obras";
import { autonomiaOf } from "./systems/autonomia";
import { construirOf } from "./systems/construir";
import { vistaOf, OBJ_SALA, OBJ_TUMBA } from "./systems/vista";
import { SKILL_ARTESANIA, NUM_SKILLS, JOB_TALLAR_PIEZA } from "./systems/worktypes";
import { stateHash } from "./hash";
import { saveSim, loadSim } from "./save";
import { Mat } from "./materials";
import { TICKS_PER_DAY, TICKS_PER_SEASON } from "./calendar";
import { generateWorld, suggestSites, siteAt } from "./world";
import { THOUGHT_INDEX } from "./people/data";
import { MAX_THOUGHTS } from "./people/people";
import { SalaTipo } from "../content/cava";
import { Autonomia, CuartoFn, Tramo } from "../content/obras";
import { Forma, FORMA_ASIENTO, FORMA_LAMPARA, Grado, comparaPieza, escalonDe, mejorEscalon, MAT_PIEDRA, MAT_MADERA } from "../content/formas";
import { EQUIPO, PIEZAS_POR_SALA } from "../content/salas";
import { bloquesConocidos } from "./marco/remapeo-bloques";

const run = (sim: Sim, n: number) => {
  for (let i = 0; i < n; i++) sim.step();
};

function partidaNueva(seed: number, opts: Parameters<typeof registerSystems>[1] = {}) {
  const w = generateWorld(seed);
  const sg = suggestSites(w)[0];
  const sim = new Sim({ w: 128, h: 128, d: 10, colonists: 7, seed, site: siteAt(w, sg.x, sg.y) });
  registerSystems(sim, opts);
  return sim;
}

function conPensamiento(sim: Sim, id: string): number {
  const thT = (sim.people as unknown as { thT: Uint16Array; thUntil: Int32Array }).thT;
  const until = (sim.people as unknown as { thUntil: Int32Array }).thUntil;
  const t = THOUGHT_INDEX.get(id)! + 1;
  let n = 0;
  for (let a = 0; a < sim.agents.count; a++) {
    const pid = sim.agents.nameId[a];
    for (let k = pid * MAX_THOUGHTS; k < (pid + 1) * MAX_THOUGHTS; k++)
      if (thT[k] === t && until[k] > sim.tick) {
        n++;
        break;
      }
  }
  return n;
}

/** La partida de la semilla 5 ("Lo básico solos"): el comedor sale el día 7 y se equipa en pocos días. */
function equipada(): Sim {
  const sim = partidaNueva(5);
  run(sim, 12 * TICKS_PER_DAY);
  return sim;
}

describe("salas equipadas, parte 1: el comedor con mesa", () => {
  it("datos: el comparador (escalón primero, grado después), los escalones y el equipo corto del comedor", () => {
    expect(comparaPieza({ esc: 1, g: Grado.Tosco }, { esc: 0, g: Grado.Maestro })).toBeGreaterThan(0);
    expect(comparaPieza({ esc: 0, g: Grado.Bueno }, { esc: 0, g: Grado.Tosco })).toBeGreaterThan(0);
    expect(comparaPieza({ esc: 0, g: Grado.Comun }, { esc: 0, g: Grado.Comun })).toBe(0);
    expect(escalonDe(Forma.Mesa, MAT_PIEDRA)).toBe(0);
    expect(escalonDe(Forma.Mesa, MAT_MADERA)).toBe(1);
    expect(mejorEscalon(Forma.Mesa, () => false)).toBe(0);
    expect(mejorEscalon(Forma.Mesa, (k) => k === "muebles_madera")).toBe(1);
    const eq = EQUIPO[SalaTipo.Comedor]!;
    expect(eq.map((d) => d.f)).toEqual([Forma.Mesa, FORMA_LAMPARA, FORMA_ASIENTO]);
    expect(eq.reduce((s, d) => s + d.n, 0)).toBe(PIEZAS_POR_SALA);
    expect(eq.reduce((s, d) => s + d.n * d.piedra, 0)).toBe(5);
  });

  it("«Preguntan todo» sin salas: el mismo stateHash con y sin el módulo, y sin bloque", () => {
    const a = partidaNueva(5),
      b = partidaNueva(5, { salas: false });
    for (const s of [a, b]) s.apply({ type: "autonomia", nivel: Autonomia.Preguntan });
    run(a, 5 * TICKS_PER_DAY);
    run(b, 5 * TICKS_PER_DAY);
    expect(cavaOf(a)!.hechas(SalaTipo.Comedor).length).toBe(0);
    expect(stateHash(a)).toBe(stateHash(b));
    expect(a.saveHooks.has(SALAS_BLOB)).toBe(false);
  }, 120_000);

  it("reconoce el comedor cavado por su tipo y sus celdas, lo equipa con piedra que sobra y la sala queda cuidada", () => {
    const sim = equipada();
    const cv = cavaOf(sim)!;
    const sa = salasOf(sim)!;
    const ob = obrasOf(sim)!;
    const com = cv.hechas(SalaTipo.Comedor)[0];
    expect(com).toBeTruthy();
    expect(ob.funcion(com.celdas[2])).toBe(CuartoFn.Comedor);
    const ps = sa.piezasDe(com.id);
    expect(ps.length).toBe(PIEZAS_POR_SALA);
    expect(ps.map((p) => p.f).sort((x, y) => x - y)).toEqual([Forma.Mesa, FORMA_ASIENTO, FORMA_ASIENTO, FORMA_LAMPARA].sort((x, y) => x - y));
    // Cada pieza es un objeto de la sala, fuera de la puerta, en una casilla distinta, con su escalón y su grado.
    const vi = vistaOf(sim)!;
    const pos = new Set<number>();
    for (const p of ps) {
      expect(com.celdas.slice(1)).toContain(p.pos);
      expect(vi.objetoEn(p.pos)?.t).toBe(OBJ_SALA);
      expect(p.esc).toBe(0);
      pos.add(p.pos);
      expect(vi.tarjetaEn(p.pos)!.texto).toMatch(/de /);
    }
    expect(pos.size).toBe(ps.length);
    // El confort reemplaza a la calidad (con sus nombres): completo y al día, cuidado.
    const q = ob.calidad(com.celdas[2])!;
    expect(q.tramo).toBeGreaterThanOrEqual(Tramo.Cuidado);
    expect(q.causas.join(" ")).toMatch(/equipo: 4 de 4/);
    // La reserva no se tocó.
    expect(sim.stock.stone).toBeGreaterThanOrEqual(10);
    // La tarjeta: Tiene, Le falta para digno, Da.
    const inf = cv.info(com.celdas[2])!;
    expect(inf.sala!.tiene.length).toBe(4);
    expect(inf.sala!.da).toMatch(/\+1|\+3/);
    if (q.tramo < Tramo.Digno) expect(inf.sala!.falta.length).toBeGreaterThan(0);
    // Al comer en el comedor cuidado: +1 (sobre el +3 de siempre).
    run(sim, 2 * TICKS_PER_DAY);
    expect(conPensamiento(sim, "comio_a_la_mesa") + conPensamiento(sim, "comio_en_sala_digna")).toBeGreaterThan(0);
    // Sin el módulo, la misma partida no sabe que es un comedor.
    const off = partidaNueva(5, { salas: false });
    run(off, 12 * TICKS_PER_DAY);
    const comOff = cavaOf(off)!.hechas(SalaTipo.Comedor)[0];
    expect(obrasOf(off)!.funcion(comOff.celdas[2])).not.toBe(CuartoFn.Comedor);
  }, 120_000);

  it("las molestias bajan un paso (nunca bajo pelado) y lo bello con lo completo y al día lo hace digno", () => {
    const sim = equipada();
    const cv = cavaOf(sim)!;
    const sa = salasOf(sim)!;
    const com = cv.hechas(SalaTipo.Comedor)[0];
    const base = sa.confort(com, true).tramo;
    expect(base).toBe(Tramo.Cuidado);
    // Una pieza fina hace bella la sala: digno.
    const mesa = sa.piezasDe(com.id).find((p) => p.f === Forma.Mesa)!;
    const g0 = mesa.g;
    mesa.g = Grado.Fino;
    expect(sa.confort(com, true).tramo).toBe(Tramo.Digno);
    mesa.g = g0;
    // Una tumba adentro: un paso menos.
    const libre = com.celdas.slice(2).find((c) => !vistaOf(sim)!.objetoEn(c) && sim.map.walkable(c))!;
    vistaOf(sim)!.ponerEn(OBJ_TUMBA, libre, 0);
    const c = sa.confort(com, true);
    expect(c.tramo).toBe(Tramo.Sencillo);
    expect(c.causas.join(" ")).toMatch(/tumba/);
    // Lo vacío no castiga: sin piezas es pelado y nadie piensa mal por comer ahí.
    const guard = sa.piezas;
    sa.piezas = [];
    expect(sa.confort(com, false).tramo).toBe(Tramo.Pelado);
    sa.piezas = guard;
  }, 120_000);

  it("la fila «Equipar» de «Lo que falta» dice lo que hacen, y Parar cancela la talla", () => {
    const sim = partidaNueva(5);
    const sa = salasOf(sim)!;
    let fila = null as ReturnType<NonNullable<ReturnType<typeof autonomiaOf>>["vista"]>["filas"][number] | null;
    for (let k = 0; k < 12 * 24 && !fila; k++) {
      run(sim, 50);
      if (sa.tareas.some((t) => t.k === 0)) fila = autonomiaOf(sim)!.vista().filas.find((f) => f.id === "equipar") ?? null;
    }
    expect(fila).toBeTruthy();
    expect(fila!.hacen).toMatch(/Tallan|Llevan/);
    expect(fila!.parable).toBe(true);
    sim.apply({ type: "falta", fila: "equipar", act: "parar" });
    expect(sa.tareas.filter((t) => t.k === 0).length).toBe(0);
    const n0 = sa.piezas.length + sa.tareas.length;
    run(sim, TICKS_PER_DAY);
    expect(sa.piezas.length + sa.tareas.length).toBeLessThanOrEqual(n0);
    sim.apply({ type: "falta", fila: "equipar", act: "soltar" });
    run(sim, 4 * TICKS_PER_DAY);
    expect(sa.piezas.length).toBe(PIEZAS_POR_SALA);
  }, 120_000);

  it("«Preguntan todo» pide el sí una vez por sala; «Todavía no» espera; con el sí la equipan", () => {
    const sim = partidaNueva(5);
    // Caos en tres (2026-12-25): la colonia pide sola la primera hoguera, y su carta vence en Sí y gasta la piedra que
    // sobraba para la segunda pregunta. Esta prueba mira la carta de la sala: el jugador le dice No a la hoguera desde el
    // principio (como en las otras pruebas de antes, con hogNo). Ni topes ni semilla cambian.
    obrasOf(sim)!.hogNo = 2_000_000_000;
    sim.apply({ type: "falta", fila: "equipar", act: "parar" });
    const cv = cavaOf(sim)!;
    for (let d = 0; d < 20 && !cv.hechas(SalaTipo.Comedor).length; d++) run(sim, TICKS_PER_DAY);
    expect(cv.hechas(SalaTipo.Comedor).length).toBe(1);
    sim.apply({ type: "autonomia", nivel: Autonomia.Preguntan });
    sim.apply({ type: "falta", fila: "equipar", act: "soltar" });
    const sa = salasOf(sim)!;
    for (let k = 0; k < 40 && !sa.carta; k++) run(sim, 50);
    expect(sa.carta).toBeTruthy();
    const card = sim.cards.find((c) => c.id === sa.carta![0])!;
    expect(card.title).toMatch(/Equipan el comedor/);
    expect(card.auto).toBe(1);
    // Una sola carta por sala, y nada se talla sin el sí.
    run(sim, 200);
    expect(sim.cards.filter((c) => c.source === "salas:equipar").length).toBe(1);
    expect(sa.tareas.length).toBe(0);
    sim.apply({ type: "choose", card: card.id, option: 1 });
    expect(sa.no.size).toBe(1);
    run(sim, TICKS_PER_DAY);
    expect(sa.carta).toBeNull();
    expect(sa.tareas.length).toBe(0);
    // Pasada la estación vuelve a preguntar; con el sí, la equipan.
    run(sim, TICKS_PER_SEASON);
    for (let k = 0; k < 40 && !sa.carta; k++) run(sim, 50);
    expect(sa.carta).toBeTruthy();
    sim.apply({ type: "choose", card: sa.carta![0], option: 0 });
    run(sim, 5 * TICKS_PER_DAY);
    expect(sa.piezas.length).toBeGreaterThan(0);
  }, 180_000);

  it("desde «Hacen mucho», una vez por estación cambian la mesa tosca por una buena (vuelve la mitad de la piedra)", () => {
    const sim = equipada();
    sim.apply({ type: "autonomia", nivel: Autonomia.Mucho });
    const cv = cavaOf(sim)!;
    const sa = salasOf(sim)!;
    const com = cv.hechas(SalaTipo.Comedor)[0];
    const vi = vistaOf(sim)!;
    const mesa = sa.piezasDe(com.id).find((p) => p.f === Forma.Mesa)!;
    mesa.g = Grado.Tosco;
    const o = vi.objetoEn(mesa.pos)!;
    o.n = (o.n & ~7) | Grado.Tosco;
    // Los artesanos, de oficio.
    const skill = (sim.people as unknown as { skill: Uint8Array }).skill;
    for (let a = 0; a < sim.agents.count; a++) skill[sim.agents.nameId[a] * NUM_SKILLS + SKILL_ARTESANIA] = 16;
    sim.stock.stone += 20;
    sa.cam.clear();
    const au = autonomiaOf(sim)!;
    // Sin hambre ni nadie sin cama (lo que pide mejorar): la prueba mira el cambio, no la comida.
    au.comer = () => ({ vivos: 7, dias: 30, rinde: 9, falta: false, plantar: false, faltan: 0 });
    au.sinCama = () => 0;
    let nueva = null as (typeof sa.piezas)[number] | null;
    for (let d = 0; d < 6 && !nueva; d++) {
      run(sim, TICKS_PER_DAY);
      nueva = sa.piezasDe(com.id).find((p) => p.f === Forma.Mesa && p.id !== mesa.id) ?? null;
    }
    expect(nueva, JSON.stringify(sa.tareas)).toBeTruthy();
    expect(nueva!.g).toBeGreaterThanOrEqual(Grado.Bueno);
    expect(nueva!.pos).toBe(mesa.pos);
    expect(sa.piezas.find((p) => p.id === mesa.id)).toBeUndefined();
    expect(sa.piezasDe(com.id).length).toBe(PIEZAS_POR_SALA);
    // Una vez por estación: no vuelven a cambiar enseguida.
    expect(sa.cam.get(com.id)).toBe(Math.floor(sim.tick / TICKS_PER_SEASON));
  }, 180_000);

  it("la columna dentro de un cuarto ya no lo parte en bocas (con el módulo; sin él, como antes)", () => {
    const medir = (opts: Parameters<typeof registerSystems>[1]) => {
      const sim0 = new Sim({ w: 32, h: 32, d: 3, seed: 3, colonists: 2 });
      const m0 = sim0.map;
      for (let z = 0; z < m0.d; z++)
        for (let y = 0; y < m0.h; y++)
          for (let x = 0; x < m0.w; x++) {
            const i = m0.idx(x, y, z);
            m0.tiles[i] = z === 0 ? Tile.Open : Tile.Rock;
            if (z > 0) m0.mats[i] = Mat.Granito;
          }
      // Un cuarto de 3 × 5 con su puerta al norte y un pasillo.
      for (let y = 10; y <= 14; y++) for (let x = 10; x <= 12; x++) m0.tiles[m0.idx(x, y, 1)] = Tile.Open;
      for (let y = 5; y <= 9; y++) m0.tiles[m0.idx(11, y, 1)] = Tile.Open;
      for (let a = 0; a < sim0.agents.count; a++) sim0.agents.pos[a] = m0.idx(5 + a, 5, 0);
      const sim = loadSim(saveSim(sim0));
      registerSystems(sim, { events: { director: false, goals: false }, ...opts });
      const col = sim.map.idx(11, 12, 1);
      sim.map.setTile(col, Tile.Rock);
      construirOf(sim)!.columnas.add(col);
      const geo = (obrasOf(sim) as unknown as { geometria(p: number): { cerrado: boolean; tiles: Int32Array } }).geometria(sim.map.idx(11, 10, 1));
      return { cerrado: geo.cerrado, n: geo.tiles.length };
    };
    expect(medir({})).toEqual({ cerrado: true, n: 14 });
    expect(medir({ salas: false }).n).toBe(6);
  });

  it("guardar y seguir es igual a no guardar (con piezas puestas y tallas en marcha); el bloque está en el remapeo", () => {
    const sim = partidaNueva(5);
    const sa = salasOf(sim)!;
    // Hasta que haya una talla en marcha con piezas ya puestas.
    for (let k = 0; k < 20 * 24 && !(sa.piezas.length > 0 && sa.tareas.length > 0); k++) run(sim, 50);
    expect(sa.piezas.length).toBeGreaterThan(0);
    const b = loadSim(saveSim(sim));
    registerSystems(b, {});
    expect(stateHash(b)).toBe(stateHash(sim));
    run(sim, 2 * TICKS_PER_DAY);
    run(b, 2 * TICKS_PER_DAY);
    expect(new Uint8Array(salasOf(b)!.serialize())).toEqual(new Uint8Array(sa.serialize()));
    expect(stateHash(b)).toBe(stateHash(sim));
    expect(bloquesConocidos()).toContain(SALAS_BLOB);
    expect(JOB_TALLAR_PIEZA).toBe(156);
  }, 120_000);
});
