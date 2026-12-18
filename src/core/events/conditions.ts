/**
 * Verificador de condiciones y elección de actores (EXP-09). Funciones puras sobre el contexto: no
 * cambian la simulación (salvo consumir el azar que se les pasa al elegir "al azar").
 */
import { SKILLS } from "../people/api";
import { ADULT_AGE } from "../people/life";
import { FACETS, FEARS, RelKind, TRAIT_HIGH, TRAIT_LOW, NUM_FACETS } from "../people/data";
import { Activity } from "../agents";
import { SEASONS, TICKS_PER_DAY, dateOf } from "../calendar";
import type { Rng } from "../rng";
import type { Actor, Condicion, FiltroActor, ModPeso, Op, Rol } from "../../content/types";
import type { EventsCtx } from "./ctx";
import { climateOf } from "../systems/clima";

export const ROLE_INDEX: Readonly<Record<Rol, number>> = { a: 0, b: 1, c: 2 };
const FACET_INDEX = new Map(FACETS.map((f, i) => [f.id, i]));
const FEAR_INDEX = new Map(FEARS.map((f, i) => [f.id, i]));
const SKILL_INDEX = new Map<string, number>(SKILLS.map((s, i) => [s, i]));
const REL_KIND: Record<string, number> = { amistad: RelKind.Amistad, rencor: RelKind.Rencor, familia: RelKind.Familia, pareja: RelKind.Pareja };

export function compare(a: number, op: Op, b: number): boolean {
  switch (op) {
    case "<":
      return a < b;
    case "<=":
      return a <= b;
    case ">":
      return a > b;
    case ">=":
      return a >= b;
    default:
      return a === b;
  }
}

export function skillIndex(id: string): number {
  return SKILL_INDEX.get(id) ?? -1;
}

/** Valor objetivo de una comparación de métrica (con `porColono`, multiplicado por la población). */
export function target(ctx: EventsCtx, v: number, porColono?: boolean): number {
  return porColono ? v * ctx.metrics.get("poblacion") : v;
}

/** ¿Se cumple la condición? Las métricas deben estar al día (ctx.metrics.refresh()). */
export function cumple(c: Condicion, ctx: EventsCtx): boolean {
  if ("m" in c) return compare(ctx.metrics.get(c.m), c.op, target(ctx, c.v, c.porColono));
  if ("estacion" in c) return (c.estacion as readonly string[]).includes(SEASONS[dateOf(ctx.tick).season]);
  if ("hiela" in c) return (climateOf(ctx.sim).cold[dateOf(ctx.tick).season] ?? false) === c.hiela;
  if ("brota" in c) return (climateOf(ctx.sim).forageYield[dateOf(ctx.tick).season] ?? 0) > 0 === c.brota;
  if ("seco" in c) return climateOf(ctx.sim).drought === c.seco;
  if ("bandera" in c) return ctx.flag(c.bandera) === c.es;
  if ("ocurrio" in c) return occurred(ctx, c.ocurrio, c.dias);
  if ("noOcurrio" in c) return !occurred(ctx, c.noOcurrio, c.dias);
  if ("cumplido" in c) return ctx.st.done.includes(c.cumplido);
  if ("noCumplido" in c) return !ctx.st.done.includes(c.noCumplido);
  if ("relatos" in c) return !!ctx.lore && ctx.lore.countStories(c.relatos, c.estado) >= c.min;
  if ("espiritu" in c) return !!ctx.lore && ctx.lore.spiritMood(c.espiritu);
  if ("hayColono" in c) {
    const m = ctx.metrics;
    for (let k = 0; k < m.rosterN; k++) if (matches(ctx, m.rosterPerson[k], m.rosterAgent[k], c.hayColono, null)) return true;
    return false;
  }
  return false;
}

export function cumpleTodas(cs: readonly Condicion[], ctx: EventsCtx): boolean {
  for (const c of cs) if (!cumple(c, ctx)) return false;
  return true;
}

function occurred(ctx: EventsCtx, id: string, dias?: number): boolean {
  const t = ctx.st.lastFired.get(id);
  if (t === undefined) return false;
  return dias === undefined || ctx.tick - t <= dias * TICKS_PER_DAY;
}

/** Peso entero (× 100) con los multiplicadores que se cumplen. */
export function pesoCon(peso: number, mods: readonly ModPeso[] | undefined, ctx: EventsCtx): number {
  let w = peso * 100;
  if (mods) for (const m of mods) if (cumpleTodas(m.si, ctx)) w *= m.x;
  return Math.round(w);
}

