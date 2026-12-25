/**
 * Eras (fase 5): contenido, guardado, la máquina de estados (umbral, transición con crisis, fracaso, legado,
 * retroceso), determinismo, guardar y seguir, y la condición de la fase en su versión corta (una semilla).
 * La versión larga (varias semillas, descuidada, desastres forzados) está en eras.slow.test.ts.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { stateHash } from "../hash";
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../calendar";
import { DEATH_CAUSES } from "../people/people";
import { SKILLS } from "../people/api";
import { TEMPLATES } from "../events/director";
import { chronicleOf, eventsOf, METAS } from "../events";
import { ERAS, ERAS_BLOB, EraFase, MEDIDORES, type EraId, type MedidorView, type SaberApi } from "../saber/api";
import { BANDERA_CRISIS_CERCA, CRISIS_ETAPA, ERAS_DEF, EVENTOS_ERAS, MODIFICADORES, RITMO_ERAS } from "../../content/eras";
import { LIMITES, ROLES, VARIABLES_LIBRES, VARIABLES_ROL } from "../../content/types";
import { erasOf, crisisSeverity, ErasState, type ErasOptions } from ".";
import { emptyRaw } from "./meters";
import { newStrategy, strategyDay } from "../testing/estrategia";
import { checkSaveResume, strategyCase } from "../testing/guardado";
import { playEras, strategyPaso } from "../testing/eras";

const CERO = Object.fromEntries(ERAS.map((e) => [e, 0])) as Record<EraId, number>;
/** Doble simple del saber: cuenta claves por era y anota lo que se olvida. */
class SaberDoble implements SaberApi {
  known: Record<EraId, number> = { ...CERO, piedra_viva: 5, asentamiento: 4, bronce_runas: 0 };
  total: Record<EraId, number> = { ...CERO, piedra_viva: 5, asentamiento: 10, bronce_runas: 6 };
  lost = 0;
  forgotten: { era: EraId; n: number }[] = [];
  has(): boolean {
    return true;
  }
  unlocked(): boolean {
    return true;
  }
  keyCount(era: EraId) {
    return { known: this.known[era], total: this.total[era] };
  }
  counts() {
    return { known: this.known.piedra_viva + this.known.asentamiento, lost: this.lost };
  }
  views() {
    return { known: [], lines: [] };
  }
  forget(era: EraId, n: number): string[] {
    const k = Math.min(n, this.known[era]);
    this.known[era] -= k;
    this.lost += k;
    this.forgotten.push({ era, n: k });
    return Array.from({ length: k }, (_, i) => `${era}_${i}`);
  }
}

// ------------------------------------------------------------------ contenido

const VAR_RE = /\{([^{}]*)\}/g;
function varErrors(text: string, roles: readonly string[]): string[] {
  const out: string[] = [];
  for (const [, v] of text.matchAll(VAR_RE)) {
    const parts = v.split(".");
    if (parts.length === 2) {
      if (!roles.includes(parts[0]) || !(VARIABLES_ROL as readonly string[]).includes(parts[1])) out.push(v);
    } else if (!(VARIABLES_LIBRES as readonly string[]).includes(v)) out.push(v);
  }
  return out;
}

