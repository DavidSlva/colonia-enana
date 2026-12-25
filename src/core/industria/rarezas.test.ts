/**
 * Fase 11, tramo 11i: sucesos raros y cadenas de las eras 7 a 9. Los tramos 11a a 11g todavía no publican: las pruebas
 * arman las partidas publicando a mano por el canal del contrato (`publicarIndustria`, con `publicarAMano`).
 *  - Sin hechos publicados: ningún bloque ni flujo y la misma huella que sin el módulo.
 *  - Cada una de las seis cadenas se cuenta entera, con su "¿Por qué?" eslabón por eslabón y verdadero.
 *  - Cada suceso del catálogo puede salir con su causa, y no sale sin ella (ni sin las palabras que necesita).
 *  - Calmo avisa antes y nunca mata; desquiciado puede matar; lo invisible avisa siempre; guardar y seguir es igual.
 * La condición de "20 partidas de 30 años" va en `rarezas.slow.test.ts` (repartida en `partes/`; solo en Actions).
 */
import { describe, expect, it } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { stateHash } from "../hash";
import { TICKS_PER_DAY, TICKS_PER_YEAR, TICKS_PER_SEASON } from "../calendar";
import { worldCase, strategyCase, checkSaveResume } from "../testing/guardado";
import { perfLimit } from "../testing/perf";
import { People } from "../people";
import { worldOf } from "../world";
import { INDUSTRIA_RAREZAS_BLOB, INDUSTRIA_RAREZAS_STREAM, INDUSTRIA_CADENA_STREAM, HECHOS_INDUSTRIA, type HechoIndustria } from "./api";
import { rarezasIndustriaOf, installRarezasIndustria, type RegistroIndustria } from "./rarezas";
import { publicarAMano, publicarGuion, colaDeGuiones, GUIONES_INDUSTRIA } from "./rarezas-testkit";
import {
  CADENAS_INDUSTRIA, SUCESOS_INDUSTRIA, TX_INDUSTRIA, RITMO_RAREZAS_INDUSTRIA, ritmoRarezasIndustria, AVISO_INDUSTRIA,
  OPCIONES_INDUSTRIA, REGLAS_INDUSTRIA, HECHO_TEXTO_INDUSTRIA,
} from "../../content/rarezas-industria";
import { INDUSTRIA_POR_DIFICULTAD } from "../../content/industria";

const DAY = TICKS_PER_DAY;

/** La estrategia de cada partida armada (sin ella la colonia no pasa el primer invierno). */
const estrategias = new WeakMap<Sim, { st: unknown; daily?: (sim: Sim, st: unknown) => void }>();
function correr(sim: Sim, dias: number): void {
  const e = estrategias.get(sim);
  for (let t = 0; t < dias * DAY; t++) {
    if (e && sim.tick % DAY === 0) e.daily?.(sim, e.st);
    sim.step();
  }
}

/** Una partida de verdad con el mundo (clanes) y una dificultad; cada carta se revisa al salir. */
function partida(seed: number, dificultad?: "calmo" | "clasico" | "caotico") {
  const c = worldCase(seed, 0, []);
  const sim = new Sim(c.sim);
  registerSystems(sim, { ...(c.register ?? {}), ...(dificultad ? { dificultad } : {}) });
  estrategias.set(sim, { st: c.newState?.(), daily: c.daily });
  correr(sim, 1);
  const mod = rarezasIndustriaOf(sim)!;
  const cartas: RegistroIndustria[] = [];
  mod.onCarta = (r) => {
    // Cada cláusula es verdad en el momento en que sale la carta.
    for (const c of r.clausulas) expect(c.ok(), `${r.id}:${r.des} «${c.t}»`).toBe(true);
    cartas.push(r);
  };
  const pub = (k: HechoIndustria, causa = "", a = 0) => publicarAMano(sim, k, causa, a);
  return { sim, mod, cartas, pub, p0: sim.agents.nameId[0] };
}

/** Lleva la partida al invierno (para lo que pide helada). */
function alInvierno(sim: Sim): void {
  while (Math.floor((sim.tick % TICKS_PER_YEAR) / TICKS_PER_SEASON) !== 3) sim.tick += DAY;
}

