/**
 * Bronce jugable (2026-12-25, rama `bronce-jugable`): el paso del Asentamiento a la Edad del Bronce de punta a punta.
 * Los ganchos de 10a ("fundicion") y 10c ("escrito") miden sus pruebas con la línea de lo que falta; la caravana y las
 * dos ciudades se miden por su `MedidaPrueba`; con los cuatro hechos alguien trae "¿Levantamos la ciudad?", se elige la
 * forma, salen las crisis de la forma (las `era3_crisis_*`) y la colonia entra al Bronce, donde los saberes de 10a,
 * 10b, 10d y 10e se pueden indagar (y no antes) y sus módulos se abren.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { TICKS_PER_DAY } from "../calendar";
import { Mat } from "../materials";
import { Tile } from "../map";
import { Tier, Activity } from "../agents";
import { saberOf } from "../saber";
import { EraFase, type MedidorView } from "../saber/api";
import { stoneAgeOf } from "../systems/stoneage";
import { vistaOf } from "../systems/vista";
import { generateWorld, suggestSites, siteAt } from "../world";
import { comercioOf } from "../comercio";
import { caravanasOf } from "../comercio/caravana";
import { ciudadesOf } from "../ciudades";
import { fundarAldea } from "../ciudades/testkit";
import { metalOf } from "../metal";
import { carrosOf } from "../carros";
import { fuerzaOf } from "../fuerza";
import { mercadoOf } from "../mercado";
import { escritoOf } from "../escrito";
import { TEMPLATES } from "../events/director";
import { medirPruebaGancho } from "../edades/api";
import { erasOf } from ".";
import { strategyPaso } from "../testing/eras";
import { CAOS_TX, ERAS_DEF } from "../../content/eras";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { PIDE_LA_FUNDICION } from "../../content/metal";
import { MUDO_TRATOS } from "../../content/comercio";

const IDX = new Map(DESCUBRIMIENTOS.map((d, i) => [d.id, i]));
/** Lo de antes que piden los saberes del Bronce (y la caravana y la aldea). */
const BASE = ["fuego", "galeria", "brasa_dormida", "piedra_pulida", "corral", "horno", "barro", "muescas", "narria", "acequia", "consejo", "los_que_van", "marcha_larga"];
const ESCRITO = ["runas", "tablillas"];
/** Del Bronce que no pide la prueba: no se indagan hasta entrar en la era ("Fuego contra la roca" pide además bajar a 6). */
const DE_LA_ERA = ["bronce", "torno", "rueda", "cigonal", "balanza", "patio_forasteros", "deuda_barro"];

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

/** Una colonia en el Asentamiento (con "Lo de todos") en un lugar del mundo, con la salud de la era en alto. */
function asentada(seed = 3, colonos = 48) {
  const world = generateWorld(seed);
  const s = suggestSites(world)[0];
  const sim = new Sim({ w: 64, h: 64, d: 4, seed, colonists: colonos, site: siteAt(world, s.x, s.y) });
  registerSystems(sim, { cava: false, eras: { adjust: (ms: MedidorView[]) => ms.forEach((m) => (m.value = Math.max(m.value, 90))) } });
  const eras = erasOf(sim)!;
  eras.st.era = 1;
  eras.st.formas = ["", "comun"];
  sim.stock.food = 3000;
  sim.stock.stone = 200;
  return { sim, eras };
}

/** Un día entero; acepta la carta del horno de fundir y deja la leña en 60. */
function dia(sim: Sim, forma?: string): void {
  for (let t = 0; t < TICKS_PER_DAY; t++) {
    if (sim.tick % 50 === 0) {
      for (const c of sim.cards) if (c.source === "metal:fundicion") sim.apply({ type: "choose", card: c.id, option: 0 });
      const sa = stoneAgeOf(sim);
      if (sa && sa.fuel < 30) sa.fuel = 60;
      if (forma) strategyPaso(sim, erasOf(sim), forma);
    }
    sim.step();
  }
}

