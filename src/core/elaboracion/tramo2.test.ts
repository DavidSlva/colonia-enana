/**
 * Fase 6g, tramo 2: costumbre y título, piezas con nombre y dueño (contrato de la sociedad), encargo, el banco y la
 * calidad del maestro con el taller completo, el odre, la nasa que se gasta, el rincón que no se vuelve a dar a quien
 * descansa y el guardado del bloque nuevo (FORMAT 2, con el 1 que todavía carga).
 */
import { describe, expect, it } from "vitest";
import { Sim } from "../sim";
import { Tile } from "../map";
import { registerSystems } from "../systems";
import { stoneAgeOf, stoneAgeSystemOf } from "../systems/stoneage";
import { obrasOf, ObraEstado } from "../systems/obras";
import { TICKS_PER_DAY } from "../calendar";
import { saveSim, loadSim } from "../save";
import { stateHash } from "../hash";
import { sociedadOf } from "../sociedad";
import { aguaOf } from "../systems/agua";
import { NUM_SKILLS, SKILL_ARTESANIA } from "../systems/worktypes";
import { elaboracionOf, ELAB_BLOB, parseElabBlob, marcaDe } from ".";
import { gradoDePuntos, sumaPuntos, puntosCostumbre } from "./calidad";
import { COSTUMBRE_TITULO, Forma, Grado, NUM_PTS, PTS_LUGAR, PTS_NIVEL, PTS_SUERTE, PTS_COSTUMBRE } from "../../content/formas";
import { LUGAR_PUNTOS, TallerGrado } from "../../content/obras";
import { systemsState } from "../systems";

const LUGAR_TALLER_COMPLETO_PTS = LUGAR_PUNTOS[TallerGrado.Completo];
import { checkSaveResume } from "../testing/guardado";

function chica(seed = 5, colonists = 4): Sim {
  const sim = new Sim({ w: 40, h: 40, d: 4, seed, colonists });
  registerSystems(sim, { events: false });
  sim.step();
  sim.stock.stone = 60;
  const sa = stoneAgeOf(sim)!;
  sa.fuel = 30;
  sa.hide = 10;
  sa.bone = 6;
  return sim;
}

function nivel(sim: Sim, pid: number, n: number): void {
  (sim.people as unknown as { skill: Uint8Array }).skill[pid * NUM_SKILLS + SKILL_ARTESANIA] = n;
}

describe("la calidad del maestro (condición de la 6g)", () => {
  it("un artesano de nivel 12 con el taller completo hace fino o mejor la mitad de las veces; en el aire, no", () => {
    // Las nueve tiradas de la suerte (dos dados de tres caras) con nivel 12, herramienta común, material de siempre.
    const prob = (lugar: number, costumbre: number) => {
      let fino = 0, n = 0;
      for (let r1 = 0; r1 < 3; r1++)
        for (let r2 = 0; r2 < 3; r2++) {
          const pts = new Array<number>(NUM_PTS).fill(0);
          pts[PTS_NIVEL] = 12;
          pts[PTS_LUGAR] = lugar;
          pts[PTS_SUERTE] = r1 + r2 - 2;
          pts[PTS_COSTUMBRE] = costumbre;
          if (gradoDePuntos(sumaPuntos(pts), 12) >= Grado.Fino) fino++;
          n++;
        }
      return fino / n;
    };
    expect(prob(LUGAR_TALLER_COMPLETO_PTS, 0)).toBeGreaterThanOrEqual(0.5);
    expect(prob(LUGAR_TALLER_COMPLETO_PTS, puntosCostumbre(COSTUMBRE_TITULO))).toBeGreaterThan(prob(LUGAR_TALLER_COMPLETO_PTS, 0));
    expect(prob(-2, 0)).toBeLessThan(0.5);
  });
});