describe("11i · sin hechos no pasa nada", () => {
  it("una partida en la que nadie publica no crea el bloque ni los flujos y su huella es la de sin el módulo", () => {
    for (const seed of [2026, 7]) {
      const hashes: number[] = [];
      for (const industriaRarezas of [undefined, false] as const) {
        const c = worldCase(seed, 0, []);
        const sim = new Sim(c.sim);
        registerSystems(sim, { ...(c.register ?? {}), ...(industriaRarezas === false ? { industriaRarezas } : {}) });
        const st = c.newState?.();
        for (let t = 0; t < 12 * DAY; t++) {
          if (sim.tick % DAY === 0) c.daily?.(sim, st);
          sim.step();
        }
        expect(sim.saveHooks.has(INDUSTRIA_RAREZAS_BLOB)).toBe(false);
        expect(sim.rngs.has(INDUSTRIA_RAREZAS_STREAM)).toBe(false);
        expect(sim.rngs.has(INDUSTRIA_CADENA_STREAM)).toBe(false);
        hashes.push(stateHash(sim));
      }
      expect(hashes[0], `semilla ${seed}`).toBe(hashes[1]);
    }
  }, 240_000);
});

describe("11i · el catálogo y el ritmo", () => {
  it("cada suceso tiene sus textos dentro de los topes; avisos, reglas, opciones y cadenas nombran lo que existe", () => {
    const ids = new Set(SUCESOS_INDUSTRIA.map((d) => d.id));
    expect(ids.size).toBe(SUCESOS_INDUSTRIA.length);
    const eras = new Set(SUCESOS_INDUSTRIA.map((d) => d.era));
    expect([...eras].sort()).toEqual(["estrellas_profundas", "rayo", "vapor"]);
    for (const d of SUCESOS_INDUSTRIA) {
      expect(d.nombre.length, d.id).toBeLessThanOrEqual(32);
      expect(d.hecho.length > 0 || !!d.tras?.length, d.id).toBe(true);
      for (const t of d.tras ?? []) expect(ids.has(t), `${d.id} tras ${t}`).toBe(true);
      for (const h of [...d.hecho, ...(d.con ?? []), ...(d.quizas ?? [])]) expect(HECHOS_INDUSTRIA.includes(h), `${d.id}: ${h}`).toBe(true);
      const tx = TX_INDUSTRIA[d.id];
      expect(tx, d.id).toBeDefined();
      for (const t of Object.values(tx)) {
        expect(t.titulo.length, d.id).toBeLessThanOrEqual(32);
        expect(t.texto.length, d.id).toBeLessThanOrEqual(230);
        expect(t.cronica.length, d.id).toBeLessThanOrEqual(100);
      }
      if (d.peligro !== "ninguno" || d.invisible) expect(AVISO_INDUSTRIA[d.id], `aviso de ${d.id}`).toBeDefined();
      if (d.regla) expect(REGLAS_INDUSTRIA[d.regla], d.id).toBeDefined();
      for (const o of OPCIONES_INDUSTRIA[d.id]?.op ?? []) expect(o.length).toBeLessThanOrEqual(40);
    }
    for (const h of HECHOS_INDUSTRIA) expect(HECHO_TEXTO_INDUSTRIA[h], h).toBeTruthy();
    expect(CADENAS_INDUSTRIA.length).toBe(6);
    for (const c of CADENAS_INDUSTRIA) {
      expect(c.pasos.length).toBeGreaterThanOrEqual(2);
      expect(c.cierre.length).toBeLessThanOrEqual(100);
      expect(c.titulo.length).toBeLessThanOrEqual(32);
      // Cada cadena lleva al menos un suceso de este tramo (no solo hechos de otros).
      expect(c.pasos.some((p) => p.s), c.id).toBe(true);
      for (const p of c.pasos) if (p.s) expect(ids.has(p.s), `${c.id}: ${p.s}`).toBe(true);
    }
  });

  it("el ritmo sale de la tabla de la fase: calmo con aviso y sin muerte, clásico más seguido, desquiciado sin respiros", () => {
    const { calmo, clasico, caotico } = RITMO_RAREZAS_INDUSTRIA;
    for (const k of ["calmo", "clasico", "caotico"] as const) {
      const r = RITMO_RAREZAS_INDUSTRIA[k], I = INDUSTRIA_POR_DIFICULTAD[k];
      expect([r.porMil, r.separacionDias, r.cadenaMax]).toEqual([I.rarezasPorMil, I.rarezasSeparacion, I.cadenaMax]);
      expect(r.avisoInvisibleDias).toBeGreaterThanOrEqual(1);
    }
    expect(calmo.avisoDias).toBeGreaterThan(0);
    expect(calmo.mataPct).toBe(0);
    expect(calmo.dano).toBe("leve");
    expect(clasico.mataPct).toBe(0);
    expect(caotico.dado).not.toBeNull();
    expect(ritmoRarezasIndustria("desquiciado")).toBe(caotico);
  });
});

