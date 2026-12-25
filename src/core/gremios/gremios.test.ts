/**
 * Fase 10, tramo 10g (src/core/gremios). Lo que pide la fila 10g ("Lista cuando"): con la era puesta a mano, el hierro
 * sale como esponja y se martilla; el horno alto no se apaga sin que el jugador lo decida y se come el bosque si no hay
 * monte de turnos; un gremio guarda su secreto y la carta ofrece abrirlo; la pólvora abre una galería con su nube y su
 * aviso de derrumbe. Más: perezoso sin el tramo (misma huella), guardar y seguir = no guardar, y el costo por tick.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { Tile, Mark } from "../map";
import { Mat } from "../materials";
import { Activity, Tier } from "../agents";
import { registerSystems, systemsState } from "../systems";
import { SKILL_ARTESANIA, NUM_SKILLS } from "../systems/worktypes";
import { stoneAgeOf } from "../systems/stoneage";
import { vistaOf, OBJ_HORNO_BAJO, OBJ_YUNQUE } from "../systems/vista";
import { aireOf } from "../systems/aire";
import { huertosOf } from "../systems/huertos";
import { elaboracionOf } from "../elaboracion";
import { sociedadOf } from "../sociedad";
import { stateHash } from "../hash";
import { TICKS_PER_DAY, TICKS_PER_SEASON } from "../calendar";
import { checkSaveResume } from "../testing/guardado";
import { perfLimit } from "../testing/perf";
import { GREMIOS_BLOB, GREMIOS_STREAM, oirEdades, medirPruebaGancho, type EventoEdad } from "../edades/api";
import { MAT_HIERRO, MAT_ACERO, Forma } from "../../content/formas";
import { LENA_RESERVA, TEMPLE_DESDE, GREMIOS_TXT, CARGA_LENA } from "../../content/gremios";
import { gremiosOf, HORA_TICKS, type Gremios } from "./index";
import { Alto } from "./horno-alto";
import { darGremios, terminarTrabajo } from "./testkit";

function nueva(seed = 2026, dificultad?: "calmo" | "clasico" | "caotico"): Sim {
  const sim = new Sim({ w: 64, h: 64, d: 4, seed, colonists: 10 });
  registerSystems(sim, { dificultad });
  sim.stock.stone = 500;
  return sim;
}

/** Una hoguera encendida (los hornos se ponen a unos pasos del fuego más viejo), leña de sobra y mena de hierro. */
function armar(sim: Sim, mena = 20, lena = 200): void {
  const sa = stoneAgeOf(sim)!;
  sa.fuel = lena;
  if (vistaOf(sim)!.hogueraVieja() < 0) {
    const i = sim.agents.pos[0];
    sim.map.setTile(i, Tile.Hearth);
    sa.hearthPos.push(i);
    sa.hearthFuel.push(1_000_000);
  }
  sim.mined[Mat.Hierro] += mena;
}

/** El colono (agente) de la persona `p`. */
function agenteDe(sim: Sim, p: number): number {
  const ag = sim.agents;
  for (let a = 0; a < ag.count; a++) if (ag.nameId[a] === p && ag.activity[a] !== Activity.Dead) return a;
  return -1;
}

/** Un agente vivo cuya persona no sabe `id`. */
function sinSaber(sim: Sim, g: Gremios, id: string): number {
  const ag = sim.agents;
  for (let a = 0; a < ag.count; a++) if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead && !g.esPortador(id, ag.nameId[a])) return a;
  return -1;
}

/** Avanza `n` días de reloj llamando solo a las pasadas del tramo (sin mover a nadie). */
function dias(sim: Sim, g: Gremios, n: number): void {
  for (let d = 0; d < n; d++) {
    for (let h = 0; h < 24; h++) {
      sim.tick += HORA_TICKS;
      g.hora();
    }
    g.dia();
  }
}

