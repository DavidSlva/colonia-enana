/**
 * Cimiento 16 (rama fuego-texto): "Cuentos junto al fuego" y "Un forastero llegó siguiendo el humo" salían en colonias
 * sin ninguna hoguera. Sin hoguera encendida salen los textos `sinFuego`; con una encendida, los de siempre.
 * Rama fuego-texto-2: lo mismo en el resto de plantillas (opciones, resultados, etiquetas de ánimo) y en las frases de
 * llegada de la crónica, que eligen su variante según la hoguera del momento en que se anota la llegada.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { TICKS_PER_DAY } from "../calendar";
import { People } from "../people";
import { stoneAgeOf } from "../systems/stoneage";
import { eventsOf } from ".";
import { TEMPLATES } from "./director";
import { HechoTipo, LLEGADA_SIN_FUEGO, type Hecho } from "../cronica/api";

/** Colonia de 8 el día 14 con comida de sobra, sin director automático; con `fuego`, una hoguera con leña (o apagada). */
function colony(fuego: "ninguna" | "encendida" | "apagada") {
  const sim = new Sim({ w: 40, h: 40, d: 4, seed: 7, colonists: 8 });
  registerSystems(sim, { events: { director: false, goals: false } });
  sim.tick = 13 * TICKS_PER_DAY + 600;
  sim.stock.food = 200;
  const people = sim.people as People;
  for (let p = 0; p < people.count; p++) people.agentOf[p] = p;
  const sa = stoneAgeOf(sim)!;
  sa.hearthPos.length = 0;
  sa.hearthFuel.length = 0;
  if (fuego !== "ninguna") {
    sa.hearthPos.push(sim.agents.pos[0]);
    sa.hearthFuel.push(fuego === "encendida" ? 500 : 0);
  }
  const ev = eventsOf(sim)!;
  ev.ctx.metrics.markDirty();
  ev.ctx.metrics.refresh(true);
  return { sim, ev };
}

function salen(fuego: "ninguna" | "encendida" | "apagada", id: string) {
  const { sim, ev } = colony(fuego);
  const card = ev.director.trigger(id);
  expect(card).toBeGreaterThan(0);
  const c = sim.cards.find((k) => k.id === card)!;
  const cronica = ev.ctx.st.chronicle.filter((e) => e.e === id).map((e) => e.x);
  return { fuego: !!ev.ctx.hooks.litHearth?.(), title: c.title, text: c.text, cause: c.cause ?? "", cronica: cronica.join(" ") };
}

const FUEGO = /fuego|humo|hoguera/i;

describe("cimiento 16: los textos de fuego exigen una hoguera encendida", () => {
  for (const id of ["social_noche_de_cuentos", "social_forastero"]) {
    it(`${id}: sin hoguera (o con la hoguera apagada) no habla de fuego`, () => {
      for (const f of ["ninguna", "apagada"] as const) {
        const r = salen(f, id);
        expect(r.fuego).toBe(false);
        for (const t of [r.title, r.text, r.cause, r.cronica]) expect(t.replace("No había fuego", "")).not.toMatch(FUEGO);
      }
    });

    it(`${id}: con una hoguera encendida sale el texto de siempre`, () => {
      const r = salen("encendida", id);
      expect(r.fuego).toBe(true);
      expect(`${r.title} ${r.text} ${r.cronica}`).toMatch(FUEGO);
    });
  }

  it("los títulos: «Cuentos junto al fuego» solo con fuego", () => {
    expect(salen("ninguna", "social_noche_de_cuentos").title).toBe("Cuentos en la oscuridad");
    expect(salen("encendida", "social_noche_de_cuentos").title).toBe("Cuentos junto al fuego");
    expect(salen("ninguna", "social_forastero").cronica).not.toContain("siguiendo el humo");
    expect(salen("encendida", "social_forastero").cronica).toContain("Un forastero llegó siguiendo el humo.");
  });
});