describe("eras: contenido", () => {
  it("ERAS_DEF sigue a ERAS, con pisos bajo los umbrales y claves que suman 100", () => {
    expect(ERAS_DEF.map((e) => e.id)).toEqual([...ERAS]);
    for (const e of ERAS_DEF) {
      for (const m of MEDIDORES) expect(e.piso[m]).toBeLessThan(e.umbral[m]);
      expect(Object.values(e.metas.claves).reduce((a, b) => a + (b ?? 0), 0)).toBe(100);
    }
    expect(ERAS_DEF[0].salida).toBe(true);
    expect(DEATH_CAUSES[4]).toBe("vejez"); // OLD_AGE_CAUSE de index.ts
  });

  it("las crisis: ids únicos, en el director, solo encadenadas, con textos dentro de los límites", () => {
    const ids = new Set(EVENTOS_ERAS.map((t) => t.id));
    expect(ids.size).toBe(EVENTOS_ERAS.length);
    expect([...ids].sort()).toEqual(Object.keys(CRISIS_ETAPA).sort());
    for (const t of EVENTOS_ERAS) {
      expect(TEMPLATES.get(t.id)).toBe(t);
      expect(t.soloEncadenado).toBe(true);
      expect(t.opciones?.length).toBeGreaterThanOrEqual(2);
      const roles = (t.actores ?? []).map((a) => a.rol);
      for (const r of roles) expect(ROLES).toContain(r);
      for (const a of t.actores ?? []) if (a.oficioClave) expect(SKILLS).toContain(a.oficioClave);
      const texts: [string, number][] = [
        [t.titulo, LIMITES.titulo],
        [t.texto, LIMITES.texto],
        [t.causa, LIMITES.causa],
        [t.cronica, LIMITES.cronica],
      ];
      for (const o of t.opciones ?? []) {
        texts.push([o.texto, LIMITES.opcion], [o.resultado, LIMITES.resultado]);
        for (const e of o.efectos) {
          if (e.tipo === "animo") texts.push([e.etiqueta, LIMITES.etiquetaAnimo]);
          if ("a" in e && e.a !== "todos" && e.a !== "otros") expect(roles, `${t.id}: ${e.tipo}`).toContain(e.a);
          if (e.tipo === "bandera") expect(MODIFICADORES.some((m) => m.bandera === e.nombre), e.nombre).toBe(true);
        }
      }
      for (const [s, max] of texts) {
        expect(s.length, `${t.id}: «${s}»`).toBeLessThanOrEqual(max);
        expect(varErrors(s, roles), `${t.id}: «${s}»`).toEqual([]);
      }
    }
    // Cada bandera de los modificadores la pone alguna decisión (o el legado).
    const set = new Set(EVENTOS_ERAS.flatMap((t) => (t.opciones ?? []).flatMap((o) => o.efectos.filter((e) => e.tipo === "bandera").map((e) => (e as { nombre: string }).nombre))));
    // Las de la forma de la era (era_forma_*) las pone el paso de era al llegar (2026-12-24).
    for (const m of MODIFICADORES) if (!m.bandera.startsWith("era_legado_") && !m.bandera.startsWith("era_forma_")) expect(set.has(m.bandera), m.bandera).toBe(true);
  });

  it("la gravedad de cada crisis sale del estado", () => {
    const def = ERAS_DEF[0];
    const calm = { ...emptyRaw(), pop: 10, food: 400, lit: 2, fuel: 40, free: 10, adults: 10 };
    const hungry = { ...calm, food: 10, specialists: 5 };
    expect(crisisSeverity("era_crisis_hambre", hungry, def)).toBeGreaterThan(crisisSeverity("era_crisis_hambre", calm, def));
    expect(crisisSeverity("era_crisis_densidad", { ...calm, free: -3, pop: 16 }, def)).toBeGreaterThan(crisisSeverity("era_crisis_densidad", calm, def));
    expect(crisisSeverity("era_crisis_viejos", { ...calm, elders: 3 }, def)).toBeGreaterThan(crisisSeverity("era_crisis_viejos", calm, def));
    // AUD5-08: sin causa casi no pesan (sin mayores, sin saberes frágiles, con las vasijas llenas).
    expect(crisisSeverity("era_crisis_viejos", { ...calm, stories: 30 }, def)).toBeLessThanOrEqual(6);
    expect(crisisSeverity("era_crisis_saber", calm, def)).toBeLessThanOrEqual(3);
    expect(crisisSeverity("era_crisis_saber", { ...calm, fragile: 2 }, def)).toBeGreaterThanOrEqual(40);
    expect(crisisSeverity("era_crisis_hambre", calm, def)).toBe(0);
  });
});

