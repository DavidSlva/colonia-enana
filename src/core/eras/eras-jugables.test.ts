/**
 * Eras jugables (2026-12-25, rama `eras-jugables`): las eras 4 a 9 en el juego. El Bronce tiene salida; cada paso
 * (Bronce → Hierro → Gremios → Pólvora → Vapor → Rayo → Estrellas Profundas) tiene sus pruebas medidas por algún
 * tramo, su carta con nombre y sus formas, las crisis de la forma y lo que rompe a mitad del paso. Los saberes de cada
 * era se indagan desde su era (lo que pide el paso, una antes). Desde el Vapor la potencia de la red entra al medidor
 * de energía. La cadena se prueba con las eras puestas a mano (como bronce.test.ts pone el Asentamiento).
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { registerSystems, type RegisterOptions } from "../systems";
import { TICKS_PER_DAY } from "../calendar";
import { Tier, Activity } from "../agents";
import { saberOf } from "../saber";
import { ERAS, EraFase, type MedidorView } from "../saber/api";
import { stoneAgeOf } from "../systems/stoneage";
import { generateWorld, suggestSites, siteAt } from "../world";
import { TEMPLATES } from "../events/director";
import { medirPruebaGancho } from "../edades/api";
import { ganchosIndustria, medirPruebaIndustria } from "../industria/api";
import { darGremios } from "../gremios/testkit";
import { darFuerza } from "../fuerza/testkit";
import { darVapor } from "../vapor/testkit";
import { darRayo } from "../rayo/testkit";
import { darSellado } from "../sellado/testkit";
import { darSucio } from "../sucio/testkit";
import { trenOf } from "../tren";
import { escritoOf } from "../escrito";
import { esCrisisDeEra } from "../autopause";
import { stateHash } from "../hash";
import { worldCase } from "../testing/guardado";
import { erasOf, crisisSeverity } from ".";
import { strategyPaso } from "../testing/eras";
import { emptyRaw } from "./meters";
import { CAOS_QUIEN, CAOS_TX, CRISIS_ETAPA, ERAS_DEF, EVENTOS_ERAS } from "../../content/eras";
import { DESCUBRIMIENTOS, SABER_FUTURO } from "../../content/saber";
import { IDS_SABER_ERAS, PIDE_EL_PASO } from "../../content/saber-eras";

const IDX = new Map(DESCUBRIMIENTOS.map((d, i) => [d.id, i]));
const DEF = new Map(DESCUBRIMIENTOS.map((d) => [d.id, d]));
const eraDe = (id: string) => (ERAS as readonly string[]).indexOf(DEF.get(id)!.era);

function vivosN0(sim: Sim): number[] {
  const out: number[] = [];
  for (let a = 0; a < sim.agents.count; a++) if (sim.agents.tier[a] === Tier.Detailed && sim.agents.activity[a] !== Activity.Dead) out.push(sim.agents.nameId[a]);
  return out;
}

function dar(sim: Sim, ids: readonly string[]): void {
  const s = saberOf(sim)!;
  for (const p of vivosN0(sim)) for (const id of ids) s.darSaber(p, IDX.get(id)!);
  s.run();
}

/** Todo lo que pide `id` (recursivo), sin él. */
function cadena(id: string, out = new Set<string>()): Set<string> {
  for (const g of DEF.get(id)!.requires) for (const r of g) if (!out.has(r)) {
    out.add(r);
    cadena(r, out);
  }
  return out;
}

/** Una colonia en el lugar de siempre con la salud alta (como `asentada` de bronce.test.ts), puesta en la era `era`. */
function puesta(era: number, colonos = 16, seed = 3) {
  const world = generateWorld(seed);
  const s = suggestSites(world)[0];
  const sim = new Sim({ w: 64, h: 64, d: 4, seed, colonists: colonos, site: siteAt(world, s.x, s.y) });
  registerSystems(sim, { cava: false, eras: { adjust: (ms: MedidorView[]) => ms.forEach((m) => (m.value = Math.max(m.value, 90))) } });
  const eras = erasOf(sim)!;
  eras.st.era = era;
  eras.st.formas = ERAS_DEF.slice(0, era + 1).map((d, k) => (k === 0 ? "" : d.formas[0].id));
  sim.stock.food = 4000;
  sim.stock.stone = 300;
  return { sim, eras };
}

