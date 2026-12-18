/**
 * Encargos v1 (EXP-13) e hitos de la era, según docs/experiencia/jugabilidad.md §4.1–4.2.
 *
 *  - Hasta MAX_OFFERED encargos a la vista, sorteados entre los `disponible` con peso × modPeso
 *    (flujo de azar "encargos"). Siempre al menos uno de progreso o curiosidad si existe.
 *  - Un encargo cumplido no vuelve en la era, salvo los de necesidad. No se ofrece uno ya cumplido.
 *  - Vence en silencio al pasar `plazoDias`; el jugador descarta uno por día (orden "discard_goal").
 *    Lo vencido o descartado no vuelve a salir durante GOAL_COOLDOWN_DAYS.
 *  - Al cumplirse: recompensa, línea en la crónica y aviso; el hueco se llena en la misma pasada.
 *  - Hitos: siempre evaluados; al cumplirse quedan en la crónica con importancia 3 y muestran una carta.
 * Se revisa cada GOALS_PERIOD ticks (1 s real a 1×), así un encargo cumplido se ve enseguida.
 */
import { TICKS_PER_DAY } from "../calendar";
import type { Rng } from "../rng";
import type { MetaPlantilla } from "../../content/types";
import { METAS_ERA1 } from "../../content/goals";
import { METAS_ASENTAMIENTO } from "../../content/asentamiento";
import type { EventsCtx } from "./ctx";
import { compare, cumpleTodas, pesoCon, target } from "./conditions";
import { applyEffects } from "./effects";
import { baseVars, fillText } from "./text";
import { chronicle } from "./director";

export const MAX_OFFERED = 3;
export const GOALS_PERIOD = 10;
const GOAL_COOLDOWN_DAYS = 3;
/** Encargos e hitos de todas las eras; cada uno dice en cuáles (`eras`), y se comparan con ctx.eraNum (AUD5-07). */
const TODAS: readonly MetaPlantilla[] = [...METAS_ERA1, ...METAS_ASENTAMIENTO];
export const METAS: ReadonlyMap<string, MetaPlantilla> = new Map(TODAS.map((m) => [m.id, m]));
const URGENCY_ORDER = { necesidad: 0, progreso: 1, curiosidad: 2 } as const;
const NO_ACTORS = [-1, -1, -1];

/** Vista de un encargo o hito para la interfaz. */
export interface GoalView {
  id: string;
  clase: "encargo" | "hito";
  titulo: string;
  descripcion: string;
  categoria: string;
  urgencia: "necesidad" | "progreso" | "curiosidad";
  /** 0..100. */
  progreso: number;
  /** Pista ligada (id de src/content/hints.ts). */
  pista?: string;
  /** Días que faltan para que venza (encargos con plazo). */
  vence?: number;
  cumplido: boolean;
}

export class Goals {
  constructor(
    readonly ctx: EventsCtx,
    readonly rng: Rng,
  ) {
    ctx.offerGoal = (id) => this.offer(id);
  }

  /** Pasada: cumplidos, vencidos, hitos y relleno. */
  run(): void {
    const ctx = this.ctx;
    ctx.metrics.refresh();
    const st = ctx.st;
    const now = ctx.tick;
    const era = ctx.eraNum();
    for (let k = 0; k < st.offered.length; k++) {
      const o = st.offered[k];
      const g = METAS.get(o.id);
      // Un encargo de otra era (la colonia cambió de era o retrocedió) deja de estar a la vista, sin castigo.
      if (!g || !g.eras.includes(era)) {
        st.offered.splice(k--, 1);
        continue;
      }
      if (this.met(g, o)) {
        st.offered.splice(k--, 1);
        this.complete(g);
      } else if (g.plazoDias !== undefined && now - o.s >= g.plazoDias * TICKS_PER_DAY) {
        st.offered.splice(k--, 1);
        st.goalCool.set(g.id, now + GOAL_COOLDOWN_DAYS * TICKS_PER_DAY);
      }
    }
    for (const g of TODAS) {
      if (g.clase !== "hito" || !g.eras.includes(era) || st.done.includes(g.id)) continue;
      if (this.met(g, null)) this.complete(g);
    }
    this.fill();
  }

