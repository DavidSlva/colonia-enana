/**
 * Necesidades: hambre y fatiga.
 *
 * N0 (Tier.Detailed), cada NEEDS_PERIOD ticks:
 *  - hambre +1 por pasada; desde HUNGER_EAT come de sim.stock.food (Eating durante EAT_TICKS, hambre a 0);
 *    sin comida, sigue subiendo más lento (+1 cada STARVE_SLOWDOWN pasadas) y a 255 muere.
 *  - fatiga +1 por pasada; desde FATIGUE_SLEEP duerme donde está (suelta su trabajo) y recupera
 *    SLEEP_RECOVERY por pasada hasta 0.
 *  - Reclutados: solo comen con hambre crítica (DRAFTED_HUNGER_EAT) y solo duermen si se desploman
 *    (DRAFTED_FATIGUE_SLEEP); siguen reclutados al despertar.
 *  - Crisis (people.inBreak): suelta el trabajo y deja de estar reclutado.
 *  - Trabajando: experiencia (people.addXp) y refresco de la velocidad de trabajo en caché.
 *  - Pensamientos: "comio_bien" al comer, "sin_comida" con hambre y sin comida (se repite),
 *    al despertar, "durmio_bien" si durmió en su lugar o "durmio_en_el_suelo" si no (fase 6a, obras.ts: con sueño,
 *    quien tiene lugar camina hasta él antes de dormirse; ahí descansa un poco más rápido).
 *
 * N1 (Tier.Simple, cada SIMPLE_NEEDS_PERIOD ticks), necesidades gruesas: solo hambre, con incrementos escalados
 *  para conservar la misma escala de tiempo; come al instante del almacén (sin actividad) y muere de hambre igual.
 *  No duermen. Trabajan y se mueven en la cuadrilla (n1.ts).
 */
import { Activity, Tier } from "../agents";
import { DEATH_CAUSES } from "../people/people";
import { HechoTipo } from "../cronica/api";
import type { Sim } from "../sim";
import type { SystemsState } from "./state";
import { releaseJob } from "./jobs";
import { refreshSpeed } from "./control";
import { TICKS_PER_DAY, SEASONS, dateOf } from "../calendar";
import { eventsOf } from "../events";
import { climateOf } from "./clima";
import {
  HUNGER_EAT,
  STARVE_SLOWDOWN,
  EAT_TICKS,
  FATIGUE_SLEEP,
  SLEEP_RECOVERY,
  NEEDS_PERIOD,
  SIMPLE_NEEDS_SCALE,
  SIMPLE_NEEDS_PERIOD,
  DRAFTED_HUNGER_EAT,
  DRAFTED_FATIGUE_SLEEP,
  WORK_XP_PER_PASS,
  NO_FOOD_THOUGHT_EVERY,
  FARM_WATER_RADIUS,
} from "./tuning";

/**
 * Resistencia al hambre (REV3-06): sobre HUNGER_EAT, el hambre sube +1 cada `starveEvery` pasadas. Niños y
 * ancianos aguantan lo de siempre (STARVE_SLOWDOWN); cada adulto, entre STARVE_SLOWDOWN y STARVE_SLOWDOWN + 2,
 * según una huella fija de la persona y la semilla (no gasta azar). Sin comida, la primera muerte llega cuando
 * siempre y las demás se reparten en ~2 días más: la primera es el último aviso.
 */
export function starveEvery(sim: Sim, pid: number): number {
  if ((sim.people?.lifeStage?.(pid) ?? 1) !== 1) return STARVE_SLOWDOWN;
  const h = (Math.imul(pid + 1, 0x9e3779b1) ^ Math.imul((sim.seed | 0) + 7, 0x85ebca6b)) >>> 0;
  return STARVE_SLOWDOWN + ((h >>> 13) % 3);
}

/**
 * La causa de fondo de una muerte de hambre (REV3-04), con datos: desde cuándo no comía, qué huertos había y
 * por qué no alcanzaron. Se estima la última comida por la resistencia de la persona (no hace falta guardarla).
 */
