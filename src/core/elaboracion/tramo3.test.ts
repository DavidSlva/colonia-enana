/**
 * Fase 6g, tramo 3: la mano encendida (regla 6, S6) con su punto que se dice, la obra que sale de ella, la obra del
 * arrebato como pieza con nombre (S4: el registro de piezas reemplaza a `st.artifacts`), la pérdida de una pieza con
 * nombre en la crónica, la línea del Libro de inventos y el guardado (FORMAT 3, con el 2 que carga).
 */
import { describe, expect, it } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { stoneAgeOf } from "../systems/stoneage";
import { TICKS_PER_DAY } from "../calendar";
import { saveSim, loadSim } from "../save";
import { stateHash } from "../hash";
import { sociedadOf } from "../sociedad";
import { eventsOf } from "../events";
import { NUM_SKILLS, SKILL_ARTESANIA } from "../systems/worktypes";
import { elaboracionOf, ELAB_BLOB, ELAB_FORMAT, parseElabBlob } from ".";
import { causas } from "./calidad";
import { Forma, Grado, MANO_PIEZAS, MANO_PTS, MAT_PIEDRA, NUM_PTS, PTS_MANO } from "../../content/formas";
import { checkSaveResume } from "../testing/guardado";

function chica(seed = 5, colonists = 4, events = false, mas: Parameters<typeof registerSystems>[1] = {}): Sim {
  const sim = new Sim({ w: 40, h: 40, d: 4, seed, colonists });
  registerSystems(sim, events ? { ...mas } : { events: false, ...mas });
  sim.step();
  sim.stock.stone = 80;
  const sa = stoneAgeOf(sim)!;
  sa.fuel = 30;
  sa.hide = 10;
  sa.bone = 6;
  return sim;
}

function nivel(sim: Sim, pid: number, n: number): void {
  (sim.people as unknown as { skill: Uint8Array }).skill[pid * NUM_SKILLS + SKILL_ARTESANIA] = n;
}

/** La pieza más nueva hecha por `pid`. */
function ultima(sim: Sim, pid: number): number {
  const e = elaboracionOf(sim)!;
  let k = -1;
  for (let j = 0; j < e.n; j++) if (e.autor[j] === pid && (k < 0 || e.tick[j] >= e.tick[k])) k = j;
  return k;
}