/** Las plantillas que tienen texto sin fuego (las de fuego-texto y las de fuego-texto-2). */
const CON_SIN_FUEGO = [...TEMPLATES.values()].filter((t) => t.sinFuego).map((t) => t.id);
const FUEGO_AMPLIO = /\b(fuegos?|hogueras?|humos?|brasas?|lumbre|fogatas?)\b/i;

/**
 * Dispara la plantilla (sin mirar sus condiciones: `fire` directo) y elige cada opción que tiene texto sin fuego, cada
 * una en una colonia nueva. Devuelve todo lo que la colonia leyó: carta, crónica, resultado, respuesta en la crónica y
 * ánimos nuevos.
 */
function todo(fuego: "ninguna" | "encendida" | "apagada", id: string): { fuego: boolean; textos: string[] } {
  const t = TEMPLATES.get(id)!;
  const opts = t.opciones ? Object.keys(t.sinFuego?.opciones ?? {}).map(Number) : [];
  const out: string[] = [];
  let lit = false;
  for (const orig of opts.length ? opts : [-1]) {
    const { sim, ev } = colony(fuego);
    lit = !!ev.ctx.hooks.litHearth?.();
    const recs: Hecho[] = [];
    const cr = sim.cronica!;
    const rec = cr.record.bind(cr);
    cr.record = (h: Hecho) => {
      recs.push(h);
      rec(h);
    };
    // Si la colonia de prueba no tiene a quien pide el filtro (el triste, el del nivel 2), los primeros de la lista.
    const ok = ev.director.fire(t, null, true) || ev.director.fire(t, (t.actores ?? []).map((_, k) => k), true);
    expect(ok, id).toBe(true);
    const c = sim.cards[sim.cards.length - 1];
    out.push(c.title, c.text, c.cause ?? "", ...c.options, ...ev.ctx.st.chronicle.filter((e) => e.e === id).map((e) => e.x));
    if (orig >= 0) {
      const pend = ev.ctx.st.pending.get(c.id)!;
      const vis = pend.o.indexOf(orig);
      if (vis < 0) continue; // la opción no se ve en esta colonia (su requisito)
      ev.director.choose(c.id, vis);
      out.push(sim.log[0], ...recs.filter((h) => h.k === HechoTipo.Carta).map((h) => h.x ?? ""));
    }
    for (const list of ev.ctx.st.thoughts.values()) for (const th of list) out.push(th.l);
  }
  return { fuego: lit, textos: out };
}

