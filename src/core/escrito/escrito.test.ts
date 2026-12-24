/**
 * Fase 10, tramo 10c, "La palabra que queda": la "Lista cuando" del tramo (docs/diseno.md, tabla de la fase 10) con
 * partidas armadas que ya saben runas (la era del Bronce todavía no se alcanza: el paso de era está en revisión).
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { Tier, Activity } from "../agents";
import { Tile } from "../map";
import { registerSystems } from "../systems";
import { stateHash } from "../hash";
import { TICKS_PER_DAY } from "../calendar";
import { checkSaveResume } from "../testing/guardado";
import type { People } from "../people";
import { saberOf, type SaberModule } from "../saber";
import { SaberEstado } from "../saber/api";
import { vistaOf } from "../systems/vista";
import { cronicaOf } from "../cronica";
import { ESCRITO_BLOB, dormido, oirEdades, DORMIDO_RECORDAR_PCT } from "../edades/api";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { HUMEDAD_DIAS } from "../../content/escrito";
import { escritoOf, OBJ_ARCHIVO, OBJ_PIEDRA_RUNICA, type Escrito } from "./index";
import { ADELANTO_DORMIDO, LIBRO_RITMO, escribible } from "./archivo";

const days = (sim: Sim, n: number) => {
  for (let t = 0; t < n * TICKS_PER_DAY; t++) sim.step();
};
const idx = (id: string) => DESCUBRIMIENTOS.findIndex((x) => x.id === id);

/** Personas vivas (detalladas). */
function vivos(sim: Sim): number[] {
  const out: number[] = [];
  for (let a = 0; a < sim.agents.count; a++) if (sim.agents.tier[a] !== Tier.Free && sim.agents.activity[a] !== Activity.Dead) out.push(sim.agents.nameId[a]);
  return out;
}
function matar(sim: Sim, p: number): void {
  const a = saberOf(sim)!.agentOf(p);
  if (a >= 0) (sim.people as People).killHook!(a, "accidente");
}

/** Una partida que ya sabe runas y tablillas (las sabe `lector`) y en la que `otro` sabe contar las lunas. */
function partidaEscrita(seed = 5): { sim: Sim; s: SaberModule; e: Escrito; lector: number; otro: number } {
  const sim = new Sim({ w: 48, h: 48, d: 3, seed, colonists: 7 });
  registerSystems(sim);
  days(sim, 1);
  const s = saberOf(sim)!;
  const [lector, otro] = vivos(sim).filter((p) => (sim.people as People).ageOf(p) >= 18);
  s.darSaber(lector, idx("muescas"));
  s.darSaber(lector, idx("runas"));
  s.darSaber(lector, idx("tablillas"));
  s.darSaber(otro, idx("cuenta_lunas"));
  s.recount();
  return { sim, s, e: escritoOf(sim)!, lector, otro };
}

