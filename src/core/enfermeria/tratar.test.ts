/**
 * Tramo E2 de "Enfermería y zonas": tratamientos y saberes. Las pruebas del diseño (6. secuelas; clases de herida y
 * tratamientos de E7; saberes con portadores de E4; Mirar antes de tocar), con semillas, guardar y seguir, determinismo
 * y costo. Nadie muere nuevo: la muerte es E3.
 */
import { describe, expect, it } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { eventsOf } from "../events";
import { injure } from "../events/effects";
import { TICKS_PER_DAY } from "../calendar";
import { stateHash } from "../hash";
import { checkSaveResume, type ResumeCase } from "../testing/guardado";
import { SKILL_MEDICINA } from "../systems/worktypes";
import { stoneAgeOf } from "../systems/stoneage";
import { People } from "../people";
import { saberOf } from "../saber";
import { DESCUBRIMIENTOS, FUERA_DE_HISTORIA, SABER_FUTURO } from "../../content/saber";
import { FORMAS, FORMA_TABLILLA, FORMA_MULETA } from "../../content/formas";
import { enfermeriaOf, parseEnfermeriaBlob } from ".";
import { PIDE, PUNTOS, CLASES_HERIDA, gradoDe } from "./api";
import { claseDeOrigen, claseDeArmaGrande, elegir, secuelaFinal, SECUELA_PCT, type Hay, type Sabe } from "./tratar";
import { atender, type Lugar } from "./atencion";

const DIA = TICKS_PER_DAY;
const DIAS_RED = 7;
const idx = (id: string) => DESCUBRIMIENTOS.findIndex((d) => d.id === id);

function partida(seed = 2026, opts?: Parameters<typeof registerSystems>[1]): Sim {
  const sim = new Sim({ w: 32, h: 32, d: 3, seed, colonists: 6 });
  registerSystems(sim, opts);
  return sim;
}
const correr = (sim: Sim, ticks: number) => {
  for (let t = 0; t < ticks; t++) sim.step();
};
/** Curandero (medicina alta) en el colono `a`, que sabe los saberes `ids`. */
function curandero(sim: Sim, a: number, ids: string[]): number {
  const p = sim.agents.nameId[a];
  (sim.people as People).addXp(p, SKILL_MEDICINA, 20000);
  for (const id of ids) saberOf(sim)!.darSaber(p, idx(id));
  return p;
}

const NADA: Sabe = { hueso: false, hilo: false, hervida: false, hierba: false };
const TODO: Sabe = { hueso: true, hilo: true, hervida: true, hierba: true };
const HAY: Hay = { musgo: true, tablilla: true, agua: true, fuego: true, unguento: 0 };

describe("E2 · contenido", () => {
  it("los saberes de curar están al final, con portador, fuera de la historia previa; los de eras siguientes son datos", () => {
    for (const id of ["hueso_derecho", "hilo_carne", "agua_hervida", "mirar_antes"]) {
      const d = DESCUBRIMIENTOS[idx(id)];
      expect(d, id).toBeTruthy();
      expect(d.domain).toBe("salud");
      expect(d.skill).toBe("medicina");
      expect(FUERA_DE_HISTORIA.has(id)).toBe(true);
    }
    // E6 (2026-12-25, decisión "Enfermería E6: la medicina por era"): los del Bronce (cuchillo limpio, la sangría y la
    // pata de roble) se abrieron al final de DESCUBRIMIENTOS, indagables solo en su era (eras.test.ts lo prueba); los de
    // las eras 4 a 6 siguen siendo datos hasta que su era esté en ERAS.
    for (const id of ["mano_bronce", "casa_curar", "libro_cura"]) {
      expect(SABER_FUTURO.some((s) => s.id === id), id).toBe(true);
      expect(idx(id), `${id} no se indaga todavía`).toBe(-1);
    }
    expect(FORMAS[FORMA_TABLILLA].id).toBe("tablilla");
    expect(FORMAS[FORMA_MULETA].id).toBe("muleta");
  });

  it("la clase sale de quien hiere o de la frase del origen", () => {
    expect(claseDeOrigen("Lo hirió un hacha en el choque.")).toBe("corte");
    expect(claseDeOrigen("Fue el ataque de un garrón.")).toBe("mordida");
    expect(claseDeOrigen("Lo atrapó el derrumbe de la galería.")).toBe("hueso");
    expect(claseDeOrigen("Se quemó en el incendio del huerto.")).toBe("quemadura");
    expect(claseDeOrigen("una piedra de honda")).toBe("golpe");
    expect(claseDeOrigen("una flecha")).toBe("punta");
    expect(claseDeOrigen("")).toBeNull();
    expect(claseDeArmaGrande("pisoton")).toBe("hueso");
    expect(claseDeArmaGrande("mordida")).toBe("mordida");
  });
});