function dia(sim: Sim, forma?: string): void {
  for (let t = 0; t < TICKS_PER_DAY; t++) {
    if (sim.tick % 50 === 0) {
      const sa = stoneAgeOf(sim);
      if (sa && sa.fuel < 30) sa.fuel = 60;
      // La comida se pudre y la colonia no cultiva sola: la despensa se repone (la prueba mide el paso, no el hambre).
      if (sim.stock.food < 2000) sim.stock.food = 4000;
      if (forma) strategyPaso(sim, erasOf(sim), forma);
    }
    sim.step();
  }
}

describe("Eras jugables: los datos de las eras 4 a 9", () => {
  it("nueve eras; solo la última sin salida; metas que suman y piso bajo el umbral", () => {
    expect(ERAS_DEF.map((d) => d.id)).toEqual([...ERAS]);
    expect(ERAS_DEF.filter((d) => !d.salida).map((d) => d.id)).toEqual(["estrellas_profundas"]);
    for (const d of ERAS_DEF.slice(3)) {
      expect(Object.values(d.metas.claves).reduce((a, b) => a + (b ?? 0), 0), d.id).toBe(100);
      for (const m of Object.keys(d.piso) as (keyof typeof d.piso)[]) expect(d.piso[m]).toBeLessThan(d.umbral[m]);
      expect(d.pruebas.length).toBeGreaterThanOrEqual(3);
      expect(d.formas.length).toBeGreaterThanOrEqual(2);
    }
    // Desde el Vapor, la potencia por enano.
    expect(ERAS_DEF.map((d) => !!d.metas.potenciaPorEnano)).toEqual([false, false, false, false, false, false, true, true, true]);
  });

  it("cada forma tiene sus crisis escritas, de su paso y con etapa y gravedad, y lo que rompe con quién se va", () => {
    const raw = { ...emptyRaw(), pop: 30, adults: 20, specialists: 6, elders: 3, stories: 10, fuel: 10, food: 100 };
    ERAS_DEF.forEach((d, k) => {
      if (k < 3) return;
      for (const f of d.formas) {
        for (const etapa of f.crisis)
          for (const id of etapa) {
            const t = TEMPLATES.get(id);
            expect(t, `${f.id}: ${id}`).toBeTruthy();
            expect(t!.eras, id).toEqual([k]);
            expect(t!.soloEncadenado, id).toBe(true);
            expect(CRISIS_ETAPA[id], id).toBeGreaterThan(0);
            expect(crisisSeverity(id, raw, ERAS_DEF[k - 1]), id).toBeGreaterThan(0);
            expect(esCrisisDeEra(id), id).toBe(true);
          }
        expect(CAOS_TX[f.caos], f.caos).toBeDefined();
        expect(CAOS_QUIEN[f.caos], f.caos).toBeDefined();
      }
    });
    // Ninguna plantilla de crisis sin forma que la pida.
    const pedidas = new Set(ERAS_DEF.flatMap((d) => d.formas.flatMap((f) => f.crisis.flat())));
    for (const t of EVENTOS_ERAS) if (/^era[4-9]_/.test(t.id)) expect(pedidas.has(t.id), t.id).toBe(true);
  });

  it("los saberes de las eras 4 a 9 salieron de SABER_FUTURO; lo que piden las pruebas se indaga antes de cruzar", () => {
    for (const id of IDS_SABER_ERAS) {
      expect(DEF.has(id), id).toBe(true);
      expect(SABER_FUTURO.some((s) => s.id === id), id).toBe(false);
      expect(DEF.get(id)!.seVe?.vista, id).toBeTruthy();
    }
    // Lo que pide el paso: de la era de destino como mucho, y todo lo que necesita antes ya está a mano una era antes.
    for (const id of PIDE_EL_PASO) {
      const e = eraDe(id);
      for (const r of cadena(id)) expect(eraDe(r) <= e - 1 || (PIDE_EL_PASO.includes(r) && eraDe(r) === e), `${id} pide ${r}`).toBe(true);
    }
    // Las pruebas de saber de cada paso: sabidos en la era de antes.
    ERAS_DEF.forEach((d, k) => {
      for (const p of d.pruebas) if (p.medida.k === "saber") for (const id of p.medida.ids) expect(eraDe(id) <= k - 1 || PIDE_EL_PASO.includes(id), `${d.id}: ${id}`).toBe(true);
    });
  });
});

