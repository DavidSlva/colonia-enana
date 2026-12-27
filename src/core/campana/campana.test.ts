/**
 * Fase 9, tramo 9d: la guerra en el mundo y los que marchan (src/core/campana). Pruebas del diseño para 9d ("Fase 9:
 * guerra y diplomacia", tabla de tramos: "Una hueste propia va, choca y vuelve con nombres; una ruta se corta con su
 * causa; prueba de costo") más las reglas que la tocan: muerte con aviso (prueba 4), determinismo y guardar y seguir
 * (prueba 9), una partida sin guerras no cambia (no pide el flujo "campana"), el costo con el mundo entero (prueba 10,
 * cimiento 7), el asedio de una ciudad dormida y el pedido de ayuda de un aliado.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { TICKS_PER_DAY } from "../calendar";
import { generateWorld, suggestSites, siteAt, worldOf } from "../world";
import { erasOf } from "../eras";
import { exteriorOf } from "../exterior";
import { ciudadesOf } from "../ciudades";
import { principalLista, fundarAldea } from "../ciudades/testkit";
import { riesgoCelda } from "../ciudades/caravanas";
import { caravanasOf } from "../comercio/caravana";
import { People } from "../people";
import { perfLimit } from "../testing/perf";
import { Clase, CAUSA } from "../../content/exterior";
import { CAMPANA_BLOB, FLUJO_CAMPANA, ganchosDe, type BandoId } from "../guerra/api";
import type { DificultadId } from "../../content/dificultad";
import { guerraOf } from "../guerra";
import { eventsOf } from "../events";
import { campanaOf, type Campana } from ".";

function game(seed = 31, opts: { dificultad?: DificultadId; campana?: false; colonists?: number } = {}) {
  const world = generateWorld(seed);
  const s = suggestSites(world)[0];
  const sim = new Sim({ w: 48, h: 48, d: 4, seed, colonists: opts.colonists ?? 24, site: siteAt(world, s.x, s.y) });
  registerSystems(sim, { dificultad: opts.dificultad, ...(opts.campana === false ? { campana: false } : {}) });
  erasOf(sim)!.st.era = 1;
  sim.stock.food = 2000;
  return sim;
}

const days = (sim: Sim, n: number) => {
  for (let i = 0; i < n * TICKS_PER_DAY; i++) sim.step();
};

/** El clan vivo más cercano a la colonia (a 1 celda o más). */
function cercano(sim: Sim): number {
  const w = worldOf(sim)!;
  const cs = w.world.clans.filter((c) => !w.gone[c.id] && w.distance(c) >= 1).sort((a, b) => w.distance(a) - w.distance(b) || a.id - b.id);
  return cs[0].id;
}

/** 9a dice que estamos en guerra con `clan` (la guerra 7). */
function enGuerraCon(sim: Sim, clan: number): Campana {
  const ca = campanaOf(sim)!;
  ca.enlace = { guerraCon: (b: BandoId) => (b.k === "clan" && b.clan === clan ? 7 : -1) };
  return ca;
}

function marchar(sim: Sim, clan: number, objetivo: "cobrar" | "escarmentar" | "liberar" = "cobrar") {
  sim.apply({ type: "campana", act: "marchar", clan, objetivo });
  const card = sim.cards.find((c) => c.source === "campana:marchar");
  if (!card) throw new Error(`sin carta: ${sim.log[0] ?? ""}`);
  sim.apply({ type: "choose", card: card.id, option: 1 });
  if (!campanaOf(sim)!.marchas.length) throw new Error(`no salieron: ${sim.log[0] ?? ""}`);
}