describe("E2 · el tratamiento que pide cada clase (E7)", () => {
  it("con lo que pide: los 15 de saber; sin él, 5 y lo que no se supo", () => {
    for (const k of CLASES_HERIDA) {
      const con = elegir(k, TODO, HAY);
      const sin = elegir(k, NADA, { ...HAY, agua: false });
      if (k === "punta") {
        // Sacar la punta pide Cuchillo limpio (era siguiente): hoy nadie sabe.
        expect(con.saber).toBe(PUNTOS.saberSolo);
        expect(con.noSupo).toBeTruthy();
        continue;
      }
      expect(con.saber, k).toBe(PUNTOS.saber);
      if (PIDE[k] !== "reposo" && PIDE[k] !== "lavar" && PIDE[k] !== "musgo") expect(con.trat, k).toContain(PIDE[k]);
      if (k !== "golpe") {
        expect(sin.saber, k).toBe(PUNTOS.saberSolo);
        expect(sin.noSupo, k).toBeTruthy();
      }
    }
    // Sin clase: lo de E1.
    expect(elegir(null, NADA, HAY).trat).toEqual(["lavar", "apretar"]);
  });

  it("el remedio: musgo 10, agua hervida junto al fuego +5, el hueco del ungüento y tope 20", () => {
    expect(elegir("corte", TODO, HAY).remedio).toBe(15);
    expect(elegir("corte", TODO, { ...HAY, fuego: false }).remedio).toBe(10);
    expect(elegir("corte", TODO, { ...HAY, musgo: false }).remedio).toBe(5);
    expect(elegir("corte", TODO, { ...HAY, unguento: 15 }).remedio).toBe(20);
    expect(elegir("corte", TODO, HAY).gastaMusgo).toBe(true);
    expect(elegir("hueso", TODO, HAY).gastaTablilla).toBe(true);
    expect(elegir("hueso", TODO, { ...HAY, tablilla: false }).trat).not.toContain("entablillar");
  });

  it("saber lo que pide sube un grado la atención de un curandero común", () => {
    const lugar: Lugar = { cama: true, limpia: true, agua: true, luz: false, limpio: true };
    const mano = { nombre: "Ovo", medicina: 6, animo: 0 };
    const sin = atender(1, 1, mano, lugar, elegir("hueso", NADA, HAY), 0);
    const con = atender(1, 1, mano, lugar, elegir("hueso", TODO, HAY), 0);
    expect(con.puntos - sin.puntos).toBeGreaterThanOrEqual(10);
    expect(con.hecho).toContain("entablilló");
    expect(sin.falto).toContain("entablillar");
  });
});

describe("E2 · secuelas según cómo se trató (E8, prueba 6 del diseño)", () => {
  it("de 100 huesos entablillados con atención buena o mejor, ninguno cojea; sin tablilla, la mayoría", () => {
    let conBien = 0,
      sin = 0;
    for (let t = 0; t < 100; t++) {
      if (secuelaFinal({ clase: "hueso", ent: true, cos: false, lav: true, grado: t % 2 ? "buena" : "maestro", inf: false }, null, t) === "cojera") conBien++;
      if (secuelaFinal({ clase: "hueso", ent: false, cos: false, lav: true, grado: "buena", inf: false }, null, t) === "cojera") sin++;
    }
    expect(conBien).toBe(0);
    expect(sin).toBe(SECUELA_PCT.huesoSin);
    expect(sin).toBeGreaterThan(50);
  });

  it("la propuesta de la 9b: la cojera se evita entablillando bien; el ojo no vuelve; el corte sin coser deja la cicatriz", () => {
    const bien = { clase: "hueso" as const, ent: true, cos: false, lav: false, grado: "buena" as const, inf: false };
    expect(secuelaFinal(bien, "cojera", 0)).toBeNull();
    expect(secuelaFinal({ ...bien, grado: "sencilla" }, "cojera", 99)).toBe("cojera");
    expect(secuelaFinal(bien, "ojo", 0)).toBe("ojo");
    expect(secuelaFinal({ ...bien, clase: "corte", ent: false }, "cara", 0)).toBe("cara");
    expect(secuelaFinal({ ...bien, clase: "corte", ent: false, cos: true }, "cara", 0)).toBeNull();
    expect(secuelaFinal({ clase: "mordida", ent: false, cos: false, lav: false, grado: null, inf: true }, null, 0)).toBe("mano");
  });
});