/** ¿La persona `p` (agente `a`) pasa el filtro? `chosen` = persona por rol ya elegida (-1 = ninguna). */
export function matches(ctx: EventsCtx, p: number, a: number, f: FiltroActor, chosen: readonly number[] | null): boolean {
  const people = ctx.people;
  const sim = ctx.sim;
  if (p < 0 || a < 0 || sim.agents.activity[a] === Activity.Dead) return false;
  if (f.disponible !== false) {
    if (people?.inBreak(p) || ctx.injured(p) || ctx.resting(p) || ctx.hooks.drafted(a)) return false;
  }
  if (f.profundidad !== undefined && sim.map.zOf(sim.agents.pos[a]) < f.profundidad) return false;
  if (f.animo && !compare(people ? people.mood(p) : 0, f.animo.op, f.animo.v)) return false;
  if (f.oficio) {
    if (!people || people.skillLevel(p, skillIndex(f.oficio.id)) < f.oficio.min) return false;
  }
  if (f.rasgo) {
    const fi = FACET_INDEX.get(f.rasgo.id);
    if (!people || fi === undefined || p >= people.count) return false;
    const v = people.facet[p * NUM_FACETS + fi];
    if (f.rasgo.es === "alto" ? v < TRAIT_HIGH : v > TRAIT_LOW) return false;
  }
  if (f.miedo) {
    if (!people || p >= people.count || people.fear[p] !== FEAR_INDEX.get(f.miedo)) return false;
  }
  if (f.edad && (!people || p >= people.count || !compare(people.ageOf(p), f.edad.op, f.edad.v))) return false;
  // Oficio, obras y relatos son cosa de adultos (REV6-04): un niño no tiene arrebatos creadores ni discute un relato.
  if ((f.arrebato || f.oficio || f.sabeRelatos !== undefined) && (!people || p >= people.count || people.ageOf(p) < ADULT_AGE)) return false;
  if (f.arrebato && !arrebatoPosible(ctx, p)) return false;
  if (f.creyente !== undefined || f.sabeRelatos !== undefined || f.custodio) {
    const lore = ctx.lore;
    if (!lore) return false;
    if (f.creyente === true && !lore.believer(p)) return false;
    if (f.creyente === false && lore.devotion(p) >= 25) return false;
    if (f.sabeRelatos !== undefined && lore.storiesKnownBy(p) < f.sabeRelatos) return false;
    if (f.custodio && !lore.custodian(p)) return false;
  }
  if (f.relacion) {
    const other = chosen ? chosen[ROLE_INDEX[f.relacion.con]] : -1;
    if (!people || other < 0 || other === p) return false;
    const k1 = people.relationKind(p, other);
    const k2 = people.relationKind(other, p);
    if (f.relacion.tipo === "cualquiera") {
      if (k1 < 0 && k2 < 0) return false;
    } else {
      const want = REL_KIND[f.relacion.tipo];
      if (k1 !== want && k2 !== want) return false;
    }
  }
  return true;
}

/** Arrebatos perdidos como mucho por vida (REV3-01): después, esa persona ya no tiene arrebatos. */
export const ARREBATO_MAX_PERDIDAS = 2;
/** Días (2 años) sin otro arrebato después de perder una obra. */
export const ARREBATO_ENTRE_DIAS = 120;

/** ¿Puede tener un arrebato? No hizo su obra, perdió menos de ARREBATO_MAX_PERDIDAS y no hace poco. */
export function arrebatoPosible(ctx: EventsCtx, p: number): boolean {
  const st = ctx.st;
  for (const w of st.artifacts) if (w.p === p) return false;
  let lost = 0;
  let last = -1;
  for (const w of st.lostWorks)
    if (w.p === p) {
      lost++;
      last = Math.max(last, w.t);
    }
  if (lost >= ARREBATO_MAX_PERDIDAS) return false;
  return last < 0 || ctx.tick - last >= ARREBATO_ENTRE_DIAS * TICKS_PER_DAY;
}

/** Puntaje para las formas de elegir que no son al azar (mayor gana; empate: el primero en orden de agente). */
function score(ctx: EventsCtx, p: number, actor: Actor): number {
  const people = ctx.people;
  if (!people) return 0;
  switch (actor.elegir) {
    case "mas_habil":
      return people.skillLevel(p, skillIndex(actor.oficioClave ?? "mineria"));
    case "mas_triste":
      return -people.mood(p);
    case "mas_feliz":
      return people.mood(p);
    case "mas_viejo":
      return people.ageOf(p);
    case "mas_joven":
      return -people.ageOf(p);
    default:
      return 0;
  }
}

/** Candidatos a probar por rol antes de rendirse (acota la vuelta atrás con muchos colonos). */
const MAX_TRIES = 64;

/**
 * Elige los actores de un evento. Devuelve la persona de cada rol ([a, b, c], -1 si no se declara)
 * o null si algún rol no tiene candidato.
 *  - `rng` null: prueba sin azar (orden de agente para "azar"), para saber si se puede.
 *  - `inherited`: actores de la carta que encadenó este evento; si siguen vivos, se reusan.
 *  - `cooldownTicks`: excluye a quien protagonizó un evento hace menos de ese tiempo.
 * Si un rol depende de otro (filtro `relacion`), vuelve atrás y prueba otro candidato para el primero.
 */
