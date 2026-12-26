/**
 * Eras (fase 5): los cinco medidores, la transición con sus tres crisis, el legado y el retroceso.
 * Decisión "Fase 5: eras, medidores, transición y retroceso" en docs/decisiones.md; datos en src/content/eras.ts;
 * contrato con el saber y la pantalla en src/core/saber/api.ts (ErasApi, EraView).
 *
 *   installEras(sim, opts)   lo llama registerSystems después del módulo de eventos (usa sus métricas, su director
 *                            para las cartas de crisis y su crónica). Restaura el bloque ERAS_BLOB si lo hay.
 *
 * Sistema "eras", una vez por día (tick % 1200 = 587). Desde el 24 de diciembre de 2026, el paso de era con sentido
 * (decisión "Propuesta: el paso de era con sentido", alternativa A; `PasoDeEra` de src/core/edades/api.ts):
 *  1. Mide los cinco medidores con las metas de la era (meters.ts): ya no son la puerta, son la SALUD de la era.
 *  2. Estable: mide las PRUEBAS de la era siguiente (hechos que quedan una vez cumplidos). Con todas cumplidas y cada
 *     medidor sobre el piso de la era nueva, alguien con nombre (la Voz, el consejo o el mayor) trae la carta de la
 *     pregunta con las FORMAS de la era y "Todavía no" (la que se elige sola). "Todavía no" tiene precio (PRECIO_NO):
 *     cada año un joven se va con un clan que se asentó y los clanes vecinos se arman más; la Voz vuelve a preguntar.
 *     Si algún medidor está bajo el piso (solo desde la segunda era), avisa a los 3 días y a los 10 empieza la cuenta
 *     atrás del retroceso.
 *  3. Transición (30 días, solo si se eligió una forma): en los días 2, 12 y 22 sale una crisis de las que pone la
 *     forma (la que más aprieta según el estado), respetando la pausa entre cartas del director; mientras una está por
 *     salir, el director no saca malas ni amenazas (BANDERA_CRISIS_CERCA). El día 16, lo que la forma rompe (CAOS_TX):
 *     en calmo con aviso 5 días antes; en clásico y caótico sin aviso, con la carta después y su causa. Si algún medidor
 *     queda bajo el piso de la era nueva 6 días seguidos, fracasa: se olvida un saber de la era nueva, baja el ánimo y
 *     hay que esperar 30 días. Si llega al final, cambia la era con su forma y legado (dorada, normal u oscura) según
 *     el saber perdido, las muertes y la estabilidad media; la carta dice lo que abre y quién nos mira ahora.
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
import { SKILLS } from "../people/api";
import { NUM_SKILLS } from "../systems/worktypes";
import { HechoTipo } from "../cronica/api";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { CAOS_PASO, CAOS_QUIEN, CRISIS_GRAVEDAD, CAOS_TX, FORMA_POR_DEFECTO, PASO_PARTE_PCT, PASO_TX, PRECIO_NO, RACIONES_EXCEDENTE as RACIONES, TODAVIA_NO } from "../../content/eras";
import { DIFICULTADES } from "../../content/dificultad";
import { medirPruebaIndustria } from "../industria/api";
import { medirPruebaGancho, type FormaDef, type PruebaDef, type PruebaMedida } from "../edades/api";
import { ponerFormas } from "./forma";
import { huertosOf } from "../systems/huertos";
import { stoneAgeOf } from "../systems/stoneage";
import { releaseJob } from "../systems/jobs";
import { systemsState } from "../systems";
import { caravanasOf } from "../comercio/caravana";
import { sociedadOf } from "../sociedad";
import { worldOf } from "../world";
import { exteriorOf } from "../exterior";
import { People } from "../people/people";
import { ADULT_AGE } from "../people/life";
import { Activity, Tier } from "../agents";

export { ErasState, ERAS_FORMAT } from "./state";
export { formaDe, tieneForma } from "./forma";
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
  private cache: { tick: number; era: number; meters: MedidorView[]; raw?: RawState } | null = null;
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

  /** La forma de la era actual ("" en la Piedra Viva). */
  forma(): string {
    return this.st.formas[this.st.era] ?? "";
  }

  /** La era siguiente (su definición) si existe en esta versión. */
  get nextDef(): EraDef | null {
    return ERAS_DEF[this.st.era + 1] ?? null;
  }

  /**
   * La era con la que se arman los clanes vecinos (campana/index.ts): la nuestra más lo que se asentaron sin nosotros
   * ("Todavía no"). Se dice en la carta de llegada y en el "¿Por qué?" del choque.
   */
  eraDeLosClanes(): number {
    return this.st.era + this.st.vecinos;
  }

  /** Mide una prueba (solo lectura). */
  medir(p: PruebaDef): PruebaMedida {
    const sim = this.sim;
    const m = p.medida;
    switch (m.k) {
      case "excedente": {
        const n = this.ctx.st.surplusYears;
        const pop = Math.max(1, this.ctx.metrics.get("poblacion"));
        return { ok: n >= m.anios, linea: n >= m.anios ? `Cerrado con ${RACIONES} raciones por enano.` : `Cuenta al cerrar el año con ${RACIONES} raciones por enano (hoy ${Math.floor(Math.max(0, sim.stock.food) / pop)}).` };
      }
      case "fuego": {
        const d = this.st.fuegoDias;
        return { ok: d >= m.dias, linea: d >= m.dias ? `La misma hoguera, encendida ${m.dias} días.` : this.st.fuegoPos >= 0 ? `La misma hoguera, ${d} de ${m.dias} días encendida.` : "Ninguna hoguera encendida todavía." };
      }
      case "cosecha": {
        const h = huertosOf(sim)?.harvested ?? 0;
        return { ok: h >= m.comida, linea: `${Math.min(h, m.comida)} de ${m.comida} de comida cosechada de los bancales.` };
      }
      case "gente": {
        const pop = this.ctx.metrics.get("poblacion");
        const born = this.cache?.raw?.born ?? 0;
        const ok = pop >= m.enanos || born >= m.nacidos;
        return { ok, linea: `Hoy ${pop} ${plural(pop, "enano", "enanos")} y ${born} ${plural(born, "nacido", "nacidos")} aquí.` };
      }
      case "caravana": {
        let v = 0;
        for (const r of caravanasOf(sim)?.rutas ?? []) v += r.viajes;
        return { ok: v >= m.viajes, linea: `${Math.min(v, m.viajes)} de ${m.viajes} ${plural(m.viajes, "viaje", "viajes")} de ida y vuelta.` };
      }
      case "ciudades": {
        const n = 1 + (this.cache?.raw?.pueblo?.ciudades ?? 0);
        return { ok: n >= m.n, linea: `${n} de ${m.n} ciudades.` };
      }
      case "saber": {
        const s = this.saber;
        const n = s ? m.ids.filter((id) => s.has(id)).length : 0;
        return { ok: n >= m.n, linea: `${n} de ${m.n} sabidos.` };
      }
      case "gancho":
        // Eras jugables: las pruebas de los pasos 7 a 9 las mide su tramo de la fase 11. Un tramo perezoso que todavía
        // no despertó (nadie sabe nada de lo suyo) no registró su medida: la prueba no se cumple, dicha con su texto.
        return medirPruebaGancho(sim, p.id) ?? medirPruebaIndustria(sim, p.id) ?? { ok: false, linea: `${p.texto}: todavía no.` };
    }
  }

  /** Medidores ahora (solo lectura). */
  meters(): MedidorView[] {
    return this.conPisoPaso(measureMeters(this.sim, this.ctx, this.saber, this.def, measureRaw(this.sim, this.ctx, this.saber)));
  }

  view(): EraView {
    const st = this.st;
    if (!this.cache || this.cache.era !== st.era) {
      const raw = measureRaw(this.sim, this.ctx, this.saber);
      this.cache = { tick: this.sim.tick, era: st.era, meters: this.conPisoPaso(measureMeters(this.sim, this.ctx, this.saber, this.def, raw)), raw };
    }
    const v: EraView = {
      era: this.current(),
      eraName: this.def.name,
      phase: st.phase as EraFase,
      meters: this.cache.meters,
      history: st.history.slice(-12).map((h) => ({ tick: h.t, text: h.x })),
    };
    this.vistaPaso(v);
    const now = this.sim.tick;
    if (st.phase === EraFase.Transicion) {
      v.progressDays = Math.min(R.transicionDias, Math.floor((now - st.trStart) / DAY));
      v.totalDays = R.transicionDias;
      v.stage = st.trStage;
      v.stageText = this.stageText();
      // REV5-07: si algo está bajo el piso del paso, cuántos días quedan para recuperarlo (fracasa a los R.flaquea seguidos).
      const under = v.meters.filter((m) => m.value < m.floor).map((m) => m.id);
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
  forceTransition(forma?: string): boolean {
    const st = this.st;
    if (st.phase !== EraFase.Estable || !this.def.salida || st.era + 1 >= ERAS_DEF.length) return false;
    this.ctx.metrics.refresh();
    this.version++;
    if (st.pideCard >= 0) {
      this.sim.cards = this.sim.cards.filter((c) => c.id !== st.pideCard);
      st.pideCard = -1;
    }
    const f = this.nextDef!.formas.find((x) => x.id === forma) ?? this.nextDef!.formas[0];
    this.startTransition(this.meters(), f?.id ?? "");
    return true;
  }

  // ------------------------------------------------------------------ el paso de era con sentido

  /** En la transición, el piso de cada medidor es el de la era nueva (la salud que pide el paso). */
  private conPisoPaso(ms: MedidorView[]): MedidorView[] {
    const nx = this.nextDef;
    if (this.st.phase === EraFase.Transicion && nx) for (const m of ms) m.floor = Math.max(m.floor, nx.piso[m.id]);
    return ms;
  }

  /** ¿Hay paso a la era siguiente en esta versión? */
  private hayPaso(): boolean {
    return !!this.def.salida && !!this.nextDef && this.nextDef.pruebas.length > 0;
  }

  private formaDef(id: string, era = this.st.era): FormaDef | undefined {
    return ERAS_DEF[era]?.formas.find((f) => f.id === id);
  }

  private dificultad(): string {
    const ex = exteriorOf(this.sim)?.dif?.id;
    if (ex) return ex;
    const dur = this.ctx.dureza.id;
    return DIFICULTADES.find((d) => d.dureza === dur)?.id ?? "clasico";
  }

  /** Lo del paso en la vista (solo lectura). */
  private vistaPaso(v: EraView): void {
    const st = this.st;
    const fv = (f: FormaDef | undefined) => (f ? { id: f.id, nombre: f.nombre, abre: f.abre, cuesta: f.cuesta, pierde: f.pierde } : undefined);
    const fa = fv(this.formaDef(this.forma()));
    if (fa) v.forma = fa;
    if (this.def.abre.length) v.abre = this.def.abre.slice();
    if (this.def.pierde.length) v.pierde = this.def.pierde.slice();
    if (st.era > 0 || st.vecinos > 0) v.nosMiran = PASO_TX.nosMiran(this.clanesCerca(2));
    const nx = this.nextDef;
    if (!nx || !nx.pruebas.length) return;
    v.next = { era: nx.id, name: nx.name, salida: this.def.salida };
    v.pisoPaso = Math.max(...Object.values(nx.piso));
    v.pruebas = nx.pruebas.map((p) => {
      const m = this.medir(p);
      const ok = st.hechos.includes(p.id);
      return { id: p.id, texto: p.texto, ok, linea: ok && !m.ok ? "Hecho." : m.linea };
    });
    const faltan = v.pruebas.filter((p) => !p.ok).length;
    const now = this.sim.tick;
    const fe = fv(this.formaDef(st.elegida, st.era + 1));
    if (fe) v.elegida = fe;
    if (!this.def.salida) v.paso = { estado: "sin_salida", texto: `La ${nx.name} todavía no se juega: su paso está listo y espera lo que traen sus saberes.` };
    else if (st.phase === EraFase.Transicion) v.paso = { estado: "paso", texto: fe ? `Se eligió ${fe.nombre}.` : "En el paso." };
    else if (st.pideCard >= 0) v.paso = { estado: "carta", texto: `${this.nombre(st.pideQuien)} pregunta: ${nx.pregunta.titulo} Elige la forma en la carta.` };
    else if (faltan > 0) v.paso = { estado: "faltan", texto: `${faltan === 1 ? "Falta un hecho" : `Faltan ${faltan} hechos`} para que alguien pida el paso a la ${nx.name}.` };
    else if (now < st.coolUntil) v.paso = { estado: "enfria", texto: `El paso fracasó hace poco: se podrá volver a pedir en ${Math.max(1, Math.ceil((st.coolUntil - now) / DAY))} días.` };
    else if (this.cache && this.cache.meters.some((m) => m.value < nx.piso[m.id]))
      v.paso = { estado: "salud", texto: `Los hechos están, pero ${listEs(this.cache.meters.filter((m) => m.value < nx.piso[m.id]).map((m) => m.label.toLowerCase()))} no ${this.cache.meters.filter((m) => m.value < nx.piso[m.id]).length === 1 ? "llega" : "llegan"} a ${v.pisoPaso}: la era nueva pide esa salud.` };
    else if (st.noVeces > 0) v.paso = { estado: "no", texto: `Se dijo «${TODAVIA_NO}». Volverán a preguntar en ${Math.max(1, Math.ceil((st.noProx - now) / DAY))} días. ${PASO_TX.notaNo}` };
    else v.paso = { estado: "faltan", texto: "Todo listo: mañana alguien pedirá el paso." };
  }

  /** "El fuego en el mismo lugar": la misma hoguera, día a día. */
  private fuegoDia(): void {
    const sa = stoneAgeOf(this.sim);
    const st = this.st;
    if (!sa) return;
    const k = st.fuegoPos >= 0 ? sa.hearthPos.indexOf(st.fuegoPos) : -1;
    if (k < 0) {
      st.fuegoPos = -1;
      st.fuegoDias = 0;
      for (let h = 0; h < sa.hearthPos.length; h++)
        if (sa.hearthFuel[h] > 0) {
          st.fuegoPos = sa.hearthPos[h];
          st.fuegoDias = 1;
          break;
        }
    } else if (sa.hearthFuel[k] > 0) st.fuegoDias++;
  }

  /** Una partida guardada que ya había pasado de era sin formas: la suya por defecto, dicha en la historia. */
  private migrada(): void {
    const st = this.st;
    st.migrada = 0;
    for (let e = 1; e <= st.era; e++) {
      if (st.formas[e]) continue;
      st.formas[e] = FORMA_POR_DEFECTO[e] ?? ERAS_DEF[e]?.formas[0]?.id ?? "";
      const f = this.formaDef(st.formas[e], e);
      if (f) this.ctx.st.flags.set(`era_forma_${f.id}`, -1);
      if (f) this.note(PASO_TX.migrada(f.nombre), 1, "era_forma_migrada");
    }
  }

  /** Paso diario de las pruebas, la pregunta y el precio de "Todavía no". */
  private stepPaso(meters: MedidorView[]): void {
    const st = this.st;
    const nx = this.nextDef!;
    const now = this.sim.tick;
    for (const p of nx.pruebas) {
      if (st.hechos.includes(p.id) || !this.medir(p).ok) continue;
      st.hechos.push(p.id);
      this.note(`Quedó cumplido lo que pedía la ${nx.name}: ${p.texto[0].toLowerCase()}${p.texto.slice(1)}.`, 1, "era_prueba"); // en la crónica, sin el ✓ de la pantalla
      this.sim.say(`Para la ${nx.name}: ✓ ${p.texto.toLowerCase()}.`);
    }
    if (st.noVeces > 0) this.precioNo();
    if (st.pideCard >= 0 || now < st.coolUntil || now < st.noProx) return;
    if (!nx.pruebas.every((p) => st.hechos.includes(p.id))) return;
    if (meters.some((m) => m.value < nx.piso[m.id])) return;
    this.preguntar();
  }

  /** Quién pide: la Voz, si no alguien del consejo, si no el mayor del clan. */
  private quienPide(): { p: number; rol: "voz" | "consejo" | "mayor" } {
    const so = sociedadOf(this.sim);
    const vivo = (p: number) => p >= 0 && this.ctx.agentOf(p) >= 0;
    this.ctx.metrics.refresh();
    if (so && vivo(so.voz)) return { p: so.voz, rol: "voz" };
    const cj = so?.consejoM.find(vivo);
    if (cj !== undefined) return { p: cj, rol: "consejo" };
    const pe = this.sim.people instanceof People ? this.sim.people : null;
    let best = -1;
    const m = this.ctx.metrics;
    for (let k = 0; k < m.rosterN; k++) {
      const p = m.rosterPerson[k];
      if (p < 0 || !pe) continue;
      if (best < 0 || pe.ageOf(p) > pe.ageOf(best) || (pe.ageOf(p) === pe.ageOf(best) && p < best)) best = p;
    }
    return { p: best, rol: "mayor" };
  }

  private nombre(p: number): string {
    return p >= 0 ? (this.sim.names[p] ?? "Alguien") : "Alguien";
  }

  private preguntar(): void {
    const st = this.st;
    const nx = this.nextDef!;
    const { p, rol } = this.quienPide();
    const nombre = this.nombre(p);
    const opts = [...nx.formas.map((f) => f.nombre), TODAVIA_NO];
    st.pideQuien = p;
    st.pideAt = this.sim.tick;
    const otraVez = st.noVeces > 0 ? " Ya se dijo que todavía no; ¿y ahora?" : "";
    st.pideCard = this.sim.addCard({
      title: nx.pregunta.titulo,
      text: `${PASO_TX.quien(nombre, rol)} ${nx.pregunta.texto}${otraVez}`,
      options: opts,
      optionNotes: [...nx.formas.map((f) => PASO_TX.notaForma(f)), PASO_TX.notaNo],
      auto: nx.formas.length,
      gravity: "buena",
      source: "era_paso",
      cause: PASO_TX.causaPregunta(nx.pruebas.map((x) => x.texto)),
      personId: p >= 0 ? p : undefined,
    });
    this.sim.say(`${nombre} pregunta: ${nx.pregunta.titulo}`);
    if (st.noVeces > 0) this.historia(`${nombre} volvió a preguntar: ${nx.pregunta.titulo}`);
    else this.note(`${nombre} preguntó: ${nx.pregunta.titulo}`, 2, "era_paso");
    this.version++;
  }

  /** La respuesta a la carta de la pregunta (orden "choose", o la que se elige sola). */
  respuesta(option: number): void {
    const st = this.st;
    const nx = this.nextDef;
    st.pideCard = -1;
    this.version++;
    if (!nx || st.phase !== EraFase.Estable) return;
    const f = nx.formas[option];
    if (f) {
      this.ctx.metrics.refresh();
      this.startTransition(this.meters(), f.id);
      return;
    }
    // "Todavía no": la colonia sigue; su precio empieza a correr.
    const now = this.sim.tick;
    st.noVeces++;
    if (st.noDesde === NEVER) st.noDesde = now;
    st.noProx = now + PRECIO_NO.repregunta * Math.min(st.noVeces, PRECIO_NO.repreguntaTope) * DAY;
    if (st.noPrecio === NEVER) st.noPrecio = now + PRECIO_NO.primero * DAY;
    const quien = this.nombre(st.pideQuien);
    this.sim.addCard({ title: PASO_TX.noTitulo, text: PASO_TX.noTexto(quien, st.noVeces), options: [], gravity: "neutra", source: "era_paso_no", cause: PASO_TX.noCausa });
    // La primera vez es un hecho de la crónica; las siguientes quedan solo en la historia de la era (no llenan el relato
    // de un siglo: la batería del 2026-12-24 vio la misma frase 11 veces).
    if (st.noVeces > 1) this.historia(`La colonia volvió a decir «${TODAVIA_NO}» a la ${nx.name}.`);
    else this.note(`La colonia dijo «${TODAVIA_NO}» a la ${nx.name}: siguió como siempre.`, 2, "era_paso_no");
  }

  /** El precio de "Todavía no": cada año un joven se va con un clan que se asentó y los vecinos se arman más. */
  private precioNo(): void {
    const st = this.st;
    const now = this.sim.tick;
    const calmo = this.dificultad() === "calmo";
    if (calmo && !st.noAviso && st.seVan < PRECIO_NO.seVanTope && now >= st.noPrecio - PRECIO_NO.avisoCalmo * DAY) {
      const p = this.joven();
      if (p >= 0) {
        st.noAviso = 1;
        st.noQuien = p;
        const n = this.nombre(p);
        this.card("mala", PASO_TX.seVaAvisoTitulo(n), PASO_TX.seVaAvisoTexto(n, this.clanDestino().nombre, PRECIO_NO.avisoCalmo), "era_paso_aviso", PASO_TX.seVaCausa, p);
        this.note(`${n} avisó que se iría si la colonia no se asienta.`, 1, "era_paso_aviso");
      }
    }
    if (now < st.noPrecio) return;
    st.noPrecio = now + PRECIO_NO.cada * DAY;
    st.noAviso = 0;
    // En calmo se va quien avisó (si sigue); en clásico, el más joven, sin aviso.
    const p = calmo && st.noQuien >= 0 && this.ctx.agentOf(st.noQuien) >= 0 ? st.noQuien : calmo ? -1 : this.joven();
    st.noQuien = -1;
    const destino = this.clanDestino();
    if (st.vecinos < PRECIO_NO.vecinosTope) {
      st.vecinos++;
      this.note(PASO_TX.vecinosCronica(cap(destino.nombre)), 2, "era_vecinos");
    }
    if (p < 0 || st.seVan >= PRECIO_NO.seVanTope || this.adultos() <= PRECIO_NO.quedanAdultos) return;
    const n = this.nombre(p);
    if (!this.sacar(p, destino.c, 1)) return;
    st.seVan++;
    this.card("mala", PASO_TX.seVaTitulo(n), PASO_TX.seVaTexto(n, destino.nombre), "era_paso_se_va", PASO_TX.seVaCausa, p);
    this.note(`${n} se fue con ${destino.nombre}: la colonia no se asentaba.`, 2, "era_paso_se_va");
  }

  /** Adultos en el mapa. */
  private adultos(): number {
    const pe = this.sim.people instanceof People ? this.sim.people : null;
    const m = this.ctx.metrics;
    m.refresh();
    let n = 0;
    for (let k = 0; k < m.rosterN; k++) {
      const p = m.rosterPerson[k];
      if (p >= 0 && pe && pe.ageOf(p) >= ADULT_AGE) n++;
    }
    return n;
  }

  /** Personas adultas en el mapa, ordenadas por `orden` (menor primero; empate, la de menor id). */
  private adultosPor(orden: (p: number) => number): number[] {
    const pe = this.sim.people instanceof People ? this.sim.people : null;
    if (!pe) return [];
    const m = this.ctx.metrics;
    m.refresh();
    const out: number[] = [];
    for (let k = 0; k < m.rosterN; k++) {
      const p = m.rosterPerson[k];
      if (p >= 0 && pe.ageOf(p) >= ADULT_AGE && this.ctx.agentOf(p) >= 0) out.push(p);
    }
    return out.sort((a, b) => orden(a) - orden(b) || a - b);
  }

  /** El adulto más joven (el que se va primero). */
  private joven(): number {
    const pe = this.sim.people as People;
    return this.adultosPor((p) => pe.ageOf(p))[0] ?? -1;
  }

  /** Los clanes vecinos más cercanos (nombres "los X"). */
  private clanesCerca(n: number): string[] {
    const w = worldOf(this.sim);
    if (!w) return [];
    return w.world.clans
      .filter((c) => !w.gone[c.id])
      .sort((a, b) => w.distance(a) - w.distance(b) || a.id - b.id)
      .slice(0, n)
      .map((c) => `los ${c.name}`);
  }

  /** El clan al que se va quien se va: el más cercano que sigue vivo. */
  private clanDestino(): { c: number; nombre: string } {
    const w = worldOf(this.sim);
    const c = w?.world.clans.filter((k) => !w.gone[k.id]).sort((a, b) => w.distance(a) - w.distance(b) || a.id - b.id)[0];
    return c ? { c: c.id, nombre: `los ${c.name}` } : { c: -1, nombre: PASO_TX.aOtroLado };
  }

  /** Saca a alguien del mapa vivo (se fue): suelta su trabajo y su camino; el clan que lo recibe suma uno (cohorte). */
  private sacar(p: number, clan: number, cohorte: 1 | 2): boolean {
    if (!sacarDelMapa(this.sim, this.ctx.agentOf(p), clan, cohorte)) return false;
    this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i: 2, a: p, s: "era:se_fue", x: `${this.nombre(p)} se fue de la colonia.` });
    this.ctx.metrics.refresh(true);
    return true;
  }

  /** Lo que la forma rompe a mitad del paso (CAOS_TX): calmo avisa antes; clásico y caótico, solo la carta después. */
  private caosDia(d: number): void {
    const st = this.st;
    const f = this.formaDef(st.elegida, st.era + 1);
    const tx = f ? CAOS_TX[f.caos] : undefined;
    if (!f || !tx || st.caos >= 2) return;
    const calmo = this.dificultad() === "calmo";
    if (calmo && st.caos === 0 && d >= CAOS_PASO.dia - CAOS_PASO.avisoCalmo) {
      const qs = this.quienesCaos(f.caos);
      if (!qs.length) return;
      st.caos = 1;
      st.caosQuien = qs;
      const nombres = listEs(qs.map((p) => this.nombre(p)));
      this.card("mala", tx.titulo.replace(/ se fue(ron)?$/, ": murmuran"), tx.aviso(nombres), "era_caos_aviso", tx.causa, qs[0]);
      this.note(`${nombres}: murmuran que se irían, en el paso a la ${this.nextDef!.name}.`, 1, "era_caos_aviso");
      return;
    }
    if (d < CAOS_PASO.dia) return;
    // Siempre quedan al menos PRECIO_NO.quedanAdultos adultos.
    const qs = (calmo ? st.caosQuien.filter((p) => this.ctx.agentOf(p) >= 0) : this.quienesCaos(f.caos)).slice(0, Math.max(0, this.adultos() - PRECIO_NO.quedanAdultos));
    st.caos = 2;
    if (!qs.length) return;
    const destino = this.clanDestino();
    const pe = this.sim.people as People;
    const idos = qs.filter((p) => this.sacar(p, destino.c, pe.lifeStage(p) === 2 ? 2 : 1));
    if (!idos.length) return;
    const nombres = listEs(idos.map((p) => this.nombre(p)));
    this.card("mala", tx.titulo, tx.texto(nombres, destino.nombre), "era_caos", tx.causa, idos[0]);
    this.note(`${nombres}: ${tx.titulo.toLowerCase()}, en el paso a la ${this.nextDef!.name}.`, 2, "era_caos");
  }

  /** Quiénes se van con cada caos (deterministas, por lo que la forma rompe). */
  private quienesCaos(caos: string): number[] {
    const pe = this.sim.people instanceof People ? this.sim.people : null;
    if (!pe || this.adultos() <= PRECIO_NO.quedanAdultos) return [];
    if (caos === "se_van_mayores") return this.adultosPor((p) => -pe.ageOf(p)).filter((p) => pe.lifeStage(p) === 2).slice(0, 2);
    if (caos === "se_va_artesano") {
      const best = (p: number) => {
        let b = 0;
        for (let sk = 0; sk < NUM_SKILLS; sk++) if (!FOOD_SKILLS.has(sk)) b = Math.max(b, pe.skillLevel(p, sk));
        return b;
      };
      const a = this.adultosPor((p) => -best(p))[0];
      return a !== undefined && best(a) >= 5 ? [a] : [];
    }
    if (caos === "se_va_joven") {
      const j = this.joven();
      return j >= 0 && pe.lifeStage(j) !== 2 ? [j] : [];
    }
    // El paso al Bronce: el que más funde (el humo), el que mejor trata (la ruta) y el más viejo (el altar viejo).
    if (caos === "humo_enferma" || caos === "ruta_cortada") {
      const sk = SKILLS.indexOf(caos === "humo_enferma" ? "artesania" : "social");
      const a = this.adultosPor((p) => -pe.skillLevel(p, sk))[0];
      return a !== undefined ? [a] : [];
    }
    if (caos === "celos_de_dios") return this.adultosPor((p) => -pe.ageOf(p)).slice(0, 1);
    // Eras jugables: lo que rompen las formas de las eras 4 a 9 dice en su dato quién se va (el más hábil en un
    // oficio, el más viejo o el más joven que no es mayor).
    const q = CAOS_QUIEN[caos];
    if (q?.elegir === "mas_habil") {
      const sk = SKILLS.indexOf(q.oficio as (typeof SKILLS)[number]);
      const a = sk >= 0 ? this.adultosPor((p) => -pe.skillLevel(p, sk))[0] : undefined;
      return a !== undefined ? [a] : [];
    }
    if (q?.elegir === "mas_viejo") return this.adultosPor((p) => -pe.ageOf(p)).slice(0, 1);
    if (q?.elegir === "mas_joven") {
      const j = this.joven();
      return j >= 0 && pe.lifeStage(j) !== 2 ? [j] : [];
    }
    return [];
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
    this.conPisoPaso(meters);
    this.cache = { tick: sim.tick, era: st.era, meters, raw };
    if (st.migrada) this.migrada();
    if (st.pideCard >= 0 && !sim.cards.some((c) => c.id === st.pideCard)) this.respuesta(this.nextDef?.formas.length ?? 0); // la carta se cayó: como si nadie respondiera
    this.fuegoDia();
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
    // Paso de era con sentido: no hay transición sola. Las pruebas, la pregunta y el precio de "Todavía no".
    void now;
    if (this.hayPaso()) this.stepPaso(meters);
  }

  // ------------------------------------------------------------------ transición

  private startTransition(meters: MedidorView[], forma: string): void {
    const st = this.st;
    const now = this.sim.tick;
    st.elegida = forma;
    st.caos = 0;
    st.caosQuien = [];
    st.trAdultos = this.adultos();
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
    const nx = ERAS_DEF[st.era + 1];
    const next = nx.name;
    const f = this.formaDef(forma, st.era + 1);
    const piso = Math.max(...Object.values(nx.piso));
    this.card(
      "neutra",
      "Empieza un cambio de era",
      `La colonia empieza el paso a la ${next}${f ? `, con ${f.nombre.toLowerCase()}` : ""}. Durará ${R.transicionDias} días y traerá tres crisis${f ? `: las de lo que la forma rompe` : ""}. Si algún medidor cae bajo ${piso} (la salud que pide la era nueva) ${R.flaquea} días seguidos, el cambio fracasa.`,
      "era_transicion_inicio",
    );
    this.note(`Empezó el paso a la ${next}${f ? ` con ${f.nombre.toLowerCase()}` : ""}.`, 3, "era_transicion_inicio");
    this.conPisoPaso(meters);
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
    this.caosDia(d);
    // El clan se parte (lo que dice la propuesta: el paso fracasa si se pierde lo que la forma rompe): con menos del
    // PASO_PARTE_PCT % de los adultos que lo empezaron, se cae.
    if (st.trAdultos > 0 && this.adultos() * 100 < st.trAdultos * PASO_PARTE_PCT) return this.failTransition([], PASO_TX.parte);
    // ¿Flaquea? Algún medidor bajo el piso de la era nueva: aviso el primer día, fracaso a los R.flaquea días seguidos.
    const under = meters.filter((m) => m.value < m.floor);
    if (under.length > 0) {
      st.trWeak++;
      if (!st.trWarned && now - st.weakCardAt >= 3 * DAY) {
        st.trWarned = 1;
        st.weakCardAt = now;
        const names = listEs(under.map((m) => m.label.toLowerCase()));
        this.card("mala", "El cambio flaquea", `${cap(names)} ${plural(under.length, "cayó", "cayeron")} bajo el piso de la era nueva. Si no se recupera en ${R.flaquea - st.trWeak} ${plural(R.flaquea - st.trWeak, "día", "días")}, el paso de era fracasa.`, "era_flaquea");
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
    // La forma pone las crisis de cada etapa (las que no existen todavía se saltan); sin forma, el sorteo general.
    const f = this.formaDef(st.elegida, st.era + 1);
    const lista = f?.crisis[st.trStage - 1]?.filter((id) => TEMPLATES.has(id) && !st.trUsed.includes(id));
    for (const t of EVENTOS_ERAS) {
      if (!(t.id in CRISIS_ETAPA)) continue; // el paso de era agrega otras plantillas: solo las crisis
      if (st.trUsed.includes(t.id)) continue;
      if (!lista?.length && !t.eras.includes(st.era + 1)) continue; // sin forma, solo las de este paso (las del Bronce, no antes)
      if (lista && lista.length && !lista.includes(t.id)) continue;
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
        this.autoCuidaSalud(c.id);
        st.trUsed.push(c.id);
        this.ctx.st.flags.delete(BANDERA_CRISIS_CERCA);
        return;
      }
    }
  }

  /**
   * Lo que se elige solo en una crisis del paso (decisión del 2026-12-24, ECON-01): si nadie responde, la opción que
   * deja más lejos de su piso al medidor más apretado, como juega quien lee los efectos (REV5-07); empate, la primera.
   * Antes se elegía siempre la primera, aunque gastara comida justo antes de las semanas flacas.
   */
  private autoCuidaSalud(source: string): void {
    const card = [...this.sim.cards].reverse().find((x) => x.source === source && x.options.length > 0);
    const ms = this.cache?.meters;
    if (!card?.optionEffects || !ms) return;
    let best = 0;
    let bestV = -Infinity;
    card.optionEffects.forEach((list, k) => {
      let worst = Infinity;
      for (const m of ms) {
        let v = m.value - m.floor;
        for (const e of list) if (e.meter === m.id) v += e.value;
        worst = Math.min(worst, v);
      }
      if (worst > bestV) {
        bestV = worst;
        best = k;
      }
    });
    card.auto = best;
  }

  private failTransition(under: MedidorView[], razon?: string): void {
    const st = this.st;
    const now = this.sim.tick;
    st.phase = EraFase.Estable;
    st.coolUntil = now + R.enfriamiento * DAY;
    st.sustain = 0;
    st.elegida = "";
    this.ctx.st.flags.delete(BANDERA_TRANSICION);
    this.ctx.st.flags.delete(BANDERA_CRISIS_CERCA);
    // Lo nuevo que no prendió se pierde primero: un saber de la era a la que se quería pasar (o, si no hay, de esta).
    let lost = this.forgetNames(ERAS[st.era + 1], 1);
    if (lost.length === 0) lost = this.forgetNames(this.current(), 1);
    this.moodAll("El cambio de era fracasó", -8, 10);
    const names = listEs(under.map((m) => m.label.toLowerCase()));
    // REV5-10 y REV5-12: lo olvidado va en esta carta (el saber no saca otra) y dice qué pasó de verdad.
    const lostText = lost.length ? ` Con el cambio fallido, el clan dejó de practicar ${listEs(lost.map((x) => x.toLowerCase()))} y se olvidó: vuelve como idea, a mitad de esfuerzo.` : "";
    const porque = razon ?? `${cap(names)} no se ${plural(under.length, "sostuvo", "sostuvieron")}.`;
    this.card("mala", "El cambio de era fracasó", `${porque} La colonia sigue en la ${this.def.name}.${lostText} Podrá intentarlo de nuevo en ${R.enfriamiento} días.`, "era_fracaso");
    this.note(`Fracasó el paso a la ${ERAS_DEF[st.era + 1].name}: ${razon ? razon.charAt(0).toLowerCase() + razon.slice(1, -1) : `${names} no se ${plural(under.length, "sostuvo", "sostuvieron")}`}.`, 3, "era_fracaso");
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
    const forma = st.elegida || FORMA_POR_DEFECTO[st.era + 1] || ERAS_DEF[st.era + 1]?.formas[0]?.id || "";
    st.era++;
    while (st.formas.length < st.era) st.formas.push("");
    st.formas[st.era] = forma;
    st.formas.length = st.era + 1;
    st.elegida = "";
    st.hechos = [];
    st.pideCard = -1;
    st.noVeces = 0;
    st.noDesde = st.noProx = st.noPrecio = NEVER;
    st.noAviso = 0;
    st.noQuien = -1;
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
    const fd = this.formaDef(forma);
    if (fd) flags.set(`era_forma_${fd.id}`, -1);
    const title = kind === 1 ? "Una Edad Dorada" : kind === 3 ? "Una Edad Oscura" : "Una era nueva";
    const abre = this.def.abre.length ? ` Ahora se puede: ${listEs(this.def.abre.slice(0, 4))}.` : "";
    const conForma = fd ? ` Con ${fd.nombre.toLowerCase()}: ${fd.abre}.` : "";
    // La escalada de los clanes deja de ser escondida: se dice al llegar, con quién (decisión de David, 2026-12-24).
    const miran = ` ${PASO_TX.nosMiran(this.clanesCerca(2))}`;
    this.card(kind === 3 ? "mala" : "buena", title, `Termina la ${from}. La colonia entra en la ${name}. ${st.legacyText}${conForma}${abre}${miran}`, "era_cambio");
    this.note(`La colonia entró en la ${name}${fd ? ` con ${fd.nombre.toLowerCase()}` : ""} (${kind === 1 ? "Edad Dorada" : kind === 3 ? "Edad Oscura" : "sin legado especial"}).`, 3, "era_cambio");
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
    const fp = this.formaDef(this.forma());
    if (fp) this.ctx.st.flags.delete(`era_forma_${fp.id}`);
    st.era--;
    st.formas.length = st.era + 1;
    st.hechos = [];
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
  private card(gravity: CardGravity, title: string, text: string, source: string, cause = causeOf(source), personId?: number): void {
    const sim = this.sim;
    sim.addCard({ title, text, options: [], gravity, source, cause, ...(personId !== undefined && personId >= 0 ? { personId } : {}) });
    if (gravity === "mala" || gravity === "amenaza") {
      this.ctx.st.lastPause = sim.tick;
      this.ctx.st.lastBad = sim.tick;
    }
    sim.say(title + ".");
  }

  /** Crónica e historial de la era. */
  private note(text: string, imp: 1 | 2 | 3, id: string): void {
    this.historia(text);
    chronicle(this.ctx, text, imp, id, []);
  }

  /** Solo el historial de la era (lo que se repite y no merece la crónica). */
  private historia(text: string): void {
    const d = dateOf(this.sim.tick);
    this.st.history.push({ t: this.sim.tick, x: `Año ${d.year}: ${text}` });
    if (this.st.history.length > 40) this.st.history.splice(0, this.st.history.length - 40);
  }
}

const OLD_AGE_CAUSE = (DEATH_CAUSES as readonly string[]).indexOf("vejez");
/** Peso extra de la crisis que encaja con la etapa (antes +40, que pesaba más que el estado; AUD5-08). */
const CRISIS_ETAPA_BONO = 10;
const SABER_NAME = new Map(DESCUBRIMIENTOS.map((d) => [d.id, d.name]));
/** Oficios que dan comida (el artesano que se va con "Lo de todos" es el mejor en otro oficio). */
const FOOD_SKILLS = new Set(["agricultura", "cocina", "combate", "pesca"].map((x) => (SKILLS as readonly string[]).indexOf(x)));
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function causeOf(source: string): string {
  switch (source) {
    case "era_umbral":
    case "era_transicion_inicio":
      return "La colonia cumplió lo que pide la era nueva y eligió cómo vivir en ella.";
    case "era_flaquea":
    case "era_fracaso":
      return "Durante el cambio de era, todos los medidores deben seguir sobre el piso de la era nueva.";
    case "era_cambio":
      return "La colonia sostuvo su salud durante todo el cambio de era, con la forma que eligió.";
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
    // Las del paso al Bronce (Bronce jugable): cada forma pone las suyas; donde comparten etapa con una de siempre, el
    // estado decide. El humo aprieta en galerías llenas; la ruta, con la despensa flaca; las demás, con quién hay.
    case "era3_crisis_humo":
      return lim(15 + (raw.free < 3 ? 20 : 0) + Math.min(20, Math.floor(raw.pop / 3)));
    case "era3_crisis_ruta":
      return lim(15 + ((g.diasComida - raw.food / pop) * 30) / g.diasComida);
    case "era3_crisis_cantera":
      return lim(20 + Math.min(20, raw.recentDeaths * 10));
    case "era3_crisis_precio":
      return lim(15 + Math.min(30, raw.specialists * 2));
    case "era3_crisis_celos":
      return lim(15 + Math.min(30, raw.stories));
    case "era3_crisis_voz":
      return lim(15 + Math.min(45, raw.elders * 10));
    default:
      // Eras jugables: las de las eras 4 a 9 dicen su gravedad en su dato (src/content/eras-crisis.ts).
      return lim(CRISIS_GRAVEDAD[id]?.(raw, g) ?? 0);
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
  // La carta de la pregunta (paso de era con sentido): la responde el jugador o se elige sola ("Todavía no").
  sim.onCommand("choose", (_s, cmd) => {
    if (cmd.type === "choose" && cmd.card >= 0 && cmd.card === mod.st.pideCard) mod.respuesta(cmd.option);
  });
  ponerFormas(sim, () => mod.st.formas);
  sim.saveHooks.set(ERAS_BLOB, () => mod.st.serialize());
  return mod;
}

export { NEVER, MEDIDOR_LABEL };

/**
 * Saca al colono `a` del mapa vivo (se fue con un clan): suelta su trabajo y su camino y el clan `clan` suma uno en la
 * cohorte (0 niños, 1 adultos, 2 ancianos). La persona sigue viva (no muere: puede volver). La usan el precio de
 * "Todavía no" y lo que rompe el paso de era (aquí) y la gente que se va con la sequía (sequia/irse.ts). false si no
 * estaba en el mapa.
 */
export function sacarDelMapa(sim: Sim, a: number, clan: number, cohorte: 0 | 1 | 2): boolean {
  const ag = sim.agents;
  if (a < 0 || a >= ag.count || ag.activity[a] === Activity.Dead || ag.tier[a] === Tier.Free) return false;
  const sys = systemsState(sim);
  if (sys) {
    releaseJob(sim, sys, a);
    sys.extra.clearPath(a);
  }
  ag.remove(a);
  const w = worldOf(sim);
  if (w && clan >= 0) w.pop[clan * 3 + cohorte]++;
  return true;
}
