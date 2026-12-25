/**
 * Fase 6f ("Huertos vivos", tramo 1; docs/diseno.md): bancales con ciclo, cama, ley del mínimo, granjero que cuida
 * solo, semilla y pestes con señal. Las pruebas rápidas de lo que promete la ficha:
 *  - la línea del % nombra lo que de verdad manda (la falta mínima) y arreglar otra cosa no la cambia;
 *  - las tres líneas de la tarjeta caben en 52 letras;
 *  - toda peste empieza en señal y no daña antes de un día entero (aunque nadie la ataje);
 *  - un granjero de nivel 3 alimenta a 4 o 5 personas contándose;
 *  - guardar a mitad de camino es igual a no guardar, y una partida vieja (sin bloque) carga con sus huertos
 *    convertidos en bancales que ya crecen, con semilla.
 * ECON-01 (la comida por cabeza en 20 semillas) está en comida.slow.test.ts.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "./sim";
import { Tile } from "./map";
import { registerSystems, systemsState } from "./systems";
import { climateOf } from "./systems/clima";
import type { SiteParams } from "./world/site";
import { huertosOf, Etapa, Peste, PesteEtapa, Falta } from "./systems/huertos";
import { NUM_SKILLS, SKILL_AGRICULTURA, isFarmJob } from "./systems/worktypes";
import { stateHash } from "./hash";
import { BARBA, BOLLO } from "./systems/huertos";
import { saveSim, loadSim } from "./save";
import { TICKS_PER_DAY } from "./calendar";
import { checkSaveResume } from "./testing/guardado";
import { People } from "./people/people";
import { Tier } from "./agents";
import { CONTRAST_SITES } from "./testing/lugares";
import { perfLimit } from "./testing/perf";
import { elaboracionOf } from "./elaboracion";
import { DESPENSA_LLENA_DIAS } from "./systems/tuning";

const run = (sim: Sim, ticks: number) => {
  for (let t = 0; t < ticks; t++) sim.step();
};

/**
 * Una galería de 21×9 en el nivel 1 con roca alrededor, agua en la pared del oeste (rinde entero) y los enanos
 * adentro; un bancal de `w`×`h` desde (12, 16). Comida de sobra, para medir solo el huerto: la despensa se mantiene
 * en DESPENSA_LLENA_DIAS − 5 días por cabeza (sin hambre y sin llegar a la despensa llena, que para la siembra).
 */
function gallery(seed: number, colonists: number, w: number, h: number, site?: SiteParams): Sim {
  const sim = new Sim({ w: 40, h: 40, d: 3, seed, colonists, ...(site ? { site } : {}) });
  const m = sim.map;
  for (let i = m.w * m.h; i < 2 * m.w * m.h; i++) m.tiles[i] = Tile.Rock;
  for (let y = 15; y <= 23; y++) for (let x = 10; x <= 30; x++) m.tiles[m.idx(x, y, 1)] = Tile.Open;
  m.tiles[m.idx(9, 17, 1)] = Tile.Water;
  registerSystems(sim, { events: false });
  for (let a = 0; a < sim.agents.count; a++) sim.agents.pos[a] = m.idx(20 + (a % 8), 22, 1);
  m.version++;
  sim.stock.stone = 200;
  const justa = (s: Sim) => (s.stock.food = (DESPENSA_LLENA_DIAS - 5) * Math.max(1, s.agents.alive));
  justa(sim);
  sim.addSystem({ name: "despensa-prueba", period: 50, offset: 0, run: justa });
  sim.apply({ type: "farm", x0: 12, y0: 16, x1: 12 + w - 1, y1: 16 + h - 1, z: 1 });
  return sim;
}