describe("costumbre, nombre y dueño (reglas 8 y 11)", () => {
  it("la primera de cada forma tiene nombre en la lengua y es de la colonia; la de maestro entra en lo suyo y se quita al romperse", () => {
    const sim = chica();
    const e = elaboracionOf(sim)!;
    e.vaciar();
    const pid = sim.agents.nameId[0];
    nivel(sim, pid, 6);
    e.completeCarve(0, sim.agents.pos[0]);
    let k = -1;
    for (let j = 0; j < e.n; j++) if (e.autor[j] === pid) k = j;
    expect(k).toBeGreaterThanOrEqual(0);
    const v = e.piezaVista(k)!;
    expect(v.nombre, "la primera de su forma lleva nombre").toBeTruthy();
    expect(e.nid[k]).toBeGreaterThan(0);
    expect(sociedadOf(sim)!.duenoDe(e.nid[k]), "la primera es de todos").toBe(-1);
    // La costumbre suma y el título llega a las 60.
    expect(e.costumbreDe(pid, 0)).toBe(1);
    expect(e.tituloDe(pid)).toBe("");
    for (let j = 0; j < COSTUMBRE_TITULO; j++) (e as unknown as { sumarCostumbre(p: number, f: number, n: number): void }).sumarCostumbre(pid, 0, 1);
    expect(e.tituloDe(pid)).toMatch(/\d+ piezas/);
    // Una de maestro (a mano): es de su autor en la sociedad; rota, deja lo suyo.
    e.completeCarve(0, sim.agents.pos[0]);
    let k2 = -1;
    for (let j = 0; j < e.n; j++) if (e.autor[j] === pid && j !== k && !e.nid[j]) k2 = j;
    expect(k2).toBeGreaterThanOrEqual(0);
    (e as unknown as { nombrar(k: number, por: string): void }).nombrar(k2, "maestro");
    const id = e.nid[k2];
    expect(sociedadOf(sim)!.duenoDe(id)).toBe(pid);
    expect(e.piezaVista(k2)!.dueno).toBeTruthy();
    (e as unknown as { romper(k: number, a: number): void }).romper(k2, -1);
    expect(sociedadOf(sim)!.duenoDe(id)).toBe(-1);
  });

  it("la marca del autor es un glifo de 5 × 5, simétrico y el mismo para el mismo nombre", () => {
    const a = marcaDe("Orla");
    expect(a).toBe(marcaDe("Orla"));
    expect(a).not.toBe(marcaDe("Brunn"));
    expect(a).toBeGreaterThan(0);
    expect(a).toBeLessThan(1 << 25);
    for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) expect((a >> (y * 5 + x)) & 1).toBe((a >> (y * 5 + 4 - x)) & 1);
  });
});

describe("encargo (S5: tres toques)", () => {
  it("lo encargado para alguien sale antes que la reserva, va a su mano y le alegra; con lo mejor y fino, lleva su nombre", () => {
    const sim = chica(7);
    const e = elaboracionOf(sim)!;
    e.vaciar();
    const tallador = sim.agents.nameId[0];
    const para = sim.agents.nameId[1];
    nivel(sim, tallador, 16);
    expect(e.encargar(Forma.Lanza, -1, para, true)).toBe("");
    expect(e.encargar(Forma.Lanza, -1, para, true)).toBe("");
    expect(e.encargar(Forma.Lanza, -1, para, true)).toBe("");
    expect(e.encargar(Forma.Lanza, -1, para, true)).not.toBe(""); // como mucho tres
    e.cancelarEncargo(2);
    e.cancelarEncargo(1);
    expect(e.encargos.length).toBe(1);
    e.completeCarve(0, sim.agents.pos[0]);
    expect(e.encargos.length).toBe(0);
    const k = e.piezaDe(1);
    expect(k).toBeGreaterThanOrEqual(0);
    expect(e.forma[k]).toBe(Forma.Lanza);
    if (e.grado[k] >= Grado.Fino) expect(sociedadOf(sim)!.duenoDe(e.nid[k])).toBe(para);
  });

  it("la orden llega por el protocolo y se guarda", () => {
    const sim = chica(8);
    sim.apply({ type: "encargo", f: Forma.Pico, mat: -1, para: sim.agents.nameId[2], mejor: false });
    const e = elaboracionOf(sim)!;
    expect(e.encargos.length).toBe(1);
    const back = loadSim(saveSim(sim));
    registerSystems(back, { events: false });
    expect(elaboracionOf(back)!.encargos.length).toBe(1);
    expect(stateHash(back)).toBe(stateHash(sim));
    sim.apply({ type: "encargo", f: 0, mat: 0, para: -1, mejor: false, quitar: 0 });
    expect(e.encargos.length).toBe(0);
  });
});

describe("odre, pozal y nasa (G7, G9)", () => {
  it("quien lleva el odre lleno bebe de él un día lejos del agua; se llena al llegar al agua", () => {
    const sim = chica(9);
    const e = elaboracionOf(sim)!;
    e.vaciar();
    const k = e.dar(0, Forma.Odre);
    expect(k).toBeGreaterThanOrEqual(0);
    expect(e.cinto[0]).toBe(k);
    expect(e.beberOdre(0)).toBe(false); // vacío
    e.llenarOdre(0);
    expect(e.beberOdre(0)).toBe(true);
    expect(e.beberOdre(0)).toBe(false);
    expect(aguaOf(sim)?.odreHook).toBeTruthy();
  });

  it("el pozal se gasta; sin pozal y sin quien sepa hacer otro, el pozo no da de beber", () => {
    const sim = chica(10);
    const e = elaboracionOf(sim)!;
    const pos = sim.map.idx(5, 5, 0);
    expect(e.pozalSirve(pos)).toBe(true); // sin pozal registrado: el pozo de siempre
    (e as unknown as { pozales: Map<number, number> }).pozales.set(pos, 0);
    expect(e.pozalSirve(pos)).toBe(false);
    expect(e.pozalTexto(pos)).toMatch(/pozal/);
  });
});

