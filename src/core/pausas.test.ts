/**
 * "Solo lo importante pausa" (decisión 2026-12-18). David, jugando en el teléfono: "me gustaría que haya una parte
 * donde solo los elementos más importantes nos hagan saltar, que lo demás quede por defecto en las acciones, porque se
 * pausa a cada rato". Antes: 8–18 pausas por hora real a 1× en los primeros dos años (casi todas cartas con opciones).
 *
 * Aquí: qué es importante, que cada carta tenga una opción por defecto que no hace daño, y una partida medida.
 * La meta en seis semillas está en pausas.slow.test.ts.
 */
import { describe, it, expect } from "vitest";
import { Sim, CARD_TIMEOUT } from "./sim";
import { registerSystems } from "./systems";
import { TEMPLATES } from "./events";
import { DEFAULT_AUTOPAUSE, cardPauses, decidePause, foodPauses, importantCard, modeOf } from "./autopause";
import type { Efecto, Opcion } from "../content/types";
import type { EventCard } from "./people/api";
import { VISITA_COMERCIO, VISITA_VIAJERO } from "../content/mundo";
import { PROPUESTA_TALLADO } from "../content/obras";
import { THIRST_OPTIONS } from "./systems/agua";
import { medirPausas, lineaMedida, DIAS_POR_HORA } from "./testing/pausas";
import { buildPending } from "../client/pending";

const card = (over: Partial<EventCard>): EventCard => ({ id: 1, tick: 0, title: "Carta", text: "", options: [], ...over });
const IMP = { ...DEFAULT_AUTOPAUSE, modo: "importante" as const };
const TODO = { ...DEFAULT_AUTOPAUSE, modo: "todo" as const };

describe("qué pausa en «Solo lo importante»", () => {
  it("es el modo de fábrica, también para los ajustes guardados de antes", () => {
    expect(modeOf(DEFAULT_AUTOPAUSE)).toBe("importante");
    expect(modeOf({ bad: true, crisis: true, all: false })).toBe("importante");
  });

  it("pausan: amenazas, peligro de muerte, ataques graves, la era y sus crisis", () => {
    expect(importantCard(card({ gravity: "amenaza" }))).toBe("amenaza");
    for (const source of ["herida:fiebre", "herida:frio", "fauna:ataque"]) expect(importantCard(card({ gravity: "mala", source }))).toBe("peligro");
    for (const source of ["era_transicion_inicio", "era_cambio", "era_fracaso", "era_retroceso"]) expect(importantCard(card({ gravity: "buena", source }))).toBe("era");
    expect(importantCard(card({ gravity: "mala", source: "era_crisis_fuego", options: ["a", "b"] }))).toBe("crisis_era");
    for (const c of [card({ gravity: "amenaza" }), card({ source: "era_cambio" })]) expect(cardPauses(c, IMP) && cardPauses(c, TODO)).toBe(true);
  });

  it("no pausan (y en «Preguntar todo» sí): cartas con opciones, malas, crisis y muertes", () => {
    const opts = card({ gravity: "buena", options: ["Recibirlo", "Despedirlo"], source: "social_forastero" });
    const mala = card({ gravity: "mala", source: "personal_pesadilla" });
    expect(cardPauses(opts, IMP)).toBe(false);
    expect(cardPauses(mala, IMP)).toBe(false);
    expect(cardPauses(opts, TODO)).toBe(true);
    expect(cardPauses(mala, TODO)).toBe(true);
    expect(decidePause([opts, mala], [{ type: "crisis", person: 0, label: "Rabieta" }], IMP)).toBeNull();
    expect(decidePause([opts], [], TODO)?.pause).toBe(true);
    // Una muerte: se dice y frena a 1×, sin pausar.
    const d = decidePause([], [{ type: "death", agent: 0, cause: "vejez" }], IMP, () => "Erza");
    expect(d).toMatchObject({ pause: false, slowDown: true, reason: "Erza murió de vejez" });
    expect(decidePause([], [{ type: "death", agent: 0, cause: "vejez" }], TODO)?.pause).toBe(true);
  });

  it("la comida: pausa la última (etapa 2), no la de 3 días", () => {
    expect(foodPauses(2, IMP)).toBe(true);
    expect(foodPauses(1, IMP)).toBe(false);
    expect(foodPauses(1, TODO)).toBe(true);
    expect(foodPauses(1, { ...TODO, bad: false })).toBe(false);
  });

  it("una amenaza abre su carta en los dos modos", () => {
    for (const s of [IMP, TODO]) expect(decidePause([card({ id: 4, gravity: "amenaza", title: "¡Derrumbe!" })], [], s)).toMatchObject({ pause: true, openCard: 4 });
  });
});

/**
 * La opción por defecto (la primera visible: el director usa la primera que cumpla su requisito, o la que menos comida
 * gasta en una hambruna) no hace daño en ninguna carta que se elige sola: sin heridas, sin inundar más de una casilla,
 * sin derrumbes, sin gastar más de 5 de comida ni dejar a todos de mal ánimo.
 */
