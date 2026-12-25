/**
 * Heridas que empeoran y frío extremo: causas de muerte con causa clara y aviso previo (REV3-07).
 * Decisión del 2026-12-18 en docs/decisiones.md ("Morir de otra cosa que de viejo").
 *
 * HERIDA GRAVE (fieras, derrumbes, eventos; `injure` en effects.ts). La ficha dice "Herida grave: necesita
 * reposo" y el herido no trabaja. Al herirse se decide (azar del flujo "heridas") si la herida se complica:
 * WOUND.empeoraPct %, más si es anciano, y siempre si se vuelve a herir de gravedad antes de sanar.
 *  1. Aviso: WOUND.fiebreTrasDias después, carta mala "X tiene fiebre" con lo que ayuda (hoguera encendida y
 *     alguien que sepa de medicina) y lo que hay ahora. La convalecencia se alarga.
 *  2. Desenlace: WOUND.fiebreDias más tarde, muere con probabilidad WOUND.muerteBase % − hoguera − curandero
 *     (+ anciano), nunca menos de WOUND.muerteMin %. La carta de muerte nombra el origen de la herida y lo que
 *     faltó. Si sobrevive, queda en el registro.
 * FRÍO EXTREMO (lo llama stoneage.ts en invierno, cada COLD_PERIOD): un ANCIANO que pasa las revisiones seguidas
 * a la intemperie (superficie, sin la luz de una hoguera y sin pieles) junta frío. A COLD.aviso revisiones (un
 * día), carta de aviso; a COLD.muerte (dos días), muere de frío. Bajar a la roca, el fuego o una piel lo borran.
 * Los demás solo lo pasan mal ("Pasó frío"): los enanos no buscan abrigo solos, así que un frío que matara a
 * cualquiera vaciaba la colonia en su primer invierno (medido: 13 de 13 en la semilla 2026).
 *
 * Nada de esto mata dentro de la red de seguridad ni con una dureza sin `eventosMatan` (Refugio).
 * Determinismo: azar solo de sim.stream("heridas"); personas en el orden del mapa de heridas (inserción).
 */
import { TICKS_PER_DAY } from "../calendar";
import { Activity } from "../agents";
import type { EventsCtx } from "./ctx";
import { skillIndex } from "./conditions";
import { EVENTOS_ERA1 } from "../../content/events-era1";
import { EVENTOS_ASENTAMIENTO } from "../../content/asentamiento";
import { vistaGanchos } from "../systems/vista-ganchos";
import type { Injury } from "./state";
import { conHierba, type ClaseHerida } from "../enfermeria/api";

const CAUSAS = new Map([...EVENTOS_ERA1, ...EVENTOS_ASENTAMIENTO].map((t) => [t.id, t.causa]));

export const WOUND = {
  /**
   * % de heridas graves que se complican (fiebre). 6 y el piso de 20 (antes 4 y 10) desde el 19-12-2026: con la hoguera
   * y el curandero que toda colonia tiene a los pocos años, la fiebre mataba menos de una vez por siglo y semilla, y en
   * la batería lenta un siglo entero de tres colonias terminó sin una sola muerte que no fuera de vejez.
   */
  empeoraPct: 6,
  /** % extra para un anciano. */
  empeoraAnciano: 20,
  /** Días entre la herida y la fiebre (el aviso). */
  fiebreTrasDias: 1.5,
  /** Días de fiebre antes del desenlace (tiempo para reaccionar). */
  fiebreDias: 2,
  /** % de morir con fiebre, y lo que lo baja o lo sube. */
  muerteBase: 45,
  menosHoguera: 15,
  menosCurandero: 20,
  masAnciano: 15,
  muerteMin: 20,
  /** Nivel de medicina desde el que alguien sabe cuidar una herida. */
  curanderoNivel: 3,
} as const;

export const COLD = {
  /** Revisiones seguidas a la intemperie (cada medio día) hasta el aviso y hasta la muerte. */
  aviso: 2,
  muerte: 4,
} as const;

/** Bandera (con vencimiento) de la última muerte de frío: una por día como mucho. */
const COLD_FLAG = "_muerte_frio";

/** Periodo del sistema de heridas (ticks). */
export const WOUNDS_PERIOD = 100;

const DAY = TICKS_PER_DAY;
const SKILL_MED = skillIndex("medicina");

function nameOf(ctx: EventsCtx, p: number): string {
  return ctx.sim.names[p] ?? "Alguien";
}

function firstName(ctx: EventsCtx, p: number): string {
  return nameOf(ctx, p).split(" ")[0];
}