describe("10c · lo escrito", () => {
  it("piedra con runas, archivo y la primera tablilla: 'Desde aquí, lo escrito' en la crónica y en el relato", () => {
    const { sim, e, lector } = partidaEscrita();
    days(sim, 1);
    const vi = vistaOf(sim)!;
    const piedra = vi.objeto(OBJ_PIEDRA_RUNICA);
    expect(piedra?.p).toBe(lector);
    expect(vi.objeto(OBJ_ARCHIVO)).toBeTruthy();
    for (let d = 0; d < 6 && e.desde < 0; d++) days(sim, 1);
    expect(e.desde).toBeGreaterThanOrEqual(0);
    expect(e.tab.length).toBeGreaterThan(0);
    expect(e.tab.every((t) => escribible(DESCUBRIMIENTOS[t.d].id))).toBe(true);
    const cr = cronicaOf(sim)!;
    const hechos = cr.facts({ prefijo: "edad:escrito" } as never);
    expect(hechos.some((h) => JSON.stringify(h.text).includes("Desde aquí, lo escrito"))).toBe(true);
    const caps = cr.chapters();
    const relato = JSON.stringify(cr.relato(caps[caps.length - 1].id));
    expect(relato).toContain("Desde aquí, lo escrito");
    // La tarjeta del archivo dice qué guarda y quién lo escribió.
    const t = e.tarjeta(vi.objeto(OBJ_ARCHIVO)!)!;
    expect(t.titulo).toBe("Archivo");
    expect(t.texto).toMatch(/Guarda (una tablilla|\d+ tablillas)/);
    expect(e.tarjeta(piedra!)!.texto).toContain("La talló");
    expect(vi.novedades().some((n) => n.id === "escrito:tablilla" || n.id === "escrito:piedra")).toBe(true);
  }, 120_000);

  it("muere el último que sabía un saber escrito: duerme en su tablilla y se recuerda al cuarto del costo", () => {
    const { sim, s, e, otro } = partidaEscrita(6);
    const d = idx("cuenta_lunas");
    for (let k = 0; k < 12 && !e.tab.some((t) => t.d === d); k++) days(sim, 1);
    expect(e.tab.some((t) => t.d === d)).toBe(true);
    expect(dormido(sim, "cuenta_lunas")).toBe(true);
    expect(dormido(sim, "fuego")).toBe(false);
    for (let p = 0; p < s.cap; p++) if (s.learn[p] === d + 1) s.learn[p] = 0; // sin aprendices: muere el saber
    matar(sim, otro);
    s.run();
    expect(s.state[d]).toBe(SaberEstado.Olvidado);
    days(sim, 2);
    const k = s.lineD.indexOf(d);
    expect(k).toBeGreaterThanOrEqual(0);
    // La línea de recuerdo cuesta la mitad y lo escrito adelanta la mitad de ella: queda un cuarto.
    expect(ADELANTO_DORMIDO).toBe(100 - 2 * DORMIDO_RECORDAR_PCT);
    const falta = s.lineCost[k] - s.lineProg[k];
    expect(falta * 2).toBeLessThanOrEqual(s.lineCost[k] + 1);
    expect(sim.cards.some((c) => c.title.startsWith("Duerme en el archivo:"))).toBe(true);
    const linea = s.views().lines.find((l) => l.id === "cuenta_lunas")!;
    expect(linea.why).toContain("tablilla");
    // Una sola vez por pérdida: otro día no adelanta otra vez.
    const prog = s.lineProg[k];
    days(sim, 1);
    expect(s.lineProg[s.lineD.indexOf(d)]).toBeLessThanOrEqual(prog + 50 * 100);
  }, 120_000);

  it("una filtración cerca del archivo avisa antes y después borra una tablilla cruda", () => {
    const { sim, e } = partidaEscrita(7);
    for (let k = 0; k < 8 && e.tab.length < 2; k++) days(sim, 1);
    const ar = vistaOf(sim)!.objeto(OBJ_ARCHIVO)!;
    const crudas0 = e.tab.filter((t) => !t.c).length;
    expect(crudas0).toBeGreaterThan(0);
    const oidos: string[] = [];
    oirEdades(sim, (h) => oidos.push(h.k));
    const m = sim.map;
    const x = m.xOf(ar.pos), y = m.yOf(ar.pos), z = m.zOf(ar.pos);
    let puesto = false;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [2, 0], [0, 2]]) {
      if (!m.inBounds(x + dx, y + dy, z) || puesto) continue;
      m.setTile(m.idx(x + dx, y + dy, z), Tile.Water);
      puesto = true;
    }
    expect(puesto).toBe(true);
    days(sim, 1);
    expect(sim.cards.some((c) => c.title === "El archivo se moja" && c.gravity === "amenaza")).toBe(true);
    expect(sim.cards.some((c) => c.title === "Se borró una tablilla")).toBe(false);
    days(sim, HUMEDAD_DIAS + 1);
    expect(sim.cards.some((c) => c.title === "Se borró una tablilla" && !!c.cause)).toBe(true);
    expect(oidos).toContain("tablilla:mojada");
  }, 120_000);

  it("un libro enseña sin maestro (con la imprenta puesta a mano)", () => {
    const { sim, s, e, lector } = partidaEscrita(8);
    e.imprentaHook = () => true;
    const d = idx("cuenta_lunas");
    for (let k = 0; k < 12 && !e.libros.some((l) => l.d === d); k++) days(sim, 1);
    expect(e.libros.some((l) => l.d === d)).toBe(true);
    let leyo = false;
    for (let k = 0; k < 40 && !leyo; k++) {
      days(sim, 1);
      leyo = (cronicaOf(sim)!.facts({ prefijo: "edad:escrito:leyo" } as never) as unknown[]).length > 0;
    }
    expect(leyo).toBe(true);
    expect(LIBRO_RITMO).toBe(10);
    expect(s.knows(lector, d) || vivos(sim).some((p) => s.knows(p, d))).toBe(true);
  }, 120_000);
});

describe("10c · la huella y el guardado", () => {
  it("sin runas no hay bloque ni efecto: el stateHash es el mismo con y sin el escrito", () => {
    for (const seed of [2026, 11]) {
      const a = new Sim({ w: 48, h: 48, d: 3, seed, colonists: 7 });
      registerSystems(a);
      const b = new Sim({ w: 48, h: 48, d: 3, seed, colonists: 7 });
      registerSystems(b, { escrito: false });
      days(a, 12);
      days(b, 12);
      expect([...a.saveHooks.keys()]).not.toContain(ESCRITO_BLOB);
      expect(stateHash(a)).toBe(stateHash(b));
    }
  }, 120_000);

  it("guardar y seguir es igual a no guardar, con archivo, tablillas y un saber dormido", () => {
    const r = checkSaveResume({
      sim: { w: 48, h: 48, d: 3, seed: 6, colonists: 7 },
      setup: () => {},
      daily: (sim) => {
        const day = Math.floor(sim.tick / TICKS_PER_DAY);
        const s = saberOf(sim)!;
        if (day === 1) {
          const ps = vivos(sim).filter((p) => (sim.people as People).ageOf(p) >= 18);
          s.darSaber(ps[0], idx("muescas"));
          s.darSaber(ps[0], idx("runas"));
          s.darSaber(ps[0], idx("tablillas"));
          s.darSaber(ps[1], idx("cuenta_lunas"));
          s.recount();
        }
        if (day === 9) {
          const d = idx("cuenta_lunas");
          for (let p = 0; p < s.cap; p++) if (s.learn[p] === d + 1) s.learn[p] = 0;
          for (const p of vivos(sim)) if (s.knows(p, d)) matar(sim, p);
        }
      },
      ticks: 14 * TICKS_PER_DAY,
      saves: [5 * TICKS_PER_DAY + 7, 10 * TICKS_PER_DAY + 3],
      every: 25,
    });
    expect(r.diverged).toBeNull();
    expect([...r.reference.saveHooks.keys()]).toContain(ESCRITO_BLOB);
    expect(escritoOf(r.reference)!.tab.length).toBeGreaterThan(0);
  }, 240_000);
});
