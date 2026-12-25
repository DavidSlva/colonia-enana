/**
 * El paso de era con sentido (decisión del 24 de diciembre de 2026, alternativa A): las pruebas que quedan, la
 * pregunta con nombre y sus formas, el precio de "Todavía no", lo que rompe cada forma, la forma que se guarda (y la
 * que reciben las partidas viejas) y el efecto medible de cada forma. Pruebas rápidas: partidas chicas de pocos días.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { stateHash } from "../hash";
import { TICKS_PER_DAY } from "../calendar";
import { chronicleOf, eventsOf } from "../events";
import { ERAS_BLOB, EraFase, MEDIDORES, type MedidorView } from "../saber/api";
import { CAOS_PASO, EFECTO_FORMA, ERAS_DEF, PASO_TX, PRECIO_NO, TODAVIA_NO } from "../../content/eras";
import { Activity } from "../agents";
import { erasOf, ErasState, formaDe, tieneForma, type ErasOptions } from ".";
import { newStrategy, strategyDay } from "../testing/estrategia";
import { checkSaveResume, strategyCase } from "../testing/guardado";
import { strategyPaso } from "../testing/eras";
import { spoilageOf } from "../systems/lugar";
import type { DificultadId } from "../../content/dificultad";

const ALTO = 90;

/** Partida chica con los medidores en alto (la salud no estorba) y, si se pide, las pruebas ya cumplidas. */
function partida(o: { hechos?: boolean; forma?: string; dificultad?: DificultadId; seed?: number; responder?: boolean } = {}) {
  const opts: ErasOptions = { adjust: (ms: MedidorView[]) => ms.forEach((m) => (m.value = ALTO)) };
  const sim = new Sim({ w: 64, h: 64, d: 4, seed: o.seed ?? 7, colonists: 10 });
  registerSystems(sim, { eras: opts, ...(o.dificultad ? { dificultad: o.dificultad } : {}) });
  const eras = erasOf(sim)!;
  if (o.hechos) eras.st.hechos = ERAS_DEF[1].pruebas.map((p) => p.id);
  const s = newStrategy();
  const day = () => {
    strategyDay(sim, s);
    if (o.responder !== false) strategyPaso(sim, eras, o.forma);
    for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
  };
  return { sim, eras, day };
}

describe("paso de era: datos", () => {
  it("el Asentamiento pide 4 hechos y tiene 3 formas con lo que abren, cuestan y pierden; el Bronce se juega y tiene salida; la última es la de las Estrellas Profundas", () => {
    const a = ERAS_DEF[1];
    expect(a.pruebas.length).toBe(4);
    expect(a.formas.map((f) => f.id)).toEqual(["surcos", "comun", "mayores"]);
    for (const f of a.formas) {
      expect(f.abre && f.cuesta && f.pierde).toBeTruthy();
      expect(f.crisis.length).toBe(3);
    }
    expect(a.pregunta.titulo).toBe("¿Nos asentamos?");
    expect(a.salida).toBe(true); // Bronce jugable (2026-12-25): 10a y 10c miden sus pruebas
    const b = ERAS_DEF[2];
    expect(b.pruebas.length).toBeGreaterThanOrEqual(3);
    expect(b.formas.length).toBeGreaterThanOrEqual(2);
    expect(b.pruebas.some((p) => p.medida.k === "gancho")).toBe(true);
    // Eras jugables (2026-12-25): el Hierro y las que siguen están en ERAS; la última era (sin salida) es la novena.
    expect(b.salida).toBe(true);
    expect(ERAS_DEF.map((e) => e.salida)).toEqual([true, true, true, true, true, true, true, true, false]);
  });
});

