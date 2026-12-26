/**
 * Fase 6g, tramo 1 ("Hecho a mano"): herramientas y recipientes. Lo que se comprueba aquí (docs/diseno.md, *Listo
 * cuando* del tramo 1):
 *  - ninguna pieza miente: las dos causas que nombra son las dos que más sumaron y la restada la que más restó;
 *  - un artesano de nivel 12 con taller completo hace fino o mejor la mitad de las veces (±10) y uno de nivel 3 casi
 *    nunca pasa de común;
 *  - sin órdenes del jugador, desde el día 30 al menos 9 de cada 10 trabajadores llevan la herramienta de su oficio;
 *  - con Barro cocido, la despensa tiene las vasijas que pide (±20 %);
 *  - guardar y seguir es igual a no guardar; una partida vieja (tools y toolDur) carga con sus picos migrados.
 */
import { describe, expect, it } from "vitest";
import { Sim } from "../sim";
import { registerSystems, systemsState } from "../systems";
import { stoneAgeOf } from "../systems/stoneage";
import { newStrategy, strategyDay } from "../testing/estrategia";
import { newWorldChoice, siteAt } from "../world";
import { TICKS_PER_DAY } from "../calendar";
import { Activity, Tier } from "../agents";
import { saveSim, loadSim } from "../save";
import { stateHash } from "../hash";
import { elaboracionOf, formaDeTrabajo, ELAB_BLOB } from ".";
import { causas, causaTexto, gradoDe6, porque, sumaPuntos, suerte } from "./calidad";
import { Forma, Grado, MAT_PIEDRA, NUM_PTS, PTS_MANO, PTS_ANIMO, PTS_HERR, PTS_LUGAR, PTS_MAT, PTS_NIVEL, PTS_SUERTE } from "../../content/formas";
import { checkSaveResume } from "../testing/guardado";

/** Una partida en un lugar del mundo, con la estrategia de las pruebas largas (sin tocar la elaboración). */
function partida(seed: number, opts: Parameters<typeof registerSystems>[1] = {}): Sim {
  const ch = newWorldChoice(seed);
  const sg = ch.suggestions[seed % ch.suggestions.length];
  const sim = new Sim({ w: 128, h: 128, d: 10, colonists: 7, seed, site: siteAt(ch.world, sg.x, sg.y) });
  registerSystems(sim, opts);
  return sim;
}

