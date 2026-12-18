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
 *    "durmio_en_el_suelo" al despertar (todavía no hay camas).
 *
 * N1 (Tier.Simple, cada SIMPLE_NEEDS_PERIOD ticks) — MARCADOR DE POSICIÓN hasta tener la simulación N1 real:
 *  solo hambre, procesada cada SIMPLE_NEEDS_PERIOD ticks con incrementos escalados para conservar la
 *  misma escala de tiempo; come al instante del almacén (sin actividad) y muere de hambre igual.
 *  No duermen ni trabajan todavía.
 */
import { Activity, Tier } from "../agents";
import type { Sim } from "../sim";
import type { SystemsState } from "./state";
import { releaseJob } from "./jobs";
import { refreshSpeed } from "./control";
import {
  HUNGER_EAT,
  STARVE_SLOWDOWN,
  EAT_TICKS,
  FATIGUE_SLEEP,
  SLEEP_RECOVERY,
  NEEDS_PERIOD,
  SIMPLE_NEEDS_SCALE,
  DRAFTED_HUNGER_EAT,
  DRAFTED_FATIGUE_SLEEP,
  WORK_XP_PER_PASS,
  NO_FOOD_THOUGHT_EVERY,
} from "./tuning";

export function kill(sim: Sim, st: SystemsState, a: number, cause: string): void {
  const ag = sim.agents;
  releaseJob(sim, st, a);
  st.extra.clearPath(a);
  ag.activity[a] = Activity.Dead;
  ag.alive--; // el cuerpo conserva su ranura (tier) con actividad Dead
  const pid = ag.nameId[a];
  const name = sim.names[pid] ?? "Un colono";
  sim.say(`${name} murió de ${cause}.`);
  sim.emit({ type: "death", agent: a, cause });
  // Carta de muerte (REV2-05): mala (pausa), con la causa y quiénes la lloran. La ficha guarda la causa.
  const mourners = sim.people?.recordDeath?.(pid, cause) ?? [];
  const who =
    mourners.length === 0
      ? ""
      : ` ${mourners.length === 1 ? "Llora" : "Lloran"} su muerte: ${mourners.length <= 3 ? joinNames(mourners) : `${mourners.slice(0, 3).join(", ")} y otros`}.`;
  // Una muerte con carta propia (la vejez: neutra y con su descendencia) o sin carta (colonia grande).
  const own = sim.people?.deathCard?.(pid, cause, mourners) ?? null;
  if (own) sim.addCard(own);
  else if (own === null) sim.addCard({
    title: `Murió ${name}`,
    text: `${name} murió de ${cause}.${who}${cause === "hambre" ? " Sin comida, la colonia no aguanta: un huerto 🌱 da comida segura." : ""}`,
    options: [],
    personId: pid,
    gravity: "mala",
    cause: `Murió de ${cause}.`,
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
  const slowTurn = pass % STARVE_SLOWDOWN === 0;
  for (let a = 0; a < ag.count; a++) {
    if (ag.tier[a] !== Tier.Detailed) continue;
    const act = ag.activity[a];
    if (act === Activity.Dead) continue;
    const pid = ag.nameId[a];

    // Hambre
    let h = ag.hunger[a];
    const rose = h < HUNGER_EAT || slowTurn;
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
      const f = ag.fatigue[a] - SLEEP_RECOVERY;
      ag.fatigue[a] = f > 0 ? f : 0;
      if (f <= 0) {
        ag.activity[a] = Activity.Idle;
        people?.addThought(pid, "durmio_en_el_suelo");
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
  // Equivalente a SIMPLE_NEEDS_SCALE pasadas N0: bajo el umbral +scale; sobre él, +scale/STARVE_SLOWDOWN.
  const starveInc = Math.max(1, Math.floor(SIMPLE_NEEDS_SCALE / STARVE_SLOWDOWN)) | 0;
  for (let a = 0; a < ag.count; a++) {
    if (ag.tier[a] !== Tier.Simple || ag.activity[a] === Activity.Dead) continue;
    let h = ag.hunger[a];
    h += h < HUNGER_EAT ? SIMPLE_NEEDS_SCALE : starveInc;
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
