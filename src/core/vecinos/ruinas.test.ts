/**
 * Ciudades vecinas, cabo «entrar a las ruinas con la caravana» (decisión del 2026-12-28 en docs/decisiones.md): a la
 * ciudad de un clan caído se va desde su ficha, se entra a mirar sus ruinas con la misma escena, y lo que se halla
 * cuenta con sus topes (un saber con los de la parte 4, una pieza con nombre por ruina que pide un día más, los nuestros
 * que estaban allá una vez); si otra familia volvió a poblarla, es la ciudad nueva; guardar y seguir es igual a no
 * guardar, y sin nadie que vaya a una ruina el bloque no cambia.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../calendar";
import { generateWorld, suggestSites, siteAt } from "../world";
import { saberOf } from "../saber";
import { Tier } from "../agents";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { comercioOf } from "../comercio";
import { caravanasOf } from "../comercio/caravana";
import { guerraOf } from "../guerra";
import { sacarDelMapa } from "../eras";
import { elaboracionOf } from "../elaboracion";
import { RUINAS_VISITA } from "../../content/visita";
import { revisarVoz } from "../testing/voz";
import { vecinosOf, VECINOS_BLOB } from ".";
import { visitaDe } from "./visita";
import { HallazgoK, piezaDeRuina, casaDePieza, PIEZA_PICO, RUINA_SABER } from "./ruinas";
import { levantarCiudad } from "./levantar";


function game(seed = 31) {
  const world = generateWorld(seed);
  const s = suggestSites(world)[0];
  const sim = new Sim({ w: 48, h: 48, d: 4, seed, colonists: 14, site: siteAt(world, s.x, s.y) });
  registerSystems(sim, { cava: false });
  return sim;
}

/** Una partida con caravanas, sin nada que llevar, y el clan alcanzable más cercano caído (era del Bronce, con uno de los nuestros allá). */
function aRuinas(seed = 31, conNuestro = true) {
  const sim = game(seed);
  for (let t = 0; t < 600; t++) sim.step();
  const sab = saberOf(sim)!;
  const d = DESCUBRIMIENTOS.findIndex((x) => x.id === "los_que_van");
  for (let a = 0; a < sim.agents.count; a++)
    if (sim.agents.tier[a] === Tier.Detailed) {
      sab.darSaber(sim.agents.nameId[a], d);
      sab.recount();
      break;
    }
  sim.stock.food = 2000;
  const co = comercioOf(sim)!;
  co.damosPara = (() => ({ damos: [] })) as unknown as typeof co.damosPara;
  const car = caravanasOf(sim)!;
  const w = co.world;
  const c = w.world.clans.filter((k) => !w.gone[k.id]).sort((a, b) => w.distance(a) - w.distance(b) || a.id - b.id).find((k) => car.plan(0, k.id).ok)!.id;
  const ve = vecinosOf(sim)!;
  ve.fichas[c].e = 2;
  let nuestro = -1;
  if (conNuestro) {
    const a = sim.agents.count - 1;
    nuestro = sim.agents.nameId[a];
    expect(sacarDelMapa(sim, a, -1, 1)).toBe(true);
    guerraOf(sim)!.prendas.push({ persona: nuestro, c, hasta: sim.tick + 3 * TICKS_PER_YEAR, nuestra: true, desde: sim.tick });
  }
  ve.caer(c);
  return { sim, car, c, ve, nuestro };
}

function mandar(sim: Sim, c: number) {
  sim.apply({ type: "trato", act: "ir", clan: c });
  const card = sim.cards.find((k) => k.source === "comercio:caravana" && k.options.length === 2)!;
  sim.apply({ type: "choose", card: card.id, option: 1 });
  return { card, v: caravanasOf(sim)!.viajes[0] };
}