describe("la calidad (S1)", () => {
  it("el porqué nunca miente: las dos que más sumaron, la que más restó, y la suerte solo si movió el grado", () => {
    // Todas las combinaciones razonables de puntos (sin la de cada pieza: la regla es la misma).
    const ctx = { forma: Forma.Pico, mat: MAT_PIEDRA, autor: "Orla", herrGrado: Grado.Comun };
    let n = 0;
    for (let nivel = 0; nivel <= 20; nivel += 3)
      for (const herr of [-4, -2, 0, 1, 2, 3])
        for (const lugar of [-2, -1, 0, 1, 2])
          for (const mat of [-3, 0, 2])
            for (const animo of [-3, -2, -1, 0, 1, 2])
              for (const s of [-2, 0, 2]) {
                const pts = [0, 0, 0, 0, 0, 0];
                pts[PTS_NIVEL] = nivel;
                pts[PTS_HERR] = herr;
                pts[PTS_LUGAR] = lugar;
                pts[PTS_MAT] = mat;
                pts[PTS_ANIMO] = animo;
                pts[PTS_SUERTE] = s;
                const c = causas(pts);
                // Se recalcula aparte: las positivas de mayor a menor; la restada, la más negativa.
                const pos = [PTS_NIVEL, PTS_HERR, PTS_LUGAR, PTS_MAT, PTS_ANIMO].filter((k) => pts[k] > 0).map((k) => pts[k]).sort((a, b) => b - a);
                expect(c.suman.map((k) => pts[k])).toEqual(pos.slice(0, 2));
                const neg = Math.min(0, ...[PTS_NIVEL, PTS_HERR, PTS_LUGAR, PTS_MAT, PTS_ANIMO].map((k) => pts[k]));
                if (neg < 0) expect(pts[c.resta]).toBe(neg);
                else expect(c.resta).toBe(-1);
                const line = porque(pts, ctx);
                for (const k of c.suman) expect(line).toContain(causaTexto(k, pts[k], ctx, nivel));
                if (c.resta >= 0) expect(line).toContain(causaTexto(c.resta, pts[c.resta], ctx, nivel));
                // La suerte se dice solo si cambió el grado.
                const sin = [...pts];
                sin[PTS_SUERTE] = 0;
                const movio = gradoDe6(pts) !== gradoDe6(sin);
                expect(line.includes("de casualidad") || line.includes("Se le saltó una lasca")).toBe(movio);
                n++;
              }
    expect(n).toBeGreaterThan(10_000);
  });

  it("nivel 12 con taller completo: fino o mejor la mitad de las veces (±10); nivel 3: casi nunca más que común", () => {
    // Taller completo (rincón con repisa y piedra a mano: +1), percutor común (0), piedra común (0); ánimo entre
    // tranquilo (0) y contento (+1); la suerte, dos dados de tres caras.
    const dist = (nivel: number) => {
      let fino = 0, mas = 0, tot = 0;
      for (const animo of [0, 1])
        for (let r1 = 0; r1 < 3; r1++)
          for (let r2 = 0; r2 < 3; r2++) {
            const pts = [nivel, 0, 1, 0, animo, suerte(r1, r2)];
            const g = gradoDe6(pts);
            if (g >= Grado.Fino) fino++;
            if (g > Grado.Comun) mas++;
            tot++;
          }
      return { fino: (100 * fino) / tot, mas: (100 * mas) / tot };
    };
    const a = dist(12);
    expect(a.fino).toBeGreaterThanOrEqual(40);
    expect(a.fino).toBeLessThanOrEqual(60);
    expect(dist(3).mas).toBeLessThanOrEqual(5);
  });

  it("en una partida, cada pieza hecha aquí guarda sus puntos y su tarjeta los dice", () => {
    const sim = partida(2);
    const s = newStrategy();
    for (let d = 0; d < 30; d++) {
      strategyDay(sim, s);
      for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
    }
    const e = elaboracionOf(sim)!;
    let hechas = 0;
    for (let k = 0; k < e.n; k++) {
      if (e.flags[k] & 128 || e.autor[k] < 0 || e.expuesta(k)) continue; // la obra del arrebato no sale de la cuenta
      const pts = Array.from(e.puntosDe(k));
      expect(pts.length).toBe(NUM_PTS);
      // Tramo 3: la de maestro hecha con la mano encendida es obra (su cuenta da de maestro, y la mano se dice).
      expect(gradoDe6(pts)).toBe(e.grado[k] === Grado.Obra && pts[PTS_MANO] > 0 ? Grado.Maestro : e.grado[k]);
      expect(sumaPuntos(pts)).toBe(pts.reduce((x, y) => x + y, 0));
      const v = e.piezaVista(k)!;
      expect(v.l1.length).toBeGreaterThan(5);
      for (const c of causas(pts).suman) expect(v.porque.length).toBeGreaterThan(causaTexto(c, pts[c], { forma: e.forma[k], mat: e.mat[k], autor: "x", herrGrado: e.herrG[k] }, pts[0]).length - 2);
      hechas++;
    }
    expect(hechas).toBeGreaterThan(3);
  }, 60_000);
});

describe("Listo cuando (tramo 1)", () => {
  it("sin órdenes, desde el día 30 al menos 9 de cada 10 trabajadores llevan la herramienta de su oficio", () => {
    let ok = 0, tot = 0;
    const byF = new Array(8).fill(0), okF = new Array(8).fill(0);
    for (const seed of [1, 2, 3]) {
      const sim = partida(seed);
      const st = systemsState(sim)!;
      const e = elaboracionOf(sim)!;
      const s = newStrategy();
      const cartas0 = new Set<string>();
      for (let d = 0; d < 45; d++) {
        strategyDay(sim, s);
        for (let t = 0; t < TICKS_PER_DAY; t++) {
          sim.step();
          if (d < 30 || t % 50) continue;
          const ag = sim.agents;
          for (let a = 0; a < ag.count; a++) {
            if (ag.tier[a] !== Tier.Detailed || ag.activity[a] !== Activity.Working) continue;
            const id = ag.job[a];
            if (id < 0) continue;
            const f = formaDeTrabajo(st.jobs.kind[id]);
            if (f < 0) continue;
            tot++;
            byF[f]++;
            if (e.tiene(a, f)) {
              ok++;
              okF[f]++;
            }
          }
        }
        for (const c of sim.cards) cartas0.add(c.source ?? "");
      }
      // La elaboración no pide nada al jugador (ni cartas ni órdenes): la reserva va sola. La carta de la piedra buena
      // ("elab:material", regla 13: quien tiene oficio pide el material raro; lo trascendental lo decide el jugador,
      // cimiento 21) no es de la reserva: con el empujón de las llegadas hasta 36 (2026-12-26) la semilla 3 tiene otra
      // gente y alguien con artesanía 8 la pide al ver piedra escogida. Toda otra carta de elaboración sigue fallando.
      expect([...cartas0].some((x) => x !== "elab:material" && /elab|herram|vasija/.test(x))).toBe(false);
      console.log(`semilla ${seed}: ${ok}/${tot}; por forma ${okF.join(",")} de ${byF.join(",")}; piezas ${e.vivas()} [${Array.from(e.cuenta()).join(",")}] reserva [${Array.from(e.reserva()).join(",")}] piedra ${sim.stock.stone} fibra ${stoneAgeOf(sim)!.fuel}`);
    }
    console.log(`herramienta de su oficio desde el día 30: ${ok}/${tot} = ${(ok / tot).toFixed(3)}`);
    expect(tot).toBeGreaterThan(300);
    expect(ok / tot).toBeGreaterThanOrEqual(0.9);
  }, 120_000);

  it("con Barro cocido, la despensa tiene las vasijas que pide (±20 %) desde el día 30", () => {
    let dentro = 0, dias = 0;
    for (const seed of [1, 2]) {
      // Salas equipadas, parte 3 (2026-12-25): con "vasijas" sabido desde el día 0 (la premisa de la prueba), las salas
      // hacen sus lámparas de barro cocido con la leña que sobra y la partida cambia (en la semilla 2 la comida baja en
      // los días 30 a 38 y la despensa pide 3 con 7 hechas). La prueba mira la alfarería, no las salas: va sin ellas, como
      // tramo3 y la obra larga; pide lo mismo (decisión "Salas equipadas, parte 3" en docs/decisiones.md).
      const sim = partida(seed, { salas: false });
      const sab = sim.saber!;
      const u = sab.unlocked.bind(sab);
      sab.unlocked = (k: string) => k === "vasijas" || u(k);
      const e = elaboracionOf(sim)!;
      const s = newStrategy();
      for (let d = 0; d < 45; d++) {
        strategyDay(sim, s);
        for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
        if (d < 30) continue;
        const pide = e.vasijasPide(true), hay = e.vasijasTotal();
        dias++;
        // Tramo 2: que no falten (−20 %) y que no sobren de más (las hechas no se rompen cuando baja la comida: con la
        // comida de un día 30 flaco la despensa pide 1 o 2 y ya hay 4; eso no es falta).
        const tol = Math.max(1, Math.ceil(pide / 5));
        if (hay >= pide - tol && hay <= pide + Math.max(3, tol)) dentro++;
      }
      console.log(`semilla ${seed}: vasijas ${e.vasijasTotal()} (pide ${e.vasijasPide(true)}), tiestos ${e.tiestos}`);
    }
    expect(dentro / dias).toBeGreaterThanOrEqual(0.8);
  }, 120_000);
});

