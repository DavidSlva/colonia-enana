/**
 * Fase 9, tramo 9b: el choque en la ciudad mirada (docs/diseno.md, "Fase 9", reglas 8 y 10). Lo que arma las
 * entradas de la fórmula del contrato (`guerra/formula.ts`, la misma del choque resumido de 9d): los luchadores con
 * nombre de la colonia, el grupo enemigo, el lugar del frente y "lo que se espera" de cada postura. Lo que cambia la
 * partida (golpes, heridas, botín) lo aplica `index.ts`.
 *
 * "Lo que se espera" se calcula con `resolverResumido` sobre CINCO futuros con un azar propio sembrado por el tick y
 * el grupo (nunca con el flujo "choque": mirar no gasta azar de la partida), así la carta dice una cuenta que se
 * puede volver a hacer y que no miente sobre la fórmula que después decide.
 */
import { Activity, Tier } from "../agents";
import type { Sim } from "../sim";
import { Rng } from "../rng";
import { SKILL_COMBATE } from "../systems/worktypes";
import { F, NUM_FACETS } from "../people/data";
import { armasDe, luchadoresExtra, type GanchosGuerra, type ChoqueEntrada, type GrupoResumido, type Luchador, type Lugar } from "../guerra/api";
import { resolverResumido, fuerzaLuchador, type ResumidoOpciones } from "../guerra/formula";
import type { DificultadId } from "../../content/dificultad";
import { guerraEra } from "../../content/guerra-eras";

/** Un enemigo típico por era del clan (combate, arma y armadura en puntos del contrato). */
export const ENEMIGO = { combate: 5, arma: 6, armadura: 4 } as const;

/** La guerra, parte 8: el arma y la armadura de un enemigo típico de la era `era` (−1: el de antes). */
export function enemigoDeEra(era: number): { arma: number; armadura: number } {
  if (era <= 0) return { arma: ENEMIGO.arma, armadura: ENEMIGO.armadura };
  const g = guerraEra(era);
  return { arma: ENEMIGO.arma + g.arma, armadura: ENEMIGO.armadura + g.armadura };
}

/** Colonos N0 adultos vivos, en orden de ranura. */
export function adultos(sim: Sim): number[] {
  const ag = sim.agents;
  const out: number[] = [];
  const pe = sim.people;
  for (let a = 0; a < ag.count; a++) {
    if (ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead) continue;
    const p = ag.nameId[a];
    if ((pe?.lifeStage?.(p) ?? 1) !== 1) continue;
    out.push(a);
  }
  return out;
}

/** Valentía 0..100 de una persona (50 sin módulo de personas). */
export function valentia(sim: Sim, p: number): number {
  const fac = (sim.people as unknown as { facet?: Uint8Array } | null)?.facet;
  return fac && p * NUM_FACETS + F.valentia < fac.length ? fac[p * NUM_FACETS + F.valentia] : 50;
}

/** ¿Tiene hijos chicos? (no va a la guardia si hay otros). */
export function hijosChicos(sim: Sim, p: number): boolean {
  const pe = sim.people;
  const lin = pe?.lineage?.(p);
  if (!lin) return false;
  for (const c of lin.children) if ((pe?.lifeStage?.(c) ?? 1) === 0) return true;
  return false;
}

/** El luchador de un colono: Combate, lo que le da `ArmasHook` (9c), su ánimo, y la causa en palabras. */
export function luchadorDe(sim: Sim, g: GanchosGuerra, a: number, armarATodos: boolean): Luchador {
  const p = sim.agents.nameId[a];
  const combate = sim.people?.skillLevel(p, SKILL_COMBATE) ?? 0;
  let ar = armasDe(g, a);
  // "Armar a todos" sin 9c: un palo aguzado a cada adulto (lo mínimo que se reparte).
  if (armarATodos && ar.arma === 0) ar = { arma: 3, armadura: ar.armadura, causa: "un palo aguzado" };
  const animo = sim.people?.mood(p) ?? 0;
  const causa = `Combate ${combate}${ar.arma || ar.armadura ? ` y ${ar.causa}` : ", sin armas"}`;
  return { agente: a, persona: p, combate, arma: ar.arma, armadura: ar.armadura, animo, causa };
}

