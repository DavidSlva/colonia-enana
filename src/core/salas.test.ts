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
import { vistaOf, OBJ_SALA, OBJ_TUMBA, OBJ_VASIJAS, OBJ_BANCO, OBJ_REPISA } from "./systems/vista";
import { quehaceresOf } from "./systems/quehaceres";
import { enfermeriaOf } from "./enfermeria";
import { People } from "./people/people";
import { F, NUM_FACETS } from "./people/data";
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
import { Forma, FORMA_ASIENTO, FORMA_LAMPARA, FORMA_TAJO, FORMA_ANAQUEL, Grado, comparaPieza, escalonDe, mejorEscalon, MAT_PIEDRA, MAT_MADERA } from "../content/formas";
import { EQUIPO, PIEZAS_POR_SALA, ORDEN_SALAS, SUCIA_BAJO, CARACTER_SUYO, MUDA_TAMBIEN, CONSERVA_ANAQUELES } from "../content/salas";
import { TallerTipo, TallerGrado } from "../content/obras";
import { bloquesConocidos } from "./marco/remapeo-bloques";
import { saberOf } from "./saber";
import { elaboracionOf } from "./elaboracion";
import { stoneAgeOf } from "./systems/stoneage";
import { Mark } from "./map";
import { DESCUBRIMIENTOS } from "../content/saber";
import { FORMA_CAMA, MAT_ARCILLA, MAT_BRONCE, valeCambiar } from "../content/formas";
import { LENA_PIEZA, CLASES_QUE_SE_HACEN } from "../content/salas";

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

/**
 * Sin el freno de la comida: las salas se equipan con lo que sobra (decisión "Salas con hambre", 2026-12-25), así que
 * con hambre, el invierno que no alcanza o la comida bajo la meta de la recolección no empiezan otra pieza. Las pruebas
 * que miran CÓMO se equipa (las mudanzas, lo suyo, la carta) ponen a la vista la premisa de una despensa que alcanza;
 * lo que exigen no cambia. El freno lo prueban revision2 (REV2-01) y «el freno de la comida» abajo.
 */