  /** ¿Se cumplió la meta? Lleva la cuenta de los "sostener". */
  private met(g: MetaPlantilla, o: { b: number; f: number } | null): boolean {
    const ctx = this.ctx;
    const meta = g.meta;
    if (meta.tipo === "alcanzar") {
      const base = meta.relativo && o ? o.b : 0;
      return compare(ctx.metrics.get(meta.m), meta.op, base + target(ctx, meta.v, meta.porColono));
    }
    const ok = cumpleTodas(meta.si, ctx);
    const st = ctx.st;
    let from = o ? o.f : (st.hitoFrom.get(g.id) ?? -1);
    if (!ok) from = -1;
    else if (from < 0) from = ctx.tick;
    if (o) o.f = from;
    else if (from < 0) st.hitoFrom.delete(g.id);
    else st.hitoFrom.set(g.id, from);
    return ok && ctx.tick - from >= meta.dias * TICKS_PER_DAY;
  }

  private complete(g: MetaPlantilla): void {
    const ctx = this.ctx;
    const st = ctx.st;
    if (!st.done.includes(g.id)) st.done.push(g.id);
    st.hitoFrom.delete(g.id);
    const vars = baseVars(ctx, NO_ACTORS);
    applyEffects(ctx, g.recompensa, { actors: NO_ACTORS.slice(), vars, rng: this.rng });
    const line = fillText(ctx, g.cronica, NO_ACTORS, vars);
    chronicle(ctx, line, g.clase === "hito" ? 3 : 2, g.id, []);
    if (g.clase === "hito") {
      ctx.sim.addCard({ title: `Hito: ${g.titulo}`, text: line, options: [], gravity: "buena", source: g.id });
      ctx.sim.say(`Hito cumplido: ${g.titulo}.`);
    } else ctx.sim.say(`Encargo cumplido: ${g.titulo}.`);
  }

  private available(g: MetaPlantilla): boolean {
    const st = this.ctx.st;
    if (g.clase !== "encargo" || !g.eras.includes(this.ctx.eraNum())) return false;
    if (st.offered.some((o) => o.id === g.id)) return false;
    if (st.done.includes(g.id) && g.urgencia !== "necesidad") return false;
    const cool = st.goalCool.get(g.id);
    if (cool !== undefined && cool > this.ctx.tick) return false;
    if (!cumpleTodas(g.disponible, this.ctx)) return false;
    return !this.met(g, { b: this.baseOf(g), f: -1 }) || g.meta.tipo === "sostener";
  }

  private baseOf(g: MetaPlantilla): number {
    return g.meta.tipo === "alcanzar" && g.meta.relativo ? this.ctx.metrics.get(g.meta.m) : 0;
  }

  /** Llena los huecos con un sorteo (determinista, flujo "encargos"). */
  fill(): void {
    const st = this.ctx.st;
    while (st.offered.length < MAX_OFFERED) {
      let cands = TODAS.filter((g) => this.available(g));
      if (cands.length === 0) return;
      // La última plaza: si todo es "necesidad", que haya algo de progreso o curiosidad.
      if (st.offered.length === MAX_OFFERED - 1 && st.offered.every((o) => METAS.get(o.id)?.urgencia === "necesidad")) {
        const calm = cands.filter((g) => g.urgencia !== "necesidad");
        if (calm.length > 0) cands = calm;
      }
      const w = cands.map((g) => pesoCon(g.peso, g.modPeso, this.ctx));
      const total = w.reduce((a, b) => a + b, 0);
      if (total <= 0) return;
      let x = this.rng.int(total);
      let k = 0;
      while ((x -= w[k]) >= 0) k++;
      this.add(cands[k]);
    }
  }

  private add(g: MetaPlantilla): void {
    const st = this.ctx.st;
    st.offered.push({ id: g.id, s: this.ctx.tick, b: this.baseOf(g), f: -1 });
    st.offered.sort((a, b) => URGENCY_ORDER[METAS.get(a.id)!.urgencia] - URGENCY_ORDER[METAS.get(b.id)!.urgencia]);
  }