describe("paso de era: las pruebas y la pregunta", () => {
  it("las pruebas se miden y, una vez cumplidas, quedan; la vista las da con ✓/✗ y su línea", () => {
    const { eras, day } = partida({ responder: false });
    day();
    day();
    const v = eras.view();
    expect(v.pruebas?.length).toBe(4);
    for (const p of v.pruebas!) expect(p.linea.length).toBeGreaterThan(0);
    // Diez enanos al llegar: "Diez enanos o uno nacido aquí" está cumplido desde el primer día.
    expect(eras.st.hechos).toContain("gente");
    expect(v.pruebas!.find((p) => p.id === "gente")!.ok).toBe(true);
    expect(v.paso?.estado).toBe("faltan");
    // El fuego se cuenta día a día en la misma hoguera.
    for (let d = 0; d < 6; d++) day();
    expect(eras.st.fuegoPos).toBeGreaterThanOrEqual(0);
    expect(eras.st.fuegoDias).toBeGreaterThan(0);
    expect(v.next?.name).toBe("Era del Asentamiento");
    expect(eras.st.phase).toBe(EraFase.Estable);
  }, 60_000);

  it("con los hechos y la salud, alguien con nombre trae la carta con las formas y «Todavía no» (la que se elige sola)", () => {
    const { sim, eras, day } = partida({ hechos: true, responder: false });
    day();
    const c = sim.cards.find((x) => x.id === eras.st.pideCard)!;
    expect(c).toBeDefined();
    expect(c.title).toBe("¿Nos asentamos?");
    expect(c.options).toEqual([...ERAS_DEF[1].formas.map((f) => f.nombre), TODAVIA_NO]);
    expect(c.optionNotes?.length).toBe(c.options.length);
    expect(c.optionNotes![0]).toContain("＋");
    expect(c.auto).toBe(ERAS_DEF[1].formas.length);
    expect(c.personId).toBeGreaterThanOrEqual(0);
    expect(c.text).toContain(sim.names[c.personId!]);
    expect(c.cause).toBeTruthy();
    expect(eras.view().paso?.estado).toBe("carta");
    // No hay transición sola mientras nadie responde.
    for (let d = 0; d < 3; d++) day();
    expect(eras.st.phase).toBe(EraFase.Estable);
  }, 60_000);

  it("sin la salud del Asentamiento (un medidor bajo su piso), nadie pregunta aunque estén los hechos", () => {
    const opts: ErasOptions = { adjust: (ms) => ms.forEach((m) => (m.value = m.id === "estabilidad" ? 10 : ALTO)) };
    const sim = new Sim({ w: 64, h: 64, d: 4, seed: 7, colonists: 10 });
    registerSystems(sim, { eras: opts });
    const eras = erasOf(sim)!;
    eras.st.hechos = ERAS_DEF[1].pruebas.map((p) => p.id);
    for (let t = 0; t < 3 * TICKS_PER_DAY; t++) sim.step();
    expect(eras.st.pideCard).toBe(-1);
    expect(eras.view().paso?.estado).toBe("salud");
    expect(eras.view().paso?.texto).toContain("estabilidad");
  }, 60_000);
});

describe("paso de era: «Todavía no» y su precio", () => {
  it("clásico: la colonia sigue; al rato un joven se va con un clan, sin aviso, con su causa, y los vecinos se arman", () => {
    const { sim, eras, day } = partida({ hechos: true, forma: "no" });
    day();
    day();
    expect(eras.st.noVeces).toBe(1);
    expect(eras.st.phase).toBe(EraFase.Estable);
    expect(sim.cards.some((c) => c.source === "era_paso_no")).toBe(true);
    expect(eras.view().paso?.estado).toBe("no");
    for (let d = 0; d < PRECIO_NO.primero + 1; d++) day();
    const ids = chronicleOf(sim).map((c) => c.e);
    expect(ids).not.toContain("era_paso_aviso");
    expect(ids).toContain("era_paso_se_va");
    const se = sim.cards.find((c) => c.source === "era_paso_se_va");
    expect(se?.cause).toBeTruthy();
    // Quien se fue ya no está en el mapa.
    expect(eventsOf(sim)!.ctx.agentOf(se!.personId!)).toBeLessThan(0);
    expect(eras.st.vecinos).toBe(1);
    expect(eras.eraDeLosClanes()).toBe(1);
    // Vuelven a preguntar.
    for (let d = 0; d < PRECIO_NO.repregunta - PRECIO_NO.primero + 2; d++) day();
    expect(eras.st.noVeces).toBeGreaterThanOrEqual(2);
  }, 120_000);

  it("calmo: el que se iría avisa antes con su nombre", () => {
    const { sim, eras, day } = partida({ hechos: true, forma: "no", dificultad: "calmo" });
    for (let d = 0; d < PRECIO_NO.primero + 2; d++) day();
    const ids = chronicleOf(sim).map((c) => c.e);
    expect(ids).toContain("era_paso_aviso");
    expect(ids).toContain("era_paso_se_va");
    expect(ids.indexOf("era_paso_aviso")).toBeLessThan(ids.indexOf("era_paso_se_va"));
    expect(eras.st.noVeces).toBe(1);
  }, 120_000);
});