describe("eras: guardado", () => {
  it("el bloque ida y vuelta es idéntico; uno dañado lanza", () => {
    const st = new ErasState();
    st.era = 1;
    st.phase = 2;
    st.trUsed = ["era_crisis_hambre"];
    st.history.push({ t: 5, x: "Año 1: algo" });
    const buf = st.serialize();
    const back = ErasState.deserialize(buf);
    expect(new Uint8Array(back.serialize())).toEqual(new Uint8Array(buf));
    expect(() => ErasState.deserialize(new TextEncoder().encode("{no").buffer as ArrayBuffer)).toThrow();
    expect(() => ErasState.deserialize(new TextEncoder().encode('{"f":1,"era":"x"}').buffer as ArrayBuffer)).toThrow();
  });
  it("AUD5-12: un bloque de otro formato empieza de cero en la era guardada, con su historial", () => {
    const old = { f: 0, era: 1, phase: 2, below: 7, history: [{ t: 5, x: "Año 1: entró en la Era del Asentamiento" }] };
    const st = ErasState.deserialize(new TextEncoder().encode(JSON.stringify(old)).buffer as ArrayBuffer);
    expect([st.era, st.phase, st.below, st.history.length]).toEqual([1, 0, 0, 1]);
    // Una partida con ese bloque carga, sigue y vuelve a medir su era desde ese día.
    const sim = new Sim({ w: 48, h: 48, d: 3, seed: 4, colonists: 7 });
    sim.restoreBlobs = { [ERAS_BLOB]: new TextEncoder().encode(JSON.stringify(old)).buffer as ArrayBuffer };
    registerSystems(sim);
    const e = erasOf(sim)!;
    expect(e.current()).toBe("asentamiento");
    for (let t = 0; t < 2 * TICKS_PER_DAY; t++) sim.step();
    expect(e.st.lastDay).toBe(2);
    expect(e.view().meters.length).toBe(MEDIDORES.length);
    expect(e.view().history[0].text).toContain("Asentamiento");
  });
});

// ------------------------------------------------------------------ máquina de estados (medidores forzados)

type Mode = Partial<Record<(typeof MEDIDORES)[number], number>> | null;

/** Partida chica jugada por la estrategia, con el saber de prueba y los medidores que pida `mode()`. */
/**
 * Paso de era con sentido (2026-12-24): las pruebas de la era siguiente se dan por cumplidas (`hechos`, salvo
 * `sinHechos`) y la carta de la pregunta se responde con `forma` (la primera si no se dice; "no" = "Todavía no").
 */
function forced(mode: () => Mode, saber = new SaberDoble(), setup?: (sim: Sim) => void, o: { forma?: string; sinHechos?: boolean } = {}) {
  const opts: ErasOptions = {
    saber: () => saber,
    adjust: (ms: MedidorView[]) => {
      const m = mode();
      if (!m) return;
      for (const x of ms) if (m[x.id] !== undefined) x.value = m[x.id]!;
    },
  };
  const sim = new Sim({ w: 64, h: 64, d: 4, seed: 7, colonists: 10 });
  registerSystems(sim, { eras: opts });
  setup?.(sim);
  const s = newStrategy();
  const eras = erasOf(sim)!;
  if (!o.sinHechos && eras.nextDef) eras.st.hechos = eras.nextDef.pruebas.map((p) => p.id);
  const day = () => {
    strategyDay(sim, s);
    strategyPaso(sim, eras, o.forma);
    for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
  };
  return { sim, eras, saber, day };
}

const ALL = (v: number) => ({ energia: v, poblacion: v, conocimiento: v, instituciones: v, estabilidad: v });

describe("eras: las razones de cada medidor (REV5-03)", () => {
  it("las partes que se llenan van aunque valgan 0, con lo que hay, la meta y su máximo", () => {
    const sim = new Sim({ w: 64, h: 64, d: 4, seed: 7, colonists: 10 });
    registerSystems(sim);
    const ms = erasOf(sim)!.meters();
    const pob = ms.find((m) => m.id === "poblacion")!;
    const born = pob.reasons.find((r) => r.label.startsWith("nacidos en la colonia"))!;
    expect(born).toBeDefined();
    expect(born.value).toBe(0);
    expect(born.max).toBeGreaterThan(0);
    expect(born.label).toMatch(/\(0 de \d+\)/);
    const en = ms.find((m) => m.id === "energia")!;
    expect(en.reasons.some((r) => r.label.startsWith("años con excedente (0 de "))).toBe(true);
    // Cabos de la fase 8: la parte dice cómo y cuándo se cuenta (al cerrar el año, con 10 raciones por enano).
    const exc = en.reasons.find((r) => r.label.startsWith("años con excedente"))!;
    expect(exc.nota).toContain("al cerrar cada año");
    expect(exc.nota).toContain("10 raciones");
    expect(exc.nota).toMatch(/cierra en \d+ días/);
    for (const m of ms) for (const r of m.reasons) if (r.max !== undefined) expect(r.value).toBeLessThanOrEqual(r.max);
  });
});