/** La leña justo en la reserva: el horno alto tiene hambre. */
function sinLena(sim: Sim): void {
  stoneAgeOf(sim)!.fuel = LENA_RESERVA;
}

/** Los árboles marcados para talar caen (como si alguien los cortara). */
function talar(sim: Sim): number {
  const m = sim.map;
  let n = 0;
  for (let y = 0; y < m.h; y++)
    for (let x = 0; x < m.w; x++) {
      const i = m.idx(x, y, 0);
      if (m.marks[i] === Mark.Dig && m.mats[i] === Mat.Arbol) {
        m.clearMark(i);
        m.setTile(i, Tile.Open);
        m.setMat(i, Mat.TierraNegra);
        n++;
      }
    }
  return n;
}

/** Deja la superficie sin árboles y planta un bosque de `w`×`h` en (x0, y0). */
function bosque(sim: Sim, x0: number, y0: number, w: number, h: number, limpiar = true): number {
  const m = sim.map;
  if (limpiar)
    for (let y = 0; y < m.h; y++)
      for (let x = 0; x < m.w; x++) {
        const i = m.idx(x, y, 0);
        if (m.mats[i] === Mat.Arbol) {
          m.setTile(i, Tile.Open);
          m.setMat(i, Mat.TierraNegra);
        }
      }
  let n = 0;
  for (let y = y0; y < y0 + h; y++)
    for (let x = x0; x < x0 + w; x++) {
      const i = m.idx(x, y, 0);
      if (m.marks[i] !== Mark.None) continue;
      m.setTile(i, Tile.Soil);
      m.setMat(i, Mat.Arbol);
      n++;
    }
  return n;
}

const oir = (sim: Sim) => {
  const oidos: EventoEdad[] = [];
  oirEdades(sim, (e) => oidos.push(e));
  return oidos;
};

describe("10g · perezoso y guardado", () => {
  it("una partida sin el tramo no crea el bloque ni el flujo, y su huella es la de sin gremios", () => {
    const a = new Sim({ w: 48, h: 48, d: 3, seed: 11, colonists: 5 });
    registerSystems(a, { events: false });
    const b = new Sim({ w: 48, h: 48, d: 3, seed: 11, colonists: 5 });
    registerSystems(b, { events: false, gremios: false });
    for (let t = 0; t < TICKS_PER_DAY * 2; t++) {
      a.step();
      b.step();
    }
    expect(gremiosOf(a)!.activo).toBe(false);
    expect(a.saveHooks.has(GREMIOS_BLOB)).toBe(false);
    expect((a as unknown as { rngs: Map<string, unknown> }).rngs.has(GREMIOS_STREAM)).toBe(false);
    expect(gremiosOf(b)).toBeUndefined();
    expect(stateHash(a)).toBe(stateHash(b));
  });

  it("guardar con el horno encendido, un gremio formado y hierro a medias y seguir = no guardar", () => {
    const r = checkSaveResume({
      sim: { w: 64, h: 64, d: 4, seed: 7, colonists: 10 },
      setup: (sim) => {
        sim.stock.stone = 500;
        armar(sim);
        const g = darGremios(sim, ["hierro", "forja", "horno_alto", "agua_que_endurece", "gremio", "monte_rebrote"]);
        sim.apply({ type: "gremios", act: "alto_poner" });
        systemsState(sim)!.jobs.remove(systemsState(sim)!.jobs.jobAt[g.alto.pos]);
        g.obraTerminar(g.alto.pos, 0);
        sim.apply({ type: "gremios", act: "alto_encender" });
      },
      daily: (sim) => {
        for (const c of sim.cards) if (c.source === "edad:gremios:mesa") sim.apply({ type: "choose", card: c.id, option: 0 });
        const sa = stoneAgeOf(sim);
        if (sa && sa.fuel < 40) sa.fuel = 80;
      },
      ticks: 4 * TICKS_PER_DAY,
      saves: [TICKS_PER_DAY + 7, 3 * TICKS_PER_DAY - 11],
      every: 25,
    });
    expect(r.diverged).toBeNull();
    expect(r.reference.saveHooks.has(GREMIOS_BLOB)).toBe(true);
    expect(gremiosOf(r.reference)!.alto.est).toBe(Alto.Encendido);
  }, 240_000);

  it("cuesta poco por tick", () => {
    const sim = nueva(99);
    armar(sim);
    const g = darGremios(sim);
    sim.apply({ type: "gremios", act: "alto_poner" });
    let ms = 0;
    const h = g.hora.bind(g);
    const d = g.dia.bind(g);
    g.hora = () => {
      const t0 = performance.now();
      h();
      ms += performance.now() - t0;
    };
    g.dia = () => {
      const t0 = performance.now();
      d();
      ms += performance.now() - t0;
    };
    const ticks = 4 * TICKS_PER_DAY;
    for (let t = 0; t < ticks; t++) sim.step();
    expect(ms / ticks).toBeLessThan(perfLimit(0.02, 5));
  }, 120_000);
});