describe("guardado (cimiento 6)", () => {
  it("guardar a mitad de camino es igual a no guardar", () => {
    const r = checkSaveResume({
      sim: { w: 40, h: 40, d: 4, seed: 11, colonists: 6 },
      register: { events: false as const },
      setup: (sim: Sim) => {
        sim.stock.stone = 80;
        const sa = stoneAgeOf(sim)!;
        sa.fuel = 40;
        sa.bone = 6;
        sim.apply({ type: "hearth", x: 20, y: 20, z: 0 });
        sim.apply({ type: "designate", x0: 14, y0: 14, x1: 26, y1: 15, z: 0, mark: 1 });
        elaboracionOf(sim)!.vaciar();
      },
      ticks: 6 * TICKS_PER_DAY,
      saves: [TICKS_PER_DAY + 37, 3 * TICKS_PER_DAY + 611, 4 * TICKS_PER_DAY + 1150],
      every: 50,
    });
    expect(r.diverged).toBeNull();
    // Tallaron (y se gastaron) piezas en el camino.
    expect(elaboracionOf(r.reference)!.vivas()).toBeGreaterThan(0);
  }, 120_000);

  it("una partida vieja sin bloque: tools y toolDur pasan a picos comunes de la expedición", () => {
    const sim = new Sim({ w: 32, h: 32, d: 3, seed: 4, colonists: 4 });
    registerSystems(sim);
    for (let t = 0; t < 50; t++) sim.step();
    const sa = stoneAgeOf(sim)!;
    // Como una partida de antes de la 6g: sin piezas, 3 en el almacén y una en la mano del colono 1.
    elaboracionOf(sim)!.vaciar();
    sa.tools = 3;
    sa.ensureAgents(sim.agents.capacity);
    sa.toolDur[1] = 100;
    const back = loadSim(saveSim(sim));
    delete back.restoreBlobs?.[ELAB_BLOB];
    registerSystems(back);
    const e = elaboracionOf(back)!;
    expect(stoneAgeOf(back)!.tools).toBe(0);
    expect(stoneAgeOf(back)!.toolDur[1]).toBe(0);
    expect(e.vivas()).toBe(4);
    const k = e.piezaDe(1);
    expect(k).toBeGreaterThanOrEqual(0);
    expect(e.forma[k]).toBe(Forma.Pico);
    expect(e.dur[k]).toBe(100);
    expect(e.piezaVista(k)!.hecho).toMatch(/expedición/);
    // Y lo que sigue se guarda y carga igual.
    const again = loadSim(saveSim(back));
    registerSystems(again);
    expect(stateHash(again)).toBe(stateHash(back));
  });
});