describe("eras: transición, fracaso, legado y retroceso", () => {
  // Meta reescrita el 2026-12-24 (paso de era con sentido): antes "todo sobre el umbral R.sostener días empieza solo";
  // ahora, con los hechos cumplidos y la salud sobre el piso de la era nueva, alguien pregunta y se elige la forma.
  it("hechos cumplidos y buena salud: alguien pregunta, se elige la forma, salen tres crisis de la forma y cambia la era", () => {
    const { sim, eras, day } = forced(() => ALL(95));
    let startDay = -1;
    const crisisTicks: number[] = [];
    let blockedDirector = false;
    for (let d = 0; d < 60 && eras.current() === "piedra_viva"; d++) {
      // Los primeros días de la transición el director acaba de sacar una carta que pausa: la crisis espera su turno.
      if (startDay >= 0 && d <= startDay + 3) eventsOf(sim)!.ctx.st.lastPause = sim.tick;
      day();
      if (startDay < 0 && eras.st.phase === EraFase.Transicion) {
        startDay = d;
        const v = eras.view();
        expect(v.totalDays).toBe(RITMO_ERAS.transicionDias);
        expect(v.stageText).toBeTruthy();
      }
      if (eventsOf(sim)!.ctx.flag(BANDERA_CRISIS_CERCA)) blockedDirector = true;
      for (const c of sim.cards) if (c.source?.startsWith("era_crisis_") && !crisisTicks.includes(c.tick)) crisisTicks.push(c.tick);
    }
    expect(startDay).toBeGreaterThanOrEqual(0);
    expect(startDay).toBeLessThan(3);
    expect(eras.current()).toBe("asentamiento");
    expect(eras.forma()).toBe("surcos");
    expect(eventsOf(sim)!.ctx.flag("era_forma_surcos")).toBe(true);
    expect(crisisTicks.length).toBe(3);
    // Las crisis son las que pone la forma elegida, una por etapa.
    const surcos = ERAS_DEF[1].formas[0];
    eras.st.trUsed.forEach((id, k) => expect(surcos.crisis[k]).toContain(id));
    // La carta de llegada dice lo que abre la era y quién nos mira ahora.
    const llegada = sim.cards.find((c) => c.source === "era_cambio")?.text ?? "";
    expect(llegada).toContain("Ahora se puede");
    expect(llegada).toContain(surcos.abre);
    // REV5-07: cada crisis dice qué hace cada opción a los medidores (lo mismo que MODIFICADORES).
    for (const c of sim.cards.filter((x) => x.source?.startsWith("era_crisis_"))) {
      expect(c.optionEffects?.length).toBe(c.options.length);
      for (const list of c.optionEffects!) for (const e of list) expect(MODIFICADORES.some((m) => m.medidor === e.meter && m.valor === e.value && m.etiqueta === e.label)).toBe(true);
    }
    // Etapas separadas (días 2, 12 y 22 de la transición, como mínimo).
    for (let k = 1; k < 3; k++) expect(crisisTicks[k] - crisisTicks[k - 1]).toBeGreaterThanOrEqual(8 * TICKS_PER_DAY);
    expect(blockedDirector).toBe(true);
    expect(eras.st.trUsed.length).toBe(3);
    const v = eras.view();
    expect(v.era).toBe("asentamiento");
    expect(v.eraName).toBe("Era del Asentamiento");
    expect(v.legacy).toBeDefined();
    expect(v.history.length).toBeGreaterThanOrEqual(2);
    expect(v.meters.length).toBe(5);
    expect(v.meters[0].threshold).toBe(ERAS_DEF[1].umbral.energia);
    const ids = chronicleOf(sim).map((c) => c.e);
    expect(ids).toContain("era_transicion_inicio");
    expect(ids).toContain("era_cambio");
    expect(sim.cards.some((c) => c.source === "era_cambio") || sim.log.some((l) => /era/i.test(l))).toBe(true);
  }, 60_000);

  it("un medidor cae durante la transición: aviso, fracaso, se olvida un saber y hay que esperar", () => {
    let drop = false;
    // Meta reescrita el 2026-12-24: el cambio fracasa bajo el PISO de la era nueva (30), no bajo su umbral.
    const { sim, eras, saber, day } = forced(() => (drop ? { ...ALL(90), energia: 20 } : ALL(90)));
    let d = 0;
    for (; d < 20 && eras.st.phase !== EraFase.Transicion; d++) day();
    expect(eras.st.phase).toBe(EraFase.Transicion);
    for (let k = 0; k < 8; k++) day();
    drop = true;
    let warned = false;
    let sawRecover = false;
    for (let k = 0; k < RITMO_ERAS.flaquea + 1 && eras.st.phase === EraFase.Transicion; k++) {
      day();
      if (sim.cards.some((c) => c.source === "era_flaquea")) warned = true;
      // REV5-07: la vista dice qué está bajo el umbral y cuántos días quedan para recuperarlo.
      if (eras.st.phase === EraFase.Transicion && eras.st.trWeak > 0) {
        const v = eras.view();
        expect(v.under).toContain("energia");
        expect(v.weakDaysLeft).toBe(Math.max(1, RITMO_ERAS.flaquea - eras.st.trWeak));
        sawRecover = true;
      }
    }
    expect(warned).toBe(true);
    expect(sawRecover).toBe(true);
    // REV5-12: la carta del fracaso dice qué se olvidó y por qué.
    expect(sim.cards.find((c) => c.source === "era_fracaso")?.text).toMatch(/Con el cambio fallido, el clan dejó de practicar .* vuelve como idea/);
    expect(eras.st.phase).toBe(EraFase.Estable);
    expect(eras.current()).toBe("piedra_viva");
    expect(saber.forgotten).toEqual([{ era: "asentamiento", n: 1 }]);
    expect(chronicleOf(sim).some((c) => c.e === "era_fracaso")).toBe(true);
    // Enfriamiento: con todo alto otra vez, no vuelve a empezar hasta que pasen los días de espera.
    drop = false;
    for (let k = 0; k < RITMO_ERAS.enfriamiento - 2; k++) {
      day();
      expect(eras.st.phase).toBe(EraFase.Estable);
    }
    for (let k = 0; k < RITMO_ERAS.sostener + 4; k++) day();
    expect(eras.st.phase).toBe(EraFase.Transicion);
  }, 60_000);

  it("bajo el piso en la segunda era: aviso, cuenta atrás visible y retroceso con saber olvidado", () => {
    const saber = new SaberDoble();
    saber.known.asentamiento = 6;
    const { sim, eras, day } = forced(
      () => ({ ...ALL(50), estabilidad: 10 }),
      saber,
      (s) => {
        erasOf(s)!.st.era = 1;
      },
    );
    let warnedAt = -1;
    let countdownAt = -1;
    for (let d = 0; d < 60 && eras.current() === "asentamiento"; d++) {
      day();
      if (warnedAt < 0 && sim.cards.some((c) => c.source === "era_aviso_piso")) warnedAt = d;
      if (countdownAt < 0 && eras.st.phase === EraFase.Retroceso) {
        countdownAt = d;
        const v = eras.view();
        expect(v.phase).toBe(EraFase.Retroceso);
        expect(v.totalDays).toBe(RITMO_ERAS.retroceso);
        expect(v.stageText).toMatch(/Faltan \d+ días/);
      }
    }
    expect(warnedAt).toBeGreaterThanOrEqual(0);
    expect(countdownAt).toBeGreaterThan(warnedAt);
    expect(eras.current()).toBe("piedra_viva");
    expect(saber.forgotten).toEqual([{ era: "asentamiento", n: 3 }]);
    expect(eras.view().history.some((h) => /volvió a la Era de la Piedra Viva/.test(h.text))).toBe(true);
    expect(chronicleOf(sim).some((c) => c.e === "era_retroceso")).toBe(true);
  }, 60_000);

  it("la cuenta atrás se cancela si todo vuelve sobre el piso unos días", () => {
    let low = true;
    const { sim, eras, day } = forced(
      () => (low ? { ...ALL(50), energia: 5 } : ALL(50)),
      new SaberDoble(),
      (s) => {
        erasOf(s)!.st.era = 1;
      },
    );
    for (let d = 0; d < 20 && eras.st.phase !== EraFase.Retroceso; d++) day();
    expect(eras.st.phase).toBe(EraFase.Retroceso);
    low = false;
    for (let d = 0; d < RITMO_ERAS.recupera + 1; d++) day();
    expect(eras.st.phase).toBe(EraFase.Estable);
    expect(eras.current()).toBe("asentamiento");
    // REV5-15: la causa dice lo que pasó de verdad.
    expect(sim.cards.find((c) => c.source === "era_retroceso_evitado")?.cause).toContain(`${RITMO_ERAS.recupera} días seguidos sobre el piso`);
  }, 60_000);
});