describe("la mano encendida (regla 6, S6)", () => {
  it("suma +3 en sus tres piezas, se dice en el porqué y se gasta", () => {
    const sim = chica();
    const e = elaboracionOf(sim)!;
    e.vaciar();
    const pid = sim.agents.nameId[0];
    nivel(sim, pid, 3);
    e.encender(pid);
    expect(e.manoDe(pid)).toBe(MANO_PIEZAS);
    expect(e.gear(0)?.encendida ?? e.encendida.has(pid)).toBe(true);
    expect(e.fichaTramo2(0).mano).toContain("Mano encendida");
    for (let j = 0; j < MANO_PIEZAS; j++) {
      e.completeCarve(0, sim.agents.pos[0]);
      const k = ultima(sim, pid);
      const pts = e.puntosDe(k);
      expect(pts.length).toBe(NUM_PTS);
      expect(pts[PTS_MANO]).toBe(MANO_PTS);
      // Nunca miente: si la mano está entre las dos que más sumaron, el porqué la nombra.
      if (causas(pts).suman.includes(PTS_MANO)) expect(e.piezaVista(k)!.porque).toContain("mano encendida");
    }
    expect(e.manoDe(pid)).toBe(0);
    e.completeCarve(0, sim.agents.pos[0]);
    expect(e.puntosDe(ultima(sim, pid))[PTS_MANO]).toBe(0);
  });

  it("la pieza de maestro hecha con la mano encendida es OBRA, con nombre, dueño y hecho en la crónica", () => {
    const sim = chica(7);
    const e = elaboracionOf(sim)!;
    e.vaciar();
    const pid = sim.agents.nameId[0];
    nivel(sim, pid, 20);
    e.dar(0, Forma.Percutor, MAT_PIEDRA, Grado.Maestro);
    e.encender(pid);
    e.completeCarve(0, sim.agents.pos[0]);
    const k = ultima(sim, pid);
    expect(e.grado[k]).toBe(Grado.Obra);
    expect(e.nid[k]).toBeGreaterThan(0);
    expect(e.nombres.get(e.nid[k])!.por).toBe("obra");
    expect(sociedadOf(sim)!.duenoDe(e.nid[k])).toBe(pid);
    const v = e.piezaVista(k)!;
    expect(v.porque.startsWith("Obra:")).toBe(true);
    expect(v.porque).toContain("mano encendida");
    const hechos = sim.cronica!.facts({ prefijo: "pieza:obra" } as never);
    expect(hechos.length).toBe(1);
    // Una obra en la mano brilla (A_GEAR brillo 3).
    if (e.mano[0] === k) expect(e.gear(0)!.brillo).toBe(3);
  });

  it("se enciende sola con días de buen ánimo tallando, con su momento y aviso; sin usarla, se apaga", () => {
    const sim = chica(9);
    const e = elaboracionOf(sim)!;
    const pid = sim.agents.nameId[0];
    (sim.people as unknown as { mood: (p: number) => number }).mood = () => 60;
    const priv = e as unknown as { usa: Uint16Array; manoDia(): void };
    let dias = 0;
    while (!e.manoDe(pid) && dias < 400) {
      e.ensureAgents(sim.agents.capacity);
      priv.usa[0] |= 1 << Forma.Percutor;
      priv.manoDia();
      dias++;
    }
    expect(e.manoDe(pid), `encendida en ${dias} días`).toBe(MANO_PIEZAS);
    expect(dias).toBeGreaterThanOrEqual(3);
    expect(sim.log.some((m) => m.includes("mano encendida"))).toBe(true);
    // Ocho días sin usarla: se apaga.
    for (let t = 0; t < 9 * TICKS_PER_DAY; t += 100) for (let j = 0; j < 100; j++) sim.tick++;
    priv.manoDia();
    expect(e.manoDe(pid)).toBe(0);
  });
});

describe("la obra del arrebato es una pieza con nombre (S4)", () => {
  it("queda a la vista, no cuenta en la reserva, es de su autor y dice de dónde salió; una vieja se migra una sola vez", () => {
    const sim = chica(11, 4, true);
    const e = elaboracionOf(sim)!;
    const st = eventsOf(sim)!.state;
    const pid = sim.agents.nameId[1];
    const antes = e.cuenta()[Forma.Pico];
    // Como lo hace el efecto "artefacto" del director.
    st.artifacts.push({ p: pid, t: sim.tick, n: "Brakum" });
    st.obraHook?.();
    expect(e.obrasN).toBe(1);
    const obras = e.conNombre().filter((k) => e.grado[k] === Grado.Obra);
    expect(obras.length).toBe(1);
    const k = obras[0];
    expect(e.expuesta(k)).toBe(true);
    expect(e.cuenta()[Forma.Pico]).toBe(antes);
    expect(e.nombres.get(e.nid[k])!.w).toBe("Brakum");
    expect(sociedadOf(sim)!.duenoDe(e.nid[k])).toBe(pid);
    expect(e.piezaVista(k)!.porque).toContain("arrebato");
    // Una partida guardada antes del tramo 3 (sin obrasN) migra la obra al cargar, y no la duplica al seguir.
    const o = JSON.parse(new TextDecoder().decode(new Uint8Array(e.serialize())));
    o.v = 2;
    delete o.obrasN;
    delete o.mano;
    delete o.manoDias;
    o.p = o.p.filter((r: number[]) => r[2] !== Grado.Obra).map((r: number[]) => r.slice(0, 11 + 7));
    o.px = o.px.slice(0, o.p.length);
    const back = loadSim(saveSim(sim));
    back.restoreBlobs![ELAB_BLOB] = new TextEncoder().encode(JSON.stringify(o)).buffer as ArrayBuffer;
    registerSystems(back);
    const e2 = elaboracionOf(back)!;
    expect(e2.conNombre().filter((j) => e2.grado[j] === Grado.Obra).length).toBe(1);
    const again = loadSim(saveSim(back));
    registerSystems(again);
    expect(elaboracionOf(again)!.conNombre().filter((j) => elaboracionOf(again)!.grado[j] === Grado.Obra).length).toBe(1);
    expect(stateHash(again)).toBe(stateHash(back));
  });
});