describe("la guerra en el mundo y los que marchan (9d)", () => {
  it("se instala con el mundo y registra CampanaHook; sin guerras no pide el flujo ni cambia la partida", () => {
    const a = game(7);
    const b = game(7, { campana: false });
    expect(campanaOf(a)).toBeTruthy();
    expect(ganchosDe(a).campana).toBeTruthy();
    expect(ganchosDe(b).campana).toBeNull();
    days(a, 20);
    days(b, 20);
    // Mismo estado salvo el bloque propio (vacío): sin guerras del mundo, la campaña no toca nada.
    const ca = campanaOf(a)!;
    if (!exteriorOf(a)!.hechos.some((h) => h.k === Clase.Guerra)) {
      expect((a as unknown as { rngs: Map<string, unknown> }).rngs.has(FLUJO_CAMPANA)).toBe(false);
      const hook = a.saveHooks.get(CAMPANA_BLOB)!;
      a.saveHooks.delete(CAMPANA_BLOB);
      expect(stateHash(a)).toBe(stateHash(b));
      a.saveHooks.set(CAMPANA_BLOB, hook);
    }
    expect(ca.marchas.length).toBe(0);
  });

  it("sin guerra con ellos nadie marcha; la carta dice quiénes van, quiénes no y por qué, y la cuenta de fuerzas", () => {
    const sim = game(11);
    const c = cercano(sim);
    const ca = campanaOf(sim)!;
    expect(ca.plan("clan", c, "cobrar").ok).toBe(false);
    expect(ca.plan("clan", c, "cobrar").causa).toMatch(/guerra/);
    enGuerraCon(sim, c);
    const p = ca.plan("clan", c, "cobrar");
    expect(p.ok, p.causa).toBe(true);
    expect(p.gente!.length).toBeGreaterThanOrEqual(3);
    sim.apply({ type: "campana", act: "marchar", clan: c, objetivo: "cobrar" });
    const card = sim.cards.find((x) => x.source === "campana:marchar")!;
    expect(card.text).toMatch(/Irían/);
    expect(card.cause).toMatch(/Somos \d+ \(fuerza \d+\) contra unos \d+/);
    expect(card.options).toEqual(["No", "Que marchen"]);
    expect(card.text.length).toBeLessThanOrEqual(230);
    expect(card.cause!.length).toBeLessThanOrEqual(120);
    // Nunca va el único que sabe algo, ni quien cría solo a un niño chico (si lo hay, lo dice).
    const pe = sim.people as People;
    for (const q of p.gente!) expect(pe.ageOf(q)).toBeGreaterThanOrEqual(16);
  });

  it("una hueste propia va, choca y vuelve con nombres (botín, heridos o muertos con su causa)", () => {
    const sim = game(11);
    const c = cercano(sim);
    enGuerraCon(sim, c);
    const ca = campanaOf(sim)!;
    const vivos0 = sim.agents.alive;
    const piedra0 = sim.stock.stone;
    const g = guerraOf(sim)!;
    const suyas0 = g.prendas.filter((x) => !x.nuestra).length;
    marchar(sim, c);
    expect(ca.marchas.length).toBe(1);
    const m = ca.marchas[0];
    const gente = [...m.gente];
    expect(sim.agents.alive).toBe(vivos0 - gente.length);
    expect(ca.enCamino()[0].personas).toEqual(gente);
    expect(worldOf(sim)!.campana!.vista().marchas.length).toBe(1);
    days(sim, 2 * m.dias + 2);
    expect(ca.marchas.length).toBe(0);
    const vuelta = sim.cards.find((x) => x.source === "campana:vuelta");
    expect(vuelta, "carta de la vuelta").toBeTruthy();
    expect(vuelta!.cause).toMatch(/lance/);
    // Vuelven con nombre: la crónica nombra a quienes fueron; los muertos murieron "de sus heridas" con su causa.
    const hechos = sim.cronica!.facts({ prefijo: "campana:" });
    expect(hechos.some((h) => h.text.text.includes(sim.names[gente[0]].split(" ")[0]))).toBe(true);
    const pe = sim.people as People;
    let muertos = 0;
    for (const p of gente) if (pe.dead[p]) muertos++;
    // Si tomaron la plaza, un joven suyo vino en prenda (asalto tomada, 2026-12-27): es uno más entre los vivos.
    const prendas = g.prendas.filter((x) => !x.nuestra).length - suyas0;
    expect(prendas).toBe(m.pr ? 1 : 0);
    expect(sim.agents.alive).toBe(vivos0 - muertos + prendas);
    if (m.ch?.[0] === 1) expect(sim.stock.stone).toBeGreaterThan(piedra0);
    // El clan perdió gente si hubo golpes de muerte de su lado, y nos mira peor.
    expect(worldOf(sim)!.relation[c]).toBeLessThan(100);
  });

  it("muerte con aviso: la herida de muerte de los que marchan la decide la enfermería; con E3 en calmo nadie muere y en las otras solo con carta antes y causa; con un gancho que mata, la carta va antes (≥ 6 h) y la causa sale bien", () => {
    const mata = { atencion: () => null, desenlace: () => ({ muere: true, secuela: null, causa: ["nadie lo cosió en el camino"] }), secuelaDe: (_p: number, q: string) => q };
    let cartas = 0;
    let conMuerte = 0;
    for (const gancho of ["nulo", "mata"] as const)
      for (const dificultad of ["clasico", "caotico", "calmo"] as DificultadId[])
        for (const seed of [11, 12, 13, 14, 15, 16, 17, 18]) {
          const sim = game(seed, { dificultad });
          const c = cercano(sim);
          enGuerraCon(sim, c);
          const ca = campanaOf(sim)!;
          if (gancho === "mata") ca.st.enfermeria = mata;
          // Los que la enfermería mata en el mismo golpe (solo Desquiciado, por diseño: no hay carta antes).
          const enActo = new Set<number>();
          if (gancho === "nulo") {
            const real = ca.st.enfermeria;
            const des = real.desenlace.bind(real);
            ca.st.enfermeria = new Proxy(real, {
              get: (t, k) =>
                k === "desenlace"
                  ? (...a: Parameters<typeof des>) => {
                      const d = des(...a);
                      if (a[5] && d.muere) enActo.add(a[0]);
                      return d;
                    }
                  : (Reflect.get(t, k, t) as unknown),
            });
          }
          // Contra muchos y con hierro (era 2), y los nuestros armados (un ArmasHook de prueba): golpes de muerte.
          const w = worldOf(sim)!;
          w.pop[c * 3 + 1] = 400;
          erasOf(sim)!.st.era = 2;
          ganchosDe(sim).armas = { fuerza: () => ({ arma: 6, armadura: 0, causa: "lanza de prueba" }) };
          const p = ca.plan("clan", c, "escarmentar");
          if (!p.ok) continue;
          ca.enviar(7, { k: "colonia", ciudad: 0 }, { k: "clan", clan: c }, "escarmentar", p.gente!, p.comida!);
          const m = ca.marchas[0];
          let cartaMuerte = -1;
          // E3 + E2: al volver, un corte grave sin apretar en caótico se desangra (carta "herida:muerte" en casa).
          const enCasa = new Map<number, number>();
          for (let d = 0; d < 2 * m.dias + 3; d++) {
            days(sim, 1);
            const k = sim.cards.find((x) => x.source === "campana:herida_muerte");
            if (k && cartaMuerte < 0) cartaMuerte = k.tick;
            for (const x of sim.cards) if (x.source === "herida:muerte" && x.personId !== undefined && !enCasa.has(x.personId)) enCasa.set(x.personId, x.tick);
          }
          if (cartaMuerte >= 0) cartas++;
          const pe = sim.people as People;
          const muertos = p.gente!.filter((q) => pe.dead[q]);
          if (dificultad === "calmo") {
            expect(muertos, `${gancho} ${dificultad} ${seed}`).toEqual([]);
            continue;
          }
          if (gancho === "nulo") {
            // La enfermería de verdad (E3): solo mueren con la carta antes (6 horas como mínimo) y con su causa.
            for (const q of muertos) {
              // La guerra, parte 8 (2026-12-27): morir en el acto es de Desquiciado (regla de David) y no lleva carta;
              // en Clásico sigue sin pasar nunca. Con las eras el choque de la semilla 12 en Desquiciado tiene uno.
              if (enActo.has(q)) {
                expect(dificultad, `${seed}`).toBe("caotico");
                continue;
              }
              const aviso = enCasa.get(q) ?? cartaMuerte;
              const muere = pe.deathTick[q] - 1;
              expect(aviso, `${dificultad} ${seed}`).toBeGreaterThanOrEqual(0);
              expect(muere - aviso).toBeGreaterThanOrEqual(300);
              expect(eventsOf(sim)!.state.deathWhy.get(q) ?? "").toMatch(/; /);
            }
            continue;
          }
          if (!muertos.length || dificultad !== "clasico") continue;
          conMuerte++;
          expect(cartaMuerte).toBeGreaterThanOrEqual(0);
          // La muerte se aplica al volver: al menos 6 horas de juego (300 ticks) después de la carta.
          expect(sim.tick - cartaMuerte).toBeGreaterThanOrEqual(300);
          const por = eventsOf(sim)!.state.deathWhy.get(muertos[0]) ?? "";
          expect(por).toMatch(/choque contra los/);
          expect(por).toMatch(/nadie lo cosió en el camino/);
        }
    expect(cartas, "alguna carta de herida de muerte").toBeGreaterThanOrEqual(1);
    expect(conMuerte, "con el gancho que mata, algún muerto en clásico").toBeGreaterThanOrEqual(1);
  }, 120_000);

  it("las guerras entre clanes sacan huestes que marchan por el mundo, chocan (bajas) y cortan las rutas con su causa", () => {
    const sim = game(21);
    const ex = exteriorOf(sim)!;
    const w = worldOf(sim)!;
    const ca = campanaOf(sim)!;
    const vivos = w.world.clans.filter((c) => !w.gone[c.id]).sort((p, q) => w.distance(p) - w.distance(q) || p.id - q.id);
    const [A, B] = [vivos[0], vivos[1]];
    w.pop[A.id * 3 + 1] = Math.max(w.pop[A.id * 3 + 1], 60);
    const g = ex.nuevoHecho(Clase.Guerra, A.id, B.id, 0, "codicia", CAUSA.codicia(A.name, B.name), 3);
    // Se sabe de la guerra (un rumor): la hueste se ve en el mapa.
    ex.saber(g.id, 0 as never, -1, 90);
    days(sim, 1);
    const h = ca.huestes.find((q) => q.h === g.id);
    expect(h, "hueste de la guerra").toBeTruthy();
    expect(h!.e).not.toBe(3); // en clásico toda guerra nueva saca su hueste
    const adultosB = w.pop[B.id * 3 + 1];
    days(sim, 3);
    expect(h!.e).toBeGreaterThanOrEqual(1);
    // Corta: la celda donde marcha suma peligro a las caravanas, con la causa "una hueste de los …".
    const r = riesgoCelda(w.world, h!.x, h!.y, false);
    expect(r.causa).toBe(`hueste:${A.name}`);
    expect(r.ppm).toBeGreaterThan(0);
    const vista = w.campana!.vista();
    expect(vista.huestes.some((q) => q.id === h!.id && q.linea.includes(A.name))).toBe(true);
    days(sim, h!.dias + 2);
    expect(h!.ch).toBeGreaterThan(0);
    expect(w.pop[B.id * 3 + 1] + w.pop[A.id * 3 + 1]).toBeLessThanOrEqual(adultosB + 60 + 1000);
    // Al terminar la guerra, la hueste se deshace y la ruta deja de estar cortada.
    g.fin = sim.tick;
    days(sim, 1);
    expect(h!.e).toBe(3);
    expect(riesgoCelda(w.world, h!.x, h!.y, false).causa.startsWith("hueste:")).toBe(false);
  });

  it("una caravana que cruza una hueste pierde gente o carga con la causa de la hueste", () => {
    const sim = game(21);
    const w = worldOf(sim)!;
    const ca = campanaOf(sim)!;
    const c = cercano(sim);
    const cl = w.world.clans[c];
    // Una hueste parada sobre el camino al clan más cercano.
    ca.huestes.push({ id: 99, h: -1, a: c, b: c, n: 30, ox: cl.x, oy: cl.y, tx: cl.x, ty: cl.y, dias: 1, sale: 0, e: 1, x: cl.x, y: cl.y, ch: -1, gana: 0, as: [], paso: 1, fin: -1 });
    const r = riesgoCelda(w.world, cl.x, cl.y, false);
    expect(r.causa).toBe(`hueste:${cl.name}`);
    const car = caravanasOf(sim);
    if (car) {
      const plan = car.plan(0, c);
      if (plan.ok) expect(plan.peor).toBe(`hueste:${cl.name}`);
    }
  });

  it("determinismo y guardar a mitad de la marcha y seguir da el mismo stateHash", () => {
    const run = (corte: boolean) => {
      let sim = game(13);
      const c = cercano(sim);
      enGuerraCon(sim, c);
      marchar(sim, c, "escarmentar");
      days(sim, 2);
      if (corte) {
        const buf = saveSim(sim);
        sim = loadSim(buf);
        registerSystems(sim);
        enGuerraCon(sim, c);
      }
      days(sim, 12);
      return stateHash(sim);
    };
    const a = run(false);
    expect(run(false)).toBe(a);
    expect(run(true)).toBe(a);
  }, 60_000);

  it("con 9a: una guerra abierta de verdad (Relaciones) deja marchar y el choque le suma a esa guerra", () => {
    const sim = game(11);
    const c = cercano(sim);
    const ca = campanaOf(sim)!;
    const rel = guerraOf(sim)!;
    expect(rel).toBeTruthy();
    expect(ca.plan("clan", c, "cobrar").ok).toBe(false);
    const g = rel.abrir(c, { k: "agravio", frase: "Por la prueba", t: 0, peso: 40 }, "escarmentar", false, true);
    const p = ca.plan("clan", c, "cobrar");
    expect(p.ok, p.causa).toBe(true);
    expect(p.guerra).toBe(g.id);
    marchar(sim, c);
    const m = ca.marchas[0];
    days(sim, 2 * m.dias + 2);
    expect(ca.marchas.length).toBe(0);
    expect(g.choques).toBeGreaterThanOrEqual(1);
  });

  it("una partida vieja sin el bloque carga y empieza sin marchas ni huestes", () => {
    const sim = game(5);
    const buf = saveSim(sim);
    const b = loadSim(buf);
    delete b.restoreBlobs?.[CAMPANA_BLOB];
    registerSystems(b);
    expect(campanaOf(b)!.marchas.length).toBe(0);
    expect(campanaOf(b)!.huestes.length).toBe(0);
  });

  it("un aliado atacado pide ayuda: negarse es un agravio; mandar comida suma confianza", () => {
    let cartas = 0;
    for (const opcion of [0, 1]) {
      const sim = game(21);
      const ex = exteriorOf(sim)!;
      const w = worldOf(sim)!;
      const ca = campanaOf(sim)!;
      const vivos = w.world.clans.filter((c) => !w.gone[c.id]).sort((p, q) => w.distance(p) - w.distance(q) || p.id - q.id);
      const B = vivos[0];
      const A = vivos[1];
      w.relation[B.id] = 70;
      w.pop[A.id * 3 + 1] = Math.max(w.pop[A.id * 3 + 1], 60);
      ex.nuevoHecho(Clase.Guerra, A.id, B.id, 0, "codicia", CAUSA.codicia(A.name, B.name), 3);
      let card = null as null | { id: number; options: string[]; cause?: string };
      for (let d = 0; d < 6 && !card; d++) {
        days(sim, 1);
        card = sim.cards.find((x) => x.source === "campana:ayuda") ?? null;
        if (ca.huestes.every((h) => h.e === 3)) break;
      }
      if (!card) continue;
      cartas++;
      expect(card.cause).toMatch(/círculo/);
      const rel = w.relation[B.id];
      const comida = sim.stock.food;
      sim.apply({ type: "choose", card: card.id, option: opcion });
      if (opcion === 0) {
        expect(w.relation[B.id]).toBeLessThan(rel);
        expect(ex.rencores.some((r) => r.a === B.id && r.b === -1)).toBe(true);
      } else {
        expect(w.relation[B.id]).toBeGreaterThan(rel);
        expect(sim.stock.food).toBeLessThan(comida);
      }
    }
    expect(cartas).toBe(2);
  });

  it("asedioDormida: una ciudad dormida asediada choca con su resumen, pierde gente o comida y llega la noticia", () => {
    const a = principalLista();
    fundarAldea(a);
    const ci = ciudadesOf(a)!;
    const hija = ci.ciudades.find((c) => c.id !== ci.actual && c.res)!;
    expect(hija).toBeTruthy();
    const w = worldOf(a)!;
    const c = cercano(a);
    w.pop[c * 3 + 1] = 300;
    const pop0 = hija.res!.pop;
    const res = ganchosDe(a).campana!.asedioDormida!(hija.id, { k: "clan", clan: c });
    expect(res).toBeTruthy();
    expect(res!.lances).toBeGreaterThanOrEqual(1);
    expect(hija.sucesos.some((s) => s.tipo === "asedio")).toBe(true);
    expect(hija.res!.pop).toBeLessThanOrEqual(pop0);
    let noticia = false;
    for (let d = 0; d < 8 && !noticia; d++) {
      noticia = a.cards.some((x) => x.title.startsWith("Asedian"));
      if (!noticia) days(a, 1);
    }
    expect(noticia).toBe(true);
  }, 120_000);

  it("costo: con el mundo entero, varias guerras con huestes y una marcha, el día de la campaña cuesta poco", () => {
    const sim = game(21, { colonists: 40 });
    const ex = exteriorOf(sim)!;
    const w = worldOf(sim)!;
    const ca = campanaOf(sim)!;
    const vivos = w.world.clans.filter((c) => !w.gone[c.id]);
    for (let i = 0; i + 1 < vivos.length && i < 10; i += 2) {
      w.pop[vivos[i].id * 3 + 1] = 80;
      ex.nuevoHecho(Clase.Guerra, vivos[i].id, vivos[i + 1].id, 0, "codicia", "codicia", 3);
    }
    const c = cercano(sim);
    enGuerraCon(sim, c);
    marchar(sim, c);
    // Una semana de mundo entero: la campaña sola, medida por día.
    days(sim, 1);
    let max = 0;
    let tot = 0;
    for (let d = 0; d < 30; d++) {
      const t0 = performance.now();
      ca.run();
      const t = performance.now() - t0;
      tot += t;
      max = Math.max(max, t);
      days(sim, 1);
    }
    const vistaT0 = performance.now();
    w.campana!.vista();
    const vistaT = performance.now() - vistaT0;
    // eslint-disable-next-line no-console
    console.log(`campana: ${ca.huestes.length} huestes, día medio ${(tot / 30).toFixed(3)} ms, peor ${max.toFixed(3)} ms, vista ${vistaT.toFixed(3)} ms`);
    // Cimiento 7: una cuenta por día por hueste; el choque, de 2 a 8 lances por grupos. Holgado salvo con PERF=1.
    expect(tot / 30).toBeLessThan(perfLimit(1));
    expect(max).toBeLessThan(perfLimit(8));
  }, 60_000);
});