  /** Efecto "encargo": lo ofrece si hay lugar (o si desplaza a uno menos urgente). */
  offer(id: string): void {
    const g = METAS.get(id);
    const ctx = this.ctx;
    ctx.metrics.refresh();
    if (!g || !this.available(g)) return;
    const st = ctx.st;
    if (st.offered.length >= MAX_OFFERED) {
      const last = st.offered[st.offered.length - 1];
      if (URGENCY_ORDER[METAS.get(last.id)!.urgencia] <= URGENCY_ORDER[g.urgencia]) return;
      st.offered.pop();
    }
    this.add(g);
  }

  /** Orden "discard_goal": uno por día. */
  discard(id: string): void {
    const ctx = this.ctx;
    const st = ctx.st;
    const k = st.offered.findIndex((o) => o.id === id);
    if (k < 0) return;
    if (st.lastDiscardDay === ctx.day) {
      ctx.sim.say("Solo se puede descartar un encargo por día.");
      return;
    }
    st.lastDiscardDay = ctx.day;
    st.offered.splice(k, 1);
    st.goalCool.set(id, ctx.tick + GOAL_COOLDOWN_DAYS * TICKS_PER_DAY);
    ctx.metrics.refresh();
    this.fill();
  }

  /** Progreso 0..100 de una meta. */
  private progress(g: MetaPlantilla, o: { b: number; f: number } | null): number {
    const ctx = this.ctx;
    const meta = g.meta;
    if (meta.tipo === "sostener") {
      const from = o ? o.f : (ctx.st.hitoFrom.get(g.id) ?? -1);
      return from < 0 ? 0 : Math.min(100, Math.floor(((ctx.tick - from) * 100) / (meta.dias * TICKS_PER_DAY)));
    }
    const cur = ctx.metrics.get(meta.m);
    const base = meta.relativo && o ? o.b : 0;
    const goal = base + target(ctx, meta.v, meta.porColono);
    if (meta.op === ">=" || meta.op === ">") {
      const span = goal - base;
      return span <= 0 ? 100 : Math.max(0, Math.min(100, Math.floor(((cur - base) * 100) / span)));
    }
    return compare(cur, meta.op, goal) ? 100 : 0;
  }

  private view(g: MetaPlantilla, o: { s: number; b: number; f: number } | null): GoalView {
    const ctx = this.ctx;
    const vars = baseVars(ctx, NO_ACTORS);
    const v: GoalView = {
      id: g.id,
      clase: g.clase,
      titulo: g.titulo,
      descripcion: fillText(ctx, g.descripcion, NO_ACTORS, vars),
      categoria: g.categoria,
      urgencia: g.urgencia,
      progreso: ctx.st.done.includes(g.id) && g.clase === "hito" ? 100 : this.progress(g, o),
      cumplido: g.clase === "hito" && ctx.st.done.includes(g.id),
    };
    if (g.pista) v.pista = g.pista;
    if (o && g.plazoDias !== undefined) v.vence = Math.max(0, Math.ceil((o.s + g.plazoDias * TICKS_PER_DAY - ctx.tick) / TICKS_PER_DAY));
    return v;
  }

  /** Encargos a la vista, en orden de urgencia. */
  offeredView(): GoalView[] {
    this.ctx.metrics.refresh();
    return this.ctx.st.offered.map((o) => this.view(METAS.get(o.id)!, o));
  }

  /** Hitos de la era (cumplidos, a la vista u ocultos hasta que tengan sentido). */
  hitosView(): GoalView[] {
    const ctx = this.ctx;
    ctx.metrics.refresh();
    const era = ctx.eraNum();
    return TODAS.filter((g) => g.clase === "hito" && g.eras.includes(era) && (ctx.st.done.includes(g.id) || cumpleTodas(g.disponible, ctx))).map((g) =>
      this.view(g, null),
    );
  }
}