describe("11i · las seis cadenas, contadas enteras", () => {
  it("cada cadena se cierra con su capítulo y su «¿Por qué?» eslabón por eslabón", () => {
    const guion: Record<string, (x: ReturnType<typeof partida>) => void> = {
      cielo_mina: ({ sim, pub }) => {
        pub("barrio:cielo_negro", "el Barrio Bajo pasó una estación con humo sobre 60");
        correr(sim, 2);
        pub("caldera:revento", "el fogonero tosía y fue a curarse; su aprendiz sin enseñar quedó en la caldera");
        correr(sim, 1);
        pub("bomba_fuego:para", "sin la caldera, la bomba de fuego paró");
        correr(sim, 3);
        pub("mina:anegada", "el agua subió en la galería honda");
        correr(sim, 2);
      },
      rio_luz: ({ sim, pub }) => {
        pub("fabrica:patron", "el patrón pide más telas teñidas");
        pub("cuenca:sucia", "El río baja turbio: la fábrica vierte en él.");
        correr(sim, 1);
        pub("peces:mueren", "Lo que vierte la fábrica dejó el agua en 60 de 100; desde 50 los peces mueren.");
        correr(sim, 2);
        pub("rayo:corte", "los pescadores sin oficio cortaron el hilo: sabotaje");
        correr(sim, 3);
        correr(sim, 3);
      },
      tormenta_huelga: ({ sim, pub }) => {
        pub("fabrica:patron", "el patrón pide turnos más largos");
        pub("tormenta:viene", "viene tormenta en tres días");
        correr(sim, 3);
        pub("rayo:corte", "la tormenta tumbó la red: se apagó el barrio obrero");
        correr(sim, 2);
        correr(sim, 3);
      },
      ciudad_no_se_dejo: ({ sim, pub }) => {
        pub("telegrafo:noticia", "llegó por el hilo el precio del grano");
        correr(sim, 1);
        pub("ciudad:murmura", "la ocupada murmura: poca guarnición");
        correr(sim, 2);
        publicarAMano(sim, "ciudad:alzada", "la ocupada se alzó", 0, 1);
        correr(sim, 1);
        pub("tren:atraso", "el tren de la comida quedó parado en el túnel");
        correr(sim, 2);
      },
      puerta: ({ sim, pub }) => {
        pub("aire:bajo", "en la fiesta quedó abierta la puerta sellada");
        correr(sim, 2);
        pub("aire:falta", "el aire pasó bajo 20");
        correr(sim, 3);
      },
      veta: ({ sim, pub }) => {
        pub("veta:arde", "la mina de hulla se cerró sin sellar y prendió desde el vertedero");
        correr(sim, 2);
        pub("barrio:cielo_negro", "el humo de la veta cubre el barrio");
        correr(sim, 1);
      },
    };
    for (const c of CADENAS_INDUSTRIA) {
      const x = partida(11, "clasico");
      x.mod.siempre = true;
      guion[c.id](x);
      const cierre = x.cartas.find((r) => r.id === `cadena:${c.id}`);
      expect(cierre, `la cadena ${c.id} se cerró (cartas: ${x.cartas.map((r) => r.id).join(", ")})`).toBeDefined();
      expect(cierre!.cadena, c.id).toBe(Math.min(c.pasos.length, INDUSTRIA_POR_DIFICULTAD.clasico.cadenaMax));
      expect(cierre!.clausulas.length).toBe(cierre!.cadena);
      const cron = x.sim.cronica!.facts({ limit: 400 }).some((f) => JSON.stringify(f.text).includes(c.cierre.slice(0, 20)));
      expect(cron, `crónica de ${c.id}`).toBe(true);
      // Los sucesos de la cadena citan lo que vino antes.
      const conCadena = x.cartas.filter((r) => !r.id.startsWith("cadena:") && !r.senal && r.cadena >= 2);
      expect(conCadena.length, c.id).toBeGreaterThan(0);
      for (const r of conCadena) expect(r.clausulas.length, r.id).toBeGreaterThanOrEqual(1);
    }
  }, 300_000);

  it("en calmo la cadena se cierra a los dos eslabones; en desquiciado sigue hasta su largo", () => {
    const x = partida(12, "calmo");
    x.mod.siempre = true;
    x.pub("veta:arde", "la mina de hulla se cerró sin sellar");
    correr(x.sim, 2);
    expect(x.mod.cadenas().cerradas.find((c) => c.d === "veta")?.n).toBe(2);
    const y = partida(12, "caotico");
    y.mod.siempre = true;
    y.pub("fabrica:patron", "el patrón pide más telas teñidas");
    y.pub("cuenca:sucia", "El río baja turbio: la fábrica vierte en él.");
    y.pub("peces:mueren", "Lo que vierte la fábrica dejó el agua en 60 de 100; desde 50 los peces mueren.");
    correr(y.sim, 2);
    y.pub("rayo:corte", "sabotaje del hilo; la galería del grano quedó a oscuras");
    correr(y.sim, 6);
    expect(y.mod.cadenas().cerradas.find((c) => c.d === "rio_luz")?.n).toBe(5);
  }, 200_000);
});