export function elegirActores(
  ctx: EventsCtx,
  actores: readonly Actor[] | undefined,
  rng: Rng | null,
  inherited: readonly number[] | null,
  cooldownTicks: number,
  avoid: ReadonlySet<number> | null = null,
): number[] | null {
  const chosen = [-1, -1, -1];
  if (!actores) return chosen;
  return pickFrom(ctx, actores, 0, chosen, rng, inherited, cooldownTicks, avoid) ? chosen : null;
}

/**
 * ¿Hay actores para el evento? Da lo mismo que `elegirActores(ctx, actores, null, null, cooldownTicks) !== null`,
 * pero sin juntar ni ordenar la lista entera de candidatos: el último rol se conforma con el primero que pasa el
 * filtro y los anteriores prueban en orden de agente (los mismos MAX_TRIES que la versión completa). El director
 * lo pregunta por cada plantilla en cada pasada: con muchos colonos era lo más caro de su sorteo (AUD3 #5).
 */
export function hayActores(ctx: EventsCtx, actores: readonly Actor[] | undefined, cooldownTicks: number, avoid: ReadonlySet<number> | null = null): boolean {
  if (!actores) return true;
  const chosen = [-1, -1, -1];
  return existsFrom(ctx, actores, 0, chosen, cooldownTicks, avoid);
}

function existsFrom(ctx: EventsCtx, actores: readonly Actor[], k: number, chosen: number[], cooldownTicks: number, avoid: ReadonlySet<number> | null): boolean {
  if (k === actores.length) return true;
  const actor = actores[k];
  const last = k === actores.length - 1;
  // Un rol intermedio que elige por puntaje prueba primero a los mejores: ahí sí hace falta la lista ordenada.
  if (!last && actor.elegir && actor.elegir !== "azar") return pickFrom(ctx, actores, k, chosen, null, null, cooldownTicks, avoid);
  const ri = ROLE_INDEX[actor.rol];
  const m = ctx.metrics;
  let tries = 0;
  for (let j = 0; j < m.rosterN && tries < MAX_TRIES; j++) {
    const p = m.rosterPerson[j];
    if (chosen.includes(p) || avoid?.has(p)) continue;
    if (cooldownTicks > 0) {
      const lastT = ctx.st.lastActor.get(p);
      if (lastT !== undefined && ctx.tick - lastT < cooldownTicks) continue;
    }
    if (!matches(ctx, p, m.rosterAgent[j], actor.filtro, chosen)) continue;
    if (last) return true;
    tries++;
    chosen[ri] = p;
    if (existsFrom(ctx, actores, k + 1, chosen, cooldownTicks, avoid)) {
      chosen[ri] = -1;
      return true;
    }
  }
  chosen[ri] = -1;
  return false;
}

function pickFrom(
  ctx: EventsCtx,
  actores: readonly Actor[],
  k: number,
  chosen: number[],
  rng: Rng | null,
  inherited: readonly number[] | null,
  cooldownTicks: number,
  avoid: ReadonlySet<number> | null = null,
): boolean {
  if (k === actores.length) return true;
  const actor = actores[k];
  const ri = ROLE_INDEX[actor.rol];
  const inh = inherited ? inherited[ri] : -1;
  if (inh !== undefined && inh >= 0 && ctx.agentOf(inh) >= 0 && !chosen.includes(inh)) {
    chosen[ri] = inh;
    if (pickFrom(ctx, actores, k + 1, chosen, rng, inherited, cooldownTicks, avoid)) return true;
    chosen[ri] = -1;
    return false;
  }
  const m = ctx.metrics;
  const cand: number[] = [];
  for (let j = 0; j < m.rosterN; j++) {
    const p = m.rosterPerson[j];
    if (chosen.includes(p) || avoid?.has(p)) continue;
    if (cooldownTicks > 0) {
      const last = ctx.st.lastActor.get(p);
      if (last !== undefined && ctx.tick - last < cooldownTicks) continue;
    }
    if (matches(ctx, p, m.rosterAgent[j], actor.filtro, chosen)) cand.push(p);
  }
  if (cand.length === 0) return false;
  if (!actor.elegir || actor.elegir === "azar") {
    // Orden al azar (Fisher-Yates parcial: solo lo que se va a probar).
    if (rng)
      for (let i = 0; i < cand.length - 1 && i < MAX_TRIES; i++) {
        const j = i + rng.int(cand.length - i);
        const t = cand[i];
        cand[i] = cand[j];
        cand[j] = t;
      }
  } else {
    // Mejor puntaje primero; a igual puntaje, el orden de agente (orden estable).
    const sc = new Map(cand.map((p) => [p, score(ctx, p, actor)]));
    cand.sort((x, y) => sc.get(y)! - sc.get(x)!);
  }
  const tries = Math.min(cand.length, MAX_TRIES);
  for (let i = 0; i < tries; i++) {
    chosen[ri] = cand[i];
    if (pickFrom(ctx, actores, k + 1, chosen, rng, inherited, cooldownTicks, avoid)) return true;
  }
  chosen[ri] = -1;
  return false;
}