describe("crónica y Libro de inventos", () => {
  it("perder una pieza con nombre queda en la crónica; el Libro dice el primer objeto y cuántas hay", () => {
    const sim = chica(13);
    const e = elaboracionOf(sim)!;
    e.vaciar();
    const pid = sim.agents.nameId[0];
    nivel(sim, pid, 4);
    e.completeCarve(0, sim.agents.pos[0]);
    const k = ultima(sim, pid);
    expect(e.nid[k]).toBeGreaterThan(0);
    const f = e.forma[k];
    const linea = e.libroDe([f === Forma.Cesto || f === Forma.Arpon ? "tallar" : "tallar"]);
    expect(linea).toContain("Primer objeto");
    expect(linea).toContain("Hay 1");
    // Que la lleve y la pierda (el arpón que se llevó el pez grande).
    e.mano[0] = k;
    e.holder[k] = 0;
    e.perder(0);
    expect(sim.cronica!.facts({ prefijo: "pieza:perdida" } as never).length).toBe(1);
  });
});

describe("guardado del tramo 3", () => {
  it("un bloque FORMAT 2 carga (siete puntos, lotes de siete) y completa con 0", () => {
    const sim = chica(15);
    for (let t = 0; t < 200; t++) sim.step();
    const e = elaboracionOf(sim)!;
    e.vasijas[1] = 2;
    e.lotes[1] = [4, 0, 0, 0, 1, 0, 0, 0, 3, 50, 18];
    const o = JSON.parse(new TextDecoder().decode(new Uint8Array(e.serialize())));
    expect(o.v).toBe(ELAB_FORMAT);
    o.v = 2;
    o.p = o.p.map((r: number[]) => r.slice(0, 11 + 7));
    o.lotes[1] = [4, 0, 0, 0, 1, 0, 0, 3, 50, 18];
    const buf = new TextEncoder().encode(JSON.stringify(o)).buffer as ArrayBuffer;
    expect(() => parseElabBlob(buf)).not.toThrow();
    const back = loadSim(saveSim(sim));
    back.restoreBlobs![ELAB_BLOB] = buf;
    registerSystems(back, { events: false });
    const e2 = elaboracionOf(back)!;
    expect(e2.vivas()).toBe(e.vivas());
    expect(e2.lotes[1]).toEqual([4, 0, 0, 0, 1, 0, 0, 0, 3, 50, 18]);
  });

  it("guardar y seguir es igual a no guardar con la mano encendida", () => {
    const r = checkSaveResume({
      sim: { w: 40, h: 40, d: 4, seed: 21, colonists: 6 },
      register: { events: false as const },
      setup: (sim: Sim) => {
        sim.stock.stone = 80;
        const sa = stoneAgeOf(sim)!;
        sa.fuel = 40;
        sa.bone = 6;
        sim.apply({ type: "hearth", x: 20, y: 20, z: 0 });
        sim.apply({ type: "designate", x0: 14, y0: 14, x1: 26, y1: 15, z: 0, mark: 1 });
        const e = elaboracionOf(sim)!;
        e.vaciar();
        e.encender(sim.agents.nameId[0]);
        e.encender(sim.agents.nameId[1]);
      },
      ticks: 3 * TICKS_PER_DAY,
      saves: [TICKS_PER_DAY / 2 + 37, 2 * TICKS_PER_DAY + 11],
      every: 50,
    });
    expect(r.diverged).toBeNull();
  }, 120_000);
});