describe("11i · cada suceso sale con su causa y no sin ella", () => {
  it("todos los sucesos del catálogo salen en una partida armada", () => {
    const x = partida(21, "clasico");
    x.mod.siempre = true;
    for (const g of GUIONES_INDUSTRIA) {
      const fin = Math.max(...g.map((p) => p[0]));
      for (let d = 0; d <= fin; d++) {
        for (const [k, h, c] of g) if (k === d) publicarGuion(x.sim, h, c, 1);
        correr(x.sim, 1);
      }
      correr(x.sim, 4);
    }
    // Lo que pide invierno o llevar años sellados.
    alInvierno(x.sim);
    x.pub("tren:atraso", "la vía de la cuesta estaba mojada", 2);
    correr(x.sim, 1);
    x.pub("rayo:corte", "la red quedó sin fuerza");
    correr(x.sim, 5);
    const pe = x.sim.people as People;
    const p = x.sim.agents.nameId[3];
    const t0 = x.sim.tick;
    publicarAMano(x.sim, "aire:bajo", "se selló el Barrio Hondo y el aire bajó al llenarse", 0, 0, t0);
    pe.born[p] = t0 + DAY;
    pe.age0[p] = 2;
    x.sim.tick += 20 * TICKS_PER_YEAR;
    x.pub("tanque:enfermo", "las algas del tanque se pusieron pardas");
    correr(x.sim, 2);
    const salieron = new Set(x.cartas.filter((r) => !r.senal && !r.id.startsWith("cadena:")).map((r) => r.id));
    const faltan = SUCESOS_INDUSTRIA.map((d) => d.id).filter((id) => !salieron.has(id));
    expect(faltan, `faltan: ${faltan.join(", ")}`).toEqual([]);
  }, 300_000);

  it("sin la palabra que lo hace verdadero, el suceso no sale (la puerta, el pan, el grano)", () => {
    const x = partida(22, "clasico");
    x.mod.siempre = true;
    x.pub("aire:bajo", "hay más gente que lo que la planta fabrica");
    x.pub("fabrica:patron", "el patrón pide turnos más largos");
    x.pub("rayo:corte", "la caldera no dio fuerza a la dinamo");
    correr(x.sim, 3);
    const ids = x.cartas.map((r) => r.id);
    expect(ids).not.toContain("puerta_fiesta");
    // El silbato puede parar por la noche a oscuras (su otro camino), pero no "por el pan": nadie lo dijo.
    expect(x.cartas.some((r) => r.id === "silbato_no_sono" && r.des === "pan")).toBe(false);
    expect(ids).not.toContain("grano_oscuras");
    // Y la caldera que revienta sin silbar tres veces no es "la que silbó tres veces".
    x.pub("caldera:silba", "la presión pasó de 80");
    x.pub("caldera:revento", "la válvula estaba trabada");
    correr(x.sim, 2);
    expect(x.cartas.map((r) => r.id)).not.toContain("caldera_tres_veces");
    // Con la palabra, sí, y el texto cuenta lo que dijo quien lo publicó.
    x.pub("aire:bajo", "la puerta sellada quedó abierta: la dejó quien salió último");
    correr(x.sim, 1);
    const r = x.cartas.find((c) => c.id === "puerta_fiesta");
    expect(r?.des).toBe("abierta");
  }, 200_000);
});

