import { describe, expect, it } from "vitest";
import { Sim } from "../core/sim";
import { registerSystems } from "../core/systems";
import { generateWorld, siteAt, suggestSites } from "../core/world";
import { stateHash } from "../core/hash";
import { enfermeriaOf } from "../core/enfermeria";
import { CUI_POSE, CUI_ARRODILLA, CUI_CARGA, CUI_CARGADO, ENF3_CAMA, ENF3_CUIDADO, CUI_TOS, CUI_MANTA } from "../core/protocol";
import type { HeridoVista } from "../core/enfermeria/api";
import { demoEnfermeria } from "./enfermeria-demo";
import { enfermeriaTres } from "./enfermeria-vista";
import { heridosHtml, cuartoCurarHtml, ordenHeridos } from "./enfermeria-ui";
import { saludHtml, causaSola, juntarY } from "./people-ui";

function game(seed = 31) {
  const world = generateWorld(seed);
  const s = suggestSites(world)[0];
  const sim = new Sim({ w: 48, h: 48, d: 4, seed, colonists: 8, site: siteAt(world, s.x, s.y) });
  registerSystems(sim);
  return sim;
}

const herido = (o: Partial<HeridoVista>): HeridoVista => ({
  persona: 1, agente: 1, nombre: "Ovo Brasa", gravedad: 1, tramo: "grave", lugar: 2, primero: false, atiende: -1,
  grado: null, causas: [], falto: "", riesgo: "Hay que vigilarlo", pct: -1, quedan: -1, clase: null, mal: null, ...o,
} as HeridoVista);

describe("enfermería E5: la vista y la pantalla", () => {
  it("con heridos de verdad: camas, quien atiende arrodillado y la foto no cambia la partida", () => {
    const sim = game();
    const msg = demoEnfermeria(sim);
    expect(msg).toMatch(/heridos/);
    const h0 = stateHash(sim);
    const e3 = enfermeriaTres(sim)!;
    expect(stateHash(sim)).toBe(h0); // mirar no cambia nada
    expect(e3).toBeTruthy();
    expect(e3.camas.length % ENF3_CAMA).toBe(0);
    expect(e3.camas.length).toBeGreaterThan(0);
    expect(e3.cuidado.length % ENF3_CUIDADO).toBe(0);
    const poses = new Set<number>();
    for (let k = 0; k < e3.cuidado.length; k += ENF3_CUIDADO) poses.add(e3.cuidado[k + 1] & CUI_POSE);
    expect(poses.has(CUI_ARRODILLA)).toBe(true);
    // La ficha completa lee lo que hay (clase, hecho, atención con causas) sin romper con los huecos de E2 y E3.
    const e = enfermeriaOf(sim)!;
    const hs = e.vista().heridos;
    expect(hs.length).toBeGreaterThanOrEqual(3);
    for (const v of hs) {
      const f = e.ficha(v.persona);
      if (f) expect(saludHtml(f)).toContain("salud");
    }
    expect(heridosHtml(e.vista())).toContain("data-ficha");
  });

  it("llevar: el caído va al hombro de quien lo lleva", () => {
    const sim = game(7);
    const msg = demoEnfermeria(sim, "llevar");
    const e3 = enfermeriaTres(sim);
    console.log(`[E5] demo llevar: ${msg} · cuidado ${JSON.stringify(e3?.cuidado)}`);
    if (!e3) return;
    let carga = -1, cargado = -1;
    for (let k = 0; k < e3.cuidado.length; k += ENF3_CUIDADO) {
      const p = e3.cuidado[k + 1] & CUI_POSE;
      if (p === CUI_CARGA) carga = e3.cuidado[k];
      if (p === CUI_CARGADO) cargado = e3.cuidado[k + 2];
    }
    // Si alguien lleva a un caído en el momento, los dos se ven juntos (cargado apunta a quien carga).
    expect(carga).toBeGreaterThanOrEqual(0); // con esta semilla, alguien lleva a un caído en ese momento
    expect(cargado).toBe(carga);
  });

  it("la lista de heridos: el orden de la fila, Primero a y la ficha con 44 px", () => {
    const hs = [herido({ persona: 3, lugar: 1, nombre: "Uma Roca" }), herido({ persona: 2, lugar: 0, tramo: "muerte", nombre: "Ivo Musgo", quedan: 300 }), herido({ persona: 4, lugar: -1, grado: "buena", nombre: "Ada Pez", causas: ["Atención buena: Ovo tiene buena mano"] })];
    expect(ordenHeridos(hs).map((h) => h.persona)).toEqual([2, 3, 4]);
    const html = heridosHtml({ heridos: hs } as never);
    expect(html).toContain('data-primero="3"');
    expect(html).not.toContain('data-primero="2"'); // el próximo no necesita "Primero a"
    expect(html).toContain("Le quedan unas 6 horas");
    expect(heridosHtml(undefined)).toContain("No hay heridos");
  });

  it("la ficha de salud: clase, lo que se hizo, grado con sus causas, lo que faltó, plazo y secuela", () => {
    const h = saludHtml({ ...herido({ clase: "hueso", grado: "sencilla", causas: ["Atención sencilla: Ovo sabe poco", "no había cama"], falto: "cama de curar", plazoHoras: 4, secuela: "cojera", lugar: 1 }), hecho: ["lavó", "entablilló"] } as never);
    expect(h).toContain("Lo que se hizo: lavó y entablilló");
    expect(h).toContain("grado-sencilla");
    expect(h).toContain("Ovo sabe poco");
    expect(h).not.toContain("Atención sencilla: ");
    expect(h).toContain("Faltó");
    expect(h).toContain("Le quedan unas 4 horas");
    expect(h).toContain("cojera");
    expect(h).toContain("data-primero");
    expect(causaSola("Atención torpe: le faltó agua; faltó cama")).toBe("Le faltó agua");
    expect(juntarY(["a", "b", "c"])).toBe("a, b y c");
  });

  it("el cuarto de curar en su tarjeta", () => {
    const h = cuartoCurarHtml({ llave: 0, grado: "buena", camas: 2, limpias: 1, falta: ["agua cerca"], delJugador: true } as never);
    expect(h).toContain("1 cama limpia de 2");
    expect(h).toContain("Falta: agua cerca");
  });

  it("E4: los enfermos llevan manta y la tos se ve; la ficha dice el mal, su causa y por qué no hay dónde aislar", () => {
    const sim = game(33);
    expect(demoEnfermeria(sim, "males")).toMatch(/enfermos/);
    const h0 = stateHash(sim);
    const e3 = enfermeriaTres(sim)!;
    expect(stateHash(sim)).toBe(h0);
    const bits: number[] = [];
    for (let k = 0; k < e3.cuidado.length; k += ENF3_CUIDADO) bits.push(e3.cuidado[k + 1]);
    expect(bits.filter((b) => b & CUI_MANTA).length).toBe(3);
    expect(bits.filter((b) => b & CUI_TOS).length).toBe(1);
    const e = enfermeriaOf(sim)!;
    const p = [...e.males.e.entries()].find(([, x]) => x.mal === "tos")![0];
    const html = saludHtml(e.ficha(p)!);
    expect(html).toContain("Tos");
    expect(html).toContain("Durnak");
    expect(html).toContain("No hay dónde aislar");
    const con = saludHtml({ ...e.ficha(p)!, enfermo: { ...e.ficha(p)!.enfermo!, puedeAislar: true, sinDonde: undefined } });
    expect(con).toMatch(/data-aislar="1"/);
    expect(con).toContain("Aislar a");
  });
});