function sinFreno(sim: Sim): void {
  salasOf(sim)!.frenada = () => false;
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
    // Parte 2: "Lo básico solos" equipa también el dormitorio (en la semilla 5 se abre antes que el comedor y se equipa
    // primero). Lo de antes se pide igual: cuatro piezas puestas como mínimo, y el comedor completo, la última en camino.
    expect(sa.piezas.length).toBeGreaterThanOrEqual(PIEZAS_POR_SALA);
    const com = cavaOf(sim)!.hechas(SalaTipo.Comedor)[0];
    expect(sa.piezasDe(com.id).length + sa.tareas.filter((t) => t.k === 1 && t.sala === com.id).length).toBe(PIEZAS_POR_SALA);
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
    const comId = sa.carta![1];
    sim.apply({ type: "choose", card: card.id, option: 1 });
    expect(sa.no.size).toBe(1);
    // Parte 2: una carta por sala; si sale la de otra sala (el dormitorio), también "Todavía no".
    const noAOtras = () => {
      if (sa.carta && sa.carta[1] !== comId) sim.apply({ type: "choose", card: sa.carta[0], option: 1 });
    };
    for (let k = 0; k < 24; k++) {
      run(sim, 50);
      noAOtras();
    }
    expect(sa.carta?.[1] ?? -1).not.toBe(comId);
    expect(sa.tareas.length).toBe(0);
    // Pasada la estación vuelve a preguntar; con el sí, la equipan.
    run(sim, TICKS_PER_SEASON);
    for (let k = 0; k < 80 && !(sa.carta && sa.carta[1] === comId); k++) {
      noAOtras();
      run(sim, 50);
    }
    expect(sa.carta?.[1]).toBe(comId);
    sim.apply({ type: "choose", card: sa.carta![0], option: 0 });
    sinFreno(sim);
    run(sim, 5 * TICKS_PER_DAY);
    expect(sa.piezasDe(comId).length).toBeGreaterThan(0);
  }, 180_000);

  it("desde «Hacen mucho», una vez por estación cambian la mesa tosca por una buena (vuelve la mitad de la piedra)", () => {
    const sim = equipada();
    sim.apply({ type: "autonomia", nivel: Autonomia.Mucho });
    const cv = cavaOf(sim)!;
    const sa = salasOf(sim)!;
    const com = cv.hechas(SalaTipo.Comedor)[0];
    const vi = vistaOf(sim)!;
    const mesa = sa.piezasDe(com.id).find((p) => p.f === Forma.Mesa)!;
    // Parte 4: la vieja con historia sigue existiendo en otro lugar; su casilla de antes es la de la nueva.
    const posMesa = mesa.pos;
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
    // El tick en que deciden el cambio (la tarea con `swap`): la estación que cuenta es la de esa decisión, no la del
    // final del bucle. Con el tajo, los anaqueles y las obras sin piedra hay más piezas que faltan antes (van primero)
    // y el cambio puede quedar en el último día de la estación y terminar ya en la siguiente (2026-12-25, cuidados-taller).
    let desde = -1;
    for (let d = 0; d < 6 && !nueva; d++) {
      for (let i = 0; i < TICKS_PER_DAY; i++) {
        sim.step();
        if (desde < 0) desde = sa.tareas.find((t) => t.sala === com.id && t.swap === mesa.id)?.desde ?? -1;
      }
      nueva = sa.piezasDe(com.id).find((p) => p.f === Forma.Mesa && p.id !== mesa.id) ?? null;
    }
    expect(nueva, JSON.stringify(sa.tareas)).toBeTruthy();
    expect(nueva!.g).toBeGreaterThanOrEqual(Grado.Bueno);
    expect(nueva!.pos).toBe(posMesa);
    // Parte 4 (2026-12-26): la primera mesa tiene su historia y no se desarma: sale del comedor y va a otra sala, a la
    // casa de quien la hizo, a la Gran Sala o se guarda. Cualquier otra mesa vieja se desarma como antes.
    const vieja = sa.piezas.find((p) => p.id === mesa.id);
    if (vieja) {
      expect(sa.conHistoria(vieja)).toBe(true);
      expect(vieja.sala).not.toBe(com.id);
    }
    expect(sa.piezasDe(com.id).length).toBe(PIEZAS_POR_SALA);
    // Una vez por estación: no vuelven a cambiar enseguida.
    expect(desde).toBeGreaterThanOrEqual(0);
    expect(sa.cam.get(com.id)).toBe(Math.floor(desde / TICKS_PER_SEASON));
    // Y si todavía es esa estación, la marca es la de hoy (lo que pedía antes, sin depender del borde).
    if (Math.floor(sim.tick / TICKS_PER_SEASON) === Math.floor(desde / TICKS_PER_SEASON)) expect(sa.cam.get(com.id)).toBe(Math.floor(sim.tick / TICKS_PER_SEASON));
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

describe("salas equipadas, parte 2: las otras cuatro salas", () => {
  /** Lo básico: el comedor y el dormitorio de la semilla 5, equipados. */
  function basico(dias = 20): Sim {
    const sim = partidaNueva(5);
    run(sim, dias * TICKS_PER_DAY);
    return sim;
  }

  // Taller y despensa completos (2026-12-25): cambió el diseño, no lo que se exige del resto. El taller talla un tajo (2
  // piedras) en vez de esperar el banco pulido y la despensa tiene dos anaqueles (1 piedra cada uno) en vez de esperar
  // las vasijas: 14 piedras para las cinco salas (antes 10); las vasijas se siguen mudando a la despensa.
  it("datos: el equipo de las cinco salas (como mucho cuatro, 14 piedras), el orden y lo que se muda", () => {
    let piedra = 0;
    for (const t of [SalaTipo.Comedor, SalaTipo.Dormir, SalaTipo.Taller, SalaTipo.Curar, SalaTipo.Despensa]) {
      const eq = EQUIPO[t]!;
      expect(eq.length).toBeGreaterThan(0);
      expect(eq.reduce((n, d) => n + d.n, 0)).toBeLessThanOrEqual(PIEZAS_POR_SALA);
      piedra += eq.reduce((n, d) => n + d.n * d.piedra, 0);
    }
    expect(piedra).toBe(14);
    expect(EQUIPO[SalaTipo.Dormir]!.map((d) => d.f)).toEqual([FORMA_LAMPARA, Forma.Arcon]);
    expect(EQUIPO[SalaTipo.Despensa]!.map((d) => d.f)).toEqual([FORMA_ANAQUEL]);
    expect(MUDA_TAMBIEN[SalaTipo.Despensa]).toContain(OBJ_VASIJAS);
    expect(EQUIPO[SalaTipo.Taller]!.find((d) => d.f === FORMA_TAJO)?.tambien).toBe(OBJ_BANCO);
    expect(EQUIPO[SalaTipo.Curar]!.some((d) => d.cama)).toBe(true);
    expect(ORDEN_SALAS.slice(0, 2)).toEqual([SalaTipo.Comedor, SalaTipo.Dormir]);
  });

  it("«Lo básico solos» equipa el comedor y después el dormitorio (lámpara y arcón de piedra); el taller no", () => {
    const sim = basico();
    const cv = cavaOf(sim)!;
    const sa = salasOf(sim)!;
    const com = cv.hechas(SalaTipo.Comedor)[0];
    const dorm = cv.hechas(SalaTipo.Dormir).find((s) => sa.piezasDe(s.id).length > 0);
    expect(sa.piezasDe(com.id).length).toBe(PIEZAS_POR_SALA);
    expect(dorm).toBeTruthy();
    const ps = sa.piezasDe(dorm!.id);
    expect(ps.map((p) => p.f).sort((a, b) => a - b)).toEqual([Forma.Arcon, FORMA_LAMPARA].sort((a, b) => a - b));
    // Ninguna pieza sobre una cama; la tarjeta del dormitorio.
    const ob = obrasOf(sim)!;
    for (const p of ps) expect(ob.obraAt(p.pos)).toBeFalsy();
    const inf = dorm!.celdas.map((c) => cv.info(c)?.sala).find((x) => x)!;
    expect(inf.nombre).toBe("cuidado");
    expect(inf.da).toMatch(/\+2/);
    // Lo básico no equipa el taller.
    for (const s of cv.hechas(SalaTipo.Taller)) expect(sa.piezasDe(s.id).length).toBe(0);
  }, 180_000);

  it("el despertar: +2 en un dormitorio cuidado, +5 en uno digno, la mejor sala del día; lo vacío no castiga", () => {
    const sim = basico();
    const cv = cavaOf(sim)!;
    const sa = salasOf(sim)!;
    const dorm = cv.hechas(SalaTipo.Dormir).find((s) => sa.piezasDe(s.id).length >= 2)!;
    const cama = dorm.celdas[1]; // una casilla del dormitorio (el gancho mira la sala de la cama)
    const pid = sim.agents.nameId[0];
    const tiene = (id: string) => {
      const thT = (sim.people as unknown as { thT: Uint16Array; thUntil: Int32Array }).thT;
      const until = (sim.people as unknown as { thUntil: Int32Array }).thUntil;
      const t = THOUGHT_INDEX.get(id)! + 1;
      for (let k = pid * MAX_THOUGHTS; k < (pid + 1) * MAX_THOUGHTS; k++) if (thT[k] === t && until[k] > sim.tick) return true;
      return false;
    };
    const olvidar = (id: string) => (sim.people as People).olvidarThought(pid, id);
    for (const id of ["desperto_en_cuarto_cuidado", "lugar_hermoso", "lugar_feo", "comio_a_la_mesa"]) olvidar(id);
    sa.me.clear();
    expect(sa.confort(dorm, false).tramo).toBe(Tramo.Cuidado);
    expect(sa.despertar(pid, cama)).toBe(true);
    expect(tiene("desperto_en_cuarto_cuidado")).toBe(true);
    // Digno (una pieza fina): el +5 de siempre reemplaza al +2 del mismo día.
    const p = sa.piezasDe(dorm.id)[0];
    const g0 = p.g;
    p.g = Grado.Fino;
    expect(sa.despertar(pid, cama)).toBe(true);
    expect(tiene("lugar_hermoso")).toBe(true);
    expect(tiene("desperto_en_cuarto_cuidado")).toBe(false);
    p.g = g0;
    // Lo vacío no castiga: sin piezas es pelado y nadie despierta pensando mal.
    olvidar("lugar_hermoso");
    sa.me.clear();
    const guard = sa.piezas;
    sa.piezas = guard.filter((x) => x.sala !== dorm.id);
    expect(sa.confort(dorm, false).tramo).toBe(Tramo.Pelado);
    sa.despertar(pid, cama);
    expect(tiene("lugar_feo")).toBe(false);
    expect(tiene("lugar_hermoso") || tiene("desperto_en_cuarto_cuidado")).toBe(false);
    sa.piezas = guard;
    // Una casilla que no es de un dormitorio: lo de siempre.
    const com = cv.hechas(SalaTipo.Comedor)[0];
    expect(sa.despertar(pid, com.celdas[1])).toBe(false);
  }, 180_000);

  it("la suciedad baja un paso (barrer sirve): la limpieza de los quehaceres", () => {
    const sim = basico();
    sim.apply({ type: "autonomia", nivel: Autonomia.Mucho });
    const cv = cavaOf(sim)!;
    const sa = salasOf(sim)!;
    const q = quehaceresOf(sim)!;
    const com = cv.hechas(SalaTipo.Comedor)[0];
    const tiles = com.celdas.slice(1).filter((c) => sim.map.walkable(c));
    q.polvo.clear();
    const base = sa.confort(com, true).tramo;
    expect(base).toBeGreaterThanOrEqual(Tramo.Cuidado);
    for (const c of tiles) q.polvo.set(c, 30);
    expect(q.limpieza(tiles)).toBeLessThan(SUCIA_BAJO);
    const c = sa.confort(com, true);
    expect(c.tramo).toBe(base - 1);
    expect(c.causas.join(" ")).toMatch(/sucio/);
    q.polvo.clear();
    expect(sa.confort(com, true).tramo).toBe(base);
  }, 180_000);

  it("«Hacen mucho»: lo que quedó afuera se muda a su sala (las vasijas a la despensa) y la lámpara alumbra", () => {
    const sim = basico(12);
    sim.apply({ type: "autonomia", nivel: Autonomia.Mucho });
    const cv = cavaOf(sim)!;
    const sa = salasOf(sim)!;
    const vi = vistaOf(sim)!;
    for (let d = 0; d < 30 && !cv.hechas(SalaTipo.Despensa).length; d++) run(sim, TICKS_PER_DAY);
    const desp = cv.hechas(SalaTipo.Despensa)[0];
    expect(desp).toBeTruthy();
    // Unas vasijas junto al fuego, fuera de la despensa.
    let v = vi.objeto(OBJ_VASIJAS);
    if (!v) {
      const z = sim.map.zOf(desp.celdas[0]);
      for (let i = 0; i < sim.map.size && !v; i++)
        if (sim.map.zOf(i) === z && sim.map.walkable(i) && cv.hechaEn(i)?.t !== SalaTipo.Despensa && !obrasOf(sim)!.obraAt(i)) v = vi.ponerEn(OBJ_VASIJAS, i, 2) ?? undefined;
    }
    expect(v).toBeTruthy();
    if (!v) return;
    expect(cv.hechaEn(v.pos)?.t).not.toBe(SalaTipo.Despensa);
    sim.stock.stone += 10;
    sinFreno(sim);
    let dentro = false;
    for (let k = 0; k < 10 * 24 && !dentro; k++) {
      run(sim, 50);
      dentro = cv.hechaEn(vi.objeto(OBJ_VASIJAS)!.pos)?.t === SalaTipo.Despensa;
    }
    expect(dentro).toBe(true);
    // Taller y despensa completos: la despensa queda cuidada con sus dos anaqueles (las vasijas se mudan, no bastan).
    for (let k = 0; k < 10 * 24 && sa.piezasDe(desp.id).filter((p) => p.f === FORMA_ANAQUEL).length < 2; k++) run(sim, 50);
    expect(sa.piezasDe(desp.id).filter((p) => p.f === FORMA_ANAQUEL).length).toBe(2);
    expect(cv.hechaEn(vi.objeto(OBJ_VASIJAS)!.pos)?.t).toBe(SalaTipo.Despensa);
    quehaceresOf(sim)?.polvo.clear(); // el polvo de la cava baja un paso (otra prueba)
    expect(sa.confort(desp, false).tramo, sa.confort(desp, true).causas.join(" | ")).toBeGreaterThanOrEqual(Tramo.Cuidado);
    // La lámpara de una sala cuenta como luz (obras y enfermería la leen por el gancho).
    const lamp = sa.piezas.find((p) => p.f === FORMA_LAMPARA)!;
    expect(sa.luzEn([lamp.pos])).toBe(true);
    expect(enfermeriaOf(sim)?.luzHook?.(Int32Array.of(lamp.pos))).toBe(true);
  }, 240_000);

  it("«Máxima libertad»: alguien con carácter agrega a su dormitorio un arcón tallado a su gusto", () => {
    const sim = basico();
    sim.apply({ type: "autonomia", nivel: Autonomia.Libertad });
    const cv = cavaOf(sim)!;
    const sa = salasOf(sim)!;
    const ob = obrasOf(sim)!;
    const pe = sim.people as People;
    // Quien duerme en un dormitorio completo, soñador.
    let quien = -1;
    for (let a = 0; a < sim.agents.count && quien < 0; a++) {
      const s = cv.hechaEn(ob.puestoDe(a));
      if (s && s.t === SalaTipo.Dormir && sa.piezasDe(s.id).length >= 2) quien = a;
    }
    expect(quien).toBeGreaterThanOrEqual(0);
    const pid = sim.agents.nameId[quien];
    for (let p = 0; p < pe.facet.length / NUM_FACETS; p++) pe.facet[p * NUM_FACETS + F.imaginacion] = 20;
    pe.facet[pid * NUM_FACETS + F.imaginacion] = 95;
    sim.stock.stone += 10;
    sinFreno(sim);
    const au = autonomiaOf(sim)!;
    au.comer = () => ({ vivos: 7, dias: 30, rinde: 9, falta: false, plantar: false, faltan: 0 });
    au.sinCama = () => 0;
    let suyo = null as (typeof sa.piezas)[number] | null;
    for (let d = 0; d < 20 && !suyo; d++) {
      run(sim, TICKS_PER_DAY);
      suyo = sa.piezas.find((p) => p.suyo >= 0) ?? null;
    }
    expect(suyo, JSON.stringify(sa.tareas)).toBeTruthy();
    // Es de alguien con carácter (el soñador o alguien que llegó después con imaginación alta). Lo empieza él; si lo
    // deja (hambre, sueño), otro lo termina y la tarjeta dice quién lo hizo.
    expect(suyo!.suyo === pid || pe.facet[suyo!.suyo * NUM_FACETS + F.imaginacion] >= CARACTER_SUYO).toBe(true);
    expect(suyo!.autor).toBeGreaterThanOrEqual(0);
    expect(suyo!.f).toBe(Forma.Arcon);
    expect(cv.hechaEn(suyo!.pos)?.t).toBe(SalaTipo.Dormir);
    // Es de más: no cuenta para el equipo, y la tarjeta lo dice.
    const s = cv.hechaEn(suyo!.pos)!;
    const inf = s.celdas.map((c) => cv.info(c)?.sala).find((x) => x);
    expect(inf!.tiene.join(" ")).toMatch(/a gusto de/);
  }, 240_000);

  it("guardar y seguir en «Hacen mucho» (mudanzas y salas nuevas); el bloque de formato 1 carga", () => {
    const sim = basico(12);
    sim.apply({ type: "autonomia", nivel: Autonomia.Mucho });
    const sa = salasOf(sim)!;
    for (let k = 0; k < 20 * 24 && !(sa.tareas.length > 0 && sa.piezas.length > 4); k++) run(sim, 50);
    const b = loadSim(saveSim(sim));
    registerSystems(b, {});
    expect(stateHash(b)).toBe(stateHash(sim));
    run(sim, 3 * TICKS_PER_DAY);
    run(b, 3 * TICKS_PER_DAY);
    expect(stateHash(b)).toBe(stateHash(sim));
    // Un bloque de la parte 1 (FORMAT 1, filas sin "suyo") carga: lo suyo queda en −1.
    const v1 = { v: 1, n: 3, h: 1, pz: [[1, 7, Forma.Mesa, MAT_PIEDRA, 2, 0, 0, 10, 123]], tr: [[0, 7, FORMA_LAMPARA, 456, -1, 100, -1, 0, 0, -1, 0]] };
    const c = partidaNueva(5);
    const sc = salasOf(c)!;
    sc.restore(new TextEncoder().encode(JSON.stringify(v1)).buffer as ArrayBuffer);
    expect(sc.piezas[0].suyo).toBe(-1);
    expect(sc.tareas[0].suyo).toBe(-1);
  }, 240_000);
});

describe("salas con hambre: primero la comida", () => {
  it("el freno de la comida: con la despensa vacía no empiezan otra pieza ni otra mudanza; sin el freno, sí", () => {
    const sim = partidaNueva(5);
    const cv = cavaOf(sim)!;
    const sa = salasOf(sim)!;
    // Desde que abren el comedor (vacío), sin comida y con piedra de sobra.
    for (let k = 0; k < 12 * 24 && !cv.hechas(SalaTipo.Comedor).length; k++) run(sim, 50);
    const com = cv.hechas(SalaTipo.Comedor)[0];
    expect(com).toBeTruthy();
    expect(sa.piezasDe(com.id).length).toBe(0);
    const antes = sa.tareas.length;
    let nuevas = 0;
    for (let k = 0; k < 2 * 24; k++) {
      sim.stock.stone = Math.max(sim.stock.stone, 60);
      for (let t = 0; t < 50; t++) {
        sim.stock.food = 0;
        sim.step();
      }
      sim.stock.food = 0;
      expect(sa.frenada()).toBe(true);
      nuevas = Math.max(nuevas, sa.tareas.length - antes);
    }
    expect(nuevas).toBe(0);
    expect(sa.piezasDe(com.id).length).toBe(0);
    // La misma partida sin el freno (y la despensa que se llena de nuevo) vuelve a equipar: lo que paraba era el freno.
    sinFreno(sim);
    sim.stock.food = 60;
    let empezo = false;
    for (let k = 0; k < 3 * 24 && !empezo; k++) {
      sim.stock.stone = Math.max(sim.stock.stone, 60);
      run(sim, 50);
      empezo = sa.tareas.length > antes;
    }
    expect(empezo).toBe(true);
  }, 180_000);
});

describe("taller y despensa completos (2026-12-25)", () => {
  it("«Hacen mucho»: el taller talla su tajo (es la pieza del taller) y la despensa sus anaqueles (conservan); guardar y seguir", () => {
    const w = generateWorld(5);
    const sg = suggestSites(w)[0];
    const sim = new Sim({ w: 128, h: 128, d: 10, colonists: 7, seed: 5, site: siteAt(w, sg.x, sg.y) });
    registerSystems(sim, {});
    run(sim, 12 * TICKS_PER_DAY);
    sim.apply({ type: "autonomia", nivel: Autonomia.Mucho });
    const cv = cavaOf(sim)!;
    const sa = salasOf(sim)!;
    const ob = obrasOf(sim)!;
    const vi = vistaOf(sim)!;
    sinFreno(sim);
    const tajo = () => sa.piezas.find((p) => p.f === FORMA_TAJO);
    const anaqueles = () => sa.piezas.filter((p) => p.f === FORMA_ANAQUEL).length;
    for (let k = 0; k < 50 * 24 && !(tajo() && anaqueles() >= 2); k++) {
      sim.stock.stone = Math.max(sim.stock.stone, 40);
      run(sim, 50);
    }
    const tj = tajo();
    expect(tj, "el tajo del taller").toBeTruthy();
    expect(anaqueles()).toBe(2);
    // Guardar y seguir con tajos y anaqueles puestos (antes de mirar: limpiar el polvo a mano no es del juego).
    const b = loadSim(saveSim(sim));
    registerSystems(b, {});
    sinFreno(b);
    expect(stateHash(b)).toBe(stateHash(sim));
    run(sim, 2 * TICKS_PER_DAY);
    run(b, 2 * TICKS_PER_DAY);
    expect(stateHash(b)).toBe(stateHash(sim));
    const tl = cv.hechaEn(tj!.pos)!;
    expect(tl.t).toBe(SalaTipo.Taller);
    // El tajo es la pieza del taller deducido (no un banco: el banco pulido se sigue pidiendo por su carta).
    expect(ob.tajoHook?.(Int32Array.of(tj!.pos))).toBe(true);
    const tt = ob.tallerDeOficio(TallerTipo.Tallado);
    if (tt && cv.hechaEn(tt.pos)?.id === tl.id) {
      expect(tt.pieza).toBe(true);
      expect(tt.banco).toBe(false);
      expect(tt.grado).toBeGreaterThanOrEqual(TallerGrado.Taller);
    }
    // La tarjeta del taller nombra el tajo; con la repisa (llega con el rincón) queda cuidado.
    expect(sa.tarjeta(tl)!.tiene.join(" ")).toMatch(/tajo/);
    if (vi.objs.some((o) => o.t === OBJ_REPISA && tl.celdas.includes(o.pos))) {
      quehaceresOf(sim)?.polvo.clear();
      expect(sa.confort(tl, false).tramo, sa.confort(tl, true).causas.join(" | ")).toBeGreaterThanOrEqual(Tramo.Cuidado);
    }
    // La despensa cuidada conserva: su gancho suma CONSERVA_ANAQUELES a lo que deja de pudrirse.
    const desp = cv.hechas(SalaTipo.Despensa)[0];
    quehaceresOf(sim)?.polvo.clear();
    expect(sa.confort(desp, false).tramo, sa.confort(desp, true).causas.join(" | ")).toBeGreaterThanOrEqual(Tramo.Cuidado);
    expect(sa.conservaSala()).toBe(CONSERVA_ANAQUELES);
    const con = vi.conserva(0);
    const gancho = vi.conservaSalaHook;
    vi.conservaSalaHook = null;
    expect(con - vi.conserva(0)).toBe(CONSERVA_ANAQUELES);
    vi.conservaSalaHook = gancho;
  }, 300_000);

  it("el banco pulido que ya está en el taller vale por el tajo (no tallan otro) y la tarjeta lo nombra", () => {
    const w = generateWorld(5);
    const sg = suggestSites(w)[0];
    const sim = new Sim({ w: 128, h: 128, d: 10, colonists: 7, seed: 5, site: siteAt(w, sg.x, sg.y) });
    registerSystems(sim, {});
    run(sim, 12 * TICKS_PER_DAY);
    sim.apply({ type: "autonomia", nivel: Autonomia.Mucho });
    const cv = cavaOf(sim)!;
    const sa = salasOf(sim)!;
    const vi = vistaOf(sim)!;
    for (let d = 0; d < 40 && !cv.hechas(SalaTipo.Taller).length; d++) run(sim, TICKS_PER_DAY);
    const tl = cv.hechas(SalaTipo.Taller)[0];
    expect(tl).toBeTruthy();
    const faltan = () => (sa as unknown as { faltanDe(s: unknown): number[] }).faltanDe(tl);
    // Parar la fila cancela las tallas en marcha: lo que falta se mira sin el tajo a medio hacer.
    sa.pararFila(true);
    if (!sa.piezasDe(tl.id).some((p) => p.f === FORMA_TAJO)) {
      expect(faltan()).toContain(FORMA_TAJO);
      const libre = sa.destino(tl, -1);
      expect(libre).toBeGreaterThanOrEqual(0);
      expect(vi.ponerEn(OBJ_BANCO, libre, 2)).toBeTruthy();
      expect(faltan()).not.toContain(FORMA_TAJO);
    }
    expect(sa.tarjeta(tl)!.tiene.join(" ")).toMatch(/banco de trabajo|tajo/);
  }, 240_000);
});

/** La colonia sabe de verdad estos descubrimientos (todos sus vivos), como si los hubiera descubierto: se guarda. */
function saben(sim: Sim, ids: string[]): void {
  const sb = saberOf(sim)!;
  for (const id of ids) {
    const d = DESCUBRIMIENTOS.findIndex((x) => x.id === id);
    expect(d, id).toBeGreaterThanOrEqual(0);
    for (let a = 0; a < sim.agents.count; a++) sb.darSaber(sim.agents.nameId[a], d);
  }
}

describe("salas equipadas, parte 3: mejorar hasta el Asentamiento (2026-12-25)", () => {
  it("datos: la lámpara de barro cocido, la cama de madera, lo que vale cambiar y la leña de cada pieza", () => {
    expect(escalonDe(FORMA_LAMPARA, MAT_ARCILLA)).toBe(1);
    expect(mejorEscalon(FORMA_LAMPARA, (k) => k === "vasijas")).toBe(1);
    expect(escalonDe(FORMA_CAMA, MAT_MADERA)).toBe(1);
    expect(mejorEscalon(FORMA_CAMA, (k) => k === "muebles_madera")).toBe(1);
    expect(CLASES_QUE_SE_HACEN).toEqual(expect.arrayContaining(["piedra", "madera", "arcilla"]));
    // Un escalón más vale siempre; en el mismo escalón, dos grados (por una mejora chica no se cambia nada).
    expect(valeCambiar({ esc: 1, g: Grado.Tosco }, { esc: 0, g: Grado.Fino })).toBe(true);
    expect(valeCambiar({ esc: 0, g: Grado.Bueno }, { esc: 0, g: Grado.Tosco })).toBe(true);
    expect(valeCambiar({ esc: 0, g: Grado.Comun }, { esc: 0, g: Grado.Tosco })).toBe(false);
    expect(valeCambiar({ esc: 0, g: Grado.Maestro }, { esc: 1, g: Grado.Tosco })).toBe(false);
    // "Madera pidiendo menos leña": ninguna pieza pide más de tres.
    for (const f of [Forma.Mesa, Forma.Arcon, FORMA_ASIENTO, FORMA_ANAQUEL, FORMA_LAMPARA, FORMA_CAMA]) expect(LENA_PIEZA[f]).toBeLessThanOrEqual(3);
  });

  it("«Hacen mucho» con madera y barro: cambian la piedra por madera y barro cocido, lo viejo pasa a otra sala, camas de madera; guardar y seguir", () => {
    const sim = partidaNueva(5);
    run(sim, 12 * TICKS_PER_DAY);
    sim.apply({ type: "autonomia", nivel: Autonomia.Mucho });
    const cv = cavaOf(sim)!;
    const sa = salasOf(sim)!;
    const ob = obrasOf(sim)!;
    const sa0 = stoneAgeOf(sim)!;
    sinFreno(sim);
    const au = autonomiaOf(sim)!;
    // Sin hambre ni nadie sin cama (lo que pide mejorar): la prueba mira los cambios, no la comida.
    au.comer = () => ({ vivos: 7, dias: 30, rinde: 9, falta: false, plantar: false, faltan: 0 });
    au.sinCama = () => 0;
    const dichos: string[] = [];
    const say = sim.say.bind(sim);
    sim.say = (t: string, ...r: unknown[]) => {
      dichos.push(t);
      return (say as (t: string, ...r: unknown[]) => unknown)(t, ...r) as never;
    };
    // Primero en piedra (sin saber la madera ni el barro): el comedor y un dormitorio completos.
    const completo = (t: number) => cv.hechas(t).some((x) => sa.confort(x, false).tiene >= sa.confort(x, false).total);
    for (let k = 0; k < 40 * 24 && !(completo(SalaTipo.Comedor) && completo(SalaTipo.Dormir)); k++) {
      sim.stock.stone = Math.max(sim.stock.stone, 40);
      run(sim, 50);
    }
    expect(completo(SalaTipo.Comedor) && completo(SalaTipo.Dormir)).toBe(true);
    expect(sa.piezas.every((p) => p.mat !== MAT_MADERA && p.mat !== MAT_ARCILLA)).toBe(true);
    const com = cv.hechas(SalaTipo.Comedor)[0];
    // Para ver pasar lo viejo a otra sala: la lámpara del comedor es buena y la del dormitorio, tosca (el comedor va
    // primero; su lámpara de piedra buena, al cambiarla por una de barro, le sirve al dormitorio).
    const vi = vistaOf(sim)!;
    const grado = (p: (typeof sa.piezas)[number], g: number) => {
      p.g = g;
      const o = vi.objetoEn(p.pos)!;
      o.n = (o.n & ~7) | g;
    };
    const dor = cv.hechas(SalaTipo.Dormir).find((x) => sa.confort(x, false).tiene >= sa.confort(x, false).total)!;
    grado(sa.piezasDe(com.id).find((p) => p.f === FORMA_LAMPARA)!, Grado.Bueno);
    grado(sa.piezasDe(dor.id).find((p) => p.f === FORMA_LAMPARA)!, Grado.Tosco);
    // Lo digno envejece: al saber hacer madera y barro cocido, lo de piedra ya no está al día.
    saben(sim, ["carpinteria", "barro"]);
    expect(sa.confort(com, false).alDia).toBe(false);
    expect(sa.confort(com, true).sube + sa.tarjeta(com)!.falta.join(" ")).toMatch(/cambiar|madera|barro/);
    // Con leña y piedra de sobra y sin esperar a la estación siguiente (la prueba quita el tope de la estación: mira
    // QUÉ cambian, no cada cuánto), cambian lo que vale cambiar.
    const lamparaBarro = () => sa.piezas.find((p) => p.f === FORMA_LAMPARA && p.mat === MAT_ARCILLA);
    const mesaMadera = () => sa.piezasDe(com.id).find((p) => p.f === Forma.Mesa && p.mat === MAT_MADERA);
    const cama = () => sa.piezas.find((p) => p.f === FORMA_CAMA);
    for (let d = 0; d < 60 && !(lamparaBarro() && mesaMadera() && cama() && dichos.some((x) => /pasa a/.test(x))); d++) {
      sa.cam.clear();
      for (let k = 0; k < 24; k++) {
        sim.stock.stone = Math.max(sim.stock.stone, 40);
        sa0.fuel = Math.max(sa0.fuel, 40);
        run(sim, 50);
      }
    }
    expect(lamparaBarro(), "una lámpara de barro cocido").toBeTruthy();
    expect(mesaMadera(), "la mesa de madera del comedor").toBeTruthy();
    // La pieza de madera se ve de madera (tinte 7) y la lámpara de barro (tinte 8).
    expect(vi.objetoEn(mesaMadera()!.pos)!.n >> 8).toBe(7);
    expect(vi.objetoEn(lamparaBarro()!.pos)!.n >> 8).toBe(8);
    // La cama de madera va debajo de un jergón hecho de un dormitorio, y el dibujo lo marca (+16).
    const cm = cama();
    expect(cm, "una cama de madera").toBeTruthy();
    expect(cv.hechaEn(cm!.pos)?.t).toBe(SalaTipo.Dormir);
    expect(sa.camaMaderaEn(cm!.pos)).toBe(true);
    const lv = ob.nivel(sim.map.zOf(cm!.pos)).obras;
    let marcado = false;
    for (let k = 0; k + 3 < lv.length; k += 4) if (lv[k] === sim.map.xOf(cm!.pos) && lv[k + 1] === sim.map.yOf(cm!.pos) && lv[k + 2] & 16) marcado = true;
    expect(marcado).toBe(true);
    expect(sa.tarjeta(cv.hechaEn(cm!.pos)!)!.tiene.join(" ")).toMatch(/camas de madera/);
    // Lo viejo pasó a otra sala (decisión 6), con su línea en la barra.
    expect(dichos.some((x) => /pasa a/.test(x)), dichos.filter((x) => /Cambian/.test(x)).join(" | ")).toBe(true);
    // Nunca más de cuatro piezas por sala, ni piezas de madera de más.
    for (const s of cv.salas) expect(sa.piezasDe(s.id).length).toBeLessThanOrEqual(PIEZAS_POR_SALA);
    // Guardar y seguir es igual a no guardar (con madera, barro, camas y traslados).
    const b = loadSim(saveSim(sim));
    registerSystems(b, {});
    sinFreno(b);
    const ab = autonomiaOf(b)!;
    ab.comer = au.comer;
    ab.sinCama = au.sinCama;
    expect(stateHash(b)).toBe(stateHash(sim));
    run(sim, 3 * TICKS_PER_DAY);
    run(b, 3 * TICKS_PER_DAY);
    expect(stateHash(b)).toBe(stateHash(sim));
  }, 300_000);

  it("los cambios por estación: dos por cada 20 adultos (al menos uno) y uno por sala", () => {
    const sim = equipada();
    sim.apply({ type: "autonomia", nivel: Autonomia.Mucho });
    const sa = salasOf(sim)!;
    const cv = cavaOf(sim)!;
    const au = autonomiaOf(sim)!;
    au.comer = () => ({ vivos: 7, dias: 30, rinde: 9, falta: false, plantar: false, faltan: 0 });
    au.sinCama = () => 0;
    const est = Math.floor(sim.tick / TICKS_PER_SEASON);
    const salas = cv.salas.filter((s) => cv.estadoSala(s.id) === "hecha");
    expect(salas.length).toBeGreaterThan(0);
    // Con 7 adultos, uno por estación: si ya se cambió algo en esta estación, no se elige otro cambio.
    sa.cam.clear();
    sa.cam.set(-99, est);
    const mejorar = (sa as unknown as { mejorar(s: unknown[], a: number[]): unknown }).mejorar.bind(sa);
    const ads = (sa as unknown as { adultos(): number[] }).adultos();
    expect(ads.length).toBeLessThan(20);
    expect(mejorar(salas, ads)).toBeNull();
  }, 120_000);

  it("herramientas: desde «Hacen mucho» cada uno cambia la suya por una mejor de la repisa (escalón o dos grados); antes, no", () => {
    const sim = partidaNueva(5);
    run(sim, 2);
    const e = elaboracionOf(sim)!;
    const a = 0,
      b = 1;
    const k = e.dar(a, Forma.Pico, MAT_PIEDRA, Grado.Tosco);
    const pone = (g: number, mat = MAT_PIEDRA) => {
      const r = e.dar(b, Forma.Pico, mat, g);
      e.holder[r] = -1;
      e.mano[b] = -1;
      return r;
    };
    const comun = pone(Grado.Comun);
    // "Lo básico solos": la suya hasta que se rompa.
    e.speed(a, Mark.Dig, 100);
    expect(e.mano[a]).toBe(k);
    sim.apply({ type: "autonomia", nivel: Autonomia.Mucho });
    // Un grado no alcanza.
    e.speed(a, Mark.Dig, 100);
    expect(e.mano[a]).toBe(k);
    // Dos grados sí: la vieja vuelve a la repisa.
    const buena = pone(Grado.Bueno);
    e.speed(a, Mark.Dig, 100);
    expect(e.mano[a]).toBe(buena);
    expect(e.holder[k]).toBe(-1);
    expect(e.holder[comun]).toBe(-1);
    // Un escalón más (el metal) vale aunque sea tosca.
    const bronce = pone(Grado.Tosco, MAT_BRONCE);
    e.speed(a, Mark.Dig, 100);
    expect(e.mano[a]).toBe(bronce);
    expect(e.holder[buena]).toBe(-1);
  }, 120_000);
});