describe("Bronce jugable: las pruebas del paso", () => {
  it("los ganchos de 10a y 10c miden: sin hechos dicen en palabras qué falta (nunca «todavía no se puede»)", () => {
    const { sim, eras } = asentada(3, 12);
    dia(sim);
    const v = eras.view();
    expect(v.next?.era).toBe("bronce_runas");
    expect(v.next?.salida).toBe(true);
    expect(v.paso?.estado).not.toBe("sin_salida");
    expect(v.pruebas?.map((p) => p.id)).toEqual(ERAS_DEF[2].pruebas.map((p) => p.id));
    for (const p of v.pruebas!) {
      expect(p.ok, p.id).toBe(false);
      expect(p.linea, p.id).not.toMatch(/Todavía no se puede/);
    }
    const fu = medirPruebaGancho(sim, "fundicion")!;
    expect(fu.ok).toBe(false);
    expect(fu.linea).toMatch(/^Falta /);
    expect(fu.linea).toMatch(/mena de cobre/);
    expect(fu.linea).toMatch(/Piedra que sangra/);
    const es = medirPruebaGancho(sim, "escrito")!;
    expect(es.ok).toBe(false);
    expect(es.linea).toMatch(/tablilla/);
    expect(es.linea).toMatch(/muescas/);
    // El hierro (era 4): desde que 10g está en main lo mide de verdad (se compone con el "todavía no" de 10a y la línea
    // es la de 10g: lo que falta, en palabras).
    const hi = medirPruebaGancho(sim, "hierro")!;
    expect(hi.ok).toBe(false);
    expect(hi.linea).toMatch(/hierro del horno bajo/);
    expect(hi.linea).not.toMatch(/Todavía no se puede/);
  }, 60_000);

  it("lo que pide la fundición se indaga desde el Asentamiento; lo demás del Bronce, solo en el Bronce", () => {
    const { sim, eras } = asentada(3, 12);
    dar(sim, BASE);
    sim.mined[Mat.Cobre] += 5;
    const s = saberOf(sim)!;
    const ok = (id: string) => s.available(IDX.get(id)!);
    // En la Piedra Viva, nada de esto.
    eras.st.era = 0;
    for (const id of PIDE_LA_FUNDICION.slice(0, 3)) expect(ok(id), id).toBe(false);
    eras.st.era = 1;
    expect(ok("cobre_frio")).toBe(true);
    expect(ok("fuelle")).toBe(true);
    dar(sim, ["cobre_frio", "fuelle", "carbon_lena", ...ESCRITO]);
    expect(ok("fundicion")).toBe(true);
    dar(sim, ["fundicion"]);
    for (const id of DE_LA_ERA) expect(ok(id), `${id} en el Asentamiento`).toBe(false);
    eras.st.era = 2;
    for (const id of DE_LA_ERA) expect(ok(id), `${id} en el Bronce`).toBe(true);
  }, 60_000);

  it("cada forma del Bronce tiene sus tres crisis escritas y lo que rompe a mitad del paso", () => {
    for (const f of ERAS_DEF[2].formas) {
      for (const etapa of f.crisis) for (const id of etapa) expect(TEMPLATES.has(id), `${f.id}: ${id}`).toBe(true);
      expect(CAOS_TX[f.caos], f.caos).toBeDefined();
    }
  });
});