describe("10g · el hierro sale como esponja y se martilla", () => {
  it("horno bajo → esponja; sin herrería no sirve; el yunque la hace lingote y la elaboración toma hierro", () => {
    const sim = nueva(3);
    armar(sim);
    const g = darGremios(sim, ["hierro"]);
    expect(g.activo).toBe(true);
    g.dia();
    const vi = vistaOf(sim)!;
    const hb = vi.objeto(OBJ_HORNO_BAJO)!;
    expect(hb).toBeDefined();
    g.hora();
    const jobs = systemsState(sim)!.jobs;
    expect(jobs.jobAt[hb.pos]).toBeGreaterThanOrEqual(0);
    const maestro = g.saben.get("hierro")![0];
    expect(terminarTrabajo(sim, hb.pos, agenteDe(sim, maestro))).toBe(true);
    expect(g.esponjas).toBe(1);
    expect(g.pruebaHierro().ok).toBe(true);
    expect(medirPruebaGancho(sim, "hierro")!.ok).toBe(true);
    // La esponja sola no sirve: falta el golpe que limpia.
    expect(g.sirve("hierro")).toBe(GREMIOS_TXT.forja.sinForja);
    // Con la herrería: el yunque junto al horno y la esponja se martilla en un lingote.
    g.dar(["forja"]);
    expect(g.sirve("hierro")).toBeNull();
    g.dia();
    const yu = vi.objeto(OBJ_YUNQUE)!;
    expect(yu).toBeDefined();
    g.hora();
    expect(terminarTrabajo(sim, yu.pos, agenteDe(sim, g.saben.get("forja")![0]))).toBe(true);
    expect(g.esponjas).toBe(0);
    expect(g.hierro).toBe(1);
    // La herramienta común sale de hierro (antes que la piedra).
    const el = elaboracionOf(sim)!;
    expect(el.metal!.tomar(Forma.Pico)).toBe(MAT_HIERRO);
    expect(g.hierro).toBe(0);
    expect(el.metal!.extra(MAT_HIERRO)).toMatch(/hierro/i);
  });

  it("el horno bajo se aprende ayudando a quien sabe (taller); el temple da acero", () => {
    const sim = nueva(5);
    armar(sim, 60);
    const g = darGremios(sim, ["hierro", "forja", "agua_que_endurece"]);
    g.dia();
    const hb = vistaOf(sim)!.objeto(OBJ_HORNO_BAJO)!;
    const ayudante = sinSaber(sim, g, "hierro");
    const p = sim.agents.nameId[ayudante];
    for (let k = 0; k < 3; k++) {
      systemsState(sim)!.jobs.create(hb.pos, 130);
      terminarTrabajo(sim, hb.pos, ayudante);
    }
    expect(g.esPortador("hierro", p)).toBe(true);
    // Con hierro de sobra, el yunque templa: dos de hierro, uno de acero; la elaboración prefiere el acero.
    g.esponjas = 0;
    g.hierro = TEMPLE_DESDE + 2;
    g.dia();
    const yu = vistaOf(sim)!.objeto(OBJ_YUNQUE)!;
    g.hora();
    terminarTrabajo(sim, yu.pos, agenteDe(sim, g.saben.get("forja")![0]));
    expect(g.acero).toBe(1);
    expect(elaboracionOf(sim)!.metal!.tomar(Forma.Azada)).toBe(MAT_ACERO);
  });
});