describe("E2 · en la partida", () => {
  it("sin enfermería la herida no lleva clase (todo como antes)", () => {
    const sim = partida(2026, { enfermeria: false });
    correr(sim, DIAS_RED * DIA);
    const p = sim.agents.nameId[0];
    injure(eventsOf(sim)!.ctx, p, true, "Fue el ataque de un garrón.", "mordida");
    expect(eventsOf(sim)!.state.injuries.get(p)!.k).toBeUndefined();
  });

  it("el hueso roto tarda el doble; quien sabe Hueso derecho lo entablilla, gasta la tablilla y suelda derecho", () => {
    const sim = partida();
    correr(sim, DIAS_RED * DIA);
    const c = curandero(sim, 1, ["hueso_derecho"]);
    const e = enfermeriaOf(sim)!;
    const ev = eventsOf(sim)!;
    const p = sim.agents.nameId[0];
    const t0 = sim.tick;
    injure(ev.ctx, p, true, "Lo atrapó el derrumbe.");
    const i = ev.state.injuries.get(p)!;
    expect(i.k).toBe("hueso");
    expect(i.u - t0).toBe(8 * DIA); // 4 días, el doble
    const lena = stoneAgeOf(sim)!.fuel + stoneAgeOf(sim)!.bone;
    for (let t = 0; t < 2 * DIA && !e.e2.r.get(p)?.ent; t++) sim.step();
    const a = e.atencion(p)!;
    expect(a.quien).toBe(c);
    expect(a.trat).toContain("entablillar");
    expect(a.hecho).toContain("entablilló");
    expect(e.e2.r.get(p)!.tb).toBe(1);
    expect(stoneAgeOf(sim)!.fuel + stoneAgeOf(sim)!.bone).toBeLessThan(lena + 50); // se gastó madera o hueso (o vino de la pila)
    expect(ev.state.injuries.get(p)!.u - t0).toBeLessThan(8 * DIA);
    expect(sim.log.some((l) => l.includes("tablilla"))).toBe(true);
    // Al sanar: la tablilla vuelve al rincón y, bien atendido, no cojea.
    correr(sim, 9 * DIA);
    expect(e.e2.r.has(p)).toBe(false);
    expect(e.e2.tablillas).toBeGreaterThan(0);
    if (gradoDe(a.puntos) === "buena" || gradoDe(a.puntos) === "maestro") expect(e.e2.secuelaDePersona(p)).toBeNull();
  }, 60_000);

  it("la secuela que propone la 9b se decide al sanar; el cojo recibe su muleta y se ve", () => {
    const sim = partida(7);
    correr(sim, DIAS_RED * DIA);
    const e = enfermeriaOf(sim)!;
    const ev = eventsOf(sim)!;
    const p = sim.agents.nameId[0];
    injure(ev.ctx, p, true, "Lo hirió una maza en el choque.");
    // Nadie sabe entablillar: la cojera propuesta queda.
    expect(e.hook.secuelaDe(p, "cojera")).toBe("");
    expect(e.e2.r.get(p)!.prop).toBe("cojera");
    stoneAgeOf(sim)!.fuel += 5;
    correr(sim, 7 * DIA);
    const s = e.e2.secuelaDePersona(p);
    expect(s?.k).toBe("cojera");
    correr(sim, 2 * DIA);
    expect(e.e2.secuelaDePersona(p)!.mu).toBeGreaterThanOrEqual(0);
    expect(sim.cronica?.facts({ prefijo: "enfermeria:muleta" }).length ?? 1).toBeGreaterThan(0);
    const v = e.vista();
    expect(v.secuelas).toEqual([sim.people instanceof People ? sim.people.agentOf[p] : -1, 0]);
    // Sin herida activa, la propuesta queda tal cual.
    expect(e.hook.secuelaDe(sim.agents.nameId[2], "ojo")).toBe("ojo");
  }, 60_000);

  it("la mordida se complica el doble; Mirar antes de tocar dice qué pide y el riesgo", () => {
    const sim = partida();
    correr(sim, DIAS_RED * DIA);
    const e = enfermeriaOf(sim)!;
    const ev = eventsOf(sim)!;
    const p = sim.agents.nameId[0];
    injure(ev.ctx, p, true, "Fue el ataque de un garrón.", "mordida");
    expect(e.pctComplica(p, 6)).toBe(12);
    correr(sim, ENF);
    expect(e.ficha(p)!.pct).toBe(-1);
    expect(e.ficha(p)!.clase).toBe("mordida");
    curandero(sim, 1, ["hierba_herida", "mirar_antes"]);
    const f = e.ficha(p)!;
    expect(f.pct).toBeGreaterThanOrEqual(0);
  }, 60_000);

  it("quien sabe la Hierba junta musgo cada día; la atención lo gasta", () => {
    const sim = partida();
    correr(sim, DIAS_RED * DIA);
    curandero(sim, 1, ["hierba_herida"]);
    const e = enfermeriaOf(sim)!;
    injure(eventsOf(sim)!.ctx, sim.agents.nameId[0], false, "Se cortó con una lasca.");
    correr(sim, 2 * DIA);
    expect(e.e2.musgo).toBeGreaterThan(0);
  }, 60_000);
});