// ------------------------------------------------------------------ el director sabe en qué era está (AUD5-07)

describe("eras: el director y los encargos siguen a la era", () => {
  it("después del cambio de era sigue sacando cartas, con las plantillas, encargos e hitos de la era 2", () => {
    const sim = new Sim({ w: 64, h: 64, d: 4, seed: 11, colonists: 12 });
    registerSystems(sim);
    const ev = eventsOf(sim)!;
    const s = newStrategy();
    const day = () => {
      strategyDay(sim, s);
      for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
    };
    for (let d = 0; d < 10; d++) day();
    expect(ev.ctx.eraNum()).toBe(1);
    // Cambio de era (como lo deja completeTransition).
    erasOf(sim)!.st.era = 1;
    expect(ev.ctx.eraNum()).toBe(2);
    const from = sim.tick;
    sim.stock.food += 400; // que la comida no sea lo único que pasa
    // Fase 6f: los bancales dan la comida justa (ECON-01: 10 a 60 días por cabeza), y esta colonia forzada a la era 2
    // en el día 10 quedaba con la energía bajo el piso y volvía a la era 1 (un retroceso que la prueba no busca). Con
    // la despensa a 50 días por enano (lo que pide la era) la energía se sostiene, como antes con el huerto que sobraba.
    for (let d = 0; d < 90; d++) {
      sim.stock.food = Math.max(sim.stock.food, sim.agents.alive * 50);
      day();
    }
    const fired = chronicleOf(sim).filter((c) => c.t >= from && TEMPLATES.has(c.e) && !c.e.startsWith("era_"));
    expect(fired.length).toBeGreaterThan(5);
    for (const c of fired) expect(TEMPLATES.get(c.e)!.eras, c.e).toContain(2);
    for (const g of ev.goals.offeredView()) expect(METAS.get(g.id)!.eras, g.id).toContain(2);
    const hitos = ev.goals.hitosView();
    expect(hitos.length).toBeGreaterThan(0);
    for (const h of hitos) expect(METAS.get(h.id)!.eras, h.id).toEqual([2]);
    expect(hitos.some((h) => h.categoria === "era")).toBe(false);
  }, 120_000);
});

