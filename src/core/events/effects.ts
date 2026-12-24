/**
 * Aplicación de efectos (EXP-10). Los cambios de mapa están en mapfx.ts.
 *
 * Reglas propias del motor:
 *  - Pérdidas de recursos × multPerdidas de la dureza; las reservas nunca quedan negativas.
 *  - "animo": pensamiento con etiqueta propia (lo suma People.moodHook); el mismo texto se refresca.
 *  - "relacion": cambia la opinión de a sobre b por completo y la de b sobre a a la mitad.
 *  - "herida": leve = −4 de ánimo 2 días; grave = −10 de ánimo y sin trabajar 4 días. Dentro de la
 *    red de seguridad una herida grave se vuelve leve. Una grave puede complicarse y matar (heridas.ts).
 *  - "pausa": deja de tomar trabajos esos días (People.restHook); suelta el trabajo en curso.
 *  - "encadenar": la probabilidad se tira al programar; la cadena hereda los actores.
 */
import { HechoTipo } from "../cronica/api";
import { TICKS_PER_DAY } from "../calendar";
import type { Rng } from "../rng";
import type { Efecto, Objetivo } from "../../content/types";
import { DIRECTOR_PRESETS } from "../../content/director";
import type { EventsCtx } from "./ctx";
import { ROLE_INDEX, skillIndex } from "./conditions";
import { fillText } from "./text";
import { MAX_DYN_THOUGHTS, type Injury } from "./state";
import { woundInflicted, anotarHerida, enfermarDe } from "./heridas";
import type { ClaseHerida } from "../enfermeria/api";
import * as fx from "./mapfx";
import { arrivalOrigin } from "../world";
import { MIGRANTE_DE } from "../../content/mundo";

export interface EffectRun {
  actors: number[];
  vars: Record<string, string>;
  rng: Rng;
}

/** Personas a las que apunta un objetivo ("todos", "otros" o un rol). */
export function targets(ctx: EventsCtx, a: Objetivo, actors: readonly number[]): number[] {
  if (a === "todos" || a === "otros") {
    const m = ctx.metrics;
    const out: number[] = [];
    for (let k = 0; k < m.rosterN; k++) {
      const p = m.rosterPerson[k];
      if (p < 0 || (a === "otros" && actors.includes(p))) continue;
      out.push(p);
    }
    return out;
  }
  const p = actors[ROLE_INDEX[a]];
  return p !== undefined && p >= 0 && ctx.agentOf(p) >= 0 ? [p] : [];
}

export function addMoodThought(ctx: EventsCtx, p: number, label: string, value: number, ticks: number): void {
  const st = ctx.st;
  const now = ctx.tick;
  let list = st.thoughts.get(p);
  if (!list) st.thoughts.set(p, (list = []));
  for (let k = list.length - 1; k >= 0; k--) if (list[k].u <= now) list.splice(k, 1);
  const same = list.find((t) => t.l === label);
  if (same) {
    same.v = value;
    same.u = now + ticks;
    return;
  }
  if (list.length >= MAX_DYN_THOUGHTS) {
    let weak = 0;
    for (let k = 1; k < list.length; k++) if (Math.abs(list[k].v) < Math.abs(list[weak].v)) weak = k;
    if (Math.abs(list[weak].v) > Math.abs(value)) return;
    list.splice(weak, 1);
  }
  list.push({ l: label, v: value, u: now + ticks });
}

/**
 * Hiere a `p`. Una grave puede complicarse con fiebre y, sin cuidados, matar (heridas.ts, REV3-07); `origen` es la
 * frase con lo que la causó, para la carta. Una segunda herida grave antes de sanar la complica siempre.
 */