describe("Eras jugables: cada prueba tiene quien la mida", () => {
  it("con los tramos despiertos, toda prueba de gancho de las eras 4 a 9 la mide un tramo, con su línea", () => {
    const { sim } = puesta(2, 12);
    darGremios(sim);
    darFuerza(sim);
    darVapor(sim);
    darRayo(sim);
    darSellado(sim);
    darSucio(sim);
    expect(trenOf(sim)).toBeTruthy();
    expect(escritoOf(sim)).toBeTruthy();
    dia(sim);
    const ids: string[] = [];
    for (const d of ERAS_DEF.slice(3))
      for (const p of d.pruebas) {
        if (p.medida.k !== "gancho") continue;
        const m = medirPruebaGancho(sim, p.id) ?? medirPruebaIndustria(sim, p.id);
        expect(m, `${d.id}: ${p.id}`).toBeTruthy();
        expect(m!.linea.length, p.id).toBeGreaterThan(0);
        expect(m!.linea, p.id).not.toMatch(/Todavía no se puede|todavía no\.$/);
        ids.push(p.id);
      }
    expect(ids).toEqual(expect.arrayContaining(["hierro", "rueda_agua", "gremio_archivo", "molino", "bosque", "prensa", "academia", "papel", "vapor_bestia", "rayo_dinamo", "rayo_telegrafo", "rayo_limpia", "estrellas_agua", "estrellas_aire"]));
  }, 120_000);

  it("el archivo de veinte tablillas vale la prueba del gremio (10c compone con 10g)", () => {
    const { sim } = puesta(3, 12);
    const e = escritoOf(sim)!;
    const antes = medirPruebaGancho(sim, "gremio_archivo")!;
    expect(antes.ok).toBe(false);
    for (let k = 0; k < 20; k++) e.tab.push({ d: 0, a: 0, dia: 0, c: true } as (typeof e.tab)[number]);
    const despues = medirPruebaGancho(sim, "gremio_archivo")!;
    expect(despues.ok).toBe(true);
    expect(despues.linea).toMatch(/20 tablillas/);
  }, 60_000);
});

describe("Eras jugables: los saberes se indagan en su era", () => {
  it("del Bronce al Vapor: lo del paso una era antes, lo demás solo en su era", () => {
    const { sim, eras } = puesta(2, 12);
    const s = saberOf(sim)!;
    const ok = (id: string) => s.available(IDX.get(id)!);
    // Todo lo de antes del Hierro (y lo que piden los del Hierro), sabido.
    const hasta = (e: number) => DESCUBRIMIENTOS.filter((d) => (ERAS as readonly string[]).indexOf(d.era) <= e && d.domain !== "arcano").map((d) => d.id);
    dar(sim, hasta(2));
    expect(ok("hierro")).toBe(true); // lo pide el paso al Hierro
    expect(ok("tonel")).toBe(false); // del Hierro, sin prueba
    eras.st.era = 3;
    dar(sim, hasta(3));
    expect(ok("gremio")).toBe(true);
    expect(ok("horno_alto")).toBe(false);
    eras.st.era = 5;
    dar(sim, hasta(5));
    expect(ok("bomba_fuego")).toBe(true);
    expect(ok("caldera")).toBe(false);
    eras.st.era = 6;
    dar(sim, ["bomba_fuego", "coque", "valvula"]);
    expect(ok("caldera")).toBe(true);
  }, 120_000);
});