describe("11i · avisos, daño y dificultad", () => {
  it("en calmo un peligro a la vista trae carta de aviso antes y el daño es leve", () => {
    const x = partida(5, "calmo");
    x.mod.siempre = true;
    x.pub("caldera:oxido", "la caldera vieja lleva años sin cuidar");
    x.pub("bomba_fuego:para", "la bestia vieja paró");
    correr(x.sim, 1);
    expect(x.cartas.some((r) => r.id === "bestia_sola" && r.senal)).toBe(true);
    expect(x.cartas.some((r) => r.id === "bestia_sola" && !r.senal)).toBe(false);
    correr(x.sim, 4);
    const pasa = x.cartas.find((r) => r.id === "bestia_sola" && !r.senal);
    expect(pasa).toBeDefined();
    if (pasa!.dano) expect(pasa!.dano).toBe("leve");
    expect(pasa!.mato ?? false).toBe(false);
    expect(pasa!.clausulas.some((c) => c.t.startsWith("Hubo aviso"))).toBe(true);
  }, 120_000);

  it("en clásico la señal es la del mundo: pasa sin carta previa y la herida es grave", () => {
    const x = partida(5, "clasico");
    x.mod.siempre = true;
    x.pub("caldera:oxido", "la caldera vieja lleva años sin cuidar");
    x.pub("bomba_fuego:para", "la bestia vieja paró");
    correr(x.sim, 1);
    expect(x.cartas.some((r) => r.id === "bestia_sola" && r.senal)).toBe(false);
    const pasa = x.cartas.find((r) => r.id === "bestia_sola");
    expect(pasa?.des).toBe("quemado");
    expect(pasa?.dano).toBe("grave");
    expect(pasa?.mato).toBe(false);
  }, 120_000);

  it("lo invisible avisa en todos los niveles; el gas lo avisa el pájaro de 11b y no hiere otra vez", () => {
    for (const dif of ["clasico", "caotico"] as const) {
      const x = partida(9, dif);
      x.mod.siempre = true;
      x.pub("pozo_calor:sube", "el pozo de calor hondo sube sin que nadie lo note");
      correr(x.sim, 1);
      expect(x.cartas.some((r) => r.id === "calor_subio" && r.senal), dif).toBe(true);
    }
    const y = partida(9, "caotico");
    y.mod.siempre = true;
    y.pub("pajaro:callo", "El gas de la galería de hulla llegó a 40 de 100; el pájaro calla desde 40, antes de que haga daño.");
    correr(y.sim, 1);
    const r = y.cartas.find((c) => c.id === "canario_callo");
    expect(r?.senal).toBe(false);
    expect(r?.des).toBe("salieron");
    expect(r?.dano).toBeUndefined();
    expect(rarezasIndustriaOf(y.sim)!.regla("pajaro")).toBe(false);
    const z = partida(9, "caotico");
    z.mod.siempre = true;
    z.pub("gas:galeria", "Se cavó hulla sin aire y sin pájaro: el gas llegó a 80 de 100.");
    correr(z.sim, 1);
    const g = z.cartas.find((c) => c.id === "canario_callo");
    expect(g?.des).toBe("cayo");
    expect(g?.dano).toBeUndefined();
    expect(g?.mato).toBe(false);
  }, 200_000);

  it("en desquiciado un peligro puede matar en el acto, con su causa", () => {
    let mato = false;
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const x = partida(seed, "caotico");
      x.mod.siempre = true;
      x.sim.tick += 20 * DAY; // fuera de la red de seguridad de los primeros días
      x.pub("caldera:oxido", "la caldera vieja lleva años sin cuidar");
      x.pub("bomba_fuego:para", "la bestia vieja paró");
      correr(x.sim, 1);
      const r = x.cartas.find((c) => c.id === "bestia_sola");
      expect(r?.dano).toBe("muerte");
      if (r?.mato) {
        mato = true;
        expect(rarezasIndustriaOf(x.sim)!.agenteDe(x.p0)).toBe(-1);
        expect(r.clausulas.some((c) => c.t.includes("murió"))).toBe(true);
        break;
      }
    }
    expect(mato).toBe(true);
  }, 300_000);

  it("lo aprendido queda: la caldera que silbó tres veces deja su regla en la crónica", () => {
    const x = partida(14, "clasico");
    x.mod.siempre = true;
    for (let k = 0; k < 3; k++) x.pub("caldera:silba", "la presión pasó de 80");
    x.pub("caldera:revento", "el fogonero fue a la fiesta y dejó a un aprendiz sin enseñar");
    correr(x.sim, 1);
    const r = x.cartas.find((c) => c.id === "caldera_tres_veces");
    expect(r).toBeDefined();
    expect(r!.clausulas.some((c) => c.t.includes("fiesta"))).toBe(true);
    expect(r!.dano).toBeUndefined(); // la caldera ya hirió en su tramo: aquí no se hiere otra vez
    expect(x.mod.regla("fogonero")).toBe(true);
    expect(x.sim.cronica!.facts({ limit: 200 }).some((f) => JSON.stringify(f.text).includes("fogonero no deja"))).toBe(true);
  }, 120_000);

  it("las cartas con decisión: el río de colores cambia la relación con el pueblo de abajo", () => {
    const x = partida(8, "clasico");
    x.mod.siempre = true;
    const w = worldOf(x.sim)!;
    x.pub("fabrica:patron", "el patrón pide más telas teñidas");
    x.pub("cuenca:sucia", "El río baja turbio: la fábrica vierte en él.");
    x.pub("peces:mueren", "Lo que vierte la fábrica dejó el agua en 60 de 100; desde 50 los peces mueren.");
    correr(x.sim, 1);
    const card = x.sim.cards.find((c) => c.source === "ind:rio_colores");
    expect(card).toBeDefined();
    const c = w.world.clans.filter((k) => !w.gone[k.id]).sort((a, b) => w.distance(a) - w.distance(b) || a.id - b.id)[0].id;
    const antes = w.relation[c];
    x.sim.apply({ type: "choose", card: card!.id, option: 1 });
    expect(w.relation[c]).toBe(Math.max(-100, antes - 3));
  }, 120_000);
});