/** ¿Puede morir por esto ahora? (fuera de la red de seguridad y con una dureza en la que los eventos matan). */
function lethal(ctx: EventsCtx): boolean {
  return !ctx.safetyNet && ctx.dureza.eventosMatan;
}

function elder(ctx: EventsCtx, p: number): boolean {
  return (ctx.people?.lifeStage?.(p) ?? 1) === 2;
}

/**
 * Herida grave recién hecha (la llama `injure`): decide si se complica. `reopened`: ya tenía una grave sin sanar.
 * `origen`: frase con lo que la causó ("Un garrón lo hirió: andaba lejos de la luz de una hoguera.").
 */
export function woundInflicted(ctx: EventsCtx, p: number, reopened: boolean, origen: string): void {
  const inj = ctx.st.injuries.get(p);
  if (!inj) return;
  if (origen) inj.o = origen;
  if (!lethal(ctx) || inj.w !== undefined) return;
  // Hierba de la herida (saber, fase 5): se complican 10 puntos menos.
  const herb = ctx.sim.saber?.unlocked("curar") ? 10 : 0;
  // Fase 6e, tajada 3: la hierba se ve como venda de musgo en el herido grave (worker.ts, FLAG_VENDA); la primera vez.
  if (herb) {
    const a = ctx.agentOf(p);
    if (a >= 0) vistaGanchos(ctx.sim)?.usar("hierba_herida", -1, ctx.sim.agents.pos[a]);
  }
  // Caos en tres (2026-12-25): en Desquiciado la hierba resta en proporción (`conHierba`; lo dice la enfermería).
  const base = WOUND.empeoraPct + (elder(ctx, p) ? WOUND.empeoraAnciano : 0);
  let pct = reopened ? 100 : herb ? conHierba(base, heridasEnf.get(ctx.sim)?.hierbaEnProporcion?.() ?? false) : base;
  // Enfermería E2 (al final del archivo): la mordida se complica el doble (sin enfermería, nada cambia).
  const e2 = heridasEnf.get(ctx.sim);
  if (!reopened && e2?.pctComplica) pct = Math.min(100, e2.pctComplica(p, pct));
  const roll = ctx.sim.stream("heridas").int(100);
  if (roll < pct) {
    inj.w = ctx.tick + Math.round(WOUND.fiebreTrasDias * DAY);
    // Enfermería (E1, al final del archivo): recuerda la tirada para mirarla de nuevo con la atención (no tira otra vez).
    heridasEnf.get(ctx.sim)?.complicaria(p, roll, pct, reopened);
  }
}

/** El mejor curandero vivo (adulto, sano, con medicina ≥ curanderoNivel), sin contar a `p`; -1 si no hay. */
function healer(ctx: EventsCtx, p: number): number {
  const people = ctx.people;
  if (!people) return -1;
  const m = ctx.metrics;
  let best = -1;
  let lv = WOUND.curanderoNivel - 1;
  for (let k = 0; k < m.rosterN; k++) {
    const q = m.rosterPerson[k];
    if (q < 0 || q === p || ctx.injured(q) || (people.lifeStage?.(q) ?? 1) === 0) continue;
    const l = people.skillLevel(q, SKILL_MED);
    if (l > lv) {
      lv = l;
      best = q;
    }
  }
  return best;
}

/** Lo que originó la herida: lo anotado al herir o, si no, la última línea de la crónica que lo nombra. */
function origin(ctx: EventsCtx, p: number, since: number): string {
  const inj = ctx.st.injuries.get(p);
  if (inj?.o) return inj.o;
  const list = ctx.st.chronicle;
  for (let k = list.length - 1; k >= 0 && list[k].t >= since; k--) {
    const c = list[k];
    if (!c.p.includes(p)) continue;
    const causa = CAUSAS.get(c.e) ?? "";
    return causa && !causa.includes("{") ? `${c.x} ${causa}` : c.x;
  }
  return "";
}

/** Probabilidad (%) de morir de la fiebre ahora, con las razones a la vista. */
export function feverRisk(ctx: EventsCtx, p: number): { pct: number; hearth: boolean; healer: number; elder: boolean } {
  const hearth = !!ctx.hooks.litHearth?.();
  const h = healer(ctx, p);
  const old = elder(ctx, p);
  let pct = WOUND.muerteBase - (hearth ? WOUND.menosHoguera : 0) - (h >= 0 ? WOUND.menosCurandero : 0) + (old ? WOUND.masAnciano : 0);
  if (ctx.sim.saber?.unlocked("curar")) pct -= 5; // hierba de la herida (saber, fase 5)
  pct = Math.max(WOUND.muerteMin, pct);
  // Enfermería (E1): con ella instalada, la atención de la fiebre puede bajarlo (nunca subirlo: ver al final).
  const enf = heridasEnf.get(ctx.sim);
  if (enf) pct = Math.min(pct, enf.riesgoFiebre(p, hearth, old));
  return { pct, hearth, healer: h, elder: old };
}