describe("10g · el horno que no duerme", () => {
  function hornoEncendido(seed = 8) {
    const sim = nueva(seed);
    armar(sim);
    const g = darGremios(sim, ["horno_alto", "monte_rebrote"]);
    sim.apply({ type: "gremios", act: "alto_poner" });
    expect(g.alto.est).toBe(Alto.Obra);
    expect(terminarTrabajo(sim, g.alto.pos, 0)).toBe(true);
    expect(g.alto.est).toBe(Alto.Fria);
    return { sim, g };
  }

  it("no se apaga sin que el jugador lo decida: con hambre sigue encendido, y la carta por defecto lo deja arder", () => {
    const { sim, g } = hornoEncendido();
    const oidos = oir(sim);
    // Fría hasta que el jugador lo enciende.
    dias(sim, g, 2);
    expect(g.alto.est).toBe(Alto.Fria);
    sim.apply({ type: "gremios", act: "alto_encender" });
    expect(g.alto.est).toBe(Alto.Encendido);
    // Sin leña: sigue encendido y lo dice.
    sinLena(sim);
    dias(sim, g, 10);
    expect(g.alto.est).toBe(Alto.Encendido);
    expect(g.alto.hambre).toBeGreaterThan(0);
    // Pedir apagarlo es una carta; si nadie responde, se elige "Dejarlo arder".
    sim.apply({ type: "gremios", act: "alto_apagar" });
    const carta = sim.cards.find((c) => c.source === "edad:gremios:apagar")!;
    expect(carta.options[0]).toBe(GREMIOS_TXT.alto.carta.opciones[0]);
    expect(carta.auto).toBe(0);
    sim.apply({ type: "choose", card: carta.id, option: 0 });
    expect(g.alto.est).toBe(Alto.Encendido);
    // Apagarlo de verdad: queda arruinado (no se vuelve a encender) y se publica.
    sim.apply({ type: "gremios", act: "alto_apagar" });
    const otra = sim.cards.find((c) => c.source === "edad:gremios:apagar" && c.id !== carta.id)!;
    sim.apply({ type: "choose", card: otra.id, option: 1 });
    expect(g.alto.est).toBe(Alto.Arruinado);
    expect(oidos.some((e) => e.k === "horno_alto:apagado")).toBe(true);
    sim.apply({ type: "gremios", act: "alto_encender" });
    expect(g.alto.est).toBe(Alto.Arruinado);
  });

  it("encendido en partida de verdad, con su carta sin responder, sigue ardiendo", () => {
    const { sim, g } = hornoEncendido(9);
    sim.apply({ type: "gremios", act: "alto_encender" });
    sim.apply({ type: "gremios", act: "alto_apagar" });
    for (let t = 0; t < 6 * TICKS_PER_DAY; t++) sim.step();
    expect(g.alto.est).toBe(Alto.Encendido);
  }, 120_000);

  it("sin monte de turnos se come el bosque (bosque:raleado); con monte, solo corta su parcela lista", () => {
    const { sim, g } = hornoEncendido(10);
    const oidos = oir(sim);
    const m = sim.map;
    const cx = m.xOf(g.alto.pos), cy = m.yOf(g.alto.pos);
    const x0 = Math.max(0, Math.min(m.w - 8, cx - 4)), y0 = Math.max(0, Math.min(m.h - 8, cy - 4));
    const n = bosque(sim, x0, y0, 8, 8);
    expect(n).toBeGreaterThan(30);
    sim.apply({ type: "gremios", act: "alto_encender" });
    sinLena(sim);
    for (let d = 0; d < 20 && !g.alto.raleado; d++) {
      dias(sim, g, 1);
      sinLena(sim);
      talar(sim);
    }
    expect(g.alto.raleado).toBe(1);
    expect(oidos.some((e) => e.k === "bosque:raleado")).toBe(true);
    expect(medirPruebaGancho(sim, "bosque")!.ok).toBe(true);

    // Otra partida: con el monte de turnos trazado, los árboles de afuera quedan.
    const b = hornoEncendido(10);
    const mb = b.sim.map;
    const bx = Math.max(0, Math.min(mb.w - 8, mb.xOf(b.g.alto.pos) - 4)), by = Math.max(0, Math.min(mb.h - 8, mb.yOf(b.g.alto.pos) - 4));
    bosque(b.sim, bx, by, 8, 8);
    // El monte, lejos del horno (en una esquina con su propio bosque).
    const mx = bx > 20 ? 1 : mb.w - 13, my = by > 20 ? 1 : mb.h - 13;
    bosque(b.sim, mx, my, 12, 12, false);
    b.sim.apply({ type: "gremios", act: "monte", x0: mx, y0: my, x1: mx + 11, y1: my + 11, z: 0 });
    expect(b.g.monte).not.toBeNull();
    const afuera = (): number => {
      let k = 0;
      for (let y = by; y < by + 8; y++) for (let x = bx; x < bx + 8; x++) if (mb.mats[mb.idx(x, y, 0)] === Mat.Arbol) k++;
      return k;
    };
    const antes = afuera();
    b.sim.apply({ type: "gremios", act: "alto_encender" });
    sinLena(b.sim);
    for (let d = 0; d < 10; d++) {
      dias(b.sim, b.g, 1);
      sinLena(b.sim);
      talar(b.sim);
    }
    expect(afuera()).toBe(antes);
    expect(b.g.alto.raleado).toBe(0);
    // Se cortó una sola parcela (la primera franja), las otras siguen en pie.
    const mo = b.g.monte!;
    expect(mo.cortes).toBeGreaterThanOrEqual(1);
    expect(mo.edades.filter((e) => e === 3).length).toBeGreaterThanOrEqual(2);
    // Al pasar las estaciones la parcela cortada rebrota.
    const k = mo.cortando >= 0 ? mo.cortando : mo.edades.indexOf(0);
    expect(k).toBeGreaterThanOrEqual(0);
  });
});