// ------------------------------------------------------------------ determinismo y guardado

describe("eras: determinismo y guardar y seguir", () => {
  it("misma semilla, misma transición forzada: misma huella", () => {
    const run = () => {
      const sim = new Sim({ w: 64, h: 64, d: 4, seed: 11, colonists: 10 });
      registerSystems(sim);
      const s = newStrategy();
      for (let d = 0; d < 20; d++) {
        strategyDay(sim, s);
        if (d === 2) erasOf(sim)!.forceTransition();
        for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
      }
      return { h: stateHash(sim), st: new Uint8Array(sim.saveHooks.get(ERAS_BLOB)!()) };
    };
    const a = run();
    const b = run();
    expect(a.h).toBe(b.h);
    expect(a.st).toEqual(b.st);
  }, 60_000);

  it("guardar a mitad de la transición (con una crisis pendiente) y seguir = no guardar", () => {
    const base = strategyCase(5, 12 * TICKS_PER_DAY, [3 * TICKS_PER_DAY + 500, 9 * TICKS_PER_DAY + 77], 60);
    const r = checkSaveResume({ ...base, setup: (sim) => erasOf(sim)!.forceTransition() });
    expect(r.diverged).toBeNull();
    const eras = erasOf(r.reference)!;
    expect(eras.st.trUsed.length).toBeGreaterThanOrEqual(1);
  }, 120_000);
});

// ------------------------------------------------------------------ condición de la fase (corta)

describe("eras: condición de la fase 5 (versión corta)", () => {
  it("una colonia bien jugada pasa a la Era del Asentamiento en pocos años", () => {
    const r = playEras(2, 6, { inquire: true, daily: (_s, _d, eras) => eras.current() === "asentamiento" });
    expect(r.extinctAt).toBeNull();
    expect(r.settledAt, `transición: ${r.transitionAt}`).not.toBeNull();
    expect(r.settledAt!).toBeLessThanOrEqual(6);
    expect(r.log).toContain("era_transicion_inicio");
    expect(r.log).toContain("era_cambio");
    expect(r.sim.tick).toBeGreaterThan(TICKS_PER_YEAR);
  }, 120_000);
});
