import { describe, it, expect } from "vitest";
import { Sim } from "../core/sim";
import { registerSystems } from "../core/systems";
import { TICKS_PER_DAY } from "../core/calendar";
import { generateWorld, suggestSites, siteAt, type Visitor } from "../core/world";
import { comercioOf } from "../core/comercio";
import { barraPos, tratoCardHtml, tratoStoreHtml, piedraCardHtml } from "./trato-ui";
import type { UICard } from "../core/protocol";

function cartaReal() {
  const world = generateWorld(31);
  const s = suggestSites(world)[0];
  const sim = new Sim({ w: 48, h: 48, d: 4, seed: 31, colonists: 7, site: siteAt(world, s.x, s.y) });
  registerSystems(sim);
  const co = comercioOf(sim)!;
  sim.stock.stone = 200;
  const c = co.world.world.clans.filter((k) => !co.world.gone[k.id]).sort((a, b) => co.world.distance(a) - co.world.distance(b))[0].id;
  const v: Visitor = { c, k: 0, n: 4, a: sim.tick, l: sim.tick + 4 * TICKS_PER_DAY, card: -1, o: [0, 0, 0, 0] };
  co.world.visitors.push(v);
  v.card = co.llegan(v, co.world.world.clans[c], 4, "las tierras de al lado");
  const card = sim.cards.find((k) => k.id === v.card)! as UICard;
  return { sim, co, card, view: co.vista(v.card)! };
}

describe("fase 7c: la carta de trato en la pantalla", () => {
  it("un trato se hace en 3 toques o menos: la carta abierta ya trae Aceptar (abrir + Aceptar = 2)", () => {
    const { card, view } = cartaReal();
    const html = tratoCardHtml(card, view, 0, 1, 0);
    const botones = html.match(/<button[^>]*data-opt="1"[^>]*>Aceptar<\/button>/g) ?? [];
    expect(botones.length).toBe(1);
    expect(html).toContain("No por ahora");
    // Sin deslizadores ni campos: nada que regatear.
    expect(html).not.toMatch(/<input|<select|type="range"/);
    // Dos columnas de hasta 4 líneas y la barra con sus tres marcas.
    expect(view.damos.length).toBeLessThanOrEqual(4);
    expect(view.recibimos.length).toBeLessThanOrEqual(4);
    for (const m of ["a su favor", "parejo", "a nuestro favor"]) expect(html).toContain(m);
    // Cada línea abre su "¿Por qué este precio?".
    expect((html.match(/class="tr-l"/g) ?? []).length).toBe(view.damos.length + view.recibimos.length);
  });

  it("la barra: parejo en el medio, a su favor a la izquierda", () => {
    expect(barraPos(105)).toBe(50);
    expect(barraPos(140)).toBe(0);
    expect(barraPos(70)).toBe(100);
    expect(barraPos(300)).toBe(0);
  });

  it("el almacén muestra lo apartado, la reserva con su porqué y la lista Nunca con candado", () => {
    const { co, sim } = cartaReal();
    sim.apply({ type: "trato", act: "nunca", cat: 3, on: true });
    const html = tratoStoreHtml(co.slow());
    expect(html).toContain("para tratar");
    expect(html).toContain("Reserva:");
    expect(html).toContain('data-nunca="3" aria-pressed="true"');
    expect(html).toContain("La última semilla de cada cepa");
  });

  it("la tarjeta de la piedra dice qué es, quién acampa y ofrece Mover y No aquí", () => {
    const { co } = cartaReal();
    const html = piedraCardHtml(co.slow());
    expect(html).toContain("La piedra del trato");
    expect(html).toContain("Ver el trato con los");
    expect(html).toContain("data-tr-mover");
    expect(html).toContain("data-tr-noaqui");
  });
});