/** Avance de las heridas complicadas: fiebre (aviso) y desenlace. Lo corre installEvents cada WOUNDS_PERIOD. */
export function runWounds(ctx: EventsCtx): void {
  const st = ctx.st;
  if (st.injuries.size === 0) return;
  const now = ctx.tick;
  let refreshed = false;
  for (const [p, inj] of st.injuries) {
    if (inj.w === undefined || now < inj.w) continue;
    if (!refreshed) {
      ctx.metrics.refresh();
      refreshed = true;
    }
    const a = ctx.agentOf(p);
    if (a < 0 || ctx.sim.agents.activity[a] === Activity.Dead) {
      delete inj.w;
      delete inj.f;
      continue;
    }
    const name = nameOf(ctx, p);
    const enf = heridasEnf.get(ctx.sim);
    if (inj.f === undefined && enf && !enf.seComplica(p)) {
      // Enfermería (E1): la atención la dejó limpia; la tirada de la herida ya no alcanza.
      delete inj.w;
      ctx.sim.say(enf.sanoLimpia(p));
      continue;
    }
    if (inj.f === undefined) {
      // Aviso: fiebre. La convalecencia dura hasta el desenlace y un día más.
      inj.f = now;
      inj.u = Math.max(inj.u, now + Math.round((WOUND.fiebreDias + 1) * DAY));
      const r = feverRisk(ctx, p);
      const help =
        `${r.hearth ? "Hay una hoguera encendida" : "No hay ninguna hoguera encendida"} y ` +
        `${r.healer >= 0 ? `${firstName(ctx, r.healer)} sabe de medicina` : "nadie sabe de medicina"}.` +
        (enf ? ` ${enf.lineaFiebre(p)}` : "");
      ctx.sim.addCard({
        title: `${firstName(ctx, p)} tiene fiebre`,
        text: `La herida de ${name} empeoró. Si en ${WOUND.fiebreDias} días no mejora, puede morir. Ayudan el calor de una hoguera y alguien que sepa de medicina. ${help}`,
        options: [],
        personId: p,
        gravity: "mala",
        source: "herida:fiebre", // de vida o muerte: pausa también en "Solo lo importante" (autopause.ts)
        cause: origin(ctx, p, now - 8 * DAY) || "Una herida grave que no sanó bien.",
      });
      ctx.sim.say(`${name} tiene fiebre: su herida empeoró.`);
      continue;
    }
    if (now < inj.f + Math.round(WOUND.fiebreDias * DAY)) continue;
    // Desenlace.
    const r = feverRisk(ctx, p);
    const roll = ctx.sim.stream("heridas").int(100);
    const from = origin(ctx, p, inj.f - 8 * DAY);
    delete inj.w;
    delete inj.f;
    if (roll >= r.pct || !lethal(ctx) || !ctx.hooks.kill) {
      inj.u = Math.min(inj.u, now + DAY);
      ctx.sim.say(`${name} venció la fiebre y se recupera.`);
      continue;
    }
    const missing: string[] = [];
    if (!r.hearth) missing.push("no había una hoguera encendida");
    const fm = enf ? enf.faltoMuerte(p) : [];
    if (fm.length) missing.push(...fm);
    else if (r.healer < 0) missing.push("nadie en la colonia sabía de medicina");
    const why = enf?.porqueFiebre
      ? enf.porqueFiebre(p, from, !r.hearth, r.elder)
      : `${from ? `${from} ` : ""}La herida se le infectó y la fiebre no cedió` +
        (missing.length ? `: ${missing.join(" y ")}.` : ", aun con fuego y cuidados.") +
        (r.elder ? " A su edad, las heridas sanan mal." : "");
    st.injuries.delete(p);
    ctx.hooks.kill(a, "sus heridas", why);
  }
}

/**
 * Frío extremo (lo llama stoneage.ts en cada revisión de invierno, por colono): `exposed` = a la intemperie
 * (superficie, sin la luz de una hoguera y sin pieles). Junta revisiones seguidas; avisa y, si sigue, mata.
 */