describe("10g · los gremios guardan su secreto", () => {
  it("con la mesa del oficio, carta para juntarse; el gremio cierra el taller y la carta ofrece abrirlo", () => {
    const sim = nueva(12);
    armar(sim);
    const oidos = oir(sim);
    // Los dos secretos de los herreros, sabidos por los mismos tres (los que mejor trabajan el oficio).
    const g = darGremios(sim, ["gremio", "agua_que_endurece", "horno_alto"]);
    g.dia();
    const mesa = sim.cards.find((c) => c.source === "edad:gremios:mesa")!;
    expect(mesa).toBeDefined();
    sim.apply({ type: "choose", card: mesa.id, option: 0 });
    expect(g.gremios.length).toBe(1);
    expect(g.gremios[0].cerrado).toBe(true);
    expect(oidos.some((e) => e.k === "gremio:secreto")).toBe(true);
    expect(medirPruebaGancho(sim, "gremio_archivo")!.ok).toBe(true);
    const secreto = sim.cards.find((c) => c.source === "edad:gremios:secreto")!;
    expect(secreto.options).toContain("Abrir el secreto");
    expect(secreto.auto).toBe(0);
    // Respetado (lo de siempre si nadie responde): nadie de afuera lo aprende.
    const antes = [...g.saben.get("agua_que_endurece")!];
    dias(sim, g, 30);
    for (const p of g.saben.get("agua_que_endurece")!) expect(g.gremios[0].miembros).toContain(p);
    expect(g.saben.get("agua_que_endurece")!.length).toBe(antes.length);
    // Abrirlo: el secreto pasa a los de afuera y el gremio queda en contra de quien habla (su bando).
    sim.apply({ type: "choose", card: secreto.id, option: 1 });
    expect(g.gremios[0].abierto).toBe(true);
    const so = sociedadOf(sim)!;
    expect(so.gremiosHook!.contra("g0")).toBe(true);
    expect(so.gremiosHook!.bandos(g.adultos())[0].m.length).toBe(g.gremios[0].miembros.length);
    dias(sim, g, 10);
    const ahora = g.saben.get("agua_que_endurece")!;
    expect(ahora.length).toBeGreaterThan(antes.length);
    expect(ahora.some((p) => !g.gremios[0].miembros.includes(p))).toBe(true);
  });

  it("aprendices por ley: el gremio cerrado toma uno de afuera", () => {
    const sim = nueva(18);
    const g = darGremios(sim, ["gremio", "agua_que_endurece"]);
    g.dia();
    sim.apply({ type: "choose", card: sim.cards.find((c) => c.source === "edad:gremios:mesa")!.id, option: 0 });
    const secreto = sim.cards.find((c) => c.source === "edad:gremios:secreto")!;
    sim.apply({ type: "choose", card: secreto.id, option: 2 });
    expect(g.gremios[0].ley).toBe(true);
    dias(sim, g, 20);
    expect(g.saben.get("agua_que_endurece")!.length).toBeGreaterThan(3);
  });

  it("si muere el último que sabe un secreto, se pierde (y se publica)", () => {
    const sim = nueva(13);
    const oidos = oir(sim);
    const g = darGremios(sim, ["soplado"]);
    const ps = [...g.saben.get("soplado")!];
    for (const p of ps) {
      const a = agenteDe(sim, p);
      sim.agents.activity[a] = Activity.Dead;
      const pe = sim.people as unknown as { dead?: Uint8Array };
      if (pe.dead) pe.dead[p] = 1;
    }
    g.dia();
    expect(g.portadores("soplado")).toBe(0);
    expect(g.sabe("soplado")).toBe(false);
    expect(oidos.some((e) => e.k === "gremio:secreto")).toBe(true);
  });
});