/** Hace que la partida sepa todo lo de la 6g (sin esperar al saber). */
function sabeTodo(sim: Sim): void {
  const sab = sim.saber as unknown as { unlocked: (k: string) => boolean } | null;
  if (sab) sab.unlocked = () => true;
}

/** Corre días hasta que aparezca la carta de `source` (o se acaben los días). */
function hastaCarta(sim: Sim, source: string, dias = 4): number {
  for (let t = 0; t < dias * TICKS_PER_DAY; t++) {
    sim.step();
    const c = sim.cards.find((x) => x.source === source);
    if (c) return c.id;
  }
  return -1;
}

describe("aprendiz formal (E10) y niños que juegan a hacer", () => {
  it("si un solo adulto sabe lo fino, pide aprendiz; con Sí, aprende más y sus piezas dicen de quién es aprendiz", () => {
    const sim = chica(11, 5);
    sabeTodo(sim);
    const e = elaboracionOf(sim)!;
    e.vaciar();
    const pp = sim.people!;
    for (let a = 0; a < sim.agents.count; a++) nivel(sim, sim.agents.nameId[a], a === 0 ? 6 : 1);
    const card = hastaCarta(sim, "elab:aprendiz");
    expect(card).toBeGreaterThanOrEqual(0);
    const [ma, ap] = e.aprPar;
    expect(ma).toBe(sim.agents.nameId[0]);
    expect(pp.lifeStage?.(ap) ?? 1).toBe(1);
    sim.apply({ type: "choose", card, option: 0 });
    expect(e.maestroDe.get(ap)).toBe(ma);
    const a = sim.agents.nameId.indexOf(ap);
    expect(e.fichaTramo2(a).mano).toContain("Aprendiz de");
    expect(e.fichaTramo2(0).mano).toContain("Enseña a");
    e.completeCarve(a, sim.agents.pos[a]);
    const k = ultima(sim, ap);
    expect(e.piezaVista(k)!.hecho).toContain("aprendiz de");
    expect(sim.cronica!.facts({ prefijo: "pieza:aprendiz" } as never).length).toBe(1);
    // No vuelve a pedir: ya tiene su aprendiz.
    expect(hastaCarta(sim, "elab:aprendiz", 2)).toBe(-1);
  }, 60_000);

  it("con No, espera un año para volver a pedir", () => {
    const sim = chica(12, 5);
    sabeTodo(sim);
    const e = elaboracionOf(sim)!;
    for (let a = 0; a < sim.agents.count; a++) nivel(sim, sim.agents.nameId[a], a === 0 ? 6 : 1);
    const card = hastaCarta(sim, "elab:aprendiz");
    sim.apply({ type: "choose", card, option: 1 });
    expect(e.maestroDe.size).toBe(0);
    expect(e.aprNo).toBeGreaterThan(sim.tick + 100 * TICKS_PER_DAY);
    expect(hastaCarta(sim, "elab:aprendiz", 2)).toBe(-1);
  }, 60_000);

  it("el niño de un artesano juega a hacer: su ficha lo dice y gana costumbre hasta el tope", () => {
    // El "niño" es un adulto con la etapa cambiada solo en la prueba: sin las salas equipadas (que con 80 piedras tallan
    // muebles y cambian quién hace qué), lo único que le suma costumbre es jugar. Se pide lo mismo: el tope de 20.
    const sim = chica(13, 4, false, { salas: false });
    sabeTodo(sim);
    const e = elaboracionOf(sim)!;
    const pp = sim.people!;
    const g = sim.agents.nameId[0];
    const nino = sim.agents.nameId[1];
    pp.lifeStage = (id: number) => (id === nino ? 0 : 1);
    pp.guardianAgent = (id: number) => (id === nino ? 0 : -1);
    e.costumbre.set(g, [25, 0, 0, 0]);
    expect(e.juegaA(nino)).toBeGreaterThanOrEqual(0);
    expect(e.fichaTramo2(1).mano).toContain("Juega a hacer");
    for (let t = 0; t < 30 * TICKS_PER_DAY; t++) sim.step();
    const fam = e.juegaA(nino);
    expect(e.costumbreDe(nino, fam)).toBe(20);
    expect(g).toBeGreaterThanOrEqual(0);
  }, 120_000);
});

