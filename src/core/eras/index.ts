/**
 * Eras (fase 5): los cinco medidores, la transición con sus tres crisis, el legado y el retroceso.
 * Decisión "Fase 5: eras, medidores, transición y retroceso" en docs/decisiones.md; datos en src/content/eras.ts;
 * contrato con el saber y la pantalla en src/core/saber/api.ts (ErasApi, EraView).
 *
 *   installEras(sim, opts)   lo llama registerSystems después del módulo de eventos (usa sus métricas, su director
 *                            para las cartas de crisis y su crónica). Restaura el bloque ERAS_BLOB si lo hay.
 *
 * Sistema "eras", una vez por día (tick % 1200 = 587):
 *  1. Mide los cinco medidores con las metas de la era (meters.ts).
 *  2. Estable: si todos pasan el umbral RITMO_ERAS.sostener días seguidos, empieza la transición. Si alguno está bajo
 *     el piso (solo desde la segunda era), avisa a los 3 días y a los 10 empieza la cuenta atrás del retroceso.
 *  3. Transición (30 días): en los días 2, 12 y 22 sale una crisis (carta del motor de eventos, la que más aprieta
 *     según el estado), respetando la pausa entre cartas del director; mientras una está por salir, el director no
 *     saca malas ni amenazas (BANDERA_CRISIS_CERCA). Si algún medidor queda bajo el umbral 6 días seguidos, fracasa:
 *     se olvida un saber de la era nueva, baja el ánimo y hay que esperar 30 días. Si llega al final, cambia la era con
 *     legado (dorada, normal u oscura) según el saber perdido, las muertes y la estabilidad media.
 *  4. Retroceso: cuenta atrás visible de 30 días (±legado). Se cancela con 5 días seguidos sobre el piso; si no, la
 *     colonia vuelve a la era anterior y olvida la mitad de los saberes clave de la que pierde.
 *
 * Determinismo: azar solo de sim.stream(ERAS_STREAM); enteros; todo el estado está en ErasState (bloque ERAS_BLOB,
 * dentro de stateHash por saveHooks). La caché de medidores es solo para la vista y no cambia la partida.
 */
import type { Sim } from "../sim";
import type { Rng } from "../rng";
import { TICKS_PER_DAY, dateOf } from "../calendar";
import { eventsOf } from "../events";
import type { EventsCtx } from "../events/ctx";
import { chronicle, TEMPLATES } from "../events/director";
import { cumpleTodas } from "../events/conditions";
import { addMoodThought } from "../events/effects";
import { DIRECTOR_PRESETS } from "../../content/director";
import {
  BANDERA_CRISIS_CERCA,
  BANDERA_TRANSICION,
  CRISIS_ETAPA,
  ERAS_DEF,
  EVENTOS_ERAS,
  MEDIDOR_LABEL,
  RITMO_ERAS as R,
  type EraDef,
} from "../../content/eras";
import { ERAS, ERAS_BLOB, ERAS_STREAM, EraFase, type EraId, type EraView, type ErasApi, type MedidorView, type SaberApi } from "../saber/api";
import { ErasState, NEVER } from "./state";
import { measureMeters, measureRaw, type RawState } from "./meters";
import type { CardGravity } from "../people/api";
import { DEATH_CAUSES } from "../people/people";
import { DESCUBRIMIENTOS } from "../../content/saber";

export { ErasState, ERAS_FORMAT } from "./state";
export { measureMeters, measureRaw, type RawState } from "./meters";

const DAY = TICKS_PER_DAY;
/** El sistema corre a mitad del día (tick % 1200 = 587), lejos de los cambios de día de otros sistemas. */
const ERAS_OFFSET = DAY - 587;
const LEGACY_DAYS = 20;
/** Margen sobre el umbral que pide una Edad Dorada en cada medidor al terminar el cambio. */
const DORADA_MARGEN = 10;

export interface ErasOptions {
  /**
   * Saber de la colonia. Por defecto, `sim.saber` (src/core/saber, lo instala registerSystems). Sin él, el
   * conocimiento se mide por maestros de oficio y nada se olvida. Las pruebas pasan un doble.
   */
  saber?: () => SaberApi | null | undefined;
  /** Solo pruebas: retoca los medidores medidos antes de decidir (forzar umbrales, pisos o caídas). */
  adjust?: (meters: MedidorView[], sim: Sim) => void;
}