describe("Las ruinas: lo puro", () => {
  it("la pieza sale del artefacto de su pueblo o de lo que llegó a ser la ciudad, siempre igual", () => {
    expect(piezaDeRuina(7, 3, { e: 0, p: 30 }, 0, -1)).toBeNull();
    expect(piezaDeRuina(7, 3, { e: 0, p: PIEZA_PICO }, 0, -1)).not.toBeNull();
    expect(piezaDeRuina(7, 3, { e: 0, p: 30 }, 40, -1)).not.toBeNull();
    expect(piezaDeRuina(7, 3, { e: 2, p: 30 }, 0, -1)).toEqual(piezaDeRuina(7, 3, { e: 2, p: 30 }, 0, -1));
    expect(piezaDeRuina(7, 3, { e: 0, p: 10 }, 0, 12)).toEqual({ art: 12, forma: -1, mat: -1 });
    const k = casaDePieza(7, 3, { e: 1, p: 200 });
    expect(k).toBeGreaterThanOrEqual(0);
    expect(k).toBe(casaDePieza(7, 3, { e: 1, p: 200 }));
    expect(casaDePieza(7, 3, { e: 1, p: 3 })).toBe(-1);
  });
});

describe("Las ruinas: la caravana", () => {
  it("van desde la ficha, entran a mirar, se quedan a sacar la pieza y traen lo que hallaron, con su causa", () => {
    const { sim, car, c, ve, nuestro } = aRuinas();
    const w = comercioOf(sim)!.world;
    // La ficha del clan caído tiene el botón (el de «Ir a tratar»), que va a las ruinas.
    expect(w.trato!.irDe!(c)).toMatchObject({ ok: true, ruinas: true });
    const p = car.plan(0, c);
    expect(p.ruina && p.mirar).toBe(true);
    const { card, v } = mandar(sim, c);
    expect(card.title).toContain("ruinas");
    expect(card.text.length).toBeLessThanOrEqual(230);
    expect(v.ru).toBe(1);
    while (v.hecho <= v.dias) sim.step();
    expect(car.enCiudad(c)).toBe(v);
    expect(ve.vista(c)!.mirar).toBe(true);
    // «Ver el recuerdo» queda con las ruinas como las vimos.
    expect(ve.vista(c)!.recuerdo).toBe(true);
    expect(ve.ficha(c)!.vf?.[9]).toBe(1);
    // Lo que hallan: un saber como mucho, la pieza (de un clan del Bronce) y uno de los nuestros que estaba allá.
    expect((v.vi ?? []).length).toBeLessThanOrEqual(RUINA_SABER);
    const pz = v.rh!.find((x) => x[0] === HallazgoK.Pieza)!;
    expect(pz).toBeDefined();
    expect(v.rh!.some((x) => x[0] === HallazgoK.Rastro && x[2] === nuestro)).toBe(true);
    // Mirar: las ruinas son la ciudad caída (nadie, sin fuego) y la casa de la pieza dice que asoma algo.
    const antes = stateHash(sim);
    const vis = visitaDe(sim, c)!;
    expect(vis.gente.n).toBe(0);
    expect(vis.vida.ruina?.pieza).toBe(pz[1]);
    const casa = vis.plano.casas.find((k) => k.k === pz[1]);
    const toque = casa ? vis.tocar(casa.x + 2, casa.y + 2) : vis.tocar(vis.plano.honda.despensa[0] % 128, Math.floor(vis.plano.honda.despensa[0] / 128) % 128, 1);
    expect(toque).toBe(RUINAS_VISITA.asoma);
    const fo = vis.plano.casas.find((k) => k.k === vis.vida.ruina!.forasteros);
    if (fo) expect(vis.tocar(fo.x + 2, fo.y + 2)).toContain("forasteros");
    expect(stateHash(sim)).toBe(antes);
    // Un día más: la sacan.
    sim.apply({ type: "trato", act: "quedar", clan: c });
    expect(v.q).toBe(1);
    if (casa) expect(visitaDe(sim, c)!.tocar(casa.x + 2, casa.y + 2)).toContain("saca algo");
    while (car.viajes.length) sim.step();
    if (!car.vivos(v).length) return; // murieron en el camino (lo prueban otras semillas)
    const f = ve.ficha(c)!;
    expect(f.rv).toBeGreaterThan(0);
    expect(f.rp).toBeDefined();
    const vuelta = sim.cards.find((k) => k.source === "comercio:caravana" && k.options.length === 0)!;
    expect(vuelta.text.startsWith(RUINAS_VISITA.vuelta)).toBe(true);
    expect(vuelta.text).toContain("sacó de entre las piedras");
    expect(ve.vista(c)!.segun).toContain("Fuimos a sus ruinas");
    // La pieza está en la colonia y dice de dónde vino.
    const el = elaboracionOf(sim)!;
    if (f.rp![1] > 0) {
      const k = el.porNid(f.rp![1]);
      expect(k).toBeGreaterThanOrEqual(0);
      expect(el.origenHook?.(k) ?? "").toContain(w.world.clans[c].name);
    }
    for (const s of ["vecinos:rastro", "vecinos:pieza", "vecinos:mirar"]) for (const h of sim.cronica!.facts({ prefijo: s })) expect(revisarVoz(h.text.text, "cronica")).toEqual([]);
    expect(sim.cronica!.facts({ prefijo: "vecinos:rastro" }).length).toBe(1);
    // Una vez por ruina: la segunda vez no hay pieza ni rastro.
    const { v: v2 } = mandar(sim, c);
    while (v2.hecho <= v2.dias) sim.step();
    expect(v2.rh ?? []).toEqual([]);
  });

  it("si no se quedan, no la sacan: lo dicen al volver y queda para otra visita", () => {
    const { sim, car, c, ve } = aRuinas(31, false);
    const { v } = mandar(sim, c);
    while (car.viajes.length) sim.step();
    if (!car.vivos(v).length) return;
    expect(ve.ficha(c)!.rp).toBeUndefined();
    const vuelta = sim.cards.find((k) => k.source === "comercio:caravana" && k.options.length === 0)!;
    expect(vuelta.text).toContain("no tuvieron tiempo de sacarlo");
    const { v: v2 } = mandar(sim, c);
    while (v2.hecho <= v2.dias) sim.step();
    expect(v2.rh?.some((x) => x[0] === HallazgoK.Pieza)).toBe(true);
  });

  it("si otra familia volvió a poblar las ruinas, ya no se va a las ruinas: es la ciudad nueva", () => {
    const { sim, car, c, ve } = aRuinas(31, false);
    const w = comercioOf(sim)!.world;
    const madre = w.world.clans.find((k) => !w.gone[k.id])!.id;
    const nuevo = ve.hija(madre, c);
    expect(nuevo).toBeGreaterThanOrEqual(0);
    expect(ve.ficha(c)!.ru).toBe(nuevo);
    expect(car.ruinaHook!(c)).toBe(false);
    expect(car.plan(0, c).ok).toBe(false);
    expect(w.trato!.irDe!(c)).toBeNull();
    expect(w.trato!.irDe!(nuevo)?.ruinas).toBeUndefined();
  });

  it("guardar con la caravana en las ruinas y seguir es igual a no guardar", () => {
    const { sim, c } = aRuinas();
    const { v } = mandar(sim, c);
    while (v.hecho <= v.dias) sim.step();
    expect(v.rh?.length ?? 0).toBeGreaterThan(0);
    sim.apply({ type: "trato", act: "quedar", clan: c });
    const b = loadSim(saveSim(sim));
    registerSystems(b, { cava: false });
    expect(stateHash(b)).toBe(stateHash(sim));
    for (let t = 0; t < (v.dias + 3) * TICKS_PER_DAY; t++) {
      sim.step();
      b.step();
    }
    expect(stateHash(b)).toBe(stateHash(sim));
    const c2 = loadSim(saveSim(sim));
    registerSystems(c2, { cava: false });
    expect(stateHash(c2)).toBe(stateHash(sim));
  });

  it("sin nadie que vaya a una ruina, el bloque no lleva nada de esto", () => {
    const { sim, c } = aRuinas(31, false);
    const txt = new TextDecoder().decode(new Uint8Array(sim.saveHooks.get(VECINOS_BLOB)!()));
    expect(txt).not.toContain('"rv"');
    expect(txt).not.toContain('"rp"');
    // La ciudad caída se levanta igual que antes (lo que dibuja no depende de esto).
    const vis = visitaDe(sim, c)!;
    expect(levantarCiudad(vis.entrada).vivas).toBe(0);
  });
});