/**
 * Los nuestros en el frente, adelante los que van primero: la guardia, los reclutados, los que tienen armas y, con
 * "armar a todos" o defendiendo la casa, los demás adultos sanos. Más los luchadores extra (criaturas domadas).
 */
export function nuestros(sim: Sim, g: GanchosGuerra, guardia: readonly number[], reclutado: (a: number) => boolean, herido: (p: number) => boolean, todos: boolean, armarATodos: boolean): Luchador[] {
  const ag = sim.agents;
  const out: Luchador[] = [];
  const ya = new Set<number>();
  const meter = (a: number) => {
    if (ya.has(a) || a < 0 || a >= ag.count || ag.activity[a] === Activity.Dead) return;
    if (herido(ag.nameId[a])) return;
    ya.add(a);
    out.push(luchadorDe(sim, g, a, armarATodos));
  };
  const pid2a = new Map<number, number>();
  const ad = adultos(sim);
  for (const a of ad) pid2a.set(ag.nameId[a], a);
  for (const p of guardia) meter(pid2a.get(p) ?? -1);
  for (const a of ad) if (reclutado(a)) meter(a);
  for (const a of ad) if (armasDe(g, a).arma > 0) meter(a);
  if (todos || armarATodos) for (const a of ad) meter(a);
  for (const l of luchadoresExtra(g, 0)) out.push(l);
  return out;
}

/** El grupo enemigo de `n` cabezas (si quien lo manda no trae su fuerza), con su jefe con nombre. */
export function grupoEnemigo(n: number, jefe: string, era = -1): GrupoResumido {
  // La guerra, parte 8: el metal y la armadura de su era (sin era, el de antes).
  const e = enemigoDeEra(era);
  const una = fuerzaLuchador({ agente: 0, persona: -1, combate: ENEMIGO.combate, arma: e.arma, armadura: e.armadura, animo: 0, causa: "" });
  const j: Luchador = { agente: 0, persona: -1, combate: ENEMIGO.combate + 3, arma: e.arma + 2, armadura: e.armadura + 2, animo: 20, causa: jefe };
  return { n: Math.max(1, n), fuerza: una * Math.max(1, n), aguante: 0, nombrados: [j], causa: `uno de los suyos` };
}

/** Resumen de cinco futuros de un choque: cuántos de los cinco ganamos, rango de heridos nuestros y si alguno muere. */
export interface Espera {
  gana: number;
  heridosMin: number;
  heridosMax: number;
  muere: boolean;
}

/** "Lo que se espera" con `resolverResumido` (cinco futuros, azar propio sembrado por `semilla`). */
export function esperar(e: ChoqueEntrada, dificultad: DificultadId, semilla: number, opts: Partial<ResumidoOpciones> = {}): Espera {
  let gana = 0,
    hmin = Infinity,
    hmax = 0,
    muere = false;
  for (let k = 0; k < 5; k++) {
    const r = resolverResumido(new Rng(semilla, k + 1), e, { dificultad, ...opts });
    if (r.cede === "ellos") gana++;
    let h = 0;
    for (const g of r.golpes) {
      if (g.bando !== 0) continue;
      h++;
      if (g.grado === "muerte") muere = true;
    }
    hmin = Math.min(hmin, h);
    hmax = Math.max(hmax, h);
  }
  return { gana, heridosMin: hmin === Infinity ? 0 : hmin, heridosMax: hmax, muere };
}

/** El lugar del frente (sin trampas: las pone quien maneja el choque en el lance en que saltan). */
export function lugarDe(muro: 0 | 1 | 2, puerta: number, ancho: number, noche: boolean, altura = false): Lugar {
  return { muro, puerta, ancho, altura, noche, trampas: [] };
}