describe("pieza de prueba y título de maestro (E17)", () => {
  it("fina o mejor: la nombran maestro, la pieza queda en el taller con nombre y en la crónica", () => {
    const sim = chica(14, 4);
    sabeTodo(sim);
    const e = elaboracionOf(sim)!;
    e.vaciar();
    const pid = sim.agents.nameId[0];
    nivel(sim, pid, 20);
    e.costumbre.set(pid, [60, 0, 0, 0]);
    const card = hastaCarta(sim, "elab:prueba");
    expect(card).toBeGreaterThanOrEqual(0);
    sim.apply({ type: "choose", card, option: 0 });
    expect(e.pruebaPid).toBe(pid);
    e.dar(0, Forma.Percutor, MAT_PIEDRA, Grado.Maestro);
    e.completeCarve(0, sim.agents.pos[0]);
    const k = ultima(sim, pid);
    if (e.grado[k] >= Grado.Fino) {
      expect(e.maestros.has(pid)).toBe(true);
      expect(e.expuesta(k)).toBe(true);
      expect(e.piezaVista(k)!.extra).toContain("Pieza de prueba");
      expect(e.tituloDe(pid)).toMatch(/^Maestr/);
    } else {
      expect(e.maestros.has(pid)).toBe(false);
      expect(e.pruebaNo.get(pid)).toBeGreaterThan(sim.tick);
    }
    expect(e.pruebaPid).toBe(-1);
  }, 60_000);

  it("la prueba que sale mal: espera un año", () => {
    const sim = chica(15, 4);
    const e = elaboracionOf(sim)!;
    e.vaciar();
    const pid = sim.agents.nameId[0];
    nivel(sim, pid, 0);
    e.pedirPrueba(pid);
    e.completeCarve(0, sim.agents.pos[0]);
    const k = ultima(sim, pid);
    expect(e.grado[k]).toBeLessThan(Grado.Fino);
    expect(e.maestros.has(pid)).toBe(false);
    expect(e.pruebaNo.get(pid)).toBeGreaterThan(sim.tick);
  });

  it("guardar y seguir es igual a no guardar con aprendiz y prueba pedida", () => {
    const r = checkSaveResume({
      sim: { w: 40, h: 40, d: 4, seed: 22, colonists: 6 },
      register: { events: false as const },
      setup: (sim: Sim) => {
        sim.stock.stone = 80;
        const sa = stoneAgeOf(sim)!;
        sa.fuel = 40;
        sa.bone = 6;
        sim.apply({ type: "hearth", x: 20, y: 20, z: 0 });
        const e = elaboracionOf(sim)!;
        for (let a = 0; a < sim.agents.count; a++) nivel(sim, sim.agents.nameId[a], a === 0 ? 6 : 1);
        e.maestroDe.set(sim.agents.nameId[1], sim.agents.nameId[0]);
        e.pedirPrueba(sim.agents.nameId[0]);
      },
      ticks: 3 * TICKS_PER_DAY,
      saves: [TICKS_PER_DAY / 2 + 37, 2 * TICKS_PER_DAY + 11],
      every: 50,
    });
    expect(r.diverged).toBeNull();
  }, 120_000);
});