export function exposeCold(ctx: EventsCtx, p: number, agent: number, exposed: boolean, period: number): void {
  const st = ctx.st;
  if (!exposed || !lethal(ctx) || !elder(ctx, p)) {
    if (st.cold.size > 0) st.cold.delete(p);
    return;
  }
  const prev = st.cold.get(p);
  const n = prev && ctx.tick - prev.t <= period * 2 ? prev.n + 1 : 1;
  st.cold.set(p, { n, t: ctx.tick });
  const name = nameOf(ctx, p);
  if (n === COLD.aviso) {
    ctx.sim.addCard({
      title: `${firstName(ctx, p)} se está helando`,
      text: `${name} es mayor y lleva un día a la intemperie en pleno invierno, sin fuego ni pieles. Si sigue así, puede morir de frío. Lo abrigan una hoguera encendida o una piel de cuero; bajo tierra, la roca.`,
      options: [],
      personId: p,
      gravity: "mala",
      source: "herida:frio", // de vida o muerte: pausa también en "Solo lo importante" (autopause.ts)
      cause: "Es mayor y pasa el invierno en la superficie, lejos de una hoguera y sin pieles.",
    });
    ctx.sim.say(`${name} se está helando en la superficie.`);
  }
  // Nunca masivo: como mucho una muerte de frío por día en toda la colonia (los demás siguen avisados).
  const last = st.flags.get(COLD_FLAG);
  if (n >= COLD.muerte && last !== undefined && ctx.tick - (last - DAY) < DAY) st.cold.set(p, { n: COLD.muerte - 1, t: ctx.tick });
  else if (n >= COLD.muerte && ctx.hooks.kill) {
    st.flags.set(COLD_FLAG, ctx.tick + DAY);
    st.cold.delete(p);
    const days = Math.round((n * period) / DAY);
    ctx.hooks.kill(
      agent,
      "frío",
      `Era mayor y pasó ${days} días a la intemperie en pleno invierno, sin una hoguera cerca ni pieles que lo abrigaran. Bajo tierra, junto al fuego o con una piel de cuero, se habría salvado.`,
    );
  }
}

// ─── Enfermería (tramo E1, 2026-12-24) ──────────────────────────────────────────────────────────────────────────────
/**
 * Lo que la enfermería (src/core/enfermeria) le dice a las heridas en sus dos momentos (regla E6 de "Enfermería y
 * zonas"). Sin enfermería instalada no hay gancho y todo es exactamente lo de antes (misma tirada del flujo "heridas",
 * mismo riesgo, mismo `stateHash`). Con ella:
 *  1. ¿Se complica? La tirada de siempre se hace al herir (no se tira otra vez); si complicaría, a los 1,5 días se mira
 *     de nuevo contra `riesgoComplica(pct, atención)`: una herida bien atendida puede quedar limpia. Sin atender, igual
 *     que antes. Una herida reabierta se complica siempre (como antes).
 *  2. ¿Mata la fiebre? El riesgo es el menor entre el de antes y el de la atención de la fiebre (`riesgoFiebre` de
 *     enfermeria/api.ts, con la hoguera y la hierba): la atención nunca lo sube.
 */
export interface HeridasEnfermeria {
  /** La herida grave de `p` se complicaría (tirada `roll` < `pct`): se recuerda para el primer momento. */
  complicaria(p: number, roll: number, pct: number, reopened: boolean): void;
  /** Primer momento: ¿se complica de verdad, con la atención que tuvo? (true sin datos: como antes) */
  seComplica(p: number): boolean;
  /** Segundo momento: el riesgo (%) con la atención de la fiebre. */
  riesgoFiebre(p: number, hearth: boolean, elder: boolean): number;
  /** La línea de la barra cuando la atención la dejó limpia. */
  sanoLimpia(p: number): string;
  /** Lo que se suma a la carta de la fiebre ("Lo atiende Ovo"). */
  lineaFiebre(p: number): string;
  /** Lo que faltó en la atención (vacío: lo de hoy, "nadie sabía de medicina" si no hay curandero). */
  faltoMuerte(p: number): string[];
  /** E3: la causa entera de la muerte por fiebre, con la misma frase que la herida de muerte (opcional). */
  porqueFiebre?(p: number, origen: string, sinHoguera: boolean, anciano: boolean): string;
  /** E2: anota la clase de la herida recién hecha (`clase` del que hiere o, si no, la del origen dicho). */
  anotar?(p: number, inj: Injury, grave: boolean, nueva: boolean, clase: ClaseHerida | undefined, origen: string): void;
  /** E2: el % de complicarse de una herida recién hecha, según su clase (la mordida, el doble). */
  pctComplica?(p: number, pct: number): number;
  /** Caos en tres: ¿la Hierba de la herida resta en proporción (`Dificultad.hierbaEnProporcion`)? */
  hierbaEnProporcion?(): boolean;
}
const heridasEnf = new WeakMap<object, HeridasEnfermeria>();
/** Lo llama la enfermería al instalarse (una por partida). */
export function ponerHeridasEnfermeria(sim: object, h: HeridasEnfermeria): void {
  heridasEnf.set(sim, h);
}