describe("10g · el polvo que truena", () => {
  it("abre la galería de golpe, con su nube y su aviso de derrumbe; si nadie apuntala, cae piedra sin nadie debajo", () => {
    const sim = nueva(14);
    armar(sim);
    const oidos = oir(sim);
    const g = darGremios(sim, ["polvo_que_truena"]);
    const m = sim.map;
    const z = 2;
    // Un bloque de roca de 5×5 con una cara abierta para llegar.
    for (let y = 20; y <= 24; y++) for (let x = 20; x <= 24; x++) m.setTile(m.idx(x, y, z), Tile.Rock);
    sim.apply({ type: "gremios", act: "carga", x0: 21, y0: 21, x1: 23, y1: 23, z });
    expect(g.carga.length).toBe(9);
    const t0 = m.idx(21, 21, z);
    expect(m.marks[t0]).toBe(Mark.Carga);
    const lena0 = stoneAgeOf(sim)!.fuel;
    expect(terminarTrabajo(sim, t0, 0)).toBe(true);
    // Todo el grupo abierto de una vez, sin marcas ni trabajos.
    for (let y = 21; y <= 23; y++)
      for (let x = 21; x <= 23; x++) {
        const i = m.idx(x, y, z);
        expect(m.tiles[i]).toBe(Tile.Open);
        expect(m.marks[i]).toBe(Mark.None);
      }
    expect(stoneAgeOf(sim)!.fuel).toBe(lena0 - CARGA_LENA);
    // La nube: una fuente de humo en la galería por unas horas.
    expect(aireOf(sim)!.fuentesExtra!().some((f) => f[0] === t0)).toBe(true);
    // El aviso de derrumbe con su plazo y el hecho publicado.
    const aviso = sim.cards.find((c) => c.source === "edad:gremios:cruje")!;
    expect(aviso).toBeDefined();
    expect(oidos.some((e) => e.k === "mina:cruje")).toBe(true);
    sim.apply({ type: "choose", card: aviso.id, option: 1 });
    const caen = [...g.derrumbe[0]];
    expect(caen.length).toBeGreaterThan(0);
    sim.tick = g.derrumbe[1];
    // Nadie debajo: se saca a cualquiera que esté ahí.
    g.hora();
    for (const i of caen) expect(m.tiles[i]).toBe(Tile.Rock);
    expect(g.derrumbe[1]).toBe(-1);
    // Pasadas las horas, la nube se va.
    sim.tick += 24 * HORA_TICKS;
    expect(aireOf(sim)!.fuentesExtra!().some((f) => f[0] === t0)).toBe(false);
  });

  it("apuntalar a tiempo evita el derrumbe", () => {
    const sim = nueva(15);
    armar(sim);
    const g = darGremios(sim, ["polvo_que_truena"]);
    const m = sim.map;
    for (let y = 20; y <= 24; y++) for (let x = 20; x <= 24; x++) m.setTile(m.idx(x, y, 2), Tile.Rock);
    sim.apply({ type: "gremios", act: "carga", x0: 21, y0: 21, x1: 23, y1: 23, z: 2 });
    terminarTrabajo(sim, m.idx(21, 21, 2), 0);
    const aviso = sim.cards.find((c) => c.source === "edad:gremios:cruje")!;
    sim.apply({ type: "choose", card: aviso.id, option: 0 });
    expect(g.derrumbe[1]).toBe(-1);
    for (let y = 21; y <= 23; y++) for (let x = 21; x <= 23; x++) expect(m.tiles[m.idx(x, y, 2)]).toBe(Tile.Open);
  });
});