describe("paso de era: lo que rompe cada forma", () => {
  for (const [forma, dif] of [
    ["mayores", "clasico"],
    ["surcos", "clasico"],
    ["comun", "calmo"],
  ] as const)
    it(`${forma} (${dif}): a mitad del paso alguien se va, con la causa después${dif === "calmo" ? " y aviso antes" : " y sin aviso"}`, () => {
      const { sim, eras, day } = partida({ hechos: true, forma, dificultad: dif });
      let d = 0;
      for (; d < 5 && eras.st.phase !== EraFase.Transicion; d++) day();
      expect(eras.st.phase).toBe(EraFase.Transicion);
      expect(eras.st.elegida).toBe(forma);
      for (let k = 0; k < CAOS_PASO.dia + 2; k++) day();
      const ids = chronicleOf(sim).map((c) => c.e);
      expect(ids.includes("era_caos_aviso")).toBe(dif === "calmo");
      const caos = sim.cards.find((c) => c.source === "era_caos");
      // "surcos": se van los mayores si los hay; la partida de 10 llegados puede no tenerlos.
      if (caos) {
        expect(caos.cause).toBeTruthy();
        expect(eventsOf(sim)!.ctx.agentOf(caos.personId!)).toBeLessThan(0);
      } else expect(forma).toBe("surcos");
      expect(eras.st.caos).toBe(2);
    }, 120_000);
});

describe("paso de era: el clan que se parte y el tope de los que se van", () => {
  it("si muere más de un tercio de los adultos en el paso, el clan se parte y el paso fracasa con esa causa", () => {
    const { sim, eras, day } = partida({ hechos: true, forma: "comun" });
    for (let d = 0; d < 5 && eras.st.phase !== EraFase.Transicion; d++) day();
    expect(eras.st.phase).toBe(EraFase.Transicion);
    const kill = eventsOf(sim)!.ctx.hooks.kill!;
    const ag = sim.agents;
    const vivos = () => [...Array(ag.count).keys()].filter((a) => ag.activity[a] !== Activity.Dead && ag.tier[a] !== 0);
    const n = Math.ceil(eras.st.trAdultos / 2);
    for (const a of vivos().slice(0, n)) kill(a, "un accidente", "Murió en el derrumbe de la galería vieja.");
    day();
    day();
    expect(eras.st.phase).toBe(EraFase.Estable);
    expect(eras.current()).toBe("piedra_viva");
    expect(sim.cards.find((c) => c.source === "era_fracaso")?.text).toContain(PASO_TX.parte);
  }, 60_000);

  it("«Todavía no» para siempre: se van como mucho unos pocos; después solo crecen los vecinos", () => {
    const { eras, day } = partida({ hechos: true, forma: "no", seed: 3 });
    eras.st.seVan = PRECIO_NO.seVanTope; // ya se fueron los que se iban a ir
    const vivos0 = eras.st.seVan;
    for (let d = 0; d < PRECIO_NO.primero + 2; d++) day();
    expect(eras.st.seVan).toBe(vivos0);
    expect(eras.st.vecinos).toBe(1);
  }, 60_000);
});