describe("Eras jugables: de punta a punta, paso por paso", () => {
  it("del Bronce a las Estrellas Profundas: pregunta con nombre, forma, sus crisis y la llegada", () => {
    const { sim, eras } = puesta(2, 40);
    for (let k = 2; k < 8; k++) {
      const nx = ERAS_DEF[k + 1];
      const forma = nx.formas[0];
      expect(eras.current()).toBe(ERAS_DEF[k].id);
      // Las pruebas, cumplidas a mano (los hechos quedan); la pregunta llega cuando la salud está sobre el piso.
      eras.st.hechos = nx.pruebas.map((p) => p.id);
      eras.st.coolUntil = 0;
      eras.st.noProx = 0;
      let titulo = "";
      let opciones: string[] = [];
      for (let d = 0; d < 10 && eras.st.pideCard < 0; d++) dia(sim);
      expect(eras.st.pideCard, nx.id).toBeGreaterThanOrEqual(0);
      const c = sim.cards.find((x) => x.id === eras.st.pideCard)!;
      titulo = c.title;
      opciones = c.options;
      expect(titulo).toBe(nx.pregunta.titulo);
      expect(opciones).toEqual([...nx.formas.map((f) => f.nombre), "Todavía no"]);
      strategyPaso(sim, eras, forma.id);
      expect(eras.st.phase, nx.id).toBe(EraFase.Transicion);
      for (let d = 0; d < 45 && eras.current() !== nx.id; d++) dia(sim);
      expect(eras.current(), eras.st.history.map((h) => h.x).join(" | ")).toBe(nx.id);
      expect(eras.forma()).toBe(forma.id);
      expect(eras.st.trUsed.length, nx.id).toBe(3);
      eras.st.trUsed.forEach((id, j) => expect(forma.crisis[j], `${nx.id}: ${id}`).toContain(id));
      const llegada = [...sim.cards].reverse().find((x) => x.source === "era_cambio")!;
      expect(llegada.text).toContain(forma.abre);
    }
    expect(eras.current()).toBe("estrellas_profundas");
    // La última era: no hay a dónde pasar.
    expect(eras.view().next?.salida ?? false).toBe(false);
  }, 600_000);

  it("en la Pólvora se ven las pruebas del Vapor con su línea, y el Vapor pide «¿Encendemos las calderas?»", () => {
    const { sim, eras } = puesta(5, 12);
    dia(sim);
    const v = eras.view();
    expect(v.next?.era).toBe("vapor");
    expect(v.pruebas?.map((p) => p.id)).toEqual(ERAS_DEF[6].pruebas.map((p) => p.id));
    for (const p of v.pruebas!) {
      expect(p.ok, p.id).toBe(false);
      expect(p.linea.length, p.id).toBeGreaterThan(0);
    }
    expect(ERAS_DEF[6].pregunta.titulo).toBe("¿Encendemos las calderas?");
  }, 60_000);
});

describe("Eras jugables: la potencia en el medidor de energía (regla 12)", () => {
  it("desde el Vapor la red pesa en la energía con su causa; antes no aparece", () => {
    const linea = (era: number, n: number) => {
      const { sim, eras } = puesta(era, 12);
      if (n > 0) ganchosIndustria(sim).potencia = { da: () => ({ n, causa: "la red de la fábrica" }) };
      dia(sim);
      const e = eras.view().meters.find((m) => m.id === "energia")!;
      return e.reasons.find((r) => r.label.startsWith("potencia de la red"));
    };
    expect(linea(5, 0)).toBeUndefined();
    const sin = linea(6, 0)!;
    expect(sin.value).toBe(0);
    expect(sin.max).toBe(20);
    const con = linea(6, 10_000)!;
    expect(con.value).toBe(20);
    expect(con.label).toMatch(/la red de la fábrica/);
  }, 120_000);
});