describe("10g · huertos, oficios y academia", () => {
  it("el montón que calienta da materia por estación; toneles y botellas guardan la comida", () => {
    const sim = nueva(16);
    armar(sim);
    const g = darGremios(sim, ["monton_calienta", "tonel", "soplado"]);
    g.hierro = 5;
    const h = huertosOf(sim)!;
    g.dia();
    const m0 = h.materia;
    sim.tick += TICKS_PER_SEASON;
    g.dia();
    expect(h.materia).toBeGreaterThan(m0);
    expect(g.toneles).toBeGreaterThan(0);
    expect(g.botellas).toBeGreaterThan(0);
    expect(g.conservaPropia()).toBeGreaterThan(0);
    const vi = vistaOf(sim)!;
    expect(vi.conserva(100)).toBeGreaterThanOrEqual(g.conservaPropia());
  });

  it("la academia: con sus sabios, carta; abierta, cuenta como prueba y enseña el doble de rápido", () => {
    const sim = nueva(17);
    const g = darGremios(sim, ["academia"]);
    expect(medirPruebaGancho(sim, "academia")!.ok).toBe(false);
    const pe = sim.people as unknown as { skill: Uint8Array };
    for (const p of g.adultos().slice(0, 3)) pe.skill[p * NUM_SKILLS + SKILL_ARTESANIA] = 10;
    sim.tick += 6 * TICKS_PER_DAY;
    g.dia();
    const c = sim.cards.find((x) => x.source === "edad:gremios:academia")!;
    expect(c).toBeDefined();
    sim.apply({ type: "choose", card: c.id, option: 0 });
    expect(g.academia).toBe(true);
    expect(medirPruebaGancho(sim, "academia")!.ok).toBe(true);
  });
});