describe("huertos vivos (fase 6f)", () => {
  it("la línea del % nombra la falta que manda; arreglar otra no lo hace crecer", () => {
    const sim = gallery(3, 2, 4, 2);
    run(sim, 2);
    const h = huertosOf(sim)!;
    h.ensure();
    expect(h.bancales.length).toBe(1);
    const b = h.bancales[0];
    const pos = b.tiles[0];
    // Cama muy gastada (50 %) y maleza a medias (75 %): manda la cama.
    b.bed = 8;
    b.weed = 7;
    const [pct, lack] = h.conditions(b, 0);
    expect(pct).toBe(50);
    expect(lack).toBe(Falta.Cama);
    (h as unknown as { measure(b: unknown, s: number): void }).measure(b, 0);
    let v = h.view(pos)!;
    expect(v.line2).toMatch(/50 %/);
    expect(v.line2).toMatch(/cama/);
    expect(v.why[v.why.length - 1]).toBe("Arreglar otra cosa no lo hace crecer: manda la que falta.");
    // Se escarda (la maleza, que no mandaba): sigue al 50 % y sigue diciendo la cama.
    b.weed = 0;
    expect(h.conditions(b, 0)[0]).toBe(50);
    (h as unknown as { measure(b: unknown, s: number): void }).measure(b, 0);
    v = h.view(pos)!;
    expect(v.line2).toMatch(/50 %.*cama/);
    // Se rehace la cama: ahora sí crece entero.
    b.bed = 0;
    expect(h.conditions(b, 0)[0]).toBe(100);
  });

  it("REV6C-05: en los bancales de la demo, el renglón y el \"¿Por qué?\" dicen lo mismo (sin esperar a la pasada del día)", async () => {
    const { demoHuertos } = await import("../client/huertos-demo");
    const sim = new Sim({ w: 64, h: 64, d: 3, seed: 3, colonists: 4 });
    registerSystems(sim, { events: false });
    const at = demoHuertos(sim)!;
    const h = huertosOf(sim)!;
    const m = sim.map;
    let checked = 0;
    let conFuente = 0;
    for (let k = 0; k < 10; k++) {
      const v = h.view(m.idx(at.x + (k % 5) * 3, at.y + Math.floor(k / 5) * 3, at.z))!;
      expect(v, `bancal ${k}`).toBeTruthy();
      const words = v.why.filter((w) => /^\S+ [^:]+: (bien|justa|mal|nada)\./.test(w));
      const mal = words.filter((w) => !/: bien\./.test(w));
      if (v.pct >= 100) {
        // "No le falta nada" solo si el "¿Por qué?" no dice nada malo.
        expect(mal, `bancal ${k}: ${v.line2}`).toEqual([]);
      } else {
        expect(v.line2, `bancal ${k}`).toContain(`${v.pct} %`);
        expect(v.why[0], `bancal ${k}`).toContain(`Crece al ${v.pct} %`);
        expect(mal.length, `bancal ${k}`).toBeGreaterThan(0);
      }
      // CIE6-14: con agua, dice de dónde le llega.
      const agua = v.why.find((w) => w.startsWith("💧 Agua: bien."));
      if (agua) expect(agua, `bancal ${k}`).toMatch(/Le llega (del|de) .+\.|la humedad alcanza/);
      if (agua && /Le llega/.test(agua)) conFuente++;
      checked++;
    }
    expect(checked).toBe(10);
    expect(conFuente, "algún bancal de la demo dice de dónde le llega el agua").toBeGreaterThan(0);
    // Los de maleza (5: 8 días; 6: 13 días) ya no dicen "no le falta nada".
    const v6 = h.view(m.idx(at.x + 3, at.y + 3, at.z))!;
    expect(v6.line2).not.toMatch(/no le falta nada/);
    expect(v6.line2).toMatch(/maleza|cuid/i);
  });

  it("las tres líneas de la tarjeta caben en 52 letras en todo el ciclo", () => {
    const sim = gallery(5, 3, 6, 3);
    const h = huertosOf(sim)!;
    let checked = 0;
    for (let d = 0; d < 30; d++) {
      run(sim, TICKS_PER_DAY);
      for (const b of h.bancales) {
        const v = h.view(b.tiles[0])!;
        for (const l of [v.line1, v.line2, v.line3]) expect(l.length, l).toBeLessThanOrEqual(52);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(0);
    expect(h.harvests).toBeGreaterThan(0); // sembraron y cosecharon solos
  }, 60_000);

  it("DREV-05: el agua del «¿Por qué?» dice lo que suma la Acequia de piedra, con sus números", () => {
    const sim = gallery(5, 2, 2, 2, CONTRAST_SITES.desierto);
    sim.apply({ type: "farm", x0: 26, y0: 16, x1: 27, y1: 17, z: 1 }); // lejos del agua (9, 17)
    run(sim, 2);
    const h = huertosOf(sim)!;
    h.ensure();
    const seco = h.bancales.find((b) => b.x0 === 26)!;
    const base = climateOf(sim).dryFarmPct;
    expect(base).toBeLessThan(100);
    const agua = () => h.view(seco.tiles[0])!.why.find((w) => w.startsWith("💧"))!;
    expect(agua()).not.toMatch(/acequias/);
    const sb = sim.saber!;
    const orig = sb.unlocked.bind(sb);
    sb.unlocked = (k: string) => k === "huerto_riego" || orig(k);
    const solo = h.secoPct().solo;
    expect(solo).toBeGreaterThan(base);
    expect(agua()).toContain(`del ${base} al ${solo} %`);
    // VIS6-07: el surco se dice en el mismo «¿Por qué?» (antes de saberlo, nada).
    const rinde = () => h.view(seco.tiles[0])!.why.some((w) => w.startsWith("🌾"));
    expect(rinde()).toBe(false);
    sb.unlocked = (k: string) => k === "huerto_riego" || k === "huerto_rinde" || orig(k);
    expect(rinde()).toBe(true);
  });

  it("toda peste empieza en señal y no daña antes de un día entero, aunque nadie la ataje", () => {
    const sim = gallery(7, 3, 6, 2);
    const h = huertosOf(sim)!;
    // Que siembren y crezca.
    run(sim, 3 * TICKS_PER_DAY);
    expect(h.bancales.some((b) => b.stage >= Etapa.Sembrado)).toBe(true);
    // Nadie cultiva desde ahora; el riesgo, al tope.
    const st = systemsState(sim)!;
    for (let a = 0; a < sim.agents.count; a++) st.extra.prio[a * NUM_SKILLS + SKILL_AGRICULTURA] = 0;
    for (let d = 0; d < 20; d++) {
      for (const b of h.bancales) if (b.pest === Peste.Ninguna) b.rMoho = b.rMosq = 100;
      run(sim, TICKS_PER_DAY);
    }
    expect(h.log.length).toBeGreaterThan(0);
    const brotes = h.log.filter((r) => r.brote >= 0);
    expect(brotes.length).toBeGreaterThan(0);
    for (const r of brotes) expect(r.brote - r.senal).toBeGreaterThanOrEqual(TICKS_PER_DAY);
    expect(h.bancales.some((b) => b.pStage === PesteEtapa.Brote)).toBe(true);
    // REV6C-05: la tarjeta de un bancal con peste dice por qué llegó.
    for (const b of h.bancales) {
      if (b.pest === Peste.Ninguna) continue;
      if (!b.causes) b.causes = 1; // el riesgo se forzó arriba, sin causa: la del juego la pone al empezar
      const v = h.view(b.tiles[0])!;
      expect(v.why.some((w) => /llegó porque/.test(w)), v.why.join(" | ")).toBe(true);
    }
  }, 60_000);

  it("un granjero de nivel 3 alimenta a 4 o 5 personas contándose", () => {
    // Un solo enano, solo con Cultivar, sobre 14 casillas con agua (lo que un granjero llega a cuidar).
    const sim = gallery(9, 1, 7, 2);
    const people = sim.people as People;
    const pid = sim.agents.nameId[0];
    // Nivel 3 y sin pasión por el oficio (aprende despacio: la prueba mide el nivel 3, no lo que sube después).
    const pp = people as unknown as { skill: Uint8Array; xp: Int32Array; passion: Uint8Array };
    pp.skill[pid * NUM_SKILLS + SKILL_AGRICULTURA] = 3;
    pp.xp[pid * NUM_SKILLS + SKILL_AGRICULTURA] = 0;
    pp.passion[pid * NUM_SKILLS + SKILL_AGRICULTURA] = 0;
    const st = systemsState(sim)!;
    for (let s = 0; s < NUM_SKILLS; s++) st.extra.prio[s] = s === SKILL_AGRICULTURA ? 1 : 0;
    const h = huertosOf(sim)!;
    // Un ciclo para arrancar; después se mide lo cosechado en 40 días (5 ciclos del bollo).
    run(sim, 10 * TICKS_PER_DAY);
    const h0 = h.harvested - h.seedsUsed;
    const days = 40;
    // Fase 6g (G4): se mide la mano de nivel 3 con su azada y su hoz sanas (aquí no hay tallador que las ate); lo que
    // cuesta mantenerlas lo mide ECON-01 en partidas enteras.
    const el = elaboracionOf(sim)!;
    for (let d = 0; d < days; d++) {
      pp.skill[pid * NUM_SKILLS + SKILL_AGRICULTURA] = 3; // sigue de nivel 3 (lo que se mide)
      for (let k = 0; k < el.n; k++) el.dur[k] = el.max[k];
      run(sim, TICKS_PER_DAY);
    }
    // Lo que queda para comer: lo cosechado menos la semilla que se vuelve a sembrar.
    const perDay = (h.harvested - h.seedsUsed - h0) / days;
    console.log(`granjero nivel ${people.skillLevel(pid, SKILL_AGRICULTURA)}: ${perDay.toFixed(2)} de comida por día`);
    expect(perDay).toBeGreaterThanOrEqual(4);
    expect(perDay).toBeLessThanOrEqual(5);
  }, 120_000);

  it("guardar a mitad de camino (en la tajada del día, con trabajos de huerto) es igual a no guardar", () => {
    const r = checkSaveResume({
      sim: { w: 40, h: 40, d: 3, seed: 13, colonists: 4 },
      register: { events: false as const },
      setup: (sim: Sim) => {
        const m = sim.map;
        sim.stock.stone = 100;
        sim.apply({ type: "farm", x0: 10, y0: 10, x1: 15, y1: 12, z: 0 });
        m.version++;
      },
      ticks: 12 * TICKS_PER_DAY,
      saves: [2 * TICKS_PER_DAY + 13, 5 * TICKS_PER_DAY + 663, 9 * TICKS_PER_DAY + 1100],
      every: 50,
    });
    expect(r.diverged).toBeNull();
    // Sembraron (en la superficie crece a la mitad: la cosecha llega después de lo que dura la prueba).
    expect(huertosOf(r.reference)!.bancales.some((b) => b.sown > 0)).toBe(true);
  }, 120_000);

  it("una partida vieja (sin bloque de huertos) carga con bancales que ya crecen y semilla para resembrarlos", () => {
    const sim = gallery(11, 3, 5, 3);
    run(sim, 2 * TICKS_PER_DAY);
    sim.saveHooks.delete("huertos");
    const back = loadSim(saveSim(sim));
    registerSystems(back, { events: false });
    const h = huertosOf(back)!;
    h.ensure();
    expect(h.bancales.length).toBeGreaterThan(0);
    for (const b of h.bancales) {
      expect(b.stage).toBe(Etapa.Crece);
      expect(b.sown).toBe(b.tiles.length);
    }
    expect(h.seeds[0]).toBeGreaterThanOrEqual(h.seedTarget(0));
    run(back, 10 * TICKS_PER_DAY);
    expect(h.harvests).toBeGreaterThan(0);
  }, 60_000);
});

describe("huertos vivos: costo (meta de la fase 6f)", () => {
  it("500 N0 + 10 000 N1 en 128×128×10 con 1 200 casillas de bancal secas: < 0,02 ms por tick de media, ninguna pasada > 8 ms", () => {
    // Desierto: todo bancal es seco y busca el agua para regar a mano (el peor caso de la tajada).
    const sim = new Sim({ w: 128, h: 128, d: 10, seed: 7, colonists: 0, site: CONTRAST_SITES.desierto });
    const m = sim.map;
    const plane = m.w * m.h;
    for (let i = plane; i < 2 * plane; i++) m.tiles[i] = Tile.Rock;
    for (let y = 10; y < 110; y++) for (let x = 10; x < 110; x++) m.tiles[m.idx(x, y, 1)] = Tile.Open;
    for (let k = 0; k < 500; k++) sim.spawn(m.idx(10 + (k % 100), 100 + Math.floor(k / 100), 1));
    for (let k = 0; k < 10_000; k++) {
      const i = m.idx(10 + (k % 100), 10 + Math.floor(k / 100), 0);
      if (m.tiles[i] !== Tile.Open) m.tiles[i] = Tile.Open;
      sim.spawn(i, Tier.Simple);
    }
    registerSystems(sim, { events: false });
    sim.stock.stone = 10_000;
    sim.stock.food = 100_000;
    // 1 200 casillas en 30 filas de 40: los bancales que arma la colonia (hasta BANCAL_MAX casillas cada uno).
    sim.apply({ type: "farm", x0: 20, y0: 20, x1: 59, y1: 49, z: 1 });
    sim.step();
    const h = huertosOf(sim)!;
    h.ensure();
    let farms = 0;
    for (let i = plane; i < 2 * plane; i++) if (m.tiles[i] === Tile.Farm) farms++;
    expect(farms).toBe(1200);
    const period = TICKS_PER_DAY / 24;
    h.run(); // calienta
    const N = 24 * 20; // 20 días de tajadas
    let worst = 0;
    const t0 = performance.now();
    for (let k = 0; k < N; k++) {
      sim.tick += period;
      const a = performance.now();
      h.run();
      worst = Math.max(worst, performance.now() - a);
    }
    const perTick = (performance.now() - t0) / (N * period);
    console.log(`[perf] huertos: ${h.bancales.length} bancales (${farms} casillas), ${perTick.toFixed(4)} ms por tick, peor tajada ${worst.toFixed(2)} ms`);
    expect(perTick).toBeLessThan(perfLimit(0.02));
    // AUD6-09: el tope del tick (8 ms) es estricto con PERF=1; en `npm test`, holgado como los demás (máquina compartida).
    expect(worst).toBeLessThan(perfLimit(8));
  }, 60_000);

  it("mirar los bancales entre ticks (huella, guardado, pantalla) no cambia la partida", () => {
    // Un sistema que corre después de los huertos quita una casilla de bancal con trabajo a mitad de un tick. Antes,
    // el bancal se rearmaba (y su trabajo se cancelaba) cuando alguien lo miraba: la huella o el guardado lo
    // adelantaban y la partida guardada se apartaba de la que no se guardó (guardar-seguir, semilla 7, tick 51 100).
    const two = [gallery(5, 4, 4, 3), gallery(5, 4, 4, 3)];
    for (const sim of two) run(sim, 300);
    const st = systemsState(two[0])!;
    let t = -1;
    for (const i of huertosOf(two[0])!.bancales.flatMap((b) => b.tiles)) {
      const id = st.jobs.jobAt[i];
      if (id >= 0 && isFarmJob(st.jobs.kind[id])) t = i;
    }
    expect(t).toBeGreaterThanOrEqual(0);
    const at = two[0].tick + 7;
    for (const sim of two)
      sim.addSystem({ name: "quita", period: 1, offset: 0, run: (s) => { if (s.tick === at) s.map.setTile(t, Tile.Open); } });
    for (let k = 0; k < 400; k++) {
      for (const sim of two) sim.step();
      stateHash(two[0]); // solo la primera se mira en cada tick
      huertosOf(two[0])!.plots(1);
      if (two[0].tick === at) expect(st.jobs.jobAt[t]).toBe(-1); // el trabajo se cancela en el mismo tick, sin mirar
    }
    expect(stateHash(two[0])).toBe(stateHash(two[1]));
  });

  it("un lugar seco trae semilla de barba, que crece al 75 % sin agua; uno húmedo, solo bollo", () => {
    const dry = new Sim({ w: 64, h: 64, d: 4, seed: 7, colonists: 0, site: CONTRAST_SITES.desierto });
    registerSystems(dry, { events: false });
    expect(huertosOf(dry)!.seeds[BARBA]).toBeGreaterThan(0);
    const wet = new Sim({ w: 64, h: 64, d: 4, seed: 7, colonists: 0, site: CONTRAST_SITES.selva });
    registerSystems(wet, { events: false });
    expect(huertosOf(wet)!.seeds[BARBA]).toBe(0);
    expect(huertosOf(wet)!.seeds[BOLLO]).toBeGreaterThan(0);
  });
});

describe("huertos vivos: un bancal maduro que se parte (2026-12-22)", () => {
  it("el trozo que hereda lo ya cosechado queda vacío para sembrar, no maduro sin cosecha hasta pudrirse", () => {
    const sim = gallery(5, 2, 8, 2);
    run(sim, 2);
    const h = huertosOf(sim)!;
    h.ensure();
    expect(h.bancales.length).toBe(1);
    const b = h.bancales[0];
    // Maduro y a medio cosechar: 12 de 16 casillas ya cortadas.
    b.stage = Etapa.Maduro;
    b.growth = 999_999;
    b.sown = 16;
    b.reaped = 12;
    // Una fila más de huerto pegada: 24 casillas juntas se parten en 16 + 8 y las dos heredan del viejo.
    sim.apply({ type: "farm", x0: 12, y0: 18, x1: 19, y1: 18, z: 1 });
    h.ensure();
    expect(h.bancales.length).toBe(2);
    for (const x of h.bancales) {
      // Nunca maduro sin nada que cosechar (need() no da trabajo y se pudría con "faltaron manos").
      if (x.stage === Etapa.Maduro || x.stage === Etapa.Pasado) expect(x.reaped).toBeLessThan(x.sown);
    }
    expect(h.bancales.some((x) => x.stage === Etapa.Vacio)).toBe(true);
  });
});

describe("huertos vivos: el primer huerto de tierra seca, rápido (2026-12-25)", () => {
  // Decisión "El primer huerto de tierra seca, rápido" (David: "Sí, cultivo rápido"): en un lugar seco, el primer
  // bancal elige el cultivo que madura antes aquí, aunque rinda menos; los siguientes eligen como siempre.
  /** Desierto, galería en el nivel 1; con `agua`, agua viva a 16 casillas del bancal (se riega a mano, no rinde sola). */
  function seco(agua: boolean): Sim {
    const sim = new Sim({ w: 40, h: 40, d: 3, seed: 5, colonists: 2, site: CONTRAST_SITES.desierto });
    const m = sim.map;
    for (let i = m.w * m.h; i < 2 * m.w * m.h; i++) m.tiles[i] = Tile.Rock;
    for (let y = 15; y <= 23; y++) for (let x = 10; x <= 30; x++) m.tiles[m.idx(x, y, 1)] = Tile.Open;
    if (agua) m.tiles[m.idx(30, 23, 1)] = Tile.Water;
    registerSystems(sim, { events: false });
    for (let a = 0; a < sim.agents.count; a++) sim.agents.pos[a] = m.idx(25 + a, 22, 1);
    m.version++;
    sim.stock.stone = 200;
    return sim;
  }
  const cultivoEn = (sim: Sim, x: number, y: number) => {
    const h = huertosOf(sim)!;
    h.ensure();
    return h.bancales.find((b) => b.tiles.includes(sim.map.idx(x, y, 1)))!.crop;
  };

  it("con agua para regar a mano, el primero es bollo (8 días al 75 %, antes que la barba); el segundo, barba", () => {
    const sim = seco(true);
    expect(climateOf(sim).dryFarmPct).toBeLessThan(75);
    sim.apply({ type: "farm", x0: 12, y0: 16, x1: 14, y1: 17, z: 1 });
    sim.step();
    expect(cultivoEn(sim, 12, 16)).toBe(BOLLO);
    sim.apply({ type: "farm", x0: 20, y0: 20, x1: 22, y1: 21, z: 1 });
    sim.step();
    expect(cultivoEn(sim, 20, 20)).toBe(BARBA);
    // El primero conserva su cultivo al crecer.
    sim.apply({ type: "farm", x0: 15, y0: 16, x1: 15, y1: 17, z: 1 });
    sim.step();
    expect(cultivoEn(sim, 15, 16)).toBe(BOLLO);
  });

  it("sin agua a mano el bollo crecería al 25 % (32 días): la barba (al 75 %, 19 días) sigue siendo la más rápida", () => {
    const sim = seco(false);
    sim.apply({ type: "farm", x0: 12, y0: 16, x1: 14, y1: 17, z: 1 });
    sim.step();
    expect(cultivoEn(sim, 12, 16)).toBe(BARBA);
  });

  it("guardar antes y después del primer bancal es igual a no guardar", () => {
    const r = checkSaveResume({
      sim: { w: 40, h: 40, d: 3, seed: 5, colonists: 3, site: CONTRAST_SITES.desierto },
      register: { events: false as const },
      setup: (sim: Sim) => {
        const m = sim.map;
        for (let i = m.w * m.h; i < 2 * m.w * m.h; i++) m.tiles[i] = Tile.Rock;
        for (let y = 15; y <= 23; y++) for (let x = 10; x <= 30; x++) m.tiles[m.idx(x, y, 1)] = Tile.Open;
        m.tiles[m.idx(30, 23, 1)] = Tile.Water;
        for (let a = 0; a < sim.agents.count; a++) sim.agents.pos[a] = m.idx(20 + a, 22, 1);
        m.version++;
        sim.stock.stone = 200;
      },
      daily: (sim: Sim) => {
        const d = Math.floor(sim.tick / TICKS_PER_DAY);
        if (d === 1) sim.apply({ type: "farm", x0: 12, y0: 16, x1: 14, y1: 17, z: 1 });
        if (d === 2) sim.apply({ type: "farm", x0: 20, y0: 20, x1: 22, y1: 21, z: 1 });
      },
      ticks: 4 * TICKS_PER_DAY,
      saves: [TICKS_PER_DAY - 7, TICKS_PER_DAY + 400, 2 * TICKS_PER_DAY + 30],
      every: 25,
    });
    expect(r.diverged).toBeNull();
    const h = huertosOf(r.reference)!;
    expect(h.bancales.map((b) => b.crop).sort()).toEqual([BOLLO, BARBA].sort());
  }, 120_000);
});