// ------------------------------------------------------------------ fase 9, tramo 9b: la herida de muerte del choque
// (docs/diseno.md, "Fase 9", regla 10). El plazo, la carta y el desenlace los lleva src/core/defensa (bloque "defensa");
// aquí queda lo que toca el estado de las heridas, para que la ficha, el ánimo y el reposo sean los de siempre.

/** Días de reposo de una herida de muerte que se pasa (y de la que se sale con vida). */
export const HERIDA_MUERTE_DIAS = 8;

/**
 * El golpe de muerte deja al herido caído: herida grave sin la tirada de fiebre (su desenlace es el plazo de la
 * defensa, no la fiebre) y con el origen dicho. Nunca dentro de la red de seguridad (ahí queda en grave común).
 */
export function heridaDeMuerte(ctx: EventsCtx, p: number, origen: string): void {
  const now = ctx.tick;
  const cur = ctx.st.injuries.get(p);
  const inj = cur && cur.u > now ? cur : { g: 1, u: 0 };
  inj.g = 1;
  inj.u = Math.max(inj.u, now + HERIDA_MUERTE_DIAS * DAY);
  inj.o = origen;
  delete inj.w;
  delete inj.f;
  ctx.st.injuries.set(p, inj);
  ctx.st.dayLoss = true;
}

/** Lo que ayuda a quien tiene una herida de muerte: hoguera encendida y el mejor curandero (−1 si no hay). */
export function ayudaHerida(ctx: EventsCtx, p: number): { hoguera: boolean; curandero: number } {
  ctx.metrics.refresh();
  return { hoguera: !!ctx.hooks.litHearth?.(), curandero: healer(ctx, p) };
}

/** Pasó el plazo y vive: la herida queda en grave común (reposo) y se dice. */
export function salvadoDeMuerte(ctx: EventsCtx, p: number): void {
  const inj = ctx.st.injuries.get(p);
  if (inj) inj.u = Math.max(inj.u, ctx.tick + 3 * DAY);
}

/** Muere de la herida del choque (causa "sus heridas", con lo que la dio y lo que faltó). */
export function muerePorHerida(ctx: EventsCtx, agent: number, p: number, why: string): void {
  if (!ctx.hooks.kill) return;
  ctx.st.injuries.delete(p);
  ctx.hooks.kill(agent, "sus heridas", why);
}

// ─── Enfermería (tramo E2, 2026-12-24): la clase de la herida ───────────────────────────────────────────────────────

/**
 * La llama `injure` (effects.ts) al herir, antes de decidir si se complica: con la enfermería instalada, anota la clase
 * (`Injury.k`). Sin ella no hace nada (mismo `stateHash`). `nueva`: no es la misma herida grave reabierta.
 */
export function anotarHerida(ctx: EventsCtx, p: number, inj: Injury, grave: boolean, nueva: boolean, clase: ClaseHerida | undefined, origen: string): void {
  heridasEnf.get(ctx.sim)?.anotar?.(p, inj, grave, nueva, clase, origen);
}

/** Lo que originó la herida de `p` (lo anotado o la última línea de la crónica que lo nombra), para su clase. */
export function origenHerida(ctx: EventsCtx, p: number, since: number): string {
  return origin(ctx, p, since);
}

// ------------------------------------------------------------------ Enfermería E4: los males (enfermeria/males.ts)

const enfermarHooks = new WeakMap<object, (p: number, mal: "tos" | "charca" | "tripa", causa: string) => boolean>();
/** Lo pone la enfermería al instalarse: el efecto "mal" de los sucesos y las plantillas lo llama. */
export function ponerEnfermar(sim: object, f: (p: number, mal: "tos" | "charca" | "tripa", causa: string) => boolean): void {
  enfermarHooks.set(sim, f);
}
/** `p` enferma de `mal` por `causa` (false sin la enfermería o si no prendió). */
export function enfermarDe(sim: object, p: number, mal: "tos" | "charca" | "tripa", causa: string): boolean {
  return enfermarHooks.get(sim)?.(p, mal, causa) ?? false;
}