describe("paso de era: la forma que queda", () => {
  it("al llegar, la forma se guarda, pone su bandera y se lee desde los otros sistemas", () => {
    const { sim, eras, day } = partida({ hechos: true, forma: "comun" });
    for (let d = 0; d < 40 && eras.current() === "piedra_viva"; d++) day();
    expect(eras.current()).toBe("asentamiento");
    expect(eras.forma()).toBe("comun");
    expect(formaDe(sim)).toBe("comun");
    expect(tieneForma(sim, "comun")).toBe(true);
    expect(eventsOf(sim)!.ctx.flag("era_forma_comun")).toBe(true);
    expect(eras.view().forma?.nombre).toBe("Lo de todos");
    expect(eras.view().nosMiran).toBeTruthy();
  }, 120_000);

  it("efectos medibles: lo de todos pudre menos lo crudo", () => {
    const { sim, eras } = partida();
    sim.stock.food = 500;
    const sin = spoilageOf(sim).loss;
    eras.st.era = 1;
    eras.st.formas = ["", "comun"];
    const con = spoilageOf(sim).loss;
    expect(con).toBeLessThanOrEqual(Math.ceil((sin * EFECTO_FORMA.pudrePct) / 100));
    expect(con).toBeLessThan(sin || 1);
  });

  it("FORMAT 1 → 2: una partida guardada ya asentada recibe «Lo de todos» y se cuenta en su historia", () => {
    const viejo = { f: 1, era: 1, phase: 0, history: [{ t: 5, x: "Año 1: entró en la Era del Asentamiento" }], trUsed: [] };
    const st = ErasState.deserialize(new TextEncoder().encode(JSON.stringify(viejo)).buffer as ArrayBuffer);
    expect(st.migrada).toBe(1);
    const sim = new Sim({ w: 48, h: 48, d: 3, seed: 4, colonists: 7 });
    sim.restoreBlobs = { [ERAS_BLOB]: new TextEncoder().encode(JSON.stringify(viejo)).buffer as ArrayBuffer };
    registerSystems(sim);
    const e = erasOf(sim)!;
    for (let t = 0; t < 2 * TICKS_PER_DAY; t++) sim.step();
    expect(e.forma()).toBe("comun");
    expect(e.st.migrada).toBe(0);
    expect(e.view().history.some((h) => h.text.includes("Lo de todos"))).toBe(true);
    expect(e.view().meters.length).toBe(MEDIDORES.length);
    // Y lo nuevo guarda y vuelve a cargar igual.
    const st2 = ErasState.deserialize(e.st.serialize());
    expect(st2.formas).toEqual(["", "comun"]);
  }, 60_000);
});

describe("paso de era: determinismo y guardar y seguir", () => {
  it("misma semilla, mismo «Todavía no» y su precio: misma huella", () => {
    const run = () => {
      const { sim, day } = partida({ hechos: true, forma: "no", seed: 9 });
      for (let d = 0; d < PRECIO_NO.primero + 3; d++) day();
      return stateHash(sim);
    };
    expect(run()).toBe(run());
  }, 120_000);

  it("guardar con la carta de la pregunta abierta y a mitad del paso, y seguir = no guardar", () => {
    const base = strategyCase(5, 20 * TICKS_PER_DAY, [1 * TICKS_PER_DAY + 300, 15 * TICKS_PER_DAY + 77], 120);
    const r = checkSaveResume({
      ...base,
      register: { eras: { adjust: (ms) => ms.forEach((m) => (m.value = ALTO)) } },
      setup: (sim) => (erasOf(sim)!.st.hechos = ERAS_DEF[1].pruebas.map((p) => p.id)),
      daily: (sim, s) => {
        base.daily!(sim, s);
        // Responde al día siguiente de la carta (la carta queda abierta en la primera copia; sola, a los 2 días, sería "Todavía no").
        const e = erasOf(sim)!;
        if (e.st.pideCard >= 0 && sim.tick - e.st.pideAt >= TICKS_PER_DAY / 2) strategyPaso(sim, e, "mayores");
      },
    });
    expect(r.diverged).toBeNull();
    const e = erasOf(r.reference)!;
    expect(e.st.phase === EraFase.Transicion || e.current() === "asentamiento").toBe(true);
    expect(e.st.elegida || e.forma()).toBe("mayores");
  }, 240_000);
});