describe("11i · guardar a mitad y seguir", () => {
  it("con hechos publicados, guardar y seguir es igual a no guardar", () => {
    const base = strategyCase(2026, 8 * DAY, [4 * DAY + 300]);
    const hechos: [number, HechoIndustria, string][] = [
      [1, "fabrica:patron", "el patrón pide turnos más largos"],
      [1, "tormenta:viene", "viene tormenta"],
      [2, "rayo:corte", "la tormenta tumbó la red"],
      [3, "gas:galeria", "gas en la galería"],
      [5, "veta:arde", "la veta prendió"],
      [6, "caldera:oxido", "caldera vieja"],
      [6, "bomba_fuego:para", "la bestia paró"],
    ];
    const r = checkSaveResume({
      ...base,
      every: 200,
      daily: (sim, s) => {
        base.daily?.(sim, s);
        const dia = Math.floor(sim.tick / DAY);
        for (const [d, k, causa] of hechos) if (d === dia) publicarAMano(sim, k, causa);
      },
    });
    expect(r.diverged).toBeNull();
    expect(r.reference.saveHooks.has(INDUSTRIA_RAREZAS_BLOB)).toBe(true);
    expect(rarezasIndustriaOf(r.reference)!.estado!.ex.length).toBeGreaterThan(0);
  }, 400_000);
});

describe("11i · costo", () => {
  it("el sistema del día cuesta menos de 0,02 ms por tick de media con hechos todo el tiempo", () => {
    const sim = new Sim({ w: 24, h: 24, d: 2, seed: 3, colonists: 8 });
    const mod = installRarezasIndustria(sim, "caotico");
    const cola = colaDeGuiones(3);
    let ms = 0;
    const dias = 600;
    for (let d = 1; d <= dias; d++) {
      for (const [, h, c] of cola.tocar(d)) publicarGuion(sim, h, c, d % sim.agents.count);
      sim.tick = d * DAY - 1;
      const t0 = performance.now();
      mod.run();
      ms += performance.now() - t0;
      sim.tick = d * DAY;
    }
    const porTick = ms / (dias * DAY);
    expect(porTick).toBeLessThan(perfLimit(0.02));
    expect(mod.estado!.vis.length).toBeGreaterThan(0);
  }, 60_000);
});