function dañino(efs: readonly Efecto[], todas: readonly Opcion[]): string | null {
  for (const e of efs) {
    // Lo que pasa elija lo que elija (la herida de "Un mal golpe" ya ocurrió) no lo causa la opción.
    if (todas.every((o) => o.efectos.some((f) => JSON.stringify(f) === JSON.stringify(e)))) continue;
    if (e.tipo === "herida") return "herida";
    if (e.tipo === "mapa" && (e.cambio !== "inundacion" || (e.radio ?? 0) > 1)) return `mapa ${e.cambio} ${e.radio ?? ""}`;
    if (e.tipo === "recurso" && e.recurso === "comida" && e.cantidad < -5) return `comida ${e.cantidad}`;
    if (e.tipo === "recursoAzar" && e.min < -5) return `comida ${e.min}`;
    if (e.tipo === "animo" && e.a === "todos" && e.valor < -2) return `ánimo de todos ${e.valor}`;
    if (e.tipo === "animo" && e.valor <= -8) return `ánimo ${e.valor}`;
  }
  return null;
}

describe("cada carta tiene una opción por defecto sensata", () => {
  it("las plantillas que se eligen solas: la primera visible no hace daño", () => {
    const malas: string[] = [];
    let revisadas = 0;
    for (const t of TEMPLATES.values()) {
      if (!t.opciones) continue;
      expect(t.opciones.length, t.id).toBeGreaterThan(1);
      // Las importantes pausan: las decide el jugador (crecida: amenaza; crisis del paso de era).
      if (importantCard({ gravity: t.gravedad, source: t.id, options: ["a"] })) continue;
      revisadas++;
      // Por defecto sale la primera cuyo requisito se cumple: todas hasta la primera sin requisito pueden ser la elegida.
      const posibles: Opcion[] = [];
      for (const o of t.opciones) {
        posibles.push(o);
        if (!o.requiere) break;
      }
      for (const o of posibles) {
        const why = dañino(o.efectos, t.opciones);
        if (why) malas.push(`${t.id} «${o.texto}»: ${why}`);
      }
    }
    expect(revisadas).toBeGreaterThan(25);
    expect(malas).toEqual([]);
  });

  it("las cartas del núcleo: visitas, rincón de tallado y sed", () => {
    // Visitas del mundo: la primera no da ni gasta nada.
    expect(VISITA_COMERCIO.opciones("10 🍄", "4 ⛏")[0]).toBe("Que descansen y sigan");
    expect(VISITA_VIAJERO.opciones(3)[0]).toBe("Un lugar junto al fuego");
    // El rincón de tallado se arma solo si nadie dice que no (se deshace con un toque: cimiento 13c).
    expect(PROPUESTA_TALLADO.opciones[0]).toBe("Sí");
    // La sed: su opción por defecto ("Ahora no") sería mala, por eso es roja y pausa siempre.
    expect(THIRST_OPTIONS.length).toBe(2);
    expect(importantCard({ gravity: "amenaza", source: "agua:sed", options: THIRST_OPTIONS.slice() })).toBe("amenaza");
  });

  it("Pendientes dice qué se elegirá y lo que se eligió solo queda para revisar", () => {
    const base = { readCards: new Set<number>(), colonists: [], newDeaths: new Set<number>(), food: 100, alive: 7, hungry: 0, slow: null, goalsDone: [] };
    const c = { ...card({ id: 9, title: "Pasos en la ladera", options: ["Recibirlo", "Despedirlo"], gravity: "buena" }), porDefecto: 0, vence: CARD_TIMEOUT };
    const p = buildPending({ ...base, cards: [c], defaults: [{ title: "Un mal golpe", option: "Que descanse dos días" }] });
    expect(p.find((x) => x.key === "c9")?.text).toBe("Pasos en la ladera · si no, «Recibirlo»");
    expect(p.find((x) => x.key === "defaults")?.text).toBe("Se eligió solo: «Que descanse dos días»");
  });
});

describe("lo que se elige solo queda dicho", () => {
  it("en el registro de la partida y como hecho para la pantalla, con la fecha hasta la que se podía cambiar", () => {
    const sim = new Sim({ w: 32, h: 32, d: 3, seed: 11, colonists: 3 });
    registerSystems(sim);
    sim.addCard({ title: "Una decisión", text: "¿Qué hacemos?", options: ["Lo prudente", "Lo arriesgado"], gravity: "neutra" });
    const seen: string[] = [];
    while (sim.tick < CARD_TIMEOUT + 40) {
      sim.step();
      for (const e of sim.events.splice(0)) if (e.type === "default_choice") seen.push(`${e.option}|${e.until}`);
    }
    expect(seen).toEqual([`Lo prudente|${CARD_TIMEOUT}`]);
    expect(sim.log.some((l) => l.startsWith("Se eligió por defecto: «Lo prudente» en «Una decisión» (podías cambiarlo hasta el día 3 de primavera)"))).toBe(true);
  });
});

describe("una partida medida (la meta en seis semillas: pausas.slow.test.ts)", () => {
  it("semilla 5, descuidada, dos años: como mucho una pausa cada 10 minutos a 1× y ninguna importante perdida", () => {
    const r = medirPausas(5, true, 120);
    console.log(lineaMedida(r));
    expect(r.perdidas.importante).toEqual([]);
    expect(r.perdidas.todo).toEqual([]);
    expect(r.sinSource).toBe(0);
    expect(r.modos.importante.porHora).toBeLessThanOrEqual(6);
    // El modo de antes sigue pausando con todo lo que pausaba (aquí, más de una pausa cada 10 minutos).
    expect(r.modos.todo.pausas.length).toBeGreaterThan(r.modos.importante.pausas.length);
    expect(DIAS_POR_HORA).toBe(30);
  }, 120_000);
});