describe("Bronce jugable: de punta a punta", () => {
  it("caravana, aldea, fundición y tablilla: «¿Levantamos la ciudad?», se elige el metal propio, crisis de la forma y la colonia entra al Bronce, donde se abren sus saberes", () => {
    const { sim, eras } = asentada(3, 48);
    dar(sim, [...BASE, ...PIDE_LA_FUNDICION, ...ESCRITO]);
    sim.mined[Mat.Cobre] += 20;
    const sa = stoneAgeOf(sim)!;
    sa.fuel = 60;
    if (vistaOf(sim)!.hogueraVieja() < 0) {
      const i = sim.agents.pos[0];
      sim.map.setTile(i, Tile.Hearth);
      sa.hearthPos.push(i);
      sa.hearthFuel.push(1_000_000);
    }
    // Dos ciudades: la aldea hija (MedidaPrueba "ciudades").
    fundarAldea(sim);
    expect(ciudadesOf(sim)!.ciudades.length).toBe(2);
    // La caravana de ida y vuelta (MedidaPrueba "caravana").
    const co = comercioOf(sim)!;
    co.mudos.fill(MUDO_TRATOS);
    sim.stock.food = 3000;
    const car = caravanasOf(sim)!;
    const w = car.co.world;
    const clan = w.world.clans.filter((c) => !w.gone[c.id]).sort((a, b) => w.distance(a) - w.distance(b) || a.id - b.id).find((c) => car.plan(0, c.id).ok);
    expect(clan, car.plan(0, 0).causa).toBeTruthy();
    sim.apply({ type: "trato", act: "ir", clan: clan!.id });
    const carta = sim.cards.find((k) => k.source === "comercio:caravana" && k.options.length === 2)!;
    sim.apply({ type: "choose", card: carta.id, option: 1 });
    let pregunta = -1;
    for (let d = 0; d < 120 && pregunta < 0; d++) {
      dia(sim);
      if (eras.st.pideCard >= 0) pregunta = eras.st.pideCard;
      // Si la caravana se perdió, otra (la prueba pide una que vuelva).
      if (!car.viajes.length && !car.rutas.some((r) => r.viajes > 0) && car.plan(0, clan!.id).ok) {
        sim.apply({ type: "trato", act: "ir", clan: clan!.id });
        const c2 = sim.cards.find((k) => k.source === "comercio:caravana" && k.options.length === 2);
        if (c2) sim.apply({ type: "choose", card: c2.id, option: 1 });
      }
    }
    const v = eras.view();
    expect(eras.st.hechos.sort(), JSON.stringify(v.pruebas)).toEqual(["caravana", "ciudades", "escrito", "fundicion"]);
    expect(metalOf(sim)!.horno).toBeGreaterThanOrEqual(0);
    expect(escritoOf(sim)!.tab.length).toBeGreaterThan(0);
    // La carta con nombre: "¿Levantamos la ciudad?" con las tres formas y "Todavía no".
    const c = sim.cards.find((x) => x.id === pregunta)!;
    expect(c.title).toBe(ERAS_DEF[2].pregunta.titulo);
    expect(c.options).toEqual([...ERAS_DEF[2].formas.map((f) => f.nombre), "Todavía no"]);
    // Se elige el metal propio; el paso dura 30 días con tres crisis de la forma.
    strategyPaso(sim, eras, "metal");
    expect(eras.st.phase).toBe(EraFase.Transicion);
    for (let d = 0; d < 45 && eras.current() !== "bronce_runas"; d++) dia(sim);
    expect(eras.current(), eras.st.history.map((h) => h.x).join(" | ")).toBe("bronce_runas");
    expect(eras.forma()).toBe("metal");
    const metal = ERAS_DEF[2].formas[0];
    expect(eras.st.trUsed.length).toBe(3);
    eras.st.trUsed.forEach((id, k) => expect(metal.crisis[k]).toContain(id));
    expect(eras.st.trUsed.some((id) => id.startsWith("era3_crisis_"))).toBe(true);
    const llegada = sim.cards.find((x) => x.source === "era_cambio")!;
    expect(llegada.text).toContain("Bronce");
    expect(llegada.text).toContain(metal.abre);
    // En el Bronce: los saberes de la era se pueden indagar y, sabidos, sus módulos se abren.
    const s = saberOf(sim)!;
    for (const id of DE_LA_ERA) expect(s.available(IDX.get(id)!), id).toBe(true);
    dar(sim, ["carbon_lena", "rueda", "torno", "cigonal", "balanza"]);
    for (let d = 0; d < 3; d++) dia(sim);
    const mo = metalOf(sim)!;
    expect(mo.activo).toBe(true);
    expect(mo.tandas + mo.carb.length + mo.lingotesTotal()).toBeGreaterThan(0); // la fundición o la carbonera andan
    expect(escritoOf(sim)!.lectores().length).toBeGreaterThan(0); // las runas se leen
    expect(carrosOf(sim)!.sabe("rueda")).toBe(true);
    expect(fuerzaOf(sim)!.sabe("cigonal")).toBe(true);
    expect(mercadoOf(sim)!.abre("balanza")).toBe(true);
    // Desde las eras jugables el Bronce tiene salida, pero sin hierro ni rueda del agua todavía no hay otra pregunta.
    expect(eras.view().paso?.estado ?? "sin_salida").not.toBe("carta");
  }, 300_000);
});