/** Lee y valida un bloque guardado sin instalar nada (lanza Error si está dañado). */
export function parseErasBlob(buf: ArrayBuffer): ErasState {
  return ErasState.deserialize(buf);
}

const modules = new WeakMap<Sim, ErasModule>();

/** Módulo de eras de una simulación (undefined si no se instaló). */
export function erasOf(sim: Sim): ErasModule | undefined {
  return modules.get(sim);
}

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
const listEs = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}`);

export class ErasModule implements ErasApi {
  private readonly rng: Rng;
  /** Medidores de la última medición (solo para la vista; se rehace al cargar). */
  private cache: { tick: number; era: number; meters: MedidorView[] } | null = null;
  /** Sube cada vez que cambia lo que muestra la vista (pasada diaria, transición forzada). No se guarda (AUD5-01). */
  version = 0;

  constructor(
    readonly sim: Sim,
    readonly ctx: EventsCtx,
    readonly st: ErasState,
    private readonly saberFn: () => SaberApi | null | undefined,
    private readonly adjust?: (meters: MedidorView[], sim: Sim) => void,
  ) {
    this.rng = sim.stream(ERAS_STREAM);
  }

  get saber(): SaberApi | null {
    return this.saberFn() ?? null;
  }

  get def(): EraDef {
    return ERAS_DEF[this.st.era];
  }

  current(): EraId {
    return ERAS[this.st.era];
  }

  /** Medidores ahora (solo lectura). */
  meters(): MedidorView[] {
    return measureMeters(this.sim, this.ctx, this.saber, this.def, measureRaw(this.sim, this.ctx, this.saber));
  }

  view(): EraView {
    const st = this.st;
    if (!this.cache || this.cache.era !== st.era) this.cache = { tick: this.sim.tick, era: st.era, meters: this.meters() };
    const v: EraView = {
      era: this.current(),
      eraName: this.def.name,
      phase: st.phase as EraFase,
      meters: this.cache.meters,
      history: st.history.slice(-12).map((h) => ({ tick: h.t, text: h.x })),
    };
    const now = this.sim.tick;
    if (st.phase === EraFase.Transicion) {
      v.progressDays = Math.min(R.transicionDias, Math.floor((now - st.trStart) / DAY));
      v.totalDays = R.transicionDias;
      v.stage = st.trStage;
      v.stageText = this.stageText();
      // REV5-07: si algo está bajo el umbral, cuántos días quedan para recuperarlo (fracasa a los R.flaquea seguidos).
      const under = v.meters.filter((m) => m.value < m.threshold).map((m) => m.id);
      if (under.length > 0) {
        v.under = under;
        v.weakDaysLeft = Math.max(1, R.flaquea - st.trWeak);
      }
    } else if (st.phase === EraFase.Retroceso) {
      const total = R.retroceso + st.grace;
      v.progressDays = Math.min(total, Math.floor((now - st.retroStart) / DAY));
      v.totalDays = total;
      v.stageText = `Faltan ${total - v.progressDays} días para volver a la ${ERAS_DEF[st.era - 1].name}.`;
    }
    if (st.legacy > 0) v.legacy = { kind: st.legacy === 1 ? "dorada" : st.legacy === 3 ? "oscura" : "normal", text: st.legacyText };
    return v;
  }

  private stageText(): string {
    const st = this.st;
    if (st.trStage === 0) return "El orden viejo resiste: se avecinan crisis.";
    const id = st.trUsed[st.trStage - 1];
    const t = id ? TEMPLATES.get(id) : undefined;
    const n = ["Primera", "Segunda", "Tercera"][st.trStage - 1];
    return t ? `${n} crisis: ${t.titulo.toLowerCase()}` : `${n} crisis: se avecina`;
  }

  /**
   * Pruebas y depuración (como Director.trigger): empieza la transición ya, con los medidores de hoy, aunque no
   * pasen el umbral. Devuelve false si la era no tiene salida o ya hay una transición o un retroceso.
   */
  forceTransition(): boolean {
    const st = this.st;
    if (st.phase !== EraFase.Estable || !this.def.salida || st.era + 1 >= ERAS_DEF.length) return false;
    this.ctx.metrics.refresh();
    this.version++;
    this.startTransition(this.meters());
    return true;
  }

  // ------------------------------------------------------------------ paso diario

  run(): void {
    const sim = this.sim;
    if (sim.agents.alive === 0) return;
    const st = this.st;
    const day = Math.floor(sim.tick / DAY) + 1;
    if (day <= st.lastDay) return;
    st.lastDay = day;
    this.version++;
    this.ctx.metrics.refresh();
    const raw = measureRaw(sim, this.ctx, this.saber);
    const meters = measureMeters(sim, this.ctx, this.saber, this.def, raw);
    this.adjust?.(meters, sim);
    this.cache = { tick: sim.tick, era: st.era, meters };
    if (st.phase === EraFase.Transicion) this.stepTransition(meters, raw);
    else if (st.phase === EraFase.Retroceso) this.stepRetreat(meters);
    else this.stepStable(meters);
    // El cambio de era deja la caché con las metas viejas: la vista la rehace.
    if (this.cache && this.cache.era !== st.era) this.cache = null;
  }

  private stepStable(meters: MedidorView[]): void {
    const st = this.st;
    const now = this.sim.tick;
    if (st.era > 0) {
      const under = meters.filter((m) => m.value < m.floor);
      if (under.length > 0) {
        st.below++;
        if (st.below >= R.avisoBajoPiso && !st.belowWarned) {
          st.belowWarned = 1;
          const names = listEs(under.map((m) => m.label.toLowerCase()));
          this.card("mala", "La colonia se afloja", `${cap(names)} ${plural(under.length, "está", "están")} bajo el piso de la era. Si sigue así ${R.bajoPiso - st.below} días más, empieza la cuenta atrás para volver a la ${ERAS_DEF[st.era - 1].name}.`, "era_aviso_piso");
        }
        if (st.below >= R.bajoPiso) return this.startRetreat(under);
      } else {
        st.below = 0;
        st.belowWarned = 0;
      }
    }
    if (!this.def.salida || st.era + 1 >= ERAS_DEF.length || now < st.coolUntil) {
      st.sustain = 0;
      return;
    }
    if (meters.every((m) => m.value >= m.threshold)) {
      st.sustain++;
      if (st.sustain === 1 && now - st.umbralCardAt >= 10 * DAY) {
        st.umbralCardAt = now;
        this.card("buena", "Los cinco medidores, en alto", `La colonia está lista para cambiar. Si se sostiene así ${R.sostener} días, empieza el paso a la ${ERAS_DEF[st.era + 1].name}.`, "era_umbral");
      }
      if (st.sustain >= R.sostener) this.startTransition(meters);
    } else st.sustain = 0;
  }

  // ------------------------------------------------------------------ transición

  private startTransition(meters: MedidorView[]): void {
    const st = this.st;
    const now = this.sim.tick;
    st.phase = EraFase.Transicion;
    st.trStart = now;
    st.trStage = 0;
    st.trFired = 0;
    st.trUsed = [];
    st.trWeak = 0;
    st.trWarned = 0;
    st.trStabSum = 0;
    st.trDays = 0;
    st.trLost0 = this.saber?.counts().lost ?? 0;
    st.trKnow0 = meters.find((m) => m.id === "conocimiento")!.value;
    st.sustain = 0;
    this.ctx.st.flags.set(BANDERA_TRANSICION, -1);
    const next = ERAS_DEF[st.era + 1].name;
    this.card(
      "neutra",
      "Empieza un cambio de era",
      `La colonia empieza el paso a la ${next}. Durará ${R.transicionDias} días y traerá tres crisis. Si algún medidor cae bajo el umbral ${R.flaquea} días seguidos, el cambio fracasa.`,
      "era_transicion_inicio",
    );
    this.note(`Empezó el paso a la ${next}.`, 3, "era_transicion_inicio");
  }

  private stepTransition(meters: MedidorView[], raw: RawState): void {
    const st = this.st;
    const now = this.sim.tick;
    const d = Math.floor((now - st.trStart) / DAY);
    st.trDays++;
    st.trStabSum += meters.find((m) => m.id === "estabilidad")!.value;
    let stage = 0;
    for (const e of R.etapas) if (d >= e) stage++;
    if (stage > st.trStage) {
      st.trStage = stage;
      // El director no saca malas ni amenazas mientras la crisis espera su turno (y un día después).
      this.ctx.st.flags.set(BANDERA_CRISIS_CERCA, now + 2 * DAY);
    }
    const bit = st.trStage > 0 ? 1 << (st.trStage - 1) : 0;
    if (bit && !(st.trFired & bit)) {
      const spaced = now - this.ctx.st.lastPause >= Math.round(DIRECTOR_PRESETS.minEntreCartasConPausa * DAY);
      const late = d >= R.etapas[st.trStage - 1] + 4;
      if (spaced || late) {
        this.fireCrisis(raw);
        st.trFired |= bit;
      } else this.ctx.st.flags.set(BANDERA_CRISIS_CERCA, now + 2 * DAY); // sigue esperando su turno
    }
    // ¿Flaquea? Algún medidor bajo el umbral: aviso el primer día, fracaso a los R.flaquea días seguidos.
    const under = meters.filter((m) => m.value < m.threshold);
    if (under.length > 0) {
      st.trWeak++;
      if (!st.trWarned && now - st.weakCardAt >= 3 * DAY) {
        st.trWarned = 1;
        st.weakCardAt = now;
        const names = listEs(under.map((m) => m.label.toLowerCase()));
        this.card("mala", "El cambio flaquea", `${cap(names)} ${plural(under.length, "cayó", "cayeron")} bajo el umbral. Si no se recupera en ${R.flaquea - st.trWeak} ${plural(R.flaquea - st.trWeak, "día", "días")}, el paso de era fracasa.`, "era_flaquea");
      }
      if (st.trWeak >= R.flaquea) return this.failTransition(under);
    } else {
      st.trWeak = 0;
      st.trWarned = 0;
    }
    if (d >= R.transicionDias && st.trFired === (1 << R.etapas.length) - 1) this.completeTransition(meters);
  }

  /**
   * Dispara la crisis de la etapa (AUD5-08). La elige sobre todo el estado: se sortea con peso = gravedad (0..60,
   * crisisSeverity) + CRISIS_ETAPA_BONO si encaja con la etapa. Una crisis sin gravedad (hambre con las vasijas
   * llenas) no sale mientras haya otra con gravedad; la que más aprieta sale casi siempre, pero no siempre, y la
   * historia del cambio de era varía entre semillas y entre estrategias. Una que no puede salir (sus condiciones o
   * sus actores) deja su lugar a otra del sorteo.
   */
  private fireCrisis(raw: RawState): void {
    const st = this.st;
    const director = eventsOf(this.sim)?.director;
    if (!director) return;
    const cands: { id: string; w: number }[] = [];
    for (const t of EVENTOS_ERAS) {
      if (st.trUsed.includes(t.id)) continue;
      const sev = crisisSeverity(t.id, raw, this.def);
      cands.push({ id: t.id, w: sev > 0 ? sev + (CRISIS_ETAPA[t.id] === st.trStage ? CRISIS_ETAPA_BONO : 0) : 0 });
    }
    // Si nada aprieta, todas valen lo mismo, con el bono de la etapa.
    if (cands.every((c) => c.w === 0)) for (const c of cands) c.w = 1 + (CRISIS_ETAPA[c.id] === st.trStage ? CRISIS_ETAPA_BONO : 0);
    this.ctx.metrics.refresh(true);
    while (cands.length > 0) {
      let total = 0;
      for (const c of cands) total += c.w;
      let k = 0;
      if (total > 0) {
        let x = this.rng.int(total);
        while ((x -= cands[k].w) >= 0) k++;
      }
      const c = cands.splice(k, 1)[0];
      const t = TEMPLATES.get(c.id);
      if (!t || !cumpleTodas(t.condiciones, this.ctx)) continue;
      if (director.fire(t, null, true)) {
        st.trUsed.push(c.id);
        this.ctx.st.flags.delete(BANDERA_CRISIS_CERCA);
        return;
      }
    }
  }

  private failTransition(under: MedidorView[]): void {
    const st = this.st;
    const now = this.sim.tick;
    st.phase = EraFase.Estable;
    st.coolUntil = now + R.enfriamiento * DAY;
    st.sustain = 0;
    this.ctx.st.flags.delete(BANDERA_TRANSICION);
    this.ctx.st.flags.delete(BANDERA_CRISIS_CERCA);
    // Lo nuevo que no prendió se pierde primero: un saber de la era a la que se quería pasar (o, si no hay, de esta).
    let lost = this.forgetNames(ERAS[st.era + 1], 1);
    if (lost.length === 0) lost = this.forgetNames(this.current(), 1);
    this.moodAll("El cambio de era fracasó", -8, 10);
    const names = listEs(under.map((m) => m.label.toLowerCase()));
    // REV5-10 y REV5-12: lo olvidado va en esta carta (el saber no saca otra) y dice qué pasó de verdad.
    const lostText = lost.length ? ` Con el cambio fallido, el clan dejó de practicar ${listEs(lost.map((x) => x.toLowerCase()))} y se olvidó: vuelve como idea, a mitad de esfuerzo.` : "";
    this.card("mala", "El cambio de era fracasó", `${cap(names)} no se ${plural(under.length, "sostuvo", "sostuvieron")}. La colonia sigue en la ${this.def.name}.${lostText} Podrá intentarlo de nuevo en ${R.enfriamiento} días.`, "era_fracaso");
    this.note(`Fracasó el paso a la ${ERAS_DEF[st.era + 1].name}: ${names} no se ${plural(under.length, "sostuvo", "sostuvieron")}.`, 3, "era_fracaso");
  }

  private completeTransition(meters: MedidorView[]): void {
    const st = this.st;
    const now = this.sim.tick;
    const saber = this.saber;
    const lost = saber ? Math.max(0, saber.counts().lost - st.trLost0) : 0;
    const knowDrop = st.trKnow0 - meters.find((m) => m.id === "conocimiento")!.value;
    const deaths = this.deathsSince(st.trStart);
    const avg = st.trDays > 0 ? Math.floor(st.trStabSum / st.trDays) : 0;
    let kind: 1 | 2 | 3 = 2;
    if (lost >= 2 || deaths >= 3 || avg < 65) kind = 3;
    // Dorada: sin pérdidas y con margen, todos los medidores DORADA_MARGEN sobre el umbral al terminar.
    else if (lost === 0 && deaths === 0 && knowDrop <= 0 && avg >= 75 && meters.every((m) => m.value >= m.threshold + DORADA_MARGEN)) kind = 1;
    const from = this.def.name;
    st.era++;
    st.phase = EraFase.Estable;
    st.sustain = 0;
    st.below = 0;
    st.belowWarned = 0;
    st.legacy = kind;
    st.grace = kind === 1 ? R.graciaDorada : kind === 3 ? R.graciaOscura : 0;
    const flags = this.ctx.st.flags;
    flags.delete(BANDERA_TRANSICION);
    flags.delete(BANDERA_CRISIS_CERCA);
    const name = this.def.name;
    const why: string[] = [];
    if (kind === 1) {
      st.legacyText = "Edad Dorada: el saber se conservó, nadie murió y todo se sostuvo con holgura.";
      flags.set("era_legado_dorado", now + LEGACY_DAYS * DAY);
      this.moodAll("Vivió una Edad Dorada", 6, LEGACY_DAYS);
    } else if (kind === 3) {
      if (lost > 0) why.push(`se ${plural(lost, "perdió un saber", `perdieron ${lost} saberes`)}`);
      if (deaths > 0) why.push(`${plural(deaths, "murió uno", `murieron ${deaths}`)}`);
      if (avg < 65) why.push("hubo poca calma");
      st.legacyText = `Edad Oscura: ${listEs(why)}.`;
      flags.set("era_legado_oscuro", now + LEGACY_DAYS * DAY);
      this.moodAll("Arrastra las heridas del cambio", -6, LEGACY_DAYS);
    } else st.legacyText = "Un cambio con costos, pero sin heridas hondas.";
    const title = kind === 1 ? "Una Edad Dorada" : kind === 3 ? "Una Edad Oscura" : "Una era nueva";
    this.card(kind === 3 ? "mala" : "buena", title, `Termina la ${from}. La colonia entra en la ${name}. ${st.legacyText} Ahora sostenerla cuesta más: las metas de cada medidor suben.`, "era_cambio");
    this.note(`La colonia entró en la ${name} (${kind === 1 ? "Edad Dorada" : kind === 3 ? "Edad Oscura" : "sin legado especial"}).`, 3, "era_cambio");
  }

  // ------------------------------------------------------------------ retroceso

  private startRetreat(under: MedidorView[]): void {
    const st = this.st;
    st.phase = EraFase.Retroceso;
    st.retroStart = this.sim.tick;
    st.retroOk = 0;
    st.retroHalf = 0;
    const total = R.retroceso + st.grace;
    const names = listEs(under.map((m) => m.label.toLowerCase()));
    this.card(
      "amenaza",
      "Cuenta atrás: la era se pierde",
      `${cap(names)} lleva${under.length > 1 ? "n" : ""} ${R.bajoPiso} días bajo el piso. En ${total} días la colonia volverá a la ${ERAS_DEF[st.era - 1].name} y olvidará saberes, salvo que todo pase el piso ${R.recupera} días seguidos.`,
      "era_retroceso_inicio",
    );
    this.note(`La ${this.def.name} empezó a perderse: ${names} bajo el piso.`, 2, "era_retroceso_inicio");
  }

  private stepRetreat(meters: MedidorView[]): void {
    const st = this.st;
    const total = R.retroceso + st.grace;
    const d = Math.floor((this.sim.tick - st.retroStart) / DAY);
    if (meters.every((m) => m.value >= m.floor)) {
      st.retroOk++;
      if (st.retroOk >= R.recupera) {
        st.phase = EraFase.Estable;
        st.below = 0;
        st.belowWarned = 0;
        this.card("buena", "La era se sostuvo", `Los medidores volvieron sobre el piso. La colonia sigue en la ${this.def.name}.`, "era_retroceso_evitado");
        this.note(`La colonia se recuperó y siguió en la ${this.def.name}.`, 2, "era_retroceso_evitado");
        return;
      }
    } else st.retroOk = 0;
    if (!st.retroHalf && d * 2 >= total) {
      st.retroHalf = 1;
      const under = meters.filter((m) => m.value < m.floor).map((m) => m.label.toLowerCase());
      this.card("mala", "La cuenta atrás sigue", `Faltan ${total - d} días para volver a la ${ERAS_DEF[st.era - 1].name}.${under.length ? ` Bajo el piso: ${listEs(under)}.` : ""}`, "era_retroceso_mitad");
    }
    if (d >= total) this.descend();
  }

  private descend(): void {
    const st = this.st;
    const from = this.current();
    const fromName = this.def.name;
    const kc = this.saber?.keyCount(from);
    const n = Math.max(1, Math.ceil((kc?.known ?? 0) / 2));
    const lost = this.forgetNames(from, n);
    st.era--;
    st.phase = EraFase.Estable;
    st.below = 0;
    st.belowWarned = 0;
    st.sustain = 0;
    st.grace = 0;
    st.legacy = 0;
    st.legacyText = "";
    st.coolUntil = this.sim.tick + 2 * R.enfriamiento * DAY;
    this.moodAll(`Se perdió la ${fromName}`, -10, 15);
    const lostText = lost.length ? ` Con la caída, el clan dejó de practicar ${listEs(lost.map((x) => x.toLowerCase()))} y se olvidó: vuelve${lost.length > 1 ? "n" : ""} como idea${lost.length > 1 ? "s" : ""}, a mitad de esfuerzo.` : "";
    this.card("amenaza", "La colonia retrocede", `Se perdió la ${fromName}: la colonia vuelve a la ${this.def.name}.${lostText} Se puede volver a subir.`, "era_retroceso");
    this.note(`La colonia perdió la ${fromName} y volvió a la ${this.def.name}.${lostText}`, 3, "era_retroceso");
  }

  // ------------------------------------------------------------------ ayudas

  /** Muertes que no son de vejez desde `since`. */
  private deathsSince(since: number): number {
    const people = this.sim.people as { deathCause?: Uint8Array | Int32Array; count?: number } | null;
    let n = 0;
    this.ctx.st.deaths.forEach((t, p) => {
      if (t < since) return;
      if (people?.deathCause && p < (people.count ?? 0) && people.deathCause[p] === OLD_AGE_CAUSE) return;
      n++;
    });
    return n;
  }

  private forgetNames(era: EraId, n: number): string[] {
    const saber = this.saber;
    if (!saber || n <= 0) return [];
    const ids = saber.forget(era, n);
    return ids.map((id) => SABER_NAME.get(id) ?? id);
  }

  private moodAll(label: string, value: number, days: number): void {
    const m = this.ctx.metrics;
    for (let k = 0; k < m.rosterN; k++) {
      const p = m.rosterPerson[k];
      if (p >= 0) addMoodThought(this.ctx, p, label, value, days * DAY);
    }
  }

  /** Carta informativa del módulo (las que pausan ocupan el turno de pausa del director). */
  private card(gravity: CardGravity, title: string, text: string, source: string): void {
    const sim = this.sim;
    sim.addCard({ title, text, options: [], gravity, source, cause: causeOf(source) });
    if (gravity === "mala" || gravity === "amenaza") {
      this.ctx.st.lastPause = sim.tick;
      this.ctx.st.lastBad = sim.tick;
    }
    sim.say(title + ".");
  }

  /** Crónica e historial de la era. */
  private note(text: string, imp: 1 | 2 | 3, id: string): void {
    const d = dateOf(this.sim.tick);
    this.st.history.push({ t: this.sim.tick, x: `Año ${d.year}: ${text}` });
    if (this.st.history.length > 40) this.st.history.splice(0, this.st.history.length - 40);
    chronicle(this.ctx, text, imp, id, []);
  }
}

const OLD_AGE_CAUSE = (DEATH_CAUSES as readonly string[]).indexOf("vejez");
/** Peso extra de la crisis que encaja con la etapa (antes +40, que pesaba más que el estado; AUD5-08). */
const CRISIS_ETAPA_BONO = 10;
const SABER_NAME = new Map(DESCUBRIMIENTOS.map((d) => [d.id, d.name]));
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function causeOf(source: string): string {
  switch (source) {
    case "era_umbral":
    case "era_transicion_inicio":
      return "Los cinco medidores de la colonia pasaron el umbral de su era.";
    case "era_flaquea":
    case "era_fracaso":
      return "Durante el cambio de era, todos los medidores deben seguir sobre el umbral.";
    case "era_cambio":
      return "La colonia sostuvo sus medidores durante todo el cambio de era.";
    case "era_retroceso_evitado":
      return `Todos los medidores pasaron ${R.recupera} días seguidos sobre el piso de la era.`;
    default:
      return "Algún medidor de la colonia lleva días bajo el piso de su era.";
  }
}

/** Cuánto aprieta cada crisis según el estado (0..60). */
export function crisisSeverity(id: string, raw: RawState, def: EraDef): number {
  const g = def.metas;
  const pop = Math.max(1, raw.pop);
  const lim = (v: number) => Math.max(0, Math.min(60, Math.floor(v)));
  switch (id) {
    case "era_crisis_hambre": {
      const days = raw.food / pop;
      return lim(((g.diasComida - days) * 40) / g.diasComida + (raw.specialists * 20) / Math.max(1, raw.adults));
    }
    case "era_crisis_fuego": {
      const need = Math.max(1, Math.ceil(raw.pop / g.enanosPorHoguera));
      return lim((raw.lit < need ? 35 : 0) + 25 - (raw.fuel * 25) / (pop * g.combustiblePorEnano));
    }
    case "era_crisis_propiedad":
      return raw.farms >= 4 ? lim(20 + raw.farms * 2) : 5;
    case "era_crisis_densidad":
      return lim((raw.free < 3 ? 30 + (3 - raw.free) * 8 : 0) + (raw.pop >= 15 ? 10 : 0));
    // Sin mayores no hay quien defienda lo de siempre, y sin saberes frágiles no hay saber en pocas manos: apenas
    // aprietan (AUD5-08; antes valían 15 y 10 siempre y salían sin causa).
    case "era_crisis_viejos":
      return raw.elders > 0 ? lim(Math.min(45, raw.elders * 15) + Math.min(15, raw.stories)) : lim(Math.min(6, raw.stories));
    case "era_crisis_saber":
      return raw.fragile > 0 ? lim(15 + raw.fragile * 15) : 3;
    default:
      return 0;
  }
}

/**
 * Instala las eras (después de installEvents: necesita sus métricas, su director y su crónica). Sin módulo de
 * eventos no se instala y devuelve undefined.
 */
export function installEras(sim: Sim, opts: ErasOptions = {}, restored?: ErasState): ErasModule | undefined {
  const ev = eventsOf(sim);
  if (!ev) return undefined;
  let st = restored;
  const blob = sim.restoreBlobs?.[ERAS_BLOB];
  if (!st && blob) st = ErasState.deserialize(blob);
  if (blob) delete sim.restoreBlobs![ERAS_BLOB];
  const mod = new ErasModule(sim, ev.ctx, st ?? new ErasState(), opts.saber ?? (() => sim.saber), opts.adjust);
  modules.set(sim, mod);
  ev.ctx.eraNum = () => mod.st.era + 1; // el director, los encargos y los hitos saben en qué era están (AUD5-07)
  sim.addSystem({ name: "eras", period: DAY, offset: ERAS_OFFSET, run: () => mod.run() });
  sim.saveHooks.set(ERAS_BLOB, () => mod.st.serialize());
  return mod;
}

export { NEVER, MEDIDOR_LABEL };