describe("cimiento 16: el resto de las plantillas y la crónica (fuego-texto-2)", () => {
  it("las plantillas pendientes tienen su texto sin fuego", () => {
    for (const id of ["social_consejo_del_rumbo", "subsuelo_huesos_de_piedra", "tradicion_relato_al_fuego", "social_migrantes"]) expect(CON_SIN_FUEGO).toContain(id);
  });

  for (const id of CON_SIN_FUEGO) {
    it(`${id}: sin hoguera (o apagada) nada de lo que se lee habla de fuego`, () => {
      for (const f of ["ninguna", "apagada"] as const) {
        const r = todo(f, id);
        expect(r.fuego).toBe(false);
        for (const x of r.textos) expect(x.replace("No había fuego", ""), `${id} (${f})`).not.toMatch(FUEGO_AMPLIO);
      }
    });
  }

  it("con hoguera, los textos de siempre", () => {
    const con = (id: string) => todo("encendida", id).textos.join(" | ");
    expect(con("social_consejo_del_rumbo")).toContain("El consejo del fuego");
    expect(con("social_consejo_del_rumbo")).toContain("En el consejo del fuego, la colonia eligió su rumbo.");
    expect(con("subsuelo_huesos_de_piedra")).toContain("La piedra quedó junto al fuego. Algunos ya le hablan.");
    expect(con("subsuelo_huesos_de_piedra")).toContain("La piedra quedó junto al fuego, y algunos empezaron a hablarle.");
    expect(con("social_migrantes")).toContain("Vieron el humo");
    expect(con("tradicion_relato_al_fuego")).toContain("Escuchó a los viejos junto al fuego");
    expect(con("tradicion_relato_al_fuego")).toContain("Cuando baja el fuego");
  });

  it("sin hoguera, los textos nuevos (mismo efecto: solo cambia la etiqueta del ánimo)", () => {
    const sin = (id: string) => todo("ninguna", id).textos.join(" | ");
    expect(sin("social_consejo_del_rumbo")).toContain("El consejo de la roca");
    expect(sin("subsuelo_huesos_de_piedra")).toContain("La piedra quedó en un rincón de la casa, y algunos empezaron a hablarle.");
    expect(sin("social_migrantes")).toContain("Oyeron que aquí sobra comida");
    expect(sin("tradicion_relato_al_fuego")).toContain("Escuchó a los viejos contar");
    // El ánimo es el mismo: misma cifra y mismos días.
    const animo = (f: "ninguna" | "encendida") => {
      const { ev } = colony(f);
      ev.director.fire(TEMPLATES.get("tradicion_relato_al_fuego")!, null, true);
      return [...ev.ctx.st.thoughts.values()].flat().map((th) => [th.v, th.u]);
    };
    expect(animo("ninguna")).toEqual(animo("encendida"));
  });

  it("la misma partida con y sin el texto: el azar no cambia (misma semilla, mismos actores)", () => {
    const actores = (f: "ninguna" | "encendida") => {
      const { sim, ev } = colony(f);
      for (const id of CON_SIN_FUEGO) ev.director.fire(TEMPLATES.get(id)!, null, true);
      return sim.cards.map((c) => c.personId);
    };
    expect(actores("ninguna")).toEqual(actores("encendida"));
  });

  it("las llegadas de la crónica: sin hoguera al llegar, la frase no habla de humo ni de fuego", () => {
    const llegadas = (f: "ninguna" | "encendida") => {
      const { sim } = colony(f);
      const cr = sim.cronica!;
      // Cinco sin clan y tres con clan: el armador recorre todas las variantes de cada lista antes de repetir.
      for (let p = 0; p < 8; p++) cr.record({ t: sim.tick, k: HechoTipo.Llegada, i: 1, a: p, s: p < 5 ? undefined : "Peñagris" });
      const flags = (cr as unknown as { store: { len: number; k: Int32Array | number[]; n: Int32Array | number[] } }).store;
      const ns: number[] = [];
      for (let r = 0; r < flags.len; r++) if (flags.k[r] === HechoTipo.Llegada) ns.push(flags.n[r]);
      const textos = cr.facts({ kinds: [HechoTipo.Llegada], order: "cronologico" }).map((v) => v.text.text);
      return { ns, textos };
    };
    const sin = llegadas("ninguna");
    expect(sin.ns.length).toBe(8);
    expect(sin.ns.every((n) => n === LLEGADA_SIN_FUEGO)).toBe(true);
    expect(sin.textos.length).toBe(8);
    for (const x of sin.textos) expect(x).not.toMatch(FUEGO_AMPLIO);
    const con = llegadas("encendida");
    expect(con.ns.every((n) => n !== LLEGADA_SIN_FUEGO)).toBe(true);
    expect(con.textos.join(" ")).toMatch(/siguiendo el humo|junto al fuego/);
  });

  it("una llegada anotada con fecha de antes (partida vieja que se rearma) no se marca", () => {
    const { sim } = colony("ninguna");
    const cr = sim.cronica!;
    cr.record({ t: sim.tick - 10, k: HechoTipo.Llegada, i: 1, a: 1 });
    const st = (cr as unknown as { store: { len: number; n: ArrayLike<number> } }).store;
    expect(st.n[st.len - 1]).not.toBe(LLEGADA_SIN_FUEGO);
  });
});