describe("Eras jugables: una partida de hoy no cambia", () => {
  it("antes del Bronce el stateHash es el de antes de las eras 4 a 9", () => {
    const hash = (seed: number, extra: RegisterOptions = {}) => {
      const c = worldCase(seed, 0, []);
      const sim = new Sim(c.sim);
      registerSystems(sim, { ...c.register, ...extra });
      const st = c.newState?.();
      for (let t = 0; t < 30 * TICKS_PER_DAY; t++) {
        if (sim.tick % TICKS_PER_DAY === 0) c.daily?.(sim, st);
        sim.step();
      }
      return stateHash(sim);
    };
    // Valores de antes de las eras 4 a 9 con la misma partida. Eran los de main (6bcda9c); desde la autonomía (tramo 1
    // "Destrabar", que cambia toda partida nueva a propósito) son los de su rama sin las eras 4 a 9 (89062a0), y con
    // ellas dan lo mismo: lo que mide la prueba sigue igual.
    // Autonomía, tramo 2 (2026-12-25, columnas): el estado de las métricas lleva el vano y "construir" pasa a FORMAT 3,
    // así que cambian los bytes de toda partida, y donde haya un techo ancho sin apoyo la cava pide columnas (diseño del
    // tramo): son los de la rama del tramo 2 unida con main (detalle en docs/decisiones.md, entrada del tramo 2).
    // La pesca por su cuenta (2026-12-25): la pesca es un oficio más, así que las columnas por oficio de las personas,
    // las prioridades y el estado vivo llevan una columna más. Comparado parte por parte con main (`hashParts`) en estas
    // tres semillas, solo difieren los bloques "personas", "sistemas" y "vivo": el mapa, los colonos, las reservas, el
    // azar y las cartas son los mismos (detalle en docs/decisiones.md, entrada de la pesca).
    // Una sola voz y la historia por hilos (2026-12-25): cambian solo textos guardados (crónica, cartas, eras, eventos,
    // construir) y la crónica pasa a FORMAT 2 con la causa de cada hecho; la partida es la misma (comparado por partes en
    // la rama historia-voz; detalle en docs/decisiones.md, entradas de las dos mejoras). Valores de las tres ramas unidas.
    // Salas equipadas, parte 1, unida con caos en tres (2026-12-25, rama salas-caos): desde "Lo básico solos" la colonia
    // equipa el comedor cavado (tallas, piezas, bloque y flujo "salas") y pide sola la primera hoguera, así que la partida
    // cambia a propósito (por partes con main: el mapa, los colonos, las reservas, el azar y casi todos los bloques). La
    // huella ya cambiaba en salas-1-fix sin caos en tres; detalle en docs/decisiones.md, entrada "salas-caos".
    // Salas equipadas, parte 2 (2026-12-25, rama salas-2): "Lo básico solos" equipa también el dormitorio (lámpara y
    // arcón), y al despertar en un dormitorio cavado manda su confort (lo vacío no castiga), así que la partida cambia a
    // propósito otra vez; detalle en docs/decisiones.md, entrada de la parte 2. Unida con guardar-salas (las hogueras del
    // día de las Grandes y las ranuras libres de la elaboración se guardan), cambian los bytes de esos bloques.
    // Taller y despensa completos (2026-12-25, rama taller-despensa): el bloque "salas" pasa a FORMAT 3 (las piezas pueden
    // ser tajos y anaqueles, formas que una versión anterior no conoce). En "Lo básico solos" no se equipan el taller ni
    // la despensa, así que la partida es la misma: con FORMAT 2 la huella da los valores de antes; cambia solo ese byte.
    // Salas equipadas, parte 3 (2026-12-25, rama salas-3): el bloque "salas" pasa a FORMAT 4 (la tarea lleva `tr`, lo
    // viejo que pasa a otra sala). "Lo básico solos" no cambia piezas (mejorar es desde "Hacen mucho") y estas partidas no
    // saben aún la madera ni el barro cocido, así que la partida es la misma: con FORMAT 3 la huella da los valores de
    // antes; cambia solo ese byte (decisión "Salas equipadas, parte 3" en docs/decisiones.md).
    // La población crece despacio (2026-12-26, rama poblacion): las parejas conciben más seguido (CONCEIVE_PPM_PER_DAY
    // 13 300) y "Gente de otro clan" viene hasta los 36 vivos aunque no falten familias (faltan_manos), así que el azar
    // de los embarazos y las llegadas cambia la partida a propósito (decisión de David; entrada en docs/decisiones.md).
    // Salas equipadas, parte 4 (2026-12-26, rama salas-4, "Perder y recordar"): el bloque "salas" pasa a FORMAT 5 (la
    // pieza guarda su historia, de quién la heredó y la lámpara apagada) y la primera mesa y la primera sala digna van a
    // la crónica, así que cambian los bytes de esos bloques a propósito (decisión "Salas equipadas, parte 4").
    // Salas equipadas, parte 5 (2026-12-26, rama salas-5, "Del Bronce en adelante"): el bloque "salas" pasa a FORMAT 6
    // (escalones nuevos que una versión anterior no conoce). Estas partidas no saben aún el bronce ni lo demás, así que
    // la partida es la misma: con FORMAT 5 la huella da los valores de antes; cambia solo ese byte.
    // Peleas, parte 7 (2026-12-26, rama peleas-7, "Huellas y fama"): la semilla 2026 tiene un choque en la boca antes
    // del día 30, y desde esta parte el lugar del choque queda en el bloque "huellas" (solo vista; nadie lo lee para
    // decidir). Comparado por partes con `{ huellas: false }`: solo difiere `bloque.huellas`; las semillas 7 y 31, sin
    // choque, dan lo mismo (decisión "Peleas, parte 7" en docs/decisiones.md).
    // Peleas, parte 8 (2026-12-26, rama peleas-8, "Miedo de verdad"; cambio de diseño aprobado por David, la única parte
    // que cambia reglas): en Clásico, quien tiene poca valentía puede helarse o huir en plena pelea. La semilla 2026 tiene
    // ese choque antes del día 30 (Clásico es el modo por defecto), así que su partida cambia a propósito; las semillas
    // 7 y 31, sin choque, dan lo mismo (y Calmo no cambia: `defensa/miedo.test.ts`).
    // Ciudades vecinas, parte 1 (2026-12-26, rama ciudades-1): cada clan tiene su era y su tierra se cansa, así que lo
    // que sostiene su tierra cambia desde la primera estación en toda partida con mundo (por diseño: anexo de ciudades
    // vecinas). Con `{ vecinos: false }` las tres dan lo de las eras sin vecinos y con las ciudades vecinas, los nuevos
    // (decisión "Ciudades vecinas, parte 1" en docs/decisiones.md).
    // La guerra, parte 1 (2026-12-26, rama guerra-1; cambio de diseño: el choque es una batalla casilla a casilla, ver
    // "Guerra, parte 1" en docs/decisiones.md): el choque de la semilla 2026 cambia a propósito (sin vecinos, antes
    // 2477947494 → 3762792176); las semillas 7 y 31, sin choque, dan lo mismo. Con vecinos, recalculadas al unir las dos.
    // La guerra, parte 2 (2026-12-26, rama guerra-2, "Escuadras con el dedo"): en ese choque los cabos arman escuadras
    // con papel y plan, la lanza pega desde la segunda fila y nuestra fila cerrada anda más lento: la semilla 2026 cambia
    // a propósito (sin vecinos 3762792176 → 1995654351; con vecinos 3942807167 → 748974792); 7 y 31, sin choque, igual.
    // Ciudades vecinas, parte 3 (2026-12-26, rama ciudades-3, "Las huellas"): el bloque "vecinos" pasa a FORMAT 2 (lo
    // roto, `r`) y una guerra de fuera que ataca a un clan le deja casas quemadas y la muralla rota (por diseño: lo roto
    // queda hasta que lo reparan). Con FORMAT 1 la semilla 2026 da lo de antes (748974792: solo cambia ese byte); las
    // semillas 7 y 31 tienen una guerra de fuera en su primera estación y su ficha cambia a propósito (con FORMAT 1:
    // 2220899269 y 1816989650). Sin vecinos, igual. Con vecinos: 748974792 → 4172634347, 3478264163 → 2914828710,
    // 1391828348 → 1008519857.
    // La guerra, parte 6 (2026-12-27, rama guerra-6, "Guerra bajo tierra"): en Clásico, cuando golpean la puerta de
    // madera, la colonia propone la puerta de piedra; la semilla 2026 tiene ese asedio antes del día 30 y la respuesta de
    // la partida la acepta y la levanta (obra "rueda", bloque "defensa" FORMAT 4), así que cambia a propósito (sin vecinos
    // 1995654351 → 4261905157; con vecinos 4172634347 → 576034153). Con `RUEDA_DIF.clasico` = 0 da otra vez 1995654351:
    // el humo en la batalla y el relevo no cambian nada aquí. Las semillas 7 y 31, sin choque, igual.
    expect([2026, 7, 31].map((s) => hash(s, { vecinos: false }))).toEqual(HASHES_SIN_VECINOS);
    expect([2026, 7, 31].map((s) => hash(s))).toEqual(HASHES_DE_HOY);
  }, 600_000);
});

const HASHES_SIN_VECINOS = [4261905157, 2692421729, 596112395];
const HASHES_DE_HOY = [576034153, 2914828710, 1008519857];