export function injure(ctx: EventsCtx, p: number, grave: boolean, origen = "", clase?: ClaseHerida): void {
  if (grave && ctx.safetyNet) grave = false;
  const days = grave ? 4 : 2;
  const until = ctx.tick + days * TICKS_PER_DAY;
  const cur = ctx.st.injuries.get(p);
  const active = !!cur && cur.u > ctx.tick;
  if (active && cur!.g === 1 && !grave) return; // una leve no tapa una grave
  const reopened = active && cur!.g === 1;
  const next: Injury = reopened ? cur! : { g: grave ? 1 : 0, u: 0 };
  next.u = Math.max(until, active ? cur!.u : 0);
  ctx.st.injuries.set(p, next);
  anotarHerida(ctx, p, next, grave, !reopened, clase, origen); // enfermería E2: la clase (sin ella, nada)
  if (grave) {
    ctx.st.dayLoss = true;
    ctx.st.adapt += Math.round(DIRECTOR_PRESETS.adaptacion.porHeridaGrave * 1000);
    woundInflicted(ctx, p, reopened, origen);
  }
}

function lossMult(ctx: EventsCtx, amount: number): number {
  return amount < 0 ? Math.round(amount * ctx.dureza.multPerdidas) : amount;
}

function addStock(ctx: EventsCtx, recurso: "comida" | "piedra" | "mineral", amount: number): void {
  const s = ctx.sim.stock;
  const key = recurso === "comida" ? "food" : recurso === "piedra" ? "stone" : "ore";
  s[key] = Math.max(0, s[key] + amount);
}

/** Aplica una lista de efectos en orden. */
export function applyEffects(ctx: EventsCtx, effects: readonly Efecto[] | undefined, run: EffectRun): void {
  if (!effects) return;
  for (const e of effects) applyEffect(ctx, e, run);
}