export function hungerWhy(sim: Sim, st: SystemsState, a: number): string {
  const pid = sim.agents.nameId[a];
  const since = Math.max(0, sim.tick - (HUNGER_EAT + (255 - HUNGER_EAT) * starveEvery(sim, pid)) * NEEDS_PERIOD);
  const d = dateOf(since);
  const days = Math.max(1, Math.round((sim.tick - since) / TICKS_PER_DAY));
  const out = [`Llevaba ${days} ${days === 1 ? "día" : "días"} sin comer: su última comida fue el día ${d.day} de ${SEASONS[d.season]}.`];
  const winter = dateOf(sim.tick).season === 3;
  const n = st.farms;
  const under = n - st.farmsSurface;
  if (n === 0) out.push("La colonia no tenía ni un huerto.");
  else if (winter && under * 2 < n)
    out.push(`De ${n} ${n === 1 ? "huerto" : "huertos"}, ${under === 0 ? "ninguno estaba" : `solo ${under} estaba${under === 1 ? "" : "n"}`} bajo tierra, y en invierno la helada frena los de arriba.`);
  else out.push(`${n} ${n === 1 ? "huerto no alcanzaba" : "huertos no alcanzaban"} para ${sim.agents.alive} bocas.`);
  // Fase 4 ("El lugar aprieta"): los huertos secos rinden menos donde llueve poco.
  const dry = st.farmsDry;
  if (dry > 0) {
    const pct = climateOf(sim).dryFarmPct;
    out.push(`${dry === n ? (n === 1 ? "Era seco" : "Todos eran secos") : `${dry} de ellos eran secos`}: sin agua a ${FARM_WATER_RADIUS} casillas, aquí un huerto da ${pct === 25 ? "la cuarta parte" : "la mitad"}.`);
    out.push("Junto al agua, un huerto rinde entero.");
  } else out.push("Un huerto bajo tierra da comida todo el año.");
  return out.join(" ");
}

export function kill(sim: Sim, st: SystemsState, a: number, cause: string, why = ""): void {
  if (!why && cause === "hambre") why = hungerWhy(sim, st, a);
  if (!why && cause === "vejez" && sim.people) {
    const age = sim.people.card(sim.agents.nameId[a]).age;
    why = `Vivió ${age} años: la mitad de los enanos no llega a los 100.`;
  }
  const ag = sim.agents;
  releaseJob(sim, st, a);
  st.extra.clearPath(a);
  ag.activity[a] = Activity.Dead;
  ag.alive--; // el cuerpo conserva su ranura (tier) con actividad Dead
  const pid = ag.nameId[a];
  const name = sim.names[pid] ?? "Un colono";
  sim.say(`${name} murió de ${cause}.`);
  sim.emit({ type: "death", agent: a, cause });
  // La causa de fondo queda en el estado de eventos (la muestran la carta, la ficha y la crónica; REV3-04).
  if (why) eventsOf(sim)?.state.deathWhy.set(pid, why);
  // Carta de muerte (REV2-05): mala (pausa), con la causa y quiénes la lloran. La ficha guarda la causa.
  const mourners = sim.people?.recordDeath?.(pid, cause) ?? [];
  // La crónica (fase 6): la muerte como hecho (n = causa en DEATH_CAUSES; los N0 cuentan más).
  const causeIdx = (DEATH_CAUSES as readonly string[]).indexOf(cause);
  sim.cronica?.record({ t: sim.tick, k: HechoTipo.Muerte, i: ag.tier[a] === Tier.Detailed ? 2 : 1, a: pid, n: causeIdx < 0 ? 0 : causeIdx });
  const who =
    mourners.length === 0
      ? ""
      : ` ${mourners.length === 1 ? "Llora" : "Lloran"} su muerte: ${mourners.length <= 3 ? joinNames(mourners) : `${mourners.slice(0, 3).join(", ")} y otros`}.`;
  // Una muerte con carta propia (la vejez: neutra y con su descendencia) o sin carta (colonia grande).
  const own = sim.people?.deathCard?.(pid, cause, mourners) ?? null;
  if (own) sim.addCard(own);
  else if (own === null) sim.addCard({
    title: `Murió ${name}`,
    text: `${name} murió de ${cause}.${who}${why ? ` ${why}` : ""}`,
    options: [],
    personId: pid,
    gravity: "mala",
    cause: `Murió de ${cause}.${why ? ` ${why}` : ""}`,
  });
  // Sin nadie vivo, una carta de cierre (lo mínimo de EXP-22): amenaza, así la pausa automática detiene el juego.
  if (ag.alive === 0)
    sim.addCard({
      title: "Fin de un capítulo",
      text: `Con ${name} se apagó el último fuego de la colonia. La montaña guarda sus nombres.`,
      options: [],
      gravity: "amenaza",
      cause: `El último colono murió de ${cause}.`,
    });
}

/** "A", "A y B", "A, B y C". */
function joinNames(n: string[]): string {
  return n.length <= 1 ? (n[0] ?? "") : `${n.slice(0, -1).join(", ")} y ${n[n.length - 1]}`;
}