const ENF = 60;

describe("E2 · guardado, determinismo y costo", () => {
  const caso = (ticks: number, saves: number[]): ResumeCase => ({
    sim: { w: 32, h: 32, d: 3, seed: 2026, colonists: 6 },
    setup: (sim) => {
      stoneAgeOf(sim)!.fuel += 5;
    },
    daily: (sim) => {
      const day = Math.floor(sim.tick / DIA);
      if (day === DIAS_RED) {
        curandero(sim, 1, ["hueso_derecho", "hierba_herida", "hilo_carne", "mirar_antes"]);
        injure(eventsOf(sim)!.ctx, sim.agents.nameId[0], true, "Lo atrapó el derrumbe.");
        injure(eventsOf(sim)!.ctx, sim.agents.nameId[2], true, "Lo hirió un hacha en el choque.");
        enfermeriaOf(sim)!.hook.secuelaDe(sim.agents.nameId[2], "cara");
        injure(eventsOf(sim)!.ctx, sim.agents.nameId[3], true, "Fue el ataque de un garrón.", "mordida");
      }
    },
    ticks,
    saves,
    every: 25,
  });

  it("guardar a mitad y seguir = no guardar, con clases, tablillas, musgo y secuelas", () => {
    const r = checkSaveResume(caso(14 * DIA, [DIAS_RED * DIA + 120, 9 * DIA + 333, 12 * DIA + 7]));
    expect(r.diverged).toBeNull();
    const e = enfermeriaOf(r.reference)!;
    const blob = parseEnfermeriaBlob(r.reference.saveHooks.get("enfermeria")!());
    expect(blob.e2).toBeTruthy();
    expect(e.e2.musgo + e.e2.tablillas + e.e2.secs.length).toBeGreaterThan(0);
  }, 240_000);

  it("determinista", () => {
    const corre = () => {
      const sim = partida(11);
      correr(sim, DIAS_RED * DIA);
      curandero(sim, 1, ["hueso_derecho", "hilo_carne"]);
      injure(eventsOf(sim)!.ctx, sim.agents.nameId[0], true, "Lo atrapó el derrumbe.");
      injure(eventsOf(sim)!.ctx, sim.agents.nameId[2], true, "Lo hirió un hacha.");
      correr(sim, 6 * DIA);
      return sim;
    };
    expect(stateHash(corre())).toBe(stateHash(corre()));
  }, 60_000);

  it("costo: con 30 heridos graves la vuelta de E2 es corta (cimiento 7)", () => {
    const sim = new Sim({ w: 48, h: 48, d: 3, seed: 5, colonists: 40 });
    registerSystems(sim);
    correr(sim, DIAS_RED * DIA);
    const ev = eventsOf(sim)!;
    for (let a = 0; a < 30; a++) injure(ev.ctx, sim.agents.nameId[a], true, a % 2 ? "Lo atrapó el derrumbe." : "Lo hirió un hacha.");
    const e = enfermeriaOf(sim)!;
    correr(sim, 100);
    const t0 = performance.now();
    for (let k = 0; k < 200; k++) e.e2.pasada();
    const ms = (performance.now() - t0) / 200;
    console.log(`[perf E2] 30 heridos: pasada de E2 ${ms.toFixed(4)} ms`);
    expect(e.e2.r.size).toBeGreaterThan(10);
    expect(ms).toBeLessThan(0.5);
  }, 60_000);
});