export function applyEffect(ctx: EventsCtx, e: Efecto, run: EffectRun): void {
  const sim = ctx.sim;
  const people = ctx.people;
  const st = ctx.st;
  const role = (r: string) => run.actors[ROLE_INDEX[r as "a"]] ?? -1;
  switch (e.tipo) {
    case "recurso":
      addStock(ctx, e.recurso, lossMult(ctx, e.cantidad));
      break;
    case "recursoAzar": {
      const n = lossMult(ctx, e.min + run.rng.int(e.max - e.min + 1));
      run.vars.cantidad = String(Math.abs(n));
      addStock(ctx, e.recurso, n);
      break;
    }
    case "animo": {
      const label = fillText(ctx, e.etiqueta, run.actors, run.vars);
      for (const p of targets(ctx, e.a, run.actors)) addMoodThought(ctx, p, label, e.valor, Math.round(e.dias * TICKS_PER_DAY));
      break;
    }
    case "pensamiento": {
      if (!people) break;
      const other = e.otro ? role(e.otro) : -1;
      for (const p of targets(ctx, e.a, run.actors)) people.addThought(p, e.id, other >= 0 ? other : undefined);
      break;
    }
    case "experiencia": {
      const p = role(e.a);
      if (people && p >= 0) people.addXp(p, skillIndex(e.oficio), e.xp);
      break;
    }
    case "herida": {
      const p = role(e.a);
      if (p >= 0) injure(ctx, p, e.gravedad === "grave");
      break;
    }
    case "relacion": {
      const a = role(e.a);
      const b = role(e.b);
      if (people && a >= 0 && b >= 0) {
        people.adjustOpinion(a, b, e.cambio);
        people.adjustOpinion(b, a, Math.trunc(e.cambio / 2));
      }
      break;
    }
    case "pausa": {
      const p = role(e.a);
      if (p >= 0) st.rests.set(p, { u: ctx.tick + Math.round(e.dias * TICKS_PER_DAY), m: e.motivo });
      break;
    }
    case "mal": {
      // Enfermería E4: el mal con su causa (sin la enfermería, solo lo que ya hacía la plantilla).
      const p = role(e.a);
      if (p >= 0) enfermarDe(ctx.sim, p, e.mal, fillText(ctx, e.causa, run.actors, run.vars));
      break;
    }
    case "crisis": {
      const p = role(e.a);
      if (people && p >= 0) people.forceBreak(p);
      break;
    }
    case "mapa": {
      const a = role("a");
      let r: fx.MapFxResult;
      if (e.cambio === "derrumbe") r = fx.derrumbe(ctx, a, e.radio, run.rng);
      else if (e.cambio === "inundacion") r = fx.inundacion(ctx, a, e.radio, run.rng);
      else if (e.cambio === "veta") r = fx.veta(ctx, a, e.radio, run.rng);
      else if (e.cambio === "hueco") r = fx.hueco(ctx, a, e.radio, run.rng);
      else r = fx.setas(ctx, e.radio, run.rng);
      for (const p of r.trapped) if (!run.actors.includes(p)) injure(ctx, p, false, "", e.cambio === "derrumbe" ? "hueso" : "golpe");
      run.vars.cantidad ??= String(r.tiles);
      break;
    }
    case "llegaColono":
    case "llegaMigrantes": {
      // Llegan por la ladera (borde norte). Con módulo de personas, cada uno equilibra el sexo y es adulto
      // joven (People.newcomer); sin él, un colono cualquiera.
      const m = ctx.metrics;
      const n =
        e.tipo === "llegaColono" ? e.cantidad : Math.max(1, Math.min(e.max, m.get("faltan_familias"), Math.max(1, m.get("lugar_libre"))));
      const spots = sim.freeSpotsNear(sim.map.w >> 1, 1, 0, n);
      // Fase 4: con mundo, vienen todos de un clan real (apellido y cultura); sin mundo, apellidos de siempre.
      const origin = spots.length && ctx.people ? arrivalOrigin(sim, spots.length) : null;
      for (const pos of spots) {
        if (ctx.people) ctx.people.newcomer(pos, origin ?? undefined);
        else sim.spawn(pos);
        const name = sim.names[sim.names.length - 1];
        sim.say(origin ? MIGRANTE_DE(name, origin.clan) : `${name} se une a la colonia.`);
        sim.cronica?.record({ t: sim.tick, k: HechoTipo.Llegada, i: 1, a: sim.names.length - 1, s: origin?.clan });
      }
      run.vars.cantidad = String(spots.length);
      run.vars.llegaron = spots.length === 1 ? "Llegó uno" : `Llegaron ${spots.length}`;
      if (origin) run.vars.clan = origin.clan;
      ctx.metrics.refresh(true);
      break;
    }
    case "bandera":
      if (e.valor) st.flags.set(e.nombre, e.dias !== undefined ? ctx.tick + Math.round(e.dias * TICKS_PER_DAY) : -1);
      else st.flags.delete(e.nombre);
      break;
    case "encadenar": {
      if (e.prob !== undefined && run.rng.int(1000) >= Math.round(e.prob * 1000)) break;
      const lo = Math.round(e.enDias[0] * TICKS_PER_DAY);
      const hi = Math.round(e.enDias[1] * TICKS_PER_DAY);
      st.chains.push({ e: e.evento, t: ctx.tick + lo + (hi > lo ? run.rng.int(hi - lo + 1) : 0), a: run.actors.slice() });
      break;
    }
    case "tension":
      st.tensionExtra = Math.max(0, st.tensionExtra + e.cambio * 100);
      break;
    case "artefacto": {
      const p = role(e.a);
      if (p >= 0) {
        // Fase 6: la obra recibe nombre en la lengua de la colonia ({obra} en los textos). Sin azar de la partida.
        const nm = ctx.sim.lengua?.fresh(0, "obra", (Math.imul(p + 1, 0x85ebca6b) ^ ctx.tick) >>> 0);
        st.artifacts.push(nm ? { p, t: ctx.tick, n: nm.word } : { p, t: ctx.tick });
        st.obraHook?.();
        run.vars.obra = nm ? `${nm.word}, «${nm.spanish ?? nm.gloss}»` : "su obra maestra";
      }
      break;
    }
    case "obraPerdida": {
      const p = role(e.a);
      if (p >= 0) st.lostWorks.push({ p, t: ctx.tick });
      break;
    }
    case "encargo":
      ctx.offerGoal(e.id);
      break;
    case "contarRelatos":
    case "fijarRelato":
    case "ofrenda":
    case "devocion":
    case "valorCultura":
    case "mito":
      ctx.lore?.apply(e, run);
      break;
  }
}