describe("el rincón de tallado y quien descansa (error conocido)", () => {
  it("al dueño que descansa no se le da el trabajo del rincón (antes: un tick, a descansar, y vuelta)", () => {
    const sim = chica(11, 3);
    const m = sim.map;
    const ob = obrasOf(sim)!;
    ob.ensure();
    const real = ob as unknown as { tall: unknown; byPos: Map<number, unknown> };
    const a = 0;
    const pos = m.idx(m.xOf(sim.agents.pos[a]) + 1, m.yOf(sim.agents.pos[a]), m.zOf(sim.agents.pos[a]));
    m.tiles[pos] = Tile.Open;
    m.version++;
    const o = { pos, tipo: 3, estado: ObraEstado.Hecha, dueno: sim.agents.nameId[a], autor: -1, dia: 0, inicio: 0, r1: -1, r2: -1, quien: -1, noches: 0, motivo: 0, tallos: 0, celdas: [], camas: [], vacia: 0, difunto: -1, pide: false, rollo: [], ocup: [] };
    real.tall = o;
    real.byPos.set(pos, o);
    const sys = stoneAgeSystemOf(sim)!;
    sys.quiereTallar = () => true;
    const pp = sim.people!;
    const resting = pp.resting!.bind(pp);
    const ag = sim.agents;
    const soltar = () => {
      if (ag.job[a] >= 0) {
        const id = ag.job[a];
        ag.job[a] = -1;
        systemsState(sim)!.jobs.setClaim(id, -1);
      }
      ag.activity[a] = 0;
    };
    soltar();
    pp.resting = (id: number) => (id === sim.agents.nameId[a] ? "descansa" : resting(id));
    ob.tallar();
    expect(ag.job[a]).toBe(-1);
    pp.resting = resting;
  });
});

describe("guardado (cimiento 6)", () => {
  it("guardar y seguir es igual a no guardar, con odres, abrigos, cuerda y encargos", () => {
    const r = checkSaveResume({
      sim: { w: 40, h: 40, d: 4, seed: 12, colonists: 6 },
      register: { events: false as const },
      setup: (sim: Sim) => {
        sim.stock.stone = 80;
        const sa = stoneAgeOf(sim)!;
        sa.fuel = 40;
        sa.bone = 6;
        sa.hide = 12;
        sim.apply({ type: "hearth", x: 20, y: 20, z: 0 });
        sim.apply({ type: "designate", x0: 14, y0: 14, x1: 26, y1: 15, z: 0, mark: 1 });
        const e = elaboracionOf(sim)!;
        e.vaciar();
        e.encargar(Forma.Lanza, -1, sim.agents.nameId[1], true);
      },
      ticks: 5 * TICKS_PER_DAY,
      saves: [TICKS_PER_DAY + 37, 3 * TICKS_PER_DAY + 611],
      every: 50,
    });
    expect(r.diverged).toBeNull();
  }, 120_000);

  it("un bloque del tramo 1 (FORMAT 1) carga", () => {
    const sim = chica(13);
    for (let t = 0; t < 200; t++) sim.step();
    const e = elaboracionOf(sim)!;
    const o = JSON.parse(new TextDecoder().decode(new Uint8Array(e.serialize())));
    o.v = 1;
    for (const key of ["cinto", "ropa", "odre", "cost", "nombres", "nextNid", "cuerda", "pozales", "encargos", "primeros", "lascas", "humedoDia", "abrigoDia", "dotacion"]) delete o[key];
    if (Array.isArray(o.px)) delete o.px;
    if (Array.isArray(o.pts)) o.pts = o.pts.map((p: number[]) => (Array.isArray(p) ? p.slice(0, 6) : p));
    const buf = new TextEncoder().encode(JSON.stringify(o)).buffer as ArrayBuffer;
    expect(() => parseElabBlob(buf)).not.toThrow();
    const back = loadSim(saveSim(sim));
    back.restoreBlobs![ELAB_BLOB] = buf;
    registerSystems(back, { events: false });
    expect(elaboracionOf(back)!.vivas()).toBe(e.vivas());
  });
});


describe("la pantalla (elab-ui.ts) no importa los textos del núcleo", () => {
  it("sus copias de los textos de la reserva y del encargo lleno son las mismas", async () => {
    const ui = await import("../../client/elab-ui");
    const { ELAB } = await import("../../content/formas");
    expect([...ui.RESERVA_TXT]).toEqual([...ELAB.reserva]);
    expect(ui.ENCARGO_LLENO).toBe(ELAB.encargoLleno);
  });
});