export function needsDetailed(sim: Sim, st: SystemsState): void {
  const ag = sim.agents;
  const ex = st.extra;
  const people = sim.people;
  const pass = Math.floor(sim.tick / NEEDS_PERIOD);
  ag.tierLists();
  const n0 = ag.n0;
  for (let k = 0, n = ag.n0Count; k < n; k++) {
    const a = n0[k]; // solo N0, en orden de id
    const act = ag.activity[a];
    if (act === Activity.Dead) continue;
    const pid = ag.nameId[a];

    // Hambre
    let h = ag.hunger[a];
    const rose = h < HUNGER_EAT || (pass + pid) % starveEvery(sim, pid) === 0;
    if (rose) h++;
    if (h >= 255) {
      ag.hunger[a] = 255;
      kill(sim, st, a, "hambre");
      continue;
    }
    ag.hunger[a] = h;
    if (people && rose && h >= HUNGER_EAT && sim.stock.food <= 0 && (h - HUNGER_EAT) % NO_FOOD_THOUGHT_EVERY === 0)
      people.addThought(pid, "sin_comida");

    // Fatiga
    if (act === Activity.Sleeping) {
      const f = ag.fatigue[a] - SLEEP_RECOVERY - (st.restHook ? st.restHook(a) : 0);
      ag.fatigue[a] = f > 0 ? f : 0;
      if (f <= 0) {
        ag.activity[a] = Activity.Idle;
        const th = st.wakeHook ? st.wakeHook(a) : "durmio_en_el_suelo";
        people?.addThought(pid, th);
      }
      continue;
    }
    if (ag.fatigue[a] < 255) ag.fatigue[a]++;

    // Crisis: no trabaja ni obedece el reclutamiento. Pausa de un evento o herida: solo deja el trabajo.
    const brk = !!people && people.inBreak(pid);
    if (people && (brk || people.resting?.(pid))) {
      if (brk) ex.drafted[a] = 0;
      if (ag.job[a] >= 0) {
        releaseJob(sim, st, a);
        ex.clearPath(a);
        if (act === Activity.Walking || act === Activity.Working) ag.activity[a] = Activity.Idle;
      }
    }

    if (act === Activity.Eating) continue;
    const drafted = ex.drafted[a] === 1;
    if (h >= (drafted ? DRAFTED_HUNGER_EAT : HUNGER_EAT) && sim.stock.food > 0) {
      sim.stock.food--;
      ag.hunger[a] = 0;
      ag.activity[a] = Activity.Eating; // conserva trabajo y camino; los retoma al terminar
      ex.busyUntil[a] = sim.tick + EAT_TICKS;
      // Con el módulo de la Piedra Viva, la ración puede ser cocinada (rinde más y alegra más).
      people?.addThought(pid, st.eatHook?.(a) ? "comio_cocinado" : "comio_bien");
      continue;
    }
    if (ag.fatigue[a] >= (drafted ? DRAFTED_FATIGUE_SLEEP : FATIGUE_SLEEP)) {
      if (!drafted && st.sleepHook?.(a)) continue; // fase 6a: va caminando a su lugar
      releaseJob(sim, st, a);
      ex.clearPath(a);
      ag.activity[a] = Activity.Sleeping;
      continue;
    }

    // Trabajo: experiencia y velocidad.
    const id = ag.job[a];
    if (people && id >= 0) {
      if (ag.activity[a] === Activity.Working) people.addXp(pid, st.jobs.skill[id], WORK_XP_PER_PASS);
      refreshSpeed(sim, st, a);
    }
  }
}

export function needsSimple(sim: Sim, st: SystemsState): void {
  const ag = sim.agents;
  // Equivalente a SIMPLE_NEEDS_SCALE pasadas N0: bajo el umbral +scale; sobre él, +scale/starveEvery (REV3-06).
  const q = Math.floor(sim.tick / SIMPLE_NEEDS_PERIOD);
  ag.tierLists();
  const n1 = ag.n1;
  for (let k = 0, n = ag.n1Count; k < n; k++) {
    const a = n1[k];
    if (ag.activity[a] === Activity.Dead) continue;
    let h = ag.hunger[a];
    if (h < HUNGER_EAT) h += SIMPLE_NEEDS_SCALE;
    else {
      const e = starveEvery(sim, ag.nameId[a]);
      const qq = q + ag.nameId[a];
      h += Math.floor(((qq + 1) * SIMPLE_NEEDS_SCALE) / e) - Math.floor((qq * SIMPLE_NEEDS_SCALE) / e);
    }
    if (h >= HUNGER_EAT && sim.stock.food > 0) {
      sim.stock.food--;
      st.eatHook?.(a);
      h = 0;
    }
    if (h >= 255) {
      ag.hunger[a] = 255;
      kill(sim, st, a, "hambre");
      continue;
    }
    ag.hunger[a] = h;
  }
}
